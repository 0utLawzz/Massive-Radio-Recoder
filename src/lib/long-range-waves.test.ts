import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  clampWaveSetting,
  createLongRangeWaveState,
  drawLongRangeWaves,
  updateLongRangeWaves,
  type LongRangeWaveOptions,
} from "./long-range-waves.ts";

const options: LongRangeWaveOptions = {
  enabled: true,
  isBeat: true,
  nowMs: 0,
  intensity: 1,
  width: 1920,
  height: 1080,
  centerX: 460,
  centerY: 540,
  startRadius: 262,
  reach: 1,
  decaySeconds: 1.8,
};

describe("long-range traveling beat waves", () => {
  it("only starts on a real beat and progresses without new beat input", () => {
    const state = createLongRangeWaveState();
    assert.deepEqual(updateLongRangeWaves(state, { ...options, isBeat: false }), []);
    const [initial] = updateLongRangeWaves(state, options);
    const [moving] = updateLongRangeWaves(state, { ...options, nowMs: 900, isBeat: false });
    assert.equal(initial.radius, 262);
    assert.ok(moving.radius > 900, `unexpected radius ${moving.radius}`);
    assert.ok(moving.alpha > 0.25 && moving.alpha < initial.alpha);
    const [edge] = updateLongRangeWaves(state, { ...options, nowMs: 1650, isBeat: false });
    assert.ok(edge.radius >= Math.hypot(1460, 540));
    assert.ok(edge.alpha > 0.06, "wave must still be visible on reaching the far edge");
    assert.deepEqual(updateLongRangeWaves(state, { ...options, nowMs: 1800, isBeat: false }), []);
  });

  it("scales radius and stroke across 1080p and 540p canvases", () => {
    const full = createLongRangeWaveState();
    const half = createLongRangeWaveState();
    const halfOptions = {
      ...options,
      width: 960,
      height: 540,
      centerX: 230,
      centerY: 270,
      startRadius: 131,
    };
    updateLongRangeWaves(full, options);
    updateLongRangeWaves(half, halfOptions);
    const [a] = updateLongRangeWaves(full, { ...options, nowMs: 500, isBeat: false });
    const [b] = updateLongRangeWaves(half, { ...halfOptions, nowMs: 500, isBeat: false });
    assert.equal(a.radius, b.radius * 2);
    assert.equal(a.alpha, b.alpha);
    assert.equal(a.lineWidth, b.lineWidth * 2);
  });

  it("renders the same wave at the same elapsed time across frame rates", () => {
    const simulate = (fps: number) => {
      const state = createLongRangeWaveState();
      updateLongRangeWaves(state, options);
      for (let frame = 1; frame < fps; frame++) {
        updateLongRangeWaves(state, { ...options, nowMs: frame * 1000 / fps, isBeat: false });
      }
      return updateLongRangeWaves(state, { ...options, nowMs: 1000, isBeat: false });
    };
    assert.deepEqual(simulate(24), simulate(30));
    assert.deepEqual(simulate(30), simulate(60));
  });

  it("makes reach and decay settings independent and removes expired rings", () => {
    const long = createLongRangeWaveState();
    const short = createLongRangeWaveState();
    const shortOptions = { ...options, reach: 0.35, decaySeconds: 0.8 };
    updateLongRangeWaves(long, options);
    updateLongRangeWaves(short, shortOptions);
    const [a] = updateLongRangeWaves(long, { ...options, nowMs: 450, isBeat: false });
    const [b] = updateLongRangeWaves(short, { ...shortOptions, nowMs: 200, isBeat: false });
    assert.ok(a.radius > b.radius);
    assert.deepEqual(updateLongRangeWaves(short, { ...shortOptions, nowMs: 800, isBeat: false }), []);
    assert.ok(updateLongRangeWaves(long, { ...options, nowMs: 800, isBeat: false }).length);
  });

  it("clears paused/disabled waves, debounces duplicate beats and isolates states", () => {
    const a = createLongRangeWaveState();
    const b = createLongRangeWaveState();
    updateLongRangeWaves(a, options);
    assert.equal(updateLongRangeWaves(a, options).length, 1);
    assert.equal(updateLongRangeWaves(a, { ...options, nowMs: 100 }).length, 1);
    assert.equal(updateLongRangeWaves(a, { ...options, nowMs: 300 }).length, 2);
    assert.deepEqual(updateLongRangeWaves(b, { ...options, isBeat: false }), []);
    assert.deepEqual(updateLongRangeWaves(a, { ...options, nowMs: 500, enabled: false }), []);
    assert.deepEqual(updateLongRangeWaves(a, { ...options, nowMs: 600, isBeat: false }), []);
  });

  it("clamps invalid settings and prevents invalid canvas coordinates", () => {
    assert.equal(clampWaveSetting(Infinity, 1, 0.35, 1), 1);
    assert.equal(clampWaveSetting("invalid", 1.8, 0.8, 3), 1.8);
    assert.equal(clampWaveSetting(5, 1, 0.35, 1), 1);
    assert.deepEqual(updateLongRangeWaves(createLongRangeWaveState(), { ...options, width: 0 }), []);
  });

  it("draws the actual traveled ring with bounded alpha and restores canvas state", () => {
    const state = createLongRangeWaveState();
    updateLongRangeWaves(state, options);
    const rings = updateLongRangeWaves(state, { ...options, nowMs: 800, isBeat: false });
    const draws: number[][] = [];
    let saves = 0;
    let restores = 0;
    const ctx = {
      save: () => saves++, restore: () => restores++, beginPath: () => {},
      arc: (_x: number, _y: number, r: number) => draws.push([_x, _y, r]),
      setLineDash: () => {}, stroke: () => {}, globalAlpha: 1, lineWidth: 1, strokeStyle: "", shadowBlur: 0,
    };
    drawLongRangeWaves(ctx as unknown as CanvasRenderingContext2D, rings, 460, 540, "#fff");
    assert.deepEqual(draws, [[460, 540, rings[0].radius]]);
    assert.equal(saves, 1);
    assert.equal(restores, 1);
    assert.ok(ctx.globalAlpha > 0 && ctx.globalAlpha <= 0.68);
  });
});


