import { Vox, glow } from '../voxel/vox.js';
import { measure } from '../voxel/font.js';
import { label } from '../world/title.js';
import { Spring, clamp, hash } from '../core/utils.js';

/**
 * Try n random spots and call fn(x, z, i, random) on the ones that pass. Text boards stay clear,
 * nothing hangs over a step in the ground, and no two land on top of each other.
 */
export function scatter(isl, n, w, d, ok, fn) {
  const R = isl.R;
  const done = [];
  for (let i = 0; i < n; i++) {
    const x = (R() - 0.5) * w;
    const z = (R() - 0.5) * d;
    if (isl.taken(x, z, 0.8) || !ok(x, z)) continue;
    const r = R();
    const h = isl.heightAt(x, z);
    if ([-0.4, 0.4].some((a) => isl.heightAt(x + a, z + 0.4) !== h || isl.heightAt(x + a, z - 0.4) !== h)) continue;
    if (done.some(([a, b]) => Math.hypot(x - a, z - b) < 0.85)) continue;
    done.push([x, z]);
    fn(x, z, i, r);
  }
}

/**
 * A prop that answers the pointer: it gives like rubber when touched, and more when clicked.
 * `enter` and `poke` say what else happens; `poke` gets the point at the top of the prop.
 */
export function toy(isl, ctx, vox, x, z, { s = 0.125, y = 0, solid = 0, label: name = '', enter, poke } = {}) {
  const m = isl.mesh(vox, { s });
  isl.stand(m, x, z, { y, solid });
  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  vox.each((...p) => {
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], p[a] * s);
      hi[a] = Math.max(hi[a], (p[a] + 1) * s);
    }
  });
  const g = m.position.y;
  const q = new Spring(0, 240, 9);
  isl.hot({
    obj: m, free: true, quiet: !name, label: name,
    box: [x + (lo[0] + hi[0]) / 2, g + lo[1], z + (lo[2] + hi[2]) / 2, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]],
    onEnter: () => (q.kick(4), enter ? enter(m) : ctx.audio.knock(0.4)),
    onClick: () => (q.kick(13), poke ? poke([x, g + hi[1], z], m) : ctx.audio.boing(0.4)),
    tick: (dt) => {
      if (q.still) return;
      const k = clamp(q.step(dt), -0.9, 0.9);
      m.scale.set(1 + k * 0.16, 1 - k * 0.22, 1 + k * 0.16);
    },
  });
  return m;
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
