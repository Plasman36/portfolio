import * as THREE from '../core/three.js';
import { Island, blob, polyDist } from '../world/island.js';
import { Vox, glow } from '../voxel/vox.js';
import { crate, lamp, mix, pine, rock, shade } from '../voxel/kit.js';
import { title } from '../world/title.js';
import { Spring, clamp, damp, hash, noise } from '../core/utils.js';
import { scatter, strata, toy } from './common.js';

const SNOW = [0xfafdff, 0xf0f7fd];
const RED = 0xe8483f;
const LOG = [0x9a6237, 0x8c5830, 0xa66b3d];
const DARK = 0x5a3820;
const INK = 0x2b3450;
const STONE = [0xb9c4d6, 0xa9b5c9, 0xc6d0df];
const LIGHTS = [0xff5d5d, 0xffc93c, 0x4fd68a, 0x5fc8ff];

/** The snowy end of the line: a post office, and a campfire where all the creatures end up. */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'contact', index);
  const P = ctx.stage.portrait;
  const L = P
    ? { rx: 11.4, rz: 14, title: [-7.3, -11], cabin: [1.2, -4.8], box: [-7.2, -1.2], sled: [7.6, -0.6], board: [-7.2, 5.4], pond: [4.2, 10.6], camp: [0.9, 3.7], entry: [0, -14] }
    : { rx: 16.4, rz: 9.9, title: [-14.2, -6.4], cabin: [9.8, -4.4], box: [5.0, -3.2], sled: [12.4, 1.2], board: [10.6, 5.6], pond: [-7.2, 7.3], camp: [2.9, 3.5], entry: [0, -9.8] };
  isl.def = {
    id: 'contact',
    focus: P ? [0, 0] : [0, 0.3],
    entry: L.entry,
    exit: [0, 9.6],
    pins: {
      row0: { x: -13.8, z: -2.9, w: 11.6, d: 2.5, fs: 0.58 },
      row1: { x: -13.8, z: 0.15, w: 9.4, d: 1.95, fs: 0.5 },
      row2: { x: -13.8, z: 2.6, w: 9.4, d: 1.95, fs: 0.5 },
    },
    mood: { top: '#1c2f6e', bot: '#8fa9e6', sun: '#ffeedd', sunI: 2.2, sky: '#cddaff', ground: '#9db4ee', hemiI: 1.6, aurora: 1, stars: 1, clouds: 0.6 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, SNOW).box(-3, -2, -3, 6, 1, 6, 0x9fc4e4).box(-2, -3, -2, 4, 1, 4, 0x84aed4).cut(-3, -2, -3, 1, 2, 1).cut(2, -2, 2, 1, 2, 1).set(s - 1, 0, 0, SNOW[0]),
  };
  const rim = (x, z) => blob(x, z, 0, 0, L.rx, L.rz, 0.19, 131, 3);
  const pond = (x, z) => Math.hypot((x - L.pond[0]) / 3.3, (z - L.pond[1]) / 1.75) + (noise(x * 0.9, z * 0.9, 2) - 0.5) * 0.25;
  const path = P ? [[0, -15], [-8.6, -7], [-6.4, -0.6], [-2.4, 1], [1.2, -1]] : [[0, -11], [0.2, -5], [0.8, -1.6], [4.6, -1.5], [9.6, -1.4], [9.8, -3]];
  const [fx, fz] = L.camp;
  isl.land({
    x0: -18, x1: 18, z0: -16, z1: 16,
    mask: (x, z) => rim(x, z) < 1 || (!P && Math.hypot(x + 15.4, z - 6.6) < 1.7),
    height: (x, z) => {
      if (pond(x, z) < 1) return 0;
      const back = -L.rz + 2 + noise(x * 0.3, 3) * 1.6;
      if (z < back) return 1 + Math.floor(noise(x * 0.4, z * 0.4, 7) * 2.6);
      if (x > L.rx - 2.4 && noise(x * 0.5, z * 0.5, 4) > 0.45) return 1;
      return 0;
    },
    top: (x, z) => {
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      const q = pond(x, z);
      if (q < 1) return hash(i + k, 3) < 0.12 ? 0xe4f8ff : q > 0.8 ? 0xb5e6f8 : 0x9ddcf5;
      const c = polyDist(path, x, z) < 0.7 ? (hash(i, k) < 0.5 ? 0xd3dfec : 0xc6d4e4) : shade(SNOW[((i >> 1) + (k >> 1)) & 1], -(noise(x * 0.4, z * 0.4, 5) * 0.06));
      // the fire lights the snow around it
      const warm = clamp(1.15 - Math.hypot(x - fx, z - fz) / 5.4 + (hash(i, k, 8) - 0.5) * 0.1);
      return warm > 0.06 ? glow(mix(c, 0xffb866, warm * 0.72), 1 + Math.round(warm * 7)) : c;
    },
    soil: strata([[2, 0xe3eef8, 0xd7e5f2], [2, 0xa8b7cc, 0x9caabf], [4, 0x9fc9ea, 0x92bfe2], [30, 0x7fa9d2, 0x739dc8]], (s) => (s > 0.985 ? glow(0xbff2ff, 6) : 0xc9e4f6), 0.07),
    lip: 0.5,
  });
  yield isl; // the ground and its place in the chain are known; the rest can wait

  const cap = () => SNOW[0];
  title(isl, P ? ['Contact', 'me'] : ['Contact me'], { x: L.title[0], z: L.title[1], gap: 2.1, s: P ? 0.15 : 0.13, depth: 5, face: glow(RED, 2), side: 0xb02f2b, cap, capAll: P ? 0.3 : 0.8, tilt: -0.24, tall: 1.22, delay: 0.1 });

  cabin(isl, ctx, ...L.cabin);
  mailbox(isl, ctx, ...L.box);
  sled(isl, ctx, ...L.sled);
  notice(isl, ctx, ...L.board);
  skater(isl, ctx, ...L.pond);
  campfire(isl, ctx, fx, fz);
  snowman(isl, ctx, ...(P ? [-8.6, 9.6] : [14.2, 7.2]));
  lightTree(isl, ctx, ...(P ? [8.8, -7.6] : [14.8, -1.8]));

  const trees = P ? [[-9.4, -6.6, 12], [9.9, -4.2, 13], [9.8, 5.4, 10], [-10.2, 1.8, 13], [-3.4, 11.8, 11]] : [[15.2, -6.0, 15], [3.4, -8.6, 13], [-1.6, -8.8, 11], [-15.6, -2.2, 13], [-15.4, 3.6, 11], [-13.4, 8.2, 9], [7.4, 8.7, 9], [-1.6, 8.9, 10]];
  trees.forEach(([x, z, h], i) => toy(isl, ctx, pine(i + 3, { h, snow: true }), x, z, { s: 0.2, solid: 0.8, enter: () => ctx.audio.rustle(0.4), poke: ([a, y, b]) => (ctx.audio.rustle(0.9), ctx.burst(isl, a, y * 0.75, b, 26, SNOW, { speed: 1.8, up: 1.6, size: 0.17, life: 1.1, g: 5, spread: 1.4 })) }));
  isl.put(lamp(14, INK, 0xffd98a, 2), P ? 5.2 : 7.4, P ? -1.4 : -0.6, { solid: 0.3 });
  isl.put(lamp(14, INK, 0xffd98a, 2), P ? -4.6 : -1.6, P ? -5.8 : -2.2, { solid: 0.3 });
  const clear = [[...L.cabin, 4.4], [...L.box, 1.9], [...L.sled, 2.4], [...L.board, 2], [...L.camp, 5]];
  yield;
  scatter(isl, 120, L.rx * 2, L.rz * 2, (x, z) => rim(x, z) < 0.92 && pond(x, z) > 1.25 && polyDist(path, x, z) > 1.1 && clear.every(([a, b, r]) => Math.hypot(x - a, z - b) > r) && !(z > L.title[1] - 1.2 && z < L.title[1] + 1.8 && x < L.title[0] + 18.4), (x, z, i, r) => {
    if (r < 0.32) isl.put(new Vox().ball(0, 0.4, 0, 3 + r * 4, 1.6, 2.6 + r * 3, SNOW).paint((a, b, c, q) => (b < 0 ? null : q)), x, z);
    else if (r < 0.42) isl.put(rock(i, 2.4, STONE, SNOW[0]), x, z);
    else if (r < 0.5) isl.put(ice(i), x, z);
    else if (r < 0.56) isl.put(pine(i, { h: 6, snow: true }), x, z, { s: 0.16, solid: 0.4 });
  });

  // snowfall, only while someone is here to see it
  isl.tick((dt) => {
    const f = ctx.stage.focus;
    if (Math.abs(f.z - isl.group.position.z) > 15) return;
    for (let n = dt * 26; n > 0; n--) {
      if (n < 1 && Math.random() > n) break;
      ctx.particles.add({ x: f.x + (Math.random() - 0.5) * (P ? 24 : 40), y: 9, z: f.z + (Math.random() - 0.35) * 26, vx: 0.4, vy: -2, vz: 0, size: 0.1 + Math.random() * 0.1, life: 4.2, g: 0, float: 0.7, spin: 1, color: 0xffffff });
    }
  });
  isl.nest = P ? [-3.8, 1.6] : [-1.3, 0.9];
  yield* isl.raise();
}

