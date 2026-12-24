import * as THREE from '../core/three.js';
import { Island, blob, polyDist } from '../world/island.js';
import { Vox, glow } from '../voxel/vox.js';
import { Lines } from '../core/batch.js';
import { rock, crate, shade } from '../voxel/kit.js';
import { title } from '../world/title.js';
import { clamp, damp, hash, noise } from '../core/utils.js';
import { beacon, hazard, pipe, scatter, sign, strata, toy } from './common.js';

const W = [0xf4f7fc, 0xe9eef6];
const INK = 0x2b3450;
const GREY = 0x6d7896;
const ORANGE = 0xff7a3d;

/** Moon base: the gunner drone on its launch pad, with every part I worked on around it. */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'ascension', index);
  const P = ctx.stage.portrait;
  const L = P
    ? { rx: 11.4, rz: 15, title: [-7.2, -11.6], pad: [0.2, -1.6], net: [-6.8, 4.4], idx: [6.4, 4.6], hop: [-7.0, 9.8, 2.75], entry: [0, -14], exit: [0, 14.5] }
    : { rx: 16.6, rz: 10, title: [0.7, -5.7], pad: [-6.4, -2.3], net: [-13.2, -1.2], idx: [-13, 4.1], hop: [-11.3, 7.0, 1.8], entry: [-1.5, -9.6], exit: [1.5, 10] };
  isl.def = {
    id: 'ascension',
    focus: P ? [0, 0] : [0, 0.3],
    entry: L.entry,
    exit: L.exit,
    pins: { panel: { x: 1.7, z: -1.2, w: 12.8, d: 7.8, fs: 0.48 } },
    mood: { top: '#1b2a63', bot: '#6f8fe0', sun: '#fff3e0', sunI: 2.7, sky: '#cfdcff', ground: '#8d8fd0', hemiI: 1.45, stars: 1, clouds: 0.35 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, [0xd5dbea, 0xc6cee2]).box(-3, -2, -3, 6, 1, 6, GREY).box(-2, -3, -2, 4, 1, 4, 0x4d5878).box(-1, 0, -1, 2, 1, 2, s ? glow(0x66e3ff, 12) : 0xd5dbea),
  };
  const rim = (x, z) => blob(x, z, 0, 0, L.rx, L.rz, 0.2, 31, 3);
  const [px, pz] = L.pad;
  const craters = P
    ? [[-8, -6.6, 1.5], [8, -7, 1.4], [-3, 12.4, 1.2], [8.6, 0.5, 1.1]]
    : [[-12.6, -7.2, 1.7], [-1.2, 5.0, 1.2], [14, 7, 1.6], [-14.2, 1.6, 0.9], [13.4, -8, 1.3]];
  const inPad = (x, z, r = 4.9) => Math.max(Math.abs(x - px), Math.abs(z - pz), (Math.abs(x - px) + Math.abs(z - pz)) * 0.72) < r;
  isl.land({
    x0: -18, x1: 18, z0: -17, z1: 17,
    mask: (x, z) => rim(x, z) < 1 || (!P && (Math.hypot(x - 16.2, z - 5.4) < 1.6 || Math.hypot(x + 15.8, z + 7.8) < 1.3)),
    height: (x, z) => {
      if (inPad(x, z, 5.2)) return 1;
      for (const [cx, cz, r] of craters) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < r * 0.7) return -1;
        if (d < r * 1.15) return 1;
      }
      const back = -L.rz + 2.2 + noise(x * 0.3, 4) * 1.6;
      if (z < back) return 1 + (noise(x * 0.5, z * 0.5, 6) > 0.5 ? 1 : 0);
      return 0;
    },
    top: (x, z, h) => {
      if (inPad(x, z, 5.2)) {
        const d = Math.max(Math.abs(x - px), Math.abs(z - pz), (Math.abs(x - px) + Math.abs(z - pz)) * 0.72);
        if (d > 4.7) return (Math.floor(x + z + 100) & 1) ? 0xffc93c : INK;
        return ((Math.floor(x) + Math.floor(z)) & 1) ? 0x59668a : 0x526082;
      }
      if (h < 0) return 0x9ca6c6;
      const n = noise(x * 0.35, z * 0.35, 12);
      return shade(hash(Math.floor(x * 2), Math.floor(z * 2)) < 0.5 ? 0xdde4f4 : 0xd3dbee, h > 0 ? 0.25 : (n - 0.5) * 0.24);
    },
    soil: strata([[2, 0xb1bad4, 0xa6b0cc], [4, 0x8a95b8, 0x7f8aad], [30, 0x5f6a92, 0x566188]], (s) => (s > 0.985 ? glow(0x66e3ff, 11) : 0xc9d1e4), 0.05),
    lip: 0.15,
  });
  yield isl; // the ground and its place in the chain are known; the rest can wait

  title(isl, ['Ascension', 'Robotics'], { x: L.title[0], z: L.title[1], s: P ? 0.122 : 0.113, depth: 4, face: glow(0xffffff, 3), side: ORANGE, tilt: -0.24, tall: 1.18, gap: P ? 1.8 : 1.45, delay: 0.1 });
  sign(isl, 'Present', P ? -6.8 : -3.4, P ? -4.8 : -8.0, { wood: 0x3b4666, frame: INK, face: glow(0xffc93c, 8), s: 0.082 });

  launchDrone(isl, ctx, px, pz);
  hoppers(isl, ctx, ...L.hop);
  indexer(isl, ctx, ...L.idx);
  netStand(isl, ctx, ...L.net);

  yield;
  // ---- base clutter --------------------------------------------------------------------
  const spots = P
    ? { dish: [8.6, -4.6], tank: [-8.8, 0.4], rocket: [8.4, -9.4], crate: [8.6, 1.4] }
    : { dish: [-9.8, -8.0], tank: [-14.4, -4.6], rocket: [14.6, -3.2], crate: [-0.6, -5.4] };
  toy(isl, ctx, tank(), ...spots.tank, { solid: 0.8, label: 'Fuel tank', enter: () => ctx.audio.steam(0.4), poke: ([x, y, z]) => (ctx.audio.steam(1), ctx.burst(isl, x, y, z, 14, [0xffffff, 0xdfe8ff], { speed: 1, up: 4, size: 0.24, g: -1, life: 1 })) });
  isl.put(crate(7, 0xf0a04a, INK), ...spots.crate, { solid: 0.6 });
  isl.put(crate(5, 0xe9eef6, GREY), spots.crate[0] + 0.1, spots.crate[1], { y: 0.875 });
  const dish = isl.mesh(dishVox(), { s: 0.12, at: [0, 6, 0] });
  const mast = new Vox().box(-2, 0, -2, 4, 1, 4, GREY).box(-1, 1, -1, 2, 7, 2, INK);
  isl.put(mast, ...spots.dish, { s: 0.12, solid: 0.6 });
  isl.stand(dish, ...spots.dish, { y: 1.15, pop: 0.3 });
  isl.hot({ obj: dish, free: true, label: 'Dish', box: [spots.dish[0], 0, spots.dish[1], 2, 2.4, 1.6], onEnter: () => ctx.audio.chirp(0.4), tick: (dt, t, h) => (dish.rotation.y += dt * (0.25 + h.heat * 4)) });
  rocket(isl, ctx, ...spots.rocket);

  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) isl.put(beacon(0xff9a4a, 4), px + a * 3.9, pz + b * 3.9, { s: 0.125 });
  const free = (x, z) =>
    rim(x, z) < 0.92 && !inPad(x, z, 5.9) && !(z > L.title[1] - 1.2 && z < L.title[1] + 4.4 && x > L.title[0] - 1) &&
    !(Math.abs(x - L.idx[0]) < 2.6 && Math.abs(z - L.idx[1]) < 2) && !(Math.abs(x - L.net[0]) < 2.6 && Math.abs(z - L.net[1]) < 3.4) && !(Math.abs(z - L.hop[1]) < 1.3 && x < 5);
  yield;
  scatter(isl, 130, 33, P ? 29 : 20, free, (x, z, i, r) => {
    if (r < 0.42) isl.put(rock(i, 1.4 + r * 4, [0xb9c2da, 0xacb6d1, 0xc6cee2]), x, z);
    else if (r < 0.56) toy(isl, ctx, crystal(i), x, z, { enter: () => ctx.audio.note([0, 4, 7, 11, 14][i % 5], 0.4, 'bell'), poke: ([a, y, b]) => (ctx.audio.note([12, 16, 19][i % 3], 0.5, 'bell'), ctx.burst(isl, a, y, b, 9, [0x66e3ff, 0xffffff], { speed: 1.6, up: 3.4, size: 0.1, g: 4 })) });
    else if (r < 0.62) isl.put(beacon(0x66e3ff, 3), x, z);
  });
  isl.nest = P ? [4.2, 11.8] : [-0.9, 3.4];
  yield* isl.raise();
}

