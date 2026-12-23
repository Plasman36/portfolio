import { Vox, glow, sway } from './vox.js';
import { hash, rng } from '../core/utils.js';

/**
 * Shared prop models. Unless noted they stand on y = 0, centred on x = z = 0,
 * and are meant for cells of 0.125 units (trees use bigger cells).
 */

export const mix = (a, b, t) => {
  const f = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
};
export const shade = (c, t) => (t < 0 ? mix(c, 0x10142a, -t) : mix(c, 0xffffff, t));

const WOOD = [0x9a6237, 0x8f5a32, 0xa66b3d];

/** Palm: curved trunk, drooping fronds, coconuts. cell 0.25 */
export function palm(seed = 1, h = 13) {
  const r = rng(seed * 31);
  const v = new Vox();
  const lean = (r() - 0.5) * 6;
  const leanZ = (r() - 0.3) * 2.5;
  let x = 0;
  let z = 0;
  for (let y = 0; y < h; y++) {
    const t = y / h;
    x = Math.round(lean * t * t);
    z = Math.round(leanZ * t * t);
    const c = y % 3 === 0 ? 0x7d4f2b : 0xa87444;
    v.set(x, y, z, c);
    if (y < 3) v.set(x + 1, y, z, c).set(x, y, z + 1, y < 2 ? c : null);
  }
  // fronds: a thin arching rib with leaflets on alternate cells, so the sky shows through
  const g = [0x35b963, 0x45cf72, 0x2aa355];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3 + (r() - 0.5) * 0.25;
    const len = 7 + ((r() * 2) | 0);
    const ox = Math.round(-Math.sin(a));
    const oz = Math.round(Math.cos(a));
    for (let k = 1; k <= len; k++) {
      const t = k / len;
      const px = Math.round(x + Math.cos(a) * k * 0.95);
      const pz = Math.round(z + Math.sin(a) * k * 0.95);
      const py = h + Math.round(2.1 * Math.sin(t * 2.2) - t * t * 4.6);
      const s = Math.min(5, 1 + Math.round(t * 4));
      v.set(px, py, pz, sway(g[1], s));
      if (k > 2 && k < len && k % 2) v.set(px + ox, py - 1, pz + oz, sway(g[0], s)).set(px - ox, py - 1, pz - oz, sway(g[2], s));
    }
  }
  v.box(x - 1, h, z - 1, 3, 1, 3, 0x2a9a50);
  v.set(x + 1, h - 1, z + 1, 0x6b3f22).set(x - 1, h - 1, z + 1, 0x7a4828).set(x, h - 1, z - 1, 0x6b3f22);
  return v;
}

/** Leafy round tree. cell 0.25 */
export function tree(seed = 1, { leaf = [0x4fbf5a, 0x43ad50, 0x62cf68], trunk = 0x7a4c2b, h = 5, r = 3.4, blobs = 4 } = {}) {
  const q = rng(seed * 77);
  const v = new Vox();
  v.box(-1, 0, -1, 2, h, 2, [trunk, shade(trunk, -0.12)]);
  v.set(-2, 0, 0, trunk).set(1, 0, 1, trunk).set(0, 0, -2, trunk);
  const L = (x, y, z) => sway(leaf[(hash(x, y >> 1, z, seed) * leaf.length) | 0], 1 + (y > h + 2 ? 2 : 1));
  v.ball(0, h + r * 0.6, 0, r, r * 0.85, r, L);
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * 6.28 + q();
    v.ball(Math.cos(a) * r * 0.55, h + r * (0.3 + q() * 0.8), Math.sin(a) * r * 0.55, r * 0.6, r * 0.5, r * 0.6, L);
  }
  return v;
}

/** Layered pine. cell 0.25. snow caps every tier. */
export function pine(seed = 1, { h = 12, leaf = [0x2f8f6b, 0x287e5e, 0x37a079], snow = false, trunk = 0x6b4428 } = {}) {
  const v = new Vox();
  v.box(-1, 0, -1, 2, 3, 2, trunk);
  const tiers = Math.round(h / 3.2);
  for (let t = 0; t < tiers; t++) {
    const r0 = (1 - t / tiers) * 3.6 + 0.9;
    const y0 = 2 + t * 3;
    for (let j = 0; j < 4; j++) {
      const r = r0 * (1 - j / 5);
      for (let z = -5; z < 5; z++)
        for (let x = -5; x < 5; x++) {
          const d = Math.max(Math.abs(x + 0.5), Math.abs(z + 0.5)) * 0.6 + Math.hypot(x + 0.5, z + 0.5) * 0.4;
          if (d > r) continue;
          const edge = d > r - 1;
          const s = snow && j >= 1 && (edge || j === 3) && hash(x + seed, y0 + j, z) < 0.75;
          v.set(x, y0 + j, z, sway(s ? 0xf4fbff : leaf[(hash(x, y0 + j, z, seed) * 3) | 0], 1 + (t > 1 ? 1 : 0)));
        }
    }
  }
  const top = 2 + tiers * 3;
  v.box(-1, top, -1, 2, 1, 2, snow ? 0xffffff : leaf[2]);
  return v;
}

export function rock(seed = 1, r = 3, c = [0x9aa3ad, 0x8b949f, 0xa9b2bb], moss = null) {
  const q = rng(seed * 13 + 5);
  const v = new Vox();
  v.ball(0, r * 0.35, 0, r * (0.9 + q() * 0.3), r * (0.6 + q() * 0.4), r * (0.8 + q() * 0.3), c);
  v.ball(r * 0.6, r * 0.2, (q() - 0.5) * r, r * 0.55, r * 0.5, r * 0.5, c);
  v.paint((x, y, z, col) => (y < 0 ? null : col));
  if (moss) v.each((x, y, z) => !v.has(x, y + 1, z) && hash(x, seed, z) < 0.6 && v.set(x, y, z, moss));
  return v;
}

