import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { z } from "zod";
import { cleanSearchSegment, parseTrackMeta } from "@/lib/artwork";
import { extractIcecastMetadata, type LiveStreamMetadata } from "@/lib/stations";

function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.toLowerCase().trim();
  if (!clean) return true;

  if (clean.includes(".")) {
    const parts = clean.split(".").map((n) => Number.parseInt(n, 10));
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  if (clean === "::1" || clean === "::") return true;
  if (clean.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(clean.slice(7));
  }
  if (clean.startsWith("fe80:") || clean.startsWith("fc") || clean.startsWith("fd")) return true;
  return false;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only HTTP/HTTPS stream URLs are permitted.");
  }
  if (url.username || url.password) {
    throw new Error("Stream URLs must not contain embedded credentials.");
  }
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost")
  ) {
    throw new Error("Internal stream hostnames are blocked.");
  }
  if (isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Private or loopback IP addresses are blocked.");
    }
    return url;
  }
  const records = await lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new Error("Target stream host resolves to a restricted network range.");
  }
  return url;
}

async function readIcyStreamTitle(streamUrl: string): Promise<LiveStreamMetadata | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);
  try {
    const safeUrl = await assertSafeExternalUrl(streamUrl);
    const res = await fetch(safeUrl, {
      headers: {
        "Icy-MetaData": "1",
        "User-Agent": "OutLawZ-MassiveRadio/2.0",
      },
      signal: controller.signal,
    });
    if (!res.ok || !res.body) return null;

    const metaIntRaw = res.headers.get("icy-metaint");
    const metaInt = metaIntRaw ? Number.parseInt(metaIntRaw, 10) : 0;
    const bitrateRaw = res.headers.get("icy-br");
    const bitrate = bitrateRaw ? Number.parseInt(bitrateRaw, 10) : null;
    const genre = res.headers.get("icy-genre")?.trim() || null;
    const serverName = res.headers.get("icy-name")?.trim() || null;

    if (!metaInt || !Number.isFinite(metaInt) || metaInt <= 0 || metaInt > 1024 * 1024) {
      return null;
    }

    const reader = res.body.getReader();
    let totalRead = 0;
    const chunks: Uint8Array[] = [];
    const maxBytes = metaInt + 4096;

    while (totalRead < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      totalRead += value.byteLength;
      if (totalRead >= metaInt + 1) {
        // Check if we already have the full metadata block
        const combinedLen = totalRead;
        if (combinedLen > metaInt) {
          const merged = new Uint8Array(combinedLen);
          let off = 0;
          for (const c of chunks) {
            merged.set(c, off);
            off += c.byteLength;
          }
          const metaLen = merged[metaInt] * 16;
          if (merged.byteLength >= metaInt + 1 + metaLen) {
            const metaBytes = merged.slice(metaInt + 1, metaInt + 1 + metaLen);
            const metaText = new TextDecoder("utf-8").decode(metaBytes).replace(/\0+$/g, "");
            const match = metaText.match(/StreamTitle='([^']*)'/i);
            const rawTitle = match?.[1]?.trim() || null;
            await reader.cancel().catch(() => {});
            return {
              rawTitle,
              listeners: null,
              listenerPeak: null,
              bitrate: bitrate && Number.isFinite(bitrate) ? bitrate : null,
              genre,
              serverName,
              metadataUpdated: new Date().toISOString(),
              source: "icy-stream",
            };
          }
        }
      }
    }

    await reader.cancel().catch(() => {});
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type ArtworkCacheEntry = {
  url: string | null;
  source: "itunes" | "deezer" | "none";
  expiresAt: number;
};

const serverArtworkCache = new Map<string, ArtworkCacheEntry>();

function scoreTrackMatch(
  candidateArtist: string,
  candidateTitle: string,
  queryArtist: string,
  queryTitle: string,
): number {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").trim();
  const cA = norm(candidateArtist);
  const cT = norm(candidateTitle);
  const qA = norm(queryArtist);
  const qT = norm(queryTitle);
  let score = 0;
  if (qA && cA.includes(qA)) score += 4;
  if (qT && cT.includes(qT)) score += 6;
  const qTokens = `${qA} ${qT}`.split(/\s+/).filter((t) => t.length >= 3);
  for (const tok of qTokens) {
    if (cA.includes(tok) || cT.includes(tok)) score += 1;
  }
  return score;
}

