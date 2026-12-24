import * as THREE from '../core/three.js';
import { Island, blob, polyDist } from '../world/island.js';
import { Vox, glow, sway } from '../voxel/vox.js';
import { bush, flower, lamp, mix, rock, tree, tuft } from '../voxel/kit.js';
import { title } from '../world/title.js';
import { clamp, damp, hash, lerp, noise, range, smooth } from '../core/utils.js';
import { scatter, strata } from './common.js';

const PINK = [0xffa9c9, 0xff96bd, 0xffc0d8];
const WOOD = [0xc98d52, 0xbd8148, 0xd39a5f];
const DARK = 0x7a4d28;
const STONE = [0xb9bfcc, 0xadb4c2, 0xc4cad6];
const INK = 0x2b3450;
const W = [0xffffff, 0xf0f3f9];

/** How far to the side the view drifts while it moves straight down the page. */
const LEAN = -0.325;
const mid = (z) => z * LEAN;

/** Half the width of the valley at each z: broad at both lakes, narrow in the middle. */
const WIDTH = [[-24, 12], [-19, 14.4], [-13, 16.2], [-6, 15.6], [1, 11.4], [6, 11.8], [12, 13.6], [18, 15.4], [24, 11.5]];
const half = (z) => {
  const i = clamp(WIDTH.findIndex(([q]) => q > z) - 1, 0, WIDTH.length - 2);
  const [a, w] = WIDTH[i];
  const [b, v] = WIDTH[i + 1];
  return lerp(w, v, smooth(range(z, a, b)));
};

const WIDE = {
  title: [-6.6, -20.4],
  stops: [[-4.2, -13], [8, -4.4], [0.4, 3.6], [2.4, 17]],
  pins: [
    { x: 4.6, z: -16.2, w: 10.8, d: 4.6 },
    { x: -12.2, z: -7.4, w: 11, d: 5.1 },
    { x: -8.6, z: 8.2, w: 13, d: 4.2 },
    { x: -17.4, z: 14.3, w: 10.8, d: 5.9 },
  ],
  lakes: [[-4.2, -13, 5.7, 4.3], [8, -4.3, 6.3, 4.4], [2.4, 17.2, 7, 4.5]],
  rivers: [[[-4, -13], [2.8, -8.8], [8, -4.2], [11, 1.4], [9.6, 8], [7.8, 12.6], [3, 17], [1.8, 26]], [[-4, -13], [-9, -12.4], [-14, -10.6]]],
  bridge: [2.8, -8.9],
  path: [[7.6, -25], [3.2, -18], [2.8, -11], [2.8, -6], [1.2, -1.6], [4.8, 1.6], [6, 8], [3.6, 12.6], [-2.4, 12.9], [-5.6, 14.4], [-5.5, 20], [-7.6, 25]],
  trees: [[11.6, -18.2], [13.6, -10.4], [-13.4, -16.2], [-13.4, -9.4], [9.4, 1.8], [-9.6, 2.8], [-9, 7.2], [13.2, 13.4], [-11.4, 12], [-1, -22.6], [10.4, 7]],
  stones: [[-1.6, -17.6], [2.6, -3.2], [-5.6, 3.4], [2.3, 21]],
  lamps: [[1.2, -11.6], [7, 4.4], [6.4, 10.6]],
  entry: [7.6, -23.8],
  exit: [-7.7, 23.6],
};
const TALL = {
  title: [-7.3, -15.6],
  stops: [[-4.4, -8.6], [4.4, -2.6], [-3.6, 4.0], [4.2, 10.2]],
  pins: [],
  lakes: [[0, 1.0, 9.4, 14]],
  rivers: [],
  bridge: [6.4, -10.8],
  path: [],
  trees: [[9.4, -14.4], [-9.8, -11.6], [9.9, 14.2], [-9.6, 15.6], [9.9, -6.8]],
  stones: [[-9.6, -3.6], [9.8, 5.0]],
  lamps: [[-9.9, 7.6]],
  entry: [0, -18.6],
  exit: [0, 18.8],
};

