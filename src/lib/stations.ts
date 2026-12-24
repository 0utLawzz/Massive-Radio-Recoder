export type Station = {
  id: string;
  name: string;
  tagline: string;
  streamUrl: string;
  statusUrl: string;
  bitrate: number;
};

export type LiveStreamMetadata = {
  rawTitle: string | null;
  listeners: number | null;
  listenerPeak: number | null;
  bitrate: number | null;
  genre: string | null;
  serverName: string | null;
  metadataUpdated: string | null;
  source: "icecast-json" | "icy-stream" | "unavailable";
};

export const STATIONS: Station[] = [
  {
    id: "dance",
    name: "Massive Dance",
    tagline: "Club anthems, 24/7",
    streamUrl: "https://cast3.torontocast.com:1235/stream",
    statusUrl: "https://cast3.torontocast.com:1235/status-json.xsl",
    bitrate: 192,
  },
  {
    id: "anthems",
    name: "Massive Anthems",
    tagline: "The biggest beats",
    streamUrl: "https://puma.streemlion.com:3780/stream",
    statusUrl: "https://puma.streemlion.com:3780/status-json.xsl",
    bitrate: 192,
  },
  {
    id: "chill",
    name: "Massive Chill",
    tagline: "Deep house and nu-disco",
    streamUrl: "https://puma.streemlion.com:3955/stream",
    statusUrl: "https://puma.streemlion.com:3955/status-json.xsl",
    bitrate: 192,
  },
  {
    id: "synth",
    name: "Cyber Synth",
    tagline: "OutLawZ Cyberpunk & Darksynth",
    streamUrl: "https://stream.nightride.fm/nightride.mp3",
    statusUrl: "https://stream.nightride.fm/status-json.xsl",
    bitrate: 320,
  },
];

function extractPathSuffix(rawUrl?: string): string {
  if (!rawUrl) return "";
  try {
    return new URL(rawUrl).pathname.toLowerCase();
  } catch {
    return rawUrl.toLowerCase();
  }
}

export function extractIcecastMetadata(
  payload: unknown,
  streamUrl?: string,
): LiveStreamMetadata {
  const empty: LiveStreamMetadata = {
    rawTitle: null,
    listeners: null,
    listenerPeak: null,
    bitrate: null,
    genre: null,
    serverName: null,
    metadataUpdated: null,
    source: "unavailable",
  };

  if (!payload || typeof payload !== "object") return empty;
  const stats = (payload as { icestats?: { source?: unknown } }).icestats;
  if (!stats) return empty;

  const rawSource = stats.source;
  let item: Record<string, unknown> | null = null;

  if (Array.isArray(rawSource)) {
    const candidates = rawSource.filter(
      (s): s is Record<string, unknown> => Boolean(s && typeof s === "object"),
    );
    const targetPath = extractPathSuffix(streamUrl);
    if (targetPath && targetPath !== "/") {
      item =
        candidates.find((c) => {
          const listenUrl = typeof c.listenurl === "string" ? c.listenurl.toLowerCase() : "";
          return listenUrl.endsWith(targetPath) || listenUrl.includes(targetPath);
        }) ?? null;
    }
    if (!item) {
      item =
        candidates.find((c) => {
          const t = c.title ?? c.yp_currently_playing ?? c["display-title"];
          return typeof t === "string" && t.trim().length > 0;
        }) ??
        candidates[0] ??
        null;
    }
  } else if (rawSource && typeof rawSource === "object") {
    item = rawSource as Record<string, unknown>;
  }

  if (!item) return empty;

  const titleCandidate =
    item.title ?? item.yp_currently_playing ?? item["display-title"] ?? item.streamtitle;
  const rawTitle =
    typeof titleCandidate === "string" && titleCandidate.trim().length > 0
      ? titleCandidate.trim()
      : null;

  const toNum = (v: unknown): number | null => {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim()) {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  };

  return {
    rawTitle,
    listeners: toNum(item.listeners),
    listenerPeak: toNum(item.listener_peak),
    bitrate: toNum(item.bitrate),
    genre: typeof item.genre === "string" && item.genre.trim() ? item.genre.trim() : null,
    serverName:
      typeof item.server_name === "string" && item.server_name.trim()
        ? item.server_name.trim()
        : null,
    metadataUpdated:
      typeof item.metadata_updated === "string" && item.metadata_updated.trim()
        ? item.metadata_updated.trim()
        : null,
    source: "icecast-json",
  };
}

export async function fetchIcecastStatus(
  statusUrl: string,
  streamUrl?: string,
): Promise<LiveStreamMetadata | null> {
  if (!statusUrl) return null;
  try {
    const res = await fetch(statusUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const parsed = extractIcecastMetadata(data, streamUrl);
    return parsed.source === "unavailable" ? null : parsed;
  } catch {
    return null;
  }
}

export async function fetchNowPlaying(
  statusUrl: string,
  streamUrl?: string,
): Promise<string | null> {
  const meta = await fetchIcecastStatus(statusUrl, streamUrl);
  return meta?.rawTitle ?? null;
}
