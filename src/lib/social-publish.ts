import { formatBytes, formatDuration } from "@/lib/format";
import type { TakeMeta } from "@/lib/library";

export type SocialPlatformId =
  | "tiktok"
  | "youtube"
  | "facebook"
  | "instagram"
  | "x"
  | "buffer";

export type AuthMode = "webhook" | "server-env" | "oauth-token";

export type PlatformSpec = {
  id: SocialPlatformId;
  name: string;
  shortLabel: string;
  accent: string;
  maxCaptionChars: number;
  maxTitleChars: number;
  recommendedAspect: string;
  envVarName: string;
  apiEndpointDoc: string;
  apiSteps: string[];
};

export const PLATFORM_SPECS: Record<SocialPlatformId, PlatformSpec> = {
  tiktok: {
    id: "tiktok",
    name: "TikTok Content Posting",
    shortLabel: "TikTok",
    accent: "#ff2a51",
    maxCaptionChars: 2200,
    maxTitleChars: 150,
    recommendedAspect: "9:16 / 16:9 Video",
    envVarName: "TIKTOK_ACCESS_TOKEN",
    apiEndpointDoc: "https://open.tiktokapis.com/v2/post/publish/video/init/",
    apiSteps: [
      "Create an app in developers.tiktok.com and enable the Content Posting API (video.publish & video.upload scopes).",
      "Complete OAuth 2.0 user authorization to obtain an access token, or connect a Buffer / Make / Zapier HTTPS webhook bridge.",
      "Set TIKTOK_ACCESS_TOKEN in Vercel / server env for direct token mode, or paste your HTTPS automation webhook URL below.",
    ],
  },
  youtube: {
    id: "youtube",
    name: "YouTube Data API v3",
    shortLabel: "YouTube",
    accent: "#ef4444",
    maxCaptionChars: 5000,
    maxTitleChars: 100,
    recommendedAspect: "1920x1080 60fps MP4/WebM",
    envVarName: "YOUTUBE_ACCESS_TOKEN",
    apiEndpointDoc: "https://www.googleapis.com/upload/youtube/v3/videos",
    apiSteps: [
      "Enable YouTube Data API v3 in Google Cloud Console and configure your OAuth 2.0 consent screen.",
      "Authorize the https://www.googleapis.com/auth/youtube.upload scope for resumable 1080p video uploads.",
      "Add YOUTUBE_ACCESS_TOKEN in server environment variables or connect a webhook bridge for automated channel posting.",
    ],
  },
  facebook: {
    id: "facebook",
    name: "Facebook Graph Video API",
    shortLabel: "Facebook",
    accent: "#3b82f6",
    maxCaptionChars: 63206,
    maxTitleChars: 255,
    recommendedAspect: "16:9 / 1:1 HD Video",
    envVarName: "META_PAGE_ACCESS_TOKEN",
    apiEndpointDoc: "https://graph-video.facebook.com/v20.0/{page-id}/videos",
    apiSteps: [
      "Create a Meta for Developers app and request pages_manage_posts + pages_read_engagement permissions.",
      "Generate a long-lived Page Access Token for your Radio / DJ Facebook Page and copy your numeric Page ID.",
      "Store META_PAGE_ACCESS_TOKEN in server environment variables or configure an HTTPS webhook relay.",
    ],
  },
  instagram: {
    id: "instagram",
    name: "Instagram Reels Graph API",
    shortLabel: "Instagram",
    accent: "#e838f5",
    maxCaptionChars: 2200,
    maxTitleChars: 100,
    recommendedAspect: "9:16 Reels / 1:1 Feed",
    envVarName: "INSTAGRAM_ACCESS_TOKEN",
    apiEndpointDoc: "https://graph.facebook.com/v20.0/{ig-user-id}/media",
    apiSteps: [
      "Switch your Instagram profile to Creator or Business and link it to a Facebook Page.",
      "Use Meta Graph API with instagram_content_publish scope to create a REELS container and publish media_publish.",
      "Provide INSTAGRAM_ACCESS_TOKEN in server environment variables or link a Buffer / Make HTTPS webhook.",
    ],
  },
  x: {
    id: "x",
    name: "X (Twitter) Posts API v2",
    shortLabel: "X / Twitter",
    accent: "#06b6d4",
    maxCaptionChars: 280,
    maxTitleChars: 120,
    recommendedAspect: "16:9 Clip + Track Metadata",
    envVarName: "X_BEARER_TOKEN",
    apiEndpointDoc: "https://api.x.com/2/tweets",
    apiSteps: [
      "Create a Project & App in developer.x.com with Read & Write OAuth 2.0 permissions (tweet.write scope).",
      "Configure X_BEARER_TOKEN in server environment variables for live text/tracklist posting, or route video clips via webhook.",
      "Keep post captions concise (under 280 characters) using the X Compact template preset.",
    ],
  },
  buffer: {
    id: "buffer",
    name: "Buffer Queue / Universal Webhook",
    shortLabel: "Buffer / Webhook",
    accent: "#10b981",
    maxCaptionChars: 5000,
    maxTitleChars: 200,
    recommendedAspect: "Multi-Channel Queue",
    envVarName: "BUFFER_WEBHOOK_URL",
    apiEndpointDoc: "https://hooks.zapier.com/... or Buffer GraphQL / Webhook",
    apiSteps: [
      "Create a Buffer channel queue or an automation workflow (Buffer / Make / n8n / Zapier) with an HTTPS Webhook trigger.",
      "Paste the HTTPS Webhook URL in your Social Profile below (or set BUFFER_WEBHOOK_URL in server env).",
      "OutLawZ dispatches complete JSON metadata (title, artist, station, BPM, tracklist cue marks, hashtags, schedule ISO timestamp).",
    ],
  },
};