// ---- the drone ---------------------------------------------------------------------------

function launchDrone(isl, ctx, x, z) {
  const g = new THREE.Group();
  const s = 0.125;
  const body = new Vox();
  body.box(-6, 0, -9, 12, 4, 18, (a, b, c) => (b === 3 ? W[(a + c) & 1] : b === 0 ? 0x232b44 : INK));
  body.cut(-6, 0, -9, 2, 4, 2).cut(4, 0, -9, 2, 4, 2).cut(-6, 0, 7, 2, 4, 2).cut(4, 0, 7, 2, 4, 2);
  body.box(-4, 4, -8, 8, 1, 3, GREY).box(-3, 5, -8, 2, 1, 2, glow(0x5fe0ff, 13)).box(1, 5, -8, 2, 1, 2, glow(0x5fe0ff, 13)).box(-7, 1, -3, 1, 2, 6, ORANGE).box(6, 1, -3, 1, 2, 6, ORANGE);
  body.box(-6, -5, -7, 1, 5, 1, GREY).box(5, -5, -7, 1, 5, 1, GREY).box(-6, -5, 6, 1, 5, 1, GREY).box(5, -5, 6, 1, 5, 1, GREY).box(-6, -6, -9, 1, 1, 18, INK).box(5, -6, -9, 1, 1, 18, INK);
  const core = isl.mesh(body, { s });
  g.add(core);
  const bits = [];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const arm = new Vox();
    arm.line(a * 6 - (a > 0 ? 1 : 0), 1, b * 7, a * 15, 1, b * 14, 0x46527a, 2);
    const cx = a * 20;
    const cz = b * 17;
    arm.cyl('y', cx, cz, 0, 4, 8, (i, j) => (j === 3 ? W[0] : j === 0 ? GREY : a * b > 0 ? ORANGE : W[1]), 6.7);
    arm.cyl('y', cx, cz, 0, 3, 1.6, INK).box(cx - 7, 1, cz - 1, 14, 1, 1, GREY).box(cx - 1, 1, cz - 7, 1, 1, 14, GREY);
    const h = new THREE.Group();
    h.add(isl.mesh(arm, { s }));
    const rotor = isl.mesh(new Vox().box(-6, 0, -1, 12, 1, 2, 0xcfe0f5).box(-1, 0, -1, 2, 2, 2, ORANGE), { s });
    rotor.position.set(cx * s, 3 * s, cz * s);
    h.add(rotor);
    g.add(h);
    bits.push({ o: h, to: [a * 1.3, 0.25, b * 1.0], rotor, sign: a * b });
  }
  const hop = new Vox();
  for (let j = 0; j < 9; j++) {
    const r = 3 + Math.floor(j / 2);
    hop.box(-r, j, -r, r * 2, 1, r * 2, (i, q, k) => (i === -r || i === r - 1 || k === -r || k === r - 1 ? (j === 8 ? ORANGE : j % 3 ? 0xbfd8ff : W[0]) : j === 7 ? (hash(i >> 1, k >> 1) < 0.5 ? 0xffb52e : 0xffc93c) : null));
  }
  const hopper = isl.mesh(hop, { s });
  hopper.position.set(0, 4 * s, 0.1);
  const gun = isl.mesh(new Vox().cyl('z', 0, 0, 0, 15, 2.2, (i, j, k) => (k > 12 ? ORANGE : INK), 1).box(-3, -3, -2, 6, 6, 5, GREY).box(-3, 0, -2, 6, 1, 5, ORANGE), { s });
  gun.position.set(0, -0.2, 0.85);
  g.add(hopper, gun);
  bits.push({ o: hopper, to: [0, 1.7, 0] }, { o: gun, to: [0, -0.1, 1.7] });
  for (const b of bits) b.p = b.o.position.clone();

  const y = 1.1;
  isl.stand(g, x, z, { y, ry: -0.28, pop: 0.2 });
  const y0 = g.position.y;
  let apart = 0;
  let shots = 0;
  let next = 0;
  let spin = 0;
  const h = isl.hot({
    obj: g, free: true, part: 3, label: 'Gunner drone', box: [x, 0.5, z, 7, 3.4, 5.6],
    onEnter: () => ctx.audio.servo(0.7, true),
    onLeave: () => ctx.audio.clang(0.22),
    onClick: () => (shots = 6),
  });
  h.tick = (dt, t) => {
    apart = damp(apart, h.on ? 1 : 0, 7, dt);
    spin += dt * (14 + h.heat * 24);
    g.position.y = y0 + 0.55 * h.heat + Math.sin(t * 1.7) * 0.09 + 0.3;
    g.rotation.z = Math.sin(t * 1.1) * 0.025;
    for (const b of bits) {
      b.o.position.set(b.p.x + b.to[0] * apart, b.p.y + b.to[1] * apart, b.p.z + b.to[2] * apart);
      if (b.rotor) b.rotor.rotation.y = spin * b.sign;
    }
    next -= dt;
    if (shots > 0 && next <= 0) {
      // 120 a minute is one every half second; the demo burst is quicker
      shots--;
      next = 0.12;
      ctx.audio.shot(0.6);
      const p = isl.group.position;
      ctx.particles.add({ x: p.x + x - 0.75, y: g.position.y - 0.1, z: p.z + z + 3.4, vx: -4.6, vy: 1.6, vz: 15, size: 0.34, life: 1.1, g: 7, color: 0xffb52e });
      gun.position.z = 0.55;
    }
    if (Math.floor(t * 3) % 2 && Math.random() < dt * 5) ctx.burst(isl, x + (Math.random() - 0.5) * 6, 0.55, z + (Math.random() - 0.5) * 5, 1, 0xdfe6f5, { speed: 1.6, up: 0.6, size: 0.12, g: 0.5 });
  };
}