const FIRE = [glow(0xfff3b0, 15), glow(0xffc23a, 14), glow(0xff8a2a, 12), glow(0xff5a24, 10)];

/** Log seats around a fire, open towards the viewer. The creatures take it from there. */
function campfire(isl, ctx, x, z) {
  const R = 3;
  const seats = [];
  const open = -0.32; // the direction of the viewer
  for (let j = 0; j < 4; j++) {
    const a = open + 0.95 + j * 1.3;
    const [cx, cz] = [x + Math.sin(a) * R, z + Math.cos(a) * R];
    const [tx, tz] = [Math.cos(a), -Math.sin(a)];
    const m = isl.mesh(new Vox().cyl('x', 0, 0, -15, 30, 2.2, (p, q, r) => (p === -15 || p === 14 ? (Math.hypot(q + 0.5, r + 0.5) < 1.2 ? 0xd9a566 : 0xc98d52) : LOG[(q + 4 + (r >> 1)) % 3 | 0])).box(-9, 1, -2, 6, 1, 3, SNOW).box(5, 1, -1, 5, 1, 3, SNOW), { s: 0.125 });
    isl.stand(m, cx, cz, { y: 0.24, ry: a, pop: 0.3 + j * 0.08 });
    for (const s of [-0.92, 0.92]) {
      const q = [cx + tx * s, cz + tz * s];
      seats.push(q);
      isl.deck(...q, 0.44);
    }
  }
  // and a stump for one more
  const [ux, uz] = [x + Math.sin(open + 5.9) * R, z + Math.cos(open + 5.9) * R];
  isl.stand(isl.mesh(new Vox().cyl('y', 0, 0, 0, 4, 4, (p, q, r) => (q === 3 && Math.hypot(p + 0.5, r + 0.5) < 3 ? 0xd9a566 : LOG[(p + r + 9) % 3 | 0])), { s: 0.125 }), ux, uz, { pop: 0.62 });
  seats.push([ux, uz]);
  isl.deck(ux, uz, 0.5);
  isl.camp = { x, z, seats };

  // ring of stones, crossed logs and embers
  const v = new Vox();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    v.ball(Math.cos(a) * 6.6, 0.8, Math.sin(a) * 6.6, 1.5, 1.4 + hash(i, 3) * 0.6, 1.5, [0x8a93a8, 0x7a8399]);
  }
  v.cyl('y', 0, 0, 0, 1, 5.4, (a, b, c) => (hash(a, c, 6) < 0.45 ? glow(0xff7a2a, 11) : 0x3a2a2c));
  v.box(-6, 1, -1, 12, 2, 2, LOG).box(-1, 2, -6, 2, 2, 12, LOG).box(-4, 1, -4, 2, 3, 2, 0x4a2f22).box(3, 1, 3, 2, 3, 2, 0x4a2f22);
  isl.put(v, x, z, { s: 0.13, solid: 1.1 });
  const tongue = (h, w) => {
    const q = new Vox();
    for (let y = 0; y < h; y++) {
      const r = Math.max(0.6, w * Math.sin(Math.min(1, (y + 1.6) / (h * 0.42)) * 1.57) * (1 - y / h) ** 0.75);
      q.cyl('y', 0, 0, y, 1, r, (a, b, c) => FIRE[Math.min(3, Math.floor((y / h) * 2.6 + Math.hypot(a + 0.5, c + 0.5) / w * 1.5))]);
    }
    return isl.mesh(q, { s: 0.125, shadow: false });
  };
  const flames = [[0, 0, 13, 3.4], [-0.34, 0.12, 8, 2.3], [0.36, -0.06, 9, 2.4], [0.06, 0.36, 6, 2], [-0.05, -0.36, 8, 2.2]].map(([a, b, h, w], i) => {
    const m = tongue(h, w);
    const g = new THREE.Group();
    g.add(m);
    isl.stand(g, x + a, z + b, { y: 0.22, pop: 0.7 });
    return { m, i };
  });
  let flare = 0;
  let crackle = 0;
  const h = isl.hot({
    obj: null, label: 'Campfire', box: [x, 0, z, 2.2, 2, 2.2],
    onEnter: () => ((flare = Math.max(flare, 0.5)), ctx.audio.hiss({ f: 500, to: 1500, d: 0.4, v: 0.12 })),
    onClick: () => {
      flare = 1.4;
      ctx.audio.whoosh(0.8);
      ctx.burst(isl, x, 1, z, 34, [0xffc23a, 0xff8a2a, 0xfff3b0], { speed: 2.6, up: 8, size: 0.13, life: 1.3, g: 5 });
    },
  });
  h.tick = (dt, t) => {
    flare = damp(flare, h.on ? 0.35 : 0, 2.4, dt);
    for (const { m, i } of flames) {
      const w = Math.sin(t * (9 + i * 1.7) + i * 2) * 0.13 + Math.sin(t * (15 + i) + i) * 0.08;
      m.scale.set(1 - w * 0.4 + flare * 0.2, 1 + w + flare * 0.7, 1 - w * 0.4 + flare * 0.2);
      m.rotation.y = Math.floor(t * 7 + i * 1.3) * 1.57; // turns in steps, like a flame in a pixel game
      m.rotation.z = Math.sin(t * 5 + i * 1.9) * 0.07;
    }
    const p = isl.group.position;
    if (Math.random() < dt * (7 + flare * 30)) ctx.particles.add({ x: p.x + x + (Math.random() - 0.5) * 0.8, y: 0.8, z: p.z + z + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 0.7, vy: 2 + Math.random() * 1.6, vz: 0, size: 0.09, life: 1.7, g: 0, float: 0.7, color: FIRE[(Math.random() * 3) | 0] & 0xffffff });
    if (Math.random() < dt * 2) ctx.particles.add({ x: p.x + x, y: 1.9, z: p.z + z, vx: 0.35, vy: 1.1, vz: 0, size: 0.24, grow: 1.4, life: 2.4, g: 0, spin: 0.6, float: 0.2, color: 0xb9c2dd });
    if (isl.near && (crackle -= dt) < 0) {
      crackle = 0.05 + Math.random() ** 2 * 0.7;
      ctx.audio.hiss({ f: 1500 + Math.random() * 3000, q: 3, d: 0.025, v: 0.05 + Math.random() * 0.07, wet: 0.1 });
    }
  };
}