async function resolveArtworkServer(
  rawTitle: string,
): Promise<{ url: string | null; source: "itunes" | "deezer" | "none" }> {
  const parsed = parseTrackMeta(rawTitle);
  const cacheKey = rawTitle.trim().toLowerCase();
  const hit = serverArtworkCache.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) {
    return { url: hit.url, source: hit.source };
  }

  const queries: Array<{ term: string; entity: "song" | "album" }> = [];
  if (parsed.cleanArtist && parsed.cleanTitle) {
    queries.push({ term: `${parsed.cleanArtist} ${parsed.cleanTitle}`, entity: "song" });
  }
  if (parsed.searchQuery) {
    queries.push({ term: parsed.searchQuery, entity: "song" });
  }
  const stripped = cleanSearchSegment(rawTitle);
  if (stripped && stripped !== parsed.searchQuery) {
    queries.push({ term: stripped, entity: "song" });
  }
  if (
    parsed.cleanArtist &&
    parsed.cleanArtist.toLowerCase() !== "live broadcast" &&
    parsed.cleanArtist.toLowerCase() !== "live transmission"
  ) {
    queries.push({ term: parsed.cleanArtist, entity: "album" });
    queries.push({ term: parsed.cleanArtist, entity: "song" });
  }

  const seenTerms = new Set<string>();
  for (const q of queries) {
    const key = `${q.entity}:${q.term.toLowerCase()}`;
    if (!q.term.trim() || seenTerms.has(key)) continue;
    seenTerms.add(key);

    try {
      const endpoint = `https://itunes.apple.com/search?term=${encodeURIComponent(q.term)}&entity=${q.entity}&limit=5`;
      const res = await fetch(endpoint, { signal: AbortSignal.timeout(4500) });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        results?: Array<{
          artistName?: string;
          trackName?: string;
          collectionName?: string;
          artworkUrl100?: string;
        }>;
      };
      const items = data.results?.filter((r) => Boolean(r.artworkUrl100)) ?? [];
      if (items.length > 0) {
        const best = [...items].sort((a, b) => {
          const sa = scoreTrackMatch(
            a.artistName ?? "",
            a.trackName ?? a.collectionName ?? "",
            parsed.cleanArtist,
            parsed.cleanTitle,
          );
          const sb = scoreTrackMatch(
            b.artistName ?? "",
            b.trackName ?? b.collectionName ?? "",
            parsed.cleanArtist,
            parsed.cleanTitle,
          );
          return sb - sa;
        })[0];
        if (best?.artworkUrl100) {
          const highRes = best.artworkUrl100.replace("100x100bb.jpg", "600x600bb.jpg");
          serverArtworkCache.set(cacheKey, {
            url: highRes,
            source: "itunes",
            expiresAt: Date.now() + 30 * 60 * 1000,
          });
          return { url: highRes, source: "itunes" };
        }
      }
    } catch {
      // Continue to next query or Deezer fallback
    }
  }

  // Deezer API fallback for electronic / European radio tracks & DJ shows
  const deezerQueries = [
    parsed.cleanArtist && parsed.cleanTitle ? `${parsed.cleanArtist} ${parsed.cleanTitle}` : "",
    parsed.cleanArtist,
    parsed.searchQuery,
  ].filter(Boolean);

  for (const dzTerm of deezerQueries) {
    try {
      const res = await fetch(
        `https://api.deezer.com/search?q=${encodeURIComponent(dzTerm)}&limit=3`,
        { signal: AbortSignal.timeout(4500) },
      );
      if (!res.ok) continue;
      const data = (await res.json()) as {
        data?: Array<{
          title?: string;
          artist?: { name?: string; picture_big?: string; picture_xl?: string };
          album?: { cover_xl?: string; cover_big?: string; cover_medium?: string };
        }>;
      };
      const first = data.data?.[0];
      const cover =
        first?.album?.cover_big ||
        first?.album?.cover_xl ||
        first?.artist?.picture_big ||
        first?.album?.cover_medium ||
        null;
      if (cover) {
        serverArtworkCache.set(cacheKey, {
          url: cover,
          source: "deezer",
          expiresAt: Date.now() + 30 * 60 * 1000,
        });
        return { url: cover, source: "deezer" };
      }
    } catch {
      // Ignore and try next query
    }
  }

  serverArtworkCache.set(cacheKey, {
    url: null,
    source: "none",
    expiresAt: Date.now() + 60 * 1000,
  });
  return { url: null, source: "none" };
}

export const LiveMetadataRequestSchema = z.object({
  statusUrl: z.string().max(1024).optional().default(""),
  streamUrl: z.string().max(1024).optional().default(""),
  stationName: z.string().max(160).optional().default("Massive Dance"),
});

export type LiveMetadataRequest = z.infer<typeof LiveMetadataRequestSchema>;

export type LiveMetadataResponse = {
  rawTitle: string | null;
  artist: string;
  title: string;
  albumArtUrl: string | null;
  artworkSource: "itunes" | "deezer" | "none";
  listeners: number | null;
  listenerPeak: number | null;
  bitrate: number | null;
  genre: string | null;
  serverName: string | null;
  metadataUpdated: string | null;
  source: "icecast-json" | "icy-stream" | "unavailable";
  fetchedAt: number;
};

