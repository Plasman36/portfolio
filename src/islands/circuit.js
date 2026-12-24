import { Vox, glow } from '../voxel/vox.js';
import { cube } from '../core/batch.js';
import { Spring, clamp, ease, hash } from '../core/utils.js';
import { polyDist } from '../world/island.js';

/**
 * The wiring of the Bionic Hand island. Every line leads somewhere: one line per finger from the
 * controller to the hand, supply lines from the edge connector, a pair to the joint and to the
 * headset, and two rails with capacitors between them.
 */
const S = 0.125; // width of a cell of copper
const PER = 40; // cells across one piece of ground
const COPPER = [0xffcf4a, 0xf5c03c];
const INK = 0x2b3450;
const CHIP = 0x2a3044;
const PIN = 0xd5dde9;
const WHITE = 0xc9d9ff;

/** n lines side by side along a path, keeping their distance round the corners. */
export function bus(path, n, gap = 0.5) {
  const dir = path.slice(1).map(([x, z], i) => {
    const [dx, dz] = [x - path[i][0], z - path[i][1]];
    const l = Math.hypot(dx, dz);
    return [dx / l, dz / l];
  });
  return Array.from({ length: n }, (_, i) => {
    const o = (i - (n - 1) / 2) * gap;
    return path.map(([x, z], k) => {
      const a = dir[Math.max(0, k - 1)];
      const b = dir[Math.min(dir.length - 1, k)];
      const m = o / (1 + a[0] * b[0] + a[1] * b[1]);
      return [x - (a[1] + b[1]) * m, z + (a[0] + b[0]) * m];
    });
  });
}

/** Everything flat on the board: copper lines, pads and white print, in one layer. */
export class Copper {
  constructor(isl) {
    this.isl = isl;
    this.cells = new Map();
  }
  fill(x0, z0, x1, z1, color, ok) {
    for (let k = Math.floor(z0 / S); k <= z1 / S; k++)
      for (let i = Math.floor(x0 / S); i <= x1 / S; i++) {
        if (!ok((i + 0.5) * S, (k + 0.5) * S)) continue;
        if (color === null) this.cells.delete(i * 1000 + k);
        else this.cells.set(i * 1000 + k, [i, k, color]);
      }
  }
  line(pts, w = 0.26, color = COPPER) {
    for (let q = 0; q < pts.length - 1; q++) {
      const [[a, b], [c, d]] = [pts[q], pts[q + 1]];
      this.fill(Math.min(a, c) - 0.3, Math.min(b, d) - 0.3, Math.max(a, c) + 0.3, Math.max(b, d) + 0.3, color, (x, z) => polyDist([[a, b], [c, d]], x, z) < w / 2);
    }
  }
  box(x, z, w, d, color = COPPER) {
    this.fill(x - w / 2, z - d / 2, x + w / 2, z + d / 2, color, (a, b) => Math.abs(a - x) < w / 2 && Math.abs(b - z) < d / 2);
  }
  /** Is there room for a plated hole here? */
  clear(x, z) {
    for (let i = -4; i < 4; i++) for (let k = -4; k < 4; k++) if (this.cells.has((Math.floor(x / S) + i) * 1000 + Math.floor(z / S) + k)) return false;
    return true;
  }
  /** A plated hole. */
  via(x, z) {
    this.box(x, z, 0.5, 0.5);
    this.box(x, z, 0.25, 0.25, 0x1c2f63);
  }
  /** White print round a part. Drawn first, so copper covers it. */
  frame(x, z, w, d) {
    this.fill(x - w / 2, z - d / 2, x + w / 2, z + d / 2, WHITE, (a, b) => {
      const [p, q] = [w / 2 - Math.abs(a - x), d / 2 - Math.abs(b - z)];
      return p > 0 && q > 0 && Math.min(p, q) < S;
    });
  }
  ring(x, z, r) {
    this.fill(x - r, z - r, x + r, z + r, WHITE, (a, b) => Math.abs(Math.hypot(a - x, b - z) - r + S / 2) < S * 0.55);
  }
  /** Each piece of ground carries its own share, so nothing hangs in the air while it rises. */
  bake() {
    const by = new Map();
    for (const [i, k, c] of this.cells.values()) {
      const [a, b] = [Math.floor(i / PER), Math.floor(k / PER)];
      const key = `${a},${b}`;
      if (!by.has(key)) by.set(key, { a, b, v: new Vox() });
      by.get(key).v.set(i - a * PER, 0, k - b * PER, c);
    }
    const W = PER * S;
    for (const { a, b, v } of by.values()) this.isl.bake(v, (a + 0.5) * W, (b + 0.5) * W, { x: a * W, y: 0.05 - S, z: b * W, s: S, jitter: 0.03, ao: false });
  }
}