function cabin(isl, ctx, x, z) {
  const S = 0.15;
  const v = new Vox();
  v.box(-16, 0, -10, 32, 2, 20, STONE);
  v.box(-14, 2, -8, 28, 13, 16, (a, b, c) => ((a === -14 || a === 13) && (c === -8 || c === 7) ? DARK : LOG[(b >> 1) % 3]));
  for (let j = 0; j < 10; j++) v.box(-17, 14 + j, -11 + j, 34, 2, 22 - j * 2, (a, b, c) => (b > 14 + j || j === 9 ? SNOW[(a + c) & 1] : 0x5b6fa0));
  v.box(-3, 2, 7, 6, 9, 1, 0x3a78c8).box(-4, 2, 7, 1, 10, 2, 0xffffff).box(3, 2, 7, 1, 10, 2, 0xffffff).box(-4, 11, 7, 8, 1, 2, 0xffffff).set(1, 6, 8, 0xffc93c);
  for (const a of [-12, 6]) v.box(a, 5, 7, 6, 6, 1, 0xffffff).box(a + 1, 6, 8, 4, 4, 1, glow(0xffd36b, 12)).box(a + 3, 6, 8, 1, 4, 1, 0xffffff).box(a - 1, 4, 8, 8, 1, 2, DARK).box(a - 1, 5, 8, 8, 1, 2, SNOW[0]);
  v.box(-15, 6, -3, 1, 6, 6, 0xffffff).box(-15, 7, -2, 1, 4, 4, glow(0xffd36b, 12));
  v.box(7, 18, -6, 5, 9, 5, [0xb5583f, 0xa94f38]).box(6, 27, -7, 7, 1, 7, SNOW[0]).box(8, 27, -5, 3, 1, 3, INK);
  v.box(-5, 2, 10, 10, 1, 3, 0x9a6237);
  // hanging letter sign over the door
  v.box(-5, 15, 10, 10, 6, 1, 0xffffff).box(-5, 15, 10, 10, 1, 1, RED).box(-5, 20, 10, 10, 1, 1, RED).box(-5, 15, 10, 1, 6, 1, RED).box(4, 15, 10, 1, 6, 1, RED);
  for (let i = 0; i < 4; i++) v.set(-4 + i, 19 - i, 11, RED).set(3 - i, 19 - i, 11, RED);
  isl.put(v, x, z, { s: S, solid: 3 });
  isl.solids.push([x - 1.6, z, 1.5], [x + 1.6, z, 1.5]);
  // roof lights
  const bulbs = [];
  for (let i = 0; i < 12; i++) {
    const m = isl.mesh(new Vox().box(0, 0, 0, 1, 2, 1, glow(LIGHTS[i % 4], 14)), { s: S });
    isl.stand(m, x + (-15.5 + i * 2.8) * S, z + 11.1 * S, { y: (13 - Math.abs(Math.sin(i * 1.05)) * 1.6) * S, pop: 0.6 + i * 0.03 });
    bulbs.push(m);
  }
  const h = isl.hot({ obj: null, label: 'Post office', box: [x, 0, z, 4.8, 3.6, 3.2], onEnter: () => [0, 4, 7].forEach((s, i) => ctx.audio.note(s + 12, 0.35, 'bell', ctx.audio.ac ? ctx.audio.ac.currentTime + i * 0.09 : 0)) });
  h.tick = (dt, t) => {
    bulbs.forEach((b, i) => (b.scale.y = (Math.floor(t * (2 + h.heat * 6)) + i) % 3 ? 1 : 0.35));
    if (Math.random() < dt * 3) {
      const p = isl.group.position;
      ctx.particles.add({ x: p.x + x + 9.5 * S, y: 28 * S, z: p.z + z - 3.5 * S, vx: 0.5, vy: 1.3, size: 0.4, grow: 1.2, life: 2.6, g: 0, spin: 0.5, color: 0xffffff });
    }
  };
}

