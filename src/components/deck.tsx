import { useEffect, useRef, useState, useId } from "react";
import {
  Download,
  Headphones,
  Play,
  Pause,
  Trash2,
  Radio,
  Volume2,
  VolumeX,
  Disc,
  Clock,
  Activity,
  Layers,
  Terminal as TerminalIcon,
  Plus,
  Gauge,
  Wifi,
  Video as VideoIcon,
  ExternalLink,
  Upload,
  RotateCcw,
  SlidersHorizontal,
  Keyboard,
  Settings,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Server,
  Cpu,
  Timer,
  HardDrive,
  CalendarClock,
  FolderOpen,
  Scissors,
  Sparkles,
  CheckSquare,
  Square,
  Save,
  Share2,
  RefreshCw,
  Users,
  Pencil,
  Check,
  X,
  Sliders,
} from "lucide-react";
import {
  canPickDirectory,
  canPickSaveFile,
  pickDriveDirectory,
  pickSaveFile,
  startCapture,
  writeBlobToDirectory,
  type CaptureReason,
  type CaptureSegment,
  type DirectoryHandleLike,
} from "@/lib/capture";
import { downloadBlob, formatBytes, formatDuration, formatTitleArtistLabel, recordingName, songFilename } from "@/lib/format";
import { deleteTake, getTakeBlob, listTakes, saveTake, updateTakeMeta, type TakeMeta, type TrackMark } from "@/lib/library";
import { fetchIcecastStatus, STATIONS, type Station } from "@/lib/stations";
import { fetchAlbumArtwork, getYouTubeSearchUrl, parseTrackMeta } from "@/lib/artwork";
import { getLiveStreamMetadata, getTrackArtworkDataUrl } from "@/lib/metadata.fn";
import type { LiveMetadataResponse } from "@/lib/metadata.server";
import { embedMp3Metadata, renderArtworkThumbnailDataUrl } from "@/lib/id3";
import {
  clampWaveSetting,
  DEFAULT_WAVE_DECAY_SECONDS,
  DEFAULT_WAVE_REACH,
} from "@/lib/long-range-waves";
import {
  DEFAULT_LIGHTING_CONFIG,
  DEFAULT_SPECTRUM_CONFIG,
  LIGHTING_PRESET_INFO,
  renderVideoComposition,
  resolveLightingBarColor,
  type BattlestationTheme,
  type LightingConfig,
  type LightingPreset,
  type SpectrumConfig,
  type SpectrumShape,
  type VisualizerMode,
} from "@/lib/video-composition";
import {
  attachAudioGraph,
  setGraphAgcEnabled,
  setGraphMonitorVolume,
  stepAnalyserAgc,
  type AgcMode,
  type AudioGraph,
} from "@/lib/agc";
import { BpmDetector } from "@/lib/bpm";
import { SocialStudio } from "@/components/social-studio";

const LIMITS = [
  { id: "off", label: "Manual", ms: null },
  { id: "15", label: "15m", ms: 15 * 60 * 1000 },
  { id: "30", label: "30m", ms: 30 * 60 * 1000 },
  { id: "60", label: "1h", ms: 60 * 60 * 1000 },
  { id: "120", label: "2h", ms: 120 * 60 * 1000 },
] as const;

type LimitId = (typeof LIMITS)[number]["id"];
type DeckTab = "deck" | "social" | "settings";

type LogoPreset = {
  id: string;
  label: string;
  src: string;
  theme?: BattlestationTheme;
  lightingPreset?: LightingPreset;
  isNew?: boolean;
};

const LOGO_PRESETS: LogoPreset[] = [
  {
    id: "outlawz-crimson-turbine",
    label: "Crimson Turbine",
    src: "/assets/outlawz/outlawz-crimson-turbine.jpg",
    theme: "crimson",
    lightingPreset: "crimson-spark",
    isNew: true,
  },
  {
    id: "outlawz-arctic-hud",
    label: "Arctic HUD Reactor",
    src: "/assets/outlawz/outlawz-arctic-hud.jpg",
    theme: "cyan",
    lightingPreset: "neon-cyan",
    isNew: true,
  },
  {
    id: "outlawz-emerald-crown",
    label: "Emerald Crown Skull",
    src: "/assets/outlawz/outlawz-emerald-crown.jpg",
    theme: "emerald",
    lightingPreset: "emerald-pulse",
    isNew: true,
  },
  {
    id: "outlawz-violet-crown",
    label: "Violet Crown Skull",
    src: "/assets/outlawz/outlawz-violet-crown.jpg",
    theme: "purple",
    lightingPreset: "synth-magenta",
    isNew: true,
  },
  {
    id: "outlawz-vaporwave-grid",
    label: "Vaporwave Synth Grid",
    src: "/assets/outlawz/outlawz-vaporwave-grid.jpg",
    theme: "vaporwave",
    lightingPreset: "vaporwave-prism",
    isNew: true,
  },
  {
    id: "outlawz-cosmic-gold",
    label: "Cosmic Gold Nebula",
    src: "/assets/outlawz/outlawz-cosmic-gold.jpg",
    theme: "gold",
    lightingPreset: "rack-amber",
    isNew: true,
  },
  {
    id: "outlawz-royal-crest",
    label: "Royal Jewel Crest",
    src: "/assets/outlawz/outlawz-royal-crest.jpg",
    theme: "royal",
    lightingPreset: "royal-gold",
    isNew: true,
  },
  {
    id: "outlawz-chrome-crystal",
    label: "Chrome Crystal T",
    src: "/assets/outlawz/outlawz-chrome-crystal.jpg",
    theme: "cyan",
    lightingPreset: "tron-grid",
    isNew: true,
  },
  {
    id: "terracotta-3d",
    label: "3D Terracotta Crest",
    src: "/assets/aistudio/Create_3D_stylized_illustration_c23f72a3_3de01919.jpg",
    theme: "royal",
    lightingPreset: "royal-gold",
    isNew: true,
  },
  {
    id: "crystal-glass",
    label: "Iridescent Crystal",
    src: "/assets/aistudio/wjj_278d42b9.jpg",
    theme: "vaporwave",
    lightingPreset: "vaporwave-prism",
    isNew: true,
  },
  {
    id: "cyber-circuit-hud",
    label: "Cyber Circuit Core",
    src: "/assets/aistudio/Make_the_background_in_one_3ca069e0_2K_ba6f20ad.jpg",
    theme: "cyan",
    lightingPreset: "tron-grid",
    isNew: true,
  },
  {
    id: "outlawz-ring-emblem",
    label: "OutLawZ Official Ring",
    src: "/assets/outlawz/outlawz-emblem-ring.png",
    theme: "gold",
  },
  {
    id: "outlawz-tron-magenta",
    label: "Tron Neon Ring",
    src: "/assets/outlawz/outlawz-tron-magenta.jpg",
    theme: "purple",
  },
  {
    id: "outlawz-nixie-cyan",
    label: "Nixie Cosmos HUD",
    src: "/assets/outlawz/outlawz-nixie-cyan.jpg",
  },
  {
    id: "outlawz-orbital-chrome",
    label: "Orbital Chrome Ring",
    src: "/assets/outlawz/outlawz-orbital-chrome.jpg",
  },
  {
    id: "outlawz-copper-circuit",
    label: "Copper Circuit Core",
    src: "/assets/outlawz/outlawz-copper-circuit.jpg",
  },
  {
    id: "outlawz-mech-crest",
    label: "Mech Plate Crest",
    src: "/assets/outlawz/outlawz-mech-crest.jpg",
  },
  {
    id: "gold-cyber",
    label: "Amber Cyber Skull",
    src: "/assets/aistudio/Gemini_Generated_Image___1__42654257.jpg",
  },
  {
    id: "cyan-cyber",
    label: "Cyan Cyber Skull",
    src: "/assets/aistudio/Gemini_Generated_Image_iw7pdriw7pdriw7p.jpg_ccefdf41_b3277807.jpg",
  },
  {
    id: "rgb-metallic",
    label: "RGB Metallic Emblem",
    src: "/assets/aistudio/Embossed_logo_with_metallic_sheen_2e9f782e_7fc9b6d2.jpg",
  },
  {
    id: "gold-classic",
    label: "Black & Gold Crest",
    src: "/assets/aistudio/Creating_gold_circular_badge_design_6bddf475.jpg_70548c28_888d6f5b.jpg",
  },
  {
    id: "neon-split",
    label: "Neon Bolt Ring",
    src: "/assets/aistudio/Brand_logo_design_for_OUTLAWZ_f2a45e21_abbd3e6a.jpg",
  },
  {
    id: "enamel-navy",
    label: "Cloisonné Gold Badge",
    src: "/assets/aistudio/Designing_OutLawZ_cloisonn__enam__fa6619a0_6772c448.jpg",
  },
  {
    id: "wood-badge",
    label: "Carved Wood Badge",
    src: "/assets/aistudio/OutLawZ_wood_pyrography_badge_3719726f.jpg_a62d4d5a_6f5b666a.jpg",
  },
  {
    id: "red-silhouette",
    label: "Crimson & Gold Crest",
    src: "/assets/aistudio/Logo_merging_abstract_and_typogr__1d6fe7fc_af57ed87.jpg",
  },
  {
    id: "bronze-filigree",
    label: "Teal Bronze Filigree",
    src: "/assets/aistudio/file_00000000f7bc82308734d5114d69488c_b9d2cc0b.png",
  },
  {
    id: "shield-piston",
    label: "Silver Shield Piston",
    src: "/assets/aistudio/0001_1_high-level-description-a-bold-circular-e_OTvUyQpSVqOi4C4HTq62Fg_TmL1AoPuS1KoaW7fsbMAqQ_cover.jpeg_48e4d0c0_48127840.jpg",
  },
  {
    id: "fire-ring",
    label: "Melodic Fire Ring",
    src: "/assets/aistudio/ChatGPT_Image_Sep_9__2026__20260914081445.jpg_4b88c549_e459f8c3.jpg",
  },
  {
    id: "plum-copper",
    label: "Plum & Copper Crest",
    src: "/assets/aistudio/file_00000000a95881f7a8cd33bc3a5af50e_2a562d15.png",
  },
  {
    id: "navy-teal",
    label: "Geometric Teal Crest",
    src: "/assets/aistudio/file_00000000dbe4823084c49e1185fb9936_130421b5.png",
  },
  {
    id: "swirl-blue",
    label: "Swirling Blue Emblem",
    src: "/assets/aistudio/OutLawZ_Swirling_Blue_Emblem-5_b010ce60.png",
  },
  {
    id: "gold-peak",
    label: "Brushed Gold Crest",
    src: "/assets/aistudio/file_00000000acec81f6b2fbcaaf6168df95_92f2e057.png",
  },
  {
    id: "crimson-script",
    label: "Crimson Gold Script",
    src: "/assets/aistudio/file_000000004b4c81f68e1e55d310b712f0_a61b7b40.png",
  },
];

const STUDIO_BACKDROP_PRESETS: LogoPreset[] = [
  { id: "bg-nixie", label: "Nixie Cosmos", src: "/assets/outlawz/outlawz-nixie-cyan.jpg" },
  { id: "bg-tron", label: "Tron Neon HUD", src: "/assets/outlawz/outlawz-tron-magenta.jpg" },
  { id: "bg-arcade", label: "Arcade BeatBox", src: "/assets/outlawz/outlawz-arcade-beatbox.jpg" },
  { id: "bg-desktop", label: "Cyber Telemetry", src: "/assets/outlawz/outlawz-hud-desktop.jpg" },
  { id: "bg-orbital", label: "Orbital Chrome", src: "/assets/outlawz/outlawz-orbital-chrome.jpg" },
  { id: "bg-copper", label: "Copper Circuit", src: "/assets/outlawz/outlawz-copper-circuit.jpg" },
];

function getThemeDefaultLogo(theme: BattlestationTheme): string {
  switch (theme) {
    case "crimson":
      return "/assets/outlawz/outlawz-crimson-turbine.jpg";
    case "emerald":
      return "/assets/outlawz/outlawz-emerald-crown.jpg";
    case "vaporwave":
      return "/assets/outlawz/outlawz-vaporwave-grid.jpg";
    case "royal":
      return "/assets/outlawz/outlawz-royal-crest.jpg";
    case "cyan":
      return "/assets/outlawz/outlawz-arctic-hud.jpg";
    case "purple":
      return "/assets/outlawz/outlawz-violet-crown.jpg";
    case "gold":
    default:
      return "/assets/outlawz/outlawz-cosmic-gold.jpg";
  }
}

function parseServerNode(urlStr: string): { host: string; protocol: string; path: string } {
  if (!urlStr) return { host: "LOCAL / UNCONFIGURED", protocol: "—", path: "—" };
  try {
    const parsed = new URL(urlStr);
    return {
      host: parsed.host,
      protocol: parsed.protocol.replace(":", "").toUpperCase(),
      path: parsed.pathname || "/",
    };
  } catch {
    return { host: urlStr, protocol: "STREAM", path: "/" };
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function parseHHMM(hhmm: string): { h: number; m: number } {
  const [hStr, mStr] = hhmm.split(":");
  const h = Math.max(0, Math.min(23, parseInt(hStr || "0", 10) || 0));
  const m = Math.max(0, Math.min(59, parseInt(mStr || "0", 10) || 0));
  return { h, m };
}

function computeNextScheduleWindow(startHHMM: string, stopHHMM: string, nowMs: number) {
  const s = parseHHMM(startHHMM);
  const e = parseHHMM(stopHHMM);

  const todayStart = new Date(nowMs);
  todayStart.setHours(s.h, s.m, 0, 0);

  let todayStop = new Date(nowMs);
  todayStop.setHours(e.h, e.m, 0, 0);
  if (todayStop.getTime() <= todayStart.getTime()) {
    todayStop = new Date(todayStop.getTime() + 24 * 60 * 60 * 1000);
  }

  // Check if yesterday's overnight schedule is still running right now
  const prevStartMs = todayStart.getTime() - 24 * 60 * 60 * 1000;
  const prevStopMs = todayStop.getTime() - 24 * 60 * 60 * 1000;
  if (nowMs >= prevStartMs && nowMs < prevStopMs) {
    return { startMs: prevStartMs, stopMs: prevStopMs, inWindow: true };
  }

  if (nowMs >= todayStart.getTime() && nowMs < todayStop.getTime()) {
    return { startMs: todayStart.getTime(), stopMs: todayStop.getTime(), inWindow: true };
  }

  if (nowMs < todayStart.getTime()) {
    return { startMs: todayStart.getTime(), stopMs: todayStop.getTime(), inWindow: false };
  }

  const nextStartMs = todayStart.getTime() + 24 * 60 * 60 * 1000;
  const nextStopMs = todayStop.getTime() + 24 * 60 * 60 * 1000;
  return { startMs: nextStartMs, stopMs: nextStopMs, inWindow: false };
}

type AutoSaveTarget = "vault" | "drive" | "both";

type PendingTake = {
  id: string;
  stationId: string;
  stationName: string;
  trackTitle?: string;
  artist?: string;
  artworkUrl?: string | null;
  startedAt: number;
  endedAt: number;
  bytes: number;
  tracks: TrackMark[];
  reason: Exclude<CaptureReason, "error">;
  blob: Blob | null;
  fileSaved: boolean;
  kept: boolean;
  downloaded: boolean;
  mediaType: "audio" | "video";
};

// Cyber Audio Synthesizer (Subtle futuristic tactile feedback)
function playCyberSfx(type: "click" | "arm" | "rec" | "stop") {
  try {
    const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === "click") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(1400, now);
      osc.frequency.exponentialRampToValueAtTime(700, now + 0.04);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now);
      osc.stop(now + 0.04);
    } else if (type === "arm") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === "rec") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.setValueAtTime(900, now + 0.06);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === "stop") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(750, now);
      osc.frequency.exponentialRampToValueAtTime(250, now + 0.09);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
    }
    setTimeout(() => {
      ctx.close().catch(() => undefined);
    }, 200);
  } catch {
    // AudioContext blocked or unsupported
  }
}

