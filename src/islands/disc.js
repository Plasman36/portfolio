import * as THREE from '../core/three.js';
import { Island, blob, polyDist } from '../world/island.js';
import { Vox, glow } from '../voxel/vox.js';
import { barrel, crate, rock, shade } from '../voxel/kit.js';
import { title } from '../world/title.js';
import { damp, hash, noise } from '../core/utils.js';
import { hazard, pipe, scatter, strata, toy } from './common.js';

const W = [0xf6f3f4, 0xebe7ea];
const INK = 0x2a2338;
const STEEL = [0xa9b1c4, 0x9da6ba];
const IRON = 0x5a5670;
const COPPER = [0xe08a4a, 0xd67d3e];
const RED = 0xe8483f;
const HOT = 0xff8a2a;

/** Volcanic foundry with the four pieces of hardware from DISC Alloys. */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'disc', index);
  const P = ctx.stage.portrait;
  const L = P
    ? { rx: 11.4, rz: 15.4, title: [-6.7, -12.6], printer: [0.6, -2.0], table: [-5.4, 5.2], jig: [4.6, 5.4], test: [-0.6, 11.4], entry: [0, -15], exit: [3, 15] }
    : { rx: 16.4, rz: 9.9, title: [-13.5, -6.3], printer: [6.5, -1.2], table: [13.0, -3.0], jig: [3.6, 6.2], test: [11.8, 4.4], entry: [2.5, -9.8], exit: [1.0, 9.9] };
  isl.def = {
    id: 'disc',
    focus: P ? [0, 0] : [0, 0.2],
    entry: L.entry,
    exit: L.exit,
    pins: { panel: { x: -13.8, z: -2.5, w: 12.2, d: 6.1, fs: 0.48 } },
    mood: { top: '#7a2a54', bot: '#ffa45e', sun: '#ffe2bd', sunI: 2.6, sky: '#ffd9cf', ground: '#ff9a62', hemiI: 1.6, clouds: 0.8 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, [0x6a5d78, 0x5f536d]).box(-3, -2, -3, 6, 1, 6, 0x4b4058).cut(-3, -2, -3, 1, 2, 1).cut(2, -2, 2, 1, 2, 1).set(-1 + s, 0, 0, glow(HOT, 12)).box(-2, -3, -2, 4, 1, 4, glow(0xe0502a, 7)),
  };
  const rim = (x, z) => blob(x, z, 0, 0, L.rx, L.rz, 0.22, 71, 3);
  const river = P ? [[-13, -7.6], [-9.4, -7], [-8.8, -3], [-9.8, 1], [-14, 1.6]] : [[-18, 5.4], [-14.6, 6.0], [-10, 8.0], [-3.6, 7.8], [-1.0, 9.4], [-1.0, 13]];
  const wet = (x, z) => polyDist(river, x, z) < 0.85 + noise(x * 0.8, z * 0.8, 3) * 0.7;
  const spots = [L.printer, L.table, L.jig, L.test];
  const pad = (x, z) => spots.some(([a, b], i) => Math.abs(x - a) < [3.6, 2.8, 2.9, 2.7][i] && Math.abs(z - b) < [2.9, 2.4, 2.0, 2.1][i]);
  isl.land({
    x0: -18, x1: 18, z0: -17, z1: 17,
    mask: (x, z) => rim(x, z) < 1 || (!P && Math.hypot(x - 15.4, z - 8.6) < 1.5),
    water: wet,
    height: (x, z) => {
      if (pad(x, z)) return 0;
      const back = -L.rz + 1.7 + noise(x * 0.35, 9) * 1.7;
      if (z < back) return 1 + Math.floor(noise(x * 0.4, z * 0.4, 3) * 3);
      if (x > L.rx - 2 && noise(x * 0.5, z * 0.5, 6) > 0.4) return 1;
      return 0;
    },
    top: (x, z, h, w) => {
      if (w) return 0xc7401c;
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      if (pad(x, z)) {
        const s = spots.findIndex(([a, b], q) => Math.abs(x - a) < [3.6, 2.8, 2.9, 2.7][q] && Math.abs(z - b) < [2.9, 2.4, 2.0, 2.1][q]);
        const [a, b] = spots[s];
        const e = Math.abs(x - a) > [3.1, 2.3, 2.4, 2.2][s] || Math.abs(z - b) > [2.4, 1.9, 1.5, 1.6][s];
        return e ? ((i + k) & 2 ? 0xffc93c : 0x3b3350) : ((i >> 1) + (k >> 1)) & 1 ? 0x8f86a3 : 0x867d9a;
      }
      const d = polyDist(river, x, z);
      if (d < 2.1) return hash(i, k, 6) < 0.18 ? glow(0xff6a2b, 8) : 0x4b3d55;
      const n = noise(x * 0.4, z * 0.4, 14);
      return shade(hash(i, k) < 0.5 ? 0x7b6d8b : 0x736583, (n - 0.5) * 0.3 + (h > 0 ? 0.08 : 0));
    },
    soil: strata([[2, 0x5d5070, 0x554867], [4, 0x4b4058, 0x443951], [30, 0x3b3249, 0x352c42]], (s) => (s > 0.965 ? glow(0xff6a2b, 10) : 0x6a5d78), 0.07),
    lip: 0.1,
  });
  isl.fill({ deep: 0xff5a1f, shallow: 0xd93a12, light: 0xffd04a, foam: 0xffe28a, lava: true, glow: 0.85 });
  yield isl; // the ground and its place in the chain are known; the rest can wait

  title(isl, P ? ['DISC', 'Alloys'] : ['DISC Alloys'], { x: L.title[0], z: L.title[1], gap: 1.3, s: P ? 0.152 : 0.117, depth: 5, face: glow(0xffffff, 3), side: HOT, tilt: -0.24, tall: 1.25, delay: 0.1 });

  printer(isl, ctx, ...L.printer);
  table(isl, ctx, ...L.table);
  jig(isl, ctx, ...L.jig);
  tester(isl, ctx, ...L.test);

  yield;
  // ---- foundry clutter -------------------------------------------------------------------
  const F = P ? { stack: [8.6, -7.4], anvil: [-7.4, 9.4], ingots: [7.6, 9.6], gas: [8.6, 0.4], crate: [-6.8, -0.6] } : { stack: [8.6, -7.6], anvil: [-0.6, 3.2], ingots: [7.8, 2.6], gas: [1.2, -1.6], crate: [14.8, 1.4] };
  chimney(isl, ctx, ...F.stack);
  const sparks = [0xfff1b8, 0xffc23a, 0xff7a2f];
  toy(isl, ctx, anvil(), ...F.anvil, { solid: 0.6, label: 'Anvil', enter: () => ctx.audio.note(12, 0.35, 'anvil'), poke: ([x, y, z]) => (ctx.audio.clang(0.7), ctx.burst(isl, x, y, z, 20, sparks, { speed: 4.5, up: 5, size: 0.09, life: 0.7 })) });
  toy(isl, ctx, ingots(), ...F.ingots, { solid: 0.7, label: 'Ingots', enter: () => ctx.audio.note(7, 0.35, 'anvil'), poke: ([x, y, z]) => (ctx.audio.coin(), ctx.burst(isl, x, y, z, 12, [0xffcf5a, 0xfff1b8], { speed: 2, up: 5, size: 0.11 })) });
  [[0x3a86ff, 0, 0], [RED, 0.75, 0.1]].forEach(([c, a, b]) => toy(isl, ctx, gas(c), F.gas[0] + a, F.gas[1] + b, { solid: 0.4, label: 'Gas cylinder', enter: () => ctx.audio.steam(0.4), poke: ([x, y, z]) => (ctx.audio.steam(1), ctx.burst(isl, x, y, z, 14, [0xffffff, 0xe6eef7], { speed: 0.9, up: 4.4, size: 0.24, g: -1, life: 0.9 })) }));
  isl.put(crate(7, 0xb9824a), ...F.crate, { solid: 0.6 });
  isl.put(barrel(0x4a5a8a, 0xc6cee2), F.crate[0] + 0.2, F.crate[1] + 1.1, { solid: 0.4 });
  const free = (x, z) =>
    rim(x, z) < 0.93 && !pad(x, z) && !pad(x + 0.7, z) && !pad(x - 0.7, z) && polyDist(river, x, z) > 1.9 && !(z > L.title[1] - 1.2 && z < L.title[1] + 1.8 && x < L.title[0] + 18.6) && Object.values(F).every(([a, b]) => Math.hypot(x - a, z - b) > 1.7);
  yield;
  scatter(isl, 170, L.rx * 2, L.rz * 2, free, (x, z, i, r) => {
    if (r < 0.4) isl.put(rock(i, 1.6 + r * 4, [0x5d5070, 0x54476a, 0x6a5d78]), x, z);
    else if (r < 0.54) isl.put(spike(i), x, z);
    else if (r < 0.6) isl.put(new Vox().box(-2, 0, -2, 4, 1, 4, glow(0xff6a2b, 9)).box(-1, 1, -1, 2, 1, 1, glow(0xffc23a, 12)), x, z);
  });
  // embers over the lava
  isl.tick((dt) => {
    if (Math.random() > dt * 9) return;
    const q = river[1 + ((Math.random() * (river.length - 2)) | 0)];
    const p = isl.group.position;
    ctx.particles.add({ x: p.x + q[0] + (Math.random() - 0.5) * 4, y: 0, z: p.z + q[1] + (Math.random() - 0.5) * 2, vy: 1.5 + Math.random(), size: 0.12, life: 2, g: -0.3, float: 0.6, color: [0xffc23a, 0xff8a2a][(Math.random() * 2) | 0] });
  });
  isl.nest = P ? [1.6, 7.2] : [-0.2, 5.4];
  yield* isl.raise();
}