/** Six hoppers, bulky to skeletal: same capacity, less and less material. */
function hoppers(isl, ctx, x0, z, gap) {
  const all = [];
  for (let n = 0; n < 6; n++) {
    const v = new Vox();
    const col = [0x7e89a8, 0x8f9ab8, 0xa9b8d8, 0xbfd8ff, 0xffa066, ORANGE][n];
    for (let j = 0; j < 9; j++) {
      const r = 2 + Math.floor(j / 2.4);
      const t = n < 2 ? 1 : 0;
      v.box(-r - t, j + 2, -r - t, (r + t) * 2, 1, (r + t) * 2, (i, q, k) => {
        const ri = r + t;
        const wall = i < -r + 1 || i >= r - 1 || k < -r + 1 || k >= r - 1;
        if (!wall) return j === 7 ? [0xffb52e, 0xffc93c] [(i + k) & 1] : null;
        const rib = j === 0 || j === 8 || ((i === -ri || i === ri - 1) && (k === -ri || k === ri - 1));
        if (n >= 3 && !rib && (i + j + k + 40) % (n === 3 ? 4 : n === 4 ? 3 : 2) === 0) return null;
        return rib ? shade(col, -0.18) : col;
      });
    }
    v.box(-1, 0, -1, 2, 2, 2, INK);
    const m = isl.mesh(v, { s: 0.115 });
    const x = x0 + n * gap;
    isl.put(new Vox().cyl('y', 0, 0, 0, 2, 6, (a, b) => (b ? 0x8b97b8 : 0x59668a)), x, z, { s: 0.125, solid: 0.7 });
    isl.stand(m, x, z, { y: 0.25, pop: 0.4 + n * 0.06 });
    all.push({ m, y: m.position.y, t: 9 });
  }
  const w = gap * 5 + 1.8;
  let n = 0;
  const h = isl.hot({
    obj: null, part: 0, label: 'Six hopper designs', box: [x0 + gap * 2.5, 0, z, w, 1.6, 1.8],
    onEnter: () => all.forEach((a, i) => (a.t = -i * 0.07)),
    onClick: () => all.forEach((a, i) => (a.t = -(5 - i) * 0.05)),
  });
  h.tick = (dt) => {
    all.forEach((a, i) => {
      const was = a.t;
      a.t += dt;
      if (was < 0 && a.t >= 0) ctx.audio.note([0, 2, 4, 7, 9, 12][i], 0.45, 'mallet');
      const k = a.t > 0 && a.t < 0.45 ? Math.sin((a.t / 0.45) * Math.PI) : 0;
      a.m.position.y = a.y + k * (0.5 + i * 0.07);
      a.m.rotation.y = k * 0.5;
    });
  };
}