export function bush(seed = 1, r = 3, leaf = [0x45b356, 0x3aa04b, 0x57c465], berry = null) {
  const v = new Vox();
  v.ball(0, r * 0.45, 0, r, r * 0.8, r, (x, y, z) => sway(leaf[(hash(x, y, z + seed) * 3) | 0], 1));
  v.ball(r * 0.8, r * 0.3, r * 0.4, r * 0.6, r * 0.55, r * 0.6, (x, y, z) => sway(leaf[(hash(x, y, z + seed) * 3) | 0], 1));
  v.paint((x, y, z, c) => (y < 0 ? null : berry && hash(x, y, z, 3) < 0.07 && !v.has(x, y + 1, z) ? berry : c));
  return v;
}

export function tuft(seed = 1, c = [0x5cc75f, 0x49b552], n = 6, h = 3) {
  const v = new Vox();
  for (let i = 0; i < n; i++) {
    const x = ((hash(i, seed, 1) * 5) | 0) - 2;
    const z = ((hash(i, seed, 2) * 5) | 0) - 2;
    const q = 1 + ((hash(i, seed, 3) * h) | 0);
    for (let y = 0; y < q; y++) v.set(x, y, z, sway(c[i % c.length], y ? 2 : 1));
  }
  return v;
}

export function flower(seed = 1, petal = 0xff6fa3, core = 0xffd84d) {
  const v = new Vox();
  const h = 2 + ((hash(seed) * 2) | 0);
  for (let y = 0; y < h; y++) v.set(0, y, 0, sway(0x3fa34d, 1));
  const p = sway(petal, 2);
  v.set(1, h, 0, p).set(-1, h, 0, p).set(0, h, 1, p).set(0, h, -1, p).set(0, h, 0, sway(core, 2));
  return v;
}

export function crate(w = 6, c = 0xb9824a, band = 0x8a5a2f) {
  const v = new Vox();
  v.box(-w / 2, 0, -w / 2, w, w, w, (x, y, z) => {
    const e = (a, b) => a === -w / 2 || a === w / 2 - 1 || b === 0 || b === w - 1;
    const f = z === w / 2 - 1 ? e(x, y) : x === -w / 2 ? e(z, y) : e(x, z + w / 2);
    return f ? band : y % 2 ? c : shade(c, -0.08);
  });
  return v;
}

export function barrel(c = 0xa8703c, hoop = 0x59606b, r = 2.6, h = 7, lid = null) {
  const v = new Vox();
  for (let y = 0; y < h; y++) {
    const q = y === 0 || y === h - 1 ? r - 0.5 : r;
    v.cyl('y', 0, 0, y, 1, q, y === 1 || y === h - 2 ? hoop : c);
  }
  if (lid) v.cyl('y', 0, 0, h - 1, 1, r - 1, lid);
  return v;
}

/** Fence run along x, `n` posts. */
export function fence(n = 3, gap = 6, c = WOOD, h = 6) {
  const v = new Vox();
  const len = (n - 1) * gap;
  for (let i = 0; i < n; i++) v.box(i * gap - len / 2, 0, 0, 1, h, 1, c);
  v.box(-len / 2, h - 2, 0, len + 1, 1, 1, c).box(-len / 2, h - 4, 0, len + 1, 1, 1, c);
  return v;
}

export function lamp(h = 12, post = 0x3a4354, light = 0xffe08a, r = 2) {
  const v = new Vox();
  v.box(-1, 0, -1, 2, 1, 2, post).box(0, 0, 0, 1, h, 1, post);
  v.box(-r + 1, h, -r + 1, r * 2 - 1, 1, r * 2 - 1, post);
  v.box(-r + 1, h + 1, -r + 1, r * 2 - 1, 3, r * 2 - 1, glow(light, 13));
  v.box(-r + 1, h + 4, -r + 1, r * 2 - 1, 1, r * 2 - 1, post).set(0, h + 5, 0, post);
  return v;
}

/** Wooden plank board on two posts. w and h in cells. */
export function board(w, h, { posts = 6, wood = 0xc98d52, frame = 0x8a5a2f, depth = 2 } = {}) {
  const v = new Vox();
  const a = -Math.floor(w / 2);
  v.box(a + 2, 0, -1, 2, posts + 2, 2, frame).box(a + w - 4, 0, -1, 2, posts + 2, 2, frame);
  v.box(a, posts, 0, w, h, depth, (x, y) => {
    const e = x === a || x === a + w - 1 || y === posts || y === posts + h - 1;
    return e ? frame : (y - posts) % 4 === 3 ? shade(wood, -0.14) : wood;
  });
  return v;
}

export function cloud(seed = 1, w = 9) {
  const q = rng(seed * 101);
  const v = new Vox();
  const n = 4 + ((q() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * w;
    const r = 2 + q() * 1.6 * (1 - Math.abs(i / (n - 1) - 0.5));
    v.ball(x, r * 0.35, (q() - 0.5) * 2, r, r * 0.62, r * 0.85, 0xffffff);
  }
  v.paint((x, y, z, c) => (y < 0 ? null : c));
  return v;
}

/** Little letter-sized arrow pointing +x. */
export function arrow(c = 0xffffff, d = 2) {
  const v = new Vox();
  const rows = ['#......', '###....', '#####..', '#######', '#####..', '###....', '#......'];
  rows.forEach((r, j) => [...r].forEach((ch, i) => ch === '#' && v.box(i - 3, 3 - j - 0, 0, 1, 1, d, c)));
  return v;
}