/** Email: the flag goes up, the door drops open and letters fly out. */
function mailbox(isl, ctx, x, z) {
  const S = 0.17;
  isl.put(new Vox().box(-1, 0, -1, 2, 8, 2, DARK).box(-3, 0, -3, 6, 1, 6, SNOW), x, z, { s: S, solid: 0.6 });
  const g = new THREE.Group();
  const v = new Vox().box(-4, 0, -6, 8, 5, 12, RED).box(-3, 5, -6, 6, 2, 12, RED).box(-3, 1, 5, 6, 5, 1, INK).box(-3, 7, -5, 6, 1, 9, SNOW).box(-4, 5, -4, 1, 1, 6, SNOW).box(3, 5, -5, 1, 1, 7, SNOW).box(-4, 0, 5, 8, 1, 1, shade(RED, -0.2));
  g.add(isl.mesh(v, { s: S }));
  const door = isl.mesh(new Vox().box(-3, 0, 0, 6, 6, 1, shade(RED, -0.12)).box(-1, 4, 1, 2, 1, 1, 0xffc93c), { s: S });
  door.position.set(0, S, 6 * S);
  const flag = isl.mesh(new Vox().box(0, 0, 0, 1, 7, 1, 0xffc93c).box(0, 5, 0, 1, 3, 4, 0xffc93c), { s: S, at: [0.5, 0.5, 0.5] });
  flag.position.set(-4.6 * S, 3 * S, -1 * S);
  g.add(door, flag);
  isl.stand(g, x, z, { y: 8 * S, ry: -0.3, pop: 0.4 });
  const letter = isl.mesh(new Vox().box(-4, 0, 0, 8, 5, 1, 0xffffff).set(-3, 4, 1, RED).set(2, 4, 1, RED).set(-2, 3, 1, RED).set(1, 3, 1, RED).box(-1, 2, 1, 2, 1, 1, RED), { s: 0.1, at: [0, 2.5, 0.5] }).shape;
  const mail = Array.from({ length: 6 }, () => {
    const m = isl.mesh(letter);
    m.visible = false;
    isl.group.add(m);
    return { m, t: 9 };
  });
  let k = 0;
  let next = 0;
  let n = 0;
  const h = isl.hot({ obj: g, part: 0, tip: true, label: 'Email me', box: [x, 0, z, 1.8, 2.8, 2.3], lift: 0.1, grow: 0.08, onEnter: () => (ctx.audio.knock(0.7), (next = 0.12)), onClick: () => (location.href = document.querySelector('.isle--contact .row--main')?.href) });
  h.tick = (dt, t) => {
    k = damp(k, h.on ? 1 : 0, 9, dt);
    door.rotation.x = k * 1.75;
    flag.rotation.x = -1.5 + k * 1.5;
    if (h.on && (next -= dt) < 0) {
      next = 0.38;
      const q = mail[n++ % mail.length];
      q.t = 0;
      q.vx = -1.2 + Math.random() * 1.6;
      q.r = Math.random() * 6;
      ctx.audio.paper(0.5);
    }
    for (const q of mail) {
      q.t += dt;
      q.m.visible = q.t < 1.7;
      if (!q.m.visible) continue;
      q.m.position.set(x - 0.35 + q.vx * q.t, 1.9 + q.t * 3.1 - q.t * q.t * 0.9, z + 1.1 + q.t * 1.3);
      q.m.rotation.set(Math.sin(q.t * 5 + q.r) * 0.4, Math.sin(q.t * 4 + q.r) * 0.5, Math.sin(q.t * 6) * 0.3);
      q.m.scale.setScalar(clamp(q.t * 6) * clamp((1.7 - q.t) * 3));
    }
  };
}