/** Star-wheel feeder: balls drop from the tube, ride the wheel and roll out one at a time. */
function indexer(isl, ctx, x, z) {
  const base = new Vox();
  base.box(-12, 0, -6, 24, 2, 12, (a, b, c) => (b ? 0x59668a : INK)).box(-12, 2, -6, 24, 1, 1, GREY);
  base.box(-10, 2, -5, 2, 14, 2, GREY).box(-10, 15, -5, 10, 2, 2, GREY);
  base.cyl('y', -3, 0, 2, 2, 7.6, INK).box(4, 2, -2, 8, 1, 1, ORANGE).box(4, 2, 2, 8, 1, 1, ORANGE);
  base.box(8, 2, -5, 3, 5, 2, 0x232b44).box(8, 4, -3, 3, 2, 1, glow(0x63f2a2, 13));
  isl.put(base, x, z, { solid: 1.3 });
  // clear-ish feed tube: just the hoops, so the balls show
  const tube = new Vox();
  for (const j of [8, 12, 16]) tube.cyl('y', -3, -4, j, 1, 2.8, ORANGE, 1.7);
  isl.put(tube, x, z);
  const wheel = new Vox();
  for (let i = -7; i < 7; i++)
    for (let k = -7; k < 7; k++) {
      const r = Math.hypot(i + 0.5, k + 0.5);
      const a = Math.atan2(k + 0.5, i + 0.5);
      if (r > 6.8 || (r > 3.6 && Math.abs(((a / (Math.PI / 4) + 16.5) % 1) - 0.5) < 0.27)) continue;
      wheel.set(i, 0, k, r < 2 ? INK : W[(i + k) & 1]).set(i, 1, k, r < 2 ? ORANGE : W[(i + k + 1) & 1]);
    }
  const w = isl.mesh(wheel, { s: 0.125 });
  isl.stand(w, x - 0.375, z, { y: 0.55 });
  const pellet = isl.mesh(new Vox().ball(0, 0, 0, 1.7, 1.7, 1.7, 0xffb52e), { s: 0.125 }).shape;
  const mk = () => isl.mesh(pellet);
  const col = Array.from({ length: 4 }, mk);
  const roll = Array.from({ length: 4 }, mk);
  for (const b of [...col, ...roll]) isl.chunkAt(x, z).obj.add(b);
  let ph = 0;
  const h = isl.hot({ obj: w, free: true, part: 1, label: 'Indexer', box: [x, 0, z, 3.1, 2.3, 1.7], onEnter: () => ctx.audio.servo(0.6), onClick: () => (boost = 2) });
  let boost = 0;
  let lastN = 0;
  h.tick = (dt) => {
    boost = Math.max(0, boost - dt);
    ph += dt * (2 + h.heat * 3 + boost * 4); // two a second = 120 a minute
    const f = ph % 1;
    const step = Math.floor(ph) + Math.min(1, f * 2.2);
    w.rotation.y = -step * (Math.PI / 4);
    col.forEach((b, i) => b.position.set(x - 0.375, 0.95 + (i + 1 - Math.min(1, f * 2)) * 0.44, z - 0.5));
    roll.forEach((b, i) => {
      const q = (i + f) / 4;
      b.position.set(x + 0.45 + q * 1.4, 0.62 - (q > 0.8 ? (q - 0.8) * 1.6 : 0), z);
      b.rotation.z = -q * 9;
      b.scale.setScalar(q > 0.9 ? (1 - q) * 10 : 1);
    });
    const n = Math.floor(ph);
    if (n !== lastN) {
      lastN = n;
      if (h.on) ctx.audio.tick(0.7);
    }
  };
}

