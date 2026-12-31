/**
 * Beat-triggered traveling rings. Geometry is normalized to the stage and time
 * rather than frame counts, so preview/capture and different refresh rates agree.
 * No signal source, playback, recording, or publication state is changed here.
 */
export type LongRangeWaveState = {
  pulses: Array<{ startedAtMs: number; strength: number }>;
  lastFrameMs: number;
  lastBeatMs: number;
};

export type LongRangeWaveRing = {
  radius: number;
  alpha: number;
  lineWidth: number;
};

export type LongRangeWaveOptions = {
  enabled: boolean;
  nowMs: number;
  isBeat: boolean;
  intensity: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  startRadius: number;
  reach?: number;
  decaySeconds?: number;
};

export const DEFAULT_WAVE_REACH = 1;
export const DEFAULT_WAVE_DECAY_SECONDS = 1.8;
const MAX_ACTIVE_RINGS = 12;

export function clampWaveSetting(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

export function createLongRangeWaveState(): LongRangeWaveState {
  return { pulses: [], lastFrameMs: -Infinity, lastBeatMs: -Infinity };
}

export function updateLongRangeWaves(
  state: LongRangeWaveState,
  opts: LongRangeWaveOptions,
): LongRangeWaveRing[] {
  const { nowMs, width, height, centerX, centerY } = opts;
  if (
    !opts.enabled ||
    ![nowMs, width, height, centerX, centerY, opts.startRadius].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0
  ) {
    state.pulses = [];
    state.lastFrameMs = -Infinity;
    state.lastBeatMs = -Infinity;
    return [];
  }

  if (nowMs < state.lastFrameMs) {
    state.pulses = [];
    state.lastBeatMs = -Infinity;
  }
  state.lastFrameMs = nowMs;

  const reach = clampWaveSetting(opts.reach, DEFAULT_WAVE_REACH, 0.35, 1);
  const lifeMs = clampWaveSetting(opts.decaySeconds, DEFAULT_WAVE_DECAY_SECONDS, 0.8, 3) * 1000;
  const scale = Math.min(width, height) / 1080;
  const startRadius = Math.max(0, opts.startRadius);
  const farthestCorner = Math.hypot(
    Math.max(Math.abs(centerX), Math.abs(width - centerX)),
    Math.max(Math.abs(centerY), Math.abs(height - centerY)),
  );
  // Slight overshoot allows the ring to keep traveling while fading from edges.
  const travel = Math.max(Math.min(width, height) * 0.12, farthestCorner - startRadius) * reach;

  state.pulses = state.pulses.filter((pulse) => nowMs - pulse.startedAtMs < lifeMs);
  // The audio engine emits an onset; the short refractory gate also protects
  // against duplicate rendering at the same timestamp or a held beat event.
  if (opts.isBeat && nowMs - state.lastBeatMs >= 160) {
    state.pulses.push({
      startedAtMs: nowMs,
      strength: clampWaveSetting(opts.intensity, 0.6, 0.18, 1),
    });
    state.lastBeatMs = nowMs;
    if (state.pulses.length > MAX_ACTIVE_RINGS) state.pulses.shift();
  }

  return state.pulses.map((pulse) => {
    const t = Math.max(0, (nowMs - pulse.startedAtMs) / lifeMs);
    const opacity = t < 0.75 ? 1 - 0.56 * (t / 0.75) : 0.44 * (1 - t) / 0.25;
    return {
      radius: startRadius + travel * 1.12 * t,
      // Rings stay visible well past the immediate kick, then gently fade.
      alpha: Math.min(0.68, (0.22 + 0.46 * pulse.strength) * Math.max(0, opacity)),
      lineWidth: Math.max(0.7, scale * (1.5 + pulse.strength * 2.2) * (1 - 0.45 * t)),
    };
  });
}

/** Two inexpensive strokes per ring; avoid per-frame Gaussian shadow effects. */
export function drawLongRangeWaves(
  ctx: CanvasRenderingContext2D,
  rings: readonly LongRangeWaveRing[],
  centerX: number,
  centerY: number,
  color: string,
): void {
  if (rings.length === 0) return;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = color;
  ctx.setLineDash([]);
  for (const ring of rings) {
    ctx.beginPath();
    ctx.arc(centerX, centerY, ring.radius, 0, Math.PI * 2);
    ctx.globalAlpha = ring.alpha * 0.25;
    ctx.lineWidth = ring.lineWidth * 3.5;
    ctx.stroke();
    ctx.globalAlpha = ring.alpha;
    ctx.lineWidth = ring.lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

