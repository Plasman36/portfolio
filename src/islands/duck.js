import * as THREE from '../core/three.js';
import { Island, blob, polyDist } from '../world/island.js';
import { Vox, glow, sway } from '../voxel/vox.js';
import { barrel, bush, crate, flower, mix, rock, shade, tree, tuft } from '../voxel/kit.js';
import { title } from '../world/title.js';
import { Spring, clamp, hash, noise } from '../core/utils.js';
import { scatter, sign, strata, toy } from './common.js';

const STONE = [0xb9bfcc, 0xadb4c2, 0xc4cad6];
const DARK = 0x868ea1;
const MORTAR = 0x9fa7b7;
const RED = 0xe8505b;
const BLUE = 0x3a86ff;
const WOOD = 0x9a6237;
const INK = 0x232c47;

/** Castle courtyard. Two knight ducks spar on the platforms while a squad trains beside them. */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'duck', index);
  const P = ctx.stage.portrait;
  const L = P
    ? { rx: 11.4, rz: 14.8, title: [-7.3, -11], arena: [0.4, 0.4], train: [-5.6, 9.2], cup: [6.6, 8.6], entry: [0, -14], exit: [1, 14.6], moat: 12.2 }
    : { rx: 16.4, rz: 9.9, title: [1.2, -5.7], arena: [-7.4, -2.6], train: [-10.0, 5.2], cup: [-2.4, 5.6], entry: [-2, -9.6], exit: [3, 10], moat: 8 };
  isl.def = {
    id: 'duck',
    focus: P ? [0, 0] : [0, 0.2],
    entry: L.entry,
    exit: L.exit,
    pins: { panel: { x: 1.4, z: -1.2, w: 12.6, d: 6.6, fs: 0.48 } },
    mood: { top: '#5fb8ff', bot: '#fdf3c4', sun: '#fff0cc', sunI: 2.8, sky: '#e4f3ff', ground: '#d8e7a0', hemiI: 1.5 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, STONE).box(-3, -2, -3, 6, 1, 6, DARK).cut(-3, -2, -3, 1, 2, 1).cut(2, -2, 2, 1, 2, 1).box(-2, -3, -2, 4, 1, 4, 0x6d7488).set(s - 1, 0, 1, sway(0x5cc75f, 1)),
  };
  const [ax, az] = L.arena;
  const rim = (x, z) => blob(x, z, 0, 0, L.rx, L.rz, 0.17, 51, 3.1);
  const path = P ? [[0, -15], [-1, -8], [-8.8, -5], [-8.4, 6], [1, 11], [1, 15]] : [[-2, -10], [-1, -6], [-0.6, 0], [0.4, 5], [3, 10]];
  const moat = (x, z) => {
    const c = L.moat - 0.4 + Math.sin(x * 0.45) * 0.5;
    return Math.abs(z - c) < 0.95 && (P ? x > -20 : x < 9 && x > -20);
  };
  isl.land({
    x0: -18, x1: 18, z0: -17, z1: 17,
    mask: (x, z) => rim(x, z) < 1 || (!P && Math.hypot(x - 15.6, z + 6.6) < 1.7),
    water: (x, z) => moat(x, z),
    height: (x, z) => {
      const back = -L.rz + 1.8 + noise(x * 0.3, 7) * 1.4;
      if (z < back) return 2;
      if (x > L.rx - 3 && z < -1 && noise(x * 0.4, z * 0.4, 8) > 0.42) return 1;
      return 0;
    },
    top: (x, z, h, wet) => {
      if (wet) return 0x7f9a86;
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      const inA = Math.abs(x - ax) < 5.4 && Math.abs(z - az) < 3.7;
      if (inA) return Math.abs(x - ax) > 4.9 || Math.abs(z - az) > 3.2 ? DARK : shade(STONE[(hash(i >> 1, k >> 1) * 3) | 0], ((i >> 1) + (k >> 1)) & 1 ? 0.1 : -0.05);
      if (polyDist(path, x, z) < 0.95) return shade(STONE[(hash(i, k) * 3) | 0], hash(i, k, 3) < 0.3 ? -0.12 : 0.06);
      const g = noise(x * 0.3, z * 0.3, 33);
      return mix(((i >> 1) + (k >> 1)) & 1 ? 0x9ad94e : 0x8fce46, 0x5fb84a, g * 0.7);
    },
    soil: strata([[2, 0xa8703c, 0x9c6636], [3, 0x9aa2b2, 0x8e96a8], [4, 0xa6adbc, 0x969eb0], [30, 0x7c8498, 0x727a8e]], 0xc4cad6, 0.05),
  });
  isl.fill({ deep: 0x2b8fd6, shallow: 0x63cbe8, light: 0xd4f6ff, foam: 0xffffff });
  yield isl; // the ground and its place in the chain are known; the rest can wait

  title(isl, ['Duck', 'Game AI'], { x: L.title[0], z: L.title[1], s: P ? 0.166 : 0.142, depth: 5, face: glow(0xffffff, 3), side: RED, tilt: -0.24, tall: 1.18, gap: 1.3, delay: 0.1 });
  sign(isl, '2024', P ? 4.4 : -3.6, P ? -11.6 : -7.6, { s: 0.082 });

  castle(isl, ctx, P, L);
  arena(isl, ctx, ax, az);
  trainees(isl, ctx, ...L.train);
  trophy(isl, ctx, ...L.cup);

  // drawbridge
  const bridge = new Vox();
  for (let i = 0; i < 20; i++) bridge.box(-7, 0, i, 14, 1, 1, i % 4 === 3 ? 0x7a4d28 : WOOD);
  bridge.box(-8, 1, 0, 1, 2, 20, 0x59606b).box(7, 1, 0, 1, 2, 20, 0x59606b);
  isl.put(bridge, P ? 1 : 2.0, L.moat - 1.7, { abs: true, y: 0.02 });

  const free = (x, z) =>
    rim(x, z) < 0.92 && Math.abs(z - L.moat + 0.4) > 2 && polyDist(path, x, z) > 1.3 && !(Math.abs(x - ax) < 6.2 && Math.abs(z - az) < 4.6) &&
    !(z > L.title[1] - 1.2 && z < L.title[1] + 4.4 && x > L.title[0] - 0.6 && x < L.title[0] + 13.4) && !(Math.abs(x - L.train[0]) < 4.4 && Math.abs(z - L.train[1]) < 2.4) && !(Math.abs(x - L.cup[0]) < 1.8 && Math.abs(z - L.cup[1]) < 1.6) && z > -L.rz + 3.2;
  yield;
  scatter(isl, 200, L.rx * 2, L.rz * 2, free, (x, z, i, r) => {
    if (r < 0.36) isl.put(tuft(i, [0x7cc443, 0x65b344], 7, 4), x, z);
    else if (r < 0.52) isl.put(flower(i, [0xffffff, 0xff8fb1, 0xffc93c][i % 3]), x, z);
    else if (r < 0.58) isl.put(bush(i, 3), x, z);
    else if (r < 0.63) isl.put(rock(i, 2.4, STONE, 0x86c94a), x, z);
    else if (r < 0.66) isl.put(hay(), x, z, { solid: 0.6 });
  });
  const extra = P ? [[9, -3.4], [-9.6, 1.4], [9.4, 4.4]] : [[15.3, 1.4], [-15, 1.4], [-14.2, 6.0]];
  extra.forEach(([x, z], i) => isl.put(tree(i + 9, { leaf: [0x58b947, 0x4aa93f, 0x6bca55], h: 5 }), x, z, { s: 0.25, solid: 0.8 }));
  const chips = ([x, y, z]) => (ctx.audio.knock(0.9), ctx.burst(isl, x, y, z, 12, [0xb67a45, 0x9a6237, 0xe9c98f], { speed: 2.4, up: 4.4, size: 0.12 }));
  toy(isl, ctx, barrel(), P ? 8.6 : -13.2, P ? 1.2 : -5.6, { solid: 0.4, poke: chips });
  toy(isl, ctx, barrel(0xb57b45), P ? 9.4 : -12.5, P ? 1.9 : -5.4, { solid: 0.4, poke: chips });
  toy(isl, ctx, crate(6), P ? 8.8 : -14.2, P ? 2.7 : -5.2, { solid: 0.5, poke: chips });
  isl.nest = P ? [3.4, 6.0] : [0.2, 2.4];
  yield* isl.raise();
}

