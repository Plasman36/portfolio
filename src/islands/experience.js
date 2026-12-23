import * as THREE from '../core/three.js';
import { Island, blob } from '../world/island.js';
import { Vox, glow, sway } from '../voxel/vox.js';
import { bush, flower, lamp, mix, rock, tree, tuft } from '../voxel/kit.js';
import { title } from '../world/title.js';
import { clamp, damp, hash, noise } from '../core/utils.js';
import { scatter, strata } from './common.js';

const PINK = [0xffa9c9, 0xff96bd, 0xffc0d8];
const WOOD = [0xc98d52, 0xbd8148, 0xd39a5f];
const DARK = 0x7a4d28;
const STONE = [0xb9bfcc, 0xadb4c2, 0xc4cad6];
const INK = 0x2b3450;
const W = [0xffffff, 0xf0f3f9];

/** A lake under cherry trees. Each job has its own raft. */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'experience', index);
  const P = ctx.stage.portrait;
  const L = P
    ? { rx: 11.6, rz: 14.8, title: [-7.3, -11.4], rafts: [[-4.2, -4.6], [4.4, 1.4], [-3.4, 7.0]], lake: [0, 1.6, 9.2, 10.6], bridge: [6.4, -6.6], entry: [0, -14.4], exit: [0, 14.6] }
    : { rx: 17, rz: 10.2, title: [-13.8, -6.4], rafts: [[-9.4, -1.3], [0.5, -1.3], [10.2, -1.3]], lake: [0.4, 2.3, 15.2, 6.4], bridge: [10.6, -5.6], entry: [0.4, -9.8], exit: [0, 10.4] };
  isl.def = {
    id: 'experience',
    focus: P ? [0, 0] : [0, 0.4],
    entry: L.entry,
    exit: L.exit,
    pins: Object.fromEntries(L.rafts.map(([x, z], i) => [`card${i}`, { x: x - 3.7, z: z + 4.0, w: 7.7 }])),
    mood: { top: '#ff9ec2', bot: '#fff0ea', sun: '#fff0e2', sunI: 2.65, sky: '#fff0f6', ground: '#ffd0dc', hemiI: 1.6 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, STONE).box(-3, -2, -3, 6, 1, 6, 0x8f97a9).cut(-3, -2, -3, 1, 2, 1).cut(2, -2, 2, 1, 2, 1).set(-1 + s, 0, 0, sway(PINK[s], 1)),
  };
  const rim = (x, z) => blob(x, z, 0, 0, L.rx, L.rz, 0.16, 111, 3);
  const lake = (x, z) => blob(x, z, ...L.lake, 0.17, 7, 2.8);
  isl.land({
    x0: -19, x1: 19, z0: -17, z1: 17,
    mask: (x, z) => rim(x, z) < 1 || lake(x, z) < 0.97,
    water: (x, z) => lake(x, z) < 1,
    height: (x, z) => (z < -L.rz + 1.9 + noise(x * 0.3, 5) * 1.3 ? 1 + (noise(x * 0.35, 2) > 0.55 ? 1 : 0) : 0),
    top: (x, z, h, wet) => {
      if (wet) return 0x8aa39c;
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      if (lake(x, z) < 1.09) return hash(i, k) < 0.5 ? 0xe9dcc0 : 0xdfcfae;
      const g = noise(x * 0.3, z * 0.3, 18);
      if (hash(i, k, 5) < 0.13) return PINK[(hash(i, k, 6) * 3) | 0];
      return mix(((i >> 1) + (k >> 1)) & 1 ? 0xa5dc7c : 0x9ad372, 0x79c26b, g * 0.7);
    },
    soil: strata([[2, 0xa8704c, 0x9c6644], [4, 0x9aa2b2, 0x8e96a8], [30, 0x8a83a0, 0x7f7896]], 0xc4cad6, 0.05),
  });
  isl.fill({ deep: 0x2aa7c9, shallow: 0x74dde0, light: 0xe2fdff, foam: 0xffffff });
  yield isl; // the ground and its place in the chain are known; the rest can wait

  title(isl, ['Experience'], { x: L.title[0], z: L.title[1], s: P ? 0.118 : 0.142, depth: 5, face: glow(0xffffff, 3), side: 0xf0568c, tilt: -0.24, tall: 1.2, delay: 0.1 });

  const makers = [pharmacy, dojang, team];
  L.rafts.forEach(([x, z], i) => raft(isl, ctx, x, z, i, makers[i]));

  yield;
  // ---- shore ---------------------------------------------------------------------------------
  const trees = P ? [[9.4, -10.2], [-9.8, -7.4], [9.9, 9.8], [-9.6, 11.4], [9.9, -2.6]] : [[14.8, -6.2], [7.0, -8.2], [-16.1, -1.3], [-14.6, 7.2], [15.4, 6.6], [-4.6, -8.6]];
  const crowns = [];
  trees.forEach(([x, z], i) => {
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
      if (ctx.reduced) return;
      const p = isl.group.position;
      for (k = 0; k < n; k++) petal(p.x + x + (Math.random() - 0.5) * 2.4, h * 0.27 + 0.8 + Math.random(), p.z + z + (Math.random() - 0.5) * 2.4);
    };
  });
  const petal = (x, y, z) => ctx.particles.add({ x, y, z, vx: 0.8 + Math.random() * 0.6, vy: -0.45, vz: 0.35, size: 0.17, life: 4.4, g: 0.12, float: 0.8, spin: 1.8, color: PINK[(Math.random() * 3) | 0] });
  isl.tick((dt) => {
    if (ctx.reduced || Math.random() > dt * 5) return;
    const p = isl.group.position;
    const c = crowns[(Math.random() * crowns.length) | 0];
    petal(p.x + c[0] + (Math.random() - 0.5) * 2, c[1], p.z + c[2] + (Math.random() - 0.5) * 2);
  });

  bridge(isl, ...L.bridge);
  const stones = P ? [[-9.6, -1.6], [9.8, 4.6]] : [[-15.6, -7.2], [5.6, -7.6], [-9.6, 8.5], [9.0, 8.2]];
  stones.forEach(([x, z]) => isl.put(lantern(), x, z, { solid: 0.4 }));
  for (let i = 0; i < 24; i++) {
    const x = (hash(i, 1) - 0.5) * L.lake[2] * 2;
    const z = L.lake[1] + (hash(i, 2) - 0.5) * L.lake[3] * 1.9;
    const q = lake(x, z);
    if (q > 0.93 || q < 0.42 || L.rafts.some(([a, b]) => Math.abs(x - a) < 4.6 && Math.abs(z - b) < 3.4)) continue;
    lily(isl, ctx, x, z, i);
  }
  yield;
  scatter(isl, 230, L.rx * 2, L.rz * 2, (x, z) => rim(x, z) < 0.95 && lake(x, z) > 1.1 && !(z > L.title[1] - 1 && z < L.title[1] + 1.8 && x < L.title[0] + 19.4) && Math.hypot(x - L.bridge[0], z - L.bridge[1]) > 3, (x, z, i, r) => {
    if (lake(x, z) < 1.2 && r < 0.4) isl.put(reed(i), x, z);
    else if (r < 0.34) isl.put(tuft(i, [0x7ccb63, 0x66b955], 6, 4), x, z);
    else if (r < 0.52) isl.put(flower(i, [0xffffff, 0xff7fae, 0xb58cff][i % 3]), x, z);
    else if (r < 0.58) isl.put(rock(i, 2.2, STONE, 0x8fd07a), x, z);
    else if (r < 0.63) isl.put(bush(i, 3, PINK), x, z);
  });
  koi(isl, ctx, L);
  isl.put(lamp(13, INK, 0xffd9a0, 2), P ? -9.9 : 13.6, P ? 3.6 : 7.4, { solid: 0.3 });

  isl.nest = P ? [2.6, 11.6] : [4.6, -4.7];
  yield* isl.raise();
}

