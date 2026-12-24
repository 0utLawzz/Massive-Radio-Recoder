/**
 * Artwork search, metadata parsing, and TTL caching engine.
 * Supports iTunes Search API (song -> cleaned query -> artist) + Deezer cover art fallback.
 */

export type ParsedTrack = {
  raw: string;
  artist: string;
  title: string;
  searchQuery: string;
  cleanArtist: string;
  cleanTitle: string;
};

type CacheEntry = {
  url: string | null;
  expiresAt: number;
};

const HIT_TTL_MS = 30 * 60 * 1000; // 30m cache for found artwork
const MISS_TTL_MS = 45 * 1000; // Short 45s retry window on misses / errors

// In-memory TTL cache for track queries
const artworkCache = new Map<string, CacheEntry>();

export function cleanSearchSegment(input: string): string {
  return input
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\((?:radio edit|extended mix|club mix|original mix|official.*|remix|vip|live|hd|hq|explicit|clean|rework|dub)\)/gi, " ")
    .replace(/\b(?:feat|ft|featuring)\b\.?\s*[^-–—]+/gi, " ")
    .replace(/[^\w\s&'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Splits raw stream metadata strings like "Artist - Title" or "Artist — Track (Club Mix)"
 */
export function parseTrackMeta(raw: string | null | undefined): ParsedTrack {
  if (!raw || !raw.trim()) {
    return {
      raw: "",
      artist: "LIVE TRANSMISSION",
      title: "OUTLAWZ CYBER BEATS",
      searchQuery: "OutLawZ Cyber Beats",
      cleanArtist: "",
      cleanTitle: "",
    };
  }

  const clean = raw.trim();
  const separators = [" - ", " — ", " – ", " : ", " // "];
  for (const sep of separators) {
    if (clean.includes(sep)) {
      const parts = clean.split(sep);
      const artist = parts[0]?.trim() || "UNKNOWN ARTIST";
      const title = parts.slice(1).join(" - ").trim() || "STREAM AUDIO";
      const cleanArtist = cleanSearchSegment(artist);
      const cleanTitle = cleanSearchSegment(title);
      return {
        raw: clean,
        artist,
        title,
        cleanArtist,
        cleanTitle,
        searchQuery: `${cleanArtist || artist} ${cleanTitle || title}`.replace(/\s+/g, " ").trim(),
      };
    }
  }

  const cleanTitle = cleanSearchSegment(clean);
  return {
    raw: clean,
    artist: "LIVE BROADCAST",
    title: clean,
    cleanArtist: "",
    cleanTitle,
    searchQuery: (cleanTitle || clean).trim(),
  };
}

function getCached(key: string): { hit: boolean; value: string | null } {
  const entry = artworkCache.get(key);
  if (!entry) return { hit: false, value: null };
  if (Date.now() > entry.expiresAt) {
    artworkCache.delete(key);
    return { hit: false, value: null };
  }
  return { hit: true, value: entry.url };
}

function setCached(key: string, value: string | null) {
  artworkCache.set(key, {
    url: value,
    expiresAt: Date.now() + (value ? HIT_TTL_MS : MISS_TTL_MS),
  });
}

async function queryItunes(term: string, entity: "song" | "album" = "song"): Promise<string | null> {
  if (!term.trim()) return null;
  const endpoint = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=${entity}&limit=3`;
  const res = await fetch(endpoint, {
    cache: "force-cache",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    resultCount?: number;
    results?: Array<{ artworkUrl100?: string }>;
  };
  const first = data.results?.find((r) => Boolean(r.artworkUrl100));
  if (!first?.artworkUrl100) return null;
  return first.artworkUrl100.replace("100x100bb.jpg", "600x600bb.jpg");
}

/**
 * Fetch high-resolution (600x600) album artwork using iTunes Search API.
 * Uses multi-step fallbacks: exact track -> cleaned query -> artist hint.
 */
export async function fetchAlbumArtwork(query: string, artistHint?: string): Promise<string | null> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;

  const cached = getCached(normalized);
  if (cached.hit) return cached.value;

  const attempts: Array<{ term: string; entity: "song" | "album" }> = [
    { term: query.trim(), entity: "song" },
  ];

  const cleaned = cleanSearchSegment(query);
  if (cleaned && cleaned.toLowerCase() !== normalized) {
    attempts.push({ term: cleaned, entity: "song" });
  }

  const cleanArtist = artistHint ? cleanSearchSegment(artistHint) : "";
  if (
    cleanArtist &&
    cleanArtist.toLowerCase() !== "live broadcast" &&
    cleanArtist.toLowerCase() !== "live transmission" &&
    cleanArtist.toLowerCase() !== "unknown artist"
  ) {
    attempts.push({ term: cleanArtist, entity: "album" });
    attempts.push({ term: cleanArtist, entity: "song" });
  }

  for (const attempt of attempts) {
    try {
      const url = await queryItunes(attempt.term, attempt.entity);
      if (url) {
        setCached(normalized, url);
        return url;
      }
    } catch {
      // Try next fallback candidate
    }
  }

  setCached(normalized, null);
  return null;
}

/**
 * Generate a YouTube search link for the active track
 */
export function getYouTubeSearchUrl(artist: string, title: string): string {
  const query = `${artist} ${title} official audio`;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`;
}