// ---- ducks ---------------------------------------------------------------------------------

const DUCK = (() => {
  const cache = {};
  return (isl, coat, plume, visor) => {
    const k = `${coat}${plume}${visor}`;
    if (!cache[k]) {
      const b = new Vox().box(-3, 0, -4, 6, 4, 7, coat).cut(-3, 0, -4, 1, 1, 1).cut(2, 0, -4, 1, 1, 1).box(-2, 4, -5, 4, 1, 2, coat).box(-1, 5, -6, 2, 1, 2, coat).box(-3, 1, 3, 6, 3, 1, plume).box(-2, -1, -1, 1, 1, 2, 0xff8a2a).box(1, -1, -1, 1, 1, 2, 0xff8a2a);
      const h = new Vox().box(-2, 0, -2, 4, 4, 4, coat).box(-2, 1, 2, 4, 1, 2, 0xff8a2a).box(-2, 3, -2, 4, 2, 4, [0xc9d2e0, 0xb9c4d6]).box(-3, 2, -2, 1, 3, 3, 0xaab6ca).box(2, 2, -2, 1, 3, 3, 0xaab6ca).box(0, 5, -3, 1, 3, 4, plume).box(0, 6, -4, 1, 2, 1, plume);
      if (visor) h.box(-2, 2, 2, 4, 1, 1, glow(0x5ff2ff, 15));
      else h.set(-2, 2, 1, INK).set(1, 2, 1, INK).set(-2, 2, 2, INK).set(1, 2, 2, INK);
      cache[k] = [isl.mesh(b, { s: 0.115 }).shape, isl.mesh(h, { s: 0.115 }).shape, isl.mesh(new Vox().box(0, -3, -2, 1, 3, 5, shade(coat, -0.14)), { s: 0.115, at: [0.5, 0, 0] }).shape];
    }
    const [b, h, w] = cache[k];
    const g = new THREE.Group();
    const head = isl.mesh(h);
    head.position.set(0, 0.42, 0.24);
    const l = isl.mesh(w);
    const r = isl.mesh(w);
    l.position.set(-0.36, 0.42, 0);
    r.position.set(0.36, 0.42, 0);
    const rig = new THREE.Group();
    rig.position.y = 0.1;
    rig.add(isl.mesh(b), head, l, r);
    g.add(rig);
    return { g, rig, head, l, r };
  };
})();