/** GitHub: a sled stacked with crates of code. */
function sled(isl, ctx, x, z) {
  const S = 0.14;
  const g = new THREE.Group();
  const v = new Vox();
  for (const a of [-6, 5]) v.box(a, 0, -11, 1, 1, 22, RED).box(a, 1, 10, 1, 2, 2, RED).box(a, 3, 11, 1, 2, 1, RED).box(a, 1, -7, 1, 3, 1, RED).box(a, 1, 5, 1, 3, 1, RED);
  for (let i = -10; i < 9; i += 3) v.box(-7, 4, i, 14, 1, 2, LOG);
  g.add(isl.mesh(v, { s: S }));
  const code = (c, mark) => {
    const q = crate(8, c, shade(c, -0.25));
    for (const [a, b] of mark) q.set(a, b, 4, 0xffffff);
    return q;
  };
  const lt = [[-3, 4], [-2, 5], [-2, 3]];
  const gt = [[2, 4], [1, 5], [1, 3]];
  const sl = [[-1, 3], [0, 5], [-1, 4], [0, 4]];
  const boxes = [
    [code(0x4a5a8a, [...lt, ...gt, ...sl]), 0, 5, 3],
    [code(0x3ba55c, [[-2, 5], [-2, 4], [-2, 3], [-1, 4], [0, 4], [1, 5], [1, 4]]), 0, 5, -5.5],
    [code(0xffc93c, []), 0, 13, -1],
  ].map(([m, a, b, c]) => {
    const o = isl.mesh(m, { s: S });
    o.position.set(a * S, b * S, c * S);
    g.add(o);
    return { o, y: b * S };
  });
  isl.stand(g, x, z, { ry: -0.85, pop: 0.5, solid: 1.3 });
  let t0 = 9;
  const h = isl.hot({ obj: g, part: 1, tip: true, label: 'GitHub', box: [x, 0, z, 3, 3, 2.8], lift: 0.06, grow: 0.03, onEnter: () => ((t0 = 0), ctx.audio.zap(0.6)), onClick: () => document.querySelector('.isle--contact .row[target]')?.click() });
  h.tick = (dt) => {
    t0 += dt;
    boxes.forEach((b, i) => {
      const q = clamp((t0 - i * 0.09) / 0.4);
      const hop = Math.sin(q * Math.PI);
      b.o.position.y = b.y + hop * 0.5;
      b.o.rotation.y = hop * 0.25 * (i % 2 ? -1 : 1);
    });
  };
}