/** A river valley under cherry trees, long enough to scroll along. Every job has its own stop. */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'experience', index);
  const P = ctx.stage.portrait;
  const L = P ? TALL : WIDE;
  isl.def = {
    id: 'experience',
    focus: P ? [0, 0] : [mid(-12.6), -12.6],
    end: P ? undefined : [mid(12.6), 12.6],
    box: P ? [14, 21] : [25, 27],
    reach: P ? { up: 14.5, down: 14.5 } : { up: 19, down: 19 },
    entry: L.entry,
    exit: L.exit,
    pins: Object.fromEntries(L.pins.map((q, i) => [`card${i}`, { fs: 0.5, ...q }])),
    mood: { top: '#ff9ec2', bot: '#fff0ea', sun: '#fff0e2', sunI: 2.65, sky: '#fff0f6', ground: '#ffd0dc', hemiI: 1.6 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, STONE).box(-3, -2, -3, 6, 1, 6, 0x8f97a9).cut(-3, -2, -3, 1, 2, 1).cut(2, -2, 2, 1, 2, 1).set(-1 + s, 0, 0, sway(PINK[s], 1)),
  };
  const rim = P
    ? (x, z) => blob(x, z, 0, 0, 11.6, 19, 0.16, 111, 3)
    : (x, z) => (((x - mid(z)) / half(z)) ** 4 + (z / 23.8) ** 10) ** 0.25 + (noise(x * 0.5, z * 0.5, 111) - 0.5) * 0.24;
  // 0 in the middle of the water, 1 on the shore
  const lake = (x, z) => {
    const ragged = (noise(x * 0.8, z * 0.8, 7) - 0.5) * 0.16;
    let q = 9;
    for (const l of L.lakes) q = Math.min(q, blob(x, z, ...l, 0.1, 7, 2.8));
    for (const r of L.rivers) q = Math.min(q, 1 + (polyDist(r, x, z) - 1.6) / 5 + ragged);
    return q;
  };
  const path = (x, z) => (L.path.length ? polyDist(L.path, x, z) + (noise(x, z, 41) - 0.5) * 0.7 : 9);
  isl.land({
    x0: P ? -14 : -25, x1: P ? 14 : 25, z0: P ? -21 : -27, z1: P ? 21 : 27,
    mask: P
      ? (x, z) => rim(x, z) < 1 || lake(x, z) < 0.97
      : (x, z) => rim(x, z) < 1 || Math.hypot(x - 15.6, z - 5.2) < 1.9 || Math.hypot(x + 16.6, z - 3.4) < 1.5,
    water: (x, z) => lake(x, z) < 1,
    height: (x, z) => {
      const back = P ? -17.1 : -22.4;
      if (z < back + noise(x * 0.3, 5) * 1.3) return 1 + (noise(x * 0.35, 2) > 0.55 ? 1 : 0);
      if (P || lake(x, z) < 1.25) return 0;
      // hills along both sides, highest where the valley is narrow
      const q = rim(x, z) + noise(x * 0.3, z * 0.22, 9) * 0.3;
      return q > 1.16 ? 3 : q > 1.09 ? 2 : q > 1.01 ? 1 : 0;
    },
    top: (x, z, h, wet) => {
      if (wet) return 0x8aa39c;
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      if (lake(x, z) < 1.09) return hash(i, k) < 0.5 ? 0xe9dcc0 : 0xdfcfae;
      if (path(x, z) < 0.85) return hash(i, k, 3) < 0.5 ? 0xead3b4 : 0xdfc5a3;
      const g = noise(x * 0.3, z * 0.3, 18);
      if (hash(i, k, 5) < 0.13) return PINK[(hash(i, k, 6) * 3) | 0];
      return mix(((i >> 1) + (k >> 1)) & 1 ? 0xa5dc7c : 0x9ad372, 0x79c26b, g * 0.7);
    },
    soil: strata([[2, 0xa8704c, 0x9c6644], [4, 0x9aa2b2, 0x8e96a8], [30, 0x8a83a0, 0x7f7896]], 0xc4cad6, 0.05),
  });
  isl.fill({ deep: 0x2aa7c9, shallow: 0x74dde0, light: 0xe2fdff, foam: 0xffffff });
  yield isl; // the ground and its place in the chain are known; the rest can wait
  if (P) for (const p of [[-8.7, -15.9], [-4.4, -17.2], [-2.2, -17.8]]) isl.floor(...p, 1.5); // a way round the title

  title(isl, ['Experience'], { x: L.title[0], z: L.title[1], s: P ? 0.118 : 0.142, depth: 5, face: glow(0xffffff, 3), side: 0xf0568c, tilt: -0.24, tall: 1.2, delay: 0.1 });

  const makers = [pharmacy, dojang, toyshop, team];
  L.stops.forEach(([x, z], i) => stop(isl, ctx, x, z, i, makers[i], { K: P ? 1 : 1.3, float: P || i !== 2 }));
  yield;

  // ---- the valley ----------------------------------------------------------------------------
  const spot = ([a, z]) => [P ? a : mid(z) + a, z]; // on wide screens measured from the middle of the valley
  const crowns = [];
  L.trees.map(spot).forEach(([x, z], i) => {
    const h = 5 + (i % 3);
    const m = isl.mesh(tree(i + 21, { leaf: PINK, trunk: 0x6b4434, h, r: 3.8, blobs: 5 }), { s: 0.27 });
    isl.stand(m, x, z, { solid: 0.8 });
    crowns.push([x, h * 0.27 + 1.2, z]);
    let k = 0;
    isl.hot({
      obj: m, quiet: true, box: [x, 0, z, 2, h * 0.27 + 1.8, 2], lift: 0.05, grow: 0.05,
      onEnter: () => (ctx.audio.rustle(0.6), petals(9)), onClick: () => (ctx.audio.rustle(1), petals(26)),
    });
    const petals = (n) => {
      const p = isl.group.position;
      for (k = 0; k < n; k++) petal(p.x + x + (Math.random() - 0.5) * 2.4, h * 0.27 + 0.8 + Math.random(), p.z + z + (Math.random() - 0.5) * 2.4);
    };
  });
  const petal = (x, y, z) => ctx.particles.add({ x, y, z, vx: 0.8 + Math.random() * 0.6, vy: -0.45, vz: 0.35, size: 0.17, life: 4.4, g: 0.12, float: 0.8, spin: 1.8, color: PINK[(Math.random() * 3) | 0] });
  isl.tick((dt) => {
    if (Math.random() > dt * (P ? 5 : 9)) return;
    const p = isl.group.position;
    const c = crowns[(Math.random() * crowns.length) | 0];
    petal(p.x + c[0] + (Math.random() - 0.5) * 2, c[1], p.z + c[2] + (Math.random() - 0.5) * 2);
  });

  bridge(isl, ...L.bridge, !P);
  L.stones.map(spot).forEach(([x, z]) => isl.put(lantern(), x, z, { solid: 0.4 }));
  L.lamps.forEach(([x, z], i) => isl.put(lamp(13, INK, 0xffd9a0, 2), x, z, { solid: 0.3 }));
  const rafts = L.stops.filter((_, i) => P || i !== 2);
  const wide = P ? 4.6 : 5.4;
  for (const [n, [cx, cz, rx, rz]] of L.lakes.entries())
    for (let i = 0; i < (P ? 26 : 16); i++) {
      const x = cx + (hash(i, 1, n) - 0.5) * rx * 2;
      const z = cz + (hash(i, 2, n) - 0.5) * rz * 1.9;
      const q = lake(x, z);
      if (q > 0.93 || q < 0.42 || rafts.some(([a, b]) => Math.abs(x - a) < wide && Math.abs(z - b) < wide * 0.68)) continue;
      lily(isl, ctx, x, z, i);
    }
  yield;
  const [tx, tz] = L.title;
  const keep = (x, z) =>
    rim(x, z) < 0.96 && lake(x, z) > 1.1 && path(x, z) > 1.15 &&
    !(z > tz - 1 && z < tz + 1.8 && x > tx - 1 && x < tx + 19.4) && Math.hypot(x - L.bridge[0], z - L.bridge[1]) > 3 &&
    (P || Math.hypot(x - L.stops[2][0], z - L.stops[2][1]) > 4.6);
  scatter(isl, P ? 270 : 620, P ? 23.2 : 44, P ? 37 : 47, keep, (x, z, i, r) => {
    if (lake(x, z) < 1.2 && r < 0.4) isl.put(reed(i), x, z);
    else if (r < 0.34) isl.put(tuft(i, [0x7ccb63, 0x66b955], 6, 4), x, z);
    else if (r < 0.52) isl.put(flower(i, [0xffffff, 0xff7fae, 0xb58cff][i % 3]), x, z);
    else if (r < 0.58) isl.put(rock(i, 2.2, STONE, 0x8fd07a), x, z);
    else if (r < 0.63) isl.put(bush(i, 3, PINK), x, z);
  });
  koi(isl, ctx, L.lakes);

  isl.nest = P ? [2.6, 15.4] : [0.6, -4.2];
  yield* isl.raise();
}

