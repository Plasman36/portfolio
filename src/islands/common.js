import { Vox, glow } from '../voxel/vox.js';
import { measure } from '../voxel/font.js';
import { label } from '../world/title.js';
import { hash } from '../core/utils.js';

/** Try n random spots and call fn(x, z, i, random) on the ones that pass. Text boards stay clear. */
export function scatter(isl, n, w, d, ok, fn) {
  const R = isl.R;
  for (let i = 0; i < n; i++) {
    const x = (R() - 0.5) * w;
    const z = (R() - 0.5) * d;
    if (!isl.taken(x, z, 0.8) && ok(x, z)) fn(x, z, i, R());
  }
}

/** Layered rock: [[thickness, colour, colour], ...], with a sprinkle of `fleck`. */
export const strata = (layers, fleck, odds = 0.06) => (x, y, z, d, i, j, k) => {
  const s = hash(i, j, k);
  if (fleck && s > 1 - odds) return typeof fleck === 'function' ? fleck(s) : fleck;
  let at = 0;
  for (const [t, a, b] of layers) {
    at += t;
    if (d <= at) return s * 13 % 1 < 0.5 ? a : b;
  }
  const [, a, b] = layers[layers.length - 1];
  return s * 13 % 1 < 0.5 ? a : b;
};

/** A small board on posts with block lettering. */
export function sign(isl, text, x, z, { s = 0.075, wood = 0xc98d52, frame = 0x8a5a2f, face = 0xffffff, posts = 6, y = 0 } = {}) {
  const w = Math.ceil(measure(text)) + 6;
  const h = 13;
  const v = new Vox();
  const a = -Math.floor(w / 2);
  v.box(a + 3, 0, -2, 2, posts + 1, 2, frame).box(a + w - 5, 0, -2, 2, posts + 1, 2, frame);
  v.box(a, posts, -2, w, h, 3, (i, j) => (i === a || i === a + w - 1 || j === posts || j === posts + h - 1 ? frame : wood));
  isl.put(v, x, z, { s, y, solid: 0.6 });
  const g = (isl.heightAt(x, z) ?? 0) + y;
  label(isl, text, x - 0.02, g + (posts + 3) * s, z + s, { s, face });
}

/** Axis-aligned pipe run through a list of corner points, in cells. */
export function pipe(v, pts, r, c) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    v.line(a[0], a[1], a[2], b[0], b[1], b[2], c, r);
  }
  return v;
}

const PLANK = [0xc98d52, 0xbd8148, 0xd39a5f];
/** A plank deck on logs with a post at each corner, for the rafts. Its top is at 3 cells. */
export function raft(hw = 26, hd = 16, dark = 0x7a4d28) {
  const v = new Vox();
  for (let k = -hd; k < hd; k += 4) v.box(-hw, 1, k, hw * 2, 2, 4, (a, b, c) => (c === k + 3 ? dark : PLANK[(hash(a >> 4, k) * 3) | 0]));
  v.box(-hw, 1, -hd, 1, 2, hd * 2, dark).box(hw - 1, 1, -hd, 1, 2, hd * 2, dark);
  for (const a of [-24, -9, 6, 20]) v.cyl('z', a, 0, -hd - 1, hd * 2 + 2, 2.4, 0x8a5a2f);
  for (const a of [-hw + 1, hw - 3]) for (const b of [-hd + 1, hd - 3]) v.box(a, 3, b, 2, 5, 2, dark);
  return v;
}

export const hazard = (a = 0xffc93c, b = 0x2a3148) => (x, y, z) => (((x + y + z) >> 1) & 1 ? a : b);

/** A small standing light with a glowing head. */
export const beacon = (c, h = 5, post = 0x55607c) => new Vox().box(-1, 0, -1, 2, 1, 2, post).box(0, 1, 0, 1, h, 1, post).box(-1, h + 1, -1, 2, 2, 2, glow(c, 14));