/** Five axes: the head moves in x, y and z, the table tilts and turns. Coolant loops around it. */
function printer(isl, ctx, x, z) {
  const S = 0.14;
  const f = new Vox();
  f.box(-20, 0, -14, 40, 3, 28, (a, b) => (b === 2 ? 0xcfd5e2 : INK));
  for (const a of [-20, 17]) f.box(a, 3, -14, 3, 24, 3, W).box(a, 3, 11, 3, 24, 3, W);
  f.box(-20, 27, -14, 40, 3, 3, W).box(-20, 27, 11, 40, 3, 3, W).box(-20, 27, -11, 3, 3, 22, W).box(17, 27, -11, 3, 3, 22, W).box(-17, 27, 13, 34, 2, 1, RED);
  f.box(-17, 6, -14, 34, 20, 1, (a, b) => ((a + b) % 6 === 0 ? 0x4a4460 : 0x3f3952));
  // copper cooling loop up the side and across the back
  for (let j = 0; j < 5; j++) f.box(-23, 6 + j * 4, -9, 2, 2, 16, COPPER).box(-23, 6 + j * 4 + 2, j % 2 ? -9 : 5, 2, 2, 2, COPPER);
  isl.put(f, x, z, { s: S, solid: 3 });
  isl.solids.push([x - 1.8, z, 1.6], [x + 1.8, z, 1.6]);
  const fans = [];
  for (let i = 0; i < 2; i++) {
    const box = new Vox().box(-5, -5, 0, 10, 10, 2, INK).cyl('z', 0, 0, 0, 2, 4.4, 0x3f3952);
    isl.put(box, x - 1.2 + i * 2.4 - 0.05, z + 1.96, { s: S, y: 5.2 * S + 0.42 });
    const m = isl.mesh(new Vox().box(-4, -1, 0, 8, 2, 1, 0x9fe8ff).box(-1, -4, 0, 2, 8, 1, 0x9fe8ff).box(-1, -1, 1, 2, 2, 1, W[0]), { s: S, at: [0, 0, 0] });
    isl.stand(m, x - 1.2 + i * 2.4 - 0.05, z + 2.26, { y: 5.2 * S + 0.42 });
    fans.push(m);
  }
  const beam = isl.mesh(new Vox().box(-17, 0, -2, 34, 3, 3, STEEL).box(-17, 3, -1, 34, 1, 1, COPPER[0]), { s: S });
  isl.stand(beam, x, z, { y: 21 * S });
  const head = isl.mesh(new Vox().box(-3, -2, -3, 6, 7, 6, (a, b) => (b > 3 ? RED : W[(a + b) & 1])).box(-2, -4, -2, 4, 2, 4, COPPER).box(-1, -6, -1, 2, 2, 2, glow(HOT, 13)).box(-4, 1, -1, 1, 3, 3, 0x9fe8ff).box(3, 1, -1, 1, 3, 3, 0x9fe8ff), { s: S });
  isl.stand(head, x, z, { y: 21 * S });
  const cradle = new THREE.Group();
  cradle.add(isl.mesh(new Vox().box(-11, -1, -2, 3, 3, 4, IRON).box(8, -1, -2, 3, 3, 4, IRON).box(-9, -3, -5, 18, 2, 10, STEEL), { s: S }));
  const plate = isl.mesh(new Vox().cyl('y', 0, 0, 0, 1, 7, (a, b, c) => ((a >> 1) + (c >> 1)) & 1 ? 0x59668a : 0x505c7e), { s: S });
  plate.position.y = -1 * S;
  // the printed part: a twisted fin block, still warm at the top
  const pv = new Vox();
  for (let j = 0; j < 7; j++) {
    const a = j * 0.22;
    for (let i = -5; i < 5; i++)
      for (let k = -5; k < 5; k++) {
        const u = (i + 0.5) * Math.cos(a) + (k + 0.5) * Math.sin(a);
        const w = -(i + 0.5) * Math.sin(a) + (k + 0.5) * Math.cos(a);
        if (Math.max(Math.abs(u), Math.abs(w)) < 3.6 - j * 0.16 && !(Math.abs(u) < 1.2 && Math.abs(w) < 1.2)) pv.set(i, j + 1, k, j === 6 ? glow(HOT, 12) : j === 5 ? glow(0xe0602a, 6) : STEEL);
      }
  }
  plate.add(isl.mesh(pv, { s: S }));
  cradle.add(plate);
  isl.stand(cradle, x, z, { y: 9.5 * S });
  for (const a of [-1, 1]) isl.put(new Vox().box(a < 0 ? -13 : 10, 3, -3, 3, 8, 6, IRON), x, z, { s: S });
  const h = isl.hot({
    obj: head, free: true, part: 0, label: '5-axis printer cooling', box: [x, 0, z, 6.2, 4.3, 4.2],
    onEnter: () => (ctx.audio.steam(0.8), ctx.audio.servo(0.5)),
    onClick: () => (ctx.audio.steam(1), (gust = 1.2)),
  });
  let gust = 0;
  let a = 0;
  const y0 = 21 * S;
  h.tick = (dt, t) => {
    gust = Math.max(0, gust - dt);
    a += dt * (3 + h.heat * 22 + gust * 14);
    fans.forEach((m, i) => (m.rotation.z = a * (i ? 1 : -1)));
    const q = t * 1.4;
    const px = Math.sin(q) * 0.75;
    const pz = Math.cos(q * 1.3) * 0.45;
    beam.position.z = z + pz;
    head.position.set(x + px, y0 + Math.sin(q * 2.1) * 0.07, z + pz + 0.15);
    cradle.rotation.x = Math.sin(t * 0.7) * 0.22;
    plate.rotation.y = t * 0.6;
    if (Math.random() < dt * (3 + h.heat * 26 + gust * 30))
      ctx.burst(isl, x - 1.3 + Math.random() * 2.6, 0.9 + Math.random() * 0.6, z + 2.5, 1, [0xe4faff, 0xbfefff, 0xffffff], { speed: 0.7, up: 0.7, size: 0.26, g: -0.4, life: 1 });
    if (Math.random() < dt * 6) ctx.burst(isl, head.position.x, y0 - 0.95, head.position.z, 1, [0xffc23a, 0xff8a2a], { speed: 1.4, up: 1.2, size: 0.09, g: 8 });
  };
}