export type SocialProfile = {
  id: string;
  platform: SocialPlatformId;
  accountName: string;
  handle: string;
  authMode: AuthMode;
  webhookUrl: string;
  channelId: string;
  notes: string;
  enabled: boolean;
  lastTestedAt?: number;
  lastTestStatus?: "ok" | "error" | "env-ready";
  lastTestMessage?: string;
};

export type PostingTemplate = {
  id: string;
  name: string;
  platform: SocialPlatformId | "all";
  titlePattern: string;
  captionPattern: string;
  defaultTags: string[];
  visibility: "public" | "unlisted" | "private";
  isBuiltIn?: boolean;
};

export type PostStatus = "queued" | "publishing" | "published" | "failed" | "exported";

export type ScheduledPost = {
  id: string;
  takeIds: string[];
  takeTitles: string[];
  profileIds: string[];
  templateId: string;
  title: string;
  caption: string;
  tags: string[];
  visibility: "public" | "unlisted" | "private";
  scheduledAt: number; // epoch ms
  status: PostStatus;
  resultLog?: string;
  createdAt: number;
  updatedAt: number;
};

export const BUILTIN_TEMPLATES: PostingTemplate[] = [
  {
    id: "tpl-tiktok-clip",
    name: "TikTok High-Energy Drop",
    platform: "tiktok",
    titlePattern: "{title} - {artist} ({station})",
    captionPattern:
      "Live capture from {station} [{bpm}]\nTrack: {title} - {artist}\nRecorded in 1080p60 on OutLawZ Studio\n\n{tags}",
    defaultTags: ["OutLawZ", "MassiveRadio", "ElectronicMusic", "DJSet", "LiveStream", "FYP"],
    visibility: "public",
    isBuiltIn: true,
  },
  {
    id: "tpl-youtube-1080p",
    name: "YouTube 1080p Studio Upload",
    platform: "youtube",
    titlePattern: "{title} - {artist} | {station} Live Recording ({bpm})",
    captionPattern:
      "Captured live on {station} via OutLawZ Massive Radio Recorder.\n\nDuration: {duration} | Format: {format}\nBPM Lock: {bpm}\n\nTracklist & Cue Marks:\n{tracklist}\n\n{tags}",
    defaultTags: ["OutLawZ", "MassiveDance", "ClubMix", "1080p60", "RadioRecorder"],
    visibility: "public",
    isBuiltIn: true,
  },
  {
    id: "tpl-facebook-broadcast",
    name: "Facebook Page Broadcast",
    platform: "facebook",
    titlePattern: "On Air: {title} - {artist} — {station}",
    captionPattern:
      "Fresh broadcast archive from {station}!\nFeaturing: {title} - {artist} ({duration})\n\nTracks featured:\n{tracklist}\n\n{tags}",
    defaultTags: ["OutLawZRadio", "LiveBroadcast", "DanceMusic", "AudioArchive"],
    visibility: "public",
    isBuiltIn: true,
  },
  {
    id: "tpl-instagram-reels",
    name: "Instagram Reels Visualizer",
    platform: "instagram",
    titlePattern: "{title} · {artist}",
    captionPattern:
      "{title} — {artist}\nLive off {station} ({bpm}) with LED Light Tron spectrum.\n\n{tags}",
    defaultTags: ["Reels", "Synthwave", "EDM", "OutLawZ", "AudioVisualizer"],
    visibility: "public",
    isBuiltIn: true,
  },
  {
    id: "tpl-x-compact",
    name: "X / Twitter Compact Drop",
    platform: "x",
    titlePattern: "{title} - {artist}",
    captionPattern: "Now Archived: {title} - {artist} ({duration}) on {station} [{bpm}] {tags}",
    defaultTags: ["NowPlaying", "OutLawZ", "Radio"],
    visibility: "public",
    isBuiltIn: true,
  },
  {
    id: "tpl-buffer-multi",
    name: "Buffer Multi-Network Queue",
    platform: "buffer",
    titlePattern: "{title} - {artist} [{station}]",
    captionPattern:
      "Multi-Song Broadcast Package ({count} track(s))\nStation: {station}\nFeatured: {title} — {artist}\nTotal Runtime: {duration}\n\nCue Sheet:\n{tracklist}\n\n{tags}",
    defaultTags: ["OutLawZ", "RadioMix", "BufferQueue", "Dance"],
    visibility: "public",
    isBuiltIn: true,
  },
];