/** Planks on barrels, drifting a little on its own rope. */
function raft(isl, ctx, x, z, i, fill) {
  const g = new THREE.Group();
  const v = new Vox();
  for (let k = -16; k < 16; k += 4) v.box(-26, 1, k, 52, 2, 4, (a, b, c) => (c === k + 3 ? DARK : WOOD[(hash(a >> 4, k) * 3) | 0]));
  v.box(-26, 1, -16, 1, 2, 32, DARK).box(25, 1, -16, 1, 2, 32, DARK);
  for (const a of [-24, -9, 6, 20]) v.cyl('z', a, 0, -17, 34, 2.4, 0x8a5a2f);
  for (const a of [-25, 23]) for (const b of [-15, 13]) v.box(a, 3, b, 2, 5, 2, DARK);
  g.add(isl.mesh(v, { s: 0.125 }));
  isl.stand(g, x, z, { abs: true, y: -0.2, pop: 0.2 + i * 0.12 });
  isl.solids.push([x, z, 0.01]);
  // creatures can walk on it
  for (let a = -3; a < 3; a += 0.5) for (let b = -2; b < 2; b += 0.5) isl.deck(x + a + 0.25, z + b + 0.25, 0.2);
  const act = fill(isl, ctx, g);
  const h = isl.hot({
    obj: g, free: true, part: i, label: act.label, box: [x, -0.1, z, 6.6, act.h || 3, 4.2],
    onEnter: () => (act.enter?.(), (dip = -1.6)), onClick: () => (act.click?.(), (dip = -3), ctx.audio.splash(0.5)),
  });
  let dip = 0;
  let y = 0;
  let vy = 0;
  h.tick = (dt, t) => {
    if (dip) {
      vy += dip;
      dip = 0;
    }
    vy += (-y * 60 - vy * 4) * dt;
    y += vy * dt;
    const s = ctx.reduced ? 0 : 1;
    g.position.y = -0.2 + Math.sin(t * 1.3 + i * 2) * 0.05 * s + y;
    g.rotation.z = Math.sin(t * 0.9 + i) * 0.014 * s + y * 0.05;
    g.rotation.x = Math.sin(t * 1.1 + i * 1.7) * 0.012 * s;
    act.tick?.(dt, t, h);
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
      cross.rotation.y = ctx.reduced ? 0 : Math.sin(t * 1.2) * 0.5;
    },
  };
}