/** Stone platforms at different heights and a duel that never quite repeats. */
function arena(isl, ctx, x, z) {
  const plats = [
    { x: -3.6, z: 1.6, w: 2.4, d: 2.2, h: 0.75 },
    { x: 0.2, z: -1.8, w: 2.6, d: 2.0, h: 1.75 },
    { x: 3.7, z: 1.2, w: 2.2, d: 2.4, h: 1.0 },
    { x: -3.4, z: -1.9, w: 1.8, d: 1.8, h: 2.25 },
    { x: 3.6, z: -2.2, w: 1.8, d: 1.6, h: 0.5 },
  ];
  for (const p of plats) {
    const c = [p.w * 8, p.h * 8, p.d * 8].map((n) => Math.round(n / 2) * 2);
    const v = new Vox();
    v.box(-c[0] / 2, 0, -c[2] / 2, c[0], c[1], c[2], (a, b, d) => {
      const e = b >= c[1] - 2;
      const row = Math.floor(b / 4);
      const seam = b % 4 === 3 || (a + d + 80 + (row & 1) * 4) % 8 === 0;
      if (e) return b === c[1] - 1 && noise(a * 0.22 + p.x * 9, d * 0.22, 4) > 0.66 ? 0x8fce46 : 0xd8dde8;
      return seam ? MORTAR : STONE[(hash((a + d + 80 + (row & 1) * 4) >> 3, row) * 3) | 0];
    });
    isl.put(v, x + p.x, z + p.z, { solid: p.w * 0.62 });
  }
  const torch = new Vox().box(0, 0, 0, 1, 8, 1, 0x7a4d28).box(-1, 8, -1, 3, 1, 3, 0x59606b).box(-1, 9, -1, 3, 2, 3, glow(0xff8a2a, 13)).box(0, 11, 0, 1, 2, 1, glow(0xffd84d, 15));
  for (const [a, b] of [[-5.1, -3.4], [5.1, -3.4], [-5.1, 3.4], [5.1, 3.4]]) isl.put(torch, x + a, z + b, { solid: 0.3 });

  const spots = [...plats.map((p) => [x + p.x, p.h, z + p.z]), [x + 0.1, 0, z + 1.7], [x - 1.2, 0, z + 2.7], [x + 1.4, 0, z + 0.4]];
  const mk = (coat, plume, visor, at) => {
    const d = DUCK(isl, coat, plume, visor);
    isl.stand(d.g, x, z, { pop: 0.4 });
    d.g.position.set(...spots[at]);
    return { ...d, ai: visor, at, from: at, t: 1, dur: 0.5, wait: 1 + at * 0.3, a: 0, hurt: 0, col: plume };
  };
  const ducks = [mk(0xffffff, BLUE, true, 0), mk(0xffd23f, RED, false, 2)];
  const shots = [];
  const bread = isl.mesh(new Vox().box(-1, -1, -1, 3, 2, 2, [0xe8b56b, 0xd9a255]), { s: 0.13 }).shape;
  const loaves = Array.from({ length: 8 }, () => {
    const m = isl.mesh(bread);
    m.visible = false;
    isl.group.add(m);
    return m;
  });
  const h = isl.hot({
    obj: null, part: 0, label: 'Sparring ring', box: [x, 0, z, 9.6, 2.6, 6.6],
    onEnter: () => ctx.audio.quack(0.5),
    onClick: () => ducks.forEach((d) => ((d.wait = 0), (d.fire = 3), ctx.audio.quack(0.7))),
  });
  h.tick = (dt, time) => {
    const rush = 1 + h.heat * 1.1;
    for (const d of ducks) {
      const foe = ducks[d === ducks[0] ? 1 : 0];
      if (d.hurt > 0) {
        d.hurt -= dt;
        d.rig.rotation.x = Math.sin(clamp(d.hurt) * 9) * 0.6;
        d.g.visible = d.hurt < 0.5 ? Math.floor(d.hurt * 16) % 2 === 0 : true;
        if (d.hurt <= 0) {
          d.g.visible = true;
          d.rig.rotation.x = 0;
        }
      }
      d.t += dt / d.dur;
      const A = spots[d.from];
      const B = spots[d.at];
      const k = clamp(d.t);
      const p = d.g.position;
      const up = Math.sin(k * Math.PI) * (0.9 + Math.max(0, B[1] - A[1]) * 0.7);
      p.set(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k + up, A[2] + (B[2] - A[2]) * k);
      const f = k < 1 ? 1.2 + Math.sin(time * 38) * 0.6 : 0.06;
      d.l.rotation.z = -f;
      d.r.rotation.z = f;
      const want = k < 1 ? Math.atan2(B[0] - A[0], B[2] - A[2]) : Math.atan2(foe.g.position.x - p.x, foe.g.position.z - p.z);
      let da = (want - d.a) % (Math.PI * 2);
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      d.a += da * (1 - Math.exp(-14 * dt));
      d.g.rotation.y = d.a;
      if (k < 1 || d.hurt > 0) continue;
      d.wait -= dt * rush * (d.ai ? 1.25 : 1);
      if (d.wait > 0) continue;
      if ((d.fire = (d.fire ?? 2) - 1) >= 0) {
        d.wait = 0.42;
        const q = foe.g.position;
        const l = Math.hypot(q.x - p.x, q.z - p.z);
        const T = Math.max(0.16, l / 13);
        const miss = Math.random() < (d.ai ? 0.35 : 0.68) ? 1.1 : 0;
        const m = shots.length > 7 ? shots.shift().m : loaves[shots.length];
        m.visible = true;
        shots.push({ m, t: 0, T, a: p.clone().setY(p.y + 0.5), b: q.clone().add(new THREE.Vector3((Math.random() - 0.5) * miss * 2, 0.35 + miss * 0.3, (Math.random() - 0.5) * miss * 2)), foe, hit: !miss });
        if (h.on) ctx.audio.shot(0.4);
      } else {
        d.fire = 1 + ((Math.random() * 3) | 0);
        d.wait = 0.25 + Math.random() * 0.5;
        d.from = d.at;
        do d.at = (Math.random() * spots.length) | 0;
        while (d.at === d.from || d.at === foe.at);
        d.t = 0;
        d.dur = 0.34 + Math.hypot(spots[d.at][0] - spots[d.from][0], spots[d.at][2] - spots[d.from][2]) * 0.05;
        if (h.on && Math.random() < 0.4) ctx.audio.quack(0.3);
      }
    }
    for (const s of shots) {
      if (!s.m.visible) continue;
      s.t += dt / s.T;
      s.m.position.lerpVectors(s.a, s.b, s.t);
      s.m.position.y += Math.sin(s.t * Math.PI) * 0.35;
      s.m.rotation.x += dt * 14;
      if (s.t >= 1) {
        s.m.visible = false;
        const near = s.m.position.distanceTo(_v.copy(s.foe.g.position).setY(s.foe.g.position.y + 0.4)) < 0.9;
        if (near && s.foe.hurt <= 0) {
          s.foe.hurt = 1.1;
          ctx.burst(isl, s.m.position.x, s.m.position.y, s.m.position.z, 9, [0xffffff, s.foe.col], { speed: 2.2, up: 3.4, size: 0.15, g: 6 });
          if (h.on) ctx.audio.quack(0.6);
        } else ctx.burst(isl, s.m.position.x, s.m.position.y, s.m.position.z, 3, 0xe8b56b, { speed: 1.2, up: 1.6, size: 0.1 });
      }
    }
  };
}
const _v = new THREE.Vector3();