/** One stop: a scene on a raft that drifts a little on its rope, or on firm ground. */
function stop(isl, ctx, x, z, i, fill, { K, float }) {
  const g = new THREE.Group();
  g.scale.setScalar(K);
  if (float) {
    const v = new Vox();
    for (let k = -16; k < 16; k += 4) v.box(-26, 1, k, 52, 2, 4, (a, b, c) => (c === k + 3 ? DARK : WOOD[(hash(a >> 4, k) * 3) | 0]));
    v.box(-26, 1, -16, 1, 2, 32, DARK).box(25, 1, -16, 1, 2, 32, DARK);
    for (const a of [-24, -9, 6, 20]) v.cyl('z', a, 0, -17, 34, 2.4, 0x8a5a2f);
    for (const a of [-25, 23]) for (const b of [-15, 13]) v.box(a, 3, b, 2, 5, 2, DARK);
    g.add(isl.mesh(v, { s: 0.125 }));
    // creatures can walk on it
    const top = 0.375 * K - 0.2;
    for (let a = -3.2 * K; a < 3.2 * K; a += 0.5) for (let b = -2 * K; b < 2 * K; b += 0.5) isl.deck(x + a + 0.25, z + b + 0.25, top);
  }
  const y0 = float ? -0.2 : -0.375 * K;
  isl.stand(g, x, z, { abs: true, y: y0, pop: 0.2 + (i % 2) * 0.12, solid: float ? 0 : 1.2 });
  const act = fill(isl, ctx, g, K);
  const h = isl.hot({
    obj: g, free: true, part: i, label: act.label, box: [x, -0.1, z, 6.6 * K, (act.h || 3) * K, 4.2 * K],
    onEnter: () => (act.enter?.(), (dip = -1.6)), onClick: () => (act.click?.(), (dip = -3), float && ctx.audio.splash(0.5)),
  });
  let dip = 0;
  let y = 0;
  let vy = 0;
  h.tick = (dt, t) => {
    act.tick?.(dt, t, h);
    if (!float) return;
    if (dip) {
      vy += dip;
      dip = 0;
    }
    vy += (-y * 60 - vy * 4) * dt;
    y += vy * dt;
    g.position.y = y0 + Math.sin(t * 1.3 + i * 2) * 0.05 + y;
    g.rotation.z = Math.sin(t * 0.9 + i) * 0.014 + y * 0.05;
    g.rotation.x = Math.sin(t * 1.1 + i * 1.7) * 0.012;
  };
}

