// Small math + animation helpers shared across the whole site.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Progress (0..1, clamped) of x travelling through [a, b]. */
export const range = (x, a, b) => clamp((x - a) / (b - a));
/** 0..1..0 window: fades in over [a, a+f], holds, fades out over [b-f, b]. */
export const win = (x, a, b, f = 0.05) => Math.min(range(x, a, a + f), 1 - range(x, b - f, b));
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

export const ease = {
  linear: (t) => t,
  smooth: (t) => t * t * (3 - 2 * t),
  smoother: (t) => t * t * t * (t * (t * 6 - 15) + 10),
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  outBack: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  outElastic: (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return Math.pow(2, -10 * t) * Math.sin(((t * 10 - 0.75) * (2 * Math.PI)) / 3) + 1;
  },
  outBounce: (t) => {
    const n = 7.5625;
    const d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

/** Deterministic PRNG so every visitor sees the same factory. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cheap 1D value noise, smooth and loopable enough for flicker and camera drift. */
export function noise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n) => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return s - Math.floor(s);
  };
  const u = f * f * (3 - 2 * f);
  return lerp(h(i), h(i + 1), u) * 2 - 1;
}

/**
 * Edge detector for one-shot effects driven by a scrubbed value.
 * cross('lock', value, 0.5, (dir) => ...) fires once each time `value`
 * passes the threshold; dir is +1 going up, -1 going back down.
 */
export class Cues {
  constructor() {
    this.prev = new Map();
    this.muted = false;
  }
  cross(id, value, threshold, fn) {
    const before = this.prev.get(id);
    this.prev.set(id, value);
    if (before === undefined || this.muted) return;
    if (before < threshold && value >= threshold) fn(1);
    else if (before >= threshold && value < threshold) fn(-1);
  }
  /** Call after a jump (deep link, nav click) so nothing fires for skipped states. */
  reset() {
    this.prev.clear();
  }
}

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