/** Resume: pinned to the town notice board. */
function notice(isl, ctx, x, z) {
  const S = 0.13;
  isl.put(new Vox().box(-11, 0, -1, 2, 17, 2, DARK).box(9, 0, -1, 2, 17, 2, DARK).box(-10, 5, 0, 20, 10, 1, [0xc98d52, 0xbd8148]).box(-13, 17, -3, 26, 1, 6, 0x5b6fa0).box(-13, 18, -3, 26, 1, 6, SNOW).box(-12, 19, -2, 24, 1, 4, SNOW).box(5, 7, 1, 4, 4, 1, 0xffc93c).box(-9, 10, 1, 3, 3, 1, 0x9fd8f0), x, z, { s: S, solid: 1.2 });
  const sheet = new Vox().box(-5, 0, 0, 10, 12, 1, 0xffffff).box(-4, 10, 1, 5, 1, 1, INK);
  for (const [j, w] of [[8, 7], [7, 6], [5, 8], [4, 7], [2, 5]]) sheet.box(-4, j, 1, w, 1, 1, 0x9aa8c2);
  sheet.box(-1, 11, 1, 1, 1, 1, RED);
  const m = isl.mesh(sheet, { s: S, at: [0, 11, 0] });
  isl.stand(m, x - 0.1, z + 0.14, { y: 15.6 * S, pop: 0.55 });
  const k = new Spring(0, 70, 3);
  const h = isl.hot({ obj: m, free: true, part: 2, tip: true, label: 'View resume', box: [x, 0, z + 0.1, 3.3, 2.6, 0.9], onEnter: () => (k.kick(5), ctx.audio.paper(0.7)), onClick: () => ctx.hud.openResume() });
  h.tick = (dt) => {
    m.rotation.z = k.step(dt) * 0.35;
    m.rotation.x = -h.heat * 0.28;
    m.scale.setScalar(1 + h.heat * 0.22);
  };
}