/** Interlocking plates cut on a waterjet, carrying three compressors. */
function table(isl, ctx, x, z) {
  const S = 0.125;
  const v = new Vox();
  v.box(-19, 10, -9, 38, 1, 18, (a, b, c) => (a % 6 === 0 && Math.abs(c) === 7 ? INK : STEEL));
  for (const a of [-16, -2, 13]) {
    v.box(a, 0, -8, 2, 10, 16, (i, j, k) => {
      if (j > 2 && j < 8 && Math.abs(k + 0.5) < 5 && (k + 20) % 5 > 1) return null; // lightening cut-outs
      return 0x8b95ad;
    });
    v.box(a, 11, -5, 2, 1, 2, 0xc6cee2).box(a, 11, 3, 2, 1, 2, 0xc6cee2);
  }
  v.box(-16, 3, -7, 31, 2, 1, 0x7a849c).box(-16, 3, 6, 31, 2, 1, 0x7a849c);
  const t = isl.mesh(v, { s: S });
  isl.stand(t, x, z, { pop: 0.35, solid: 2 });
  const units = [];
  [RED, 0x3a86ff, 0xffc93c].forEach((c, i) => {
    const m = new Vox().cyl('z', 0, 4, -7, 14, 3.6, (a, b, k) => (k === -7 || k === 6 ? shade(c, -0.2) : c)).box(-3, 0, -5, 1, 2, 1, INK).box(2, 0, -5, 1, 2, 1, INK).box(-3, 0, 4, 1, 2, 1, INK).box(2, 0, 4, 1, 2, 1, INK);
    m.box(-2, 8, -4, 4, 3, 5, INK).box(-1, 11, -3, 3, 1, 3, 0x59668a).cyl('z', 0, 9.5, 2, 1, 2.6, STEEL).box(1, 7, 5, 2, 3, 1, COPPER).box(-2, 5, 7, 2, 2, 1, W[0]);
    const q = isl.mesh(m, { s: S });
    isl.stand(q, x + (i - 1) * 1.55, z, { y: 11 * S, pop: 0.5 + i * 0.08 });
    units.push(q);
  });
  const h = isl.hot({ obj: t, part: 1, label: 'Compressor table', box: [x, 0, z, 4.9, 3, 2.4], lift: 0, grow: 0, onEnter: () => ctx.audio.knock(0.8), onClick: () => ctx.audio.clang(0.8) });
  h.tick = (dt, time) => {
    units.forEach((q, i) => {
      const k = 0.25 + h.heat;
      q.position.y = 11 * S + Math.abs(Math.sin(time * 26 + i * 2)) * 0.035 * k;
      q.rotation.z = Math.sin(time * 31 + i) * 0.012 * k;
    });
    if (h.on && Math.random() < dt * 7) (ctx.audio.knock(0.18), ctx.burst(isl, x + (Math.random() - 0.5) * 3, 2.8, z, 1, 0xffffff, { speed: 0.8, up: 1.2, size: 0.2, g: 0 }));
  };
}

