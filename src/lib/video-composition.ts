import * as d3 from "d3";

/**
 * 1920x1080 Full HD (16:9) Video Composition Engine for YouTube / Video Capture.
 * Uses D3 scales & path generators on HTML5 Canvas 2D to render rotating vinyl disc
 * with radial spectrum halo, live reactive D3 audio visualizers (Spectrum, Laser Wave,
 * Reactor Radar, Retro LED Lights, Horizon Bars, 3D Light Tunnel), old-fashioned
 * music lights bezel, cyber scanline HUD overlay, track typography, and telemetry.
 */

export type BattlestationTheme = "gold" | "cyan" | "purple";
export type VisualizerMode =
  | "spectrum"
  | "oscilloscope"
  | "reactor"
  | "retro-leds"
  | "horizon-bars"
  | "disco-tunnel"
  | "neon-mandala"
  | "vinyl-orbit"
  | "particle-fft";

export type CompositionTheme = {
  primary: string;
  accent: string;
  secondary: string;
  glow: string;
  grid: string;
  dark: string;
  bgRgba: string;
};

export type LightingPreset = "cyber-rgb" | "rack-amber" | "neon-cyan" | "synth-magenta" | "emerald-pulse";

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
    accent: "#06b6d4",
    secondary: "#ff9900",
    glow: "rgba(192, 38, 211, 0.45)",
    grid: "rgba(192, 38, 211, 0.1)",
    dark: "#0a0810",
    bgRgba: "rgba(192, 38, 211, 0.06)",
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
  lightingConfig?: LightingConfig;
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
  bpm?: number | null;
  beatPhase?: number;
  bpmConfidence?: number;
};

/**
 * Per-bar smoothing state — bass bars fall slowly (punchy), treble bars fall fast (crisp).
 * Module-level so the buffer persists across render frames.
 */
const _barSmooth: Map<string, number[]> = new Map();