function skater(isl, ctx, x, z) {
  const g = new THREE.Group();
  g.add(isl.mesh(new Vox().box(-3, 0, -2, 6, 8, 5, INK).box(-2, 0, 3, 4, 6, 1, 0xffffff).box(-1, 5, 4, 2, 1, 1, 0xff9a2e).set(-2, 6, 3, 0xffffff).set(1, 6, 3, 0xffffff).box(-4, 4, -3, 8, 1, 7, 0x4fd68a).box(-3, 8, -2, 6, 1, 5, 0x4fd68a).box(-1, 9, 0, 2, 1, 1, 0xffffff).box(-4, 1, -1, 1, 4, 3, 0x222a47).box(3, 1, -1, 1, 4, 3, 0x222a47), { s: 0.1 }));
  isl.stand(g, x, z, { pop: 0.7 });
  let a = 0;
  let spin = 0;
  const h = isl.hot({ obj: g, free: true, label: 'Skater', box: [x, 0, z, 4.6, 1, 2.4], quiet: true, onEnter: () => ((spin = 9), ctx.audio.squeak(0.4, 700)) });
  h.tick = (dt) => {
    a += dt * 0.8;
    spin = Math.max(0, spin - dt * 6);
    g.position.set(x + Math.cos(a) * 2.1, 0, z + Math.sin(a * 2) * 0.62);
    g.rotation.y = Math.atan2(-Math.sin(a) * 2.1, Math.cos(a * 2) * 1.24) + spin * spin * 0.3;
    g.rotation.z = Math.sin(a * 5) * 0.12;
  };
}

