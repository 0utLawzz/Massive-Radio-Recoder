/**
 * Pure TypeScript ID3v2.3 MP3 metadata + embedded cover art (APIC) writer.
 * Supports full Unicode (UTF-16LE with BOM) for song title, artist, station/album,
 * year, and broadcast comment, plus JPEG front-cover album artwork embedding.
 */

export type Mp3MetadataInput = {
  title?: string;
  artist?: string;
  album?: string;
  year?: string;
  comment?: string;
  imageUrl?: string | null;
  fallbackImageEl?: HTMLImageElement | null;
};

function encodeUtf16LeWithBom(text: string): Uint8Array {
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xff;
  bytes[1] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xff;
    bytes[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }
  return bytes;
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0x7f;
  }
  return out;
}

function concatUint8(arrays: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const a of arrays) total += a.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.byteLength;
  }
  return out;
}

function buildFrame(frameId: string, payload: Uint8Array): Uint8Array {
  const frame = new Uint8Array(10 + payload.byteLength);
  frame.set(asciiBytes(frameId.slice(0, 4)), 0);
  const len = payload.byteLength;
  frame[4] = (len >>> 24) & 0xff;
  frame[5] = (len >>> 16) & 0xff;
  frame[6] = (len >>> 8) & 0xff;
  frame[7] = len & 0xff;
  frame[8] = 0;
  frame[9] = 0;
  frame.set(payload, 10);
  return frame;
}

function buildTextFrame(frameId: string, value: string): Uint8Array {
  const textBytes = encodeUtf16LeWithBom(value);
  const payload = new Uint8Array(1 + textBytes.byteLength);
  payload[0] = 0x01; // UTF-16 with BOM
  payload.set(textBytes, 1);
  return buildFrame(frameId, payload);
}

function buildCommentFrame(comment: string): Uint8Array {
  const textBytes = encodeUtf16LeWithBom(comment);
  // 1 (encoding) + 3 ("eng") + 4 (empty desc UTF-16LE BOM + null) + textBytes
  const payload = new Uint8Array(1 + 3 + 4 + textBytes.byteLength);
  payload[0] = 0x01;
  payload[1] = 0x65; // 'e'
  payload[2] = 0x6e; // 'n'
  payload[3] = 0x67; // 'g'
  payload[4] = 0xff;
  payload[5] = 0xfe;
  payload[6] = 0x00;
  payload[7] = 0x00;
  payload.set(textBytes, 8);
  return buildFrame("COMM", payload);
}

function buildApicFrame(jpegBytes: Uint8Array): Uint8Array {
  const mime = asciiBytes("image/jpeg");
  // 1 (encoding=0x00) + mime + 1 (0x00) + 1 (pictureType=0x03 Front Cover) + 1 (desc=0x00) + image
  const payload = new Uint8Array(1 + mime.byteLength + 1 + 1 + 1 + jpegBytes.byteLength);
  let pos = 0;
  payload[pos++] = 0x00;
  payload.set(mime, pos);
  pos += mime.byteLength;
  payload[pos++] = 0x00;
  payload[pos++] = 0x03; // Cover (front)
  payload[pos++] = 0x00;
  payload.set(jpegBytes, pos);
  return buildFrame("APIC", payload);
}

function encodeSyncsafe32(n: number): [number, number, number, number] {
  return [
    (n >>> 21) & 0x7f,
    (n >>> 14) & 0x7f,
    (n >>> 7) & 0x7f,
    n & 0x7f,
  ];
}

