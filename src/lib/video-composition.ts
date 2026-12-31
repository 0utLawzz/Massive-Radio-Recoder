import * as d3 from "d3";
import {
  createLongRangeWaveState,
  DEFAULT_WAVE_DECAY_SECONDS,
  DEFAULT_WAVE_REACH,
  drawLongRangeWaves,
  type LongRangeWaveState,
  updateLongRangeWaves,
} from "./long-range-waves.ts";

/**
 * 1920x1080 Full HD (16:9) Video Composition Engine for YouTube / Video Capture.
 * Uses D3 scales & path generators on HTML5 Canvas 2D to render rotating vinyl disc
 * with radial spectrum halo, live reactive D3 audio visualizers (Spectrum, Laser Wave,
 * Reactor Radar, Retro LED Lights, Horizon Bars, 3D Light Tunnel), old-fashioned
 * music lights bezel, cyber scanline HUD overlay, track typography, and telemetry.
 */

export type BattlestationTheme =
  | "gold"
  | "cyan"
  | "purple"
  | "crimson"
  | "emerald"
  | "vaporwave"
  | "royal";
export type VisualizerMode =
  | "spectrum"
  | "tron-disco"
  | "oscilloscope"
  | "reactor"
  | "retro-leds"
  | "horizon-bars"
  | "disco-tunnel"
  | "neon-mandala"
  | "vinyl-orbit"
  | "particle-fft";

export type SpectrumShape = "bars" | "rounded" | "led-blocks" | "neon-lines" | "mirror-wave";
export type SpectrumMirrorStyle = "dual-equal" | "tunnel-center";

export type SpectrumConfig = {
  thickness: number; // 0.4 .. 1.65
  shape: SpectrumShape;
  mirrorStyle: SpectrumMirrorStyle;
  layerBeats: {
    bass: boolean; // Layer 1: Sub-Bass Kick Downbeat
    mid: boolean; // Layer 2: Midrange Groove Off-Beat
    high: boolean; // Layer 3: Highs Hi-Hat Shimmer
  };
  discoEnv: boolean;
  longRangeWaves?: boolean;
  waveReach?: number; // fraction of the way from the disc toward the frame edge
  waveDecaySeconds?: number;
};

export const DEFAULT_SPECTRUM_CONFIG: SpectrumConfig = {
  thickness: 1.0,
  shape: "rounded",
  mirrorStyle: "dual-equal",
  layerBeats: {
    bass: true,
    mid: true,
    high: true,
  },
  discoEnv: true,
  longRangeWaves: false,
  waveReach: DEFAULT_WAVE_REACH,
  waveDecaySeconds: DEFAULT_WAVE_DECAY_SECONDS,
};

export type CompositionTheme = {
  primary: string;
  accent: string;
  secondary: string;
  glow: string;
  grid: string;
  dark: string;
  bgRgba: string;
};

export type LightingPreset =
  | "cyber-rgb"
  | "rack-amber"
  | "neon-cyan"
  | "synth-magenta"
  | "emerald-pulse"
  | "tron-grid"
  | "disco-strobe"
  | "crimson-spark"
  | "vaporwave-prism"
  | "royal-gold";

export type LightingConfig = {
  enabled: boolean;
  preset: LightingPreset;
  intensity: number; // 0.1 .. 1.0
  cyberGlow: number; // 0.0 .. 1.0
};

export const DEFAULT_LIGHTING_CONFIG: LightingConfig = {
  enabled: true,
  preset: "cyber-rgb",
  intensity: 0.85,
  cyberGlow: 0.75,
};

export const LIGHTING_PRESET_INFO: Record<
  LightingPreset,
  { label: string; swatch: string; colors: string[] }
> = {
  "cyber-rgb": {
    label: "Cyber RGB",
    swatch: "#06b6d4",
    colors: ["#ef4444", "#ff9900", "#eab308", "#10b981", "#06b6d4", "#3b82f6", "#c026d3"],
  },
  "rack-amber": {
    label: "Rack Amber",
    swatch: "#ff9900",
    colors: ["#ff9900", "#ffb732", "#f59e0b", "#fbbf24", "#ea580c"],
  },
  "neon-cyan": {
    label: "Neon Cyan",
    swatch: "#00f0ff",
    colors: ["#06b6d4", "#00f0ff", "#38bdf8", "#22d3ee", "#0ea5e9"],
  },
  "synth-magenta": {
    label: "Synth Pink",
    swatch: "#e838f5",
    colors: ["#e838f5", "#c026d3", "#f43f5e", "#ec4899", "#8b5cf6"],
  },
  "emerald-pulse": {
    label: "Emerald",
    swatch: "#10b981",
    colors: ["#10b981", "#34d399", "#059669", "#22c55e", "#06b6d4"],
  },
  "tron-grid": {
    label: "Tron LED",
    swatch: "#38bdf8",
    colors: ["#00f0ff", "#38bdf8", "#0284c7", "#e0f2fe", "#c026d3"],
  },
  "disco-strobe": {
    label: "Disco Strobe",
    swatch: "#ff2a51",
    colors: ["#ff2a51", "#ffe600", "#00f0ff", "#d946ef", "#39ff14"],
  },
  "crimson-spark": {
    label: "Crimson Spark",
    swatch: "#ef4444",
    colors: ["#ef4444", "#ff4500", "#f97316", "#fca5a5", "#dc2626"],
  },
  "vaporwave-prism": {
    label: "Vaporwave Prism",
    swatch: "#ff3ca6",
    colors: ["#ff3ca6", "#00f0ff", "#a855f7", "#38bdf8", "#f472b6"],
  },
  "royal-gold": {
    label: "Royal Gold",
    swatch: "#eab308",
    colors: ["#eab308", "#fbbf24", "#10b981", "#dc2626", "#f59e0b"],
  },
};

export function resolveLightingBarColor(
  preset: LightingPreset,
  index: number,
  total: number,
  phaseShift = 0,
  lightness = 58,
): string {
  if (preset === "cyber-rgb") {
    const hue = Math.round(((index / Math.max(1, total)) * 300 + phaseShift) % 360);
    return `hsl(${hue}, 96%, ${lightness}%)`;
  }
  if (preset === "disco-strobe") {
    const palette = LIGHTING_PRESET_INFO[preset].colors;
    const step = Math.floor(phaseShift / 22);
    return palette[(index + step) % palette.length];
  }
  const palette = LIGHTING_PRESET_INFO[preset].colors;
  return palette[index % palette.length];
}

export const THEME_PALETTES: Record<BattlestationTheme, CompositionTheme> = {
  gold: {
    primary: "#ff9900",
    accent: "#fbbf24",
    secondary: "#06b6d4",
    glow: "rgba(255, 153, 0, 0.45)",
    grid: "rgba(255, 153, 0, 0.1)",
    dark: "#090b0e",
    bgRgba: "rgba(255, 153, 0, 0.06)",
  },
  cyan: {
    primary: "#06b6d4",
    accent: "#38bdf8",
    secondary: "#c026d3",
    glow: "rgba(6, 182, 212, 0.45)",
    grid: "rgba(6, 182, 212, 0.1)",
    dark: "#070a0f",
    bgRgba: "rgba(6, 182, 212, 0.06)",
  },
  purple: {
    primary: "#c026d3",
    accent: "#e879f9",
    secondary: "#06b6d4",
    glow: "rgba(192, 38, 211, 0.45)",
    grid: "rgba(192, 38, 211, 0.1)",
    dark: "#0a0810",
    bgRgba: "rgba(192, 38, 211, 0.06)",
  },
  crimson: {
    primary: "#ef4444",
    accent: "#ff6b4a",
    secondary: "#f97316",
    glow: "rgba(239, 68, 68, 0.48)",
    grid: "rgba(239, 68, 68, 0.1)",
    dark: "#0b0708",
    bgRgba: "rgba(239, 68, 68, 0.07)",
  },
  emerald: {
    primary: "#10b981",
    accent: "#34d399",
    secondary: "#06b6d4",
    glow: "rgba(16, 185, 129, 0.46)",
    grid: "rgba(16, 185, 129, 0.1)",
    dark: "#060b0a",
    bgRgba: "rgba(16, 185, 129, 0.06)",
  },
  vaporwave: {
    primary: "#ff3ca6",
    accent: "#00f0ff",
    secondary: "#a855f7",
    glow: "rgba(255, 60, 166, 0.48)",
    grid: "rgba(0, 240, 255, 0.1)",
    dark: "#090612",
    bgRgba: "rgba(255, 60, 166, 0.07)",
  },
  royal: {
    primary: "#eab308",
    accent: "#fde047",
    secondary: "#dc2626",
    glow: "rgba(234, 179, 8, 0.46)",
    grid: "rgba(234, 179, 8, 0.09)",
    dark: "#0a0907",
    bgRgba: "rgba(234, 179, 8, 0.06)",
  },
};

export type RenderCompositionOptions = {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  freqBins: Uint8Array;
  timeDomainBins: Uint8Array;
  isLive: boolean;
  visualizerEnabled: boolean;
  musicLightsEnabled?: boolean;
  sparklesEnabled?: boolean;
  lightingConfig?: LightingConfig;
  spectrumConfig?: SpectrumConfig;
  theme: BattlestationTheme;
  vizMode: VisualizerMode;
  artist: string;
  title: string;
  stationName: string;
  bitrate: number;
  artworkImage: HTMLImageElement | null;
  badgeImage?: HTMLImageElement | null;
  vinylAngle: number;
  recording: boolean;
  recordElapsedMs: number;
  recordBytes: number;
  peakDb: string;
  bassLevel: number;
  midLevel: number;
  trebleLevel: number;
  kickPulse?: number;
  beatHit?: boolean; // detector's real onset, not the decaying kick envelope
  frameTimeMs?: number;
  bpm?: number | null;
  beatPhase?: number;
  bpmConfidence?: number;
};

/**
 * Per-bar smoothing state — bass bars fall slowly (punchy), treble bars fall fast (crisp).
 * Module-level so the buffer persists across render frames.
 */
const _barSmooth: Map<string, number[]> = new Map();

// Camera/recorder share this exact canvas. Keep wave history scoped to each
// actual context, so another canvas or a remounted deck cannot inherit pulses.
const waveHistory = new WeakMap<CanvasRenderingContext2D, LongRangeWaveState>();

function getBarSmooth(key: string, count: number): number[] {
  if (!_barSmooth.has(key) || _barSmooth.get(key)!.length !== count) {
    _barSmooth.set(key, new Array(count).fill(0));
  }
  return _barSmooth.get(key)!;
}

type SparkEmber = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  colorIdx: number;
  isStar: boolean;
};