/** Self-locking clamps around a glowing workpiece, sized for a gloved hand. */
function jig(isl, ctx, x, z) {
  const S = 0.14;
  const v = new Vox();
  v.box(-14, 0, -8, 28, 2, 16, (a, b, c) => ((a + 40) % 4 === 1 && (c + 40) % 4 === 1 && b === 1 ? INK : STEEL));
  for (const a of [-11, 8]) v.box(a, 2, -4, 3, 5, 8, 0x7a849c).box(a, 7, -4, 3, 2, 2, 0x7a849c).box(a, 7, 2, 3, 2, 2, 0x7a849c);
  v.box(-3, 2, -7, 6, 4, 2, 0x7a849c).box(-3, 2, 5, 6, 3, 2, 0x7a849c);
  isl.put(v, x, z, { s: S, solid: 2 });
  const bar = isl.mesh(new Vox().cyl('x', 0, 0, -13, 26, 2.1, (a) => (Math.abs(a + 0.5) < 3 ? glow(0xffe07a, 14) : Math.abs(a + 0.5) < 6 ? glow(HOT, 12) : Math.abs(a + 0.5) < 9 ? glow(0xd9481c, 7) : 0x8b8296)), { s: S });
  isl.stand(bar, x, z, { y: 9 * S, pop: 0.45 });
  const clamps = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.add(isl.mesh(new Vox().box(-2, 0, -5, 4, 2, 10, RED).box(-1, 2, -1, 2, 4, 2, INK).box(-3, 5, -1, 6, 2, 2, 0xffc93c).box(-2, -2, -5, 4, 2, 1, RED).box(-2, -2, 4, 4, 2, 1, RED), { s: S }));
    isl.stand(g, x + s * 1.36, z, { y: 11.2 * S, pop: 0.55 });
    return { g, s, y: g.position.y };
  });
  const gl = new Vox();
  const LEA = [0xd98b45, 0xcf803b];
  // reaches in from the right: cuff, palm, four fingers, thumb underneath
  gl.box(0, 0, -3, 7, 8, 5, LEA).box(7, -1, -4, 6, 10, 7, [0x8f5a2c, 0x855326]).box(9, -1, -4, 1, 10, 7, 0xffc93c);
  for (let i = 0; i < 4; i++) gl.box(i === 0 || i === 3 ? -4 : -5, i * 2, -3, i === 0 || i === 3 ? 4 : 5, 2, 5, i % 2 ? 0xb9692a : 0xe39a54);
  gl.box(0, -3, -2, 4, 3, 4, LEA[0]).box(-3, -3, -2, 3, 2, 4, LEA[0]);
  const glove = isl.mesh(gl, { s: S * 0.95 });
  isl.stand(glove, x + 2.6, z + 0.6, { y: 1.9, ry: -0.35, pop: 0.65 });
  let k = 0;
  let snap = false;
  const h = isl.hot({ obj: glove, free: true, part: 2, label: 'High-temperature jig', box: [x, 0, z, 4.6, 2.6, 2.6], onEnter: () => ctx.audio.steam(0.5), onClick: () => (ctx.audio.clang(1), sparks(16)) });
  const sparks = (n) => ctx.burst(isl, x, 9 * S, z + 0.2, n, [0xffe07a, 0xffffff, HOT], { speed: 3.4, up: 4.4, size: 0.1, g: 12, life: 0.8 });
  h.tick = (dt, t) => {
    // reach in, turn the clamp, let go
    k = damp(k, h.on ? 1 : 0, 6, dt);
    const work = h.on ? (Math.sin(t * 3) + 1) / 2 : 0;
    glove.position.set(x + 2.9 - k * 0.7, 1.75 + (1 - k) * 0.15 + work * 0.45 * k + Math.sin(t * 1.8) * 0.05, z + 0.6 - k * 0.5);
    glove.rotation.z = k * 0.12;
    const c = clamps[1];
    c.g.position.y = c.y + work * 0.45 * k;
    c.g.rotation.y = work * 0.7 * k;
    if (h.on && work < 0.05 && !snap) {
      snap = true;
      ctx.audio.clang(0.5);
      sparks(9);
    } else if (work > 0.5) snap = false;
  };
}