/** Launcher and tensioned net: the ball stretches the mesh and bounces off. */
function netStand(isl, ctx, x, z) {
  const zn = z - 2.6;
  const f = new Vox();
  f.box(-15, 0, -1, 2, 24, 2, ORANGE).box(13, 0, -1, 2, 24, 2, ORANGE).box(-15, 23, -1, 30, 2, 2, W[0]).box(-15, 0, -1, 30, 1, 2, W[1]).box(-16, 0, -4, 4, 1, 8, INK).box(12, 0, -4, 4, 1, 8, INK);
  isl.put(f, x, zn, { solid: 0.4 });
  isl.solids.push([x - 1.7, zn, 0.6], [x + 1.7, zn, 0.6]);
  // the net is a grid of threads whose middle can be pushed back
  const nx = 13;
  const ny = 11;
  const pos = new Float32Array((nx * (ny - 1) + ny * (nx - 1)) * 6);
  const net = new Lines(pos, 0xffffff);
  isl.stand(net, x, zn, { y: 0.16 });
  const pt = (i, j, d) => {
    const u = i / (nx - 1);
    const v = j / (ny - 1);
    const e = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
    return [(u - 0.5) * 3.2, v * 2.66, -d * e * e];
  };
  const draw = (d) => {
    let o = 0;
    const seg = (a, b) => {
      pos.set(a, o);
      pos.set(b, o + 3);
      o += 6;
    };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny - 1; j++) seg(pt(i, j, d), pt(i, j + 1, d));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx - 1; i++) seg(pt(i, j, d), pt(i + 1, j, d));
    net.fresh = true;
  };
  draw(0);
  const gunV = new Vox().box(-3, 0, -3, 6, 2, 7, INK).box(-1, 2, -1, 2, 4, 3, GREY).cyl('z', 0, 7, -8, 11, 2.2, (a, b, c) => (c < -6 ? ORANGE : 0x46527a), 1).box(-2, 5, 1, 4, 4, 3, GREY);
  const gun = isl.mesh(gunV, { s: 0.125 });
  isl.stand(gun, x, z + 1.7, { pop: 0.4, solid: 0.6 });
  const ball = isl.mesh(new Vox().ball(0, 0, 0, 1.7, 1.7, 1.7, 0xffb52e), { s: 0.14 });
  isl.stand(ball, x, z + 0.6, { y: 1.0 });
  let t = 3;
  let d = 0;
  let v = 0;
  const from = z + 0.6;
  const fire = () => {
    if (t < 1.1) return;
    t = 0;
    ctx.audio.shot(0.6);
  };
  const h = isl.hot({ obj: gun, free: true, part: 2, label: 'Protective netting', box: [x, 0, z - 0.6, 4.2, 3.1, 5.4], onEnter: fire, onClick: fire });
  h.tick = (dt) => {
    t += dt;
    if (h.on && t > 1.5) fire();
    const k = t / 0.16;
    ball.visible = t < 1.0;
    if (k < 1) ball.position.set(x, 1.1 + k * 0.4, from + (zn - from) * k);
    else {
      if (k - dt / 0.16 < 1) {
        v = 13;
        ctx.audio.twang(0.8, 2);
      }
      const q = Math.min(1, (t - 0.16) / 0.8);
      ball.position.set(x + q * 0.5, 1.5 - q * q * 1.3 + Math.sin(q * 3.1) * 0.5, zn + Math.max(-d, -0.2) + q * 1.6);
    }
    gun.position.z = z + 1.7 + Math.max(0, 0.25 - t) * 1.6;
    if (Math.abs(d) + Math.abs(v) > 0.004) {
      v += (-d * 420 - v * 7) * Math.min(dt, 0.02);
      d += v * Math.min(dt, 0.02);
      draw(d);
    }
  };
}

