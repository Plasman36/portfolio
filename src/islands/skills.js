import * as THREE from '../core/three.js';
import { Island, blob, polyDist } from '../world/island.js';
import { Shape, Vox, glow, sway } from '../voxel/vox.js';
import { barrel, bush, crate, fence, flower, mix, shade, tree, tuft } from '../voxel/kit.js';
import { title } from '../world/title.js';
import { Spring, clamp, damp, ease, hash, noise } from '../core/utils.js';
import { SKILLS } from '../content.js';
import { scatter, strata, toy } from './common.js';

const RED = 0xd9483f;
const WOOD = [0xb67a45, 0xa86d3b, 0xc08550];
const DARK = 0x5a3820;
const STEP = 0.84; // width of one plot

/** Harvest farm. Every skill is a row of ten plots, and the crops are the progress bar. */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'skills', index);
  const P = ctx.stage.portrait;
  const L = P
    ? { rx: 11.6, rz: 14.6, title: [-7.2, -11], cols: [-9.2, 0.7], lab: 0, z: [-3.6, 4.6], pitch: 1.3, mill: [8.7, -7.2], barn: [-5.2, -6.5], entry: [0, -14], exit: [0, 14.4] }
    : { rx: 16.9, rz: 10.4, title: [-13.8, -6.8], cols: [-14.7, 1.0], lab: 5.0, z: [-4.4, 2.75], pitch: 1.12, mill: [13.0, -6.7], barn: [6.8, -7.1], entry: [-0.2, -10], exit: [-0.6, 10.4] };
  isl.def = {
    id: 'skills',
    focus: P ? [0, 0] : [0, 0.7],
    entry: L.entry,
    exit: L.exit,
    pins: P ? {} : Object.fromEntries(SKILLS.map((g, a) => [`g${a}`, { x: L.cols[a % 2] + 0.35, y: 0.17, z: L.z[a >> 1] - L.pitch / 2, w: L.lab - 0.65, d: (g.items.length + 1) * L.pitch, row: L.pitch, fs: 0.475, bare: true }])),
    mood: { top: '#6cc7ff', bot: '#fff0b0', sun: '#ffedc0', sunI: 2.8, sky: '#e8f5ff', ground: '#ffe09a', hemiI: 1.5 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, [0xb5d957, 0xa8ce4c]).box(-3, -2, -3, 6, 1, 6, 0x9c6636).box(-2, -3, -2, 4, 1, 4, 0x85532c).set(s - 1, 0, 1, sway(0xffc93c, 2)).set(1, 0, -1, sway(0x7cc443, 1)),
  };
  const rim = (x, z) => blob(x, z, 0, 0, L.rx, L.rz, 0.13, 91, 3.6);
  const path = P ? [[0, -15], [-0.2, -5.6], [0, 15]] : [[-0.2, -11], [-0.6, -4], [-0.6, 11]];
  const pond = (x, z) => (P ? 9 : Math.hypot((x - 8.7) / 2.1, (z - 9.5) / 1.35) + (noise(x, z, 2) - 0.5) * 0.3);
  isl.land({
    x0: -18, x1: 18, z0: -16, z1: 16,
    mask: (x, z) => rim(x, z) < 1 || (!P && Math.hypot(x - 16.3, z - 6) < 1.4),
    water: (x, z) => pond(x, z) < 1,
    height: (x, z) => (z < -L.rz + 1.7 + noise(x * 0.3, 3) * 1.2 ? 1 + (noise(x * 0.4, 8) > 0.5 ? 1 : 0) : 0),
    top: (x, z, h, wet) => {
      if (wet) return 0xb98d55;
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      if (pond(x, z) < 1.35) return 0xe3c07c;
      if (polyDist(path, x, z) < (P ? 0.4 : 0.55)) return hash(i, k) < 0.5 ? 0xe9c98f : 0xdfbd80;
      const g = noise(x * 0.25, z * 0.25, 44);
      return mix(((i >> 1) + (k >> 1)) & 1 ? 0xb5dc52 : 0xaad349, 0xe3cf55, clamp((g - 0.45) * 1.9));
    },
    soil: strata([[3, 0x9c6636, 0x905c30], [4, 0x85532c, 0x7a4b27], [30, 0x8d7a6b, 0x827062]], 0xc9a26a, 0.05),
  });
  isl.fill({ deep: 0x2f9fe0, shallow: 0x6fd3ee, light: 0xdaf8ff, foam: 0xffffff });
  yield isl; // the ground and its place in the chain are known; the rest can wait

  title(isl, ['Skills'], { x: L.title[0], z: L.title[1], s: P ? 0.172 : 0.165, depth: 6, face: glow(0xffffff, 3), side: RED, tilt: -0.24, tall: 1.18, delay: 0.1 });

  yield;
  // ---- crop rows ---------------------------------------------------------------------------
  const kinds = [carrot(), sunflower(), corn(), pumpkin()].map((v) => new Shape(v, { s: 0.1 }));
  const beds = [];
  SKILLS.forEach((g, a) => {
    const x0 = L.cols[a % 2];
    const z0 = L.z[a >> 1];
    if (!P) isl.put(new Vox().box(0, 0, -5, 60, 2, 10, (i, j, k) => (i === 0 || i === 59 || k === -5 || k === 4 ? shade(RED, -0.3) : 0xa8322f)), x0, z0, { s: 0.08, jitter: 0.03 });
    g.items.forEach((it, b) => {
      const z = z0 + (P ? b : b + 1.02) * L.pitch;
      if (!P) isl.put(new Vox().box(0, 0, -5, Math.round((L.lab - 0.25) / 0.08), 1, 10, (i, j, k) => (i === 0 || k === -5 || k === 4 ? 0x46301c : (k + 5) % 4 === 3 ? 0x523420 : DARK)), x0, z, { s: 0.08, jitter: 0.03 });
      const xr = x0 + L.lab;
      const n = 10;
      const w = Math.round(n * STEP * 10);
      isl.put(new Vox().box(0, 0, -4, w, 1, 8, (i, j, k) => {
        const plot = Math.floor(i / 8.4);
        if (i % 8.4 < 1 || k === -4 || k === 3) return plot < it.level ? 0x6b4326 : 0x9c7148;
        return plot < it.level ? (k & 1 ? 0x7d5030 : 0x70462a) : k & 1 ? 0xb98d60 : 0xad8055;
      }), xr, z, { s: 0.1, jitter: 0.05 });
      const m = new THREE.Group();
      const crops = Array.from({ length: it.level }, (_, i) => {
        const c = isl.mesh(kinds[a]);
        c.rotation.y = (hash(i, a, b) - 0.5) * 0.7;
        c.position.x = (i + 0.5) * STEP + 0.05;
        c.scale.setScalar(0.001);
        m.add(c);
        return c;
      });
      isl.stand(m, xr, z, { y: 0.1 });
      const sound = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
      const bed = { t: -0.6 - b * 0.12 - (a >> 1) * 0.3, wave: 9, n: it.level };
      beds.push(bed);
      const h = isl.hot({
        obj: null, label: it.name, box: [xr + w * 0.05, 0, z, w * 0.1, 1.0, 0.86],
        onEnter: () => (bed.wave = 0),
        onClick: () => (bed.wave = 0),
      });
      let last = -1;
      h.tick = (dt) => {
        if (isl.state !== 'up' && bed.t < 0) return;
        const grew = bed.t;
        bed.t += dt;
        bed.wave += dt;
        if (grew > 1.8 && bed.wave > 1.6 && bed.done) return;
        for (let i = 0; i < bed.n; i++) {
          const k = clamp((bed.t - i * 0.07) / 0.45);
          const q = clamp((bed.wave - i * 0.05) / 0.4);
          const hop = bed.wave < 1.6 && q > 0 && q < 1 ? Math.sin(q * Math.PI) : 0;
          const s = Math.max(0.001, ease.outBack(k, 2.2));
          crops[i].scale.set(s * (1 - hop * 0.12), s * (1 + hop * 0.25), s * (1 - hop * 0.12));
          crops[i].position.y = hop * 0.5;
          if (hop > 0 && bed.wave - i * 0.05 < 0.08 && i > last) {
            last = i;
            ctx.audio.note(sound[i], 0.4, 'pluck');
          }
        }
        if (bed.wave > 1) last = -1;
        bed.done = bed.t > 1.8 && bed.wave > 1.6;
      };
    });
  });

  windmill(isl, ctx, ...L.mill);
  isl.put(barn(), ...L.barn, { s: 0.15, solid: 2 });
  hen(isl, ctx, ...L.barn);
  scarecrow(isl, ctx, ...(P ? [-9.4, -5.6] : [15.6, 2.9]));

  const taken = (x, z) => SKILLS.some((g, a) => x > L.cols[a % 2] - 0.8 && x < L.cols[a % 2] + L.lab + 9.2 && z > L.z[a >> 1] - 1 && z < L.z[a >> 1] + (g.items.length + 0.6) * L.pitch + 0.5);
  const free = (x, z) => rim(x, z) < 0.94 && !taken(x, z) && pond(x, z) > 1.45 && polyDist(path, x, z) > 1 && !(z > L.title[1] - 1.2 && z < L.title[1] + 1.8 && x < L.title[0] + 14) && Math.hypot(x - L.mill[0], z - L.mill[1]) > 2.2 && Math.hypot((x - L.barn[0]) / 1.4, z - L.barn[1]) > 2.4;
  yield;
  scatter(isl, 300, L.rx * 2, L.rz * 2, free, (x, z, i, r) => {
    if (r < 0.34) isl.put(wheat(i), x, z);
    else if (r < 0.54) isl.put(tuft(i, [0x9ccc3f, 0x86bb38], 6, 4), x, z);
    else if (r < 0.7) isl.put(flower(i, [0xff6f91, 0xffffff, 0xff9d3c][i % 3]), x, z);
    else if (r < 0.74) isl.put(bush(i, 3, undefined, 0xff5d5d), x, z);
  });
  const rustle = () => ctx.audio.rustle(0.5);
  const straw = ([x, y, z]) => (ctx.audio.rustle(0.9), ctx.burst(isl, x, y, z, 14, [0xf2cf63, 0xe6c04f, 0xf7da7a], { speed: 2.2, up: 4, size: 0.12, g: 7 }));
  const swarm = ([x, y, z]) => (ctx.audio.buzz(0.8), ctx.burst(isl, x, y - 0.5, z, 16, [0xffc93c, 0x3a2a1c, 0xffd84a], { speed: 2.8, up: 2.6, size: 0.13, g: -1.2, life: 1.5 }));
  const hives = (...at) => at.forEach(([x, z]) => toy(isl, ctx, hive(), x, z, { solid: 0.5, label: 'Beehive', enter: () => ctx.audio.buzz(0.4), poke: swarm }));
  if (!P) {
    tractor(isl, ctx, 3.2, 9.7);
    toy(isl, ctx, bale(), 15.6, 5.5, { solid: 0.7, enter: rustle, poke: straw });
    isl.put(bale(), 16.3, 6.4, { solid: 0.7 });
    isl.put(bale(), 15.9, 6.0, { y: 0.95 });
    hives([15.4, -4.2], [15.6, -2.8]);
    isl.put(fence(7, 9, WOOD, 7), -7.2, 9.5);
    isl.put(tree(4, { leaf: [0xffb03a, 0xf39a2c, 0xffc453], h: 5 }), 1.8, -8.2, { s: 0.25, solid: 0.8 });
    isl.put(tree(7, { leaf: [0xff8a3a, 0xf27a2c, 0xffa253], h: 6 }), -15.0, -7.6, { s: 0.25, solid: 0.8 });
    isl.put(tree(12, { leaf: [0x8bc53f, 0x7cb636, 0x9cd14c], h: 5 }), 15.4, -0.2, { s: 0.25, solid: 0.8 });
    isl.put(barrel(), 10.3, -6.0, { solid: 0.4 });
    isl.put(crate(6, 0xc98d52), 3.4, -6.2, { solid: 0.5 });
  } else {
    isl.put(tree(4, { leaf: [0xffb03a, 0xf39a2c, 0xffc453], h: 5 }), -9.2, -12.2, { s: 0.25, solid: 0.8 });
    isl.put(tree(7, { leaf: [0xff8a3a, 0xf27a2c, 0xffa253], h: 5 }), 9.6, 12.4, { s: 0.25, solid: 0.8 });
    toy(isl, ctx, bale(), -9.0, 12.2, { solid: 0.7, enter: rustle, poke: straw });
    hives([9.8, -3.4]);
  }
  isl.nest = P ? [8.6, -4.8] : [-0.6, 3.0];
  yield* isl.raise();
}