/** Self-play: identical ducks drilling in step, copied from the crystal brain in the middle. */
function trainees(isl, ctx, x, z) {
  isl.put(new Vox().box(-30, 0, -15, 60, 1, 30, (a, b, c) => (Math.abs(a + 0.5) > 28.5 || Math.abs(c + 0.5) > 13.5 ? WOOD : ((a >> 2) + (c >> 2)) & 1 ? 0xe9c98f : 0xdfbd80)), x, z, { s: 0.115 });
  const tower = new Vox().box(-4, 0, -4, 8, 3, 8, STONE).box(-3, 3, -3, 6, 4, 6, DARK).box(-4, 7, -4, 8, 1, 8, 0xd8dde8);
  isl.put(tower, x, z, { solid: 0.8 });
  const orb = isl.mesh(new Vox().ball(0, 0, 0, 3.4, 3.4, 3.4, (a, b, c) => glow((a + b + c) & 1 ? 0x8ff0ff : 0x5fd8ff, 11)), { s: 0.125 });
  isl.stand(orb, x, z, { y: 1.55, pop: 0.5 });
  const flock = [];
  for (let i = 0; i < 6; i++) {
    const d = DUCK(isl, 0xffffff, BLUE, true);
    d.g.scale.setScalar(0.82);
    const px = x + [-2.6, -1.5, -2.6, 1.5, 2.6, 2.6][i];
    const pz = z + [-0.8, 0.9, 1.0, 0.9, -0.8, 1.0][i];
    isl.stand(d.g, px, pz, { y: 0.115, pop: 0.45 + i * 0.05 });
    flock.push({ ...d, y: d.g.position.y, i });
  }
  let t0 = 0;
  const h = isl.hot({ obj: orb, free: true, part: 1, label: 'Self-play training', box: [x, 0, z, 6.6, 2.2, 3.2], onEnter: () => ctx.audio.note(7, 0.5, 'bell'), onClick: () => ((t0 = 0), ctx.audio.fanfare()) });
  h.tick = (dt, t) => {
    t0 += dt * (1 + h.heat);
    orb.rotation.y = t * 0.9;
    orb.position.y = 1.62 + Math.sin(t * 2) * 0.1;
    orb.scale.setScalar(1 + h.heat * 0.18 + Math.sin(t * 5) * 0.03);
    const beat = t0 % 3.2;
    for (const d of flock) {
      // jump, spin, jump, bow: everyone copies everyone
      const q = beat - (d.i % 3) * 0.05;
      const j = q % 0.8 < 0.4 && q < 1.6 ? Math.sin(((q % 0.8) / 0.4) * Math.PI) : 0;
      d.g.position.y = d.y + j * 0.6;
      d.rig.rotation.y = q > 1.6 && q < 2.4 ? ((q - 1.6) / 0.8) * Math.PI * 2 : 0;
      d.rig.rotation.x = q > 2.5 && q < 3 ? 0.5 : 0;
      d.l.rotation.z = -(0.06 + j * 1.4);
      d.r.rotation.z = 0.06 + j * 1.4;
    }
  };
}