/** Click to launch: count down, light up, climb out of view, then come back and land. */
function rocket(isl, ctx, x, z) {
  const v = new Vox();
  for (let j = 0; j < 26; j++) {
    const r = j < 18 ? 3.6 : 3.6 * Math.sqrt(Math.max(0, 1 - ((j - 17) / 9) ** 2)) + 0.4;
    v.cyl('y', 0, 0, j + 3, 1, r, j > 21 ? ORANGE : j === 5 || j === 6 ? INK : W);
  }
  v.box(-1, 14, 3, 2, 3, 1, glow(0x5fe0ff, 11)).cyl('y', 0, 0, 1, 2, 2.4, GREY);
  for (const [a, b] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) for (let j = 0; j < 9; j++) v.box(a * (3 + ((9 - j) >> 1)) - (a > 0 ? 1 : 0), j, b * (3 + ((9 - j) >> 1)) - (b > 0 ? 1 : 0), 1, 1, 1, ORANGE).box(a * 4 - 1, j, b * 4 - 1, 2, 1, 2, ORANGE);
  const m = isl.mesh(v, { s: 0.125 });
  isl.put(new Vox().box(-7, 0, -7, 14, 1, 14, hazard()).box(-6, 0, -6, 12, 1, 12, GREY), x, z, { solid: 1 });
  isl.stand(m, x, z, { y: 0.125, pop: 0.5 });
  const y0 = m.position.y;
  // the exhaust hangs under the engine and only shows while it burns
  const fv = new Vox();
  for (let j = 0; j < 15; j++) fv.cyl('y', 0, 0, -1 - j, 1, 2.9 * (1 - j / 16) ** 0.7, (a, b, c) => (Math.hypot(a + 0.5, c + 0.5) < 1.5 - j * 0.09 ? glow(0xfff3c0, 15) : j < 7 ? glow(0xffc23a, 14) : glow(0xff7a2a, 12)));
  const fire = isl.mesh(fv, { s: 0.125, shadow: false });
  fire.visible = false;
  m.add(fire);
  // three lamps on the corner of the pad count down
  const lamps = [0, 1, 2].map((i) => {
    const at = { x: x - 0.55 + i * 0.55, z: z + 1.02 };
    isl.put(new Vox().box(-1, 0, -1, 2, 2, 2, INK), at.x, at.z);
    const o = isl.mesh(new Vox().box(-1, 0, -1, 2, 2, 2, glow(0xffc93c, 15)), { s: 0.13 });
    isl.stand(o, at.x, at.z, { y: 0.2, pop: 0.6 });
    return o;
  });

  const [GO, AWAY, BACK, DOWN] = [1.5, 5.2, 6.4, 9.2]; // ignition, out of view, back in view, landed
  const TOP = 24;
  let t = 99;
  let count = 0;
  const launch = () => {
    if (t < DOWN) return;
    t = 0;
    count = 0;
    ctx.hud?.label('');
    ctx.audio.servo(0.6);
  };
  const smoke = (y, n, out, size) => {
    const p = isl.group.position;
    for (; n > 0; n--) {
      if (n < 1 && Math.random() > n) break;
      const a = Math.random() * 6.283;
      const s = out * (0.5 + Math.random() * 0.5);
      ctx.particles.add({ x: p.x + x + Math.cos(a) * 0.5, y, z: p.z + z + Math.sin(a) * 0.5, vx: Math.cos(a) * s, vy: 0.3 + Math.random() * 0.9, vz: Math.sin(a) * s, size: size * (0.6 + Math.random() * 0.8), grow: 1.3, life: 1.1 + Math.random() * 1.1, g: -0.4, drag: 1.7, spin: 0.7, color: [0xffffff, 0xe3e8f6, 0xc9d1e8][(Math.random() * 3) | 0] });
    }
  };
  const h = isl.hot({ obj: m, free: true, tip: true, label: 'Launch', box: [x, 0, z, 1.9, 3.7, 1.9], onEnter: () => ctx.audio.steam(0.6), onClick: launch });
  h.tick = (dt, time) => {
    const was = t;
    t += dt;
    lamps.forEach((o, i) => o.scale.setScalar(t < DOWN ? (t > i * 0.42 ? 1.15 : 0.3) : h.on && Math.floor(time * 5) % 3 === i ? 1 : 0.45));
    if (t >= DOWN) {
      if (was < DOWN) {
        ctx.audio.thud(1);
        ctx.audio.coin();
        smoke(0.3, 26, 5, 0.42);
        isl.ripple(x, z, 0.7);
      }
      const k = clamp((t - DOWN) / 0.5);
      const sq = Math.sin(k * Math.PI * 2) * (1 - k) * 0.12; // legs give a little
      m.scale.set(1 + sq, 1 - sq, 1 + sq);
      m.position.y = y0;
      fire.visible = false;
      m.rotation.z = h.on ? Math.sin(t * 50) * 0.012 : 0;
      if (h.on) smoke(0.25, dt * 14, 1.4, 0.2);
      return;
    }
    if (count < 3 && t > count * 0.42) ctx.audio.note(count++ === 2 ? 19 : 12, 0.6, 'bell');
    if (was < GO && t >= GO) {
      ctx.audio.whoosh(1);
      ctx.audio.fanfare();
      ctx.audio.hiss({ f: 180, to: 700, q: 0.4, type: 'lowpass', a: 0.2, d: 3.4, v: 0.6 });
      smoke(0.3, 34, 7, 0.5);
      isl.ripple(x, z, 1.1);
    }
    if (was < BACK && t >= BACK) ctx.audio.hiss({ f: 700, to: 160, q: 0.4, type: 'lowpass', a: 0.5, d: 2.4, v: 0.45 });
    const up = t - GO;
    const down = clamp((t - BACK) / (DOWN - BACK));
    const y = up < 0 ? 0 : t < AWAY ? Math.min(TOP, 0.55 * up * up + 0.32 * up ** 3) : t < BACK ? TOP : TOP * (1 - down) ** 2.6;
    const shake = t < GO ? clamp(t / GO) * 0.02 : t < AWAY ? 0.035 * clamp(1 - up / 2) : 0;
    m.visible = y < TOP - 0.1;
    m.position.y = y0 + y;
    m.rotation.z = Math.sin(t * 57) * shake + (t > BACK ? Math.sin(t * 2.6) * 0.05 * (1 - down) : 0);
    // it crouches before it goes, and stretches as it leaves
    const st = t < GO ? -0.07 * clamp((t - 0.7) / 0.8) : t < AWAY ? 0.08 * clamp(up * 2) : 0;
    m.scale.set(1 - st * 0.6, 1 + st, 1 - st * 0.6);
    const burn = t < GO ? clamp((t - 1.15) / 0.35) * 0.45 : t < AWAY ? 1.15 : t < BACK ? 0 : 0.55 + down * 0.3;
    fire.visible = burn > 0.02;
    fire.scale.set(0.8 + burn * 0.25, burn * (0.85 + Math.sin(t * 61) * 0.18 + Math.sin(t * 37) * 0.1), 0.8 + burn * 0.25);
    fire.rotation.y = Math.floor(t * 18) * 1.57;
    if (t > 0.7 && y < 3) smoke(0.25, dt * (t < GO ? 26 : 90), 3 + burn * 3, 0.42);
    else if (y < TOP - 1 && y > 0) smoke(m.position.y - 0.7, dt * 46, 0.7, 0.36);
    if (t > GO && y < 14 && !ctx.reduced && isl.near) ctx.stage.shake = Math.max(ctx.stage.shake, 0.5 * (1 - y / 14) * (t < AWAY ? 1 : 0.4));
  };
}