/** Rexall: a small pharmacy counter. */
function pharmacy(isl, ctx, g) {
  const S = 0.125;
  const at = (v, x, y, z) => {
    const m = isl.mesh(v, { s: S });
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const v = new Vox();
  v.box(-20, 0, -8, 40, 1, 2, INK).box(-20, 1, -9, 40, 17, 2, 0xf4f7fc).box(-20, 1, -7, 1, 17, 4, 0xe2e8f2).box(19, 1, -7, 1, 17, 4, 0xe2e8f2);
  for (const y of [6, 12]) v.box(-19, y, -7, 38, 1, 4, 0xc6cfdf);
  v.box(-16, 0, 3, 32, 6, 5, (a, b, c) => (c === 7 ? (b > 1 && b < 5 && a > -13 && a < 12 ? 0x9fe0c8 : 0xf4f7fc) : 0xe9eef6)).box(-17, 6, 2, 34, 1, 7, WOOD[0]);
  at(v, 0, 0.375, 0);
  const aw = new Vox();
  for (let k = 0; k < 6; k++) aw.box(-22, 5 - k, k * 2, 44, 1, 2, (a) => (Math.floor((a + 40) / 4) & 1 ? 0x35b37e : 0xffffff));
  at(aw, 0, 2.35, -0.9);
  const cross = at(new Vox().box(-2, 0, 0, 4, 10, 2, glow(0x3ed598, 8)).box(-5, 3, 0, 10, 4, 2, glow(0x3ed598, 8)), 0, 3.05, -0.85);
  const bottles = [];
  const cols = [0xff9a3c, 0x3a86ff, 0xff6f91, 0xffc93c, 0x35b37e, 0xb58cff];
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 9; i++) {
      const c = cols[(hash(i, r, 8) * 6) | 0];
      const hh = 3 + (hash(i, r) > 0.6 ? 1 : 0);
      const b = at(new Vox().box(-1, 0, -1, 3, hh, 3, (a, y) => (y === 1 ? 0xffffff : c)).box(-1, hh, -1, 3, 1, 3, 0xffffff), -2.05 + i * 0.5, 0.375 + (r ? 13 : 7) * S, -0.6);
      bottles.push({ m: b, y: b.position.y, i: i + r * 3 });
    }
  const bell = at(new Vox().box(-2, 0, -2, 4, 1, 4, INK).box(-1, 1, -1, 3, 2, 3, 0xffc93c).box(0, 3, 0, 1, 1, 1, 0xffc93c), 1.1, 0.375 + 7 * S, 0.65);
  let t0 = 9;
  const ring = () => {
    t0 = 0;
    ctx.audio.note(19, 0.6, 'bell');
  };
  return {
    label: 'Rexall', h: 4.2, enter: ring, click: ring,
    tick: (dt, t) => {
      t0 += dt;
      for (const b of bottles) {
        const q = clamp((t0 - b.i * 0.05) / 0.35);
        b.m.position.y = b.y + Math.sin(q * Math.PI) * 0.22;
      }
      bell.rotation.z = Math.sin(t0 * 30) * Math.exp(-t0 * 5) * 0.3;
      cross.rotation.y = Math.sin(t * 1.2) * 0.5;
    },
  };
}