function trophy(isl, ctx, x, z) {
  isl.put(new Vox().box(-6, 0, -6, 12, 2, 12, 0xd8dde8).box(-5, 2, -5, 10, 5, 10, STONE).box(-6, 7, -6, 12, 1, 12, 0xe9edf4).box(-2, 4, 5, 4, 2, 1, 0xffc93c), x, z, { solid: 0.9 });
  const g = [0xffd23f, 0xffc62b];
  const v = new Vox().box(-3, 0, -3, 6, 1, 6, 0xc78a12).box(-1, 1, -1, 2, 3, 2, g);
  for (let j = 0; j < 6; j++) v.cyl('y', 0, 0, 4 + j, 1, 2.4 + j * 0.45, g, j > 1 ? 1.6 + j * 0.4 : 0);
  v.box(-6, 6, 0, 1, 3, 1, g).box(-5, 5, 0, 2, 1, 1, g).box(-5, 9, 0, 2, 1, 1, g).box(5, 6, 0, 1, 3, 1, g).box(3, 5, 0, 2, 1, 1, g).box(3, 9, 0, 2, 1, 1, g);
  const m = isl.mesh(v, { s: 0.125 });
  isl.stand(m, x, z, { y: 1.0, pop: 0.6 });
  const h = isl.hot({
    obj: m, part: 2, label: 'The final agent', box: [x, 0, z, 1.6, 2.5, 1.6], lift: 0.35, grow: 0.12,
    onEnter: () => ctx.audio.fanfare(),
    onClick: () => {
      ctx.audio.fanfare();
      ctx.burst(isl, x, 2.4, z, 34, [RED, BLUE, 0xffc93c, 0xffffff, 0x5cc75f], { speed: 3.6, up: 7, size: 0.16, life: 1.5, g: 8 });
    },
  });
  h.tick = (dt, t) => (m.rotation.y += dt * (0.6 + h.heat * 5));
}