const _sparkEmbers: SparkEmber[] = [];
let _lastSparkTime = 0;

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  color: string,
  alpha: number,
  rotation = 0,
) {
  if (alpha <= 0.02 || outerR <= 0.5) return;
  const innerR = outerR * 0.18;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = Math.min(24, outerR * 1.4);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i / 8) * Math.PI * 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();

  // Bright pinpoint diamond core
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#ffffff";
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha * 0.92));
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.8, innerR * 0.85), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function updateAndDrawSparkles(
  ctx: CanvasRenderingContext2D,
  opts: {
    nowMs: number;
    width: number;
    height: number;
    vinylCx: number;
    vinylCy: number;
    vinylRadius: number;
    palette: CompositionTheme;
    sparkColors: string[];
    isLive: boolean;
    beat1Kick: number;
    beat3Shimmer: number;
    cyberGlowFactor: number;
    margin: number;
  },
) {
  const {
    nowMs,
    width,
    height,
    vinylCx,
    vinylCy,
    vinylRadius,
    palette,
    sparkColors,
    isLive,
    beat1Kick,
    beat3Shimmer,
    cyberGlowFactor,
    margin,
  } = opts;

  const dt = _lastSparkTime === 0 ? 0.016 : Math.min(0.05, Math.max(0.004, (nowMs - _lastSparkTime) / 1000));
  _lastSparkTime = nowMs;

  // Spawn fiery embers / stardust sparks around the spinning emblem rim
  const spawnBurst = isLive && beat1Kick > 0.56 ? 4 : isLive && beat3Shimmer > 0.45 ? 2 : 1;
  const maxEmbers = isLive ? 92 : 44;
  if (_sparkEmbers.length < maxEmbers) {
    for (let s = 0; s < spawnBurst; s++) {
      if (_sparkEmbers.length >= maxEmbers) break;
      const angle = Math.random() * Math.PI * 2;
      const spawnR = vinylRadius + 14 + Math.random() * 68;
      const speed = (isLive ? 72 + beat1Kick * 175 : 22) + Math.random() * 90;
      _sparkEmbers.push({
        x: vinylCx + Math.cos(angle) * spawnR,
        y: vinylCy + Math.sin(angle) * spawnR,
        vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 35,
        vy: Math.sin(angle) * speed - 18 - Math.random() * 25,
        life: 0,
        maxLife: 0.7 + Math.random() * 1.15,
        size: 1.8 + Math.random() * 3.4,
        colorIdx: Math.floor(Math.random() * sparkColors.length),
        isStar: Math.random() < 0.34,
      });
    }
  }

  // Update & draw flying sparks / embers with crisp streak tails
  for (let i = _sparkEmbers.length - 1; i >= 0; i--) {
    const p = _sparkEmbers[i];
    p.life += dt;
    if (p.life >= p.maxLife || p.x < -30 || p.x > width + 30 || p.y < -30 || p.y > height + 30) {
      _sparkEmbers.splice(i, 1);
      continue;
    }
    p.vx *= 0.982;
    p.vy = p.vy * 0.982 - 12 * dt; // subtle rising ember buoyancy
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const frac = p.life / p.maxLife;
    const fade = Math.sin(frac * Math.PI);
    const alpha = Math.max(0, fade * (isLive ? 0.92 : 0.55) * (0.45 + cyberGlowFactor * 0.55));
    const col = sparkColors[p.colorIdx % sparkColors.length];

    if (p.isStar) {
      drawFourPointStar(
        ctx,
        p.x,
        p.y,
        p.size * (2.6 + beat3Shimmer * 1.8),
        col,
        alpha,
        p.life * 2.4,
      );
    } else {
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1.2, p.size * 0.65);
      ctx.lineCap = "round";
      ctx.globalAlpha = alpha;
      ctx.shadowColor = col;
      ctx.shadowBlur = cyberGlowFactor * 12;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffffff";
      ctx.globalAlpha = alpha * 0.85;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.9, p.size * 0.42), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // Orbiting 4-point bezel glint stars around the vinyl emblem (signature metallic logo flare)
  const glintCount = 8;
  for (let g = 0; g < glintCount; g++) {
    const baseA = (g / glintCount) * Math.PI * 2 + nowMs * 0.00018;
    const pulseWave = Math.pow(Math.max(0, Math.sin(nowMs * 0.003 + g * 1.65)), 3);
    const glintR = vinylRadius + 8 + (g % 2 === 0 ? 0 : 38);
    const gx = vinylCx + Math.cos(baseA) * glintR;
    const gy = vinylCy + Math.sin(baseA) * glintR;
    const starSize = 7 + pulseWave * (isLive ? 18 + beat3Shimmer * 14 : 11);
    const starCol = g % 2 === 0 ? palette.accent : sparkColors[g % sparkColors.length];
    drawFourPointStar(
      ctx,
      gx,
      gy,
      starSize,
      starCol,
      0.22 + pulseWave * (isLive ? 0.78 : 0.45),
      g * 0.35 + nowMs * 0.0004,
    );
  }

  // Corner bracket lens-glint sparkles (subtle jewel polish)
  const corners = [
    [margin, margin],
    [width - margin, margin],
    [margin, height - margin],
    [width - margin, height - margin],
  ];
  corners.forEach(([cx, cy], cIdx) => {
    const tw = Math.pow(Math.max(0, Math.sin(nowMs * 0.0022 + cIdx * 1.9)), 4);
    drawFourPointStar(
      ctx,
      cx,
      cy,
      6 + tw * (14 + beat1Kick * 10),
      cIdx % 2 === 0 ? palette.primary : palette.accent,
      0.16 + tw * 0.74,
      nowMs * 0.0003,
    );
  });

  // Gentle drifting background stardust field across right & upper studio frame
  ctx.save();
  for (let d = 0; d < 24; d++) {
    const seed = d * 137.5;
    const sx = ((seed * 19 + nowMs * (0.009 + (d % 3) * 0.004)) % (width - 80)) + 40;
    const sy = ((seed * 13 + Math.sin(nowMs * 0.0009 + d) * 28) % (height - 80)) + 40;
    const tw = 0.5 + 0.5 * Math.sin(nowMs * 0.0036 + d * 1.3);
    const col = sparkColors[d % sparkColors.length];
    ctx.fillStyle = d % 4 === 0 ? "#ffffff" : col;
    ctx.globalAlpha = (0.1 + tw * (isLive ? 0.48 + beat3Shimmer * 0.25 : 0.28)) * (0.5 + cyberGlowFactor * 0.5);
    ctx.beginPath();
    ctx.arc(sx, sy, 1 + tw * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const RETRO_BULB_PALETTE = [
  "#ff3b5c",
  "#ffb01f",
  "#ffe600",
  "#39ff14",
  "#00f0ff",
  "#3b82f6",
  "#d946ef",
];

/**
 * Perceptual logarithmic frequency sampler locked to detected BPM rhythm & bass/kick transients.
 * Bar amplitude scaling and wave modulation respond directly to rhythmic pulses and tempo.
 */
function sampleBandEnergy(
  freqBins: Uint8Array,
  normPos: number,
  _bassLevel: number,
  _midLevel: number,
  kickPulse = 0,
  beatPhase = 0,
  tempoScale = 1,
): number {
  const maxActiveBin = Math.min(freqBins.length - 1, 160); // ~0 Hz to ~15 kHz active musical range
  const curved = Math.pow(Math.max(0, Math.min(1, normPos)), 1.6);
  const centerIdx = Math.floor(curved * maxActiveBin);
  const prev = freqBins[Math.max(0, centerIdx - 1)] || 0;
  const cur = freqBins[centerIdx] || 0;
  const next = freqBins[Math.min(maxActiveBin, centerIdx + 1)] || 0;
  const rawAvg = (prev * 0.25 + cur * 0.5 + next * 0.25) / 255;

  // Perceptual power curve gives clear contrast between groove valleys and kick peaks
  const shaped = Math.pow(rawAvg, 1.32);
  const trebleLift = 0.78 + curved * 0.45;
  const beatHarmonic = Math.max(0, Math.cos((beatPhase - normPos * 0.35) * Math.PI * 2));
  const kickMod = 0.76 + kickPulse * 0.34 * tempoScale + beatHarmonic * kickPulse * 0.14;
  const transientHint = kickPulse * (normPos < 0.25 ? 0.1 : 0.03) * tempoScale;
  const linear = shaped * trebleLift * kickMod + transientHint;

  // Soft-knee clip protection so loud/clipping tracks keep visible wave motion
  if (linear > 0.82) {
    const excess = linear - 0.82;
    const compressed = 0.82 + (excess / (1 + excess * 2.8)) * 0.16;
    const clipWave = 0.04 * Math.sin((beatPhase * 2 - normPos * 1.8) * Math.PI * 2);
    return Math.max(0.05, Math.min(0.98, compressed + clipWave));
  }
  return Math.max(0, linear);
}

export function renderVideoComposition(opts: RenderCompositionOptions) {
  const {
    ctx,
    width,
    height,
    freqBins,
    timeDomainBins,
    isLive,
    visualizerEnabled,
    musicLightsEnabled = true,
    sparklesEnabled = true,
    lightingConfig,
    spectrumConfig,
    theme,
    vizMode,
    artist,
    title,
    stationName,
    bitrate,
    artworkImage,
    badgeImage,
    vinylAngle,
    recording,
    recordElapsedMs,
    recordBytes,
    bassLevel,
    midLevel,
    trebleLevel,
    kickPulse = 0,
    beatHit = false,
    frameTimeMs,
    bpm = null,
    beatPhase = 0,
    bpmConfidence = 0,
  } = opts;

  const palette = THEME_PALETTES[theme];
  const activeLighting: LightingConfig = lightingConfig ?? {
    ...DEFAULT_LIGHTING_CONFIG,
    enabled: musicLightsEnabled,
  };
  const specCfg: SpectrumConfig = spectrumConfig ?? DEFAULT_SPECTRUM_CONFIG;
  const lightsOn = activeLighting.enabled && musicLightsEnabled;
  const lightIntensity = Math.max(0.1, Math.min(1, activeLighting.intensity));
  const cyberGlowFactor = Math.max(0, Math.min(1, activeLighting.cyberGlow));
  const presetAccent = LIGHTING_PRESET_INFO[activeLighting.preset].swatch;
  const nowMs = Date.now();
  const tempoScale = bpm ? Math.max(0.65, Math.min(1.6, bpm / 120)) : 1;
  const discoActive = specCfg.discoEnv || vizMode === "tron-disco";

  // Dedicated 3-Layer Beat Signals:
  // Layer 1 (Bass): Downbeat Kick Impulse
  // Layer 2 (Mid): Off-Beat / Snare Groove Envelope
  // Layer 3 (High): 16th-Note Hi-Hat Shimmer
  const livePhase = isLive ? beatPhase : (nowMs * 0.00085 * tempoScale) % 1;
  const beat1Kick = isLive
    ? Math.min(1, kickPulse * 0.85 + bassLevel * 0.45 + Math.pow(Math.max(0, Math.cos(livePhase * Math.PI * 2)), 2) * 0.25)
    : 0.28 + 0.18 * Math.pow(Math.max(0, Math.cos(livePhase * Math.PI * 2)), 2);
  const beat2Groove = isLive
    ? Math.min(1, midLevel * 0.8 + Math.pow(Math.max(0, Math.sin(livePhase * Math.PI * 2)), 2) * 0.42)
    : 0.22 + 0.16 * Math.pow(Math.max(0, Math.sin(livePhase * Math.PI * 2)), 2);
  const beat3Shimmer = isLive
    ? Math.min(1, trebleLevel * 0.85 + Math.pow(Math.abs(Math.sin(livePhase * Math.PI * 4)), 3) * 0.48)
    : 0.18 + 0.14 * Math.pow(Math.abs(Math.sin(livePhase * Math.PI * 4)), 3);

  // 1. Technical Rack Studio Background (deep slate with Tron/Disco studio illumination)
  ctx.save();
  ctx.fillStyle = "#040507";
  ctx.fillRect(0, 0, width, height);

  // Radial ambient gradient flare matching theme & lighting glow
  const bgGrad = ctx.createRadialGradient(
    width * 0.24,
    height * 0.5,
    40,
    width * 0.24,
    height * 0.5,
    780 + (isLive ? kickPulse * 160 * tempoScale : 0) + cyberGlowFactor * 200,
  );
  bgGrad.addColorStop(0, lightsOn ? `${presetAccent}${Math.round(14 + cyberGlowFactor * 26).toString(16).padStart(2, "0")}` : palette.bgRgba);
  bgGrad.addColorStop(1, "transparent");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle 32px technical blueprint grid
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  const gridSize = 48;
  ctx.beginPath();
  for (let x = 0; x < width; x += gridSize) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
  }
  for (let y = 0; y < height; y += gridSize) {
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
  }
  ctx.stroke();

  // Disco Club & LED Light Tron Environment (Sweeping Truss Beams + Tron Horizon Grid + Bokeh)
  if (discoActive && lightsOn) {
    const beamSweep = Math.sin(livePhase * Math.PI * 2) * 0.34;
    const beamColors =
      activeLighting.preset === "tron-grid"
        ? ["#00f0ff", "#38bdf8", "#c026d3"]
        : LIGHTING_PRESET_INFO[activeLighting.preset].colors;

    // Sweeping upper truss club spotlights
    const beamOrigins = [width * 0.16, width * 0.5, width * 0.84];
    beamOrigins.forEach((bx, bIdx) => {
      const col = beamColors[bIdx % beamColors.length];
      const angle = Math.PI / 2 + (bIdx - 1) * 0.24 + beamSweep * (bIdx % 2 === 0 ? 1 : -1);
      const len = height * 1.1;
      const spread = 0.11 + beat1Kick * 0.05;

      ctx.save();
      ctx.globalAlpha = (0.06 + beat2Groove * 0.09) * lightIntensity * (0.4 + cyberGlowFactor * 0.6);
      const grad = ctx.createLinearGradient(bx, 0, bx + Math.cos(angle) * len, Math.sin(angle) * len);
      grad.addColorStop(0, col);
      grad.addColorStop(0.7, `${col}22`);
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + Math.cos(angle - spread) * len, Math.sin(angle - spread) * len);
      ctx.lineTo(bx + Math.cos(angle + spread) * len, Math.sin(angle + spread) * len);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });

    // Tron 3D Perspective Floor Grid across lower backdrop
    const tronHorizonY = height * 0.72;
    const tronFloorH = height - tronHorizonY;
    const tronColor = activeLighting.preset === "rack-amber" ? "#ff9900" : "#00f0ff";
    ctx.save();
    ctx.strokeStyle = tronColor;
    ctx.globalAlpha = (0.14 + beat1Kick * 0.18) * lightIntensity;
    ctx.lineWidth = 1.25;
    const vanishX = width * 0.5;
    for (let i = -14; i <= 14; i++) {
      ctx.beginPath();
      ctx.moveTo(vanishX + i * 44, tronHorizonY);
      ctx.lineTo(vanishX + i * 210, height);
      ctx.stroke();
    }
    const scrollFrac = ((nowMs * 0.0014 * tempoScale) % 1);
    for (let r = 0; r < 6; r++) {
      const t = Math.pow((r + scrollFrac) / 6, 1.85);
      const y = tronHorizonY + t * tronFloorH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();

    // Floating mirror-ball / club laser dust bokeh reacting to Layer 3 shimmer beat
    ctx.save();
    for (let d = 0; d < 28; d++) {
      const dx = ((d * 271 + nowMs * (0.018 + (d % 4) * 0.008)) % (width + 80)) - 40;
      const dy = ((d * 149 + Math.sin(nowMs * 0.001 + d) * 35) % (height * 0.85)) + 30;
      const col = beamColors[d % beamColors.length];
      ctx.fillStyle = col;
      ctx.globalAlpha = (0.15 + beat3Shimmer * 0.45) * lightIntensity;
      ctx.beginPath();
      ctx.arc(dx, dy, 1.8 + (d % 3) * 0.9 + beat3Shimmer * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Modern Sleek Studio RGB Light Rails along top & bottom edges (controlled by Lighting Controller)
  if (lightsOn) {
    const bladeCount = 32;
    const marginX = 88;
    const railWidth = width - marginX * 2;
    const slotW = railWidth / bladeCount;
    const bladeW = Math.max(18, slotW * 0.74);
    const bladeH = 7;
    const chasePhase = isLive && bpm ? Math.floor(beatPhase * 4) : Math.floor(nowMs / (140 / tempoScale));

    for (const railY of [18, height - 25]) {
      ctx.save();
      ctx.fillStyle = "rgba(9, 12, 16, 0.92)";
      ctx.strokeStyle = "rgba(51, 65, 85, 0.7)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(marginX - 10, railY - 4, railWidth + 20, bladeH + 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      for (let i = 0; i < bladeCount; i++) {
        const bx = marginX + i * slotW + (slotW - bladeW) / 2;
        const bandNorm = i / (bladeCount - 1);
        const bandVal = isLive
          ? sampleBandEnergy(freqBins, bandNorm, bassLevel, midLevel, kickPulse, beatPhase, tempoScale)
          : 0.25 + 0.2 * Math.sin(nowMs * 0.004 + i * 0.42);
        const isChaseOn = (i + chasePhase) % 4 === 0;
        const rawIntensity = isLive
          ? Math.min(1, 0.22 + bandVal * 0.72 + kickPulse * 0.34 + (isChaseOn ? 0.14 : 0))
          : isChaseOn
          ? 0.62
          : 0.24;
        const alpha = Math.max(0.08, Math.min(1, rawIntensity * (0.28 + lightIntensity * 0.85)));
        const bladeColor = resolveLightingBarColor(
          activeLighting.preset,
          i,
          bladeCount,
          nowMs * 0.025,
          60,
        );

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.shadowColor = bladeColor;
        ctx.shadowBlur = cyberGlowFactor * (isLive ? 14 + bassLevel * 18 + kickPulse * 24 * tempoScale : 12);
        ctx.fillStyle = bladeColor;
        ctx.beginPath();
        ctx.roundRect(bx, railY, bladeW, bladeH, 2);
        ctx.fill();

        // Frosted diffuser specular core
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
        ctx.globalAlpha = alpha * 0.55;
        ctx.beginPath();
        ctx.roundRect(bx + 3, railY + 1.5, Math.max(4, bladeW - 6), 1.8, 1);
        ctx.fill();
        ctx.restore();
      }
    }

    // Left & Right Vertical Chasing LED Rails to complete the 4-edge illuminated capture frame
    const vBladeCount = 18;
    const marginY = 76;
    const railHeight = height - marginY * 2;
    const slotH = railHeight / vBladeCount;
    const vBladeH = Math.max(16, slotH * 0.72);
    const vBladeW = 6;
    for (const railX of [16, width - 22]) {
      ctx.save();
      ctx.fillStyle = "rgba(9, 12, 16, 0.9)";
      ctx.strokeStyle = "rgba(51, 65, 85, 0.65)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(railX - 3, marginY - 8, vBladeW + 6, railHeight + 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      for (let i = 0; i < vBladeCount; i++) {
        const by = marginY + i * slotH + (slotH - vBladeH) / 2;
        const idxNorm = railX < width / 2 ? vBladeCount - 1 - i : i;
        const bandVal = isLive
          ? sampleBandEnergy(freqBins, idxNorm / (vBladeCount - 1), bassLevel, midLevel, kickPulse, beatPhase, tempoScale)
          : 0.25 + 0.2 * Math.sin(nowMs * 0.004 + idxNorm * 0.5);
        const isChaseOn = (idxNorm + chasePhase) % 4 === 0;
        const rawIntensity = isLive
          ? Math.min(1, 0.2 + bandVal * 0.75 + kickPulse * 0.3 + (isChaseOn ? 0.16 : 0))
          : isChaseOn
          ? 0.58
          : 0.22;
        const alpha = Math.max(0.08, Math.min(1, rawIntensity * (0.28 + lightIntensity * 0.82)));
        const bladeColor = resolveLightingBarColor(
          activeLighting.preset,
          idxNorm,
          vBladeCount,
          nowMs * 0.03,
          60,
        );

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.shadowColor = bladeColor;
        ctx.shadowBlur = cyberGlowFactor * (isLive ? 12 + bassLevel * 16 + kickPulse * 20 : 10);
        ctx.fillStyle = bladeColor;
        ctx.beginPath();
        ctx.roundRect(railX, by, vBladeW, vBladeH, 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
        ctx.globalAlpha = alpha * 0.5;
        ctx.beginPath();
        ctx.roundRect(railX + 1.5, by + 3, 1.5, Math.max(4, vBladeH - 6), 1);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // Corner HUD brackets
  const bracketSize = 32;
  const margin = 28;
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 3;

  // Top Left
  ctx.beginPath();
  ctx.moveTo(margin, margin + bracketSize);
  ctx.lineTo(margin, margin);
  ctx.lineTo(margin + bracketSize, margin);
  ctx.stroke();

  // Top Right
  ctx.beginPath();
  ctx.moveTo(width - margin - bracketSize, margin);
  ctx.lineTo(width - margin, margin);
  ctx.lineTo(width - margin, margin + bracketSize);
  ctx.stroke();

  // Bottom Left
  ctx.beginPath();
  ctx.moveTo(margin, height - margin - bracketSize);
  ctx.lineTo(margin, height - margin);
  ctx.lineTo(margin + bracketSize, height - margin);
  ctx.stroke();

  // Bottom Right
  ctx.beginPath();
  ctx.moveTo(width - margin - bracketSize, height - margin);
  ctx.lineTo(width - margin, height - margin);
  ctx.lineTo(width - margin, height - margin - bracketSize);
  ctx.stroke();

  // 2. Beat-Synced Rotating Vinyl Disc (speaker-cone beat pump + slow rotation) + 3-Layer Beat Mirror Orbit Ring
  const vinylCx = 460;
  const vinylCy = height / 2;
  const vinylRadius = 232;
  const beatGroove = isLive ? Math.pow(Math.max(0, Math.sin(livePhase * Math.PI * 2)), 2) : 0;
  const kickScale = isLive
    ? 1 + beat1Kick * 0.095 + beatGroove * 0.024 + bassLevel * 0.032
    : 1 + 0.018 * Math.pow(Math.max(0, Math.cos(livePhase * Math.PI * 2)), 2);

  // Full-stage wave travels in absolute canvas coordinates. Paint before the
  // vinyl/HUD so that cover art, text and the existing effects stay legible.
  if (specCfg.longRangeWaves && visualizerEnabled && specCfg.layerBeats.bass && isLive) {
    let history = waveHistory.get(ctx);
    if (!history) {
      history = createLongRangeWaveState();
      waveHistory.set(ctx, history);
    }
    const rings = updateLongRangeWaves(history, {
      enabled: true,
      nowMs: frameTimeMs ?? nowMs,
      isBeat: beatHit,
      intensity: kickPulse,
      width,
      height,
      centerX: vinylCx,
      centerY: vinylCy,
      startRadius: vinylRadius + 30,
      reach: specCfg.waveReach,
      decaySeconds: specCfg.waveDecaySeconds,
    });
    drawLongRangeWaves(ctx, rings, vinylCx, vinylCy, lightsOn ? presetAccent : palette.primary);
  } else {
    // A pause, hidden/static visualizer, disabled kick layer or effect clears
    // pending rings rather than leaking a previous recording into the next.
    waveHistory.delete(ctx);
  }

  ctx.save();
  ctx.translate(vinylCx, vinylCy);
  ctx.scale(kickScale, kickScale);

  // 3-Layer Beat Shockwave Halos around Vinyl (Kick, Groove, Shimmer)
  if (specCfg.layerBeats.bass && beat1Kick > 0.08) {
    ctx.save();
    ctx.strokeStyle = lightsOn ? presetAccent : palette.primary;
    ctx.globalAlpha = Math.min(0.75, beat1Kick * 0.78);
    ctx.lineWidth = (2.5 + beat1Kick * 4.8) * Math.max(0.6, specCfg.thickness * 0.85);
    ctx.beginPath();
    ctx.arc(0, 0, vinylRadius + 30 + beat1Kick * 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (specCfg.layerBeats.high && beat3Shimmer > 0.14) {
    ctx.save();
    ctx.strokeStyle = palette.secondary;
    ctx.setLineDash([8, 12]);
    ctx.globalAlpha = Math.min(0.55, beat3Shimmer * 0.6);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, vinylRadius + 106 + beat3Shimmer * 42, livePhase * Math.PI, livePhase * Math.PI + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Revolving 96-Band 3-Layer Beat-Assigned Equal Mirror Ring around the Rotating Desk (CLOCKWISE, opposite the disc)
  if (visualizerEnabled) {
    const radialBars = 96;
    const baseRingR = vinylRadius + 82;
    const barOrbitAngle = nowMs * 0.00054 * tempoScale + livePhase * 0.18;
    const radialSmooth = getBarSmooth("disc-radial", radialBars);
    const radialPeaks = getBarSmooth("disc-radial-peaks", radialBars);

    // Anchor orbit ring + equal mirror reference rings
    ctx.save();
    ctx.strokeStyle = lightsOn ? presetAccent : isLive ? palette.primary : palette.grid;
    ctx.globalAlpha = isLive ? 0.5 + beat1Kick * 0.35 : 0.3;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, baseRingR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
    ctx.setLineDash([4, 8]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, baseRingR + 90, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const innerWavePts: Array<{ x: number; y: number }> = [];
    const outerWavePts: Array<{ x: number; y: number }> = [];
    const strokeThick = Math.max(1.4, Math.min(6.4, 3.4 * specCfg.thickness));
    const discLineCap = specCfg.shape === "rounded" ? "round" : "butt";

    for (let i = 0; i < radialBars; i++) {
      const angle = barOrbitAngle + (i / radialBars) * Math.PI * 2 - Math.PI / 2;
      // 3D-Tunnel horizontal symmetry: mirror frequency bands symmetrically around both halves
      const halfCount = radialBars / 2;
      const idxInHalf = i < halfCount ? i : radialBars - 1 - i;
      const norm = idxInHalf / (halfCount - 1);

      const rawFreq = isLive
        ? sampleBandEnergy(freqBins, norm, bassLevel, midLevel, kickPulse, beatPhase, tempoScale)
        : 0.24 + 0.16 * Math.sin(nowMs * 0.0032 + i * 0.28) + 0.08 * Math.cos(nowMs * 0.0052 - i * 0.18);

      // Assign each frequency band zone to its dedicated beat layer (Bass Kick / Mid Groove / Highs Shimmer)
      const layerMod =
        norm < 0.32
          ? (specCfg.layerBeats.bass ? 0.72 + beat1Kick * 0.42 : 0.3)
          : norm < 0.68
          ? (specCfg.layerBeats.mid ? 0.74 + beat2Groove * 0.38 : 0.3)
          : (specCfg.layerBeats.high ? 0.74 + beat3Shimmer * 0.42 : 0.3);
      const rawEnergy = Math.min(1, rawFreq * layerMod);

      const fallRate = 0.72 + norm * 0.1;
      radialSmooth[i] =
        rawEnergy > radialSmooth[i]
          ? radialSmooth[i] + (rawEnergy - radialSmooth[i]) * 0.78
          : radialSmooth[i] * fallRate;
      const energy = radialSmooth[i];
      radialPeaks[i] = energy >= radialPeaks[i] ? energy : Math.max(energy, radialPeaks[i] - 0.011);

      // Equal Mirror Style on both sides of the orbital ring (expanded throw)
      const throwAmp = 62 + beat1Kick * 22 * tempoScale;
      const equalExtent = 10 + energy * throwAmp;
      const peakReach = 10 + radialPeaks[i] * throwAmp + 7;
      const peakOutR = baseRingR + peakReach;
      const peakInR = baseRingR - peakReach;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const xIn = cosA * (baseRingR - equalExtent);
      const yIn = sinA * (baseRingR - equalExtent);
      const xOut = cosA * (baseRingR + equalExtent);
      const yOut = sinA * (baseRingR + equalExtent);

      innerWavePts.push({ x: xIn, y: yIn });
      outerWavePts.push({ x: xOut, y: yOut });

      const barColor = lightsOn
        ? resolveLightingBarColor(activeLighting.preset, i, radialBars, nowMs * 0.03 * tempoScale, isLive ? 62 : 52)
        : `hsl(${((i / radialBars) * 320 + nowMs * 0.03 * tempoScale) % 360}, 95%, ${isLive ? 62 : 52}%)`;

      ctx.save();
      ctx.strokeStyle = barColor;
      ctx.fillStyle = barColor;
      ctx.globalAlpha = isLive ? Math.min(1, 0.78 + energy * 0.22) : 0.65;
      if (cyberGlowFactor > 0.05 && energy > 0.3) {
        ctx.shadowColor = barColor;
        ctx.shadowBlur = cyberGlowFactor * (6 + energy * 14 + beat1Kick * 10);
      }

      if (specCfg.shape === "led-blocks") {
        const segs = 4;
        const segStep = equalExtent / segs;
        ctx.lineWidth = strokeThick;
        ctx.lineCap = "butt";
        for (let s = 0; s < segs; s++) {
          const rStart = s * segStep + 1.5;
          const rEnd = (s + 1) * segStep - 1.5;
          if (rEnd <= rStart) continue;
          // Outward + Inward equal LED blocks
          ctx.beginPath();
          ctx.moveTo(cosA * (baseRingR + rStart), sinA * (baseRingR + rStart));
          ctx.lineTo(cosA * (baseRingR + rEnd), sinA * (baseRingR + rEnd));
          ctx.moveTo(cosA * (baseRingR - rStart), sinA * (baseRingR - rStart));
          ctx.lineTo(cosA * (baseRingR - rEnd), sinA * (baseRingR - rEnd));
          ctx.stroke();
        }
      } else if (specCfg.shape === "neon-lines") {
        ctx.lineWidth = Math.max(1.1, strokeThick * 0.52);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(xIn, yIn);
        ctx.lineTo(xOut, yOut);
        ctx.stroke();
      } else if (specCfg.shape !== "mirror-wave") {
        ctx.lineWidth = strokeThick;
        ctx.lineCap = discLineCap;
        ctx.beginPath();
        ctx.moveTo(xIn, yIn);
        ctx.lineTo(xOut, yOut);
        ctx.stroke();
      }

      // Floating equal mirror peak-hold caps on BOTH inner and outer edges
      ctx.shadowBlur = 0;
      ctx.fillStyle = beat1Kick > 0.45 && isLive ? "#ffffff" : barColor;
      const capR = Math.max(1.4, Math.min(2.6, 1.6 * specCfg.thickness));
      ctx.beginPath();
      ctx.arc(cosA * peakOutR, sinA * peakOutR, capR, 0, Math.PI * 2);
      ctx.arc(cosA * peakInR, sinA * peakInR, capR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Continuous harmonic wave ribbons around the disc (especially bold in mirror-wave shape)
    if (innerWavePts.length > 2) {
      ctx.save();
      ctx.strokeStyle = lightsOn ? presetAccent : palette.accent;
      ctx.globalAlpha = specCfg.shape === "mirror-wave" ? 0.92 : isLive ? 0.35 + beat2Groove * 0.35 : 0.22;
      ctx.lineWidth = specCfg.shape === "mirror-wave" ? Math.max(1.8, 2.5 * specCfg.thickness) : 1.25;
      for (const pts of [innerWavePts, outerWavePts]) {
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = "butt";
  }

  // Vinyl outer shadow scaled by cyberpunk glow & bass
  ctx.shadowColor = lightsOn ? presetAccent : palette.glow;
  ctx.shadowBlur = (0.35 + cyberGlowFactor * 0.9) * (isLive ? 35 + bassLevel * 25 + kickPulse * 34 : 18);

  // Outer edge rim
  ctx.beginPath();
  ctx.arc(0, 0, vinylRadius, 0, Math.PI * 2);
  ctx.fillStyle = "#0c0d12";
  ctx.fill();
  ctx.shadowBlur = 0;

  // Thin outer theme accent rim highlight (pulses on beat)
  ctx.strokeStyle = isLive && kickPulse > 0.45 ? palette.accent : palette.primary;
  ctx.lineWidth = isLive ? 2 + kickPulse * 2 : 2;
  ctx.stroke();

  // Rotate vinyl disc (counter-rotating opposite the outer bars + subtle beat nudge)
  const beatTwist = isLive ? Math.sin(beatPhase * Math.PI * 2) * (0.012 + kickPulse * 0.022) : 0;
  ctx.rotate(vinylAngle + beatTwist);

  // Dark vinyl disc body
  ctx.beginPath();
  ctx.arc(0, 0, vinylRadius - 4, 0, Math.PI * 2);
  ctx.fillStyle = "#11141c";
  ctx.fill();

  // Turntable beat-synced strobe dots around platter edge (makes counter-rotation crystal clear)
  const strobeCount = 36;
  const strobeR = vinylRadius - 10;
  for (let s = 0; s < strobeCount; s++) {
    const sa = (s / strobeCount) * Math.PI * 2;
    const isBeatStrobe = isLive && (s + Math.floor(beatPhase * 4)) % 3 === 0;
    ctx.fillStyle = isBeatStrobe && kickPulse > 0.3 ? palette.accent : palette.primary;
    ctx.globalAlpha = isLive ? (isBeatStrobe ? 0.95 : 0.35 + kickPulse * 0.35) : 0.35;
    ctx.beginPath();
    ctx.arc(Math.cos(sa) * strobeR, Math.sin(sa) * strobeR, isBeatStrobe && kickPulse > 0.35 ? 3.2 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Microgrooves (concentric subtle rings)
  ctx.lineWidth = 1;
  const grooveStart = 145;
  const grooveEnd = vinylRadius - 18;
  for (let r = grooveStart; r < grooveEnd; r += 6) {
    ctx.strokeStyle = r % 18 === 0 ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.02)";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Realistic vinyl light reflections
  const sheenGrad1 = ctx.createLinearGradient(-vinylRadius, -vinylRadius, vinylRadius, vinylRadius);
  sheenGrad1.addColorStop(0, "rgba(255, 255, 255, 0.08)");
  sheenGrad1.addColorStop(0.5, "transparent");
  sheenGrad1.addColorStop(1, "rgba(255, 255, 255, 0.08)");
  ctx.fillStyle = sheenGrad1;
  ctx.beginPath();
  ctx.arc(0, 0, vinylRadius - 8, 0, Math.PI * 2);
  ctx.fill();

  // Center Vinyl Label / Album Artwork / Selected OutLawZ Badge
  // artworkFillR = full disc area; labelRadius = fallback badge ring (no artwork)
  const artworkFillR = vinylRadius - 10; // fill entire disc when artwork is present
  const labelRadius  = 130;              // used only for no-artwork badge & spindle ring

  const activeCenterImg =
    artworkImage && artworkImage.complete && artworkImage.naturalWidth > 0
      ? artworkImage
      : badgeImage && badgeImage.complete && badgeImage.naturalWidth > 0
      ? badgeImage
      : null;

  if (activeCenterImg) {
    // Artwork fills the whole disc — clip to full vinyl circle, draw image, add vignette
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, artworkFillR, 0, Math.PI * 2);
    ctx.clip();

    ctx.drawImage(activeCenterImg, -artworkFillR, -artworkFillR, artworkFillR * 2, artworkFillR * 2);

    // Grooves still visible at the edge — dark vignette ring
    const artVignette = ctx.createRadialGradient(0, 0, artworkFillR * 0.62, 0, 0, artworkFillR);
    artVignette.addColorStop(0, "transparent");
    artVignette.addColorStop(0.72, "rgba(0,0,0,0.18)");
    artVignette.addColorStop(1, "rgba(0,0,0,0.72)");
    ctx.fillStyle = artVignette;
    ctx.fillRect(-artworkFillR, -artworkFillR, artworkFillR * 2, artworkFillR * 2);

    ctx.restore();
  } else {
    // No artwork — draw the classic label badge in the inner zone only
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, labelRadius, 0, Math.PI * 2);
    ctx.clip();

    const labelGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, labelRadius);
    labelGrad.addColorStop(0, palette.dark);
    labelGrad.addColorStop(1, "#020406");
    ctx.fillStyle = labelGrad;
    ctx.fillRect(-labelRadius, -labelRadius, labelRadius * 2, labelRadius * 2);

    ctx.strokeStyle = palette.primary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, labelRadius - 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = "bold 22px 'Orbitron', sans-serif";
    ctx.fillStyle = palette.primary;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("OutLawZ™", 0, -32);

    ctx.font = "12px 'Share Tech Mono', monospace";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("BE THE NAME", 0, -10);

    ctx.font = "bold 11px 'Rajdhani', sans-serif";
    ctx.fillStyle = palette.accent;
    ctx.fillText("33⅓ RPM · STEREO", 0, 32);

    ctx.restore();
  }

  // Vinyl Center Spindle Hole & Metallic Ring (always on top of artwork)
  ctx.strokeStyle = palette.primary;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, labelRadius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fillStyle = "#262c38";
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#06080d";
  ctx.fill();

  ctx.restore(); // restore vinyl rotation & translation

  // 3. Right Side: Track Information & Live D3 Visualizer
  const infoLeft = 860;
  const contentWidth = width - infoLeft - 60;

  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  const badgeY = 148;
  ctx.fillStyle = palette.primary;
  ctx.beginPath();
  ctx.arc(infoLeft + 8, badgeY + 12, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = "bold 18px 'Share Tech Mono', monospace";
  ctx.fillStyle = palette.primary;
  ctx.fillText("LIVE BROADCAST", infoLeft + 24, badgeY + 2);

  ctx.font = "18px 'Share Tech Mono', monospace";
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.fillText(`//  ${stationName.toUpperCase()}  //  ${bitrate} KBPS ICECAST`, infoLeft + 200, badgeY + 2);

  // Large Track Title
  const displayTitle = (title || "WAITING FOR METADATA...").trim();
  ctx.font = "bold 46px 'Orbitron', sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = palette.glow;
  ctx.shadowBlur = 15;

  let titleY = badgeY + 45;
  let fitTitle = displayTitle;
  if (ctx.measureText(fitTitle).width > contentWidth) {
    while (fitTitle.length > 10 && ctx.measureText(fitTitle + "...").width > contentWidth) {
      fitTitle = fitTitle.slice(0, -1);
    }
    fitTitle += "...";
  }
  ctx.fillText(fitTitle, infoLeft, titleY);
  ctx.shadowBlur = 0;

  // Artist Name
  const displayArtist = (artist || "MASSIVE RADIO STREAM").trim();
  titleY += 62;
  ctx.font = "bold 32px 'Rajdhani', sans-serif";
  ctx.fillStyle = palette.primary;
  ctx.fillText(displayArtist.toUpperCase(), infoLeft, titleY);

  // Horizontal Tech Divider
  titleY += 48;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(infoLeft, titleY);
  ctx.lineTo(infoLeft + contentWidth, titleY);
  ctx.stroke();

  // 4. Live D3 Audio & Music Lights Visualizer Box
  const vizX = infoLeft;
  const vizY = titleY + 26;
  const vizWidth = contentWidth;
  const vizHeight = 350;

  ctx.fillStyle = "rgba(7, 10, 18, 0.92)";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.rect(vizX, vizY, vizWidth, vizHeight);
  ctx.fill();
  ctx.stroke();

  // Viz Header with Live Detected BPM
  ctx.font = "14px 'Share Tech Mono', monospace";
  ctx.fillStyle = palette.primary;
  const bpmTag = isLive ? (bpm ? `${bpm} BPM` : "TRACKING BPM") : "STANDBY";
  const modeLabel = visualizerEnabled
    ? `D3 SPECTRUM // ${vizMode.toUpperCase()} // ${bpmTag}`
    : "D3 SPECTRUM MATRIX // STATIC LAYOUT";
  ctx.fillText(modeLabel, vizX + 16, vizY + 14);

  ctx.textAlign = "right";
  ctx.fillStyle = kickPulse > 0.45 && isLive ? palette.accent : "rgba(255, 255, 255, 0.65)";
  const confText = bpm ? `LOCK ${Math.round(bpmConfidence * 100)}%` : "60Hz–16kHz";
  ctx.fillText(`PEAK: ${opts.peakDb} // KICK SYNC ${Math.round(kickPulse * 100)}% // ${confText}`, vizX + vizWidth - 16, vizY + 14);
  ctx.textAlign = "left";

  const innerVizX = vizX + 16;
  const innerVizY = vizY + 42;
  const innerVizW = vizWidth - 32;
  const innerVizH = vizHeight - 76;

  // D3 reference grid lines
  const yGridScale = d3.scaleLinear().domain([0, 100]).range([innerVizY + innerVizH, innerVizY]);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  for (const tick of [25, 50, 75]) {
    const gy = yGridScale(tick);
    ctx.beginPath();
    ctx.moveTo(innerVizX, gy);
    ctx.lineTo(innerVizX + innerVizW, gy);
    ctx.stroke();
  }

  if (!visualizerEnabled) {
    const centerY = innerVizY + innerVizH / 2;
    ctx.strokeStyle = palette.primary;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerVizX, centerY);
    ctx.lineTo(innerVizX + innerVizW, centerY);
    ctx.stroke();
    ctx.globalAlpha = 1;

    const xTicks = d3.scaleLinear().domain([0, 20]).range([innerVizX, innerVizX + innerVizW]);
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1.5;
    for (let t = 0; t <= 20; t++) {
      const tx = xTicks(t);
      const tickH = t % 5 === 0 ? 18 : 8;
      ctx.beginPath();
      ctx.moveTo(tx, centerY - tickH);
      ctx.lineTo(tx, centerY + tickH);
      ctx.stroke();
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 16px 'Orbitron', sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.fillText("VISUALIZER: STATIC HUD LAYOUT", innerVizX + innerVizW / 2, centerY - 26);
    ctx.font = "12px 'Share Tech Mono', monospace";
    ctx.fillStyle = palette.primary;
    ctx.fillText("CLICK 'TOGGLE VISUALIZER' TO ENGAGE DYNAMIC D3 WAVEFORM", innerVizX + innerVizW / 2, centerY + 26);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
  } else if (isLive) {
    if (vizMode === "spectrum") {
      // 3-Layer Beat-Assigned Equal Mirror Style Spectrum (with Thickness, Shape & 3D-Tunnel Symmetry)
      const barCount = 48;
      const indices = d3.range(barCount);
      const xScale = d3
        .scaleBand<number>()
        .domain(indices)
        .range([innerVizX, innerVizX + innerVizW])
        .paddingInner(0.18);

      const centerY = innerVizY + innerVizH * 0.5;
      const maxHalfH = innerVizH * 0.46;

      const slotW = xScale.step();
      const baseBarW = xScale.bandwidth();
      const barW = Math.max(2, Math.min(slotW * 0.94, baseBarW * specCfg.thickness));
      const barOffset = (baseBarW - barW) / 2;

      const smoothL1 = getBarSmooth("spec-l1-bass", barCount);
      const smoothL2 = getBarSmooth("spec-l2-mid", barCount);
      const smoothL3 = getBarSmooth("spec-l3-high", barCount);
      const peakBuf = getBarSmooth("spec-equal-peaks", barCount);

      // Center equilibrium rail & optional 3D tunnel center radial flare
      if (specCfg.mirrorStyle === "tunnel-center") {
        const tunnelFlare = ctx.createRadialGradient(
          innerVizX + innerVizW / 2,
          centerY,
          4,
          innerVizX + innerVizW / 2,
          centerY,
          150 + beat1Kick * 120,
        );
        tunnelFlare.addColorStop(0, lightsOn ? `${presetAccent}55` : palette.glow);
        tunnelFlare.addColorStop(1, "transparent");
        ctx.fillStyle = tunnelFlare;
        ctx.fillRect(innerVizX, innerVizY, innerVizW, innerVizH);
      }

      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerVizX, centerY);
      ctx.lineTo(innerVizX + innerVizW, centerY);
      ctx.stroke();

      // Kick-sync center glow
      if (beat1Kick > 0.1) {
        ctx.save();
        const glowH = 34 + beat1Kick * 48;
        const centerGlow = ctx.createLinearGradient(0, centerY - glowH, 0, centerY + glowH);
        centerGlow.addColorStop(0, "transparent");
        centerGlow.addColorStop(0.5, lightsOn ? `${presetAccent}44` : palette.glow);
        centerGlow.addColorStop(1, "transparent");
        ctx.globalAlpha = Math.min(0.85, beat1Kick * 0.85);
        ctx.fillStyle = centerGlow;
        ctx.fillRect(innerVizX, centerY - glowH, innerVizW, glowH * 2);
        ctx.restore();
      }

      const topWavePts: Array<{ x: number; y: number }> = [];
      const botWavePts: Array<{ x: number; y: number }> = [];
      const midTopPts: Array<{ x: number; y: number }> = [];
      const midBotPts: Array<{ x: number; y: number }> = [];
      const highTopPts: Array<{ x: number; y: number }> = [];
      const highBotPts: Array<{ x: number; y: number }> = [];

      const drawSymBar = (bx: number, h: number, color: string, alpha: number) => {
        if (h < 2) return;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        if (cyberGlowFactor > 0.1) {
          ctx.shadowColor = color;
          ctx.shadowBlur = cyberGlowFactor * (6 + beat1Kick * 12);
        }

        if (specCfg.shape === "led-blocks") {
          const stepY = 7;
          const blockH = 4.5;
          const blocks = Math.max(1, Math.floor(h / stepY));
          for (let b = 0; b < blocks; b++) {
            const distY = b * stepY + 2;
            ctx.fillRect(bx, centerY - distY - blockH, barW, blockH);
            ctx.fillRect(bx, centerY + distY, barW, blockH);
          }
        } else if (specCfg.shape === "neon-lines") {
          const lw = Math.max(1.5, Math.min(barW, 2.2 * specCfg.thickness));
          const lx = bx + barW / 2;
          ctx.lineWidth = lw;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(lx, centerY - h);
          ctx.lineTo(lx, centerY + h);
          ctx.stroke();
        } else if (specCfg.shape === "rounded") {
          const r = Math.min(barW / 2, 5);
          ctx.beginPath();
          ctx.roundRect(bx, centerY - h, barW, h, [r, r, 0, 0]);
          ctx.roundRect(bx, centerY, barW, h, [0, 0, r, r]);
          ctx.fill();
        } else {
          // Crisp rectangular bars (equal top & bottom)
          ctx.fillRect(bx, centerY - h, barW, h);
          ctx.fillRect(bx, centerY, barW, h);
        }
        ctx.restore();
      };

      const tunnelMargin = 0.08;
      for (const i of indices) {
        const bx = (xScale(i) ?? innerVizX) + barOffset;
        const centerDist = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const normPos = specCfg.mirrorStyle === "tunnel-center" ? centerDist : i / (barCount - 1);
        const tunnelDepthBoost =
          specCfg.mirrorStyle === "tunnel-center" ? 0.56 + (1 - centerDist) * 0.54 + tunnelMargin : 1;

        const baseBand = sampleBandEnergy(freqBins, normPos, bassLevel, midLevel, kickPulse, beatPhase, tempoScale);

        // Layer 1: Sub-Bass Kick Downbeat Layer
        const rawL1 = specCfg.layerBeats.bass
          ? Math.min(0.98, (baseBand * 0.72 + beat1Kick * 0.36 * (1 - normPos * 0.45)) * tunnelDepthBoost)
          : 0;
        smoothL1[i] = rawL1 > smoothL1[i] ? smoothL1[i] + (rawL1 - smoothL1[i]) * 0.8 : smoothL1[i] * 0.8;

        // Layer 2: Midrange Groove Off-Beat Layer
        const rawL2 = specCfg.layerBeats.mid
          ? Math.min(0.92, (baseBand * 0.54 + beat2Groove * 0.34) * tunnelDepthBoost)
          : 0;
        smoothL2[i] = rawL2 > smoothL2[i] ? smoothL2[i] + (rawL2 - smoothL2[i]) * 0.74 : smoothL2[i] * 0.72;

        // Layer 3: Highs Hi-Hat Shimmer Layer
        const rawL3 = specCfg.layerBeats.high
          ? Math.min(0.84, (baseBand * 0.4 + beat3Shimmer * 0.36 * (0.45 + normPos * 0.55)) * tunnelDepthBoost)
          : 0;
        smoothL3[i] = rawL3 > smoothL3[i] ? smoothL3[i] + (rawL3 - smoothL3[i]) * 0.78 : smoothL3[i] * 0.62;

        const e1 = smoothL1[i];
        const e2 = smoothL2[i];
        const e3 = smoothL3[i];
        const maxLayerE = Math.max(e1, e2, e3);
        peakBuf[i] = maxLayerE >= peakBuf[i] ? maxLayerE : Math.max(maxLayerE, peakBuf[i] - 0.013);

        const h1 = e1 * maxHalfH;
        const h2 = e2 * maxHalfH * 0.78;
        const h3 = e3 * maxHalfH * 0.56;

        const cx = bx + barW / 2;
        topWavePts.push({ x: cx, y: centerY - h1 });
        botWavePts.push({ x: cx, y: centerY + h1 });
        midTopPts.push({ x: cx, y: centerY - h2 });
        midBotPts.push({ x: cx, y: centerY + h2 });
        highTopPts.push({ x: cx, y: centerY - h3 });
        highBotPts.push({ x: cx, y: centerY + h3 });

        const c1 = lightsOn
          ? resolveLightingBarColor(activeLighting.preset, i, barCount, nowMs * 0.02, 58)
          : palette.primary;
        const c2 = palette.secondary;
        const c3 = "#ffffff";

        if (specCfg.shape !== "mirror-wave") {
          if (specCfg.layerBeats.bass) drawSymBar(bx, h1, c1, 0.86);
          if (specCfg.layerBeats.mid) drawSymBar(bx, h2, c2, 0.88);
          if (specCfg.layerBeats.high) drawSymBar(bx, h3, c3, 0.78);
        }

        // Equal Mirror Peak-Hold Caps on BOTH sides
        const peakH = Math.max(4, peakBuf[i] * maxHalfH);
        const capColor = beat1Kick > 0.45 ? palette.accent : "#ffffff";
        ctx.fillStyle = capColor;
        ctx.globalAlpha = 0.88;
        ctx.fillRect(bx, Math.max(innerVizY, centerY - peakH - 4), barW, 2.5);
        ctx.fillRect(bx, Math.min(innerVizY + innerVizH - 3, centerY + peakH + 1.5), barW, 2.5);
        ctx.globalAlpha = 1;
      }

      if (specCfg.shape === "mirror-wave") {
        const drawLayerWave = (
          topPts: Array<{ x: number; y: number }>,
          botPts: Array<{ x: number; y: number }>,
          color: string,
          lw: number,
        ) => {
          if (topPts.length < 2) return;
          ctx.save();
          ctx.strokeStyle = color;
          ctx.shadowColor = color;
          ctx.shadowBlur = 12 * cyberGlowFactor + 4;
          ctx.lineWidth = lw;
          for (const pts of [topPts, botPts]) {
            ctx.beginPath();
            pts.forEach((p, idx) => {
              if (idx === 0) ctx.moveTo(p.x, p.y);
              else ctx.lineTo(p.x, p.y);
            });
            ctx.stroke();
          }
          ctx.restore();
        };
        if (specCfg.layerBeats.bass) drawLayerWave(topWavePts, botWavePts, lightsOn ? presetAccent : palette.primary, 2.6 * specCfg.thickness);
        if (specCfg.layerBeats.mid) drawLayerWave(midTopPts, midBotPts, palette.secondary, 2.1 * specCfg.thickness);
        if (specCfg.layerBeats.high) drawLayerWave(highTopPts, highBotPts, "#ffffff", 1.5 * specCfg.thickness);
      }
    } else if (vizMode === "tron-disco") {
      // Advanced LED LIGHT TRON Vision + 3D Perspective Laser Corridor + 3-Layer Beat Equal Mirror Ribs
      const cx = innerVizX + innerVizW / 2;
      const cy = innerVizY + innerVizH / 2;

      // Deep Tron cyan/magenta perspective grid tunnel
      ctx.save();
      ctx.beginPath();
      ctx.rect(innerVizX, innerVizY, innerVizW, innerVizH);
      ctx.clip();

      const tronCyan = "#00f0ff";
      const tronPink = "#e838f5";
      const tronFlare = ctx.createRadialGradient(cx, cy, 4, cx, cy, 175 + beat1Kick * 90);
      tronFlare.addColorStop(0, "#ffffff");
      tronFlare.addColorStop(0.28, tronCyan);
      tronFlare.addColorStop(0.62, `${tronPink}66`);
      tronFlare.addColorStop(1, "transparent");
      ctx.fillStyle = tronFlare;
      ctx.fillRect(innerVizX, innerVizY, innerVizW, innerVizH);

      // Perspective Tron tunnel ribs rushing toward viewer synced to beat
      const scroll = (nowMs * 0.0018 * tempoScale + livePhase * 0.35) % 1;
      for (let g = 0; g < 7; g++) {
        const d = (g + scroll) / 7;
        const scale = Math.pow(d, 1.9);
        const rw = innerVizW * (0.14 + scale * 0.88);
        const rh = innerVizH * (0.14 + scale * 0.88);
        ctx.strokeStyle = g % 2 === 0 ? tronCyan : tronPink;
        ctx.globalAlpha = 0.22 + scale * (0.38 + beat2Groove * 0.3);
        ctx.lineWidth = 1.2 + scale * 1.8 * specCfg.thickness;
        ctx.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh);
      }

      // Corner laser rays
      ctx.strokeStyle = tronCyan;
      ctx.globalAlpha = 0.35 + beat1Kick * 0.35;
      ctx.lineWidth = 1.5;
      for (const [tx, ty] of [
        [innerVizX, innerVizY],
        [innerVizX + innerVizW, innerVizY],
        [innerVizX, innerVizY + innerVizH],
        [innerVizX + innerVizW, innerVizY + innerVizH],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }

      // 3-Layer Beat-Assigned Equal Mirror LED Columns inside the Tron Corridor
      const colsPerSide = 18;
      const smoothTron = getBarSmooth("tron-mirror", colsPerSide);
      const halfW = innerVizW * 0.45;
      const maxBarHalfH = innerVizH * 0.44;

      for (const side of [-1, 1]) {
        for (let c = 0; c < colsPerSide; c++) {
          const depth = c / (colsPerSide - 1); // 0 = center, 1 = outer wall
          const bx = cx + side * (28 + depth * halfW);
          const colW = Math.max(2.5, (4 + depth * 11) * specCfg.thickness);
          const band = sampleBandEnergy(freqBins, depth, bassLevel, midLevel, kickPulse, beatPhase, tempoScale);
          const target = Math.min(0.98, band * (0.68 + beat1Kick * 0.36 + beat2Groove * 0.2));
          smoothTron[c] = target > smoothTron[c] ? smoothTron[c] + (target - smoothTron[c]) * 0.78 : smoothTron[c] * 0.72;

          const h1 = smoothTron[c] * maxBarHalfH * (0.45 + depth * 0.65);
          const h2 = h1 * (0.65 + beat2Groove * 0.25);
          const h3 = h1 * (0.35 + beat3Shimmer * 0.3);

          const col = c % 3 === 0 ? tronCyan : c % 3 === 1 ? tronPink : "#ffe600";
          ctx.shadowColor = col;
          ctx.shadowBlur = 10 * cyberGlowFactor + 4;

          if (specCfg.layerBeats.bass) {
            ctx.globalAlpha = 0.85;
            ctx.fillStyle = col;
            ctx.fillRect(bx - colW / 2, cy - h1, colW, h1 * 2);
          }
          if (specCfg.layerBeats.mid) {
            ctx.globalAlpha = 0.9;
            ctx.fillStyle = tronCyan;
            ctx.fillRect(bx - colW * 0.28, cy - h2, colW * 0.56, h2 * 2);
          }
          if (specCfg.layerBeats.high) {
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(bx - colW / 2, cy - h1 - 3, colW, 2.5);
            ctx.fillRect(bx - colW / 2, cy + h1 + 0.5, colW, 2.5);
            ctx.fillRect(bx - colW * 0.18, cy - h3, colW * 0.36, h3 * 2);
          }
        }
      }

      // Rotating geometric Tron target reticle in center
      ctx.shadowBlur = 14;
      ctx.shadowColor = tronCyan;
      ctx.strokeStyle = "#ffffff";
      ctx.globalAlpha = 0.7 + beat1Kick * 0.3;
      ctx.lineWidth = 2;
      const retR = 26 + beat1Kick * 18;
      ctx.beginPath();
      ctx.arc(cx, cy, retR, nowMs * 0.002, nowMs * 0.002 + Math.PI * 1.4);
      ctx.stroke();

      ctx.restore();
    } else if (vizMode === "oscilloscope") {
      const samples = Array.from(timeDomainBins);
      const xScale = d3
        .scaleLinear()
        .domain([0, Math.max(1, samples.length - 1)])
        .range([innerVizX, innerVizX + innerVizW]);

      const yScale = d3
        .scaleLinear()
        .domain([0, 255])
        .range([innerVizY + innerVizH, innerVizY]);

      const areaGen = d3
        .area<number>()
        .x((_d, i) => xScale(i))
        .y0(innerVizY + innerVizH / 2)
        .y1((d) => yScale(d))
        .curve(d3.curveMonotoneX)
        .context(ctx);

      ctx.save();
      const areaGrad = ctx.createLinearGradient(0, innerVizY, 0, innerVizY + innerVizH);
      areaGrad.addColorStop(0, palette.glow);
      areaGrad.addColorStop(0.5, "rgba(0,0,0,0)");
      areaGrad.addColorStop(1, palette.glow);
      ctx.fillStyle = areaGrad;
      ctx.beginPath();
      areaGen(samples);
      ctx.fill();

      const lineGen = d3
        .line<number>()
        .x((_d, i) => xScale(i))
        .y((d) => yScale(d))
        .curve(d3.curveMonotoneX)
        .context(ctx);

      ctx.lineWidth = 3.5 + kickPulse * 3;
      ctx.strokeStyle = palette.primary;
      ctx.shadowColor = palette.accent;
      ctx.shadowBlur = 14 + kickPulse * 18;
      ctx.beginPath();
      lineGen(samples);
      ctx.stroke();
      ctx.restore();
    } else if (vizMode === "reactor") {
      const rcx = innerVizX + innerVizW / 2;
      const rcy = innerVizY + innerVizH / 2;
      const maxR = Math.min(innerVizW, innerVizH) / 2 - 10;

      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      for (const frac of [0.25, 0.5, 0.75, 1]) {
        ctx.beginPath();
        ctx.arc(rcx, rcy, maxR * frac, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Kick-synced pulsing inner core
      if (kickPulse > 0.05) {
        ctx.save();
        ctx.strokeStyle = palette.accent;
        ctx.globalAlpha = 0.35 + kickPulse * 0.55;
        ctx.lineWidth = 2 + kickPulse * 3;
        ctx.beginPath();
        ctx.arc(rcx, rcy, maxR * (0.18 + kickPulse * 0.22), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const points = 64;
      const radialData = d3
        .range(points)
        .map((i) => sampleBandEnergy(freqBins, (i % 32) / 31, bassLevel, midLevel, kickPulse, beatPhase, tempoScale) * 255);
      const radiusScale = d3.scaleLinear().domain([0, 255]).range([maxR * 0.32, maxR]);
      const angleScale = d3.scaleLinear().domain([0, points]).range([0, Math.PI * 2]);

      const radialLine = d3
        .lineRadial<number>()
        .angle((_d, i) => angleScale(i))
        .radius((d) => radiusScale(d))
        .curve(d3.curveCardinalClosed)
        .context(ctx);

      ctx.save();
      ctx.translate(rcx, rcy);
      ctx.strokeStyle = palette.primary;
      ctx.lineWidth = 3;
      ctx.shadowColor = palette.glow;
      ctx.shadowBlur = 12 + kickPulse * 14;
      ctx.beginPath();
      radialLine(radialData);
      ctx.stroke();

      ctx.strokeStyle = palette.secondary;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      radialLine(radialData.map((v) => v * 0.72));
      ctx.stroke();
      ctx.restore();
    } else if (vizMode === "retro-leds") {
      // Old-Fashioned Glowing Circular LED Dot-Matrix Music Lights locked to BPM & bass/kick
      const cols = 28;
      const rows = 12;
      const colScale = d3
        .scaleBand<number>()
        .domain(d3.range(cols))
        .range([innerVizX, innerVizX + innerVizW])
        .paddingInner(0.22);
      const rowScale = d3
        .scaleBand<number>()
        .domain(d3.range(rows))
        .range([innerVizY + innerVizH, innerVizY])
        .paddingInner(0.24);

      const dotRadius = Math.min(colScale.bandwidth(), rowScale.bandwidth()) * (0.45 + kickPulse * 0.08);

      for (let c = 0; c < cols; c++) {
        const energy = sampleBandEnergy(freqBins, c / (cols - 1), bassLevel, midLevel, kickPulse, beatPhase, tempoScale);
        const litRows = Math.max(1, Math.round(energy * rows));
        const cx = (colScale(c) ?? innerVizX) + colScale.bandwidth() / 2;

        for (let r = 0; r < rows; r++) {
          const cy = (rowScale(r) ?? innerVizY) + rowScale.bandwidth() / 2;
          const isLit = r < litRows;
          const rowFrac = r / (rows - 1);

          let dotColor = "#00f0ff";
          if (rowFrac > 0.78) dotColor = "#ff2a51";
          else if (rowFrac > 0.5) dotColor = "#d946ef";
          else if (rowFrac > 0.25) dotColor = "#ffb01f";

          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, dotRadius, 0, Math.PI * 2);
          if (isLit) {
            ctx.fillStyle = dotColor;
            ctx.shadowColor = dotColor;
            ctx.shadowBlur = 12 + kickPulse * 10;
            ctx.fill();
            // Bright bulb core
            ctx.shadowBlur = 0;
            ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
            ctx.beginPath();
            ctx.arc(cx, cy, dotRadius * 0.35, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
            ctx.fill();
          }
          ctx.restore();
        }
      }
    } else if (vizMode === "horizon-bars") {
      // Glowing Neon Bars on 3D Reflective Perspective Grid Floor with BPM-Synced Sparks
      const horizonY = innerVizY + innerVizH * 0.74;
      const floorH = innerVizY + innerVizH - horizonY;

      // 3D perspective floor grid
      ctx.save();
      ctx.strokeStyle = palette.primary;
      ctx.globalAlpha = 0.28 + kickPulse * 0.35;
      ctx.lineWidth = 1;
      const vanishX = innerVizX + innerVizW / 2;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(vanishX + i * 32, horizonY);
        ctx.lineTo(vanishX + i * 115, innerVizY + innerVizH);
        ctx.stroke();
      }
      for (let r = 1; r <= 4; r++) {
        const y = horizonY + (r / 4) * floorH;
        ctx.beginPath();
        ctx.moveTo(innerVizX, y);
        ctx.lineTo(innerVizX + innerVizW, y);
        ctx.stroke();
      }
      ctx.restore();

      // Tall glowing columns + floor reflections
      const cols = 32;
      const xScale = d3
        .scaleBand<number>()
        .domain(d3.range(cols))
        .range([innerVizX, innerVizX + innerVizW])
        .paddingInner(0.28);
      const maxBarH = horizonY - innerVizY - 8;

      for (let c = 0; c < cols; c++) {
        const energy = sampleBandEnergy(freqBins, c / (cols - 1), bassLevel, midLevel, kickPulse, beatPhase, tempoScale);
        const h = Math.max(8, energy * maxBarH);
        const bx = xScale(c) ?? innerVizX;
        const bw = xScale.bandwidth();
        const by = horizonY - h;

        const barGrad = ctx.createLinearGradient(0, horizonY, 0, by);
        barGrad.addColorStop(0, "#ffffff");
        barGrad.addColorStop(0.25, palette.primary);
        barGrad.addColorStop(1, "#ff2a51");

        ctx.save();
        ctx.shadowColor = palette.primary;
        ctx.shadowBlur = 16 + kickPulse * 14;
        ctx.fillStyle = barGrad;
        ctx.fillRect(bx, by, bw, h);

        // Floor reflection
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 0.25 + kickPulse * 0.2;
        ctx.fillRect(bx, horizonY + 2, bw, Math.min(floorH - 4, h * 0.32));

        // Floating sparks burst upward at BPM tempo speed
        if (energy > 0.42 || kickPulse > 0.45) {
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = "#ffd447";
          const sparkY = by - 8 - ((nowMs * 0.06 * tempoScale + c * 17) % (24 + kickPulse * 18));
          ctx.fillRect(bx + bw * 0.35, Math.max(innerVizY, sparkY), 3, 3);
        }
        ctx.restore();
      }

      // Bright kick-reactive horizon line
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2 + kickPulse * 2;
      ctx.beginPath();
      ctx.moveTo(innerVizX, horizonY);
      ctx.lineTo(innerVizX + innerVizW, horizonY);
      ctx.stroke();
    } else if (vizMode === "disco-tunnel") {
      // 3D Retro Mirrored Multi-Color LED Block Equalizer Tunnel locked to BPM & kick
      const centerX = innerVizX + innerVizW / 2;
      const centerY = innerVizY + innerVizH / 2;
      const colsPerSide = 14;
      const rows = 9;
      const halfW = innerVizW * 0.46;

      // Central light flare expands sharply on kicks
      const flare = ctx.createRadialGradient(centerX, centerY, 4, centerX, centerY, 130 + kickPulse * 95 * tempoScale);
      flare.addColorStop(0, "#ffffff");
      flare.addColorStop(0.35, palette.primary);
      flare.addColorStop(1, "transparent");
      ctx.fillStyle = flare;
      ctx.fillRect(innerVizX, innerVizY, innerVizW, innerVizH);

      for (const side of [-1, 1]) {
        for (let c = 0; c < colsPerSide; c++) {
          const depth = c / (colsPerSide - 1); // 0 = near outer edge, 1 = near center vanishing point
          const colX = centerX + side * (36 + (1 - depth) * halfW);
          const colW = Math.max(6, (1 - depth * 0.65) * 18);
          const colHalfH = (1 - depth * 0.62) * (innerVizH * 0.46);
          const energy = sampleBandEnergy(freqBins, depth, bassLevel, midLevel, kickPulse, beatPhase, tempoScale);
          const activeBlocks = Math.max(1, Math.round(energy * rows));
          const colColor = RETRO_BULB_PALETTE[(c + (side > 0 ? 2 : 0)) % RETRO_BULB_PALETTE.length];

          for (let r = 0; r < rows; r++) {
            const lit = r < activeBlocks;
            const blockH = Math.max(3, (colHalfH / rows) * 0.72);
            const stepY = (r + 0.5) * (colHalfH / rows);

            ctx.fillStyle = lit ? colColor : "rgba(255, 255, 255, 0.06)";
            if (lit) {
              ctx.shadowColor = colColor;
              ctx.shadowBlur = 8 + kickPulse * 10;
            } else {
              ctx.shadowBlur = 0;
            }
            // Symmetric top + bottom equalizer blocks
            ctx.fillRect(colX - colW / 2, centerY - stepY - blockH / 2, colW, blockH);
            ctx.fillRect(colX - colW / 2, centerY + stepY - blockH / 2, colW, blockH);
          }
          ctx.shadowBlur = 0;
        }
      }
    } else if (vizMode === "neon-mandala") {
      // Mirrored glowing neon flower petals + rainbow lightning filaments + turbine core
      const rcx = innerVizX + innerVizW / 2;
      const rcy = innerVizY + innerVizH / 2;
      const maxR = Math.min(innerVizW, innerVizH) * 0.48;
      const petals = 8;
      const smoothMandala = getBarSmooth("mandala", 16);

      for (let i = 0; i < 16; i++) {
        const raw = sampleBandEnergy(freqBins, i / 15, bassLevel, midLevel, kickPulse, beatPhase, tempoScale);
        smoothMandala[i] = raw > smoothMandala[i]
          ? smoothMandala[i] + (raw - smoothMandala[i]) * 0.72
          : smoothMandala[i] * 0.76;
      }

      ctx.save();
      ctx.translate(rcx, rcy);
      const slowSpin = nowMs * 0.00045 * tempoScale;

      // Outer glowing symmetric petals
      for (let p = 0; p < petals; p++) {
        const baseAngle = slowSpin + (p / petals) * Math.PI * 2;
        const bEnergy = smoothMandala[p % 8];
        const mEnergy = smoothMandala[8 + (p % 8)];
        const innerR = maxR * (0.44 + kickPulse * 0.08);
        const outerR = maxR * (0.72 + bEnergy * 0.28 + kickPulse * 0.14);
        const spread = 0.26 + mEnergy * 0.1;

        for (const half of [-1, 1]) {
          const neonColor = half < 0 ? "#ff4b6e" : "#38bdf8";
          ctx.save();
          ctx.strokeStyle = neonColor;
          ctx.shadowColor = neonColor;
          ctx.shadowBlur = 16 + kickPulse * 14;
          ctx.lineWidth = 3 + bEnergy * 2.5;
          ctx.beginPath();
          const a0 = baseAngle;
          const a1 = baseAngle + half * spread * 0.55;
          const a2 = baseAngle + half * spread;
          ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
          ctx.quadraticCurveTo(
            Math.cos(a2) * (innerR + (outerR - innerR) * 0.55),
            Math.sin(a2) * (innerR + (outerR - innerR) * 0.55),
            Math.cos(a1) * outerR,
            Math.sin(a1) * outerR,
          );
          ctx.lineTo(Math.cos(a0) * (outerR * 0.94), Math.sin(a0) * (outerR * 0.94));
          ctx.stroke();
          ctx.restore();
        }
      }

      // Inner neon squiggle lightning filaments
      const filamentColors = ["#ff4b6e", "#ffb01f", "#ffe600", "#39ff14", "#38bdf8", "#d946ef"];
      for (let f = 0; f < filamentColors.length; f++) {
        const fAngle = -slowSpin * 1.4 + (f / filamentColors.length) * Math.PI * 2;
        const fColor = filamentColors[f];
        ctx.save();
        ctx.rotate(fAngle);
        ctx.strokeStyle = fColor;
        ctx.shadowColor = fColor;
        ctx.shadowBlur = 12 + kickPulse * 10;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        const segs = 10;
        for (let s = 0; s <= segs; s++) {
          const frac = s / segs;
          const r = maxR * (0.22 + frac * 0.24);
          const td = ((timeDomainBins[(f * 20 + s * 3) % timeDomainBins.length] || 128) - 128) / 128;
          const wobble = td * (12 + bassLevel * 18);
          const px = r;
          const py = wobble;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Glowing reactor center core
      const coreR = maxR * (0.17 + kickPulse * 0.05);
      const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, coreR * 1.6);
      coreGrad.addColorStop(0, "#ffffff");
      coreGrad.addColorStop(0.45, palette.accent);
      coreGrad.addColorStop(1, "transparent");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, coreR * 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, coreR, 0, Math.PI * 2);
      ctx.stroke();

      const blades = 12;
      for (let b = 0; b < blades; b++) {
        const ba = slowSpin * 3 + (b / blades) * Math.PI * 2;
        ctx.strokeStyle = b % 2 === 0 ? "#ffe600" : "#39ff14";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ba) * (coreR * 0.45), Math.sin(ba) * (coreR * 0.45));
        ctx.lineTo(Math.cos(ba) * (coreR * 0.92), Math.sin(ba) * (coreR * 0.92));
        ctx.stroke();
      }
      ctx.restore();
    } else if (vizMode === "vinyl-orbit") {
      // Concentric vinyl telemetry rings + glowing radial spoke needles + segmented outer arcs
      const rcx = innerVizX + innerVizW / 2;
      const rcy = innerVizY + innerVizH / 2;
      const maxR = Math.min(innerVizW, innerVizH) * 0.48;
      const spokeCount = 56;
      const smoothOrbit = getBarSmooth("orbit", spokeCount);

      ctx.save();
      ctx.translate(rcx, rcy);

      // Outer segmented arc rings (Orange/Amber, Ice Cyan, Crimson-Coral)
      const arcConfigs = [
        { start: -Math.PI * 0.92, end: -Math.PI * 0.12, color: "#f97316" },
        { start: -Math.PI * 0.05, end: Math.PI * 0.65, color: "#93c5fd" },
        { start: Math.PI * 0.72, end: Math.PI * 1.04, color: "#ff4b6e" },
      ];
      const arcSpin = beatPhase * 0.08 + nowMs * 0.0002;
      arcConfigs.forEach((seg) => {
        ctx.save();
        ctx.strokeStyle = seg.color;
        ctx.shadowColor = seg.color;
        ctx.shadowBlur = 10 + kickPulse * 10;
        ctx.lineWidth = 8 + kickPulse * 3;
        ctx.beginPath();
        ctx.arc(0, 0, maxR * 0.94, seg.start + arcSpin, seg.end + arcSpin);
        ctx.stroke();
        ctx.restore();
      });

      // Dark vinyl platter + concentric frequency rings
      ctx.fillStyle = "rgba(18, 20, 26, 0.95)";
      ctx.beginPath();
      ctx.arc(0, 0, maxR * 0.84, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      for (const ringFrac of [0.36, 0.48, 0.6, 0.72, 0.84]) {
        ctx.beginPath();
        ctx.arc(0, 0, maxR * ringFrac, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Radial frequency spoke needles + glowing tip nodes
      const innerSpokeR = maxR * 0.28;
      const outerSpokeMax = maxR * 0.82;
      for (let i = 0; i < spokeCount; i++) {
        const norm = (i % (spokeCount / 2)) / (spokeCount / 2);
        const raw = sampleBandEnergy(freqBins, norm, bassLevel, midLevel, kickPulse, beatPhase, tempoScale);
        smoothOrbit[i] = raw > smoothOrbit[i]
          ? smoothOrbit[i] + (raw - smoothOrbit[i]) * 0.75
          : smoothOrbit[i] * 0.74;

        const angle = (i / spokeCount) * Math.PI * 2 - Math.PI / 2 + nowMs * 0.00018;
        const spokeR = innerSpokeR + (outerSpokeMax - innerSpokeR) * (0.14 + smoothOrbit[i] * 0.86);
        const spokeColor =
          smoothOrbit[i] > 0.68 ? "#ffe600" : smoothOrbit[i] > 0.38 ? "#38bdf8" : "rgba(148, 163, 184, 0.45)";

        ctx.strokeStyle = spokeColor;
        ctx.lineWidth = smoothOrbit[i] > 0.45 ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * innerSpokeR, Math.sin(angle) * innerSpokeR);
        ctx.lineTo(Math.cos(angle) * spokeR, Math.sin(angle) * spokeR);
        ctx.stroke();

        ctx.fillStyle = smoothOrbit[i] > 0.55 ? "#ffffff" : spokeColor;
        ctx.beginPath();
        ctx.arc(Math.cos(angle) * spokeR, Math.sin(angle) * spokeR, smoothOrbit[i] > 0.55 ? 2.8 : 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Center coral-red vinyl label + spindle hole
      ctx.fillStyle = "#e11d48";
      ctx.shadowColor = "#e11d48";
      ctx.shadowBlur = 14 + kickPulse * 14;
      ctx.beginPath();
      ctx.arc(0, 0, maxR * (0.23 + kickPulse * 0.025), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, maxR * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (vizMode === "particle-fft") {
      // Symmetrical Cyan/Magenta FFT Spectrum + Laser Waveform + Swirling Stardust Particles
      const cx = innerVizX + innerVizW / 2;
      const fftBaseY = innerVizY + innerVizH * 0.54;
      const waveCenterY = innerVizY + innerVizH * 0.8;

      // Ambient particle vortex reacting to bass & kicks
      const particleCount = 110;
      ctx.save();
      ctx.beginPath();
      ctx.rect(innerVizX, innerVizY, innerVizW, innerVizH);
      ctx.clip();

      for (let p = 0; p < particleCount; p++) {
        const seedA = ((p * 137.5) % 360) * (Math.PI / 180);
        const orbitFrac = ((p * 37) % 100) / 100;
        const speed = (0.25 + orbitFrac * 0.65) * tempoScale;
        const angle = seedA + nowMs * 0.00055 * speed;
        const radialSpread =
          (0.24 + orbitFrac * 0.72) * (Math.min(innerVizW, innerVizH) * 0.62) * (0.85 + bassLevel * 0.25 + kickPulse * 0.22);
        const px = cx + Math.cos(angle) * radialSpread * 1.45;
        const py = fftBaseY + Math.sin(angle) * radialSpread * 0.65;
        const pColor = p % 3 === 0 ? "#00f0ff" : p % 3 === 1 ? "#e838f5" : "#60a5fa";
        const size = 1.4 + (p % 3) * 0.6 + kickPulse * 1.1;

        ctx.fillStyle = pColor;
        ctx.globalAlpha = 0.25 + orbitFrac * 0.45 + kickPulse * 0.2;
        ctx.beginPath();
        ctx.arc(px, py, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Symmetric cyan-to-magenta FFT spectrum bars
      const barCount = 44;
      const smoothFft = getBarSmooth("particle-fft", barCount);
      const xScale = d3
        .scaleBand<number>()
        .domain(d3.range(barCount))
        .range([innerVizX + 12, innerVizX + innerVizW - 12])
        .paddingInner(0.26);
      const bw = xScale.bandwidth();
      const maxBarH = innerVizH * 0.46;

      for (let i = 0; i < barCount; i++) {
        const distFromCenter = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const raw = sampleBandEnergy(freqBins, distFromCenter, bassLevel, midLevel, kickPulse, beatPhase, tempoScale);
        smoothFft[i] = raw > smoothFft[i] ? smoothFft[i] + (raw - smoothFft[i]) * 0.75 : smoothFft[i] * 0.68;

        const envelope = 1 - distFromCenter * 0.45;
        const barH = Math.max(4, smoothFft[i] * maxBarH * envelope);
        const bx = xScale(i) ?? innerVizX;
        const by = fftBaseY - barH;
        const isCenterCyan = distFromCenter < 0.24 || (distFromCenter > 0.48 && distFromCenter < 0.74);
        const barColor = isCenterCyan ? "#00f0ff" : "#e838f5";

        ctx.save();
        ctx.fillStyle = barColor;
        ctx.shadowColor = barColor;
        ctx.shadowBlur = 10 + kickPulse * 10;
        ctx.fillRect(bx, by, bw, barH);
        ctx.restore();
      }

      // Glowing white-cyan oscilloscope ribbon underneath
      const samples = Array.from(timeDomainBins);
      const waveX = d3
        .scaleLinear()
        .domain([0, Math.max(1, samples.length - 1)])
        .range([innerVizX + 12, innerVizX + innerVizW - 12]);
      const waveY = d3
        .scaleLinear()
        .domain([0, 255])
        .range([waveCenterY + innerVizH * 0.16, waveCenterY - innerVizH * 0.16]);

      const waveLine = d3
        .line<number>()
        .x((_d, idx) => waveX(idx))
        .y((d) => waveY(d))
        .curve(d3.curveMonotoneX)
        .context(ctx);

      ctx.save();
      ctx.strokeStyle = "#e0f7ff";
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 14 + kickPulse * 12;
      ctx.lineWidth = 2.6 + kickPulse * 1.4;
      ctx.beginPath();
      waveLine(samples);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Standby: 3-Layer Beat-Assigned Equal Mirror Bars with user Thickness & Shape
    const time = nowMs * 0.0028;
    const barCount = 48;
    const xScale = d3
      .scaleBand<number>()
      .domain(d3.range(barCount))
      .range([innerVizX, innerVizX + innerVizW])
      .paddingInner(0.2);
    const slotW = xScale.step();
    const baseBw = xScale.bandwidth();
    const bw = Math.max(2, Math.min(slotW * 0.94, baseBw * specCfg.thickness));
    const offset = (baseBw - bw) / 2;
    const centerY = innerVizY + innerVizH * 0.5;
    const maxHalfH = innerVizH * 0.44;

    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerVizX, centerY);
    ctx.lineTo(innerVizX + innerVizW, centerY);
    ctx.stroke();

    for (let i = 0; i < barCount; i++) {
      const centerDist = Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
      const posFactor = specCfg.mirrorStyle === "tunnel-center" ? centerDist : i / (barCount - 1);
      const wave = 0.24 + 0.16 * Math.sin(time + posFactor * 7.5) + 0.1 * Math.cos(time * 1.4 - posFactor * 5.2);
      const bx = (xScale(i) ?? innerVizX) + offset;
      const halfH = Math.max(4, wave * maxHalfH * (0.75 + beat1Kick * 0.4));

      ctx.fillStyle = lightsOn ? resolveLightingBarColor(activeLighting.preset, i, barCount, nowMs * 0.02, 54) : palette.primary;
      ctx.globalAlpha = 0.45;
      if (specCfg.shape === "rounded") {
        const r = Math.min(bw / 2, 4);
        ctx.beginPath();
        ctx.roundRect(bx, centerY - halfH, bw, halfH * 2, r);
        ctx.fill();
      } else {
        ctx.fillRect(bx, centerY - halfH, bw, halfH * 2);
      }

      if (specCfg.layerBeats.mid) {
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = palette.secondary;
        ctx.fillRect(bx, centerY - halfH * 0.55, bw, halfH * 1.1);
      }

      ctx.globalAlpha = 0.72;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(bx, centerY - halfH - 3, bw, 2);
      ctx.fillRect(bx, centerY + halfH + 1, bw, 2);
    }
    ctx.globalAlpha = 1;
  }

  // Frequency Axis Scale Labels at bottom of Visualizer Box (60Hz .. 16kHz + MHz carrier)
  const axisY = innerVizY + innerVizH + 10;
  const freqLabels = ["60Hz", "250Hz", "1kHz", "4kHz", "8kHz", "16kHz // 108.0 MHz"];
  const labelScale = d3.scaleLinear().domain([0, freqLabels.length - 1]).range([innerVizX, innerVizX + innerVizW]);
  ctx.font = "11px 'Share Tech Mono', monospace";
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  freqLabels.forEach((lbl, idx) => {
    ctx.textAlign = idx === 0 ? "left" : idx === freqLabels.length - 1 ? "right" : "center";
    ctx.fillText(lbl, labelScale(idx), axisY);
  });
  ctx.textAlign = "left";

  // Cyber CRT Scanline Overlay inside the Visualizer Stage
  ctx.save();
  ctx.beginPath();
  ctx.rect(vizX, vizY, vizWidth, vizHeight);
  ctx.clip();
  ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
  for (let sy = vizY; sy < vizY + vizHeight; sy += 4) {
    ctx.fillRect(vizX, sy, vizWidth, 1.5);
  }
  const sweepY = vizY + ((nowMs * 0.08 * tempoScale) % vizHeight);
  const sweepGrad = ctx.createLinearGradient(0, sweepY - 18, 0, sweepY + 18);
  sweepGrad.addColorStop(0, "transparent");
  sweepGrad.addColorStop(0.5, palette.bgRgba);
  sweepGrad.addColorStop(1, "transparent");
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(vizX, sweepY - 18, vizWidth, 36);
  ctx.restore();

  // 5. Frequency band telemetry meters below visualizer
  const meterY = vizY + vizHeight + 22;
  const meterColW = (contentWidth - 40) / 3;

  const meters = [
    { label: "SUB-BASS (20–120Hz)", val: bassLevel },
    { label: "MIDRANGE (120Hz–4kHz)", val: midLevel },
    { label: "HIGHS / AIR (4–16kHz)", val: trebleLevel },
  ];

  meters.forEach((m, idx) => {
    const mx = infoLeft + idx * (meterColW + 20);
    ctx.font = "13px 'Share Tech Mono', monospace";
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fillText(m.label, mx, meterY);

    ctx.textAlign = "right";
    ctx.fillStyle = palette.primary;
    ctx.fillText(`${Math.round(m.val * 100)}%`, mx + meterColW, meterY);
    ctx.textAlign = "left";

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fillRect(mx, meterY + 18, meterColW, 8);

    ctx.fillStyle = palette.primary;
    ctx.fillRect(mx, meterY + 18, Math.max(4, meterColW * m.val), 8);
  });

  // 6. OutLawZ Bottom Branding & Watermark
  const brandY = height - 66;
  ctx.font = "bold 20px 'Orbitron', sans-serif";
  ctx.fillStyle = palette.primary;
  ctx.fillText("OutLawZ™", margin + 10, brandY);

  ctx.font = "14px 'Share Tech Mono', monospace";
  ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
  ctx.fillText("// BE THE NAME · FULL HD 1080P RECORDING CORE", margin + 140, brandY + 4);

  // 7. Video Recording Live Overlay Indicator (Top Right)
  if (recording) {
    const isFlash = Math.floor(nowMs / 400) % 2 === 0;
    const recBoxW = 280;
    const recBoxH = 46;
    const recX = width - margin - recBoxW;
    const recY = margin + 18;

    ctx.fillStyle = "rgba(25, 4, 8, 0.9)";
    ctx.strokeStyle = "#ff2a51";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(recX, recY, recBoxW, recBoxH);
    ctx.fill();
    ctx.stroke();

    if (isFlash) {
      ctx.fillStyle = "#ff2a51";
      ctx.beginPath();
      ctx.arc(recX + 24, recY + 23, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = "bold 16px 'Orbitron', sans-serif";
    ctx.fillStyle = "#ff2a51";
    ctx.fillText("REC 1080P", recX + 44, recY + 14);

    const totalSec = Math.floor(recordElapsedMs / 1000);
    const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const ss = String(totalSec % 60).padStart(2, "0");
    ctx.font = "bold 15px 'Share Tech Mono', monospace";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`${mm}:${ss}`, recX + 160, recY + 15);

    const mb = (recordBytes / (1024 * 1024)).toFixed(1);
    ctx.font = "12px 'Share Tech Mono', monospace";
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fillText(`${mb} MB`, recX + 225, recY + 16);
  }

  // 8. Beat-Reactive Sparkling Elements, Star Glints & Embers Layer
  if (sparklesEnabled) {
    const sparkColors = lightsOn
      ? [...LIGHTING_PRESET_INFO[activeLighting.preset].colors, palette.accent, "#ffffff"]
      : [palette.primary, palette.accent, palette.secondary, "#ffffff"];
    updateAndDrawSparkles(ctx, {
      nowMs,
      width,
      height,
      vinylCx,
      vinylCy,
      vinylRadius,
      palette,
      sparkColors,
      isLive,
      beat1Kick,
      beat3Shimmer,
      cyberGlowFactor,
      margin,
    });
  }

  // 9. Global Subtle Cyber Scanlines across full 16:9 canvas
  ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
  for (let y = 0; y < height; y += 6) {
    ctx.fillRect(0, y, width, 1);
  }

  ctx.restore();
}
