export function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileStamp(date = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

export function recordingName(stationName: string, date = new Date(), ext = "mp3") {
  const slug = stationName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug}-${fileStamp(date)}.${ext}`;
}

const GENERIC_ARTISTS = new Set([
  "",
  "live broadcast",
  "live transmission",
  "unknown artist",
]);

function sanitizeFilenamePart(input: string): string {
  return input
    .replace(/[<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Formats a human-readable track label with SONG TITLE FIRST, then Artist:
 * e.g. "Between Two Beams - feva, Kanslor"
 */
export function formatTitleArtistLabel(title: string, artist?: string | null): string {
  const cleanTitle = (title || "").trim();
  const cleanArtist = (artist || "").trim();
  if (!cleanArtist || GENERIC_ARTISTS.has(cleanArtist.toLowerCase())) {
    return cleanTitle || cleanArtist;
  }
  if (!cleanTitle) return cleanArtist;
  if (cleanTitle.toLowerCase() === cleanArtist.toLowerCase()) return cleanTitle;
  return `${cleanTitle} - ${cleanArtist}`;
}

/**
 * Builds a clean filename with SONG TITLE FIRST, then Artist:
 * e.g. "Between Two Beams - feva, Kanslor [234831].mp3"
 * If artistHint is omitted and trackTitle looks like "Artist - Title",
 * it automatically flips it so the song name always comes first.
 */
export function songFilename(
  trackTitle: string,
  date = new Date(),
  ext = "mp3",
  artistHint?: string | null,
) {
  let titlePart = sanitizeFilenamePart(trackTitle || "");
  let artistPart = sanitizeFilenamePart(artistHint || "");

  if (!artistPart && titlePart) {
    const separators = [" - ", " — ", " – "];
    for (const sep of separators) {
      if (titlePart.includes(sep)) {
        const parts = titlePart.split(sep);
        const maybeArtist = sanitizeFilenamePart(parts[0] || "");
        const maybeTitle = sanitizeFilenamePart(parts.slice(1).join(" - "));
        if (maybeArtist && maybeTitle) {
          artistPart = maybeArtist;
          titlePart = maybeTitle;
          break;
        }
      }
    }
  }

  const label = formatTitleArtistLabel(titlePart, artistPart);
  const clean = sanitizeFilenamePart(label).slice(0, 96);
  const base = clean || `track-${fileStamp(date)}`;
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `${base} [${stamp}].${ext}`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