/** Small part soldered across a gap in a line. Runs along x, or along z when `turn` is set. */
export function inline(cu, kind, x, z, turn = 0, i = 0) {
  const v = { smd, resistor }[kind](i);
  const reach = kind === 'smd' ? 0.4 : 0.85;
  const [dx, dz] = turn ? [0, reach] : [reach, 0];
  cu.box(x, z, turn ? 0.3 : reach * 2, turn ? reach * 2 : 0.3, null);
  cu.box(x - dx, z - dz, 0.5, 0.5);
  cu.box(x + dx, z + dz, 0.5, 0.5);
  cu.isl.put(v, x, z, { rot: turn, y: 0.05, ...(kind === 'smd' ? {} : { solid: 0.3 }) });
}

/** Little part between two plated holes: every board is full of them. */
export function bypass(cu, x, z, turn = 0, i = 0) {
  const [dx, dz] = turn ? [0, 1.1] : [1.1, 0];
  cu.line([[x - dx, z - dz], [x + dx, z + dz]]);
  cu.via(x - dx, z - dz);
  cu.via(x + dx, z + dz);
  inline(cu, 'smd', x, z, turn, i);
}

/** An indicator that can be switched: `lit` is the shining lens. */
export function lamp(isl, cu, x, z, color, onEnter) {
  cu.box(x, z, 0.75, 0.75);
  isl.put(new Vox().box(-2, 0, -2, 4, 1, 4, 0xebf0f7).box(-1, 1, -1, 2, 3, 2, (a, b) => (b > 2 ? 0xc3cde0 : 0xaab7d0)), x, z, { y: 0.05 });
  const lit = isl.mesh(new Vox().box(-1, 0, -1, 2, 3, 2, glow(color, 15)), { s: 0.15, shadow: false });
  isl.stand(lit, x, z, { y: 0.17 });
  lit.visible = false;
  isl.hot({ free: true, quiet: true, box: [x, 0, z, 0.8, 0.8, 0.8], onEnter });
  return lit;
}