export const DEFAULT_PROFILES: SocialProfile[] = [
  {
    id: "prof-buffer-default",
    platform: "buffer",
    accountName: "Buffer Automation Queue",
    handle: "@outlawz.studio",
    authMode: "webhook",
    webhookUrl: "",
    channelId: "default-queue",
    notes: "Routes scheduled posts & metadata to Buffer / Make / Zapier / n8n.",
    enabled: true,
  },
];

export function extractAllTakeTags(take: TakeMeta): {
  title: string;
  artist: string;
  station: string;
  formatLabel: string;
  durationLabel: string;
  sizeLabel: string;
  bpmLabel: string;
  bitrateLabel: string;
  lightingLabel: string;
  vizLabel: string;
  cueMarks: string[];
  hashtags: string[];
} {
  const title = (take.trackTitle || take.tracks[0]?.title || take.stationName).trim();
  const artist = (take.artist || "Massive Radio Stream").trim();
  const station = take.stationName.trim();
  const durationLabel = formatDuration(Math.max(0, take.endedAt - take.startedAt));
  const sizeLabel = formatBytes(take.bytes);
  const formatLabel = take.mediaType === "video" ? "1080p60 Video" : "MP3 + ID3v2.3";
  const bpmLabel = take.bpm ? `${take.bpm} BPM` : "Variable BPM";
  const bitrateLabel = take.bitrate ? `${take.bitrate} kbps` : "192 kbps";
  const lightingLabel = take.lightingPreset || "Cyber RGB";
  const vizLabel = take.vizMode || "Spectrum";
  const cueMarks = take.tracks.map((m) => `${formatDuration(m.t)} — ${m.title}`);

  const cleanTag = (raw: string) =>
    raw
      .replace(/[^a-zA-Z0-9]+/g, "")
      .trim()
      .slice(0, 28);

  const generated = new Set<string>(["OutLawZ", "MassiveRadio"]);
  const artistTag = cleanTag(artist);
  const stationTag = cleanTag(station);
  const titleTag = cleanTag(title.split("-")[0] || title);
  if (artistTag && artistTag.toLowerCase() !== "massiveradiostream") generated.add(artistTag);
  if (stationTag) generated.add(stationTag);
  if (titleTag) generated.add(titleTag);
  if (take.bpm) generated.add(`${take.bpm}BPM`);
  if (take.mediaType === "video") generated.add("1080p60");
  for (const t of take.tags ?? []) {
    const cleaned = cleanTag(t.replace(/^#/, ""));
    if (cleaned) generated.add(cleaned);
  }

  return {
    title,
    artist,
    station,
    formatLabel,
    durationLabel,
    sizeLabel,
    bpmLabel,
    bitrateLabel,
    lightingLabel,
    vizLabel,
    cueMarks,
    hashtags: Array.from(generated),
  };
}

export function compilePostTemplate(
  template: PostingTemplate,
  selectedTakes: TakeMeta[],
  extraTags: string[] = [],
): { title: string; caption: string; tags: string[] } {
  if (selectedTakes.length === 0) {
    const tagsList = Array.from(new Set([...template.defaultTags, ...extraTags])).map((t) =>
      t.startsWith("#") ? t : `#${t}`,
    );
    return {
      title: "OutLawZ Studio Recording",
      caption: template.captionPattern
        .replaceAll("{title}", "Live Studio Mix")
        .replaceAll("{artist}", "OutLawZ")
        .replaceAll("{station}", "Massive Dance")
        .replaceAll("{bpm}", "128 BPM")
        .replaceAll("{duration}", "00:00")
        .replaceAll("{format}", "1080p60 Video")
        .replaceAll("{count}", "0")
        .replaceAll("{tracklist}", "• Waiting for recording selection")
        .replaceAll("{tags}", tagsList.join(" ")),
      tags: tagsList.map((t) => t.replace(/^#/, "")),
    };
  }

  const primary = selectedTakes[0];
  const primaryInfo = extractAllTakeTags(primary);
  const totalDurationMs = selectedTakes.reduce(
    (sum, t) => sum + Math.max(0, t.endedAt - t.startedAt),
    0,
  );
  const allTracks: string[] = [];
  selectedTakes.forEach((t, idx) => {
    const info = extractAllTakeTags(t);
    if (t.tracks.length > 0) {
      t.tracks.forEach((m) => allTracks.push(`• [${formatDuration(m.t)}] ${m.title}`));
    } else {
      allTracks.push(`• #${idx + 1} ${info.artist} — ${info.title} (${info.durationLabel})`);
    }
  });

  const mergedTagSet = new Set<string>([
    ...template.defaultTags,
    ...primaryInfo.hashtags,
    ...extraTags.map((t) => t.replace(/^#/, "").trim()).filter(Boolean),
  ]);
  const hashLine = Array.from(mergedTagSet)
    .map((t) => (t.startsWith("#") ? t : `#${t}`))
    .join(" ");

  const titleValue =
    selectedTakes.length > 1
      ? `${primaryInfo.title} (+${selectedTakes.length - 1} more)`
      : primaryInfo.title;

  const replaceTokens = (pattern: string) =>
    pattern
      .replaceAll("{title}", titleValue)
      .replaceAll("{artist}", primaryInfo.artist)
      .replaceAll("{station}", primaryInfo.station)
      .replaceAll("{bpm}", primaryInfo.bpmLabel)
      .replaceAll("{duration}", formatDuration(totalDurationMs))
      .replaceAll("{format}", primaryInfo.formatLabel)
      .replaceAll("{count}", String(selectedTakes.length))
      .replaceAll("{tracklist}", allTracks.slice(0, 12).join("\n"))
      .replaceAll("{tags}", hashLine);

  return {
    title: replaceTokens(template.titlePattern).trim(),
    caption: replaceTokens(template.captionPattern).trim(),
    tags: Array.from(mergedTagSet),
  };
}