export async function fetchLiveMetadataServer(
  rawInput: LiveMetadataRequest,
): Promise<LiveMetadataResponse> {
  const { statusUrl, streamUrl, stationName } = LiveMetadataRequestSchema.parse(rawInput);

  let streamMeta: LiveStreamMetadata | null = null;

  // 1. Primary: Icecast JSON status endpoint (mountpoint-aware for multi-stream relays)
  if (statusUrl.trim()) {
    try {
      const safeStatusUrl = await assertSafeExternalUrl(statusUrl.trim());
      const res = await fetch(safeStatusUrl, {
        cache: "no-store",
        headers: { "User-Agent": "OutLawZ-MassiveRadio/2.0" },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const json = await res.json();
        const parsed = extractIcecastMetadata(json, streamUrl);
        if (parsed.source !== "unavailable") {
          streamMeta = parsed;
        }
      }
    } catch {
      // Fallback to inline ICY stream header extraction below
    }
  }

  // 2. Fallback: Inline Icecast ICY StreamTitle header extraction
  if ((!streamMeta || !streamMeta.rawTitle) && streamUrl.trim()) {
    const icyMeta = await readIcyStreamTitle(streamUrl.trim());
    if (icyMeta?.rawTitle) {
      streamMeta = streamMeta
        ? {
            ...streamMeta,
            rawTitle: icyMeta.rawTitle,
            source: "icy-stream",
            bitrate: streamMeta.bitrate ?? icyMeta.bitrate,
            genre: streamMeta.genre ?? icyMeta.genre,
            serverName: streamMeta.serverName ?? icyMeta.serverName,
          }
        : icyMeta;
    } else if (!streamMeta && icyMeta) {
      streamMeta = icyMeta;
    }
  }

  const rawTitle = streamMeta?.rawTitle ?? null;
  const track = parseTrackMeta(rawTitle);
  const art = rawTitle
    ? await resolveArtworkServer(rawTitle)
    : { url: null, source: "none" as const };

  return {
    rawTitle,
    artist: rawTitle ? track.artist : stationName,
    title: rawTitle ? track.title : "Live Stream Standby",
    albumArtUrl: art.url,
    artworkSource: art.source,
    listeners: streamMeta?.listeners ?? null,
    listenerPeak: streamMeta?.listenerPeak ?? null,
    bitrate: streamMeta?.bitrate ?? null,
    genre: streamMeta?.genre ?? null,
    serverName: streamMeta?.serverName ?? stationName,
    metadataUpdated: streamMeta?.metadataUpdated ?? null,
    source: streamMeta?.source ?? "unavailable",
    fetchedAt: Date.now(),
  };
}

export const TrackArtworkRequestSchema = z.object({
  rawTitle: z.string().max(400).optional().default(""),
  title: z.string().max(240).optional().default(""),
  artist: z.string().max(240).optional().default(""),
  imageUrl: z.string().max(1024).optional().default(""),
});

export type TrackArtworkRequest = z.infer<typeof TrackArtworkRequestSchema>;

export type TrackArtworkResponse = {
  imageUrl: string | null;
  dataUrl: string | null;
  source: "itunes" | "deezer" | "proxy" | "none";
};

const MAX_ARTWORK_BYTES = 4 * 1024 * 1024;

async function fetchImageAsDataUrl(rawImageUrl: string): Promise<string | null> {
  try {
    const safeUrl = await assertSafeExternalUrl(rawImageUrl);
    const res = await fetch(safeUrl, {
      headers: { "User-Agent": "OutLawZ-MassiveRadio/2.0" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const rawType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!rawType.startsWith("image/")) return null;
    const lenHeader = res.headers.get("content-length");
    if (lenHeader && Number(lenHeader) > MAX_ARTWORK_BYTES) return null;
    const buf = await res.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > MAX_ARTWORK_BYTES) return null;
    const base64 = Buffer.from(buf).toString("base64");
    return `data:${rawType};base64,${base64}`;
  } catch {
    return null;
  }
}

export async function resolveTrackArtworkServer(
  rawInput: TrackArtworkRequest,
): Promise<TrackArtworkResponse> {
  const { rawTitle, title, artist, imageUrl } = TrackArtworkRequestSchema.parse(rawInput);

  // If caller already has a cover URL, proxy its bytes to a CORS-free data URL first
  if (imageUrl.trim() && (imageUrl.startsWith("https://") || imageUrl.startsWith("http://"))) {
    const proxied = await fetchImageAsDataUrl(imageUrl.trim());
    if (proxied) {
      return {
        imageUrl: imageUrl.trim(),
        dataUrl: proxied,
        source: "proxy",
      };
    }
  }

  // Otherwise resolve via multi-stage iTunes + Deezer search
  const queryLabel =
    rawTitle.trim() ||
    (artist.trim() && title.trim() ? `${artist.trim()} - ${title.trim()}` : title.trim() || artist.trim());

  if (!queryLabel) {
    return { imageUrl: null, dataUrl: null, source: "none" };
  }

  const resolved = await resolveArtworkServer(queryLabel);
  if (!resolved.url) {
    return { imageUrl: null, dataUrl: null, source: "none" };
  }

  const dataUrl = await fetchImageAsDataUrl(resolved.url);
  return {
    imageUrl: resolved.url,
    dataUrl,
    source: resolved.source,
  };
}