/** Taekwondo: mats, a training figure and a board to break. */
function dojang(isl, ctx, g, K) {
  const S = 0.125;
  const put = (v, x, y, z, at, to = g) => {
    const m = isl.mesh(v, { s: S, at });
    m.position.set(x, y, z);
    to.add(m);
    return m;
  };
  put(new Vox().box(-22, 0, -13, 44, 1, 26, (a, b, c) => (Math.max(Math.abs(a + 0.5), Math.abs(c + 0.5) * 1.65) > 17 ? 0xe8505b : ((a >> 3) + (c >> 3)) & 1 ? 0x3a86ff : 0x347ae8)), 0, 0.375, 0);
  // a rack of belts, every colour
  const rack = new Vox().box(-14, 0, 0, 1, 13, 1, DARK).box(13, 0, 0, 1, 13, 1, DARK).box(-14, 12, 0, 28, 1, 1, DARK);
  [0xffffff, 0xffd23f, 0x3ba55c, 0x3a86ff, 0xe8505b, 0x2b3145].forEach((c, i) => rack.box(-12 + i * 4, 4 + (i % 2), 1, 1, 8 - (i % 2), 1, c).box(-10 + i * 4, 5 - (i % 2), 1, 1, 7 + (i % 2), 1, c));
  put(rack, 0, 0.5, -1.5);
  const rig = new THREE.Group();
  rig.position.set(-0.9, 0.5, 0.1);
  rig.rotation.y = Math.PI / 2 - 0.25;
  g.add(rig);
  const body = put(new Vox().box(-3, 0, -2, 6, 7, 4, (a, b, c) => (b === 1 ? 0xe2e7f0 : c === 1 && (a === b - 5 || a === 4 - b) ? 0xd3dae8 : W[0])).box(-2, 7, -2, 4, 4, 4, 0xf2c79a).box(-2, 10, -3, 4, 2, 5, INK).set(-1, 9, 2, INK).set(0, 9, 2, INK), 0, 0.75, 0, [0, 0, 0], rig);
  const limb = (h, foot) => new Vox().box(-1, -h, -1, 2, h, 2, W[1]).box(-1, -h - 1, -1, 2, 1, foot ? 3 : 2, 0xf2c79a);
  const al = put(limb(5), -0.5, 1.5, 0, [0, 0, 0], rig);
  const ar = put(limb(5), 0.5, 1.5, 0, [0, 0, 0], rig);
  const ll = put(limb(5, true), -0.2, 0.8, 0, [0, 0, 0], rig);
  const lr = put(limb(5, true), 0.2, 0.8, 0, [0, 0, 0], rig);
  put(new Vox().box(-1, 0, -5, 2, 1, 10, DARK).box(0, 1, -5, 1, 11, 1, DARK).box(0, 1, 4, 1, 11, 1, DARK), 1.35, 0.5, 0.1);
  // two halves, each hinged on the stand, so the kick folds them away from the foot
  const top = put(new Vox().box(0, -3, -4, 1, 3, 8, WOOD), 1.42, 0.5 + 12 * S, 0.1);
  const bot = put(new Vox().box(0, 0, -4, 1, 3, 8, WOOD), 1.42, 0.5 + 6 * S, 0.1);
  // silver and bronze, from two years of competing
  put(new Vox().box(-5, 0, -1, 10, 1, 3, INK).box(-5, 1, 0, 1, 11, 1, DARK).box(4, 1, 0, 1, 11, 1, DARK).box(-5, 11, 0, 10, 1, 1, DARK), 2.55, 0.5, -1.1);
  const medals = [[0xe8505b, 0xd9e0ec, 0xb9c4d6], [0x3a86ff, 0xd08a4e, 0xb06f38]].map(([ribbon, a, b], i) =>
    put(new Vox().box(-1, -5, 0, 2, 5, 1, ribbon).box(-2, -9, 0, 4, 4, 1, a).box(-1, -8, 1, 2, 2, 1, b), 2.3 + i * 0.52, 0.5 + 11 * S, -1.02));
  let k = 9;
  const kick = () => k > 1.6 && ((k = 0), ctx.audio.whoosh(0.7));
  return {
    label: 'Taekwondo', h: 2.6, enter: kick, click: kick,
    tick: (dt, t, h) => {
      const was = k;
      k += dt;
      if (h.on && k > 2.2) kick();
      const wind = clamp(k / 0.18);
      const hit = clamp((k - 0.18) / 0.12);
      const back = clamp((k - 0.5) / 0.4);
      const leg = k < 1 ? (-0.5 * wind + 2.25 * hit) * (1 - back) : 0;
      lr.rotation.x = -leg;
      rig.rotation.z = 0;
      body.rotation.x = -leg * 0.22;
      al.rotation.x = -0.9 - Math.sin(t * 3) * 0.12;
      ar.rotation.x = -1.3 + leg * 0.6;
      rig.position.y = 0.5 + Math.abs(Math.sin(t * 4.2)) * 0.07 + Math.sin(clamp(k / 0.6) * Math.PI) * 0.2;
      // step in so the foot lands on the board, then step back
      rig.position.x = -0.9 + 1.5 * Math.sin(clamp((k - 0.04) / 0.26) * 1.571) * (0.5 + 0.5 * Math.cos(clamp((k - 0.55) / 0.5) * Math.PI));
      if (was < 0.3 && k >= 0.3) {
        ctx.audio.knock(1);
        ctx.audio.thud(0.5);
        const p = isl.group.position;
        g.getWorldPosition(_v);
        ctx.burst(isl, _v.x - p.x + 1.5 * K, 1.6 * K, _v.z - p.z + 0.1, 14, WOOD, { speed: 3, up: 3.4, size: 0.13 });
      }
      const f = k < 0.3 ? 0 : k < 1.3 ? clamp((k - 0.3) / 0.35) : 1 - clamp((k - 1.3) / 0.25);
      top.rotation.z = f * 1.25;
      bot.rotation.z = -f * 1.25;
      medals.forEach((m, i) => (m.rotation.z = Math.sin(t * 2 + i) * 0.06 + (k < 1.4 ? Math.sin(k * 16 + i) * 0.35 * (1 - k / 1.4) : 0)));
      ll.rotation.x = 0.1;
    },
  };
}
const _v = new THREE.Vector3();