// ---- crops -------------------------------------------------------------------------------------

const LEAF = [0x5cb83f, 0x4aa636, 0x6cc94c];
function carrot() {
  const v = new Vox().box(-2, 0, -2, 4, 2, 4, [0xff8a2a, 0xf27a1e]).cut(-2, 1, -2, 1, 1, 1).cut(1, 1, -2, 1, 1, 1).cut(-2, 1, 1, 1, 1, 1).cut(1, 1, 1, 1, 1, 1);
  for (const [x, z] of [[-1, 0], [0, -1], [1, 0], [0, 1], [-2, -1], [1, 1]]) v.box(x, 2, z, 1, 2 + ((hash(x, z) * 3) | 0), 1, sway(LEAF[(x + z + 6) % 3], 2));
  return v;
}
function sunflower() {
  const v = new Vox().box(0, 0, 0, 1, 6, 1, 0x4aa636).box(-2, 2, 0, 2, 1, 1, LEAF[0]).box(1, 3, 0, 2, 1, 1, LEAF[2]);
  for (let i = -2; i < 4; i++) for (let j = 5; j < 11; j++) if (!((i === -2 || i === 3) && (j === 5 || j === 10))) v.set(i, j, 1, sway(i > -1 && i < 2 && j > 6 && j < 9 ? 0x7a4a24 : 0xffc62b, 1));
  return v;
}
function corn() {
  const v = new Vox().box(0, 0, 0, 1, 8, 1, 0x5cae3a);
  for (const [x, y, z, d] of [[-1, 1, 0, -1], [1, 2, 0, 1], [0, 3, 1, 0], [-1, 5, 0, -1], [1, 6, 0, 1]]) v.set(x, y, z, sway(LEAF[y % 3], 1)).set(x + d, y + 1, z, sway(LEAF[(y + 1) % 3], 2)).set(x + d * 2, y + 1, z + (d ? 0 : 1), sway(LEAF[1], 2));
  return v.box(-1, 3, 1, 2, 4, 2, [0xffd84a, 0xf7c733]).box(-1, 3, 1, 2, 1, 2, LEAF[1]).box(1, 5, -1, 1, 3, 1, [0xffd84a, 0xf7c733]).set(0, 8, 0, sway(0xe8c56a, 2)).set(0, 9, 0, sway(0xe8c56a, 3));
}
function pumpkin() {
  const v = new Vox().ball(0, 2.2, 0, 3.5, 2.5, 3.5, (x) => (((x + 20) % 3) === 0 ? 0xe06a14 : 0xff8420));
  v.paint((x, y, z, c) => (y < 0 ? null : c));
  return v.box(0, 4, 0, 1, 2, 1, 0x5a7a2a).set(1, 5, 0, 0x5a7a2a).set(-2, 4, 1, LEAF[0]).set(-3, 3, 1, LEAF[1]);
}
function wheat(i) {
  const v = new Vox();
  for (let q = 0; q < 7; q++) {
    const x = ((hash(i, q, 1) * 5) | 0) - 2;
    const z = ((hash(i, q, 2) * 4) | 0) - 2;
    const h = 3 + ((hash(i, q, 3) * 3) | 0);
    for (let y = 0; y < h; y++) v.set(x, y, z, sway(y > h - 3 ? 0xf6d255 : 0xcdb74a, 1 + (y > 2 ? 2 : 0)));
  }
  return v;
}
function bale() {
  return new Vox().cyl('x', 4, 0, -5, 10, 4, (a, b, c) => (a === -3 || a === 2 ? 0xb98520 : [0xf2cf63, 0xe6c04f, 0xf7da7a][(hash(a, b, c) * 3) | 0]));
}
function hive() {
  const v = new Vox().box(-4, 0, -4, 1, 3, 1, DARK).box(3, 0, -4, 1, 3, 1, DARK).box(-4, 0, 3, 1, 3, 1, DARK).box(3, 0, 3, 1, 3, 1, DARK);
  v.box(-4, 3, -4, 8, 4, 8, 0xffffff).box(-4, 7, -4, 8, 4, 8, 0xffd84a).box(-5, 11, -5, 10, 1, 10, 0xb9c4d6);
  return v.box(-2, 4, 3, 4, 1, 1, DARK);
}
function barn() {
  const v = new Vox();
  v.box(-13, 0, -7, 26, 13, 14, (a, b, c) => (a === -13 || a === 12 ? (c === -7 || c === 6 ? 0xffffff : RED) : c === 6 && (a + 30) % 4 === 0 ? shade(RED, -0.14) : RED));
  for (let j = 0; j < 9; j++) v.box(-14, 13 + j, -8 + j, 28, 1, 16 - j * 2, (a) => (a === -14 || a === 13 ? 0xffffff : j % 3 === 2 ? 0x5b6580 : 0x6d7896));
  v.box(-4, 0, 6, 8, 9, 1, 0x7a2420).box(-4, 0, 7, 1, 9, 1, 0xffffff).box(3, 0, 7, 1, 9, 1, 0xffffff).box(-4, 9, 7, 8, 1, 1, 0xffffff);
  for (let i = 0; i < 8; i++) v.set(-4 + i, i, 7, 0xffffff).set(3 - i, i, 7, 0xffffff);
  v.box(-11, 5, 7, 4, 4, 1, 0xffffff).box(-10, 6, 7, 2, 2, 1, glow(0xffe08a, 11)).box(7, 5, 7, 4, 4, 1, 0xffffff).box(8, 6, 7, 2, 2, 1, glow(0xffe08a, 11));
  return v.box(-14, 6, -1, 1, 5, 3, 0xffffff).box(-14, 7, 0, 1, 3, 1, 0x3a4562);
}