/** Taekwondo: mats, a training figure and a board to break. */
function dojang(isl, ctx, g) {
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
  const top = put(new Vox().box(0, 0, -4, 1, 3, 8, WOOD), 1.42, 0.5 + 9 * S, 0.1);
  const bot = put(new Vox().box(0, -3, -4, 1, 3, 8, WOOD), 1.42, 0.5 + 9 * S, 0.1);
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
      al.rotation.x = -0.9 - Math.sin(t * 3) * 0.12 * (ctx.reduced ? 0 : 1);
      ar.rotation.x = -1.3 + leg * 0.6;
      rig.position.y = 0.5 + (ctx.reduced ? 0 : Math.abs(Math.sin(t * 4.2)) * 0.07) + Math.sin(clamp(k / 0.6) * Math.PI) * 0.2;
      rig.position.x = -0.9 + Math.sin(clamp(k / 0.8) * Math.PI) * 0.75;
      if (was < 0.3 && k >= 0.3) {
        ctx.audio.knock(1);
        ctx.audio.thud(0.5);
        const p = isl.group.position;
        g.getWorldPosition(_v);
        ctx.burst(isl, _v.x - p.x + 1.5, 1.6, _v.z - p.z + 0.1, 12, WOOD, { speed: 3, up: 3.4, size: 0.12 });
      }
      const f = k < 0.3 ? 0 : k < 1.3 ? clamp((k - 0.3) / 0.35) : 1 - clamp((k - 1.3) / 0.25);
      top.rotation.z = -f * 1.3;
      top.position.y = 0.5 + 9 * S + f * 0.12;
      bot.rotation.z = f * 1.0;
      ll.rotation.x = 0.1;
    },
  };
}
const _v = new THREE.Vector3();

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
      a += dt * (2 + k * 40) * (ctx.reduced && !h.on ? 0 : 1);
      rot.forEach((m, i) => (m.rotation.y = a * (i % 3 ? 1 : -1)));
      d.position.set(-0.5 + Math.sin(t * 1.7) * 0.7 * k, 1.28 + k * 1.7 + Math.sin(t * 3) * 0.08 * k, 0.15 + Math.cos(t * 1.7) * 0.3 * k);
      d.rotation.z = -Math.cos(t * 1.7) * 0.2 * k;
    },
  };
}

function bridge(isl, x, z) {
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
  isl.put(v, x, z, { solid: 0 });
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
    m.position.y = -0.2 + y + (ctx.reduced ? 0 : Math.sin(t * 1.5 + i) * 0.025);
  };
}
/** Fish that circle the rafts and now and then jump. */
function koi(isl, ctx, L) {
  const fish = Array.from({ length: 5 }, (_, i) => {
    const c = [0xff7a2e, 0xffffff, 0xffb52e, 0xff5d3c, 0xffffff][i];
    const m = isl.mesh(new Vox().box(-1, 0, -4, 3, 2, 7, (a, b, k) => (k === -1 || k === 0 ? (i % 2 ? 0xff7a2e : 0xffffff) : c)).box(0, 0, -7, 1, 2, 3, c).box(-1, 0, 3, 2, 1, 1, c), { s: 0.11, shadow: false });
    isl.group.add(m);
    return { m, a: hash(i, 9) * 6.28, r: 0.62 + hash(i, 4) * 0.22, s: (0.12 + hash(i, 2) * 0.08) * (i % 2 ? 1 : -1), j: 2 + i * 2.6 };
  });
  isl.tick((dt, t) => {
    const go = isl.state === 'up';
    for (const f of fish) {
      f.m.visible = go;
      if (!go || ctx.reduced) continue;
      f.a += f.s * dt;
      const x = L.lake[0] + Math.cos(f.a) * L.lake[2] * f.r;
      const z = L.lake[1] + Math.sin(f.a) * L.lake[3] * f.r;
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
      f.m.rotation.set(k ? -Math.cos(k * Math.PI) * 0.9 : 0, Math.atan2(-Math.sin(f.a) * L.lake[2] * f.s, Math.cos(f.a) * L.lake[3] * f.s), 0);
    }
  });
}