function loadImageElement(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => resolve(null), 4500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

async function imageToJpegBytes(img: HTMLImageElement, size = 500, quality = 0.88): Promise<Uint8Array | null> {
  try {
    if (!img.complete || img.naturalWidth === 0) return null;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#06080d";
    ctx.fillRect(0, 0, size, size);

    const srcW = img.naturalWidth;
    const srcH = img.naturalHeight;
    const scale = Math.max(size / srcW, size / srcH);
    const dw = srcW * scale;
    const dh = srcH * scale;
    ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", quality),
    );
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

export async function renderArtworkThumbnailDataUrl(
  imageUrl?: string | null,
  fallbackImageEl?: HTMLImageElement | null,
  size = 160,
): Promise<string | undefined> {
  try {
    let img: HTMLImageElement | null = null;
    if (imageUrl) {
      img = await loadImageElement(imageUrl);
    }
    if (!img && fallbackImageEl) {
      img = fallbackImageEl;
    }
    if (!img || !img.complete || img.naturalWidth === 0) return undefined;

    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.fillStyle = "#06080d";
    ctx.fillRect(0, 0, size, size);
    const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return undefined;
  }
}

async function resolveCoverJpegBytes(
  imageUrl?: string | null,
  fallbackImageEl?: HTMLImageElement | null,
): Promise<Uint8Array | null> {
  if (imageUrl) {
    const loaded = await loadImageElement(imageUrl);
    if (loaded) {
      const fromCanvas = await imageToJpegBytes(loaded, 500, 0.88);
      if (fromCanvas) return fromCanvas;
    }
    try {
      const res = await fetch(imageUrl, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("jpeg") || contentType.includes("jpg")) {
          return new Uint8Array(await res.arrayBuffer());
        }
      }
    } catch {
      // Fall back below
    }
  }
  if (fallbackImageEl) {
    return imageToJpegBytes(fallbackImageEl, 500, 0.88);
  }
  return null;
}

/**
 * Strips any existing leading ID3v2 header if present in raw stream data,
 * then prepends a clean ID3v2.3 tag block with song details and cover artwork.
 */
export async function embedMp3Metadata(mp3Blob: Blob, meta: Mp3MetadataInput): Promise<Blob> {
  try {
    const rawBuf = await mp3Blob.arrayBuffer();
    let audioBytes = new Uint8Array(rawBuf);

    // Strip existing ID3v2 header if stream already began with one
    if (
      audioBytes.byteLength > 10 &&
      audioBytes[0] === 0x49 &&
      audioBytes[1] === 0x44 &&
      audioBytes[2] === 0x33
    ) {
      const existingSize =
        ((audioBytes[6] & 0x7f) << 21) |
        ((audioBytes[7] & 0x7f) << 14) |
        ((audioBytes[8] & 0x7f) << 7) |
        (audioBytes[9] & 0x7f);
      const skip = 10 + existingSize;
      if (skip < audioBytes.byteLength) {
        audioBytes = audioBytes.subarray(skip);
      }
    }

    const frames: Uint8Array[] = [];
    if (meta.title?.trim()) frames.push(buildTextFrame("TIT2", meta.title.trim()));
    if (meta.artist?.trim()) frames.push(buildTextFrame("TPE1", meta.artist.trim()));
    if (meta.album?.trim()) frames.push(buildTextFrame("TALB", meta.album.trim()));
    if (meta.year?.trim()) frames.push(buildTextFrame("TYER", meta.year.trim()));
    if (meta.comment?.trim()) frames.push(buildCommentFrame(meta.comment.trim()));

    const coverBytes = await resolveCoverJpegBytes(meta.imageUrl, meta.fallbackImageEl);
    if (coverBytes && coverBytes.byteLength > 0) {
      frames.push(buildApicFrame(coverBytes));
    }

    if (frames.length === 0) return mp3Blob;

    const framesBlock = concatUint8(frames);
    const header = new Uint8Array(10);
    header[0] = 0x49; // I
    header[1] = 0x44; // D
    header[2] = 0x33; // 3
    header[3] = 0x03; // v2.3
    header[4] = 0x00;
    header[5] = 0x00;
    const [s0, s1, s2, s3] = encodeSyncsafe32(framesBlock.byteLength);
    header[6] = s0;
    header[7] = s1;
    header[8] = s2;
    header[9] = s3;

    const combined = concatUint8([header, framesBlock, audioBytes]);
    return new Blob([combined.buffer as ArrayBuffer], { type: "audio/mpeg" });
  } catch {
    return mp3Blob;
  }
}