/** Click one and it swells up. Click it too often and it bursts, and a new one is dropped in. */
const LIMIT = 5;
export function capacitor(isl, ctx, cu, x, z, color, turn = 0) {
  const s = 0.155;
  const [dx, dz] = turn ? [0.4, 0] : [0, 0.4];
  cu.ring(x, z, 0.9);
  cu.box(x - dx, z - dz, 0.5, 0.5);
  cu.box(x + dx, z + dz, 0.5, 0.5);
  const v = new Vox();
  v.cyl('y', 0, 0, 0, 1, 3, INK).cyl('y', 0, 0, 1, 8, 3.4, (a, b, k) => (a < -1 && k > 0 ? 0xf4f7fc : color)).cyl('y', 0, 0, 9, 1, 2.8, PIN);
  v.box(-2, 9, 0, 4, 1, 1, 0x9fabc0).box(0, 9, -2, 1, 1, 4, 0x9fabc0); // the cross it splits along
  const can = isl.mesh(v, { s });
  isl.stand(can, x, z, { y: 0.05, solid: 0.6 });
  // what a burst leaves behind
  const legs = isl.mesh(new Vox().box(-3, 0, -3, 6, 1, 6, (a, b, k) => (hash(a, k, 5) < 0.75 ? 0x232a3d : null)).box(-2, 1, 0, 1, 3, 1, PIN).box(1, 1, 0, 1, 2, 1, PIN), { s });
  isl.stand(legs, x, z, { y: 0.05 });
  legs.visible = false;

  let n = 0; // how far it has been charged
  let rest = 0;
  let gone = 0;
  let fall = 0;
  const y0 = can.position.y;
  const size = new Spring(0, 150, 9);
  const jolt = new Spring(0, 320, 7);
  const h = isl.hot({
    free: true, tip: true, box: [x, 0, z, 1.2, 1.7, 1.2],
    label: () => (n || gone || fall ? '' : 'Capacitor'), // out of the way once there is something to see
    onEnter: () => ctx.audio.knock(0.5),
    onClick() {
      if (gone || fall) return;
      n++;
      rest = 3;
      if (n >= LIMIT) return burst();
      size.to = n;
      jolt.kick(3 + n * 2);
      ctx.audio.tone({ f: 150 + n * 90, to: 260 + n * 170, type: 'triangle', d: 0.22 + n * 0.05, v: 0.4 });
      ctx.audio.zap(0.3 + n * 0.12);
      ctx.burst(isl, x, 1.4 + n * 0.3, z, 2 + n * 2, [0xffe27a, 0xffffff], { speed: 1.6 + n * 0.5, up: 2.4, size: 0.09, life: 0.4 });
    },
  });
  function burst() {
    n = 0;
    gone = 3.4;
    size.x = size.v = size.to = 0;
    can.visible = false;
    can.scale.setScalar(1);
    can.rotation.set(0, 0, 0);
    legs.visible = true;
    const { audio } = ctx;
    audio.shot(0.9);
    audio.zap(1);
    audio.tone({ f: 95, to: 32, d: 0.55, v: 0.55, wet: 0.5 });
    audio.hiss({ f: 900, to: 300, d: 1.3, v: 0.22, t: 0.08 });
    ctx.burst(isl, x, 1, z, 26, [color, color, 0xf4f7fc, PIN], { speed: 6.5, up: 8.5, size: 0.22, life: 1.1, g: 16 }); // the can
    ctx.burst(isl, x, 1, z, 14, [0xffe27a, 0xff9a3c, 0xffffff], { speed: 8, up: 5, size: 0.14, life: 0.4, g: 4 }); // sparks
    ctx.burst(isl, x, 0.9, z, 12, [0xe9edf5, 0xc9d1e0, 0x9aa5ba], { speed: 1.4, up: 3.2, size: 0.55, life: 1.6, g: -1.5, spread: 0.7 }); // smoke
    isl.ripple(x, z, 0.9);
    isl.onBurst?.();
  }
  h.tick = (dt, t) => {
    if (gone) {
      gone -= dt;
      if (gone < 2.6 && Math.random() < dt * 7) ctx.burst(isl, x, 0.3, z, 1, 0xb9c3d6, { speed: 0.3, up: 1.3, size: 0.3, life: 1.2, g: -1 });
      if (gone > 0) return;
      // a new one drops in
      gone = 0;
      fall = ctx.reduced ? 0.01 : 0.5;
      can.visible = true;
      return;
    }
    if (fall) {
      fall = Math.max(0, fall - dt);
      can.position.y = y0 + 9 * (fall / 0.5) ** 0.6 * (fall > 0.01);
      if (!fall) {
        legs.visible = false;
        jolt.kick(-9);
        ctx.audio.thud(0.5);
        ctx.burst(isl, x, 0.15, z, 7, 0xffffff, { speed: 2.6, up: 1.2, size: 0.18, life: 0.45, g: 3 });
      }
      return;
    }
    // left alone, it slowly loses its charge
    if (n && (rest -= dt) < 0) {
      rest = 0.7;
      size.to = --n;
      ctx.audio.hiss({ f: 2400, to: 1200, d: 0.25, v: 0.07 });
    }
    if (h.on && !n) jolt.to = 0.25;
    else jolt.to = 0;
    const k = size.step(dt);
    const j = clamp(jolt.step(dt), -0.5, 0.5);
    // it bulges more than it grows, and trembles when it is nearly full
    const wide = 1 + k * 0.24 - j * 0.3;
    can.scale.set(wide, 1 + k * 0.2 + j * 0.5, wide);
    const shiver = ctx.reduced ? 0 : Math.max(0, k - 1.5) * 0.035;
    can.rotation.z = Math.sin(t * 47) * shiver;
    can.rotation.x = Math.sin(t * 39 + 1) * shiver;
  };
}