/** The hen that lives in the barn. She runs out for a look when the barn is noticed. */
function hen(isl, ctx, bx, bz) {
  const v = new Vox().box(-2, 2, -3, 4, 4, 6, [0xffffff, 0xf1ece2]).box(-1, 4, -5, 2, 3, 2, 0xffffff).box(-1, 6, 2, 2, 3, 3, 0xffffff).box(-1, 7, 5, 2, 1, 1, 0xff9d3c).box(0, 9, 3, 1, 1, 2, RED).set(-2, 7, 3, 0x2a2018).set(1, 7, 3, 0x2a2018);
  v.box(-2, 0, 0, 1, 2, 1, 0xff9d3c).box(1, 0, 0, 1, 2, 1, 0xff9d3c);
  const m = isl.mesh(v, { s: 0.085 });
  const z0 = bz + 0.5; // inside, behind the door
  isl.stand(m, bx, z0);
  const g = m.position.y;
  const far = 1.75;
  let out = 0;
  let stay = 0;
  const call = () => {
    if (stay <= 0) ctx.audio.chirp(0.5);
    stay = 3.2;
  };
  isl.hot({ obj: null, free: true, label: 'Barn', box: [bx, g, bz + 0.2, 4, 3.4, 2.6], onEnter: call, onClick: () => (call(), ctx.audio.knock(0.8), ctx.burst(isl, bx, g + 0.4, bz + 1.4, 12, [0xf2cf63, 0xffffff, 0xe6c04f], { speed: 2.2, up: 3.6, size: 0.12, g: 6 })) });
  isl.tick((dt, t) => {
    stay -= dt;
    const to = stay > 0 ? 1 : 0;
    const was = out;
    out = clamp(out + Math.sign(to - out) * Math.min(dt * 1.5, Math.abs(to - out)));
    m.visible = out > 0;
    if (!m.visible) return;
    const go = out !== was;
    m.position.set(bx + out * out * 0.5, g + (go ? Math.abs(Math.sin(out * 14)) * 0.16 : 0), z0 + out * far);
    // she looks around, pecks, and turns to go back in
    m.rotation.y = damp(m.rotation.y, to ? (go ? 0.3 : 0.5 + Math.sin(t * 1.7) * 0.6) : Math.PI, 9, dt);
    m.rotation.x = to && !go ? Math.max(0, Math.sin(t * 5.2)) * 0.5 : 0;
  });
}