/** Test frame, half built: crosshead, specimen, scaffolding still up. */
function tester(isl, ctx, x, z) {
  const S = 0.135;
  const v = new Vox();
  v.box(-13, 0, -7, 26, 3, 14, (a, b) => (b === 2 ? 0x8b95ad : INK)).box(-11, 3, -2, 3, 24, 4, STEEL).box(8, 3, -2, 3, 16, 4, STEEL);
  v.box(-9, 26, -2, 9, 2, 4, 0x8b95ad).box(-6, 3, -3, 2, 5, 6, IRON).box(4, 3, -3, 2, 5, 6, IRON).box(-6, 8, -3, 2, 1, 6, 0xd3dae8).box(4, 8, -3, 2, 1, 6, 0xd3dae8);
  isl.put(v, x, z, { s: S, solid: 1.8 });
  // scaffolding
  const sc = new Vox();
  for (const a of [5, 14]) for (const b of [-6, 5]) sc.box(a, 3, b, 1, 23, 1, 0xffc93c);
  sc.box(5, 14, -6, 10, 1, 12, [0xc98d52, 0xbd8148]).box(5, 24, -6, 10, 1, 1, 0xffc93c).box(5, 24, 5, 10, 1, 1, 0xffc93c);
  isl.put(sc, x, z, { s: S });
  const cross = isl.mesh(new Vox().box(-9, 0, -3, 18, 3, 6, (a) => (Math.abs(a + 0.5) > 7 ? RED : 0xd3dae8)).box(-2, -4, -2, 4, 4, 4, IRON).box(-1, -5, -2, 2, 1, 4, 0xe9eef6), { s: S });
  isl.stand(cross, x, z, { y: 16 * S, pop: 0.5 });
  const spec = [];
  for (let i = 0; i < 15; i++) {
    const m = isl.mesh(new Vox().box(0, 0, -2, 1, 1, 4, COPPER), { s: S, at: [0.5, 0, 0] });
    isl.stand(m, x + (i - 7) * S, z, { y: 9 * S });
    spec.push(m);
  }
  isl.put(new Vox().cyl('z', 0, 0, 0, 1, 4, W[0]).cyl('z', 0, 0, 0, 1, 4, INK, 3.4), x - 1.3, z + 0.3, { s: S, y: 20 * S });
  const needle = isl.mesh(new Vox().box(0, 0, 0, 1, 3, 1, RED), { s: S, at: [0.5, 0, 0] });
  isl.stand(needle, x - 1.3, z + 0.5, { y: 20 * S });
  const cone = new Vox().box(-3, 0, -3, 6, 1, 6, INK).box(-2, 1, -2, 4, 2, 4, HOT).box(-1, 3, -1, 2, 1, 2, 0xffffff).box(-1, 4, -1, 2, 2, 2, HOT);
  isl.put(cone, x - 2.4, z + 1.2);
  isl.put(cone, x + 0.4, z + 1.7);
  isl.put(new Vox().box(-8, 5, 0, 16, 3, 1, hazard()).box(-7, 0, 0, 1, 5, 1, 0xd3dae8).box(6, 0, 0, 1, 5, 1, 0xd3dae8), x - 1.0, z + 1.6);
  let k = 0;
  const h = isl.hot({ obj: cross, free: true, part: 3, label: 'Tensile tester, in the works', box: [x, 0, z, 4.2, 3.8, 2.2], onEnter: () => ctx.audio.servo(0.7, false), onClick: () => ctx.audio.clang(0.6) });
  h.tick = (dt, t) => {
    const idle = Math.max(0, Math.sin(t * 0.8)) * 0.35;
    k = damp(k, h.on ? 1 : idle, 3.2, dt);
    cross.position.y = (16 - 2.6 * k - Math.min(k, 0.02) * 10) * S;
    needle.rotation.z = 1.9 - k * 3.4 + (h.on ? Math.sin(t * 40) * 0.05 : 0);
    const bend = Math.max(0, k - 0.18) * 2.6 * S;
    spec.forEach((m, i) => {
      const u = Math.abs(i - 7) / 5;
      m.position.y = 9 * S - bend * Math.max(-0.3, 1 - u * u);
    });
  };
}