function snowman(isl, ctx, x, z) {
  const g = new THREE.Group();
  g.add(isl.mesh(new Vox().ball(0, 3.4, 0, 5, 4.4, 5, SNOW).ball(0, 9.6, 0, 3.8, 3.4, 3.8, SNOW).box(-4, 7, -3, 8, 1, 7, RED).box(2, 3, 4, 2, 4, 1, RED).set(-1, 4, 4, INK).set(-1, 2, 5, INK).box(-10, 6, 0, 5, 1, 1, DARK).box(5, 6, 0, 5, 1, 1, DARK).set(-10, 7, 0, DARK).set(9, 7, 0, DARK), { s: 0.12 }));
  const head = isl.mesh(new Vox().ball(0, 2.6, 0, 3, 2.9, 3, SNOW).set(-2, 3, 2, INK).set(1, 3, 2, INK).box(-1, 2, 3, 1, 1, 3, 0xff8a2a).box(-4, 5, -4, 8, 1, 8, INK).box(-3, 6, -3, 6, 4, 6, INK).box(-3, 6, -3, 6, 1, 6, 0x3a86ff), { s: 0.12 });
  head.position.y = 12.2 * 0.12;
  g.add(head);
  isl.stand(g, x, z, { pop: 0.6, solid: 0.8, ry: -0.3 });
  const k = new Spring(0, 90, 4);
  isl.hot({ obj: g, label: 'Snowman', box: [x, 0, z, 1.6, 2.6, 1.3], grow: 0.03, onEnter: () => (k.kick(6), ctx.audio.boing(0.4, 260)), onClick: () => (k.kick(15), ctx.audio.boing(0.6, 200)), tick: (dt) => ((head.position.y = 12.2 * 0.12 + Math.max(0, k.step(dt)) * 1.2), (head.rotation.y = k.x * 1.6)) });
}

function lightTree(isl, ctx, x, z) {
  isl.put(pine(40, { h: 16, snow: true }), x, z, { s: 0.24, solid: 1 });
  const g = isl.heightAt(x, z);
  const star = isl.mesh(new Vox().box(-1, -3, 0, 2, 7, 1, glow(0xffd84a, 15)).box(-3, 0, 0, 6, 2, 1, glow(0xffd84a, 15)), { s: 0.14 });
  isl.stand(star, x, z, { abs: true, y: g + 4.6, pop: 0.8 });
  const bulbs = [];
  for (let i = 0; i < 20; i++) {
    const t = i / 20;
    const a = i * 2.4;
    const r = (1 - t) * 1.05 + 0.28;
    const m = isl.mesh(new Vox().box(-1, -1, -1, 2, 2, 2, glow(LIGHTS[i % 4], 14)), { s: 0.1 });
    isl.stand(m, x + Math.cos(a) * r, z + Math.sin(a) * r, { abs: true, y: g + 0.75 + t * 3.3, pop: 0.7 + i * 0.03 });
    bulbs.push(m);
  }
  const h = isl.hot({ obj: null, label: 'Lights', box: [x, 0, z, 2.4, 4.6, 2.4], onEnter: () => ctx.audio.note([0, 4, 7, 11][(Math.random() * 4) | 0] + 12, 0.6, 'bell') });
  h.tick = (dt, t) => {
    bulbs.forEach((b, i) => {
      const on = (Math.floor(t * (1.6 + h.heat * 7)) + i) % 4 !== 0;
      b.scale.setScalar(damp(b.scale.x, on ? 1 : 0.4, 14, dt));
    });
    star.rotation.y = t * (0.7 + h.heat * 3);
  };
}
function ice(i) {
  const v = new Vox();
  for (let q = 0; q < 3; q++) v.box(q * 2 - 3, 0, (q % 2) * 2 - 1, 2, 2 + ((hash(i, q) * 6) | 0), 2, glow(q % 2 ? 0xbfeeff : 0xa6e2fb, 3));
  return v;
}