function tank() {
  const v = new Vox();
  v.cyl('x', 6, 0, -8, 16, 4.6, (a) => (a === -8 || a === 7 ? GREY : a === -3 || a === 2 ? ORANGE : W[0])).box(-6, 0, -3, 2, 3, 6, INK).box(4, 0, -3, 2, 3, 6, INK);
  return pipe(v, [[7, 6, 0], [11, 6, 0], [11, 0, 0]], 1, GREY);
}
function dishVox() {
  const v = new Vox();
  for (let i = -8; i < 8; i++)
    for (let j = -8; j < 8; j++) {
      const r = Math.hypot(i + 0.5, j + 0.5);
      if (r < 8) v.set(i, j + 9, Math.floor((r * r) / 16), r > 7 ? ORANGE : W[(i + j) & 1]);
    }
  return v.box(0, 9, 1, 1, 1, 5, GREY).box(-1, 8, 6, 2, 2, 2, glow(0x66e3ff, 13)).box(-1, 0, -1, 2, 7, 2, INK);
}
function crystal(i) {
  const v = new Vox();
  const c = i % 2 ? 0x66e3ff : 0x8ff0ff;
  for (let q = 0; q < 3; q++) {
    const h = 2 + ((hash(i, q) * 5) | 0);
    v.box(q * 2 - 2, 0, (q % 2) * 2 - 1, 1, h, 1, glow(c, 7 + q * 2)).set(q * 2 - 2, 0, (q % 2) * 2, glow(c, 6));
  }
  return v;
}