export function Deck() {
  const volumeSliderId = useId();
  const bgOpacityId = useId();

  const [activeTab, setActiveTab] = useState<DeckTab>("deck");
  const [theme, setTheme] = useState<BattlestationTheme>("gold");
  const [stationsList, setStationsList] = useState<Station[]>(STATIONS);
  const [stationId, setStationId] = useState<string>(STATIONS[0].id);
  const station = stationsList.find((item) => item.id === stationId) ?? stationsList[0];

  const [monitor, setMonitor] = useState(true);
  const [limitId, setLimitId] = useState<LimitId>("off");
  const [saveDirect, setSaveDirect] = useState(false);
  const [canDirect, setCanDirect] = useState(false);
  const [soundFx, setSoundFx] = useState(true);

  // Expand/Collapse metadata panel, Visualizer toggle & Studio Lighting Controller
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [visualizerEnabled, setVisualizerEnabled] = useState(true);
  const visualizerEnabledRef = useRef(true);
  const [musicLightsEnabled, setMusicLightsEnabled] = useState(true);
  const musicLightsEnabledRef = useRef(true);
  const [sparklesEnabled, setSparklesEnabled] = useState(true);
  const sparklesEnabledRef = useRef(true);
  const [autoMatchLogoTheme, setAutoMatchLogoTheme] = useState(true);
  const [lightingConfig, setLightingConfig] = useState<LightingConfig>(DEFAULT_LIGHTING_CONFIG);
  const lightingConfigRef = useRef<LightingConfig>(DEFAULT_LIGHTING_CONFIG);
  const [spectrumConfig, setSpectrumConfig] = useState<SpectrumConfig>(DEFAULT_SPECTRUM_CONFIG);
  const spectrumConfigRef = useRef<SpectrumConfig>(DEFAULT_SPECTRUM_CONFIG);
  const [publishPreselectIds, setPublishPreselectIds] = useState<string[]>([]);

  // Recording Scheduler State (Settings Tab)
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleStart, setScheduleStart] = useState("20:00");
  const [scheduleStop, setScheduleStop] = useState("21:00");
  const [scheduleFormat, setScheduleFormat] = useState<"audio" | "video">("audio");
  const [scheduleNow, setScheduleNow] = useState(0);
  const scheduledStopAtRef = useRef<number | null>(null);
  const lastTriggeredStartRef = useRef<number | null>(null);

  // Auto-Save on Track Change (Split Each Song Separately to Local Vault / Attached Drive)
  const [autoSplitTracks, setAutoSplitTracks] = useState(false);
  const [autoSaveTarget, setAutoSaveTarget] = useState<AutoSaveTarget>("both");
  const [canPickDir, setCanPickDir] = useState(false);
  const [driveFolderName, setDriveFolderName] = useState<string | null>(null);
  const [autoSavedCount, setAutoSavedCount] = useState(0);
  const [lastAutoSavedSong, setLastAutoSavedSong] = useState<string | null>(null);
  const autoSplitTracksRef = useRef(false);
  const autoSaveTargetRef = useRef<AutoSaveTarget>("both");
  const driveDirHandleRef = useRef<DirectoryHandleLike | null>(null);

  // Custom Record Button Logo & Custom Background Image
  const [selectedLogoId, setSelectedLogoId] = useState<string>("auto");
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(null);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [bgOpacity, setBgOpacity] = useState<number>(0.38);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const badgeImgRef = useRef<HTMLImageElement | null>(null);

  // Capture mode: AUDIO (MP3) or VIDEO (1080p 16:9 MP4/WEBM with rotating vinyl + visualizer)
  const [recordMode, setRecordMode] = useState<"audio" | "video">("audio");
  const recordModeRef = useRef<"audio" | "video">("audio");

  const [listening, setListening] = useState(false);
  const [recording, setRecording] = useState(false);
  const [arming, setArming] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [lastSessionDurationMs, setLastSessionDurationMs] = useState(0);
  const [bytes, setBytes] = useState(0);
  const [clock, setClock] = useState(0);
  const [nowPlaying, setNowPlaying] = useState<string | null>(null);
  const [trackLog, setTrackLog] = useState<TrackMark[]>([]);
  const [pending, setPending] = useState<PendingTake | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Artwork & Track Metadata State
  const [liveMeta, setLiveMeta] = useState<LiveMetadataResponse | null>(null);
  const [metadataRefreshing, setMetadataRefreshing] = useState(false);
  const [metadataSyncError, setMetadataSyncError] = useState(false);
  const [customArtworkUrl, setCustomArtworkUrl] = useState<string | null>(null);
  const [autoArtworkUrl, setAutoArtworkUrl] = useState<string | null>(null);
  const [artworkLoading, setArtworkLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const artworkImgRef = useRef<HTMLImageElement | null>(null);

  // Audio analysis & Auto-Gain Control (AGC) telemetry (throttled for UI performance)
  const [peakDb, setPeakDb] = useState("-∞");
  const [bassLevel, setBassLevel] = useState(0.2);
  const [midLevel, setMidLevel] = useState(0.2);
  const [trebleLevel, setTrebleLevel] = useState(0.2);
  const [kickPulse, setKickPulse] = useState(0);
  const [detectedBpm, setDetectedBpm] = useState<number | null>(null);
  const [bpmConfidence, setBpmConfidence] = useState(0);
  const [beatPhase, setBeatPhase] = useState(0);
  const [vizMode, setVizMode] = useState<VisualizerMode>("spectrum");
  const [agcEnabled, setAgcEnabled] = useState(true);
  const [agcMode, setAgcMode] = useState<AgcMode>("worklet");
  const [agcGainDb, setAgcGainDb] = useState(0);
  const [sampleRate, setSampleRate] = useState(48000);

  // Custom station form state (hosted in Settings tab)
  const [customName, setCustomName] = useState("");
  const [customUrl, setCustomUrl] = useState("");

  // Terminal telemetry logs
  const [sysLogs, setSysLogs] = useState<string[]>([
    "INITIALIZING OUTLAWZ HUD // BATTMOD V4.0",
    "D3 CANVAS VISUALIZER ENGINE READY",
    "AUTO-GAIN CONTROL (AGC) NORMALIZER ACTIVE",
    "SECURE ICECAST DECODER STANDBY",
    "DUAL-MODE CAPTURE ENGINE: AUDIO + VIDEO ACTIVE",
  ]);

  // Saved tapes state + Vault batch actions + inline Tag/Rename Editor
  const [takes, setTakes] = useState<TakeMeta[]>([]);
  const [selectedTakeIds, setSelectedTakeIds] = useState<string[]>([]);
  const [batchDeleteConfirm, setBatchDeleteConfirm] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playingVideoTake, setPlayingVideoTake] = useState<{ id: string; url: string; title: string } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fxControlsExpanded, setFxControlsExpanded] = useState(false);
  const [editingTakeId, setEditingTakeId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editArtist, setEditArtist] = useState("");
  const [editAlbum, setEditAlbum] = useState("");
  const [editGenre, setEditGenre] = useState("");
  const [editBpm, setEditBpm] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editArtworkDataUrl, setEditArtworkDataUrl] = useState<string | undefined>(undefined);
  const [editBusy, setEditBusy] = useState(false);
  const [editFetchingArt, setEditFetchingArt] = useState(false);
  const editArtworkInputRef = useRef<HTMLInputElement>(null);

  // Refs
  const deckRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const libraryAudioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const captureRef = useRef<{
    stop: () => void;
    flushSegment?: () => CaptureSegment | null;
    splitVideo?: (completedTitle: string) => void;
  } | null>(null);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const volumeRef = useRef(0.9);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(false);
  const preMuteVolume = useRef(0.9);

  const tracksRef = useRef<TrackMark[]>([]);
  const nowPlayingRef = useRef<string | null>(null);
  const liveMetaRef = useRef<LiveMetadataResponse | null>(null);
  const metadataReqSeqRef = useRef(0);
  const pullMetadataRef = useRef<((target?: Station, manual?: boolean) => Promise<void>) | null>(null);
  const lastLoggedArtworkTrackRef = useRef<string | null>(null);
  const stationRef = useRef(station);
  const startedRef = useRef(0);
  const recordingRef = useRef(false);
  const armingRef = useRef(false);
  const agcEnabledRef = useRef(true);
  const saveDirectRef = useRef(false);
  const trackArtworkMapRef = useRef<Record<string, string>>({});
  const meterSmoothRef = useRef({ bass: 0.08, mid: 0.08, treble: 0.08 });
  const libraryUrl = useRef<string | null>(null);
  const playingUrlTake = useRef<string | null>(null);
  const vinylAngleRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const lastStateUpdateRef = useRef(0);
  const bpmDetectorRef = useRef<BpmDetector | null>(null);

  // Hydration-safe restoration of user visual preferences from localStorage
  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem("outlawz_theme");
      if (
        savedTheme === "gold" ||
        savedTheme === "cyan" ||
        savedTheme === "purple" ||
        savedTheme === "crimson" ||
        savedTheme === "emerald" ||
        savedTheme === "vaporwave" ||
        savedTheme === "royal"
      ) {
        setTheme(savedTheme);
      }
      const savedSparkles = window.localStorage.getItem("outlawz_sparkles");
      if (savedSparkles === "false") setSparklesEnabled(false);
      const savedAutoMatch = window.localStorage.getItem("outlawz_logo_auto_match");
      if (savedAutoMatch === "false") setAutoMatchLogoTheme(false);
      const savedLogoId = window.localStorage.getItem("outlawz_logo_id");
      if (savedLogoId) setSelectedLogoId(savedLogoId);

      const savedCustomLogo = window.localStorage.getItem("outlawz_custom_logo");
      if (savedCustomLogo) setCustomLogoUrl(savedCustomLogo);

      const savedCustomBg = window.localStorage.getItem("outlawz_custom_bg");
      if (savedCustomBg) setCustomBgUrl(savedCustomBg);

      const savedOpacity = window.localStorage.getItem("outlawz_bg_opacity");
      if (savedOpacity) {
        const parsed = parseFloat(savedOpacity);
        if (!Number.isNaN(parsed)) setBgOpacity(Math.max(0.1, Math.min(0.85, parsed)));
      }

      const savedAutoSplit = window.localStorage.getItem("outlawz_auto_split");
      if (savedAutoSplit === "true") setAutoSplitTracks(true);

      const savedTarget = window.localStorage.getItem("outlawz_auto_target");
      if (savedTarget === "vault" || savedTarget === "drive" || savedTarget === "both") {
        setAutoSaveTarget(savedTarget);
      }

      const savedSchedStart = window.localStorage.getItem("outlawz_sched_start");
      if (savedSchedStart) setScheduleStart(savedSchedStart);
      const savedSchedStop = window.localStorage.getItem("outlawz_sched_stop");
      if (savedSchedStop) setScheduleStop(savedSchedStop);
      const savedSchedFmt = window.localStorage.getItem("outlawz_sched_fmt");
      if (savedSchedFmt === "audio" || savedSchedFmt === "video") setScheduleFormat(savedSchedFmt);
      const savedLights = window.localStorage.getItem("outlawz_music_lights");
      if (savedLights === "false") setMusicLightsEnabled(false);

      const savedLightingJson = window.localStorage.getItem("outlawz_lighting_config");
      if (savedLightingJson) {
        const parsedCfg = JSON.parse(savedLightingJson) as Partial<LightingConfig>;
        setLightingConfig((prev) => ({
          enabled: typeof parsedCfg.enabled === "boolean" ? parsedCfg.enabled : savedLights !== "false",
          preset:
            parsedCfg.preset && parsedCfg.preset in LIGHTING_PRESET_INFO
              ? parsedCfg.preset
              : prev.preset,
          intensity:
            typeof parsedCfg.intensity === "number"
              ? Math.max(0.1, Math.min(1, parsedCfg.intensity))
              : prev.intensity,
          cyberGlow:
            typeof parsedCfg.cyberGlow === "number"
              ? Math.max(0, Math.min(1, parsedCfg.cyberGlow))
              : prev.cyberGlow,
        }));
        if (typeof parsedCfg.enabled === "boolean") {
          setMusicLightsEnabled(parsedCfg.enabled);
        }
      }

      const savedSpecJson = window.localStorage.getItem("outlawz_spectrum_config");
      if (savedSpecJson) {
        const pSpec = JSON.parse(savedSpecJson) as Partial<SpectrumConfig>;
        setSpectrumConfig((prev) => ({
          thickness: typeof pSpec.thickness === "number" ? Math.max(0.4, Math.min(1.65, pSpec.thickness)) : prev.thickness,
          shape: pSpec.shape ?? prev.shape,
          mirrorStyle: pSpec.mirrorStyle ?? prev.mirrorStyle,
          layerBeats: {
            bass: pSpec.layerBeats?.bass ?? prev.layerBeats.bass,
            mid: pSpec.layerBeats?.mid ?? prev.layerBeats.mid,
            high: pSpec.layerBeats?.high ?? prev.layerBeats.high,
          },
          discoEnv: typeof pSpec.discoEnv === "boolean" ? pSpec.discoEnv : prev.discoEnv,
          longRangeWaves: typeof pSpec.longRangeWaves === "boolean" ? pSpec.longRangeWaves : false,
          waveReach: clampWaveSetting(pSpec.waveReach, DEFAULT_WAVE_REACH, 0.35, 1),
          waveDecaySeconds: clampWaveSetting(
            pSpec.waveDecaySeconds, DEFAULT_WAVE_DECAY_SECONDS, 0.8, 3,
          ),
        }));
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem("outlawz_theme", theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem("outlawz_logo_id", selectedLogoId);
    } catch {
      // Ignore
    }
  }, [selectedLogoId]);

  useEffect(() => {
    try {
      window.localStorage.setItem("outlawz_bg_opacity", String(bgOpacity));
    } catch {
      // Ignore
    }
  }, [bgOpacity]);

  useEffect(() => {
    try {
      window.localStorage.setItem("outlawz_auto_split", String(autoSplitTracks));
      window.localStorage.setItem("outlawz_auto_target", autoSaveTarget);
      window.localStorage.setItem("outlawz_sched_start", scheduleStart);
      window.localStorage.setItem("outlawz_sched_stop", scheduleStop);
      window.localStorage.setItem("outlawz_sched_fmt", scheduleFormat);
      window.localStorage.setItem("outlawz_music_lights", String(musicLightsEnabled));
      window.localStorage.setItem("outlawz_lighting_config", JSON.stringify(lightingConfig));
      window.localStorage.setItem("outlawz_spectrum_config", JSON.stringify(spectrumConfig));
    } catch {
      // Ignore
    }
  }, [
    autoSplitTracks,
    autoSaveTarget,
    scheduleStart,
    scheduleStop,
    scheduleFormat,
    musicLightsEnabled,
    lightingConfig,
    spectrumConfig,
  ]);

  useEffect(() => {
    recordModeRef.current = recordMode;
  }, [recordMode]);

  useEffect(() => {
    visualizerEnabledRef.current = visualizerEnabled;
  }, [visualizerEnabled]);

  useEffect(() => {
    musicLightsEnabledRef.current = musicLightsEnabled;
    lightingConfigRef.current = { ...lightingConfig, enabled: musicLightsEnabled };
  }, [musicLightsEnabled, lightingConfig]);

  useEffect(() => {
    sparklesEnabledRef.current = sparklesEnabled;
    try {
      window.localStorage.setItem("outlawz_sparkles", String(sparklesEnabled));
    } catch {
      // Ignore
    }
  }, [sparklesEnabled]);

  useEffect(() => {
    try {
      window.localStorage.setItem("outlawz_logo_auto_match", String(autoMatchLogoTheme));
    } catch {
      // Ignore
    }
  }, [autoMatchLogoTheme]);

  useEffect(() => {
    spectrumConfigRef.current = spectrumConfig;
  }, [spectrumConfig]);

  useEffect(() => {
    autoSplitTracksRef.current = autoSplitTracks;
  }, [autoSplitTracks]);

  useEffect(() => {
    autoSaveTargetRef.current = autoSaveTarget;
  }, [autoSaveTarget]);

  useEffect(() => {
    saveDirectRef.current = saveDirect;
  }, [saveDirect]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    armingRef.current = arming;
  }, [arming]);

  useEffect(() => {
    agcEnabledRef.current = agcEnabled;
    const audio = audioRef.current as (HTMLAudioElement & { __graph?: AudioGraph }) | null;
    if (audio?.__graph) {
      setGraphAgcEnabled(audio.__graph, agcEnabled);
      setAgcMode(audio.__graph.mode);
    }
  }, [agcEnabled]);

  // Compute active Record Button Logo URL
  const activeLogoUrl =
    selectedLogoId === "custom" && customLogoUrl
      ? customLogoUrl
      : LOGO_PRESETS.find((p) => p.id === selectedLogoId)?.src ?? getThemeDefaultLogo(theme);

  // Preload active badge image for 16:9 vinyl fallback label
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = activeLogoUrl;
    img.onload = () => {
      badgeImgRef.current = img;
    };
    img.onerror = () => {
      badgeImgRef.current = null;
    };
  }, [activeLogoUrl]);

  const appendLog = (msg: string) => {
    const time = new Date().toLocaleTimeString("en-GB", { hour12: false });
    setSysLogs((prev) => [`[${time}] ${msg}`, ...prev.slice(0, 9)]);
  };

  useEffect(() => {
    stationRef.current = station;
  }, [station]);

  useEffect(() => {
    setCanDirect(canPickSaveFile());
    setCanPickDir(canPickDirectory());
  }, []);

  useEffect(() => {
    return () => {
      captureRef.current?.stop();
    };
  }, []);

  const resolveReliableTrackArtwork = async (
    trackLabel: string | undefined,
    parsed: ReturnType<typeof parseTrackMeta>,
    imageUrlOverride?: string | null,
  ): Promise<{ artUrl: string | null; thumbnailDataUrl: string | undefined }> => {
    const isCurrentTrack = Boolean(trackLabel && trackLabel === nowPlayingRef.current);
    let artUrl: string | null =
      imageUrlOverride ||
      (trackLabel ? trackArtworkMapRef.current[trackLabel] : null) ||
      customArtworkUrl ||
      (isCurrentTrack ? autoArtworkUrl : null) ||
      null;

    let resolvedDataUrl: string | null = artUrl?.startsWith("data:image/") ? artUrl : null;

    // 1. Server-side multi-stage iTunes/Deezer + base64 image proxy (eliminates CORS & missing cover art!)
    if (!resolvedDataUrl && (artUrl || (parsed.searchQuery && parsed.searchQuery !== "OutLawZ Cyber Beats"))) {
      try {
        const res = await getTrackArtworkDataUrl({
          data: {
            rawTitle: trackLabel || "",
            title: parsed.title,
            artist: parsed.artist,
            imageUrl: artUrl && /^https?:\/\//i.test(artUrl) ? artUrl : "",
          },
        });
        if (res.imageUrl) {
          artUrl = res.imageUrl;
          if (trackLabel) trackArtworkMapRef.current[trackLabel] = res.imageUrl;
        }
        if (res.dataUrl) {
          resolvedDataUrl = res.dataUrl;
          if (trackLabel) trackArtworkMapRef.current[trackLabel] = res.dataUrl;
        }
      } catch {
        // Fall through to client-side fallback below
      }
    }

    // 2. Client-side fallback if server RPC was unavailable
    if (!artUrl && parsed.searchQuery && parsed.searchQuery !== "OutLawZ Cyber Beats") {
      try {
        const clientArt = await fetchAlbumArtwork(parsed.searchQuery, parsed.cleanArtist);
        if (clientArt) {
          artUrl = clientArt;
          if (trackLabel) trackArtworkMapRef.current[trackLabel] = clientArt;
        }
      } catch {
        // Keep null
      }
    }

    const embedSource = resolvedDataUrl || artUrl;
    const fallbackEl = isCurrentTrack ? artworkImgRef.current : null;
    const thumbnailDataUrl = await renderArtworkThumbnailDataUrl(embedSource, fallbackEl, 240);

    return {
      artUrl: embedSource || null,
      thumbnailDataUrl: thumbnailDataUrl || resolvedDataUrl || undefined,
    };
  };

  const prepareMp3WithMetadata = async (
    rawBlob: Blob,
    trackLabel: string | undefined,
    stationLabel: string,
    recordedAtMs: number,
    options?: {
      imageUrlOverride?: string | null;
      titleOverride?: string;
      artistOverride?: string;
      albumOverride?: string;
      genreOverride?: string;
      bpmOverride?: number | null;
      commentOverride?: string;
    },
  ): Promise<{
    blob: Blob;
    parsed: ReturnType<typeof parseTrackMeta>;
    artUrl: string | null;
    thumbnailDataUrl: string | undefined;
  }> => {
    const parsedBase = parseTrackMeta(trackLabel || stationLabel);
    const parsed = {
      ...parsedBase,
      title: options?.titleOverride?.trim() || parsedBase.title,
      artist: options?.artistOverride?.trim() || parsedBase.artist,
    };
    const { artUrl, thumbnailDataUrl } = await resolveReliableTrackArtwork(
      trackLabel,
      parsed,
      options?.imageUrlOverride,
    );

    const albumValue = options?.albumOverride?.trim() || stationLabel;
    const genreValue = options?.genreOverride?.trim() || liveMetaRef.current?.genre || undefined;
    const bpmValue = options?.bpmOverride ?? detectedBpm;

    const taggedBlob = await embedMp3Metadata(rawBlob, {
      title: parsed.title,
      artist: parsed.artist,
      albumArtist: stationLabel,
      album: albumValue,
      genre: genreValue,
      bpm: bpmValue,
      year: String(new Date(recordedAtMs).getFullYear()),
      comment: options?.commentOverride || `Recorded live on ${stationLabel} via Massive Radio Recorder`,
      imageUrl: thumbnailDataUrl || artUrl,
      fallbackImageEl: trackLabel && trackLabel === nowPlayingRef.current ? artworkImgRef.current : null,
    });

    return { blob: taggedBlob, parsed, artUrl, thumbnailDataUrl };
  };

  // Save a separated song segment to Local Vault and/or Attached Drive / Direct Disk Sink
  const saveSeparatedSong = async (
    songTitle: string,
    blob: Blob,
    segStartedAt: number,
    segEndedAt: number,
    mediaType: "audio" | "video",
  ) => {
    if (!blob || blob.size === 0) return;
    const current = stationRef.current;
    const ext = mediaType === "video" ? (blob.type.includes("mp4") ? "mp4" : "webm") : "mp3";
    const parsed = parseTrackMeta(songTitle);
    const displayLabel = formatTitleArtistLabel(parsed.title, parsed.artist);
    const filename = songFilename(parsed.title, new Date(segStartedAt), ext, parsed.artist);
    const target = autoSaveTargetRef.current;
    const directDiskActive = saveDirectRef.current;

    let finalBlob = blob;
    let artworkDataUrl: string | undefined;
    let resolvedArtUrl: string | null = null;
    const liveGenre = liveMetaRef.current?.genre || undefined;

    if (mediaType === "audio") {
      const enriched = await prepareMp3WithMetadata(blob, songTitle, current.name, segStartedAt, {
        genreOverride: liveGenre,
        bpmOverride: detectedBpm,
      });
      finalBlob = enriched.blob;
      artworkDataUrl = enriched.thumbnailDataUrl;
      resolvedArtUrl = enriched.artUrl;
    } else {
      const resolvedArt = await resolveReliableTrackArtwork(songTitle, parsed);
      artworkDataUrl = resolvedArt.thumbnailDataUrl;
      resolvedArtUrl = resolvedArt.artUrl;
    }

    const savedLocations: string[] = [];

    if (target === "vault" || target === "both") {
      try {
        const meta: TakeMeta = {
          id: crypto.randomUUID(),
          stationId: current.id,
          stationName: current.name,
          trackTitle: parsed.title || songTitle,
          artist: parsed.artist,
          album: current.name,
          genre: liveGenre,
          artworkUrl: resolvedArtUrl && !resolvedArtUrl.startsWith("data:") ? resolvedArtUrl : undefined,
          artworkDataUrl,
          startedAt: segStartedAt,
          endedAt: segEndedAt,
          bytes: finalBlob.size,
          tracks: [{ t: 0, title: displayLabel }],
          mediaType,
          bpm: detectedBpm,
          lightingPreset: lightingConfigRef.current.preset,
          vizMode,
          bitrate: current.bitrate,
        };
        await saveTake(meta, finalBlob);
        setTakes(await listTakes());
        savedLocations.push("LOCAL VAULT");
      } catch {
        appendLog(`AUTO_SAVE_VAULT_FULL: ${displayLabel}`);
      }
    }

    if (directDiskActive || target === "drive" || target === "both") {
      if (driveDirHandleRef.current) {
        try {
          await writeBlobToDirectory(driveDirHandleRef.current, filename, finalBlob);
          savedLocations.push(`DISK SINK (${driveDirHandleRef.current.name})`);
        } catch {
          downloadBlob(finalBlob, filename);
          savedLocations.push("DOWNLOADS FALLBACK");
        }
      } else {
        downloadBlob(finalBlob, filename);
        savedLocations.push("DOWNLOADS");
      }
    }

    setAutoSavedCount((prev) => prev + 1);
    setLastAutoSavedSong(displayLabel);
    appendLog(`SONG_SAVED [${savedLocations.join(" + ")}]: ${filename} (${formatBytes(finalBlob.size)})`);
  };

  const saveSeparatedSongRef = useRef(saveSeparatedSong);
  saveSeparatedSongRef.current = saveSeparatedSong;

  async function selectAttachedDrive() {
    if (soundFx) playCyberSfx("click");
    setError(null);
    try {
      const dir = await pickDriveDirectory();
      driveDirHandleRef.current = dir;
      setDriveFolderName(dir.name);
      appendLog(`ATTACHED_DRIVE_MOUNTED: ${dir.name}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Could not attach drive folder.");
    }
  }

  // Poll live stream metadata (Icecast JSON -> ICY StreamTitle fallback) + album artwork
  useEffect(() => {
    let alive = true;

    const applyTrackChange = (title: string) => {
      if (!recordingRef.current || !title) return;
      const list = tracksRef.current;
      const last = list[list.length - 1];
      if (!last || last.title !== title) {
        if (last && autoSplitTracksRef.current) {
          if (recordModeRef.current === "audio" && captureRef.current?.flushSegment) {
            const seg = captureRef.current.flushSegment();
            if (seg && seg.bytes > 0) {
              void saveSeparatedSongRef.current(last.title, seg.blob, seg.startedAt, seg.endedAt, "audio");
            }
          } else if (recordModeRef.current === "video" && captureRef.current?.splitVideo) {
            captureRef.current.splitVideo(last.title);
          }
        }
        const mark = { t: Math.max(0, Date.now() - startedRef.current), title };
        list.push(mark);
        setTrackLog([...list]);
        const parsedNew = parseTrackMeta(title);
        const newDisplay = formatTitleArtistLabel(parsedNew.title, parsedNew.artist);
        const lastDisplay = last
          ? (() => {
              const p = parseTrackMeta(last.title);
              return formatTitleArtistLabel(p.title, p.artist);
            })()
          : "";
        const splitNote = autoSplitTracksRef.current && last
          ? ` ◀ AUTO-SAVING: "${lastDisplay}"`
          : "";
        appendLog(`TRACK_DETECTED: ${newDisplay}${splitNote}`);
      }
    };

    const pull = async (target?: Station, manual = false) => {
      const activeStation = target ?? stationRef.current;
      const reqId = ++metadataReqSeqRef.current;
      if (manual) setMetadataRefreshing(true);

      let resolved: LiveMetadataResponse | null = null;
      try {
        resolved = await getLiveStreamMetadata({
          data: {
            statusUrl: activeStation.statusUrl,
            streamUrl: activeStation.streamUrl,
            stationName: activeStation.name,
          },
        });
      } catch {
        // Fallback directly to browser-side Icecast JSON + iTunes lookup
        try {
          const fallback = await fetchIcecastStatus(activeStation.statusUrl, activeStation.streamUrl);
          if (fallback) {
            const parsed = parseTrackMeta(fallback.rawTitle);
            let artUrl: string | null = null;
            if (fallback.rawTitle) {
              artUrl = await fetchAlbumArtwork(parsed.searchQuery, parsed.cleanArtist);
            }
            resolved = {
              rawTitle: fallback.rawTitle,
              artist: fallback.rawTitle ? parsed.artist : activeStation.name,
              title: fallback.rawTitle ? parsed.title : "Live Stream Standby",
              albumArtUrl: artUrl,
              artworkSource: artUrl ? "itunes" : "none",
              listeners: fallback.listeners,
              listenerPeak: fallback.listenerPeak,
              bitrate: fallback.bitrate,
              genre: fallback.genre,
              serverName: fallback.serverName ?? activeStation.name,
              metadataUpdated: fallback.metadataUpdated,
              source: fallback.source,
              fetchedAt: Date.now(),
            };
          }
        } catch {
          resolved = null;
        }
      }

      if (!alive || reqId !== metadataReqSeqRef.current || activeStation.id !== stationRef.current.id) {
        if (alive && manual && reqId === metadataReqSeqRef.current) setMetadataRefreshing(false);
        return;
      }

      if (!resolved || (resolved.source === "unavailable" && !resolved.rawTitle)) {
        setMetadataSyncError(true);
        if (manual) {
          setMetadataRefreshing(false);
          appendLog(`METADATA_SYNC_WARN: ${activeStation.name}`);
        }
        return;
      }

      setMetadataSyncError(false);
      setLiveMeta(resolved);
      liveMetaRef.current = resolved;

      const title = resolved.rawTitle;
      setNowPlaying(title);
      nowPlayingRef.current = title;

      if (title && resolved.albumArtUrl) {
        setAutoArtworkUrl(resolved.albumArtUrl);
        trackArtworkMapRef.current[title] = resolved.albumArtUrl;
        if (lastLoggedArtworkTrackRef.current !== title) {
          lastLoggedArtworkTrackRef.current = title;
          appendLog(`ARTWORK_FOUND [${resolved.artworkSource.toUpperCase()}]: ${resolved.artist}`);
        }
      } else if (!title) {
        setAutoArtworkUrl(null);
      }

      if (title) {
        applyTrackChange(title);
      }
      if (manual) {
        setMetadataRefreshing(false);
        appendLog(`METADATA_REFRESHED: ${title ?? activeStation.name}`);
      }
    };

    pullMetadataRef.current = pull;
    void pull(stationRef.current, false);
    const intervalMs = recording && autoSplitTracks ? 5000 : 10000;
    const id = window.setInterval(() => void pull(stationRef.current, false), intervalMs);
    return () => {
      alive = false;
      pullMetadataRef.current = null;
      window.clearInterval(id);
    };
  }, [stationId, recording, autoSplitTracks]);

  // Client-side Artwork fallback when live metadata payload has a track without cover art
  useEffect(() => {
    let alive = true;
    if (!nowPlaying) {
      setAutoArtworkUrl(null);
      setArtworkLoading(false);
      return;
    }

    const currentMeta = liveMetaRef.current;
    if (currentMeta?.rawTitle === nowPlaying && currentMeta.albumArtUrl) {
      setAutoArtworkUrl(currentMeta.albumArtUrl);
      trackArtworkMapRef.current[nowPlaying] = currentMeta.albumArtUrl;
      setArtworkLoading(false);
      return;
    }

    const cached = trackArtworkMapRef.current[nowPlaying];
    if (cached) {
      setAutoArtworkUrl(cached);
      setArtworkLoading(false);
      return;
    }

    const meta = parseTrackMeta(nowPlaying);
    if (!meta.searchQuery || meta.searchQuery === "OutLawZ Cyber Beats") {
      setAutoArtworkUrl(null);
      return;
    }

    setArtworkLoading(true);
    void fetchAlbumArtwork(meta.searchQuery, meta.cleanArtist)
      .then((artUrl) => {
        if (!alive) return;
        setAutoArtworkUrl(artUrl);
        if (artUrl) {
          trackArtworkMapRef.current[nowPlaying] = artUrl;
          if (lastLoggedArtworkTrackRef.current !== nowPlaying) {
            lastLoggedArtworkTrackRef.current = nowPlaying;
            appendLog(`ARTWORK_FOUND: ${meta.artist}`);
          }
        }
      })
      .catch(() => {
        if (alive) setAutoArtworkUrl(null);
      })
      .finally(() => {
        if (alive) setArtworkLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [nowPlaying]);

  // Load image object for canvas rendering with priority: Custom > Auto > None & cache per-track artwork
  useEffect(() => {
    let active = true;
    const activeUrl = customArtworkUrl || autoArtworkUrl;
    if (nowPlaying && activeUrl) {
      trackArtworkMapRef.current[nowPlaying] = activeUrl;
    }
    if (!activeUrl) {
      artworkImgRef.current = null;
      return;
    }

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (active) artworkImgRef.current = img;
    };
    img.onerror = () => {
      if (active) artworkImgRef.current = null;
    };
    img.src = activeUrl;

    return () => {
      active = false;
    };
  }, [nowPlaying, customArtworkUrl, autoArtworkUrl]);

  // Handle custom artwork file upload
  const handleArtworkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (soundFx) playCyberSfx("click");
    if (customArtworkUrl) {
      URL.revokeObjectURL(customArtworkUrl);
    }
    const objectUrl = URL.createObjectURL(file);
    setCustomArtworkUrl(objectUrl);
    appendLog(`CUSTOM_ARTWORK_ATTACHED: ${file.name}`);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeCustomArtwork = () => {
    if (soundFx) playCyberSfx("click");
    if (customArtworkUrl) {
      URL.revokeObjectURL(customArtworkUrl);
      setCustomArtworkUrl(null);
      appendLog("CUSTOM_ARTWORK_REMOVED");
    }
  };

  // Handle custom record button logo upload
  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (soundFx) playCyberSfx("click");
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCustomLogoUrl(dataUrl);
      setSelectedLogoId("custom");
      try {
        if (dataUrl.length < 2_000_000) {
          window.localStorage.setItem("outlawz_custom_logo", dataUrl);
        }
      } catch {
        // Quota exceeded
      }
      appendLog(`RECORD_LOGO_UPDATED: ${file.name}`);
    } catch {
      setError("Could not load custom logo image.");
    } finally {
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const resetCustomLogo = () => {
    if (soundFx) playCyberSfx("click");
    setCustomLogoUrl(null);
    setSelectedLogoId("auto");
    try {
      window.localStorage.removeItem("outlawz_custom_logo");
    } catch {
      // Ignore
    }
    appendLog("RECORD_LOGO_RESET_TO_THEME_DEFAULT");
  };

  // Handle custom background image upload
  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (soundFx) playCyberSfx("click");
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setCustomBgUrl(dataUrl);
      try {
        if (dataUrl.length < 3_000_000) {
          window.localStorage.setItem("outlawz_custom_bg", dataUrl);
        }
      } catch {
        // Quota exceeded
      }
      appendLog(`CUSTOM_BG_APPLIED: ${file.name}`);
    } catch {
      setError("Could not load custom background image.");
    } finally {
      if (bgInputRef.current) bgInputRef.current.value = "";
    }
  };

  const clearCustomBg = () => {
    if (soundFx) playCyberSfx("click");
    setCustomBgUrl(null);
    try {
      window.localStorage.removeItem("outlawz_custom_bg");
    } catch {
      // Ignore
    }
    appendLog("CUSTOM_BG_CLEARED");
  };

  // Recording Clock
  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [recording]);

  // Unload warning when recording
  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (recordingRef.current || (pending && !pending.fileSaved && !pending.kept && !pending.downloaded)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [pending]);

  // List saved takes
  useEffect(() => {
    let alive = true;
    void listTakes()
      .then((rows) => {
        if (alive) setTakes(rows);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // 1920x1080 Full HD Video & D3 Visualizer Canvas Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    const audio = audioRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;

    let frame = 0;
    const freqBins = new Uint8Array(256);
    const timeDomainBins = new Uint8Array(256);

    lastFrameTimeRef.current = performance.now();

    const render = (timeNow: number) => {
      const dt = Math.min(0.1, (timeNow - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = timeNow;

      const isLive = Boolean(audio && !audio.paused && audio.src);

      let graph: AudioGraph | null = null;
      if (isLive && audio) {
        graph = attachAudioGraph(audio, volumeRef.current, isMutedRef.current, (mode) => {
          setAgcMode(mode);
          appendLog(`AGC_ENGINE: ${mode.toUpperCase()} NORMALIZER READY`);
        });
        if (graph) {
          setGraphAgcEnabled(graph, agcEnabledRef.current);
          if (graph.ctx.state === "suspended") void graph.ctx.resume();
          stepAnalyserAgc(graph, dt);
        }
      }

      if (!bpmDetectorRef.current) {
        bpmDetectorRef.current = new BpmDetector();
      }

      let curBass = 0.2;
      let curMid = 0.2;
      let curTreble = 0.2;
      let curKickPulse = 0;
      let curBeatHit = false;
      let curBpm: number | null = null;
      let curBpmConf = 0;
      let curBeatPhase = 0;
      let curPeakStr = "-∞";

      if (graph && isLive) {
        graph.analyser.getByteFrequencyData(freqBins);
        graph.analyser.getByteTimeDomainData(timeDomainBins);

        const bpmState = bpmDetectorRef.current.update(freqBins, timeNow, dt);
        curKickPulse = bpmState.beatPulse;
        curBeatHit = bpmState.isBeat;
        curBpm = bpmState.bpm;
        curBpmConf = bpmState.confidence;
        curBeatPhase = bpmState.beatPhase;

        // Tempo- & beat-synced counter-clockwise disc rotation (opposite the clockwise orbiting bars)
        const tempoScale = curBpm ? Math.max(0.65, Math.min(1.6, curBpm / 120)) : 1;
        vinylAngleRef.current -= dt * (0.42 * tempoScale + curKickPulse * 0.48);

        const b0 = (freqBins[0] || 0) / 255;
        const b1 = (freqBins[1] || 0) / 255;
        const b2 = (freqBins[2] || 0) / 255;
        const b3 = (freqBins[3] || 0) / 255;
        const bassRaw = Math.pow(b0 * 0.25 + b1 * 0.35 + b2 * 0.25 + b3 * 0.15, 1.3);

        let mSum = 0;
        let tSum = 0;
        for (let i = 4; i < 72; i++) {
          if (i < 24) mSum += freqBins[i] || 0;
          else tSum += freqBins[i] || 0;
        }
        const midRaw = Math.pow(mSum / 20 / 255, 1.25);
        const trebleRaw = Math.pow(tSum / 48 / 255, 1.18);

        const bassTarget = Math.min(1, bassRaw * (0.76 + curKickPulse * 0.34) + curKickPulse * 0.1);
        const midTarget = Math.min(1, midRaw * (0.85 + curKickPulse * 0.16));
        const trebleTarget = Math.min(1, trebleRaw * 1.15);

        const sm = meterSmoothRef.current;
        sm.bass = bassTarget > sm.bass ? sm.bass + (bassTarget - sm.bass) * 0.65 : sm.bass * 0.84;
        sm.mid = midTarget > sm.mid ? sm.mid + (midTarget - sm.mid) * 0.58 : sm.mid * 0.8;
        sm.treble = trebleTarget > sm.treble ? sm.treble + (trebleTarget - sm.treble) * 0.55 : sm.treble * 0.75;

        curBass = sm.bass;
        curMid = sm.mid;
        curTreble = sm.treble;

        const peak = Math.max(...freqBins);
        if (peak > 0) {
          const db = Math.round(20 * Math.log10(peak / 255));
          curPeakStr = `${db} dBFS`;
        }

        if (timeNow - lastStateUpdateRef.current > 65) {
          lastStateUpdateRef.current = timeNow;
          setBassLevel(curBass);
          setMidLevel(curMid);
          setTrebleLevel(curTreble);
          setKickPulse(curKickPulse);
          setDetectedBpm(curBpm);
          setBpmConfidence(curBpmConf);
          setBeatPhase(curBeatPhase);
          setPeakDb(curPeakStr);
          setAgcGainDb(graph.currentGainDb);
          setAgcMode(graph.mode);
          setSampleRate(graph.ctx.sampleRate);
        }
      } else {
        if (isLive) {
          vinylAngleRef.current -= dt * 0.42;
        } else {
          vinylAngleRef.current -= dt * 0.14;
          bpmDetectorRef.current.reset();
          if (timeNow - lastStateUpdateRef.current > 150) {
            lastStateUpdateRef.current = timeNow;
            setKickPulse(0);
            setDetectedBpm(null);
            setBpmConfidence(0);
            setBeatPhase(0);
          }
        }
      }

      const parsed = parseTrackMeta(nowPlayingRef.current ?? stationRef.current?.name);

      renderVideoComposition({
        ctx: ctx2d,
        width: 1920,
        height: 1080,
        freqBins,
        timeDomainBins,
        isLive,
        visualizerEnabled: visualizerEnabledRef.current,
        musicLightsEnabled: musicLightsEnabledRef.current,
        sparklesEnabled: sparklesEnabledRef.current,
        lightingConfig: lightingConfigRef.current,
        spectrumConfig: spectrumConfigRef.current,
        theme,
        vizMode,
        artist: parsed.artist,
        title: parsed.title,
        stationName: stationRef.current?.name ?? "LIVE STREAM",
        bitrate: stationRef.current?.bitrate ?? 192,
        artworkImage: artworkImgRef.current,
        badgeImage: badgeImgRef.current,
        vinylAngle: vinylAngleRef.current,
        recording: recordingRef.current && recordModeRef.current === "video",
        recordElapsedMs: recordingRef.current && startedRef.current ? Math.max(0, Date.now() - startedRef.current) : 0,
        recordBytes: bytes,
        peakDb: curPeakStr,
        bassLevel: curBass,
        midLevel: curMid,
        trebleLevel: curTreble,
        kickPulse: curKickPulse,
        beatHit: curBeatHit,
        frameTimeMs: timeNow,
        bpm: curBpm,
        beatPhase: curBeatPhase,
        bpmConfidence: curBpmConf,
      });

      frame = window.requestAnimationFrame(render);
    };

    frame = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(frame);
  }, [theme, vizMode, bytes, activeTab]);

  const elapsed = recording && startedAt ? Math.max(0, (clock || startedAt) - startedAt) : 0;
  const displayDurationMs = recording ? elapsed : lastSessionDurationMs;
  const limit = LIMITS.find((item) => item.id === limitId) ?? LIMITS[0];
  const remaining = limit.ms ? Math.max(0, limit.ms - elapsed) : null;
  const blocked = Boolean(pending && !pending.fileSaved);
  const serverNode = parseServerNode(station.streamUrl);
  const statusNode = parseServerNode(station.statusUrl);
  const activeRecordingBitrate = recordMode === "video" ? "6,000 kbps (VP9 / Opus)" : `${station.bitrate} kbps (MP3)`;
  const activeCodecLabel =
    recordMode === "video"
      ? "WebM VP9 / MP4 H.264 + Opus Audio (1080p 60FPS)"
      : "MPEG-1 Audio Layer 3 (Icecast MP3 Stream)";

  function stopMonitor() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    setListening(false);
    appendLog("MONITOR_OFFLINE");
  }

  function stopLibraryPlayback() {
    const audio = libraryAudioRef.current;
    if (libraryUrl.current) {
      URL.revokeObjectURL(libraryUrl.current);
      libraryUrl.current = null;
    }
    playingUrlTake.current = null;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
    }
    setPlayingId(null);
  }

  async function startMonitor(next: Station) {
    const audio = audioRef.current;
    if (!audio) return;
    stopLibraryPlayback();
    audio.crossOrigin = "anonymous";
    if (audio.src !== next.streamUrl || audio.error || audio.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
      audio.src = next.streamUrl;
      audio.load();
    }
    const graph = attachAudioGraph(audio, volumeRef.current, isMutedRef.current, (mode) => {
      setAgcMode(mode);
    });
    if (graph) {
      setGraphAgcEnabled(graph, agcEnabledRef.current);
      setGraphMonitorVolume(graph, volumeRef.current, isMutedRef.current);
      setSampleRate(graph.ctx.sampleRate);
      if (graph.ctx.state === "suspended") void graph.ctx.resume();
    } else {
      audio.volume = isMutedRef.current ? 0 : volumeRef.current;
    }
    await audio.play();
    setListening(true);
    setError(null);
    appendLog(`MONITOR_STREAMING: ${next.name}`);
  }

  async function onListen() {
    setError(null);
    setNotice(null);
    if (soundFx) playCyberSfx("click");
    if (listening) {
      stopMonitor();
      return;
    }
    try {
      await startMonitor(station);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Playback blocked";
      appendLog(`MONITOR_BLOCKED: ${msg}`);
      setError("Playback blocked. Tap MONITOR LIVE again, or check stream availability.");
      setListening(false);
    }
  }

  async function onRecordAudio() {
    if (captureRef.current) {
      if (soundFx) playCyberSfx("stop");
      captureRef.current.stop();
      appendLog("CAPTURE_STOP_REQUESTED");
      return;
    }
    if (blocked || arming) return;
    setError(null);
    setNotice(null);
    if (soundFx) playCyberSfx("arm");

    const current = stationRef.current;
    const chosenLimit = LIMITS.find((item) => item.id === limitId) ?? LIMITS[0];
    let file: Awaited<ReturnType<typeof pickSaveFile>> | null = null;

    if (saveDirect) {
      setArming(true);
      try {
        if (autoSplitTracksRef.current) {
          if (!driveDirHandleRef.current && canPickDirectory()) {
            const dir = await pickDriveDirectory();
            driveDirHandleRef.current = dir;
            setDriveFolderName(dir.name);
            appendLog(`DIRECT_SINK_FOLDER_ARMED: ${dir.name} (FILE-BY-FILE)`);
          } else if (driveDirHandleRef.current) {
            appendLog(`DIRECT_SINK_FOLDER_READY: ${driveDirHandleRef.current.name} (FILE-BY-FILE)`);
          } else {
            appendLog("DIRECT_SINK_AUTO_SPLIT: PER-SONG BROWSER DOWNLOADS ARMED");
          }
        } else {
          const suggested = nowPlayingRef.current
            ? songFilename(nowPlayingRef.current, new Date(), "mp3")
            : recordingName(current.name);
          file = await pickSaveFile(suggested);
          appendLog(`DIRECT_SINK_ARMED: ${suggested}`);
        }
      } catch (err) {
        setArming(false);
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Couldn't open target file or folder.");
        return;
      }
      setArming(false);
    }

    if (monitor) {
      try {
        await startMonitor(current);
      } catch {
        setNotice("Capturing stream in silent background mode. Tap MONITOR LIVE to hear playback.");
      }
    }

    tracksRef.current = [];
    if (nowPlayingRef.current) {
      tracksRef.current = [{ t: 0, title: nowPlayingRef.current }];
    }
    setTrackLog([...tracksRef.current]);
    const begun = Date.now();
    startedRef.current = begun;
    recordingRef.current = true;
    setStartedAt(begun);
    setClock(begun);
    setBytes(0);
    setLastSessionDurationMs(0);
    setRecording(true);
    if (soundFx) playCyberSfx("rec");
    appendLog(`AUDIO_RECORDING_ENGAGED: ${current.name} [MP3]`);

    const capture = startCapture({
      url: current.streamUrl,
      file,
      limitMs: chosenLimit.ms,
      onBytes: (nextBytes) => setBytes(nextBytes),
    });
    captureRef.current = { stop: capture.stop, flushSegment: capture.flushSegment };
    const result = await capture.promise;
    const remainingSeg = !file && autoSplitTracksRef.current ? capture.flushSegment() : null;
    captureRef.current = null;
    recordingRef.current = false;
    setRecording(false);
    setLastSessionDurationMs(Math.max(0, result.endedAt - result.startedAt));
    appendLog(`CAPTURE_COMPLETE: ${formatBytes(result.bytes)}`);

    if (result.bytes === 0) {
      setError(result.error ?? "No stream data was captured. Ensure stream is online.");
      return;
    }

    if (remainingSeg && remainingSeg.bytes > 0) {
      const lastTrackTitle = tracksRef.current[tracksRef.current.length - 1]?.title || current.name;
      await saveSeparatedSongRef.current(
        lastTrackTitle,
        remainingSeg.blob,
        remainingSeg.startedAt,
        remainingSeg.endedAt,
        "audio",
      );
    }

    const primaryTitle = tracksRef.current[0]?.title || nowPlayingRef.current || undefined;
    const primaryMeta = parseTrackMeta(primaryTitle || current.name);
    const primaryArtUrl =
      (primaryTitle ? trackArtworkMapRef.current[primaryTitle] : null) || customArtworkUrl || autoArtworkUrl || null;
    const diskSplitDone = Boolean(file) || (saveDirectRef.current && autoSplitTracksRef.current);

    const finished: PendingTake = {
      id: crypto.randomUUID(),
      stationId: current.id,
      stationName: current.name,
      trackTitle: primaryTitle ? primaryMeta.title || primaryTitle : undefined,
      artist: primaryTitle ? primaryMeta.artist : undefined,
      artworkUrl: primaryArtUrl,
      startedAt: result.startedAt,
      endedAt: result.endedAt,
      bytes: result.bytes,
      tracks: [...tracksRef.current],
      reason: result.reason === "error" ? "stopped" : result.reason,
      blob: diskSplitDone
        ? null
        : new Blob(result.chunks.map((chunk) => chunk.buffer as ArrayBuffer), { type: "audio/mpeg" }),
      fileSaved: diskSplitDone,
      kept: false,
      downloaded: diskSplitDone,
      mediaType: "audio",
    };
    setPending(finished);
    if (result.reason === "dropped") {
      setNotice("Live stream concluded early. Captured take is preserved.");
    }
  }

  async function onRecordVideo() {
    if (captureRef.current) {
      if (soundFx) playCyberSfx("stop");
      captureRef.current.stop();
      appendLog("VIDEO_CAPTURE_STOP_REQUESTED");
      return;
    }
    if (blocked || arming) return;
    setError(null);
    setNotice(null);
    if (soundFx) playCyberSfx("arm");

    const current = stationRef.current;
    const chosenLimit = LIMITS.find((item) => item.id === limitId) ?? LIMITS[0];

    if (saveDirect && autoSplitTracksRef.current && !driveDirHandleRef.current && canPickDirectory()) {
      setArming(true);
      try {
        const dir = await pickDriveDirectory();
        driveDirHandleRef.current = dir;
        setDriveFolderName(dir.name);
        appendLog(`DIRECT_SINK_VIDEO_FOLDER_ARMED: ${dir.name}`);
      } catch (err) {
        setArming(false);
        if (err instanceof DOMException && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Couldn't open target folder.");
        return;
      }
      setArming(false);
    }

    try {
      await startMonitor(current);
    } catch {
      setError("Playback blocked. Tap Monitor Live, then try recording video.");
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      setError("Visualizer display is initializing. Switch to Player Deck tab and retry.");
      return;
    }

    const canvasElement = canvas as HTMLCanvasElement & {
      captureStream?: (fps?: number) => MediaStream;
      mozCaptureStream?: (fps?: number) => MediaStream;
    };
    const canvasStream: MediaStream | null = canvasElement.captureStream
      ? canvasElement.captureStream(60)
      : canvasElement.mozCaptureStream
      ? canvasElement.mozCaptureStream(60)
      : null;

    if (!canvasStream) {
      setError("Video recording is not supported in this browser engine.");
      return;
    }

    const audio = audioRef.current;
    const graph = audio
      ? attachAudioGraph(audio, volumeRef.current, isMutedRef.current, (mode) => {
          setAgcMode(mode);
        })
      : null;
    if (graph) {
      setGraphAgcEnabled(graph, agcEnabledRef.current);
      if (graph.ctx.state === "suspended") await graph.ctx.resume();
    }
    const audioTrack = graph?.streamDest.stream.getAudioTracks()[0];

    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    if (audioTrack) {
      tracks.push(audioTrack);
    }
    const combinedStream = new MediaStream(tracks);

    let mimeType = "video/webm";
    if (typeof MediaRecorder !== "undefined") {
      if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")) {
        mimeType = "video/webm;codecs=vp9,opus";
      } else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")) {
        mimeType = "video/webm;codecs=vp8,opus";
      } else if (MediaRecorder.isTypeSupported("video/mp4")) {
        mimeType = "video/mp4";
      }
    }

    tracksRef.current = [];
    if (nowPlayingRef.current) {
      tracksRef.current = [{ t: 0, title: nowPlayingRef.current }];
    }
    setTrackLog([...tracksRef.current]);
    const sessionStart = Date.now();
    startedRef.current = sessionStart;
    recordingRef.current = true;
    setStartedAt(sessionStart);
    setClock(sessionStart);
    setBytes(0);
    setLastSessionDurationMs(0);
    setRecording(true);
    if (soundFx) playCyberSfx("rec");
    appendLog(`VIDEO_RECORDING_ENGAGED: 1080P FULL HD // [${mimeType}]`);

    let totalSessionBytes = 0;
    let userStopped = false;
    let limitTimerId: number | null = null;
    let activeRecorder: MediaRecorder | null = null;
    let activeSplitTitle: string | null = null;
    let lastBlob: Blob | null = null;

    const recordSegment = () =>
      new Promise<{ blob: Blob; splitTitle: string | null; startedAt: number; endedAt: number }>((resolve, reject) => {
        const segStart = Date.now();
        const segChunks: Blob[] = [];
        let rec: MediaRecorder;
        try {
          rec = new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 6000000 });
        } catch {
          rec = new MediaRecorder(combinedStream);
        }
        activeRecorder = rec;
        videoRecorderRef.current = rec;
        videoChunksRef.current = segChunks;

        rec.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            segChunks.push(e.data);
            totalSessionBytes += e.data.size;
            setBytes(totalSessionBytes);
          }
        };

        rec.onstop = () => {
          const finalBlob = new Blob(segChunks, { type: rec.mimeType || mimeType });
          const titleToSplit = activeSplitTitle;
          activeSplitTitle = null;
          resolve({ blob: finalBlob, splitTitle: titleToSplit, startedAt: segStart, endedAt: Date.now() });
        };

        rec.onerror = (err) => reject(err);
        rec.start(1000);
      });

    if (chosenLimit.ms) {
      limitTimerId = window.setTimeout(() => {
        userStopped = true;
        if (activeRecorder && activeRecorder.state === "recording") {
          activeRecorder.stop();
          appendLog("AUTO_LIMIT_REACHED: VIDEO_CONCLUDED");
        }
      }, chosenLimit.ms);
    }

    captureRef.current = {
      stop: () => {
        userStopped = true;
        if (limitTimerId) clearTimeout(limitTimerId);
        if (activeRecorder && activeRecorder.state === "recording") activeRecorder.stop();
      },
      splitVideo: (completedTitle: string) => {
        if (activeRecorder && activeRecorder.state === "recording") {
          activeSplitTitle = completedTitle;
          activeRecorder.stop();
        }
      },
    };

    try {
      while (!userStopped) {
        const seg = await recordSegment();
        lastBlob = seg.blob;
        if (seg.splitTitle && seg.blob.size > 0) {
          await saveSeparatedSongRef.current(seg.splitTitle, seg.blob, seg.startedAt, seg.endedAt, "video");
        } else if (userStopped && autoSplitTracksRef.current && seg.blob.size > 0) {
          const finalTitle = tracksRef.current[tracksRef.current.length - 1]?.title || current.name;
          await saveSeparatedSongRef.current(finalTitle, seg.blob, seg.startedAt, seg.endedAt, "video");
        }
      }

      if (limitTimerId) clearTimeout(limitTimerId);
      const ended = Date.now();
      captureRef.current = null;
      videoRecorderRef.current = null;
      recordingRef.current = false;
      setRecording(false);
      setLastSessionDurationMs(Math.max(0, ended - sessionStart));
      appendLog(`VIDEO_RECORDING_COMPLETE: ${formatBytes(totalSessionBytes)}`);

      if (!lastBlob || totalSessionBytes === 0) {
        setError("No video stream data was captured.");
        return;
      }

      const primaryTitle = tracksRef.current[0]?.title || nowPlayingRef.current || undefined;
      const primaryMeta = parseTrackMeta(primaryTitle || current.name);
      const primaryArtUrl =
        (primaryTitle ? trackArtworkMapRef.current[primaryTitle] : null) || customArtworkUrl || autoArtworkUrl || null;
      const videoAutoSaved = Boolean(saveDirectRef.current && autoSplitTracksRef.current);

      const finished: PendingTake = {
        id: crypto.randomUUID(),
        stationId: current.id,
        stationName: current.name,
        trackTitle: primaryTitle ? primaryMeta.title || primaryTitle : undefined,
        artist: primaryTitle ? primaryMeta.artist : undefined,
        artworkUrl: primaryArtUrl,
        startedAt: sessionStart,
        endedAt: ended,
        bytes: lastBlob.size,
        tracks: [...tracksRef.current],
        reason: "stopped",
        blob: lastBlob,
        fileSaved: videoAutoSaved,
        kept: false,
        downloaded: videoAutoSaved,
        mediaType: "video",
      };
      setPending(finished);
    } catch (err) {
      if (limitTimerId) clearTimeout(limitTimerId);
      captureRef.current = null;
      videoRecorderRef.current = null;
      recordingRef.current = false;
      setRecording(false);
      setError(err instanceof Error ? err.message : "Video capture failed.");
    }
  }

  async function onRecord() {
    if (recordMode === "video") {
      await onRecordVideo();
    } else {
      await onRecordAudio();
    }
  }

  async function onKeep() {
    if (!pending?.blob || pending.kept) return;
    setError(null);
    if (soundFx) playCyberSfx("click");
    try {
      const trackLabel = pending.trackTitle
        ? pending.artist && !pending.trackTitle.includes(" - ")
          ? `${pending.artist} - ${pending.trackTitle}`
          : pending.trackTitle
        : pending.tracks[0]?.title;
      let blobToSave = pending.blob;
      let parsed = parseTrackMeta(trackLabel || pending.stationName);
      if (pending.trackTitle) parsed = { ...parsed, title: pending.trackTitle };
      if (pending.artist) parsed = { ...parsed, artist: pending.artist };

      let artworkDataUrl: string | undefined;
      let artUrl: string | null =
        pending.artworkUrl ||
        (trackLabel ? trackArtworkMapRef.current[trackLabel] : null) ||
        customArtworkUrl ||
        (trackLabel && trackLabel === nowPlayingRef.current ? autoArtworkUrl : null) ||
        null;

      if (pending.mediaType === "audio") {
        const enriched = await prepareMp3WithMetadata(pending.blob, trackLabel, pending.stationName, pending.startedAt, {
          imageUrlOverride: artUrl,
          titleOverride: parsed.title,
          artistOverride: parsed.artist,
          genreOverride: liveMetaRef.current?.genre || undefined,
          bpmOverride: detectedBpm,
        });
        blobToSave = enriched.blob;
        parsed = enriched.parsed;
        artUrl = enriched.artUrl;
        artworkDataUrl = enriched.thumbnailDataUrl;
      } else {
        const resolved = await resolveReliableTrackArtwork(trackLabel, parsed, artUrl);
        artUrl = resolved.artUrl;
        artworkDataUrl = resolved.thumbnailDataUrl;
      }

      const meta: TakeMeta = {
        id: pending.id,
        stationId: pending.stationId,
        stationName: pending.stationName,
        trackTitle: trackLabel ? parsed.title || trackLabel : undefined,
        artist: trackLabel ? parsed.artist : undefined,
        album: pending.stationName,
        genre: liveMetaRef.current?.genre || undefined,
        artworkUrl: artUrl && !artUrl.startsWith("data:") ? artUrl : undefined,
        artworkDataUrl,
        startedAt: pending.startedAt,
        endedAt: pending.endedAt,
        bytes: blobToSave.size,
        tracks: pending.tracks,
        mediaType: pending.mediaType,
        bpm: detectedBpm,
        lightingPreset: lightingConfigRef.current.preset,
        vizMode,
        bitrate: station.bitrate,
      };
      await saveTake(meta, blobToSave);
      setPending({ ...pending, kept: true, bytes: blobToSave.size });
      setTakes(await listTakes());
      appendLog(`TAPE_ARCHIVED: ${formatTitleArtistLabel(meta.trackTitle || meta.stationName, meta.artist)}`);
    } catch {
      setError("Local storage full for in-browser tapes. Download file directly.");
    }
  }

  async function onDownload() {
    if (!pending?.blob) return;
    if (soundFx) playCyberSfx("click");
    const isVideo = pending.mediaType === "video";
    const ext = isVideo ? (pending.blob.type.includes("mp4") ? "mp4" : "webm") : "mp3";
    const trackLabel = pending.trackTitle
      ? pending.artist && !pending.trackTitle.includes(" - ")
        ? `${pending.artist} - ${pending.trackTitle}`
        : pending.trackTitle
      : pending.tracks[0]?.title;
    const parsed = parseTrackMeta(trackLabel || pending.stationName);
    const titleVal = pending.trackTitle || parsed.title;
    const artistVal = pending.artist || parsed.artist;
    let outBlob = pending.blob;

    if (!isVideo) {
      const enriched = await prepareMp3WithMetadata(pending.blob, trackLabel, pending.stationName, pending.startedAt, {
        imageUrlOverride: pending.artworkUrl,
        titleOverride: titleVal,
        artistOverride: artistVal,
        genreOverride: liveMetaRef.current?.genre || undefined,
        bpmOverride: detectedBpm,
      });
      outBlob = enriched.blob;
    }

    const filename = trackLabel
      ? songFilename(titleVal, new Date(pending.startedAt), ext, artistVal)
      : recordingName(pending.stationName, new Date(pending.startedAt), ext);

    downloadBlob(outBlob, filename);
    setPending({ ...pending, downloaded: true });
    appendLog(`${isVideo ? "VIDEO" : "MP3"}_EXPORTED: ${filename}`);
  }

  function onCueSheet() {
    if (!pending) return;
    if (soundFx) playCyberSfx("click");
    const lines = [
      `=== OUTLAWZ CYBER RECORDING LOG ===`,
      `Station: ${pending.stationName}`,
      `Captured: ${new Date(pending.startedAt).toLocaleString()}`,
      `Duration: ${formatDuration(pending.endedAt - pending.startedAt)}`,
      `Size: ${formatBytes(pending.bytes)}`,
      `Type: ${pending.mediaType?.toUpperCase() ?? "AUDIO"} (1080p 60fps)`,
      "",
      `TRACK MARKS:`,
      ...(pending.tracks.length
        ? pending.tracks.map((mark) => `${formatDuration(mark.t)}  [TRACK] ${mark.title}`)
        : ["No metadata marks announced during stream."]),
    ];
    downloadBlob(
      new Blob([lines.join("\n")], { type: "text/plain" }),
      recordingName(pending.stationName, new Date(pending.startedAt), "txt"),
    );
  }

  async function onPlayTake(meta: TakeMeta) {
    if (soundFx) playCyberSfx("click");
    if (playingId === meta.id || playingVideoTake?.id === meta.id) {
      stopLibraryPlayback();
      if (playingVideoTake) {
        URL.revokeObjectURL(playingVideoTake.url);
        setPlayingVideoTake(null);
      }
      return;
    }
    setError(null);
    setBusyId(meta.id);
    try {
      stopMonitor();
      const blob = await getTakeBlob(meta.id);
      if (!blob) {
        setError("Take file unavailable in local cache.");
        return;
      }
      stopLibraryPlayback();
      const url = URL.createObjectURL(blob);

      if (meta.mediaType === "video") {
        setPlayingVideoTake({ id: meta.id, url, title: meta.trackTitle || meta.stationName });
        appendLog(`PLAYBACK_VIDEO_TAPE: ${meta.trackTitle || meta.stationName}`);
        return;
      }

      libraryUrl.current = url;
      playingUrlTake.current = meta.id;
      const audio = libraryAudioRef.current;
      if (!audio) return;
      audio.src = url;
      audio.volume = isMuted ? 0 : volumeRef.current;
      await audio.play();
      setPlayingId(meta.id);
      appendLog(`PLAYBACK_TAPE: ${meta.trackTitle || meta.stationName}`);
    } catch {
      setError("Tape playback error.");
    } finally {
      setBusyId(null);
    }
  }

  async function exportTakeFile(meta: TakeMeta, preferDrive = false) {
    const blob = await getTakeBlob(meta.id);
    if (!blob) return null;
    const isVideo = meta.mediaType === "video";
    const ext = isVideo ? (blob.type.includes("mp4") ? "mp4" : "webm") : "mp3";
    const fallbackRaw = meta.tracks[0]?.title;
    const parsedFallback = parseTrackMeta(fallbackRaw || meta.stationName);
    const titleVal = meta.trackTitle?.trim() || (fallbackRaw ? parsedFallback.title : "");
    const artistVal = meta.artist?.trim() || (fallbackRaw ? parsedFallback.artist : "");
    const lookupRaw = artistVal && titleVal ? `${artistVal} - ${titleVal}` : titleVal || fallbackRaw || meta.stationName;

    let outBlob = blob;
    if (!isVideo) {
      const enriched = await prepareMp3WithMetadata(
        blob,
        lookupRaw,
        meta.album || meta.stationName,
        meta.startedAt,
        {
          imageUrlOverride: meta.artworkDataUrl || meta.artworkUrl || null,
          titleOverride: titleVal || meta.stationName,
          artistOverride: artistVal || undefined,
          albumOverride: meta.album || meta.stationName,
          genreOverride: meta.genre,
          bpmOverride: meta.bpm ?? null,
          commentOverride: meta.comment,
        },
      );
      outBlob = enriched.blob;
    }

    const filename = titleVal
      ? songFilename(titleVal, new Date(meta.startedAt), ext, artistVal)
      : recordingName(meta.stationName, new Date(meta.startedAt), ext);

    if (preferDrive && driveDirHandleRef.current) {
      await writeBlobToDirectory(driveDirHandleRef.current, filename, outBlob);
    } else {
      downloadBlob(outBlob, filename);
    }
    return filename;
  }

  function startEditingTake(take: TakeMeta) {
    if (soundFx) playCyberSfx("click");
    setEditingTakeId(take.id);
    setEditTitle(take.trackTitle || "");
    setEditArtist(take.artist || "");
    setEditAlbum(take.album || take.stationName);
    setEditGenre(take.genre || "");
    setEditBpm(take.bpm ? String(take.bpm) : "");
    setEditTags((take.tags ?? []).join(", "));
    setEditArtworkDataUrl(take.artworkDataUrl);
  }

  function cancelEditingTake() {
    setEditingTakeId(null);
    setEditBusy(false);
    setEditFetchingArt(false);
  }

  async function handleEditArtworkUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const objectUrl = URL.createObjectURL(file);
    try {
      const thumb = await renderArtworkThumbnailDataUrl(objectUrl, null, 400);
      if (thumb) setEditArtworkDataUrl(thumb);
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function handleFetchEditArtwork() {
    const titleVal = editTitle.trim();
    const artistVal = editArtist.trim();
    if (!titleVal && !artistVal) return;
    setEditFetchingArt(true);
    try {
      const res = await getTrackArtworkDataUrl({
        data: {
          rawTitle: artistVal && titleVal ? `${artistVal} - ${titleVal}` : titleVal || artistVal,
          title: titleVal,
          artist: artistVal,
          imageUrl: "",
        },
      });
      const candidate = res.dataUrl || res.imageUrl;
      if (candidate) {
        const thumb = await renderArtworkThumbnailDataUrl(candidate, null, 400);
        setEditArtworkDataUrl(thumb || res.dataUrl || undefined);
        appendLog(`ARTWORK_UPDATED: ${formatTitleArtistLabel(titleVal, artistVal)}`);
      } else {
        setError("No matching album artwork found for this title/artist.");
      }
    } catch {
      setError("Could not fetch album artwork right now.");
    } finally {
      setEditFetchingArt(false);
    }
  }

  async function saveEditingTake(take: TakeMeta) {
    setEditBusy(true);
    setError(null);
    try {
      const cleanTitle = editTitle.trim() || take.stationName;
      const cleanArtist = editArtist.trim() || undefined;
      const cleanAlbum = editAlbum.trim() || take.stationName;
      const cleanGenre = editGenre.trim() || undefined;
      const parsedBpm = editBpm.trim() ? Number.parseInt(editBpm.trim(), 10) : null;
      const cleanTags = editTags
        .split(",")
        .map((s) => s.trim().replace(/^#/, ""))
        .filter(Boolean);

      const updated: TakeMeta = {
        ...take,
        trackTitle: cleanTitle,
        artist: cleanArtist,
        album: cleanAlbum,
        genre: cleanGenre,
        bpm: parsedBpm && Number.isFinite(parsedBpm) && parsedBpm > 0 ? parsedBpm : take.bpm ?? null,
        tags: cleanTags,
        artworkDataUrl: editArtworkDataUrl,
      };

      await updateTakeMeta(updated);
      setTakes(await listTakes());
      setEditingTakeId(null);
      if (soundFx) playCyberSfx("click");
      appendLog(`TAGS_UPDATED: ${formatTitleArtistLabel(cleanTitle, cleanArtist)}`);
    } catch {
      setError("Could not save updated track tags.");
    } finally {
      setEditBusy(false);
    }
  }

  async function onDownloadTake(meta: TakeMeta) {
    if (soundFx) playCyberSfx("click");
    setBusyId(meta.id);
    try {
      const filename = await exportTakeFile(meta, false);
      if (!filename) {
        setError("Tape not found.");
        return;
      }
      appendLog(`TAPE_EXPORTED: ${filename}`);
    } finally {
      setBusyId(null);
    }
  }

  async function onDeleteTake(id: string) {
    if (soundFx) playCyberSfx("stop");
    if (playingId === id) stopLibraryPlayback();
    if (playingVideoTake?.id === id) {
      URL.revokeObjectURL(playingVideoTake.url);
      setPlayingVideoTake(null);
    }
    await deleteTake(id);
    setConfirmId(null);
    setSelectedTakeIds((prev) => prev.filter((item) => item !== id));
    setTakes(await listTakes());
    appendLog("TAPE_PURGED_FROM_VAULT");
  }

  function toggleSelectTake(id: string) {
    setBatchDeleteConfirm(false);
    setSelectedTakeIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function toggleSelectAllTakes() {
    setBatchDeleteConfirm(false);
    if (takes.length === 0) return;
    if (selectedTakeIds.length === takes.length) {
      setSelectedTakeIds([]);
    } else {
      setSelectedTakeIds(takes.map((t) => t.id));
    }
  }

  async function onSaveTakesBatch(targetTakes: TakeMeta[]) {
    if (targetTakes.length === 0 || batchBusy) return;
    if (soundFx) playCyberSfx("click");
    setBatchBusy(true);
    setError(null);
    try {
      let exported = 0;
      const useDrive = Boolean(driveDirHandleRef.current);
      for (const take of targetTakes) {
        const name = await exportTakeFile(take, useDrive);
        if (name) exported += 1;
        if (!useDrive) {
          await new Promise((r) => window.setTimeout(r, 180));
        }
      }
      appendLog(`BATCH_SAVED: ${exported} TRACK(S) ${useDrive ? `-> ${driveDirHandleRef.current?.name}` : "TO DOWNLOADS"}`);
    } catch {
      setError("Failed while batch exporting one or more tracks.");
    } finally {
      setBatchBusy(false);
    }
  }

  async function onBatchDeleteTakes(ids: string[]) {
    if (ids.length === 0 || batchBusy) return;
    if (soundFx) playCyberSfx("stop");
    setBatchBusy(true);
    try {
      if (playingId && ids.includes(playingId)) stopLibraryPlayback();
      if (playingVideoTake && ids.includes(playingVideoTake.id)) {
        URL.revokeObjectURL(playingVideoTake.url);
        setPlayingVideoTake(null);
      }
      for (const id of ids) {
        await deleteTake(id);
      }
      setSelectedTakeIds((prev) => prev.filter((id) => !ids.includes(id)));
      setBatchDeleteConfirm(false);
      setConfirmId(null);
      setTakes(await listTakes());
      appendLog(`BATCH_PURGED: ${ids.length} TAPE(S) REMOVED FROM VAULT`);
    } finally {
      setBatchBusy(false);
    }
  }

  function onVolume(next: number) {
    volumeRef.current = next;
    setVolume(next);
    const nextMuted = isMutedRef.current && next > 0 ? false : isMutedRef.current;
    if (isMutedRef.current && next > 0) {
      setIsMuted(false);
      isMutedRef.current = false;
    }
    const audio = audioRef.current as (HTMLAudioElement & { __graph?: AudioGraph }) | null;
    if (audio?.__graph) {
      setGraphMonitorVolume(audio.__graph, next, nextMuted);
    } else if (audio) {
      audio.volume = next;
    }
    if (libraryAudioRef.current) libraryAudioRef.current.volume = next;
  }

  function toggleMute() {
    if (soundFx) playCyberSfx("click");
    const audio = audioRef.current as (HTMLAudioElement & { __graph?: AudioGraph }) | null;
    if (isMutedRef.current) {
      setIsMuted(false);
      isMutedRef.current = false;
      const restored = preMuteVolume.current > 0 ? preMuteVolume.current : 0.9;
      onVolume(restored);
      appendLog(`AUDIO_UNMUTED (${Math.round(restored * 100)}%)`);
    } else {
      preMuteVolume.current = volumeRef.current;
      setIsMuted(true);
      isMutedRef.current = true;
      if (audio?.__graph) {
        setGraphMonitorVolume(audio.__graph, volumeRef.current, true);
      } else if (audio) {
        audio.volume = 0;
      }
      if (libraryAudioRef.current) libraryAudioRef.current.volume = 0;
      appendLog("AUDIO_MUTED");
    }
  }

  // Keep latest shortcut handlers in refs so global keydown listener stays stable
  const onListenActionRef = useRef(onListen);
  onListenActionRef.current = onListen;
  const toggleMuteActionRef = useRef(toggleMute);
  toggleMuteActionRef.current = toggleMute;

  // Global keyboard shortcuts scoped to the radio player:
  // Space -> Play/Pause | M -> Mute | R -> Toggle Audio/Video recording mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.repeat) return;

      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          tag === "OPTION" ||
          target.isContentEditable
        ) {
          return;
        }
        if (tag === "VIDEO" || tag === "AUDIO") {
          return;
        }
        const insideApp =
          target === document.body ||
          target === document.documentElement ||
          Boolean(deckRef.current?.contains(target));
        if (!insideApp) return;

        if (e.code === "Space" && target.closest('button, a, summary, [role="button"]')) {
          return;
        }
      }

      const key = e.key.toLowerCase();
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        void onListenActionRef.current();
      } else if (key === "m") {
        e.preventDefault();
        toggleMuteActionRef.current();
      } else if (key === "r") {
        if (recordingRef.current || armingRef.current) return;
        e.preventDefault();
        const nextMode = recordModeRef.current === "audio" ? "video" : "audio";
        setRecordMode(nextMode);
        if (soundFx) playCyberSfx("click");
        appendLog(`CAPTURE_MODE_SWITCHED: ${nextMode === "video" ? "VIDEO (1080P)" : "AUDIO (MP3)"}`);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [soundFx]);

  const onRecordAudioRef = useRef(onRecordAudio);
  onRecordAudioRef.current = onRecordAudio;
  const onRecordVideoRef = useRef(onRecordVideo);
  onRecordVideoRef.current = onRecordVideo;

  // Recording Scheduler Loop (checks start/stop window every 1s when armed)
  useEffect(() => {
    if (!scheduleEnabled) {
      scheduledStopAtRef.current = null;
      return;
    }

    const checkSchedule = () => {
      const now = Date.now();
      setScheduleNow(now);
      const win = computeNextScheduleWindow(scheduleStart, scheduleStop, now);

      if (!recordingRef.current && !armingRef.current && win.inWindow && lastTriggeredStartRef.current !== win.startMs) {
        if (scheduleFormat === "video" && activeTab !== "deck") {
          setActiveTab("deck");
          return;
        }
        lastTriggeredStartRef.current = win.startMs;
        scheduledStopAtRef.current = win.stopMs;
        setPending(null);
        setRecordMode(scheduleFormat);
        appendLog(`SCHEDULED_RECORDING_STARTED (${scheduleStart} -> ${scheduleStop})`);
        if (scheduleFormat === "video") {
          void onRecordVideoRef.current();
        } else {
          void onRecordAudioRef.current();
        }
        return;
      }

      if (recordingRef.current && scheduledStopAtRef.current && now >= scheduledStopAtRef.current) {
        scheduledStopAtRef.current = null;
        captureRef.current?.stop();
        appendLog("SCHEDULED_RECORDING_STOPPED");
      }
    };

    checkSchedule();
    const id = window.setInterval(checkSchedule, 1000);
    return () => window.clearInterval(id);
  }, [scheduleEnabled, scheduleStart, scheduleStop, scheduleFormat, activeTab]);

  function addCustomStation() {
    if (!customName.trim() || !customUrl.trim()) return;
    const newStation: Station = {
      id: `custom-${Date.now()}`,
      name: customName.trim(),
      tagline: "Custom OutLawZ Feed",
      streamUrl: customUrl.trim(),
      statusUrl: "",
      bitrate: 192,
    };
    setStationsList((prev) => [...prev, newStation]);
    setStationId(newStation.id);
    setCustomName("");
    setCustomUrl("");
    setActiveTab("deck");
    appendLog(`CUSTOM_FEED_CONFIGURED: ${newStation.name}`);
  }

  // Technical Rack Mount Palette mappings (Variation 1)
  const themeClasses = {
    gold: {
      accentText: "text-[#ff9900]",
      accentBg: "bg-[#ff9900]",
      accentBorder: "border-[#ff9900]",
      glowBorder: "border-[#ff9900]/70 hover:border-[#ff9900]",
      ringColor: "ring-[#ff9900]",
      badgeBg: "bg-[#ff9900]/15 text-[#ff9900] border-[#ff9900]/60",
      hudGlow: "",
      panelBg: "bg-[#11141a] border-[#334155]",
      subPanelBg: "bg-[#11141a] border-[#334155]",
      cellBg: "bg-[#090c10] border-[#334155]",
      recBg: "bg-[#ef4444]",
      sliderClass: "theme-slider-gold",
      checkClass: "theme-check-gold",
      flankColor: "text-[#ff9900]",
      battlestationBg: "cyber-battlestation-gold",
      hex: "#ff9900",
    },
    cyan: {
      accentText: "text-[#06b6d4]",
      accentBg: "bg-[#06b6d4]",
      accentBorder: "border-[#06b6d4]",
      glowBorder: "border-[#06b6d4]/70 hover:border-[#06b6d4]",
      ringColor: "ring-[#06b6d4]",
      badgeBg: "bg-[#06b6d4]/15 text-[#06b6d4] border-[#06b6d4]/60",
      hudGlow: "",
      panelBg: "bg-[#11141a] border-[#334155]",
      subPanelBg: "bg-[#11141a] border-[#334155]",
      cellBg: "bg-[#090c10] border-[#334155]",
      recBg: "bg-[#ef4444]",
      sliderClass: "theme-slider-cyan",
      checkClass: "theme-check-cyan",
      flankColor: "text-[#06b6d4]",
      battlestationBg: "cyber-battlestation-cyan",
      hex: "#06b6d4",
    },
    purple: {
      accentText: "text-[#c026d3]",
      accentBg: "bg-[#c026d3]",
      accentBorder: "border-[#c026d3]",
      glowBorder: "border-[#c026d3]/70 hover:border-[#c026d3]",
      ringColor: "ring-[#c026d3]",
      badgeBg: "bg-[#c026d3]/15 text-[#e879f9] border-[#c026d3]/60",
      hudGlow: "",
      panelBg: "bg-[#11141a] border-[#334155]",
      subPanelBg: "bg-[#11141a] border-[#334155]",
      cellBg: "bg-[#090c10] border-[#334155]",
      recBg: "bg-[#ef4444]",
      sliderClass: "theme-slider-purple",
      checkClass: "theme-check-purple",
      flankColor: "text-[#c026d3]",
      battlestationBg: "cyber-battlestation-purple",
      hex: "#c026d3",
    },
    crimson: {
      accentText: "text-[#ef4444]",
      accentBg: "bg-[#ef4444]",
      accentBorder: "border-[#ef4444]",
      glowBorder: "border-[#ef4444]/70 hover:border-[#ef4444]",
      ringColor: "ring-[#ef4444]",
      badgeBg: "bg-[#ef4444]/15 text-[#ff6b4a] border-[#ef4444]/60",
      hudGlow: "",
      panelBg: "bg-[#141011] border-[#3b292c]",
      subPanelBg: "bg-[#141011] border-[#3b292c]",
      cellBg: "bg-[#0b0708] border-[#3b292c]",
      recBg: "bg-[#ef4444]",
      sliderClass: "theme-slider-crimson",
      checkClass: "theme-check-crimson",
      flankColor: "text-[#ef4444]",
      battlestationBg: "cyber-battlestation-crimson",
      hex: "#ef4444",
    },
    emerald: {
      accentText: "text-[#10b981]",
      accentBg: "bg-[#10b981]",
      accentBorder: "border-[#10b981]",
      glowBorder: "border-[#10b981]/70 hover:border-[#10b981]",
      ringColor: "ring-[#10b981]",
      badgeBg: "bg-[#10b981]/15 text-[#34d399] border-[#10b981]/60",
      hudGlow: "",
      panelBg: "bg-[#0c1412] border-[#264038]",
      subPanelBg: "bg-[#0c1412] border-[#264038]",
      cellBg: "bg-[#060b0a] border-[#264038]",
      recBg: "bg-[#ef4444]",
      sliderClass: "theme-slider-emerald",
      checkClass: "theme-check-emerald",
      flankColor: "text-[#10b981]",
      battlestationBg: "cyber-battlestation-emerald",
      hex: "#10b981",
    },
    vaporwave: {
      accentText: "text-[#ff3ca6]",
      accentBg: "bg-[#ff3ca6]",
      accentBorder: "border-[#ff3ca6]",
      glowBorder: "border-[#ff3ca6]/70 hover:border-[#00f0ff]",
      ringColor: "ring-[#00f0ff]",
      badgeBg: "bg-[#ff3ca6]/15 text-[#ff73c0] border-[#ff3ca6]/60",
      hudGlow: "",
      panelBg: "bg-[#120d1d] border-[#3c2d5c]",
      subPanelBg: "bg-[#120d1d] border-[#3c2d5c]",
      cellBg: "bg-[#090612] border-[#3c2d5c]",
      recBg: "bg-[#ef4444]",
      sliderClass: "theme-slider-vaporwave",
      checkClass: "theme-check-vaporwave",
      flankColor: "text-[#00f0ff]",
      battlestationBg: "cyber-battlestation-vaporwave",
      hex: "#ff3ca6",
    },
    royal: {
      accentText: "text-[#eab308]",
      accentBg: "bg-[#eab308]",
      accentBorder: "border-[#eab308]",
      glowBorder: "border-[#eab308]/70 hover:border-[#fde047]",
      ringColor: "ring-[#eab308]",
      badgeBg: "bg-[#eab308]/15 text-[#fde047] border-[#eab308]/60",
      hudGlow: "",
      panelBg: "bg-[#14120d] border-[#423a25]",
      subPanelBg: "bg-[#14120d] border-[#423a25]",
      cellBg: "bg-[#0a0907] border-[#423a25]",
      recBg: "bg-[#ef4444]",
      sliderClass: "theme-slider-royal",
      checkClass: "theme-check-royal",
      flankColor: "text-[#eab308]",
      battlestationBg: "cyber-battlestation-royal",
      hex: "#eab308",
    },
  }[theme];

  const parsedMeta = nowPlaying
    ? parseTrackMeta(nowPlaying)
    : {
        raw: "",
        artist: station.name,
        title: metadataSyncError ? "Metadata Feed Reconnecting..." : "Waiting for Live Track...",
        searchQuery: "",
        cleanArtist: "",
        cleanTitle: "",
      };
  const liveBitrate = liveMeta?.bitrate || station.bitrate;
  const activeArtworkUrl = customArtworkUrl || autoArtworkUrl || activeLogoUrl;
  const metaSourceLabel =
    liveMeta?.source === "icecast-json"
      ? "ICECAST JSON"
      : liveMeta?.source === "icy-stream"
      ? "ICY STREAM"
      : metadataSyncError
      ? "SYNC RETRY"
      : "CONNECTING";
  const lastMetaRefreshLabel = liveMeta?.fetchedAt
    ? new Date(liveMeta.fetchedAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  return (
    <div
      ref={deckRef}
      className={`flex flex-col gap-3 text-fg font-sans relative ${themeClasses.battlestationBg}`}
      suppressHydrationWarning
    >
      {/* Custom Background Image Layer */}
      {customBgUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500"
          style={{
            backgroundImage: `url(${customBgUrl})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            opacity: bgOpacity,
          }}
        />
      )}

      {/* Hidden File Inputs for Custom Artwork, Record Button Logo, and Background Image */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleArtworkUpload}
        className="hidden"
      />
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleLogoUpload(e)}
        className="hidden"
      />
      <input
        ref={bgInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleBgUpload(e)}
        className="hidden"
      />

      {/* 01: TOP RACK BRAND HEADER */}
      <header className={`relative z-10 rounded border px-4 py-2 ${themeClasses.panelBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="relative h-10 w-10 shrink-0">
              <div
                className={`relative flex h-10 w-10 items-center justify-center rounded-full border-2 ${themeClasses.accentBorder} bg-black overflow-hidden transition-transform duration-100 ${
                  !listening && sparklesEnabled ? "animate-emblem-breathe" : ""
                }`}
                style={{
                  transform: listening
                    ? `scale(${(1 + kickPulse * 0.14 + bassLevel * 0.05).toFixed(3)})`
                    : undefined,
                  boxShadow: listening
                    ? `0 0 ${Math.round(10 + kickPulse * 20)}px ${themeClasses.hex}aa`
                    : sparklesEnabled
                    ? `0 0 10px ${themeClasses.hex}66`
                    : undefined,
                }}
              >
                <img
                  src={activeLogoUrl}
                  alt="OutLawZ Emblem"
                  className="h-full w-full rounded-full object-cover"
                />
                {sparklesEnabled && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer-sweep"
                  />
                )}
              </div>
              {sparklesEnabled && (
                <>
                  <Sparkles
                    aria-hidden="true"
                    className={`pointer-events-none absolute -top-1 -right-1 h-3 w-3 ${themeClasses.accentText} animate-sparkle-twinkle`}
                  />
                  <Sparkles
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-0.5 -left-1 h-2.5 w-2.5 text-white animate-sparkle-twinkle"
                    style={{ animationDelay: "1.2s" }}
                  />
                </>
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-syne text-xl sm:text-[1.4rem] font-extrabold tracking-tight text-white leading-none">
                  OutLawZ
                </h1>
                <span className={`text-[10px] font-tech ${themeClasses.accentText} tracking-widest border border-[#334155] px-1.5 py-0.5 rounded-[2px] uppercase`}>
                  ™ BE THE NAME
                </span>
              </div>
              <div className="font-tech text-[11px] tracking-wider text-muted mt-0.5 flex items-center gap-2">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    recording ? "bg-red-500 animate-ping" : "bg-emerald-500 shadow-[0_0_6px_#10b981]"
                  }`}
                />
                <span>CYBER HUD // AUDIO & FULL HD 1080P RECORDER</span>
                <span className="text-[#334155] hidden sm:inline">|</span>
                <span className="text-slate-300 hidden sm:inline">{station.name}</span>
              </div>
            </div>
          </div>

          <nav
            className="flex items-center gap-1 bg-black border border-[#334155] p-0.5 rounded font-tech text-[11px]"
            aria-label="Workspace Tabs"
          >
            <button
              type="button"
              onClick={() => {
                setActiveTab("deck");
                if (soundFx) playCyberSfx("click");
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-[2px] font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "deck"
                  ? `${themeClasses.accentBg} text-black`
                  : "text-muted hover:text-white"
              }`}
              suppressHydrationWarning
            >
              <Radio className="h-3 w-3" />
              <span>PLAYER DECK</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("social");
                if (soundFx) playCyberSfx("click");
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-[2px] font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "social"
                  ? `${themeClasses.accentBg} text-black`
                  : "text-muted hover:text-white"
              }`}
              suppressHydrationWarning
            >
              <Share2 className="h-3 w-3" />
              <span>SOCIAL PUBLISH</span>
              {takes.length > 0 && (
                <span className="ml-0.5 text-[10px] opacity-80 tabular-nums">({takes.length})</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("settings");
                if (soundFx) playCyberSfx("click");
              }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-[2px] font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "settings"
                  ? `${themeClasses.accentBg} text-black`
                  : "text-muted hover:text-white"
              }`}
              suppressHydrationWarning
            >
              <Settings className="h-3 w-3" />
              <span>SETTINGS</span>
            </button>
          </nav>
        </div>
      </header>

      {/* SOCIAL PUBLISH & BUFFER SCHEDULER TAB */}
      {activeTab === "social" && (
        <SocialStudio
          takes={takes}
          onTakesUpdated={async () => {
            setTakes(await listTakes());
          }}
          preselectedTakeIds={publishPreselectIds}
          theme={theme}
          activeLogoUrl={activeLogoUrl}
          onLog={appendLog}
        />
      )}

      {/* SETTINGS TAB: All Theme, Logo, Background, Audio Engine, Limit, Direct Sink, Custom Feed & Artwork Controls */}
      {activeTab === "settings" && (
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 1. Theme, SFX & Custom Background Image */}
          <section className={`rounded-xl border p-5 backdrop-blur-md ${themeClasses.panelBg} flex flex-col gap-4`}>
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <ImageIcon className={`h-4 w-4 ${themeClasses.accentText}`} />
              <h2 className="font-orbitron text-sm font-bold tracking-wider uppercase text-white">
                THEME, AUDIO FX & CUSTOM BACKGROUND
              </h2>
            </div>

            <div>
              <p className="font-tech text-xs text-muted mb-2 uppercase tracking-wider">Battlestation Color Profile (7 Themes)</p>
              <div className="flex flex-wrap items-center gap-2 text-xs font-tech">
                {(
                  [
                    { id: "gold", label: "AMBER GOLD", swatch: "#ff9900", textDark: true },
                    { id: "cyan", label: "ARCTIC CYAN", swatch: "#06b6d4", textDark: true },
                    { id: "purple", label: "VIOLET CROWN", swatch: "#c026d3", textDark: false },
                    { id: "crimson", label: "CRIMSON TURBINE", swatch: "#ef4444", textDark: false },
                    { id: "emerald", label: "EMERALD CYBER", swatch: "#10b981", textDark: true },
                    { id: "vaporwave", label: "VAPORWAVE GRID", swatch: "#ff3ca6", textDark: false },
                    { id: "royal", label: "ROYAL JEWEL", swatch: "#eab308", textDark: true },
                  ] as const
                ).map((t) => {
                  const active = theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTheme(t.id);
                        if (soundFx) playCyberSfx("click");
                        appendLog(`THEME_SELECTED: ${t.label}`);
                      }}
                      className="px-3 py-1.5 rounded-lg border transition-all flex items-center gap-2"
                      style={{
                        backgroundColor: active ? t.swatch : "rgba(0,0,0,0.45)",
                        borderColor: active ? t.swatch : `${t.swatch}55`,
                        color: active ? (t.textDark ? "#000000" : "#ffffff") : t.swatch,
                        fontWeight: active ? 700 : 500,
                        boxShadow: active ? `0 0 14px ${t.swatch}88` : undefined,
                      }}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: active ? (t.textDark ? "#000" : "#fff") : t.swatch }}
                      />
                      <span>{t.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setSparklesEnabled((prev) => !prev);
                    if (soundFx) playCyberSfx("click");
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs transition-colors flex items-center gap-1.5 ${
                    sparklesEnabled
                      ? `${themeClasses.badgeBg}`
                      : "border-white/10 text-muted bg-black/40"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>SPARKLES: {sparklesEnabled ? "ON" : "OFF"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSoundFx(!soundFx)}
                  className={`ml-auto px-3 py-1.5 rounded-lg border text-xs transition-colors ${
                    soundFx ? "border-emerald-500/40 text-emerald-400 bg-emerald-950/20" : "border-white/10 text-muted bg-black/40"
                  }`}
                >
                  TACTILE SFX: {soundFx ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            {/* Custom Background Image + Quick OutLawZ HUD Backdrops */}
            <div className="pt-3 border-t border-white/10">
              <p className="font-tech text-xs text-muted mb-2 uppercase tracking-wider">
                Studio Backdrop Image & OutLawZ HUD Wallpapers
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => bgInputRef.current?.click()}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border font-tech text-xs transition-colors ${themeClasses.badgeBg} hover:opacity-90`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{customBgUrl ? "CHANGE BACKGROUND IMAGE" : "UPLOAD BACKGROUND IMAGE"}</span>
                </button>
                {customBgUrl && (
                  <button
                    type="button"
                    onClick={clearCustomBg}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/40 bg-red-950/20 text-red-400 font-tech text-xs hover:bg-red-900/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>CLEAR BG</span>
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2">
                {STUDIO_BACKDROP_PRESETS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => {
                      setCustomBgUrl(bg.src);
                      try {
                        window.localStorage.setItem("outlawz_custom_bg", bg.src);
                      } catch {
                        // Ignore
                      }
                      if (soundFx) playCyberSfx("click");
                      appendLog(`STUDIO_BACKDROP: ${bg.label.toUpperCase()}`);
                    }}
                    className={`flex flex-col items-center gap-1 p-1 rounded border transition-all ${
                      customBgUrl === bg.src
                        ? `${themeClasses.accentBorder} bg-white/10`
                        : "border-white/10 bg-black/40 hover:border-white/30"
                    }`}
                  >
                    <img src={bg.src} alt={bg.label} className="h-9 w-full object-cover rounded-[2px]" />
                    <span className="font-tech text-[9px] text-white/80 truncate w-full text-center">
                      {bg.label}
                    </span>
                  </button>
                ))}
              </div>

              {customBgUrl && (
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-3 bg-black/50 border border-white/10 p-3 rounded-lg">
                  <img
                    src={customBgUrl}
                    alt="Custom Background Preview"
                    className="h-14 w-24 object-cover rounded border border-white/20 shrink-0"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-xs font-tech mb-1">
                      <label htmlFor={bgOpacityId} className="text-muted">BACKDROP OPACITY</label>
                      <span className="text-white">{Math.round(bgOpacity * 100)}%</span>
                    </div>
                    <input
                      id={bgOpacityId}
                      type="range"
                      min="0.1"
                      max="0.85"
                      step="0.05"
                      value={bgOpacity}
                      onChange={(e) => setBgOpacity(parseFloat(e.target.value))}
                      className={`w-full cursor-pointer ${themeClasses.sliderClass}`}
                      style={{ accentColor: themeClasses.hex }}
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 2. Record Button Logo & Vinyl Badge Selector */}
          <section className={`rounded-xl border p-5 backdrop-blur-md ${themeClasses.panelBg} flex flex-col gap-4`}>
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Disc className={`h-4 w-4 ${themeClasses.accentText}`} />
                <h2 className="font-orbitron text-sm font-bold tracking-wider uppercase text-white">
                  RECORD BUTTON LOGO & VINYL EMBLEM
                </h2>
              </div>
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-tech text-xs ${themeClasses.badgeBg}`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>UPLOAD CUSTOM LOGO</span>
              </button>
            </div>

            <div className="flex items-center gap-4 bg-black/50 border border-white/10 rounded-lg p-3">
              <div className={`h-16 w-16 rounded-full border-2 ${themeClasses.accentBorder} overflow-hidden shrink-0`}>
                <img src={activeLogoUrl} alt="Active Record Button Logo" className="h-full w-full object-cover" />
              </div>
              <div className="flex-1 min-w-0 font-tech text-xs">
                <p className="text-white font-bold uppercase">
                  {selectedLogoId === "custom"
                    ? "CUSTOM UPLOADED LOGO ACTIVE"
                    : selectedLogoId === "auto"
                    ? "AUTO-MATCHED TO ACTIVE THEME"
                    : LOGO_PRESETS.find((p) => p.id === selectedLogoId)?.label ?? "OUTLAWZ EMBLEM"}
                </p>
                <p className="text-muted mt-0.5">
                  Displayed on the circular ENGAGE RECORD button and on the 16:9 spinning vinyl core when track art is unavailable.
                </p>
              </div>
              {selectedLogoId !== "auto" && (
                <button
                  type="button"
                  onClick={resetCustomLogo}
                  className="px-2.5 py-1.5 rounded border border-white/20 text-xs font-tech text-muted hover:text-white"
                >
                  AUTO
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-tech">
              <span className="text-muted">
                {LOGO_PRESETS.length} OutLawZ emblems loaded — click any new logo to style the deck.
              </span>
              <button
                type="button"
                onClick={() => setAutoMatchLogoTheme((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[10px] font-bold transition-colors ${
                  autoMatchLogoTheme
                    ? themeClasses.badgeBg
                    : "border-white/15 bg-black/40 text-muted hover:text-white"
                }`}
              >
                <Sparkles className="h-3 w-3" />
                <span>AUTO-MATCH THEME & LIGHTS: {autoMatchLogoTheme ? "ON" : "OFF"}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
              {LOGO_PRESETS.map((preset) => {
                const isSelected = selectedLogoId === preset.id || (selectedLogoId === "auto" && getThemeDefaultLogo(theme) === preset.src);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedLogoId(preset.id);
                      if (autoMatchLogoTheme && preset.theme) {
                        setTheme(preset.theme);
                      }
                      if (autoMatchLogoTheme && preset.lightingPreset) {
                        setMusicLightsEnabled(true);
                        setLightingConfig((prev) => ({
                          ...prev,
                          enabled: true,
                          preset: preset.lightingPreset!,
                        }));
                      }
                      if (soundFx) playCyberSfx("click");
                      appendLog(
                        `RECORD_LOGO_PRESET: ${preset.label.toUpperCase()}${
                          autoMatchLogoTheme && preset.theme ? ` [${preset.theme.toUpperCase()}]` : ""
                        }`,
                      );
                    }}
                    className={`relative flex flex-col items-center gap-1.5 p-2 rounded-lg border transition-all overflow-hidden group ${
                      isSelected
                        ? `${themeClasses.accentBorder} bg-white/10 ring-1 ${themeClasses.ringColor}`
                        : "border-white/10 bg-black/40 hover:border-white/30"
                    }`}
                    title={preset.label}
                  >
                    {preset.isNew && (
                      <span
                        className="absolute top-1 right-1 px-1 py-0.2 rounded-[2px] text-[8px] font-bold tracking-wider text-black"
                        style={{ backgroundColor: themeClasses.hex }}
                      >
                        NEW
                      </span>
                    )}
                    <div className="relative h-12 w-12 rounded-full overflow-hidden border border-white/20">
                      <img
                        src={preset.src}
                        alt={preset.label}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-110"
                      />
                      {sparklesEnabled && isSelected && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent animate-shimmer-sweep"
                        />
                      )}
                    </div>
                    <span className="font-tech text-[10px] text-white/85 truncate w-full text-center">
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Recording Limits, AGC Normalizer & Hardware Switches */}
          <section className={`rounded-xl border p-5 backdrop-blur-md ${themeClasses.panelBg} flex flex-col gap-4`}>
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <SlidersHorizontal className={`h-4 w-4 ${themeClasses.accentText}`} />
              <h2 className="font-orbitron text-sm font-bold tracking-wider uppercase text-white">
                RECORDING TIMERS, AGC & HARDWARE SWITCHES
              </h2>
            </div>

            <div>
              <p className="font-tech text-xs text-muted mb-2 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                <span>Auto-Stop Recording Time Limit</span>
              </p>
              <div className="flex flex-wrap items-center gap-2 bg-black/40 border border-white/10 p-2 rounded-lg font-tech text-xs">
                {LIMITS.map((lim) => (
                  <button
                    key={lim.id}
                    type="button"
                    disabled={recording}
                    onClick={() => {
                      setLimitId(lim.id);
                      if (soundFx) playCyberSfx("click");
                    }}
                    className={`px-3 py-1.5 rounded transition-colors disabled:opacity-50 ${
                      limitId === lim.id
                        ? `${themeClasses.accentBg} text-black font-bold`
                        : "text-muted hover:text-white bg-white/5"
                    }`}
                  >
                    {lim.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-tech text-xs">
              <button
                type="button"
                onClick={() => {
                  setAgcEnabled((prev) => {
                    const next = !prev;
                    appendLog(`AGC_NORMALIZER: ${next ? "ENGAGED" : "BYPASSED"}`);
                    return next;
                  });
                  if (soundFx) playCyberSfx("click");
                }}
                className={`flex items-center justify-between border px-3.5 py-3 rounded-lg transition-colors ${
                  agcEnabled
                    ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-300"
                    : "bg-black/40 border-white/10 text-muted hover:border-white/20"
                }`}
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>AUTO-GAIN CONTROL (AGC)</span>
                </span>
                <span className="font-bold">{agcEnabled ? "ON" : "OFF"}</span>
              </button>

              <label className="flex items-center justify-between bg-black/40 border border-white/10 px-3.5 py-3 rounded-lg text-white/80 cursor-pointer hover:border-white/20">
                <span>MONITOR WHILE RECORDING</span>
                <input
                  type="checkbox"
                  checked={monitor}
                  disabled={recording}
                  onChange={(e) => setMonitor(e.target.checked)}
                  className={`rounded border-line focus:ring-0 ${themeClasses.checkClass}`}
                  style={{ accentColor: themeClasses.hex }}
                />
              </label>

              <label
                className={`flex items-center justify-between bg-black/40 border border-white/10 px-3.5 py-3 rounded-lg text-white/80 ${
                  canDirect ? "cursor-pointer hover:border-white/20" : "opacity-50 cursor-not-allowed"
                }`}
              >
                <div>
                  <span className="block">DIRECT DISK SINK {canDirect ? "" : "(UNSUPPORTED)"}</span>
                  <span className="block text-[10px] text-muted">
                    {autoSplitTracks
                      ? "Auto-Split ON: writes file-by-file on every track change"
                      : "Streams live audio straight to one disk file"}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={saveDirect}
                  disabled={recording || !canDirect}
                  onChange={(e) => setSaveDirect(e.target.checked)}
                  className={`rounded border-line focus:ring-0 ${themeClasses.checkClass}`}
                  style={{ accentColor: themeClasses.hex }}
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setVisualizerEnabled((v) => !v);
                  if (soundFx) playCyberSfx("click");
                }}
                className={`flex items-center justify-between border px-3.5 py-3 rounded-lg transition-colors ${
                  visualizerEnabled ? themeClasses.badgeBg : "bg-black/40 border-white/10 text-muted"
                }`}
              >
                <span className="flex items-center gap-2">
                  {visualizerEnabled ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                  <span>D3 LIVE VISUALIZER</span>
                </span>
                <span className="font-bold">{visualizerEnabled ? "DYNAMIC" : "STATIC"}</span>
              </button>
            </div>
          </section>

          {/* 4. Custom Stream Feed & Custom Vinyl Artwork */}
          <section className={`rounded-xl border p-5 backdrop-blur-md ${themeClasses.panelBg} flex flex-col gap-4`}>
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <Plus className={`h-4 w-4 ${themeClasses.accentText}`} />
              <h2 className="font-orbitron text-sm font-bold tracking-wider uppercase text-white">
                CUSTOM RADIO FEED & VINYL ARTWORK
              </h2>
            </div>

            <div className="flex flex-col gap-2.5 font-tech text-xs">
              <p className="text-muted uppercase tracking-wider">Add Custom Icecast / MP3 Stream Feed</p>
              <input
                type="text"
                placeholder="Station Name (e.g. Cyberpunk FM)"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="bg-black/80 border border-white/20 rounded-lg px-3 py-2 text-fg focus:border-cyan outline-none"
              />
              <input
                type="url"
                placeholder="Stream URL (https://...)"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                className="bg-black/80 border border-white/20 rounded-lg px-3 py-2 text-fg focus:border-cyan outline-none font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={addCustomStation}
                disabled={!customName.trim() || !customUrl.trim()}
                className={`px-4 py-2 rounded-lg font-bold ${themeClasses.accentBg} text-black disabled:opacity-40 self-start`}
              >
                LOCK IN CUSTOM FEED
              </button>
            </div>

            <div className="pt-3 border-t border-white/10 font-tech text-xs">
              <p className="text-muted uppercase tracking-wider mb-2">Custom Vinyl Center Artwork (1080p Video Mode)</p>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border transition-colors ${
                    customArtworkUrl
                      ? "border-emerald-500/50 bg-emerald-950/30 text-emerald-300"
                      : "border-white/20 bg-white/5 text-white/80 hover:bg-white/10"
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{customArtworkUrl ? "CHANGE CUSTOM ALBUM ART" : "UPLOAD CUSTOM ALBUM ART"}</span>
                </button>
                {customArtworkUrl && (
                  <button
                    type="button"
                    onClick={removeCustomArtwork}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/20 text-white/70 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>REVERT TO AUTO ITUNES ART</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* 5. Scheduled Recording (Auto-Start / Auto-Stop) */}
          <section className={`rounded-xl border p-5 backdrop-blur-md ${themeClasses.panelBg} flex flex-col gap-4`}>
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <CalendarClock className={`h-4 w-4 ${themeClasses.accentText}`} />
                <h2 className="font-orbitron text-sm font-bold tracking-wider uppercase text-white">
                  SCHEDULED RECORDING (AUTO START / STOP)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !scheduleEnabled;
                  setScheduleEnabled(next);
                  if (next) {
                    lastTriggeredStartRef.current = null;
                    setScheduleNow(Date.now());
                  } else {
                    scheduledStopAtRef.current = null;
                  }
                  if (soundFx) playCyberSfx("click");
                  appendLog(`SCHEDULER: ${next ? `ARMED (${scheduleStart} - ${scheduleStop})` : "DISARMED"}`);
                }}
                className={`px-3 py-1.5 rounded-lg border font-tech text-xs font-bold transition-colors ${
                  scheduleEnabled
                    ? "bg-emerald-950/40 border-emerald-500/60 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.25)]"
                    : "bg-black/40 border-white/15 text-muted hover:text-white"
                }`}
              >
                {scheduleEnabled ? "SCHEDULE ARMED" : "ENABLE SCHEDULE"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-tech text-xs">
              <label className="flex flex-col gap-1.5">
                <span className="text-muted uppercase tracking-wider">Auto-Start Time</span>
                <input
                  type="time"
                  value={scheduleStart}
                  onChange={(e) => {
                    setScheduleStart(e.target.value);
                    lastTriggeredStartRef.current = null;
                  }}
                  className="bg-black/80 border border-white/20 rounded-lg px-3 py-2 text-white focus:border-cyan outline-none font-mono"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-muted uppercase tracking-wider">Auto-Stop Time</span>
                <input
                  type="time"
                  value={scheduleStop}
                  onChange={(e) => setScheduleStop(e.target.value)}
                  className="bg-black/80 border border-white/20 rounded-lg px-3 py-2 text-white focus:border-cyan outline-none font-mono"
                />
              </label>
            </div>

            <div className="font-tech text-xs">
              <p className="text-muted uppercase tracking-wider mb-2">Scheduled Capture Format</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setScheduleFormat("audio");
                    if (soundFx) playCyberSfx("click");
                  }}
                  className={`px-3.5 py-2 rounded-lg border font-bold transition-colors ${
                    scheduleFormat === "audio"
                      ? `${themeClasses.accentBg} text-black border-transparent`
                      : "bg-black/40 border-white/15 text-muted hover:text-white"
                  }`}
                >
                  AUDIO (MP3)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScheduleFormat("video");
                    if (soundFx) playCyberSfx("click");
                  }}
                  className={`px-3.5 py-2 rounded-lg border font-bold transition-colors ${
                    scheduleFormat === "video"
                      ? "bg-red-500 text-white border-red-400"
                      : "bg-black/40 border-white/15 text-muted hover:text-white"
                  }`}
                >
                  VIDEO (1080P)
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-black/50 p-3 font-tech text-xs">
              {scheduleEnabled && scheduleNow > 0 ? (
                (() => {
                  const win = computeNextScheduleWindow(scheduleStart, scheduleStop, scheduleNow);
                  const diff = win.inWindow ? Math.max(0, win.stopMs - scheduleNow) : Math.max(0, win.startMs - scheduleNow);
                  return (
                    <div className="flex items-center justify-between gap-2">
                      <span className={win.inWindow ? "text-emerald-400 font-bold" : themeClasses.accentText}>
                        {win.inWindow
                          ? `ACTIVE WINDOW (${scheduleStart} – ${scheduleStop})`
                          : `NEXT SCHEDULED START (${scheduleStart})`}
                      </span>
                      <span className="font-mono text-white font-bold">
                        {win.inWindow ? `STOP IN ${formatDuration(diff)}` : `STARTS IN ${formatDuration(diff)}`}
                      </span>
                    </div>
                  );
                })()
              ) : (
                <p className="text-muted">
                  Arm the schedule to automatically engage and stop recording for {station.name} at your chosen times.
                </p>
              )}
            </div>
          </section>

          {/* 6. Auto-Save Each Song on Track Change & Modern Studio RGB Light Bar */}
          <section className={`rounded-xl border p-5 backdrop-blur-md ${themeClasses.panelBg} flex flex-col gap-4`}>
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Scissors className={`h-4 w-4 ${themeClasses.accentText}`} />
                <h2 className="font-orbitron text-sm font-bold tracking-wider uppercase text-white">
                  AUTO-SPLIT SONGS & MUSIC LIGHTS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !autoSplitTracks;
                  setAutoSplitTracks(next);
                  if (soundFx) playCyberSfx("click");
                  appendLog(`AUTO_TRACK_SPLIT: ${next ? `ENABLED (${autoSaveTarget.toUpperCase()})` : "DISABLED"}`);
                }}
                className={`px-3 py-1.5 rounded-lg border font-tech text-xs font-bold transition-colors ${
                  autoSplitTracks
                    ? "bg-emerald-950/40 border-emerald-500/60 text-emerald-300"
                    : "bg-black/40 border-white/15 text-muted hover:text-white"
                }`}
              >
                {autoSplitTracks ? "AUTO-SPLIT: ON" : "AUTO-SPLIT: OFF"}
              </button>
            </div>

            <div className="font-tech text-xs">
              <p className="text-muted uppercase tracking-wider mb-2">Save Destination When Song Changes</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "vault", label: "LOCAL VAULT" },
                    { id: "drive", label: "ATTACHED DRIVE" },
                    { id: "both", label: "BOTH" },
                  ] as const
                ).map((dest) => (
                  <button
                    key={dest.id}
                    type="button"
                    onClick={() => {
                      setAutoSaveTarget(dest.id);
                      if (soundFx) playCyberSfx("click");
                    }}
                    className={`px-3 py-2 rounded-lg border font-bold transition-colors ${
                      autoSaveTarget === dest.id
                        ? `${themeClasses.accentBg} text-black border-transparent`
                        : "bg-black/40 border-white/15 text-muted hover:text-white"
                    }`}
                  >
                    {dest.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-black/50 border border-white/10 rounded-lg p-3 font-tech text-xs">
              <div className="min-w-0 flex-1">
                <p className="text-white/90 font-bold truncate">
                  {driveFolderName ? `Mounted Drive: ${driveFolderName}` : "No External Folder Mounted"}
                </p>
                <p className="text-muted text-[11px] mt-0.5">
                  {canPickDir
                    ? "Pick any local or attached USB/external drive folder for instant per-song saving."
                    : "Browser falls back to instant per-song file downloads when folder picker is unavailable."}
                </p>
              </div>
              <button
                type="button"
                disabled={!canPickDir}
                onClick={() => void selectAttachedDrive()}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border font-bold disabled:opacity-40 ${themeClasses.badgeBg}`}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>{driveFolderName ? "CHANGE DRIVE" : "ATTACH DRIVE"}</span>
              </button>
            </div>

            <div className="flex flex-col gap-3 pt-3 border-t border-[#334155] font-tech text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-muted">
                  <span>Songs Auto-Saved: </span>
                  <span className="text-white font-bold">{autoSavedCount}</span>
                  {lastAutoSavedSong && (
                    <span className="block text-[11px] text-emerald-400 truncate max-w-[260px]">
                      Last: {lastAutoSavedSong}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const next = !musicLightsEnabled;
                    setMusicLightsEnabled(next);
                    setLightingConfig((prev) => ({ ...prev, enabled: next }));
                    if (soundFx) playCyberSfx("click");
                    appendLog(`STUDIO_LIGHTS: ${next ? "ON" : "OFF"}`);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded border font-bold transition-colors ${
                    musicLightsEnabled
                      ? themeClasses.badgeBg
                      : "border-[#334155] bg-[#090c10] text-muted hover:text-white"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>STUDIO LIGHTING: {musicLightsEnabled ? "ON" : "OFF"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#090c10] border border-[#334155] rounded p-3">
                <div>
                  <div className="flex justify-between mb-1 text-[11px]">
                    <span className="text-muted uppercase">Light Intensity</span>
                    <span className="text-white font-bold tabular-nums">{Math.round(lightingConfig.intensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={lightingConfig.intensity}
                    onChange={(e) =>
                      setLightingConfig((prev) => ({ ...prev, intensity: parseFloat(e.target.value) }))
                    }
                    className={`w-full cursor-pointer ${themeClasses.sliderClass}`}
                    style={{ accentColor: themeClasses.hex }}
                  />
                </div>
                <div>
                  <div className="flex justify-between mb-1 text-[11px]">
                    <span className="text-muted uppercase">Cyberpunk Glow</span>
                    <span className="text-white font-bold tabular-nums">{Math.round(lightingConfig.cyberGlow * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={lightingConfig.cyberGlow}
                    onChange={(e) =>
                      setLightingConfig((prev) => ({ ...prev, cyberGlow: parseFloat(e.target.value) }))
                    }
                    className={`w-full cursor-pointer ${themeClasses.sliderClass}`}
                    style={{ accentColor: themeClasses.hex }}
                  />
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center gap-1.5 pt-1">
                  {(Object.keys(LIGHTING_PRESET_INFO) as LightingPreset[]).map((presetKey) => {
                    const info = LIGHTING_PRESET_INFO[presetKey];
                    const active = lightingConfig.preset === presetKey;
                    return (
                      <button
                        key={presetKey}
                        type="button"
                        onClick={() => {
                          setLightingConfig((prev) => ({ ...prev, preset: presetKey, enabled: true }));
                          setMusicLightsEnabled(true);
                          if (soundFx) playCyberSfx("click");
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border text-[11px] font-bold transition-colors ${
                          active
                            ? "border-white text-white bg-white/10"
                            : "border-[#334155] bg-[#11141a] text-muted hover:text-white"
                        }`}
                      >
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: info.swatch }} />
                        <span>{info.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* PLAYER DECK TAB — VARIATION 1: TECHNICAL RACK MOUNT */}
      {activeTab === "deck" && (
        <>
          {/* 02: TRANSMISSION FREQUENCIES SELECTOR */}
          <section className={`relative z-10 rounded border px-3 py-2 ${themeClasses.panelBg}`} suppressHydrationWarning>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <Radio className={`h-3.5 w-3.5 ${themeClasses.accentText}`} />
                <span className="font-tech text-[11px] tracking-widest uppercase text-muted">TRANSMISSION FREQUENCIES</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("settings")}
                className={`font-tech text-[11px] inline-flex items-center gap-1 ${themeClasses.accentText} hover:underline`}
                suppressHydrationWarning
              >
                <Settings className="h-3 w-3" />
                <span>CONFIGURE IN SETTINGS</span>
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              {stationsList.map((item) => {
                const selected = item.id === station.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={recording || arming}
                    aria-pressed={selected}
                    onClick={() => {
                      if (item.id === station.id) return;
                      if (soundFx) playCyberSfx("click");
                      setStationId(item.id);
                      setLiveMeta(null);
                      liveMetaRef.current = null;
                      setMetadataSyncError(false);
                      setNowPlaying(null);
                      nowPlayingRef.current = null;
                      setAutoArtworkUrl(null);
                      artworkImgRef.current = null;
                      lastLoggedArtworkTrackRef.current = null;
                      if (listening) {
                        stopMonitor();
                        void startMonitor(item).catch(() => {
                          setError("Could not reconnect live audio monitor.");
                        });
                      }
                      appendLog(`CHANNEL_SWITCHED: ${item.name}`);
                    }}
                    className={`rounded-[3px] border px-2.5 py-1.5 text-left transition-colors disabled:opacity-50 ${
                      selected
                        ? `${themeClasses.accentBorder} ${themeClasses.badgeBg}`
                        : "border-[#334155] bg-[#0c0f14] hover:border-slate-500"
                    }`}
                    suppressHydrationWarning
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-syne text-xs sm:text-[13px] font-bold truncate ${selected ? themeClasses.accentText : "text-slate-200"}`}>
                        {item.name}
                      </span>
                      {selected && <span className={`text-[10px] ${themeClasses.accentText}`}>●</span>}
                    </div>
                    <span className="block text-[10px] text-muted truncate font-tech">{item.tagline}</span>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-tech text-slate-500">
                      <Wifi className="h-2.5 w-2.5 text-emerald-400" />
                      <span>{item.bitrate} KBPS</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 03: MAIN RACK CONSOLE (STAGE + 340PX TELEMETRY RACK) */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-3 items-stretch">
            {/* LEFT: MAIN RACK STAGE CARD (compact header + collapsible FX so full 16:9 canvas fits cleanly) */}
            <section className={`rounded border p-2.5 flex flex-col gap-2 min-w-0 overflow-hidden ${themeClasses.panelBg}`} suppressHydrationWarning>
              {/* Stage Top Header: Track Meta + Record Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-[#334155] pb-2 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  {/* Live Album Art Cover */}
                  <div className="relative h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-[3px] border border-[#334155] bg-[#090c10] overflow-hidden">
                    <img
                      src={activeArtworkUrl}
                      alt={nowPlaying ? `${parsedMeta.title} - ${parsedMeta.artist} cover art` : `${station.name} artwork`}
                      className="h-full w-full object-cover"
                    />
                    {(artworkLoading || metadataRefreshing) && (
                      <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                        <RefreshCw className="h-3.5 w-3.5 text-white animate-spin" />
                      </div>
                    )}
                    {liveMeta?.albumArtUrl && !customArtworkUrl && (
                      <span
                        className="absolute bottom-0 right-0 bg-black/80 px-1 py-0.5 font-tech text-[7px] font-bold uppercase tracking-wider text-emerald-400"
                        title={`Album art loaded via ${liveMeta.artworkSource}`}
                      >
                        ART
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="bg-red-500/15 border border-red-500 text-red-400 text-[9px] font-tech font-bold uppercase px-1.5 py-0.5 rounded-[2px]">
                        ON AIR
                      </span>
                      <span className="font-tech text-[10px] text-muted truncate">
                        {metaSourceLabel} // {liveMeta?.serverName || station.name}
                      </span>
                      {typeof liveMeta?.listeners === "number" && (
                        <span className="inline-flex items-center gap-1 font-tech text-[10px] text-slate-300 tabular-nums">
                          <Users className="h-2.5 w-2.5 text-emerald-400" />
                          <span>{liveMeta.listeners}</span>
                        </span>
                      )}
                    </div>

                    <h2 className="mt-0.5 font-syne text-lg sm:text-xl font-extrabold tracking-tight text-white leading-tight truncate" title={parsedMeta.title}>
                      {parsedMeta.title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-tech text-muted">
                      <span className={`font-bold ${themeClasses.accentText} truncate max-w-[200px]`} title={parsedMeta.artist}>
                        {parsedMeta.artist}
                      </span>
                      <span>•</span>
                      <span className="tabular-nums">{liveBitrate} kbps</span>
                      <span>•</span>
                      <span className={agcEnabled ? "text-emerald-400 tabular-nums" : "text-slate-500"}>
                        AGC {agcEnabled ? `${agcGainDb >= 0 ? "+" : ""}${agcGainDb.toFixed(1)}dB` : "OFF"}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          if (soundFx) playCyberSfx("click");
                          void pullMetadataRef.current?.(stationRef.current, true);
                        }}
                        disabled={metadataRefreshing}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border border-[#334155] bg-[#090c10] text-slate-200 hover:border-slate-400 text-[9px] font-bold transition-colors disabled:opacity-60"
                        title={lastMetaRefreshLabel ? `Last synced ${lastMetaRefreshLabel}` : "Fetch latest live stream metadata"}
                        suppressHydrationWarning
                      >
                        <RefreshCw className={`h-2.5 w-2.5 ${metadataRefreshing ? "animate-spin" : ""}`} />
                        <span>{metadataRefreshing ? "SYNC" : "REFRESH"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDetailsExpanded((prev) => !prev);
                          if (soundFx) playCyberSfx("click");
                        }}
                        aria-expanded={detailsExpanded}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border text-[9px] font-bold transition-colors ${
                          detailsExpanded
                            ? themeClasses.badgeBg
                            : "border-[#334155] bg-[#090c10] text-slate-200 hover:border-slate-400"
                        }`}
                        suppressHydrationWarning
                      >
                        <Server className="h-2.5 w-2.5" />
                        <span>{detailsExpanded ? "HIDE DETAILS" : "DETAILS"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (soundFx) playCyberSfx("click");
                          const url = getYouTubeSearchUrl(parsedMeta.artist, parsedMeta.title);
                          window.open(url, "_blank", "noopener,noreferrer");
                        }}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border border-[#334155] bg-[#090c10] text-red-400 hover:border-red-500/60 text-[9px] font-bold transition-colors"
                        title="Search this track on YouTube"
                        suppressHydrationWarning
                      >
                        <ExternalLink className="h-2.5 w-2.5" />
                        <span>YT</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Record Mode Switch + Circular Engage Core */}
                <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                  <div className="flex items-center border border-[#334155] rounded-[3px] bg-black p-0.5 font-tech" suppressHydrationWarning>
                    <button
                      type="button"
                      disabled={recording}
                      onClick={() => {
                        setRecordMode("audio");
                        if (soundFx) playCyberSfx("click");
                      }}
                      className={`flex items-center gap-1 px-2 py-1 rounded-[2px] text-[10px] font-bold transition-colors whitespace-nowrap ${
                        recordMode === "audio"
                          ? "bg-[#161b24] text-white"
                          : "text-muted hover:text-white"
                      }`}
                      suppressHydrationWarning
                    >
                      <Radio className="h-3 w-3" />
                      <span>MP3</span>
                    </button>
                    <button
                      type="button"
                      disabled={recording}
                      onClick={() => {
                        setRecordMode("video");
                        if (soundFx) playCyberSfx("click");
                      }}
                      className={`flex items-center gap-1 px-2 py-1 rounded-[2px] text-[10px] font-bold transition-colors whitespace-nowrap ${
                        recordMode === "video"
                          ? "bg-red-500 text-white"
                          : "text-muted hover:text-white"
                      }`}
                      suppressHydrationWarning
                    >
                      <VideoIcon className="h-3 w-3" />
                      <span>1080P</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void onRecord()}
                    disabled={arming || (blocked && !recording)}
                    aria-pressed={recording}
                    className="group relative flex flex-col items-center gap-0.5 focus:outline-none disabled:opacity-50"
                    suppressHydrationWarning
                  >
                    <div
                      className={`relative grid h-12 w-12 place-items-center rounded-full border-2 transition-transform duration-200 overflow-hidden ${
                        recording
                          ? "border-red-500 bg-red-950/50 shadow-[0_0_16px_rgba(239,68,68,0.65)] scale-105"
                          : arming
                          ? "border-amber-400 bg-amber-950/40"
                          : "border-red-500 bg-red-500/10 hover:scale-105"
                      }`}
                    >
                      {recording && (
                        <div className="absolute inset-0 rounded-full border-2 border-red-500/80 animate-ping opacity-75 pointer-events-none z-20" />
                      )}
                      <img
                        src={activeLogoUrl}
                        alt="Record Button Emblem"
                        className={`h-full w-full rounded-full object-cover transition-transform duration-500 ${
                          recording ? "opacity-50 animate-spin" : listening ? "animate-spin" : "group-hover:scale-105"
                        }`}
                        style={{ animationDuration: recording ? "6s" : "10s" }}
                      />
                      {recording && (
                        <div className="absolute inset-0 bg-red-950/50 flex items-center justify-center z-10">
                          <div className="h-4 w-4 rounded-[2px] bg-red-500 shadow-[0_0_10px_#ef4444] border border-white/60" />
                        </div>
                      )}
                      {arming && !recording && (
                        <div className="absolute inset-0 bg-amber-950/50 flex items-center justify-center z-10">
                          <div className="h-4 w-4 rounded-sm bg-amber-400 animate-spin" />
                        </div>
                      )}
                    </div>
                    <span className="font-tech text-[9px] font-bold tracking-wider uppercase text-red-400">
                      {arming ? "ARMING" : recording ? "STOP" : "REC"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Expandable Metadata & Server Node Panel */}
              {detailsExpanded && (
                <div className="rounded-[3px] border border-[#334155] bg-[#090c10] p-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 font-tech text-xs">
                  <div className="rounded-[2px] border border-[#334155] bg-[#11141a] p-2">
                    <div className="flex items-center gap-1.5 text-muted text-[9px] uppercase tracking-wider mb-0.5">
                      <Gauge className="h-3 w-3" style={{ color: themeClasses.hex }} />
                      <span>STREAM & LISTENERS</span>
                    </div>
                    <p className="text-white font-bold tabular-nums text-[11px]">
                      {liveBitrate} kbps • {liveMeta?.listeners ?? "—"} Live
                    </p>
                    <p className="text-muted text-[10px] tabular-nums">
                      Peak: {liveMeta?.listenerPeak ?? "—"} • Rec: {activeRecordingBitrate}
                    </p>
                  </div>

                  <div className="rounded-[2px] border border-[#334155] bg-[#11141a] p-2">
                    <div className="flex items-center gap-1.5 text-muted text-[9px] uppercase tracking-wider mb-0.5">
                      <Cpu className="h-3 w-3" style={{ color: themeClasses.hex }} />
                      <span>CODEC & GENRE</span>
                    </div>
                    <p className="text-white font-bold truncate text-[11px]">{recordMode === "video" ? "VP9 / H.264 + Opus" : "MPEG-1 Layer 3 (MP3)"}</p>
                    <p className="text-muted text-[10px] truncate" title={liveMeta?.genre || activeCodecLabel}>
                      {liveMeta?.genre || activeCodecLabel}
                    </p>
                  </div>

                  <div className="rounded-[2px] border border-[#334155] bg-[#11141a] p-2">
                    <div className="flex items-center gap-1.5 text-muted text-[9px] uppercase tracking-wider mb-0.5">
                      <Server className="h-3 w-3" style={{ color: themeClasses.hex }} />
                      <span>SERVER NODE</span>
                    </div>
                    <p className="text-white font-bold truncate text-[11px]" title={serverNode.host}>{serverNode.host}</p>
                    <p className="text-muted text-[10px] truncate">
                      {serverNode.protocol} • {serverNode.path}
                    </p>
                  </div>

                  <div className="rounded-[2px] border border-[#334155] bg-[#11141a] p-2">
                    <div className="flex items-center gap-1.5 text-muted text-[9px] uppercase tracking-wider mb-0.5">
                      <SlidersHorizontal className="h-3 w-3" style={{ color: themeClasses.hex }} />
                      <span>LIVE METADATA & ARTWORK</span>
                    </div>
                    <p className="text-white font-bold truncate text-[11px]">
                      {metaSourceLabel} • ART: {customArtworkUrl ? "CUSTOM" : (liveMeta?.artworkSource ?? "none").toUpperCase()}
                    </p>
                    <p className="text-muted text-[10px] truncate" title={statusNode.host}>
                      {lastMetaRefreshLabel ? `Synced ${lastMetaRefreshLabel}` : `ICY: ${statusNode.host}`} • AGC {agcEnabled ? agcMode.toUpperCase() : "OFF"}
                    </p>
                  </div>
                </div>
              )}

              {/* Compact Digital Metrics + Automation Strip */}
              <div
                className={`rounded-[3px] border px-2.5 py-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-tech text-[11px] ${
                  recording ? "border-red-500/70 bg-red-950/20" : "border-[#334155] bg-[#090c10]"
                }`}
                suppressHydrationWarning
              >
                <div className="flex items-center gap-2">
                  <Timer className="h-3 w-3 text-red-400 shrink-0" />
                  <span className="text-[9px] uppercase text-muted hidden sm:inline">
                    {recording ? "REC" : lastSessionDurationMs > 0 ? "LAST" : "REC"}
                  </span>
                  <span className="font-mono text-sm font-bold text-red-400 tabular-nums">
                    {formatDuration(displayDurationMs)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] uppercase text-muted">RATE</span>
                  <strong className={`text-[11px] ${themeClasses.accentText}`}>{activeRecordingBitrate}</strong>
                </div>

                <div className="flex items-center gap-1.5">
                  <HardDrive className="h-3 w-3 text-muted shrink-0" />
                  <span className="font-mono font-bold text-white tabular-nums">{formatBytes(bytes)}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] uppercase text-muted">LIMIT</span>
                  <span className="font-mono font-bold text-white tabular-nums">
                    {remaining !== null ? formatDuration(remaining) : "MANUAL"}
                  </span>
                </div>

                {autoSplitTracks && (
                  <span className={`inline-flex items-center gap-1 text-[10px] ${themeClasses.accentText}`}>
                    <Scissors className="h-3 w-3" />
                    <span>SPLIT: {autoSavedCount}</span>
                  </span>
                )}
                {scheduleEnabled && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                    <CalendarClock className="h-3 w-3" />
                    <span>{scheduleStart}–{scheduleStop}</span>
                  </span>
                )}
                {driveFolderName && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-cyan-400 truncate max-w-[140px]">
                    <FolderOpen className="h-3 w-3 shrink-0" />
                    <span className="truncate">{driveFolderName}</span>
                  </span>
                )}
              </div>

              {/* CANVAS STAGE CONTAINER */}
              <div className="rounded-[3px] border border-[#334155] bg-[#040507] flex flex-col overflow-hidden flex-1 min-w-0">
                {/* Single-Row Sleek HUD Quick Toolbar (expands full FX drawer on demand so full 16:9 canvas fits on screen) */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-black/60 border-b border-white/5 font-tech text-[10px] min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-muted min-w-0">
                    <Activity className={`h-3 w-3 shrink-0 ${themeClasses.accentText}`} />
                    <span className="uppercase tracking-wider hidden sm:inline">16:9 STUDIO STAGE</span>
                    <span className="inline-flex items-center gap-1.5 font-bold" style={{ color: kickPulse > 0.35 ? themeClasses.hex : undefined }}>
                      <span
                        className="h-1.5 w-1.5 rounded-full transition-transform duration-75"
                        style={{
                          backgroundColor: kickPulse > 0.25 ? themeClasses.hex : "rgba(255,255,255,0.25)",
                          transform: `scale(${(1 + kickPulse * 0.55).toFixed(2)})`,
                          boxShadow: kickPulse > 0.25 ? `0 0 ${Math.round(6 + kickPulse * 12)}px ${themeClasses.hex}` : "none",
                        }}
                      />
                      <span className="tabular-nums">
                        {detectedBpm
                          ? `${detectedBpm} BPM (${Math.round(bpmConfidence * 100)}%)`
                          : listening
                          ? "TRACKING..."
                          : "BPM SYNC"}
                      </span>
                    </span>
                    {artworkLoading && (
                      <span className="text-cyan-400 animate-pulse hidden md:inline">// ART...</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 min-w-0" suppressHydrationWarning>
                    <button
                      type="button"
                      onClick={() => {
                        setVisualizerEnabled((prev) => {
                          const next = !prev;
                          appendLog(`D3_VISUALIZER: ${next ? "DYNAMIC MODE" : "STATIC LAYOUT"}`);
                          return next;
                        });
                        if (soundFx) playCyberSfx("click");
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border font-bold transition-colors whitespace-nowrap ${
                        visualizerEnabled
                          ? "border-emerald-500/60 bg-emerald-950/30 text-emerald-300"
                          : "border-[#334155] bg-[#0c0f14] text-muted"
                      }`}
                      suppressHydrationWarning
                    >
                      {visualizerEnabled ? <Eye className="h-2.5 w-2.5" /> : <EyeOff className="h-2.5 w-2.5" />}
                      <span>VIZ</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !musicLightsEnabled;
                        setMusicLightsEnabled(next);
                        setLightingConfig((prev) => ({ ...prev, enabled: next }));
                        if (soundFx) playCyberSfx("click");
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border font-bold transition-colors whitespace-nowrap ${
                        musicLightsEnabled
                          ? themeClasses.badgeBg
                          : "border-[#334155] bg-[#0c0f14] text-muted hover:text-white"
                      }`}
                      suppressHydrationWarning
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      <span>LIGHTS</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSpectrumConfig((prev) => ({ ...prev, discoEnv: !prev.discoEnv }));
                        if (soundFx) playCyberSfx("click");
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border font-bold transition-colors whitespace-nowrap ${
                        spectrumConfig.discoEnv
                          ? "border-cyan-400/70 bg-cyan-950/50 text-cyan-300"
                          : "border-[#334155] bg-[#0c0f14] text-muted hover:text-white"
                      }`}
                      suppressHydrationWarning
                    >
                      <span>TRON ENV</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSparklesEnabled((prev) => {
                          const next = !prev;
                          appendLog(`SPARKLES_FX: ${next ? "ENABLED" : "OFF"}`);
                          return next;
                        });
                        if (soundFx) playCyberSfx("click");
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border font-bold transition-colors whitespace-nowrap ${
                        sparklesEnabled
                          ? "border-amber-400/70 bg-amber-950/40 text-amber-300"
                          : "border-[#334155] bg-[#0c0f14] text-muted hover:text-white"
                      }`}
                      suppressHydrationWarning
                    >
                      <Sparkles className={`h-2.5 w-2.5 ${sparklesEnabled ? "animate-sparkle-twinkle" : ""}`} />
                      <span>SPARKS</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setFxControlsExpanded((prev) => !prev);
                        if (soundFx) playCyberSfx("click");
                      }}
                      aria-expanded={fxControlsExpanded}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border font-bold transition-colors whitespace-nowrap ${
                        fxControlsExpanded
                          ? themeClasses.badgeBg
                          : "border-[#334155] bg-[#0c0f14] text-white hover:border-slate-400"
                      }`}
                      suppressHydrationWarning
                    >
                      <Sliders className="h-2.5 w-2.5" />
                      <span>{fxControlsExpanded ? "HIDE FX" : "FX CONTROLS"}</span>
                      {fxControlsExpanded ? <ChevronUp className="h-2.5 w-2.5" /> : <ChevronDown className="h-2.5 w-2.5" />}
                    </button>
                  </div>
                </div>

                {/* COLLAPSIBLE FULL FX / LIGHTING / 3-LAYER SPECTRUM DRAWER */}
                {fxControlsExpanded && (
                  <div className="bg-[#080b10] border-b border-[#334155] flex flex-col divide-y divide-[#334155]/70 font-tech text-[10px] min-w-0">
                    {/* Visualizer Mode Buttons */}
                    <div className="px-2.5 py-1.5 flex flex-wrap items-center gap-1" suppressHydrationWarning>
                      <span className="text-slate-400 mr-1">MODE:</span>
                      {(
                        [
                          { id: "spectrum", label: "3-LAYER MIRROR" },
                          { id: "tron-disco", label: "LED LIGHT TRON" },
                          { id: "oscilloscope", label: "LASER WAVE" },
                          { id: "reactor", label: "REACTOR RADAR" },
                          { id: "retro-leds", label: "RETRO LEDS" },
                          { id: "horizon-bars", label: "HORIZON BARS" },
                          { id: "disco-tunnel", label: "3D TUNNEL" },
                          { id: "neon-mandala", label: "NEON MANDALA" },
                          { id: "vinyl-orbit", label: "VINYL ORBIT" },
                          { id: "particle-fft", label: "PARTICLE FFT" },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            setVizMode(mode.id);
                            if (!visualizerEnabled) setVisualizerEnabled(true);
                            if (soundFx) playCyberSfx("click");
                          }}
                          className={`px-1.5 py-0.5 rounded-[2px] border transition-colors whitespace-nowrap ${
                            vizMode === mode.id && visualizerEnabled
                              ? themeClasses.badgeBg
                              : "border-[#334155] bg-[#0c0f14] text-muted hover:text-white"
                          }`}
                          suppressHydrationWarning
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>

                    {/* Studio Lighting Presets & Intensity */}
                    <div
                      aria-label="Studio Lighting Controller"
                      className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2"
                      suppressHydrationWarning
                    >
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-slate-400 mr-1">PRESET:</span>
                        {(Object.keys(LIGHTING_PRESET_INFO) as LightingPreset[]).map((presetKey) => {
                          const info = LIGHTING_PRESET_INFO[presetKey];
                          const active = lightingConfig.preset === presetKey;
                          return (
                            <button
                              key={presetKey}
                              type="button"
                              onClick={() => {
                                setLightingConfig((prev) => ({ ...prev, preset: presetKey, enabled: true }));
                                setMusicLightsEnabled(true);
                                if (soundFx) playCyberSfx("click");
                              }}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border transition-colors whitespace-nowrap ${
                                active
                                  ? "border-white/70 bg-white/10 text-white font-bold"
                                  : "border-[#334155] bg-[#0c0f14] text-muted hover:text-white"
                              }`}
                              suppressHydrationWarning
                            >
                              <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: info.swatch }} />
                              <span>{info.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-1.5 text-muted">
                          <span>INTENSITY</span>
                          <input
                            type="range"
                            min="0.1"
                            max="1"
                            step="0.05"
                            value={lightingConfig.intensity}
                            onChange={(e) =>
                              setLightingConfig((prev) => ({ ...prev, intensity: parseFloat(e.target.value) }))
                            }
                            className={`h-1 w-16 cursor-pointer ${themeClasses.sliderClass}`}
                            style={{ accentColor: themeClasses.hex }}
                            aria-label="Studio Light Intensity"
                            suppressHydrationWarning
                          />
                          <span className="text-white tabular-nums w-7 text-right">
                            {Math.round(lightingConfig.intensity * 100)}%
                          </span>
                        </label>

                        <label className="flex items-center gap-1.5 text-muted">
                          <span>GLOW</span>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.05"
                            value={lightingConfig.cyberGlow}
                            onChange={(e) =>
                              setLightingConfig((prev) => ({ ...prev, cyberGlow: parseFloat(e.target.value) }))
                            }
                            className={`h-1 w-16 cursor-pointer ${themeClasses.sliderClass}`}
                            style={{ accentColor: themeClasses.hex }}
                            aria-label="Cyberpunk Glow"
                            suppressHydrationWarning
                          />
                          <span className="text-white tabular-nums w-7 text-right">
                            {Math.round(lightingConfig.cyberGlow * 100)}%
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* 3-Layer Beat Mirror Spectrum Shape & Thickness */}
                    <div
                      aria-label="Spectrum Shape & 3-Layer Beat Controls"
                      className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 min-w-0"
                      suppressHydrationWarning
                    >
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-slate-400 mr-1">SHAPE:</span>
                        {(
                          [
                            { id: "bars", label: "BARS" },
                            { id: "rounded", label: "ROUNDED" },
                            { id: "led-blocks", label: "LED BLOCKS" },
                            { id: "neon-lines", label: "NEON LINES" },
                            { id: "mirror-wave", label: "MIRROR WAVE" },
                          ] as Array<{ id: SpectrumShape; label: string }>
                        ).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSpectrumConfig((prev) => ({ ...prev, shape: s.id }));
                              if (soundFx) playCyberSfx("click");
                            }}
                            className={`px-1.5 py-0.5 rounded-[2px] border transition-colors whitespace-nowrap ${
                              spectrumConfig.shape === s.id
                                ? themeClasses.badgeBg
                                : "border-[#334155] bg-[#0c0f14] text-muted hover:text-white"
                            }`}
                            suppressHydrationWarning
                          >
                            {s.label}
                          </button>
                        ))}

                        <button
                          type="button"
                          onClick={() => {
                            setSpectrumConfig((prev) => ({
                              ...prev,
                              mirrorStyle: prev.mirrorStyle === "dual-equal" ? "tunnel-center" : "dual-equal",
                            }));
                            if (soundFx) playCyberSfx("click");
                          }}
                          className="px-2 py-0.5 rounded-[2px] border border-[#334155] bg-[#0c0f14] text-white font-bold hover:border-white/50 whitespace-nowrap"
                          suppressHydrationWarning
                        >
                          MIRROR: {spectrumConfig.mirrorStyle === "tunnel-center" ? "3D TUNNEL" : "EQUAL DUAL"}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pr-1">
                        <div className="flex items-center gap-1">
                          <span className="text-slate-400">LAYERS:</span>
                          {(
                            [
                              { key: "bass", label: "L1 KICK" },
                              { key: "mid", label: "L2 GROOVE" },
                              { key: "high", label: "L3 SHIMMER" },
                            ] as const
                          ).map((l) => {
                            const active = spectrumConfig.layerBeats[l.key];
                            return (
                              <button
                                key={l.key}
                                type="button"
                                onClick={() => {
                                  setSpectrumConfig((prev) => ({
                                    ...prev,
                                    layerBeats: { ...prev.layerBeats, [l.key]: !prev.layerBeats[l.key] },
                                  }));
                                  if (soundFx) playCyberSfx("click");
                                }}
                                className={`px-1.5 py-0.5 rounded-[2px] border transition-colors whitespace-nowrap ${
                                  active
                                    ? "border-emerald-500/60 bg-emerald-950/40 text-emerald-300 font-bold"
                                    : "border-[#334155] bg-[#0c0f14] text-slate-500"
                                }`}
                                suppressHydrationWarning
                              >
                                {l.label}
                              </button>
                            );
                          })}
                        </div>

                        <label className="flex items-center gap-1.5 text-muted shrink-0">
                          <span>THICKNESS</span>
                          <input
                            type="range"
                            min="0.4"
                            max="1.65"
                            step="0.05"
                            value={spectrumConfig.thickness}
                            onChange={(e) =>
                              setSpectrumConfig((prev) => ({ ...prev, thickness: parseFloat(e.target.value) }))
                            }
                            className={`h-1 w-16 cursor-pointer ${themeClasses.sliderClass}`}
                            style={{ accentColor: themeClasses.hex }}
                            aria-label="Spectrum Bar Thickness"
                            suppressHydrationWarning
                          />
                          <span className="text-white tabular-nums w-9 text-right">
                            {spectrumConfig.thickness.toFixed(2)}x
                          </span>
                        </label>
                      </div>
                    </div>

                    <div
                      aria-label="Long-range beat waves"
                      className="px-2.5 py-1.5 flex flex-wrap items-center gap-2 border-t border-white/5 min-w-0"
                      suppressHydrationWarning
                    >
                      <button
                        type="button"
                        aria-label="Long-range beat waves"
                        aria-pressed={Boolean(spectrumConfig.longRangeWaves)}
                        onClick={() =>
                          setSpectrumConfig((prev) => ({
                            ...prev,
                            longRangeWaves: !prev.longRangeWaves,
                          }))
                        }
                        className={`px-1.5 py-0.5 rounded-[2px] border whitespace-nowrap ${
                          spectrumConfig.longRangeWaves
                            ? themeClasses.badgeBg
                            : "border-[#334155] bg-[#0c0f14] text-muted hover:text-white"
                        }`}
                        suppressHydrationWarning
                      >
                        LONG-RANGE WAVES: {spectrumConfig.longRangeWaves ? "ON" : "OFF"}
                      </button>
                      <label className="flex items-center gap-1.5 text-muted shrink-0">
                        <span>REACH</span>
                        <input
                          type="range"
                          min="0.35"
                          max="1"
                          step="0.05"
                          value={spectrumConfig.waveReach ?? DEFAULT_WAVE_REACH}
                          onChange={(e) =>
                            setSpectrumConfig((prev) => ({
                              ...prev,
                              waveReach: clampWaveSetting(parseFloat(e.target.value), DEFAULT_WAVE_REACH, 0.35, 1),
                            }))
                          }
                          disabled={!spectrumConfig.longRangeWaves}
                          className={`h-1 w-16 cursor-pointer disabled:opacity-40 ${themeClasses.sliderClass}`}
                          style={{ accentColor: themeClasses.hex }}
                          aria-label="Long-range wave reach"
                          suppressHydrationWarning
                        />
                        <span className="text-white tabular-nums w-9 text-right">
                          {Math.round((spectrumConfig.waveReach ?? DEFAULT_WAVE_REACH) * 100)}%
                        </span>
                      </label>
                      <label className="flex items-center gap-1.5 text-muted shrink-0">
                        <span>DECAY</span>
                        <input
                          type="range"
                          min="0.8"
                          max="3"
                          step="0.1"
                          value={spectrumConfig.waveDecaySeconds ?? DEFAULT_WAVE_DECAY_SECONDS}
                          onChange={(e) =>
                            setSpectrumConfig((prev) => ({
                              ...prev,
                              waveDecaySeconds: clampWaveSetting(parseFloat(e.target.value), DEFAULT_WAVE_DECAY_SECONDS, 0.8, 3),
                            }))
                          }
                          disabled={!spectrumConfig.longRangeWaves}
                          className={`h-1 w-16 cursor-pointer disabled:opacity-40 ${themeClasses.sliderClass}`}
                          style={{ accentColor: themeClasses.hex }}
                          aria-label="Long-range wave decay"
                          suppressHydrationWarning
                        />
                        <span className="text-white tabular-nums w-9 text-right">
                          {(spectrumConfig.waveDecaySeconds ?? DEFAULT_WAVE_DECAY_SECONDS).toFixed(1)}s
                        </span>
                      </label>
                      <span className="text-slate-500 text-[10px]">Follows L1 KICK while DYNAMIC.</span>
                    </div>
                  </div>
                )}

                {/* MODERN STUDIO LED / RGB DIFFUSER LIGHT RAIL */}
                {musicLightsEnabled && (
                  <div
                    aria-label="Modern Studio RGB Light Bar"
                    className="px-2.5 py-1.5 bg-black border-b border-white/5 flex items-center gap-1"
                    suppressHydrationWarning
                  >
                    {Array.from({ length: 24 }).map((_, idx) => {
                      const bandEnergy = idx < 8 ? bassLevel : idx < 16 ? midLevel : trebleLevel;
                      const sweepPos = listening && detectedBpm ? (beatPhase * 24) % 24 : ((idx * 13) % 240) / 10;
                      const sweepDist = Math.abs(idx - sweepPos);
                      const sweepBoost = Math.max(0, 1 - sweepDist / 4.5) * 0.25;
                      const kickedEnergy = Math.min(1, bandEnergy * 0.65 + kickPulse * 0.45 + sweepBoost);
                      const isLiveBar = listening || recording;
                      const idleWave = 0.28 + 0.14 * Math.sin(idx * 0.6);
                      const rawAlpha = isLiveBar ? 0.34 + kickedEnergy * 0.66 : idleWave;
                      const alpha = Number(
                        Math.max(0.1, Math.min(1, rawAlpha * (0.28 + lightingConfig.intensity * 0.85))).toFixed(2),
                      );
                      const scaleY = Number((0.86 + kickedEnergy * 0.28).toFixed(2));
                      const glowSpread = Math.round(
                        lightingConfig.cyberGlow * (isLiveBar ? 6 + kickedEnergy * 18 : 6),
                      );
                      const lightness = isLiveBar ? 56 + Math.round(kickedEnergy * 14) : 54;
                      const phaseShift = listening && detectedBpm ? Math.round(beatPhase * 45) : 0;
                      const color = resolveLightingBarColor(
                        lightingConfig.preset,
                        idx,
                        24,
                        phaseShift,
                        lightness,
                      );
                      return (
                        <div
                          key={idx}
                          className="flex-1 h-1.5 rounded-[1px] relative overflow-hidden transition-all duration-75"
                          suppressHydrationWarning
                          style={{
                            backgroundColor: color,
                            opacity: alpha,
                            transform: `scaleY(${scaleY})`,
                            boxShadow: glowSpread > 0 ? `0 0 ${glowSpread}px ${color}` : "none",
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0.5 top-0 h-[1px] bg-white/55"
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Master 1920x1080 Canvas with CSS Scanline Overlay */}
                <div className="relative flex-1 bg-[#040507]">
                  <canvas
                    ref={canvasRef}
                    width={1920}
                    height={1080}
                    className="w-full aspect-video block bg-[#040507] object-contain"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-20"
                    style={{
                      backgroundImage:
                        "repeating-linear-gradient(0deg, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 1px, transparent 1px, transparent 4px)",
                    }}
                  />
                </div>

                {/* Canvas Footer EQ Meters */}
                <div className="grid grid-cols-3 gap-3 px-3 py-1.5 bg-[#090c10] border-t border-[#334155] font-tech text-[10px] text-muted">
                  <div className="flex items-center gap-2">
                    <span className="shrink-0">SUB-BASS</span>
                    <div className="h-1 flex-1 bg-slate-800 rounded-[2px] overflow-hidden">
                      <div
                        className={`h-full ${themeClasses.accentBg} transition-all duration-75`}
                        style={{ width: `${Math.round(bassLevel * 100)}%` }}
                      />
                    </div>
                    <span className="text-white tabular-nums w-7 text-right">{Math.round(bassLevel * 100)}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="shrink-0">MIDRANGE</span>
                    <div className="h-1 flex-1 bg-slate-800 rounded-[2px] overflow-hidden">
                      <div
                        className={`h-full ${themeClasses.accentBg} transition-all duration-75`}
                        style={{ width: `${Math.round(midLevel * 100)}%` }}
                      />
                    </div>
                    <span className="text-white tabular-nums w-7 text-right">{Math.round(midLevel * 100)}%</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="shrink-0">HIGHS / AIR</span>
                    <div className="h-1 flex-1 bg-slate-800 rounded-[2px] overflow-hidden">
                      <div
                        className={`h-full ${themeClasses.accentBg} transition-all duration-75`}
                        style={{ width: `${Math.round(trebleLevel * 100)}%` }}
                      />
                    </div>
                    <span className="text-white tabular-nums w-7 text-right">{Math.round(trebleLevel * 100)}%</span>
                  </div>
                </div>
              </div>
            </section>

            {/* RIGHT: TELEMETRY & LOGS RACK (340px) */}
            <aside
              aria-label="Stream Telemetry and Running Logs"
              className={`rounded border p-2.5 ${themeClasses.subPanelBg} font-tech text-xs flex flex-col justify-between gap-2`}
              suppressHydrationWarning
            >
              <div className="flex flex-col gap-2 min-h-0 flex-1">
                <div className="flex items-center justify-between border-b border-[#334155] pb-1.5 text-[11px] font-bold tracking-widest text-muted">
                  <span className="flex items-center gap-1.5">
                    <TerminalIcon className={`h-3.5 w-3.5 ${themeClasses.accentText}`} />
                    <span>STREAM TELEMETRY & LOGS</span>
                  </span>
                  <span className="text-[10px] text-emerald-400">
                    ● {listening ? "LIVE" : "STANDBY"}
                  </span>
                </div>

                {/* Now Playing Mini Card */}
                <div className="flex items-center gap-2.5 rounded-[3px] border border-[#334155] bg-[#090c10] p-1.5">
                  <div className="relative h-12 w-12 rounded-[2px] overflow-hidden border border-[#334155] shrink-0 bg-black">
                    <img
                      src={activeArtworkUrl}
                      alt={parsedMeta.title}
                      className="h-full w-full object-cover"
                    />
                    {(artworkLoading || metadataRefreshing) && (
                      <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                        <RefreshCw className="h-3 w-3 text-white animate-spin" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[9px] uppercase tracking-wider text-slate-500">NOW BROADCASTING</p>
                      <span className="text-[9px] uppercase text-emerald-400 tabular-nums">
                        {typeof liveMeta?.listeners === "number" ? `${liveMeta.listeners} LIVE` : metaSourceLabel}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-white truncate" title={parsedMeta.title}>
                      {parsedMeta.title}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-[11px] font-bold truncate ${themeClasses.accentText}`} title={parsedMeta.artist}>
                        {parsedMeta.artist}
                      </p>
                      {lastMetaRefreshLabel && (
                        <span className="text-[9px] text-slate-500 shrink-0 tabular-nums">
                          {lastMetaRefreshLabel}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2x2 Telemetry KPI Grid */}
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="rounded-[2px] border border-[#334155] bg-[#090c10] px-2 py-1.5">
                    <span className="block text-[9px] text-muted uppercase">DETECTED BPM</span>
                    <strong className="text-white tabular-nums">
                      {detectedBpm ? `${detectedBpm} BPM` : listening ? "SYNCING..." : "—"}
                    </strong>
                  </div>
                  <div className="rounded-[2px] border border-[#334155] bg-[#090c10] px-2 py-1.5">
                    <span className="block text-[9px] text-muted uppercase">SIGNAL PEAK</span>
                    <strong className="text-emerald-400 tabular-nums">{peakDb}</strong>
                  </div>
                  <div className="rounded-[2px] border border-[#334155] bg-[#090c10] px-2 py-1.5">
                    <span className="block text-[9px] text-muted uppercase">AGC TRIM</span>
                    <strong className="text-white tabular-nums">
                      {agcEnabled ? `${agcGainDb >= 0 ? "+" : ""}${agcGainDb.toFixed(1)} dB` : "BYPASS"}
                    </strong>
                  </div>
                  <div className="rounded-[2px] border border-[#334155] bg-[#090c10] px-2 py-1.5">
                    <span className="block text-[9px] text-muted uppercase">SAMPLE RATE</span>
                    <strong className="text-white tabular-nums">{(sampleRate / 1000).toFixed(1)} kHz</strong>
                  </div>
                </div>

                {/* Announced Tracks Feed */}
                <div className="border-t border-[#334155] pt-1.5">
                  <div className="flex items-center justify-between text-[10px] text-muted mb-1">
                    <span>Announced Tracks in Feed</span>
                    <span className="tabular-nums">{trackLog.length}</span>
                  </div>
                  {trackLog.length === 0 ? (
                    <p className="text-slate-500 italic text-[11px]">Waiting for icecast metadata changes...</p>
                  ) : (
                    <ul className="space-y-1 overflow-y-auto max-h-28 pr-1">
                      {[...trackLog].reverse().map((tr, idx) => {
                        const parsedTr = parseTrackMeta(tr.title);
                        const label = formatTitleArtistLabel(parsedTr.title, parsedTr.artist);
                        return (
                          <li key={idx} className="flex items-center justify-between text-[11px] border-b border-white/5 pb-0.5 last:border-b-0">
                            <span className="text-slate-200 truncate flex-1" title={label}>{label}</span>
                            <span className="text-slate-500 text-[10px] ml-2 shrink-0 tabular-nums">{formatDuration(tr.t)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* System Terminal Activity */}
                <div className="flex-1 flex flex-col min-h-[110px]">
                  <p className="text-[10px] text-muted mb-1">System Terminal Activity</p>
                  <div className="flex-1 bg-[#040507] border border-[#334155] rounded-[2px] p-1.5 space-y-0.5 text-[10px] text-muted overflow-y-auto max-h-40">
                    {sysLogs.slice(0, 8).map((log, i) => (
                      <div key={i} className="truncate">
                        <span className="text-cyan-400 mr-1">&gt;</span>
                        {log}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-1.5 border-t border-[#334155] flex items-center justify-between text-[10px] text-slate-500">
                <span>LATENCY: ~45ms</span>
                <span>BUFFER: STABLE</span>
                <span className={autoSplitTracks && saveDirect ? "text-emerald-400" : ""}>
                  {autoSplitTracks && saveDirect ? "SINK: FILE-BY-FILE" : "SINK: READY"}
                </span>
              </div>
            </aside>
          </div>

          {/* 04: BOTTOM BAR AUDIO RUNTIME */}
          <footer
            className={`relative z-10 rounded border px-3.5 py-2 flex flex-wrap items-center justify-between gap-3 ${themeClasses.panelBg}`}
            suppressHydrationWarning
          >
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void onListen()}
                className={`inline-flex items-center gap-1.5 rounded-[2px] border px-3 py-1 font-tech text-[11px] font-bold tracking-wider uppercase transition-colors ${
                  listening
                    ? themeClasses.badgeBg
                    : "border-[#334155] bg-[#090c10] text-slate-200 hover:border-slate-400"
                }`}
                suppressHydrationWarning
              >
                <Headphones className="h-3.5 w-3.5" />
                <span>{listening ? "MUTE MONITOR" : "MONITOR LIVE"}</span>
              </button>

              <div className="flex items-center gap-2 font-tech text-[11px] text-muted" suppressHydrationWarning>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="text-muted hover:text-white"
                  aria-label="Toggle mute"
                  suppressHydrationWarning
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-3.5 w-3.5 text-red-400" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" style={{ color: themeClasses.hex }} />
                  )}
                </button>
                <input
                  id={volumeSliderId}
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onVolume(parseFloat(e.target.value))}
                  className={`h-1 w-24 cursor-pointer ${themeClasses.sliderClass}`}
                  style={{ accentColor: themeClasses.hex }}
                  aria-label="Volume"
                  suppressHydrationWarning
                />
                <label htmlFor={volumeSliderId} className="w-8 text-right cursor-pointer tabular-nums">
                  {isMuted ? "MUT" : `${Math.round(volume * 100)}%`}
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-tech text-muted">
              <span className="inline-flex items-center gap-1">
                <Keyboard className="h-3 w-3" style={{ color: themeClasses.hex }} />
                <span>SHORTCUTS:</span>
              </span>
              <span>
                <kbd className="px-1 py-0.5 rounded-[2px] bg-black border border-[#334155] text-slate-200">SPACE</kbd> Play / Pause
              </span>
              <span>
                <kbd className="px-1 py-0.5 rounded-[2px] bg-black border border-[#334155] text-slate-200">M</kbd> Mute
              </span>
              <span>
                <kbd className="px-1 py-0.5 rounded-[2px] bg-black border border-[#334155] text-slate-200">R</kbd> Audio / Video
              </span>
            </div>
          </footer>

          {/* Notifications / Errors */}
          {error && (
            <div className="relative z-10 rounded-xl border border-red-500/50 bg-red-950/30 p-4 text-sm text-red-400 font-tech">
              <p className="font-bold">SYSTEM ERROR:</p>
              <p className="mt-0.5">{error}</p>
            </div>
          )}

          {notice && (
            <div className={`relative z-10 rounded-xl border ${themeClasses.accentBorder} bg-black/60 p-4 text-sm ${themeClasses.accentText} font-tech`}>
              <p>{notice}</p>
            </div>
          )}

          {/* Pending Take Ready Modal / Card */}
          {pending && (
            <section className={`relative z-10 rounded-xl border-2 ${themeClasses.accentBorder} bg-black/90 p-5 backdrop-blur-lg ${themeClasses.hudGlow}`}>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    {pending.mediaType === "video" ? (
                      <VideoIcon className="h-4 w-4 text-red-400 animate-pulse" />
                    ) : (
                      <Disc className={`h-4 w-4 ${themeClasses.accentText} animate-spin`} />
                    )}
                    <span className={`font-orbitron text-xs font-bold tracking-widest uppercase ${pending.mediaType === "video" ? "text-red-400" : themeClasses.accentText}`}>
                      {pending.mediaType === "video" ? "VIDEO TAKE READY (1080P FULL HD)" : "AUDIO TAKE READY FOR DISPOSITION"}
                    </span>
                  </div>
                  <h3 className="font-orbitron text-lg font-bold text-white mt-1">
                    {pending.trackTitle ? `${pending.trackTitle}` : pending.stationName} ·{" "}
                    {formatDuration(pending.endedAt - pending.startedAt)} ({formatBytes(pending.bytes)})
                  </h3>
                  {pending.artist && (
                    <p className={`text-xs font-tech font-bold uppercase ${themeClasses.accentText}`}>
                      {pending.artist} // {pending.stationName}
                    </p>
                  )}
                  <p className="text-xs font-tech text-muted mt-1">
                    {pending.fileSaved
                      ? "Take successfully flushed straight to disk (with song details & artwork metadata)."
                      : pending.mediaType === "video"
                      ? "Full HD 1080p visualizer and synchronized audio captured in memory. Save to device or archive in vault."
                      : "Audio capture ready in memory. Save MP3 with ID3 song metadata + cover image or archive in vault."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 font-tech">
                  {!pending.fileSaved && (
                    <>
                      <button
                        type="button"
                        onClick={() => void onDownload()}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold text-black ${
                          pending.mediaType === "video" ? "bg-red-500 text-white" : themeClasses.accentBg
                        } transition-transform hover:scale-105 shadow-md`}
                        suppressHydrationWarning
                      >
                        {pending.mediaType === "video" ? <VideoIcon className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                        <span>{pending.mediaType === "video" ? "SAVE VIDEO (.WEBM)" : "SAVE MP3 + TAGS"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onKeep()}
                        disabled={pending.kept}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-4 py-2 text-xs font-semibold text-fg hover:border-white/40 disabled:opacity-50"
                        suppressHydrationWarning
                      >
                        <span>{pending.kept ? "ARCHIVED IN VAULT" : "KEEP IN BROWSER"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const targetId = pending.id;
                          if (!pending.kept) await onKeep();
                          setPublishPreselectIds([targetId]);
                          setActiveTab("social");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-950/30 px-3.5 py-2 text-xs font-bold text-cyan-300 hover:bg-cyan-900/40"
                        suppressHydrationWarning
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>PUBLISH</span>
                      </button>
                    </>
                  )}
                  {pending.tracks.length > 0 && (
                    <button
                      type="button"
                      onClick={onCueSheet}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs text-muted hover:text-fg hover:border-white/40"
                      suppressHydrationWarning
                    >
                      <span>CUE SHEET .TXT</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPending(null)}
                    className="px-3 py-2 text-xs text-muted hover:text-white"
                    suppressHydrationWarning
                  >
                    DISMISS
                  </button>
                </div>
              </div>

              {/* Inline Video Playback Preview for Pending Video */}
              {pending.mediaType === "video" && pending.blob && (
                <div className="mt-4 pt-4 border-t border-white/10">
                  <p className="font-tech text-xs text-muted mb-2 flex items-center gap-1.5">
                    <VideoIcon className="h-3.5 w-3.5 text-red-400" />
                    <span>VIDEO PREVIEW // 1080P SYNCED AUDIO VISUALIZER</span>
                  </p>
                  <video
                    src={URL.createObjectURL(pending.blob)}
                    controls
                    playsInline
                    className="w-full max-h-72 rounded-lg bg-black border border-white/20 object-contain"
                  />
                </div>
              )}
            </section>
          )}

          {/* 05: RECORDING ARCHIVE VAULT */}
          {takes.length === 0 && !playingVideoTake ? (
            <section
              className="relative z-10 rounded border border-[#334155] bg-[#090c10] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 font-tech text-[11px] text-muted"
              suppressHydrationWarning
            >
              <div className="flex items-center gap-2 text-white font-bold">
                <Layers className={`h-3.5 w-3.5 ${themeClasses.accentText}`} />
                <span>RECORDING ARCHIVE VAULT</span>
              </div>
              <div>
                NO ARCHIVED TAPES IN LOCAL BROWSER STORAGE. Record any stream and click &quot;Keep in Browser&quot; to archive takes locally.
              </div>
            </section>
          ) : (
            <section className={`relative z-10 rounded border p-4 ${themeClasses.panelBg}`} suppressHydrationWarning>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#334155] pb-2.5" suppressHydrationWarning>
                <div className="flex items-center gap-2" suppressHydrationWarning>
                  <Layers className={`h-4 w-4 ${themeClasses.accentText}`} />
                  <h3 className="font-syne text-sm sm:text-base font-bold text-white tracking-tight" suppressHydrationWarning>
                    RECORDING ARCHIVE VAULT {takes.length > 0 && <span className={`${themeClasses.accentText} font-tech text-xs ml-2`}>[{takes.length} TAPES]</span>}
                  </h3>
                </div>

                {takes.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 font-tech text-xs">
                    <button
                      type="button"
                      disabled={batchBusy}
                      onClick={toggleSelectAllTakes}
                      className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#334155] bg-[#090c10] px-2.5 py-1 text-slate-200 hover:border-slate-400 disabled:opacity-40"
                      suppressHydrationWarning
                    >
                      {selectedTakeIds.length === takes.length ? (
                        <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Square className="h-3.5 w-3.5" />
                      )}
                      <span>{selectedTakeIds.length === takes.length ? "DESELECT ALL" : "SELECT ALL"}</span>
                    </button>

                    {selectedTakeIds.length > 0 && (
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={() => void onSaveTakesBatch(takes.filter((t) => selectedTakeIds.includes(t.id)))}
                        className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 font-bold disabled:opacity-40 ${themeClasses.badgeBg}`}
                        suppressHydrationWarning
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>SAVE SELECTED ({selectedTakeIds.length})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={batchBusy}
                      onClick={() => void onSaveTakesBatch(takes)}
                      className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1 font-bold text-black ${themeClasses.accentBg} hover:opacity-90 disabled:opacity-40`}
                      suppressHydrationWarning
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{batchBusy ? "EXPORTING..." : `SAVE ALL TRACKS (${takes.length})`}</span>
                    </button>

                    {batchDeleteConfirm ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={batchBusy}
                          onClick={() =>
                            void onBatchDeleteTakes(
                              selectedTakeIds.length > 0 ? selectedTakeIds : takes.map((t) => t.id),
                            )
                          }
                          className="rounded-[2px] px-2.5 py-1 text-xs font-bold text-red-300 bg-red-950/60 border border-red-500/60 hover:bg-red-900/60"
                          suppressHydrationWarning
                        >
                          CONFIRM PURGE ({selectedTakeIds.length > 0 ? selectedTakeIds.length : takes.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setBatchDeleteConfirm(false)}
                          className="rounded-[2px] px-2 py-1 text-xs text-muted hover:text-white border border-[#334155]"
                          suppressHydrationWarning
                        >
                          CANCEL
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={batchBusy}
                        onClick={() => setBatchDeleteConfirm(true)}
                        className="inline-flex items-center gap-1.5 rounded-[2px] border border-red-500/40 bg-red-950/20 px-2.5 py-1 text-red-400 hover:bg-red-900/30 disabled:opacity-40"
                        suppressHydrationWarning
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>
                          {selectedTakeIds.length > 0
                            ? `DELETE SELECTED (${selectedTakeIds.length})`
                            : "BATCH DELETE ALL"}
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Active Video Tape Player in Vault */}
              {playingVideoTake && (
                <div className="my-3 p-3 rounded-[3px] border border-red-500/60 bg-black">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 font-tech text-xs font-bold text-white">
                      <VideoIcon className="h-4 w-4 text-red-400" />
                      <span>PLAYING ARCHIVED VIDEO: {playingVideoTake.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(playingVideoTake.url);
                        setPlayingVideoTake(null);
                      }}
                      className="font-tech text-xs text-muted hover:text-white px-2 py-0.5 border border-[#334155] rounded-[2px]"
                    >
                      CLOSE VIDEO
                    </button>
                  </div>
                  <video
                    src={playingVideoTake.url}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-80 rounded bg-black border border-[#334155] object-contain"
                  />
                </div>
              )}

              <input
                ref={editArtworkInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleEditArtworkUpload(e)}
                className="hidden"
              />
              <div className="mt-2 divide-y divide-[#334155]/60 font-tech">
                {takes.map((take) => {
                  const isPlaying = playingId === take.id || playingVideoTake?.id === take.id;
                  const isBusy = busyId === take.id;
                  const isSelected = selectedTakeIds.includes(take.id);
                  const isEditing = editingTakeId === take.id;
                  const duration = take.endedAt - take.startedAt;
                  const isVideo = take.mediaType === "video";
                  const displayExt = isVideo ? "webm" : "mp3";
                  return (
                    <div
                      key={take.id}
                      className={`py-3 px-2 rounded-lg transition-colors ${
                        isSelected ? "bg-white/5" : ""
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleSelectTake(take.id)}
                            className="text-muted hover:text-white shrink-0"
                            aria-label={isSelected ? "Deselect track" : "Select track"}
                            suppressHydrationWarning
                          >
                            {isSelected ? (
                              <CheckSquare className={`h-4 w-4 ${themeClasses.accentText}`} />
                            ) : (
                              <Square className="h-4 w-4" />
                            )}
                          </button>

                          <img
                            src={take.artworkDataUrl || take.artworkUrl || activeLogoUrl}
                            alt={take.trackTitle || take.stationName}
                            className="h-11 w-11 rounded-lg object-cover border border-white/15 shrink-0 bg-black"
                          />

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-orbitron text-sm font-bold text-white truncate">
                                {take.trackTitle || take.stationName}
                              </p>
                              {isVideo ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/20 text-red-400 border border-red-500/40 shrink-0">
                                  VIDEO 1080P
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white/70 border border-white/20 shrink-0">
                                  MP3 + ID3
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted mt-0.5 truncate">
                              {take.artist ? <span className={`${themeClasses.accentText} font-semibold`}>{take.artist} • </span> : null}
                              {take.genre ? <span>{take.genre.split(",")[0]} • </span> : null}
                              {take.trackTitle ? `${take.album || take.stationName} • ` : ""}
                              {new Date(take.startedAt).toLocaleString()} • {formatDuration(duration)} • {formatBytes(take.bytes)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs pl-7 sm:pl-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onPlayTake(take)}
                            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 font-bold transition-all ${
                              isPlaying
                                ? isVideo
                                  ? "bg-red-500 text-white shadow-[0_0_10px_#ff2a51]"
                                  : `${themeClasses.accentBg} text-black shadow-[0_0_10px_currentColor]`
                                : "border border-white/20 text-white hover:border-white/40 bg-black/40"
                            }`}
                            suppressHydrationWarning
                          >
                            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : isVideo ? <VideoIcon className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                            <span>{isPlaying ? "STOP" : isVideo ? "WATCH" : "PLAY"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => (isEditing ? cancelEditingTake() : startEditingTake(take))}
                            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 transition-colors ${
                              isEditing
                                ? themeClasses.badgeBg
                                : "border-white/20 bg-black/40 text-slate-200 hover:border-white/40"
                            }`}
                            title="Rename song, edit ID3 tags & update cover art"
                            suppressHydrationWarning
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>{isEditing ? "CLOSE" : "TAGS / RENAME"}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onDownloadTake(take)}
                            className="inline-flex items-center gap-1.5 rounded border border-white/20 bg-black/40 px-3 py-1.5 text-muted hover:text-white hover:border-white/40"
                            suppressHydrationWarning
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>{isVideo ? "VIDEO" : "MP3"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setPublishPreselectIds([take.id]);
                              setActiveTab("social");
                              if (soundFx) playCyberSfx("click");
                            }}
                            className="inline-flex items-center gap-1.5 rounded border border-cyan-500/40 bg-cyan-950/20 px-2.5 py-1.5 text-cyan-300 hover:bg-cyan-900/40"
                            suppressHydrationWarning
                          >
                            <Share2 className="h-3.5 w-3.5" />
                            <span>PUBLISH</span>
                          </button>

                          {confirmId === take.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void onDeleteTake(take.id)}
                                className="rounded px-2.5 py-1 text-xs text-red-400 bg-red-950/40 border border-red-500/40 hover:bg-red-900/50"
                                suppressHydrationWarning
                              >
                                CONFIRM PURGE
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmId(null)}
                                className="rounded px-2 py-1 text-xs text-muted hover:text-white"
                                suppressHydrationWarning
                              >
                                CANCEL
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmId(take.id)}
                              className="p-1.5 text-muted hover:text-red-400 transition-colors"
                              aria-label="Delete take"
                              suppressHydrationWarning
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Inline Tag & Rename Editor */}
                      {isEditing && (
                        <div className="mt-3 rounded-[3px] border border-[#334155] bg-[#090c10] p-3 flex flex-col md:flex-row gap-3">
                          <div className="flex flex-col items-center gap-1.5 shrink-0">
                            <img
                              src={editArtworkDataUrl || activeLogoUrl}
                              alt="Cover art preview"
                              className="h-20 w-20 rounded-[3px] object-cover border border-[#334155] bg-black"
                            />
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => editArtworkInputRef.current?.click()}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[#334155] bg-[#11141a] text-[10px] text-slate-200 hover:border-slate-400"
                              >
                                <Upload className="h-2.5 w-2.5" />
                                <span>UPLOAD</span>
                              </button>
                              <button
                                type="button"
                                disabled={editFetchingArt}
                                onClick={() => void handleFetchEditArtwork()}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[2px] border border-[#334155] bg-[#11141a] text-[10px] text-emerald-400 hover:border-emerald-500/60 disabled:opacity-50"
                              >
                                <RefreshCw className={`h-2.5 w-2.5 ${editFetchingArt ? "animate-spin" : ""}`} />
                                <span>{editFetchingArt ? "..." : "AUTO ART"}</span>
                              </button>
                            </div>
                          </div>

                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                            <label className="flex flex-col gap-0.5">
                              <span className="text-[10px] text-muted uppercase">Song Title (First in Filename)</span>
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="rounded-[2px] border border-[#334155] bg-[#040507] px-2 py-1 text-white focus:border-slate-400 focus:outline-none"
                                placeholder="Between Two Beams"
                              />
                            </label>

                            <label className="flex flex-col gap-0.5">
                              <span className="text-[10px] text-muted uppercase">Artist</span>
                              <input
                                type="text"
                                value={editArtist}
                                onChange={(e) => setEditArtist(e.target.value)}
                                className="rounded-[2px] border border-[#334155] bg-[#040507] px-2 py-1 text-white focus:border-slate-400 focus:outline-none"
                                placeholder="feva, Kanslor"
                              />
                            </label>

                            <label className="flex flex-col gap-0.5">
                              <span className="text-[10px] text-muted uppercase">Album / Station</span>
                              <input
                                type="text"
                                value={editAlbum}
                                onChange={(e) => setEditAlbum(e.target.value)}
                                className="rounded-[2px] border border-[#334155] bg-[#040507] px-2 py-1 text-white focus:border-slate-400 focus:outline-none"
                                placeholder="Massive Dance"
                              />
                            </label>

                            <label className="flex flex-col gap-0.5">
                              <span className="text-[10px] text-muted uppercase">Genre</span>
                              <input
                                type="text"
                                value={editGenre}
                                onChange={(e) => setEditGenre(e.target.value)}
                                className="rounded-[2px] border border-[#334155] bg-[#040507] px-2 py-1 text-white focus:border-slate-400 focus:outline-none"
                                placeholder="House / Dance"
                              />
                            </label>

                            <label className="flex flex-col gap-0.5">
                              <span className="text-[10px] text-muted uppercase">BPM</span>
                              <input
                                type="number"
                                value={editBpm}
                                onChange={(e) => setEditBpm(e.target.value)}
                                className="rounded-[2px] border border-[#334155] bg-[#040507] px-2 py-1 text-white focus:border-slate-400 focus:outline-none tabular-nums"
                                placeholder="126"
                              />
                            </label>

                            <label className="flex flex-col gap-0.5">
                              <span className="text-[10px] text-muted uppercase">Social Tags (comma separated)</span>
                              <input
                                type="text"
                                value={editTags}
                                onChange={(e) => setEditTags(e.target.value)}
                                className="rounded-[2px] border border-[#334155] bg-[#040507] px-2 py-1 text-white focus:border-slate-400 focus:outline-none"
                                placeholder="MassiveDance, ClubMix, OutLawZ"
                              />
                            </label>

                            <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/5">
                              <span className="text-[10px] text-slate-400 truncate">
                                Export Filename:{" "}
                                <strong className="text-white">
                                  {songFilename(editTitle || take.stationName, new Date(take.startedAt), displayExt, editArtist)}
                                </strong>
                              </span>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={cancelEditingTake}
                                  className="inline-flex items-center gap-1 rounded-[2px] border border-[#334155] px-2.5 py-1 text-[11px] text-muted hover:text-white"
                                >
                                  <X className="h-3 w-3" />
                                  <span>CANCEL</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={editBusy}
                                  onClick={() => void saveEditingTake(take)}
                                  className={`inline-flex items-center gap-1 rounded-[2px] px-3 py-1 text-[11px] font-bold text-black ${themeClasses.accentBg} hover:opacity-90 disabled:opacity-50`}
                                >
                                  <Check className="h-3 w-3" />
                                  <span>{editBusy ? "SAVING..." : "SAVE TAGS"}</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {/* Hidden audio tags for stream playback and tape preview */}
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => {
          setListening(false);
          appendLog("STREAM_ENDED");
        }}
        onError={() => {
          setListening(false);
          appendLog("STREAM_AUDIO_ERROR");
        }}
        suppressHydrationWarning
      />
      <audio
        ref={libraryAudioRef}
        preload="none"
        onEnded={() => stopLibraryPlayback()}
        suppressHydrationWarning
      />
    </div>
  );
}
