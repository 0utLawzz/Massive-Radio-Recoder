import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Copy,
  Download,
  Film,
  Globe,
  Hash,
  KeyRound,
  Music,
  Play,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Square,
  Tag,
  Trash2,
  Webhook,
  XCircle,
} from "lucide-react";
import { downloadBlob, formatBytes, formatDuration } from "@/lib/format";
import { getTakeBlob, updateTakeMeta, type TakeMeta } from "@/lib/library";
import {
  BUILTIN_TEMPLATES,
  compilePostTemplate,
  DEFAULT_PROFILES,
  extractAllTakeTags,
  PLATFORM_SPECS,
  type AuthMode,
  type PostingTemplate,
  type ScheduledPost,
  type SocialPlatformId,
  type SocialProfile,
} from "@/lib/social-publish";
import {
  dispatchSocialPost,
  getSocialEnvReadiness,
  testSocialProfile,
} from "@/lib/social-publish.fn";
import type { SocialEnvReadiness } from "@/lib/social-publish.server";
import type { BattlestationTheme } from "@/lib/video-composition";

const STORAGE_PROFILES = "outlawz_social_profiles_v1";
const STORAGE_TEMPLATES = "outlawz_social_templates_v1";
const STORAGE_QUEUE = "outlawz_social_queue_v1";