/** Treehouse Toys: a shop up a tree, with a toy train running round the trunk. */
function toyshop(isl, ctx, g) {
  const S = 0.125;
  const put = (v, x, y, z, at) => {
    const m = isl.mesh(v, { s: S, at });
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  const F = 0.375; // the floor
  const LEAF = [0x5fb64a, 0x6cc455, 0x52a640];
  const v = new Vox();
  // track
  for (let a = 0; a < 64; a++) {
    const q = (a / 64) * Math.PI * 2;
    const x = Math.round(Math.cos(q) * 20);
    const z = Math.round(Math.sin(q) * 12);
    v.box(x - 1, 0, z - 1, 2, 1, 2, a % 2 ? 0x8a5a2f : 0xc4cad6);
  }
  // trunk, roots and the deck it holds
  v.cyl('y', 0, -1, 0, 13, 3.4, (a, b, c) => ((a + c + (b >> 2)) & 1 ? 0x7d5233 : 0x6f472b)).box(-5, 0, -2, 10, 2, 4, 0x6f472b).box(-2, 0, -5, 4, 2, 10, 0x6f472b);
  v.box(-14, 12, -8, 28, 1, 17, (a) => WOOD[((a + 20) >> 2) % 3]).box(-14, 11, 8, 28, 1, 1, DARK).box(-14, 11, -8, 1, 1, 17, DARK);
  for (let a = -14; a < 14; a += 3) if (a < 3 || a > 8) v.box(a, 13, 8, 1, 3, 1, DARK);
  v.box(-14, 16, 8, 18, 1, 1, WOOD[0]).box(10, 16, 8, 4, 1, 1, WOOD[0]);
  for (let b = 0; b < 12; b++) v.box(4, b, 9, 1, 1, 1, DARK).box(8, b, 9, 1, 1, 1, DARK).box(4, b - (b % 3), 9, 5, 1, 1, WOOD[1]);
  // the shop
  v.box(-10, 13, -6, 20, 10, 10, (a, b, c) => ((b & 3) === 3 ? 0xf3e2c4 : 0xfff3da)).box(4, 13, 4, 5, 8, 1, 0x3a86ff).set(5, 16, 5, 0xffc93c);
  v.box(-8, 15, 4, 9, 5, 1, glow(0xffe08a, 9)).box(-8, 14, 4, 9, 1, 2, DARK).box(-4, 15, 4, 1, 5, 1, 0xffffff);
  for (const [a, c] of [[-7, 0xff6f91], [-5, 0x35b37e], [-2, 0xff9a3c], [0, 0x6a7cff]]) v.box(a, 15, 5, 1, 2, 1, c);
  for (let k = 0; k < 3; k++) v.box(-10, 22 - k, 4 + k, 20, 1, 1, (a) => (Math.floor((a + 40) / 3) & 1 ? 0xff5d6c : 0xffffff));
  for (let j = 0; j < 7; j++) v.box(-12, 23 + j, -7 + j, 24, 1, 12 - j * 2 + 1, (a) => ((a + j) & 3 ? 0x2f9e8f : 0x278578));
  // crown
  for (const [a, b, c, r] of [[-11, 24, -8, 7], [10, 25, -8, 7.5], [0, 32, -8, 8], [-15, 17, -7, 5], [15, 18, -7, 5]]) v.ball(a, b, c, r, r * 0.8, r * 0.8, LEAF);
  put(v, 0, F, 0);

  const bear = put(new Vox().ball(0, 2.4, 0, 2.6, 2.6, 2.2, [0xb97a45, 0xad6f3c]).ball(0, 6.4, 0, 2.4, 2.2, 2.1, [0xb97a45, 0xad6f3c]).box(-3, 8, -1, 2, 2, 1, 0xad6f3c).box(1, 8, -1, 2, 2, 1, 0xad6f3c).box(-1, 5, 2, 2, 2, 1, 0xf0d3a8).set(-2, 7, 2, INK).set(1, 7, 2, INK).box(-1, 1, 2, 2, 2, 1, 0xf0d3a8), -1.05, F, 0.72);
  const box = put(new Vox().box(-2, 0, -2, 5, 4, 5, (a, b, c) => ((a === -2 || a === 2) && (c === -2 || c === 2) ? 0xffc93c : 0x6a7cff)), 1.45, F, 0.62);
  const jack = put(new Vox().box(0, 0, 0, 1, 3, 1, 0xd3dae8).ball(0.5, 5, 0.5, 2, 2, 2, 0xffffff).box(-1, 6, -1, 3, 2, 3, 0xff5d6c).set(0, 8, 0, 0xffc93c).set(-1, 5, 2, INK).set(1, 5, 2, INK), 1.45, F + 0.3, 0.62);
  const cars = [
    new Vox().box(-2, 1, -3, 4, 3, 6, 0xe8505b).box(-2, 4, -3, 4, 3, 3, 0xe8505b).box(-1, 4, 1, 2, 3, 2, INK).box(-3, 0, -2, 6, 2, 2, INK).box(-3, 0, 1, 6, 2, 2, INK).box(-1, 1, 3, 2, 2, 1, 0xffc93c).box(-3, 7, -4, 6, 1, 5, 0xffc93c),
    new Vox().box(-2, 1, -3, 4, 3, 6, 0x3a86ff).box(-3, 0, -2, 6, 2, 1, INK).box(-3, 0, 1, 6, 2, 1, INK).box(-1, 4, -2, 2, 2, 2, 0xffc93c).box(-1, 4, 1, 2, 1, 1, 0x35b37e),
    new Vox().box(-2, 1, -3, 4, 3, 6, 0x35b37e).box(-3, 0, -2, 6, 2, 1, INK).box(-3, 0, 1, 6, 2, 1, INK).box(-2, 4, -1, 3, 2, 3, 0xff9a3c),
  ].map((q) => put(q, 0, F + S, 0));
  let a = 0;
  let speed = 0.55;
  let k = 9;
  let puff = 0;
  const go = () => {
    k = 0;
    [12, 16, 19].forEach((n, i) => ctx.audio.note(n, 0.4, 'bell', ctx.audio.ac ? ctx.audio.ac.currentTime + i * 0.08 : 0));
  };
  return {
    label: 'Treehouse Toys', h: 4.4, enter: go, click: go,
    tick: (dt, t, h) => {
      k += dt;
      speed = damp(speed, h.on ? 2 : 0.55, 3, dt);
      a += dt * speed;
      cars.forEach((m, i) => {
        const q = a - i * 0.42;
        m.position.x = Math.cos(q) * 2.5;
        m.position.z = Math.sin(q) * 1.5;
        m.rotation.y = Math.atan2(-Math.sin(q) * 2.5, Math.cos(q) * 1.5);
      });
      const up = clamp(k / 0.25);
      const pop = up * (1 - clamp((k - 1.6) / 0.3));
      jack.scale.y = 0.05 + pop * (1 + Math.sin(k * 18) * 0.25 * Math.exp(-k * 2.4));
      jack.rotation.z = Math.sin(k * 14) * 0.3 * Math.exp(-k * 1.6);
      box.rotation.y = Math.sin(clamp(k / 0.4) * Math.PI) * 0.4;
      bear.position.y = F + Math.abs(Math.sin(clamp((k - 0.15) / 0.9) * Math.PI * 2)) * 0.4;
      bear.rotation.y = Math.sin(t * 1.4) * 0.25;
      if ((puff -= dt * speed) < 0) {
        puff = 0.32;
        const p = isl.group.position;
        cars[0].getWorldPosition(_v);
        ctx.particles.add({ x: _v.x, y: _v.y + 1.1, z: _v.z, vy: 1.1, vx: 0.2, size: 0.2, grow: 1.2, life: 1.1, g: 0, spin: 1, color: 0xffffff });
      }
    },
  };
}

/** Design team: a bench with a small drone that takes off when noticed. */
function team(isl, ctx, g) {
  const S = 0.125;
  const put = (v, x, y, z) => {
    const m = isl.mesh(v, { s: S });
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  put(new Vox().box(-21, 0, -8, 42, 1, 2, INK).box(-21, 1, -8, 42, 17, 1, (a, b) => (b % 4 === 2 && (a + 40) % 4 === 1 ? 0x59668a : 0x6d7896)).box(-17, 9, -7, 1, 6, 1, 0xffc93c).box(-14, 8, -7, 1, 7, 1, 0xd3dae8).box(-15, 14, -7, 3, 2, 1, 0xd3dae8).box(-9, 9, -7, 6, 5, 1, 0xf4f7fc).box(-8, 12, -7, 4, 1, 1, 0xff7a3d).box(-8, 10, -7, 3, 1, 1, 0x9aa5ba), 0, 0.375, -0.7);
  put(new Vox().box(-17, 6, -5, 34, 1, 11, WOOD).box(-16, 0, -4, 2, 6, 2, INK).box(14, 0, -4, 2, 6, 2, INK).box(-16, 0, 3, 2, 6, 2, INK).box(14, 0, 3, 2, 6, 2, INK).box(8, 7, -2, 7, 1, 5, 0x9aa5ba).box(8, 8, -3, 7, 5, 1, INK).box(9, 9, -2, 5, 3, 1, glow(0x5fe0ff, 10)).box(-14, 7, 0, 4, 3, 3, 0xff7a3d).box(-13, 10, 1, 2, 1, 1, INK), 0, 0.375, 0.1);
  put(new Vox().box(-5, 0, -5, 10, 9, 10, (a, b) => (b === 8 ? 0xffc93c : 0xe08a3c)), 2.35, 0.375, 0.9).scale.setScalar(0.75);
  const d = new THREE.Group();
  d.add(isl.mesh(new Vox().box(-3, 0, -4, 6, 3, 8, W).box(-2, 3, -2, 4, 2, 4, 0xff7a3d).box(-10, 1, -8, 20, 1, 1, INK).box(-10, 1, 7, 20, 1, 1, INK).box(-1, 1, -8, 2, 1, 16, INK).box(-1, 0, 4, 2, 2, 3, INK), { s: S * 0.8 }));
  const rot = [[-9, -8], [9, -8], [-9, 7], [9, 7]].map(([a, b]) => {
    const m = isl.mesh(new Vox().box(-5, 0, 0, 10, 1, 1, 0xbfe9ff).box(-1, -1, 0, 1, 2, 1, INK), { s: S * 0.8, at: [0, 0, 0.5] });
    m.position.set(a * S * 0.8, 0.32, b * S * 0.8);
    d.add(m);
    return m;
  });
  d.position.set(-0.5, 1.28, 0.15);
  g.add(d);
  let k = 0;
  let a = 0;
  return {
    label: 'Design team', h: 3, enter: () => ctx.audio.servo(0.8), click: () => ctx.audio.servo(1),
    tick: (dt, t, h) => {
      k = damp(k, h.on ? 1 : 0, 3.4, dt);
      a += dt * (2 + k * 40);
      rot.forEach((m, i) => (m.rotation.y = a * (i % 3 ? 1 : -1)));
      d.position.set(-0.5 + Math.sin(t * 1.7) * 0.7 * k, 1.28 + k * 1.7 + Math.sin(t * 3) * 0.08 * k, 0.15 + Math.cos(t * 1.7) * 0.3 * k);
      d.rotation.z = -Math.cos(t * 1.7) * 0.2 * k;
    },
  };
}

function bridge(isl, x, z, turn) {
  const v = new Vox();
  const n = 44;
  for (let i = 0; i < n; i++) {
    const y = Math.round(Math.sin((i / (n - 1)) * Math.PI) * 9);
    v.box(i - n / 2, y, -5, 1, 1, 10, i % 3 === 2 ? 0xb83a3a : 0xd9483f);
    for (const c of [-6, 5]) {
      v.set(i - n / 2, y + 5, c, 0xe8505b);
      if (i % 5 === 1) v.box(i - n / 2, y, c, 1, 6, 1, 0xb83a3a);
    }
  }
  isl.put(v, x, z, { rot: turn ? 1 : 0 });
  // creatures cross it on top
  for (let i = 0; i < n * 0.125; i += 0.5) {
    const h = Math.sin((i / (n * 0.125)) * Math.PI) * 9 * 0.125 + 0.125;
    for (const c of [-0.25, 0.25]) isl.deck(x + (turn ? c : i - (n / 2) * 0.125 + 0.25), z + (turn ? i - (n / 2) * 0.125 + 0.25 : c), h);
  }
}
function lantern() {
  return new Vox().box(-3, 0, -3, 6, 1, 6, STONE).box(-1, 1, -1, 2, 6, 2, STONE).box(-3, 7, -3, 6, 1, 6, STONE).box(-2, 8, -2, 4, 3, 4, (x, y, z) => ((x === -2 || x === 1) && (z === -2 || z === 1) ? 0xadb4c2 : glow(0xffd9a0, 11))).box(-4, 11, -4, 8, 1, 8, 0x8f97a9).box(-2, 12, -2, 4, 1, 4, 0x8f97a9).box(-1, 13, -1, 2, 1, 2, 0x8f97a9);
}
function reed(i) {
  const v = new Vox();
  for (let q = 0; q < 4; q++) {
    const x = ((hash(i, q) * 4) | 0) - 2;
    const z = ((hash(i, q, 2) * 3) | 0) - 1;
    const h = 5 + ((hash(i, q, 3) * 4) | 0);
    for (let y = 0; y < h; y++) v.set(x, y, z, sway(y > h - 3 ? 0x8a5a2f : 0x6bb24e, 1 + (y > 3 ? 1 : 0)));
  }
  return v;
}
function lily(isl, ctx, x, z, i) {
  const v = new Vox().cyl('y', 0, 0, 0, 1, 3.6, [0x4fb45a, 0x43a650]).cut(0, 0, 1, 1, 1, 3);
  if (i % 3 === 0) v.box(-1, 1, -1, 2, 1, 2, 0xffffff).set(-2, 1, 0, PINK[0]).set(1, 1, -1, PINK[0]).set(-1, 1, 1, PINK[1]).set(0, 1, -2, PINK[1]).box(-1, 2, -1, 1, 1, 1, 0xffd23f);
  const m = isl.mesh(v, { s: 0.15 });
  isl.stand(m, x, z, { abs: true, y: -0.2 });
  const h = isl.hot({ obj: m, free: true, quiet: true, box: [x, -0.2, z, 1, 0.4, 1], onEnter: () => ((k = -2.2), ctx.audio.splash(0.2)) });
  let k = 0;
  let y = 0;
  let w = 0;
  h.tick = (dt, t) => {
    w += k + (-y * 50 - w * 5) * dt;
    k = 0;
    y += w * dt;
    m.position.y = -0.2 + y + Math.sin(t * 1.5 + i) * 0.025;
  };
}
/** Fish that circle the rafts and now and then jump. */
function koi(isl, ctx, lakes) {
  const fish = Array.from({ length: lakes.length > 1 ? 7 : 5 }, (_, i) => {
    const c = [0xff7a2e, 0xffffff, 0xffb52e, 0xff5d3c, 0xffffff][i % 5];
    const m = isl.mesh(new Vox().box(-1, 0, -4, 3, 2, 7, (a, b, k) => (k === -1 || k === 0 ? (i % 2 ? 0xff7a2e : 0xffffff) : c)).box(0, 0, -7, 1, 2, 3, c).box(-1, 0, 3, 2, 1, 1, c), { s: 0.11, shadow: false });
    isl.group.add(m);
    return { m, lake: lakes[i % lakes.length], a: hash(i, 9) * 6.28, r: 0.62 + hash(i, 4) * 0.22, s: (0.12 + hash(i, 2) * 0.08) * (i % 2 ? 1 : -1), j: 2 + i * 2.6 };
  });
  isl.tick((dt, t) => {
    for (const f of fish) {
      const [cx, cz, rx, rz] = f.lake;
      f.m.visible = isl.ready(cx, cz);
      if (!f.m.visible) continue;
      f.a += f.s * dt;
      const x = cx + Math.cos(f.a) * rx * f.r;
      const z = cz + Math.sin(f.a) * rz * f.r;
      f.j -= dt;
      const k = f.j < 0 ? clamp(-f.j / 0.75) : 0;
      if (f.j < 0 && !f.up) {
        f.up = true;
        if (isl.near) ctx.audio.splash(0.12);
        ctx.burst(isl, x, -0.15, z, 6, [0xffffff, 0xbdf3ff], { speed: 1.2, up: 2.6, size: 0.11 });
      }
      if (k >= 1) {
        f.j = 5 + Math.random() * 9;
        f.up = false;
        ctx.burst(isl, x, -0.15, z, 7, [0xffffff, 0xbdf3ff], { speed: 1.5, up: 2.8, size: 0.11 });
      }
      f.m.position.set(x, -0.38 + Math.sin(k * Math.PI) * 1.5, z);
      f.m.rotation.set(k ? -Math.cos(k * Math.PI) * 0.9 : 0, Math.atan2(-Math.sin(f.a) * rx * f.s, Math.cos(f.a) * rz * f.s), 0);
    }
  });
}