// ---- castle ----------------------------------------------------------------------------------

function castle(isl, ctx, P, L) {
  const brick = (w) => (a, b, c) => {
    const row = Math.floor(b / 4);
    const q = a + c + (row & 1) * 4 + 80;
    return b % 4 === 3 || q % 8 === 0 ? MORTAR : STONE[(hash(q >> 3, row, w) * 3) | 0];
  };
  const wall = (n) => {
    const v = new Vox().box(-n / 2, 0, -3, n, 14, 6, brick(1));
    for (let a = -n / 2; a < n / 2; a += 4) v.box(a, 14, 1, 2, 2, 2, 0xc4cad6).box(a, 14, -3, 2, 2, 2, 0xc4cad6);
    return v.box(-n / 2, 13, -3, n, 1, 6, 0xd3d9e4);
  };
  const tower = (roof, h = 24) => {
    const v = new Vox().cyl('y', 0, 0, 0, h, 6, brick(2)).cyl('y', 0, 0, h, 2, 7, 0xc4cad6);
    v.box(-1, h - 10, 5, 2, 4, 1, 0x3a4562).box(-6, h - 9, -1, 1, 4, 2, 0x3a4562);
    if (roof) for (let j = 0; j < 11; j++) v.cyl('y', 0, 0, h + 2 + j, 1, 7.4 - j * 0.66, j % 3 ? roof : shade(roof, -0.16));
    else for (let a = 0; a < 8; a++) v.box(Math.round(Math.cos((a * Math.PI) / 4) * 5.4) - 1, h + 2, Math.round(Math.sin((a * Math.PI) / 4) * 5.4) - 1, 2, 2, 2, 0xc4cad6);
    return v;
  };
  const z = -L.rz + 1.5;
  const at = P ? [[-8.6, 0.5, RED], [8.4, 0.6, BLUE]] : [[-13.0, 1.1, BLUE], [-6.4, 0.2, null], [12.8, 1.5, RED]];
  const walls = P ? [[-4.6, 0.2, 40], [4.4, 0.2, 40]] : [[-9.8, 0.4, 34], [5.0, -0.2, 44], [9.6, 0.7, 30]];
  for (const [x, dz, n] of walls) isl.put(wall(n), x, z + dz, { s: 0.15, solid: 0.8 });
  for (const [x, dz, c] of at) {
    isl.put(tower(c, c ? 24 : 19), x, z + dz, { s: 0.15, solid: 1.1 });
    flag(isl, ctx, x, z + dz, (c ? 36 : 22) * 0.15 + (isl.heightAt(x, z + dz) ?? 0), c || 0xffc93c);
  }
}