function windmill(isl, ctx, x, z) {
  const v = new Vox();
  for (let j = 0; j < 26; j++) v.cyl('y', 0, 0, j, 1, 6.6 - j * 0.12, j < 4 ? [0xb9bfcc, 0xadb4c2] : j % 9 === 8 ? 0xd8dde8 : 0xffffff);
  for (let j = 0; j < 7; j++) v.cyl('y', 0, 0, 26 + j, 1, 5 - j * 0.7, j % 2 ? RED : shade(RED, -0.12));
  v.box(-2, 0, 6, 4, 7, 1, DARK).box(-1, 14, 5, 2, 3, 1, 0x3a4562).box(-1, 24, 3, 2, 2, 3, DARK);
  isl.put(v, x, z, { s: 0.145, solid: 1.3 });
  const b = new Vox().box(-1, -1, 0, 2, 2, 2, 0xffc93c);
  const arm = new Vox().box(-1, 1, 0, 1, 20, 1, DARK);
  for (let j = 4; j < 20; j++) for (let i = 0; i < 4; i++) if (i === 3 || j % 3 !== 0) arm.set(i, j, 0, j % 3 === 0 || i === 3 ? DARK : 0xfff6de);
  const g = new THREE.Group();
  g.add(isl.mesh(b, { s: 0.145 }));
  for (let i = 0; i < 4; i++) {
    const m = isl.mesh(arm, { s: 0.145, at: [-0.5, 0, 0] });
    m.rotation.z = (i * Math.PI) / 2;
    g.add(m);
  }
  isl.stand(g, x, z + 6.4 * 0.145, { y: 25 * 0.145, pop: 0.5 });
  let w = 0.7;
  const h = isl.hot({ obj: g, free: true, label: 'Windmill', box: [x, 0, z + 0.3, 3, 6, 2.4], onEnter: () => ctx.audio.whoosh(0.7), onClick: () => ((w = 16), ctx.audio.whoosh(1)) });
  h.tick = (dt) => {
    w = damp(w, h.on ? 4.5 : 0.7, 0.9, dt);
    g.rotation.z -= w * dt;
  };
}