function chimney(isl, ctx, x, z) {
  const v = new Vox();
  for (let j = 0; j < 30; j++) v.cyl('y', 0, 0, j, 1, 6.4 - j * 0.1, j % 8 === 7 ? INK : j > 26 ? RED : [0xb5583f, 0xa94f38, 0xbf6248], j > 27 ? 2.4 : 0);
  v.box(-3, 0, 5, 6, 6, 2, INK).box(-2, 0, 6, 4, 4, 1, glow(HOT, 13));
  isl.put(pipe(v, [[6, 14, 0], [13, 14, 0], [13, 0, 0]], 2, COPPER), x, z, { s: 0.14, solid: 1.2 });
  const y = (isl.heightAt(x, z) ?? 0) + 30 * 0.14;
  const h = isl.hot({ obj: null, free: true, label: 'Furnace', box: [x, 0, z, 2, y, 2], onEnter: () => ctx.audio.steam(0.4), onClick: () => (ctx.audio.whoosh(1), ctx.audio.thud(0.6), ctx.burst(isl, x, y, z, 34, [0xff5a2b, 0xffc23a, 0xfff1b8, 0xff8a3a], { speed: 2.6, up: 9, size: 0.26, life: 1, g: 9, spread: 0.7 })) });
  h.tick = (dt) => {
    if (Math.random() > dt * (3.5 + h.heat * 16)) return;
    const p = isl.group.position;
    ctx.particles.add({ x: p.x + x, y, z: p.z + z, vx: 0.5, vy: 1.7, vz: -0.1, size: 0.55, grow: 1.1, life: 2.4, g: 0, spin: 0.6, color: [0xffe9e0, 0xf3d2cc][(Math.random() * 2) | 0] });
  };
}
function anvil() {
  return new Vox().box(-4, 0, -3, 8, 2, 6, [0xa8703c, 0x9c6636]).box(-3, 2, -2, 6, 1, 4, IRON).box(-2, 3, -1, 4, 2, 2, IRON).box(-4, 5, -2, 9, 2, 4, 0x767290).box(5, 5, -1, 3, 1, 2, 0x767290).box(-3, 7, -1, 5, 1, 1, 0x9a6237).box(1, 7, -2, 2, 2, 3, STEEL);
}
function ingots() {
  const v = new Vox();
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3 - j; i++) v.box(-7 + i * 5 + j * 2, j * 2, -4, 4, 2, 8, j === 2 ? glow(HOT, 11) : (a, b) => (b % 2 ? 0xffcf5a : 0xf0b93e));
  return v;
}
function gas(c) {
  return new Vox().cyl('y', 0, 0, 0, 11, 2.2, (a, b) => (b === 8 ? W[0] : c)).cyl('y', 0, 0, 11, 1, 1.5, shade(c, -0.2)).box(-1, 12, -1, 2, 2, 2, 0xd3dae8);
}
function spike(i) {
  const v = new Vox();
  const n = 3 + ((hash(i) * 5) | 0);
  for (let j = 0; j < n; j++) v.box(-Math.ceil((n - j) / 2.4), j * 2, -Math.ceil((n - j) / 2.6), Math.ceil((n - j) / 2.4) * 2, 2, Math.ceil((n - j) / 2.6) * 2, [0x4b4058, 0x5d5070, 0x54476a]);
  return v;
}