function toLocalDateTimeInput(epochMs: number): string {
  const d = new Date(epochMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type SocialStudioProps = {
  takes: TakeMeta[];
  onTakesUpdated: () => Promise<void>;
  preselectedTakeIds?: string[];
  theme: BattlestationTheme;
  activeLogoUrl: string;
  onLog?: (msg: string) => void;
};

export function SocialStudio({
  takes,
  onTakesUpdated,
  preselectedTakeIds = [],
  theme,
  activeLogoUrl,
  onLog,
}: SocialStudioProps) {
  const SOCIAL_THEME_MAP: Record<
    BattlestationTheme,
    { text: string; bg: string; border: string }
  > = {
    gold: { text: "text-[#ff9900]", bg: "bg-[#ff9900]", border: "border-[#ff9900]" },
    cyan: { text: "text-[#00f0ff]", bg: "bg-[#00f0ff]", border: "border-[#00f0ff]" },
    purple: { text: "text-[#c026d3]", bg: "bg-[#c026d3] text-white", border: "border-[#c026d3]" },
    crimson: { text: "text-[#ef4444]", bg: "bg-[#ef4444] text-white", border: "border-[#ef4444]" },
    emerald: { text: "text-[#10b981]", bg: "bg-[#10b981]", border: "border-[#10b981]" },
    vaporwave: { text: "text-[#ff3ca6]", bg: "bg-[#ff3ca6] text-white", border: "border-[#ff3ca6]" },
    royal: { text: "text-[#eab308]", bg: "bg-[#eab308]", border: "border-[#eab308]" },
  };
  const { text: accentText, bg: accentBg, border: accentBorder } = SOCIAL_THEME_MAP[theme];

  // 1. Recording / Song Selection & Filtering
  const [mediaFilter, setMediaFilter] = useState<"all" | "video" | "audio">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTakeIds, setSelectedTakeIds] = useState<string[]>(preselectedTakeIds);
  const [previewState, setPreviewState] = useState<{
    id: string;
    url: string;
    mediaType: "audio" | "video";
    title: string;
  } | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  // Sync preselected take IDs when navigated from Vault or Pending card
  useEffect(() => {
    if (preselectedTakeIds.length > 0) {
      setSelectedTakeIds(preselectedTakeIds);
    }
  }, [preselectedTakeIds]);

  // Revoke preview URL on unmount
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  // Auto-select latest recording if none selected yet and takes exist
  useEffect(() => {
    if (selectedTakeIds.length === 0 && takes.length > 0) {
      setSelectedTakeIds([takes[0].id]);
    }
  }, [takes, selectedTakeIds.length]);

  const filteredTakes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return takes.filter((t) => {
      if (mediaFilter === "video" && t.mediaType !== "video") return false;
      if (mediaFilter === "audio" && t.mediaType === "video") return false;
      if (!q) return true;
      const hay = `${t.trackTitle ?? ""} ${t.artist ?? ""} ${t.stationName} ${(t.tags ?? []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [takes, mediaFilter, searchQuery]);

  const selectedTakes = useMemo(
    () => takes.filter((t) => selectedTakeIds.includes(t.id)),
    [takes, selectedTakeIds],
  );
  const primaryTake = selectedTakes[0] ?? null;
  const primaryTagsInfo = useMemo(() => (primaryTake ? extractAllTakeTags(primaryTake) : null), [primaryTake]);

  // 2. Profiles, Custom Templates & Schedule Queue (hydrated from localStorage)
  const [profiles, setProfiles] = useState<SocialProfile[]>(DEFAULT_PROFILES);
  const [customTemplates, setCustomTemplates] = useState<PostingTemplate[]>([]);
  const [queue, setQueue] = useState<ScheduledPost[]>([]);
  const [envReady, setEnvReady] = useState<SocialEnvReadiness | null>(null);

  useEffect(() => {
    try {
      const p = window.localStorage.getItem(STORAGE_PROFILES);
      if (p) {
        const parsed = JSON.parse(p) as SocialProfile[];
        if (Array.isArray(parsed) && parsed.length > 0) setProfiles(parsed);
      }
      const t = window.localStorage.getItem(STORAGE_TEMPLATES);
      if (t) {
        const parsed = JSON.parse(t) as PostingTemplate[];
        if (Array.isArray(parsed)) setCustomTemplates(parsed);
      }
      const q = window.localStorage.getItem(STORAGE_QUEUE);
      if (q) {
        const parsed = JSON.parse(q) as ScheduledPost[];
        if (Array.isArray(parsed)) setQueue(parsed);
      }
    } catch {
      // Ignore storage errors
    }
    void getSocialEnvReadiness()
      .then((res) => setEnvReady(res))
      .catch(() => setEnvReady(null));
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PROFILES, JSON.stringify(profiles));
    } catch {
      // Ignore
    }
  }, [profiles]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_TEMPLATES, JSON.stringify(customTemplates));
    } catch {
      // Ignore
    }
  }, [customTemplates]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_QUEUE, JSON.stringify(queue));
    } catch {
      // Ignore
    }
  }, [queue]);

  const allTemplates = useMemo(() => [...BUILTIN_TEMPLATES, ...customTemplates], [customTemplates]);

  // 3. Composer State
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(BUILTIN_TEMPLATES[0].id);
  const activeTemplate = useMemo(
    () => allTemplates.find((t) => t.id === selectedTemplateId) ?? BUILTIN_TEMPLATES[0],
    [allTemplates, selectedTemplateId],
  );

  const [selectedProfileIds, setSelectedProfileIds] = useState<string[]>([DEFAULT_PROFILES[0].id]);
  const [postTitle, setPostTitle] = useState("");
  const [postCaption, setPostCaption] = useState("");
  const [extraTagInput, setExtraTagInput] = useState("");
  const [customHashtags, setCustomHashtags] = useState<string[]>([]);
  const [visibility, setVisibility] = useState<"public" | "unlisted" | "private">("public");
  const [scheduleInput, setScheduleInput] = useState("");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [publishingNow, setPublishingNow] = useState(false);

  // New Profile / API Setup Drawer State
  const [setupPlatform, setSetupPlatform] = useState<SocialPlatformId>("tiktok");
  const [newAccName, setNewAccName] = useState("");
  const [newHandle, setNewHandle] = useState("");
  const [newAuthMode, setNewAuthMode] = useState<AuthMode>("webhook");
  const [newWebhookUrl, setNewWebhookUrl] = useState("");
  const [newChannelId, setNewChannelId] = useState("");
  const [testingProfileId, setTestingProfileId] = useState<string | null>(null);

  // Custom Template Creation Modal/Inline Form
  const [showNewTplForm, setShowNewTplForm] = useState(false);
  const [newTplName, setNewTplName] = useState("");

  // Initialize schedule input client-side cleanly (hydration-safe)
  useEffect(() => {
    if (!scheduleInput) {
      setScheduleInput(toLocalDateTimeInput(Date.now() + 15 * 60 * 1000));
    }
  }, [scheduleInput]);

  // Ensure selectedProfileIds stay valid
  useEffect(() => {
    if (profiles.length > 0 && selectedProfileIds.length === 0) {
      setSelectedProfileIds([profiles[0].id]);
    }
  }, [profiles, selectedProfileIds.length]);

  // Re-compile composer text when template or selected songs change
  const applyCompiledTemplate = (tpl: PostingTemplate, takesForTpl: TakeMeta[], extraTags: string[]) => {
    const compiled = compilePostTemplate(tpl, takesForTpl, extraTags);
    setPostTitle(compiled.title);
    setPostCaption(compiled.caption);
    setCustomHashtags(compiled.tags);
    setVisibility(tpl.visibility);
  };

  useEffect(() => {
    applyCompiledTemplate(activeTemplate, selectedTakes, []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTemplateId, selectedTakeIds.join(",")]);

  // Background Queue Auto-Runner (checks every 15s for due scheduled posts)
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;
  const takesRef = useRef(takes);
  takesRef.current = takes;

  const executeQueuedPost = async (item: ScheduledPost) => {
    setQueue((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, status: "publishing", updatedAt: Date.now() } : q)),
    );

    const targets = profilesRef.current.filter((p) => item.profileIds.includes(p.id));
    if (targets.length === 0) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: "failed", resultLog: "No active social profiles selected.", updatedAt: Date.now() }
            : q,
        ),
      );
      return;
    }

    const postTakes = takesRef.current
      .filter((t) => item.takeIds.includes(t.id))
      .map((t) => ({
        id: t.id,
        title: t.trackTitle || t.stationName,
        artist: t.artist || "Massive Radio Stream",
        stationName: t.stationName,
        mediaType: (t.mediaType === "video" ? "video" : "audio") as "audio" | "video",
        durationMs: Math.max(0, t.endedAt - t.startedAt),
        bytes: t.bytes,
        bpm: t.bpm ?? null,
        tracks: t.tracks,
      }));

    const logs: string[] = [];
    let anySuccess = false;
    let anyFailure = false;

    for (const prof of targets) {
      try {
        const res = await dispatchSocialPost({
          data: {
            profileId: prof.id,
            platform: prof.platform,
            accountName: prof.accountName,
            authMode: prof.authMode,
            webhookUrl: prof.webhookUrl,
            channelId: prof.channelId,
            title: item.title,
            caption: item.caption,
            tags: item.tags,
            visibility: item.visibility,
            scheduledAt: item.scheduledAt,
            takes: postTakes,
          },
        });
        anySuccess = true;
        logs.push(`${prof.accountName}: ${res.message}`);
      } catch (err) {
        anyFailure = true;
        logs.push(`${prof.accountName}: ${err instanceof Error ? err.message : "Dispatch failed"}`);
      }
    }

    const finalStatus = anySuccess && !anyFailure ? "published" : anySuccess ? "published" : "failed";
    setQueue((prev) =>
      prev.map((q) =>
        q.id === item.id
          ? { ...q, status: finalStatus, resultLog: logs.join(" | "), updatedAt: Date.now() }
          : q,
      ),
    );
    onLog?.(`SOCIAL_DISPATCH_${finalStatus.toUpperCase()}: ${item.title} (${logs[0] ?? ""})`);
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      const due = queueRef.current.filter((item) => item.status === "queued" && item.scheduledAt <= now);
      for (const item of due) {
        void executeQueuedPost(item);
      }
    }, 15000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function togglePreview(take: TakeMeta) {
    if (previewState?.id === take.id) {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setPreviewState(null);
      return;
    }
    const blob = await getTakeBlob(take.id);
    if (!blob) {
      setStatusError("Recording binary not found in local IndexedDB vault.");
      return;
    }
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    const url = URL.createObjectURL(blob);
    previewUrlRef.current = url;
    setPreviewState({
      id: take.id,
      url,
      mediaType: take.mediaType === "video" ? "video" : "audio",
      title: take.trackTitle || take.stationName,
    });
  }

  function toggleTakeSelection(id: string) {
    setSelectedTakeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function addHashtagToTake() {
    const raw = extraTagInput.trim().replace(/^#/, "").replace(/\s+/g, "");
    if (!raw) return;
    setExtraTagInput("");
    const updatedList = Array.from(new Set([...customHashtags, raw]));
    setCustomHashtags(updatedList);
    if (primaryTake) {
      const nextTakeTags = Array.from(new Set([...(primaryTake.tags ?? []), raw]));
      await updateTakeMeta({ ...primaryTake, tags: nextTakeTags });
      await onTakesUpdated();
    }
  }

  async function removeHashtag(tag: string) {
    setCustomHashtags((prev) => prev.filter((t) => t !== tag));
    if (primaryTake && primaryTake.tags?.includes(tag)) {
      await updateTakeMeta({ ...primaryTake, tags: primaryTake.tags.filter((t) => t !== tag) });
      await onTakesUpdated();
    }
  }

  function addSocialProfile() {
    setStatusError(null);
    const spec = PLATFORM_SPECS[setupPlatform];
    const acc = newAccName.trim() || `${spec.shortLabel} Channel`;
    const handle = newHandle.trim() || `@outlawz.${setupPlatform}`;
    const created: SocialProfile = {
      id: `prof-${Date.now()}`,
      platform: setupPlatform,
      accountName: acc,
      handle,
      authMode: newAuthMode,
      webhookUrl: newWebhookUrl.trim(),
      channelId: newChannelId.trim(),
      notes: spec.apiEndpointDoc,
      enabled: true,
    };
    setProfiles((prev) => [...prev, created]);
    setSelectedProfileIds((prev) => Array.from(new Set([...prev, created.id])));
    setNewAccName("");
    setNewHandle("");
    setNewWebhookUrl("");
    setNewChannelId("");
    setStatusNotice(`Added ${acc} (${spec.shortLabel}) to Social Profiles.`);
    onLog?.(`SOCIAL_PROFILE_ADDED: ${spec.shortLabel} // ${acc}`);
  }

  async function handleTestProfile(profile: SocialProfile) {
    setTestingProfileId(profile.id);
    setStatusError(null);
    try {
      const res = await testSocialProfile({
        data: {
          platform: profile.platform,
          authMode: profile.authMode,
          webhookUrl: profile.webhookUrl,
        },
      });
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === profile.id
            ? { ...p, lastTestedAt: Date.now(), lastTestStatus: res.status, lastTestMessage: res.message }
            : p,
        ),
      );
      if (res.ok) setStatusNotice(res.message);
      else setStatusError(res.message);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : "Test failed");
    } finally {
      setTestingProfileId(null);
    }
  }

  function saveCustomTemplate() {
    const name = newTplName.trim();
    if (!name) return;
    const tpl: PostingTemplate = {
      id: `tpl-custom-${Date.now()}`,
      name,
      platform: activeTemplate.platform,
      titlePattern: postTitle || "{artist} — {title}",
      captionPattern: postCaption || "{title}\n\n{tags}",
      defaultTags: customHashtags.slice(0, 12),
      visibility,
      isBuiltIn: false,
    };
    setCustomTemplates((prev) => [...prev, tpl]);
    setSelectedTemplateId(tpl.id);
    setNewTplName("");
    setShowNewTplForm(false);
    setStatusNotice(`Saved custom posting profile "${name}".`);
  }

  async function handleEnqueue(immediate: boolean) {
    setStatusError(null);
    setStatusNotice(null);
    if (selectedTakes.length === 0) {
      setStatusError("Select at least one recorded song or 1080p video from the Recording Library first.");
      return;
    }
    if (selectedProfileIds.length === 0) {
      setStatusError("Select at least one target Social Profile to publish or schedule.");
      return;
    }

    const scheduledMs = immediate
      ? Date.now()
      : Math.max(Date.now(), new Date(scheduleInput || Date.now()).getTime() || Date.now());

    const post: ScheduledPost = {
      id: `post-${Date.now()}`,
      takeIds: selectedTakes.map((t) => t.id),
      takeTitles: selectedTakes.map((t) => t.trackTitle || t.stationName),
      profileIds: selectedProfileIds,
      templateId: activeTemplate.id,
      title: postTitle.trim() || selectedTakes[0].trackTitle || selectedTakes[0].stationName,
      caption: postCaption.trim(),
      tags: customHashtags,
      visibility,
      scheduledAt: scheduledMs,
      status: "queued",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    setQueue((prev) => [post, ...prev]);

    if (immediate) {
      setPublishingNow(true);
      await executeQueuedPost(post);
      setPublishingNow(false);
      setStatusNotice("Social publish dispatched. Check Queue Log below for per-channel status.");
    } else {
      setStatusNotice(
        `Scheduled "${post.title}" for ${new Date(scheduledMs).toLocaleString()} across ${selectedProfileIds.length} profile(s).`,
      );
      onLog?.(`SOCIAL_SCHEDULED: ${post.title} @ ${new Date(scheduledMs).toLocaleTimeString()}`);
    }
  }

  function exportPublishBundle() {
    if (selectedTakes.length === 0) {
      setStatusError("Select at least one recording to export its publish bundle.");
      return;
    }
    const bundle = {
      exportedAt: new Date().toISOString(),
      generator: "OutLawZ Massive Radio Recorder // Social Publish Studio",
      template: activeTemplate.name,
      visibility,
      title: postTitle,
      caption: postCaption,
      hashtags: customHashtags.map((t) => `#${t}`),
      targetPlatforms: profiles
        .filter((p) => selectedProfileIds.includes(p.id))
        .map((p) => ({ platform: p.platform, accountName: p.accountName, handle: p.handle })),
      recordings: selectedTakes.map((t) => extractAllTakeTags(t)),
    };
    downloadBlob(
      new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }),
      `outlawz-social-bundle-${Date.now()}.json`,
    );
    setStatusNotice("Exported complete social publish package (.json with captions, tags & track metadata).");
  }

  // Compute strict platform character budget based on selected profiles
  const tightestCharLimit = useMemo(() => {
    const activeProfs = profiles.filter((p) => selectedProfileIds.includes(p.id));
    if (activeProfs.length === 0) return 2200;
    return Math.min(...activeProfs.map((p) => PLATFORM_SPECS[p.platform].maxCaptionChars));
  }, [profiles, selectedProfileIds]);

  const overCharLimit = postCaption.length > tightestCharLimit;
  const setupSpec = PLATFORM_SPECS[setupPlatform];

  return (
    <div className="relative z-10 flex flex-col gap-3">
      {/* Studio Top Strip */}
      <section className="rounded border border-[#334155] bg-[#11141a] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Share2 className={`h-5 w-5 ${accentText}`} />
          <div>
            <h2 className="font-syne text-base sm:text-lg font-extrabold text-white tracking-tight">
              SOCIAL PUBLISH & BUFFER SCHEDULER
            </h2>
            <p className="font-tech text-[11px] text-muted">
              PICK RECORDED SONGS OR 1080P VIDEOS · INSPECT ALL TAGS · APPLY PLATFORM TEMPLATES · SCHEDULE OR DISPATCH
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-tech text-xs">
          <span className="text-muted">
            LIBRARY: <strong className="text-white tabular-nums">{takes.length}</strong> RECORDINGS
          </span>
          <span className="text-[#334155]">|</span>
          <span className="text-muted">
            PROFILES: <strong className="text-white tabular-nums">{profiles.length}</strong>
          </span>
          <span className="text-[#334155]">|</span>
          <span className="text-muted">
            QUEUED: <strong className={`${accentText} tabular-nums`}>{queue.filter((q) => q.status === "queued").length}</strong>
          </span>
        </div>
      </section>

      {(statusError || statusNotice) && (
        <div
          className={`rounded border px-3.5 py-2 font-tech text-xs flex items-center justify-between gap-2 ${
            statusError
              ? "border-red-500/60 bg-red-950/40 text-red-200"
              : "border-emerald-500/50 bg-emerald-950/30 text-emerald-200"
          }`}
        >
          <span>{statusError || statusNotice}</span>
          <button
            type="button"
            onClick={() => {
              setStatusError(null);
              setStatusNotice(null);
            }}
            className="text-white/70 hover:text-white underline text-[11px]"
          >
            DISMISS
          </button>
        </div>
      )}

      {/* 3-Column Rack Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* LEFT COLUMN (4 cols): Song & Video Picker + All Tags Inspector */}
        <section className="xl:col-span-4 rounded border border-[#334155] bg-[#11141a] p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[#334155] pb-2">
            <div className="flex items-center gap-2">
              <Film className={`h-4 w-4 ${accentText}`} />
              <h3 className="font-syne text-sm font-bold text-white uppercase">1. Choose Songs / Recordings</h3>
            </div>
            <div className="flex items-center gap-1 font-tech text-[10px]">
              {(["all", "video", "audio"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setMediaFilter(f)}
                  className={`px-2 py-0.5 rounded-[2px] border uppercase ${
                    mediaFilter === f
                      ? `${accentBg} text-black border-transparent font-bold`
                      : "border-[#334155] bg-[#090b0e] text-muted hover:text-white"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter song, artist, station, or tag..."
              className="flex-1 bg-[#090b0e] border border-[#334155] rounded-[3px] px-2.5 py-1.5 font-tech text-xs text-white placeholder:text-slate-500 focus:border-white/50 outline-none"
            />
            {takes.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedTakeIds((prev) =>
                    prev.length === filteredTakes.length ? [] : filteredTakes.map((t) => t.id),
                  )
                }
                className="px-2 py-1.5 rounded-[3px] border border-[#334155] bg-[#090b0e] font-tech text-[10px] text-slate-300 hover:text-white whitespace-nowrap"
              >
                {selectedTakeIds.length === filteredTakes.length && filteredTakes.length > 0 ? "CLEAR" : "ALL"}
              </button>
            )}
          </div>

          {previewState && (
            <div className="rounded-[3px] border border-[#334155] bg-black p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between font-tech text-[11px]">
                <span className="text-white truncate">{previewState.title}</span>
                <button
                  type="button"
                  onClick={() => setPreviewState(null)}
                  className="text-muted hover:text-white text-[10px]"
                >
                  CLOSE
                </button>
              </div>
              {previewState.mediaType === "video" ? (
                <video
                  src={previewState.url}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-44 rounded bg-black object-contain"
                />
              ) : (
                <audio src={previewState.url} controls autoPlay className="w-full h-9" />
              )}
            </div>
          )}

          <div className="max-h-64 overflow-y-auto divide-y divide-[#334155]/60 border border-[#334155]/70 rounded-[3px] bg-[#090b0e]">
            {filteredTakes.length === 0 ? (
              <div className="p-4 text-center font-tech text-xs text-muted">
                No recordings match. Record any track on the Player Deck and archive it to publish.
              </div>
            ) : (
              filteredTakes.map((take) => {
                const selected = selectedTakeIds.includes(take.id);
                const isVideo = take.mediaType === "video";
                const dur = formatDuration(Math.max(0, take.endedAt - take.startedAt));
                return (
                  <div
                    key={take.id}
                    className={`p-2 flex items-center gap-2.5 transition-colors ${
                      selected ? "bg-[#161b24]" : "hover:bg-[#11141a]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTakeSelection(take.id)}
                      className="text-muted hover:text-white shrink-0"
                      aria-label={`Select ${take.trackTitle || take.stationName}`}
                    >
                      {selected ? <CheckSquare className={`h-4 w-4 ${accentText}`} /> : <Square className="h-4 w-4" />}
                    </button>
                    <img
                      src={take.artworkDataUrl || activeLogoUrl}
                      alt={take.trackTitle || take.stationName}
                      className="h-9 w-9 rounded-[2px] object-cover border border-[#334155] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-tech text-xs font-bold text-white truncate">
                        {take.trackTitle || take.stationName}
                      </p>
                      <p className="font-tech text-[10px] text-muted truncate tabular-nums">
                        {isVideo ? "VIDEO 1080P" : "MP3"} · {take.artist || take.stationName} · {dur} · {formatBytes(take.bytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void togglePreview(take)}
                      className="px-2 py-1 rounded-[2px] border border-[#334155] bg-[#11141a] font-tech text-[10px] text-slate-200 hover:text-white shrink-0 inline-flex items-center gap-1"
                    >
                      {isVideo ? <Film className="h-3 w-3" /> : <Music className="h-3 w-3" />}
                      <span>{previewState?.id === take.id ? "STOP" : "PLAY"}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Complete Recording Tag Inspector & Editor */}
          <div className="border-t border-[#334155] pt-3 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Tag className={`h-3.5 w-3.5 ${accentText}`} />
              <h4 className="font-syne text-xs font-bold text-white uppercase">Recording Tags & Metadata</h4>
            </div>

            {primaryTagsInfo ? (
              <div className="bg-[#090b0e] border border-[#334155] rounded-[3px] p-2.5 font-tech text-[11px] flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <div>
                    <span className="text-slate-500">TITLE: </span>
                    <span className="text-white">{primaryTagsInfo.title}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">ARTIST: </span>
                    <span className={accentText}>{primaryTagsInfo.artist}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">STATION: </span>
                    <span className="text-slate-200">{primaryTagsInfo.station}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">FORMAT: </span>
                    <span className="text-slate-200">{primaryTagsInfo.formatLabel}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">BPM: </span>
                    <span className="text-white tabular-nums">{primaryTagsInfo.bpmLabel}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">RUNTIME: </span>
                    <span className="text-white tabular-nums">
                      {primaryTagsInfo.durationLabel} · {primaryTagsInfo.sizeLabel}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">LIGHTING: </span>
                    <span className="text-slate-200">{primaryTagsInfo.lightingLabel}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">VISUALIZER: </span>
                    <span className="text-slate-200">{primaryTagsInfo.vizLabel}</span>
                  </div>
                </div>

                {primaryTagsInfo.cueMarks.length > 0 && (
                  <div className="border-t border-[#334155]/70 pt-1.5">
                    <p className="text-[10px] text-slate-400 uppercase mb-1">
                      Cue Track Marks ({primaryTagsInfo.cueMarks.length}):
                    </p>
                    <div className="max-h-20 overflow-y-auto space-y-0.5 text-[10px] text-slate-300 tabular-nums">
                      {primaryTagsInfo.cueMarks.map((m, idx) => (
                        <div key={idx} className="truncate">
                          {m}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-[#334155]/70 pt-2">
                  <p className="text-[10px] text-slate-400 uppercase mb-1.5 flex items-center gap-1">
                    <Hash className="h-3 w-3" />
                    <span>Social Tags (Click X to remove or add custom tag)</span>
                  </p>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {customHashtags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border border-[#334155] bg-[#161b24] text-[10px] text-slate-200"
                      >
                        <span>#{tag}</span>
                        <button
                          type="button"
                          onClick={() => void removeHashtag(tag)}
                          className="text-slate-400 hover:text-red-400"
                          aria-label={`Remove tag ${tag}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={extraTagInput}
                      onChange={(e) => setExtraTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void addHashtagToTake();
                        }
                      }}
                      placeholder="Add tag (e.g. Synthwave)"
                      className="flex-1 bg-[#11141a] border border-[#334155] rounded-[2px] px-2 py-1 text-[11px] text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void addHashtagToTake()}
                      className="px-2.5 py-1 rounded-[2px] border border-[#334155] bg-[#161b24] text-white text-[10px] font-bold hover:border-white/50"
                    >
                      + TAG
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="font-tech text-xs text-muted">Select a recording above to inspect its full ID3, BPM, and cue tags.</p>
            )}
          </div>
        </section>

        {/* CENTER COLUMN (4 cols): Buffer-Style Posting Templates & Schedule Composer */}
        <section className="xl:col-span-4 rounded border border-[#334155] bg-[#11141a] p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[#334155] pb-2">
            <h3 className="font-syne text-sm font-bold text-white uppercase">2. Posting Profile & Composer</h3>
            <button
              type="button"
              onClick={() => setShowNewTplForm((v) => !v)}
              className="px-2 py-0.5 rounded-[2px] border border-[#334155] bg-[#090b0e] font-tech text-[10px] text-slate-200 hover:text-white"
            >
              + SAVE TEMPLATE
            </button>
          </div>

          {showNewTplForm && (
            <div className="rounded-[3px] border border-[#334155] bg-[#090b0e] p-2.5 flex items-center gap-2">
              <input
                type="text"
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                placeholder="Template name (e.g. Friday Mix Reels)"
                className="flex-1 bg-[#11141a] border border-[#334155] rounded-[2px] px-2 py-1 font-tech text-xs text-white outline-none"
              />
              <button
                type="button"
                onClick={saveCustomTemplate}
                className={`px-2.5 py-1 rounded-[2px] font-tech text-[10px] font-bold text-black ${accentBg}`}
              >
                SAVE
              </button>
            </div>
          )}

          {/* Template Picker */}
          <div className="flex flex-col gap-1.5 font-tech text-xs">
            <div className="flex items-center justify-between text-[10px] text-muted uppercase">
              <span>Posting Profile / Platform Template</span>
              <button
                type="button"
                onClick={() => applyCompiledTemplate(activeTemplate, selectedTakes, customHashtags)}
                className={`${accentText} hover:underline`}
              >
                RE-APPLY TAGS
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {allTemplates.map((tpl) => {
                const active = tpl.id === selectedTemplateId;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedTemplateId(tpl.id)}
                    className={`px-2.5 py-1.5 rounded-[3px] border text-left transition-colors ${
                      active
                        ? `${accentBorder} bg-[#161b24] text-white font-bold`
                        : "border-[#334155] bg-[#090b0e] text-muted hover:text-white"
                    }`}
                  >
                    <span className="block text-[11px] truncate">{tpl.name}</span>
                    <span className="block text-[9px] uppercase text-slate-400">
                      {tpl.platform === "all" ? "MULTI-CHANNEL" : PLATFORM_SPECS[tpl.platform].shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Channels */}
          <div className="flex flex-col gap-1.5 font-tech text-xs">
            <span className="text-[10px] text-muted uppercase">Target Social Profiles ({selectedProfileIds.length} selected)</span>
            <div className="flex flex-wrap gap-1.5">
              {profiles.map((prof) => {
                const chosen = selectedProfileIds.includes(prof.id);
                const spec = PLATFORM_SPECS[prof.platform];
                return (
                  <button
                    key={prof.id}
                    type="button"
                    onClick={() =>
                      setSelectedProfileIds((prev) =>
                        prev.includes(prof.id) ? prev.filter((id) => id !== prof.id) : [...prev, prof.id],
                      )
                    }
                    className={`px-2.5 py-1 rounded-[3px] border text-[11px] inline-flex items-center gap-1.5 ${
                      chosen ? `${accentBorder} bg-[#161b24] text-white font-bold` : "border-[#334155] bg-[#090b0e] text-muted"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: spec.accent }} />
                    <span>{prof.accountName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title & Caption Inputs */}
          <div className="flex flex-col gap-2 font-tech text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-muted uppercase">Post Headline / Video Title</span>
              <input
                type="text"
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                className="bg-[#090b0e] border border-[#334155] rounded-[3px] px-2.5 py-1.5 text-white outline-none focus:border-white/50"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-muted uppercase">Caption & Auto-Injected Tags</span>
                <span className={`tabular-nums ${overCharLimit ? "text-red-400 font-bold" : "text-slate-400"}`}>
                  {postCaption.length} / {tightestCharLimit} chars
                </span>
              </div>
              <textarea
                rows={6}
                value={postCaption}
                onChange={(e) => setPostCaption(e.target.value)}
                className="bg-[#090b0e] border border-[#334155] rounded-[3px] px-2.5 py-2 text-white outline-none focus:border-white/50 resize-y leading-relaxed"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-muted uppercase">Visibility</span>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as "public" | "unlisted" | "private")}
                  className="bg-[#090b0e] border border-[#334155] rounded-[3px] px-2 py-1.5 text-white outline-none"
                >
                  <option value="public">PUBLIC</option>
                  <option value="unlisted">UNLISTED</option>
                  <option value="private">PRIVATE DRAFT</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] text-muted uppercase">Schedule Date / Time</span>
                <input
                  type="datetime-local"
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                  className="bg-[#090b0e] border border-[#334155] rounded-[3px] px-2 py-1.5 text-white outline-none"
                />
              </label>
            </div>

            {/* Quick Buffer-style schedule slots */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="text-slate-500">QUICK SLOTS:</span>
              {[
                { label: "+15m", ms: 15 * 60 * 1000 },
                { label: "+1h", ms: 60 * 60 * 1000 },
                { label: "+6h", ms: 6 * 60 * 60 * 1000 },
                { label: "+24h", ms: 24 * 60 * 60 * 1000 },
              ].map((slot) => (
                <button
                  key={slot.label}
                  type="button"
                  onClick={() => setScheduleInput(toLocalDateTimeInput(Date.now() + slot.ms))}
                  className="px-2 py-0.5 rounded-[2px] border border-[#334155] bg-[#090b0e] text-slate-300 hover:text-white"
                >
                  {slot.label}
                </button>
              ))}
            </div>
          </div>

          {/* Publish / Schedule / Export Actions */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#334155] font-tech text-xs">
            <button
              type="button"
              disabled={publishingNow}
              onClick={() => void handleEnqueue(true)}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[3px] font-bold text-black ${accentBg} hover:opacity-90 disabled:opacity-50`}
            >
              <Send className="h-3.5 w-3.5" />
              <span>{publishingNow ? "DISPATCHING..." : "PUBLISH NOW"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleEnqueue(false)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[3px] border border-emerald-500/50 bg-emerald-950/30 text-emerald-300 font-bold hover:bg-emerald-900/40"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>SCHEDULE POST</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(`${postTitle}\n\n${postCaption}`);
                setStatusNotice("Copied title, caption & hashtags to clipboard.");
              }}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[3px] border border-[#334155] bg-[#090b0e] text-slate-200 hover:text-white"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>COPY CAPTION</span>
            </button>
            <button
              type="button"
              onClick={exportPublishBundle}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-[3px] border border-[#334155] bg-[#090b0e] text-slate-200 hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>EXPORT BUNDLE</span>
            </button>
          </div>
        </section>

        {/* RIGHT COLUMN (4 cols): Social Profiles, API Setup Stepper & Buffer Queue */}
        <section className="xl:col-span-4 rounded border border-[#334155] bg-[#11141a] p-3.5 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[#334155] pb-2">
            <div className="flex items-center gap-2">
              <KeyRound className={`h-4 w-4 ${accentText}`} />
              <h3 className="font-syne text-sm font-bold text-white uppercase">3. Social Profiles & API Steps</h3>
            </div>
            <span className="font-tech text-[10px] text-emerald-400">HTTPS SSRF-GUARDED</span>
          </div>

          {/* Platform API Step-by-Step Setup */}
          <div className="flex flex-col gap-2 font-tech text-xs">
            <div className="flex flex-wrap gap-1">
              {(Object.keys(PLATFORM_SPECS) as SocialPlatformId[]).map((pid) => {
                const sp = PLATFORM_SPECS[pid];
                const isEnv = envReady?.[pid];
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setSetupPlatform(pid)}
                    className={`px-2 py-1 rounded-[2px] border text-[10px] inline-flex items-center gap-1 ${
                      setupPlatform === pid
                        ? `${accentBorder} bg-[#161b24] text-white font-bold`
                        : "border-[#334155] bg-[#090b0e] text-muted hover:text-white"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: sp.accent }} />
                    <span>{sp.shortLabel}</span>
                    {isEnv && <span className="text-emerald-400">●</span>}
                  </button>
                );
              })}
            </div>

            <div className="rounded-[3px] border border-[#334155] bg-[#090b0e] p-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white text-[11px]">{setupSpec.name}</span>
                <span className="text-[10px] text-slate-400">
                  ENV: <code className={accentText}>{setupSpec.envVarName}</code>{" "}
                  {envReady?.[setupPlatform] ? "(SET)" : "(UNSET)"}
                </span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-[10px] text-slate-300 leading-relaxed">
                {setupSpec.apiSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>

            {/* Add Profile Inputs */}
            <div className="rounded-[3px] border border-[#334155] bg-[#090b0e] p-2.5 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  placeholder={`Account Name (${setupSpec.shortLabel})`}
                  className="bg-[#11141a] border border-[#334155] rounded-[2px] px-2 py-1 text-[11px] text-white outline-none"
                />
                <input
                  type="text"
                  value={newHandle}
                  onChange={(e) => setNewHandle(e.target.value)}
                  placeholder="Handle (@outlawz)"
                  className="bg-[#11141a] border border-[#334155] rounded-[2px] px-2 py-1 text-[11px] text-white outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={newAuthMode}
                  onChange={(e) => setNewAuthMode(e.target.value as AuthMode)}
                  className="bg-[#11141a] border border-[#334155] rounded-[2px] px-2 py-1 text-[11px] text-white outline-none"
                >
                  <option value="webhook">Webhook Bridge (Buffer/Make/Zapier)</option>
                  <option value="server-env">Server Env ({setupSpec.envVarName})</option>
                </select>
                <input
                  type="text"
                  value={newChannelId}
                  onChange={(e) => setNewChannelId(e.target.value)}
                  placeholder="Channel / Page ID (optional)"
                  className="bg-[#11141a] border border-[#334155] rounded-[2px] px-2 py-1 text-[11px] text-white outline-none"
                />
              </div>

              {newAuthMode === "webhook" && (
                <input
                  type="url"
                  value={newWebhookUrl}
                  onChange={(e) => setNewWebhookUrl(e.target.value)}
                  placeholder="https://hooks.zapier.com/... or https://hook.us1.make.com/..."
                  className="bg-[#11141a] border border-[#334155] rounded-[2px] px-2 py-1 text-[11px] text-white outline-none font-mono"
                />
              )}

              <button
                type="button"
                onClick={addSocialProfile}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[2px] font-bold text-black text-[11px] ${accentBg}`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>ADD {setupSpec.shortLabel.toUpperCase()} PROFILE</span>
              </button>
            </div>
          </div>

          {/* Connected Profiles List */}
          <div className="flex flex-col gap-1.5 font-tech text-xs">
            <span className="text-[10px] text-muted uppercase">Configured Profiles ({profiles.length})</span>
            <div className="max-h-40 overflow-y-auto space-y-1.5">
              {profiles.map((prof) => {
                const sp = PLATFORM_SPECS[prof.platform];
                return (
                  <div
                    key={prof.id}
                    className="rounded-[3px] border border-[#334155] bg-[#090b0e] p-2 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-white font-bold text-[11px] truncate block">
                          {prof.accountName} <span className="text-slate-400 font-normal">({prof.handle})</span>
                        </span>
                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                          {prof.authMode === "webhook" ? <Webhook className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                          <span>
                            {sp.shortLabel} · {prof.authMode === "webhook" ? (prof.webhookUrl ? "HTTPS Hook Set" : "Needs Hook URL") : `Env: ${sp.envVarName}`}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={testingProfileId === prof.id}
                          onClick={() => void handleTestProfile(prof)}
                          className="px-2 py-0.5 rounded-[2px] border border-[#334155] bg-[#161b24] text-[10px] text-white hover:border-white/50 disabled:opacity-50"
                        >
                          {testingProfileId === prof.id ? "..." : "TEST"}
                        </button>
                        {profiles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setProfiles((prev) => prev.filter((p) => p.id !== prof.id))}
                            className="p-1 text-muted hover:text-red-400"
                            aria-label="Remove profile"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    {prof.lastTestMessage && (
                      <p
                        className={`text-[10px] ${
                          prof.lastTestStatus === "error" ? "text-red-400" : "text-emerald-400"
                        }`}
                      >
                        {prof.lastTestMessage}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Scheduled & Published Queue */}
          <div className="border-t border-[#334155] pt-2.5 flex flex-col gap-1.5 font-tech text-xs">
            <div className="flex items-center justify-between">
              <span className="font-syne text-xs font-bold text-white uppercase">Publish & Schedule Queue</span>
              {queue.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQueue((prev) => prev.filter((q) => q.status === "queued"))}
                  className="text-[10px] text-muted hover:text-white"
                >
                  CLEAR HISTORY
                </button>
              )}
            </div>

            <div className="max-h-48 overflow-y-auto space-y-1.5">
              {queue.length === 0 ? (
                <p className="text-[11px] text-muted bg-[#090b0e] border border-[#334155] rounded-[3px] p-2.5">
                  Queue is empty. Schedule a post or click PUBLISH NOW to dispatch.
                </p>
              ) : (
                queue.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[3px] border border-[#334155] bg-[#090b0e] p-2 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-white font-bold text-[11px] truncate">{item.title}</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase shrink-0 ${
                          item.status === "published"
                            ? "text-emerald-400"
                            : item.status === "failed"
                            ? "text-red-400"
                            : item.status === "publishing"
                            ? "text-cyan-400"
                            : accentText
                        }`}
                      >
                        {item.status === "published" ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : item.status === "failed" ? (
                          <XCircle className="h-3 w-3" />
                        ) : (
                          <RefreshCw className={`h-3 w-3 ${item.status === "publishing" ? "animate-spin" : ""}`} />
                        )}
                        <span>{item.status}</span>
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 tabular-nums">
                      {new Date(item.scheduledAt).toLocaleString()} · {item.takeTitles.length} track(s) ·{" "}
                      {item.profileIds.length} channel(s)
                    </p>
                    {item.resultLog && <p className="text-[10px] text-slate-300 truncate">{item.resultLog}</p>}
                    <div className="flex items-center gap-1.5 pt-0.5">
                      {(item.status === "queued" || item.status === "failed") && (
                        <button
                          type="button"
                          onClick={() => void executeQueuedPost(item)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[#334155] bg-[#161b24] text-[10px] text-white hover:border-white/50"
                        >
                          <Play className="h-2.5 w-2.5" />
                          <span>{item.status === "failed" ? "RETRY" : "RUN NOW"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setQueue((prev) => prev.filter((q) => q.id !== item.id))}
                        className="text-[10px] text-muted hover:text-red-400 ml-auto"
                      >
                        REMOVE
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