function scarecrow(isl, ctx, x, z) {
  const v = new Vox().box(0, 0, 0, 1, 7, 1, WOOD).box(-6, 8, 0, 13, 1, 1, WOOD).box(-2, 5, -1, 5, 5, 3, [0x3a78d8, 0x346ec8]).box(-5, 7, -1, 3, 3, 3, 0x3a78d8).box(3, 7, -1, 3, 3, 3, 0x3a78d8).box(-7, 7, 0, 2, 2, 1, 0xf2cf63).box(6, 7, 0, 2, 2, 1, 0xf2cf63);
  v.box(-2, 10, -2, 5, 4, 5, 0xf0d9a0).set(-1, 12, 2, 0x3a2a1c).set(1, 12, 2, 0x3a2a1c).box(-1, 11, 2, 3, 1, 1, 0xb5483a).box(-4, 14, -4, 9, 1, 9, 0xb98a45).box(-2, 15, -2, 5, 3, 5, 0xc99a52).box(-2, 15, -2, 5, 1, 5, RED);
  const m = isl.mesh(v, { s: 0.12, at: [0.5, 0, 0.5] });
  isl.stand(m, x, z, { pop: 0.6, solid: 0.5 });
  const k = new Spring(0, 60, 2.4);
  isl.hot({ obj: m, free: true, label: 'Scarecrow', box: [x, 0, z, 1.8, 2.3, 0.9], onEnter: () => (k.kick(6), ctx.audio.rustle(0.7)), onClick: () => (k.kick(14), ctx.audio.boing(0.5)), tick: (dt, t) => ((m.rotation.y = k.step(dt)), (m.rotation.z = Math.sin(t * 1.4) * 0.05)) });
}