import { renderVideoComposition, DEFAULT_SPECTRUM_CONFIG, type RenderCompositionOptions } from "./video-composition.ts";
import { BpmDetector } from "./bpm.ts";

describe("radio capture composition integration", () => {
  it("uses the actual audio detector and draws rings through the shared canvas renderer", () => {
    const arcs: Array<{ x: number; y: number; radius: number }> = [];
    const gradient = { addColorStop: () => {} };
    const ctx = new Proxy(
      {
        arc: (x: number, y: number, radius: number) => arcs.push({ x, y, radius }),
        createLinearGradient: () => gradient,
        createRadialGradient: () => gradient,
        measureText: (value: string) => ({ width: value.length * 12 }),
      },
      {
        get(target, key) {
          return key in target ? Reflect.get(target, key) : () => {};
        },
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D;
    const detector = new BpmDetector();
    const freq = new Uint8Array(256);
    for (let frame = 0; frame < 40; frame++) detector.update(freq, frame * 16, 1 / 60);
    freq.set([255, 250, 246, 120, 100]);
    const onset = detector.update(freq, 1000, 1 / 60);
    assert.equal(onset.isBeat, true);
    const scene: RenderCompositionOptions = {
      ctx,
      width: 1920, height: 1080,
      freqBins: freq, timeDomainBins: new Uint8Array(256).fill(128),
      isLive: true, visualizerEnabled: true,
      musicLightsEnabled: false, sparklesEnabled: false,
      spectrumConfig: { ...DEFAULT_SPECTRUM_CONFIG, discoEnv: false, longRangeWaves: true },
      theme: "gold", vizMode: "spectrum", artist: "Synthetic test", title: "No recording",
      stationName: "Synthetic test", bitrate: 192, artworkImage: null, vinylAngle: 0,
      recording: false, recordElapsedMs: 0, recordBytes: 0, peakDb: "-6",
      bassLevel: 0.8, midLevel: 0.2, trebleLevel: 0.2,
      kickPulse: onset.beatPulse, beatHit: onset.isBeat, frameTimeMs: 1000,
    };
    const wave = () => arcs.filter(({ x, y, radius }) => x === 460 && y === 540 && radius >= 262);
    renderVideoComposition(scene);
    assert.ok(wave().some(({ radius }) => radius === 262));
    arcs.length = 0;
    renderVideoComposition({ ...scene, beatHit: false, kickPulse: 0, frameTimeMs: 2650 });
    assert.ok(wave().some(({ radius }) => radius >= Math.hypot(1460, 540)), "edge wave is rendered in the normal canvas entry");
    arcs.length = 0;
    renderVideoComposition({ ...scene, spectrumConfig: DEFAULT_SPECTRUM_CONFIG, beatHit: false, frameTimeMs: 2700 });
    assert.deepEqual(wave(), []);
    arcs.length = 0;
    renderVideoComposition({ ...scene, beatHit: false, frameTimeMs: 2750 });
    assert.deepEqual(wave(), [], "disabled setting clears old rings before the next recording");
  });
});