/** Bright dots running along lines. Send one with `go`, or let them run on their own. */
export function pulses(isl, lines) {
  const all = lines.map((t, i) => {
    const m = cube(0xffffff);
    m.scale.set(0.27, 0.05, 0.27);
    m.visible = false;
    isl.group.add(m);
    const at = [0];
    for (let q = 1; q < t.length; q++) at.push(at[q - 1] + Math.hypot(t[q][0] - t[q - 1][0], t[q][1] - t[q - 1][1]));
    return { t, m, at, len: at[at.length - 1], wait: 1 + hash(i, 3) * 7, d: -1, own: true, speed: 7 };
  });
  isl.tick((dt) => {
    for (const p of all) {
      if (p.d < 0) {
        if (!p.own || (p.wait -= dt) > 0) continue;
        p.wait = 2 + Math.random() * 5;
        p.d = 0;
      }
      p.d += dt * p.speed;
      p.m.visible = p.d < p.len && isl.state === 'up';
      if (p.d >= p.len) {
        p.d = -1;
        continue;
      }
      let q = 1;
      while (p.at[q] < p.d) q++;
      const k = (p.d - p.at[q - 1]) / (p.at[q] - p.at[q - 1]);
      const [a, b] = [p.t[q - 1], p.t[q]];
      p.m.position.set(a[0] + (b[0] - a[0]) * k, 0.065, a[1] + (b[1] - a[1]) * k);
    }
  });
  return all;
}

// ---- the parts themselves --------------------------------------------------------------------

/** pins to a side */
export function chip(n, d = 5) {
  const w = n * 2;
  const v = new Vox().box(-n, 1, -d / 2 | 0, w, 2, d, CHIP).box(-n + 1, 3, (-d / 2 | 0) + 1, 1, 1, 1, 0x8b97b8);
  const [a, b] = [(-d / 2 | 0) - 1, (-d / 2 | 0) + d];
  for (let i = -n + 1; i < n; i += 2) v.box(i, 0, a, 1, 2, 1, PIN).box(i, 0, b, 1, 2, 1, PIN);
  return v;
}
function resistor(i) {
  const v = new Vox().box(-7, 1, 0, 14, 1, 1, PIN).box(-7, 0, 0, 1, 1, 1, PIN).box(6, 0, 0, 1, 1, 1, PIN).box(-4, 0, -1, 8, 3, 3, 0xe8c48e);
  [0xff5d5d, 0x7a4fd0, 0xffc93c, 0x3ba55c, 0x2b3450].forEach((c, k) => hash(i, k) < 0.75 && v.box(-3 + k * 2 - (k > 3 ? 1 : 0), 0, -1, 1, 3, 3, c));
  return v;
}
function smd(i) {
  const c = [0xb98a56, 0x2a3044, 0xc9a26a][i % 3];
  return new Vox().box(-2, 0, -1, 4, 2, 3, c).box(-3, 0, -1, 1, 2, 3, PIN).box(2, 0, -1, 1, 2, 3, PIN);
}