function tractor(isl, ctx, x, z) {
  const g = new THREE.Group();
  const v = new Vox().box(-4, 4, 0, 8, 5, 11, (a, b) => (b === 8 ? shade(RED, 0.12) : RED)).box(-3, 4, 11, 6, 4, 1, 0x3a4562).box(-4, 5, 11, 1, 2, 1, glow(0xfff0a0, 12)).box(3, 5, 11, 1, 2, 1, glow(0xfff0a0, 12)).box(-5, 4, -9, 10, 3, 9, RED).box(-5, 7, -9, 1, 9, 1, 0x3a4562).box(4, 7, -9, 1, 9, 1, 0x3a4562).box(-5, 7, -1, 1, 9, 1, 0x3a4562).box(4, 7, -1, 1, 9, 1, 0x3a4562).box(-6, 16, -10, 12, 1, 11, 0xffffff).box(-2, 7, -7, 4, 2, 4, 0x3a4562).box(2, 9, 6, 1, 6, 1, 0x59606b);
  g.add(isl.mesh(v, { s: 0.115 }));
  const wheel = (r) => isl.mesh(new Vox().cyl('x', 0, 0, -1, 3, r, (a, b, c) => (Math.hypot(b + 0.5, c + 0.5) < r * 0.5 ? 0xffc93c : (Math.round(Math.atan2(b + 0.5, c + 0.5) * 3) & 1 ? 0x2b3145 : 0x3a4158))), { s: 0.115 });
  const ws = [[-6, 5, -5, 5], [6, 5, -5, 5], [-5, 3, 8, 3.2], [5, 3, 8, 3.2]].map(([a, b, c, r]) => {
    const m = wheel(r);
    m.position.set(a * 0.115, b * 0.115, c * 0.115);
    g.add(m);
    return { m, r };
  });
  g.scale.setScalar(0.8);
  isl.stand(g, x, z, { ry: Math.PI / 2, pop: 0.6 });
  let d = 0;
  let v0 = 0;
  const h = isl.hot({ obj: g, free: true, label: 'Tractor', box: [x, 0, z, 2.6, 1.7, 1.4], onEnter: () => ctx.audio.honk(0.6), onClick: () => ((v0 = 7), ctx.audio.honk(0.8)) });
  h.tick = (dt, t) => {
    // click to send it for a short drive; it rolls back on its own
    v0 += (-d * 4 - v0 * 2.4) * dt;
    d += v0 * dt;
    g.position.x = x + d;
    g.position.y = h.on || Math.abs(v0) > 0.2 ? Math.abs(Math.sin(t * 34)) * 0.03 : 0;
    for (const w of ws) w.m.rotation.x += (v0 * dt) / (w.r * 0.115);
    if ((h.on || Math.abs(v0) > 0.6) && Math.random() < dt * 9) ctx.burst(isl, x + d + 0.6, 1.4, z - 0.24, 1, 0xf2efe6, { speed: 0.4, up: 1.4, size: 0.24, g: -0.5, life: 1.1 });
  };
}