/** Cloth made of strips, each a step behind the last. */
function flag(isl, ctx, x, z, y, c) {
  const g = new THREE.Group();
  g.add(isl.mesh(new Vox().box(0, 0, 0, 1, 12, 1, 0x7a4d28).box(0, 12, 0, 1, 1, 1, 0xffc93c), { s: 0.125, at: [0.5, 0, 0.5] }));
  const strips = [];
  for (let i = 0; i < 8; i++) {
    const h = 6 - (i > 5 ? (i - 5) : 0);
    const m = isl.mesh(new Vox().box(0, -h / 2, 0, 1, h, 1, i % 4 < 2 ? c : shade(c, 0.18)), { s: 0.14, at: [0, 0, 0.5] });
    m.position.set(0.07 + i * 0.14, 1.1, 0);
    g.add(m);
    strips.push(m);
  }
  isl.stand(g, x, z, { abs: true, y, pop: 0.6 });
  const k = new Spring(0, 40, 3);
  isl.hot({
    obj: g, free: true, quiet: true, box: [x + 0.6, y, z, 1.6, 1.7, 0.6], onEnter: () => (k.kick(9), ctx.audio.rustle(0.5)),
    tick: (dt, t) => {
      const a = 1 + Math.abs(k.step(dt)) * 2;
      strips.forEach((s, i) => (s.position.z = Math.sin(t * 5 - i * 0.7) * 0.02 * i * a));
    },
  });
}

function hay() {
  return new Vox().box(-5, 0, -3, 10, 6, 6, (a, b, c) => (a === -3 || a === 2 ? 0xc78a12 : [0xf2cf63, 0xe6c04f, 0xf7da7a][(hash(a, b, c) * 3) | 0]));
}