function getBarSmooth(key: string, count: number): number[] {
  if (!_barSmooth.has(key) || _barSmooth.get(key)!.length !== count) {
    _barSmooth.set(key, new Array(count).fill(0));
  }
  return _barSmooth.get(key)!;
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
    lightingConfig,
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
    bpm = null,
    beatPhase = 0,
    bpmConfidence = 0,
  } = opts;

  const palette = THEME_PALETTES[theme];
  const activeLighting: LightingConfig = lightingConfig ?? {
    ...DEFAULT_LIGHTING_CONFIG,
    enabled: musicLightsEnabled,
  };
  const lightsOn = activeLighting.enabled && musicLightsEnabled;
  const lightIntensity = Math.max(0.1, Math.min(1, activeLighting.intensity));
  const cyberGlowFactor = Math.max(0, Math.min(1, activeLighting.cyberGlow));
  const presetAccent = LIGHTING_PRESET_INFO[activeLighting.preset].swatch;
  const nowMs = Date.now();
  const tempoScale = bpm ? Math.max(0.65, Math.min(1.6, bpm / 120)) : 1;

  // 1. Technical Rack Studio Background (deep slate with subtle cyberpunk aura)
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

  // 2. Beat-Synced Rotating Vinyl Disc (counter-rotating) + Clockwise Revolving Bidirectional Bars
  const vinylCx = 460;
  const vinylCy = height / 2;
  const vinylRadius = 286;
  const beatGroove = isLive ? Math.pow(Math.max(0, Math.sin(beatPhase * Math.PI * 2)), 2) : 0;
  const kickScale = isLive
    ? 1 + kickPulse * 0.044 + beatGroove * 0.014 + bassLevel * 0.012
    : 1 + 0.006 * Math.sin(nowMs * 0.0022);

  ctx.save();
  ctx.translate(vinylCx, vinylCy);
  ctx.scale(kickScale, kickScale);

  // Bass/Kick Shockwave Halo around Vinyl
  if (isLive && kickPulse > 0.08) {
    ctx.save();
    ctx.strokeStyle = palette.primary;
    ctx.globalAlpha = Math.min(0.65, kickPulse * 0.75);
    ctx.lineWidth = 2 + kickPulse * 4;
    ctx.beginPath();
    ctx.arc(0, 0, vinylRadius + 36 + kickPulse * 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Revolving 96-Band Real-Time Audio Spectrum Frequency Bar Analyzer around the Rotating Desk (revolves CLOCKWISE, opposite the disc)
  if (visualizerEnabled) {
    const radialBars = 96;
    const baseRingR = vinylRadius + 30;
    const barOrbitAngle = nowMs * 0.00052 * tempoScale + (isLive ? beatPhase * 0.14 : 0);
    const radialSmooth = getBarSmooth("disc-radial", radialBars);
    const radialPeaks = getBarSmooth("disc-radial-peaks", radialBars);

    // Sleek anchor orbit ring + outer frequency ceiling reference ring
    ctx.save();
    ctx.strokeStyle = lightsOn ? presetAccent : isLive ? palette.primary : palette.grid;
    ctx.globalAlpha = isLive ? 0.42 + kickPulse * 0.35 : 0.26;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, baseRingR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.setLineDash([4, 8]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, baseRingR + 74, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    const innerWavePts: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < radialBars; i++) {
      const angle = barOrbitAngle + (i / radialBars) * Math.PI * 2 - Math.PI / 2;
      // Fold spectrum cleanly across 2 symmetric halves around the ring (sub-bass -> highs -> sub-bass)
      const halfCount = radialBars / 2;
      const idxInHalf = i < halfCount ? i : radialBars - 1 - i;
      const norm = idxInHalf / (halfCount - 1);

      const rawEnergy = isLive
        ? sampleBandEnergy(freqBins, norm, bassLevel, midLevel, kickPulse, beatPhase, tempoScale)
        : 0.22 + 0.16 * Math.sin(nowMs * 0.0032 + i * 0.28) + 0.08 * Math.cos(nowMs * 0.0052 - i * 0.18);

      const fallRate = 0.72 + norm * 0.1;
      radialSmooth[i] =
        rawEnergy > radialSmooth[i]
          ? radialSmooth[i] + (rawEnergy - radialSmooth[i]) * 0.78
          : radialSmooth[i] * fallRate;
      const energy = radialSmooth[i];
      radialPeaks[i] = energy >= radialPeaks[i] ? energy : Math.max(energy, radialPeaks[i] - 0.011);

      // Dual-sided bars pulsing outward and inward dynamically with audio stream
      const outLen = 8 + energy * (74 + (isLive ? kickPulse * 28 * tempoScale : 8));
      const inLen = 6 + energy * (20 + (isLive ? bassLevel * 8 : 0));
      const peakR = baseRingR + 8 + radialPeaks[i] * (74 + (isLive ? kickPulse * 28 * tempoScale : 8)) + 5;

      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const xIn = cosA * (baseRingR - inLen);
      const yIn = sinA * (baseRingR - inLen);
      const xOut = cosA * (baseRingR + outLen);
      const yOut = sinA * (baseRingR + outLen);

      innerWavePts.push({ x: xIn, y: yIn });

      const barColor = lightsOn
        ? resolveLightingBarColor(activeLighting.preset, i, radialBars, nowMs * 0.03 * tempoScale, isLive ? 60 : 52)
        : `hsl(${((i / radialBars) * 320 + nowMs * 0.03 * tempoScale) % 360}, 95%, ${isLive ? 60 : 52}%)`;

      ctx.save();
      ctx.strokeStyle = barColor;
      ctx.globalAlpha = isLive ? Math.min(1, 0.78 + energy * 0.22) : 0.65;
      if (cyberGlowFactor > 0.05 && energy > 0.35) {
        ctx.shadowColor = barColor;
        ctx.shadowBlur = cyberGlowFactor * (6 + energy * 14 + kickPulse * 10);
      }
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(xIn, yIn);
      ctx.lineTo(xOut, yOut);
      ctx.stroke();

      // Floating outer peak-hold cap
      ctx.shadowBlur = 0;
      ctx.fillStyle = kickPulse > 0.45 && isLive ? "#ffffff" : barColor;
      ctx.beginPath();
      ctx.arc(cosA * peakR, sinA * peakR, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle inner harmonic polygon connecting inward bar tips around the desk
    if (innerWavePts.length > 2) {
      ctx.save();
      ctx.strokeStyle = lightsOn ? presetAccent : palette.accent;
      ctx.globalAlpha = isLive ? 0.35 + kickPulse * 0.3 : 0.22;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      innerWavePts.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.stroke();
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
      // Full-range Dual-Sided (Both Sides) D3 Spectrum with Beat-Sync & Clip-Safe Peak Motion
      const barCount = 48;
      const indices = d3.range(barCount);
      const xScale = d3
        .scaleBand<number>()
        .domain(indices)
        .range([innerVizX, innerVizX + innerVizW])
        .paddingInner(0.18);

      const centerY = innerVizY + innerVizH * 0.58;
      const maxUpH = centerY - innerVizY - 8;
      const maxDownH = innerVizY + innerVizH - centerY - 8;

      const colorScale = d3
        .scaleLinear<string>()
        .domain([0, 0.5, 0.85, 1])
        .range([palette.primary, palette.secondary, palette.accent, "#ff2a51"])
        .clamp(true);

      const barW = xScale.bandwidth();
      const smoothBuf = getBarSmooth("spectrum", barCount);
      const peakBuf = getBarSmooth("spectrum-peaks", barCount);

      // Center equilibrium rail
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(innerVizX, centerY);
      ctx.lineTo(innerVizX + innerVizW, centerY);
      ctx.stroke();

      // Kick-sync center glow
      if (kickPulse > 0.08) {
        ctx.save();
        const glowH = 38 + kickPulse * 44;
        const centerGlow = ctx.createLinearGradient(0, centerY - glowH, 0, centerY + glowH * 0.65);
        centerGlow.addColorStop(0, "transparent");
        centerGlow.addColorStop(0.55, palette.glow);
        centerGlow.addColorStop(1, "transparent");
        ctx.globalAlpha = Math.min(0.8, kickPulse * 0.9);
        ctx.fillStyle = centerGlow;
        ctx.fillRect(innerVizX, centerY - glowH, innerVizW, glowH * 1.65);
        ctx.restore();
      }

      for (const i of indices) {
        const normPos = i / (barCount - 1);
        const raw = sampleBandEnergy(freqBins, normPos, bassLevel, midLevel, kickPulse, beatPhase, tempoScale);

        const isBass = normPos < 0.22;
        const isMid = normPos < 0.55;
        const attackCoeff = isBass ? 0.82 : isMid ? 0.72 : 0.65;
        const decayCoeff = isBass ? 0.82 : isMid ? 0.68 : 0.52;

        const prev = smoothBuf[i];
        smoothBuf[i] = raw > prev ? prev + (raw - prev) * attackCoeff : prev * decayCoeff;

        const kickBoost = isBass ? kickPulse * 0.11 * tempoScale : 0;
        const energy = Math.min(0.98, smoothBuf[i] + kickBoost);

        // Falling peak-hold indicator with gravity on both sides
        peakBuf[i] = energy >= peakBuf[i] ? energy : Math.max(energy, peakBuf[i] - 0.012);

        const upH = Math.max(5, energy * maxUpH);
        const downH = Math.max(4, energy * maxDownH);
        const bx = xScale(i) ?? innerVizX;
        const topY = centerY - upH;
        const botY = centerY + downH;
        const peakTopY = Math.max(innerVizY, centerY - Math.max(5, peakBuf[i] * maxUpH) - 4);
        const peakBotY = Math.min(innerVizY + innerVizH - 3, centerY + Math.max(4, peakBuf[i] * maxDownH) + 2);

        // Upper primary bar
        const upGrad = ctx.createLinearGradient(0, centerY, 0, topY);
        if (isBass) {
          upGrad.addColorStop(0, palette.accent);
          upGrad.addColorStop(0.45, palette.primary);
          upGrad.addColorStop(1, colorScale(energy));
        } else {
          upGrad.addColorStop(0, palette.primary);
          upGrad.addColorStop(0.55, palette.secondary);
          upGrad.addColorStop(1, colorScale(energy));
        }
        ctx.fillStyle = upGrad;
        ctx.fillRect(bx, topY, barW, upH);

        // Lower mirrored bar (both sides!)
        const downGrad = ctx.createLinearGradient(0, centerY, 0, botY);
        downGrad.addColorStop(0, palette.primary);
        downGrad.addColorStop(1, colorScale(energy * 0.85));
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = downGrad;
        ctx.fillRect(bx, centerY + 1, barW, downH);

        // Floating peak-hold caps on BOTH top and bottom
        const capColor = kickPulse > 0.45 ? palette.accent : isBass ? palette.accent : "#ffffff";
        ctx.globalAlpha = isBass ? 0.95 : 0.85;
        ctx.fillStyle = capColor;
        ctx.fillRect(bx, peakTopY, barW, 3);
        ctx.fillRect(bx, peakBotY, barW, 2.5);
        ctx.globalAlpha = 1;
      }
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
    // Always show smooth animated dual-sided bar movement even while idle
    const time = nowMs * 0.0028;
    const barCount = 48;
    const xScale = d3
      .scaleBand<number>()
      .domain(d3.range(barCount))
      .range([innerVizX, innerVizX + innerVizW])
      .paddingInner(0.2);
    const bw = xScale.bandwidth();
    const centerY = innerVizY + innerVizH * 0.58;
    const maxUpH = centerY - innerVizY - 12;
    const maxDownH = innerVizY + innerVizH - centerY - 12;

    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerVizX, centerY);
    ctx.lineTo(innerVizX + innerVizW, centerY);
    ctx.stroke();

    for (let i = 0; i < barCount; i++) {
      const wave = 0.24 + 0.16 * Math.sin(time + i * 0.28) + 0.1 * Math.cos(time * 1.4 - i * 0.19);
      const bx = xScale(i) ?? innerVizX;
      const upH = Math.max(4, wave * maxUpH);
      const downH = Math.max(3, wave * maxDownH);

      ctx.fillStyle = palette.primary;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(bx, centerY - upH, bw, upH);
      ctx.globalAlpha = 0.28;
      ctx.fillRect(bx, centerY + 1, bw, downH);

      ctx.globalAlpha = 0.65;
      ctx.fillStyle = palette.accent;
      ctx.fillRect(bx, centerY - upH - 3, bw, 2);
      ctx.fillRect(bx, centerY + downH + 2, bw, 2);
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

  // 8. Global Subtle Cyber Scanlines across full 16:9 canvas
  ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
  for (let y = 0; y < height; y += 6) {
    ctx.fillRect(0, y, width, 1);
  }

  ctx.restore();
}
