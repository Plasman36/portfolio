import * as THREE from '../core/three.js';
import { Island, blob, polyDist } from '../world/island.js';
import { Vox, glow, sway } from '../voxel/vox.js';
import { palm, rock, bush, tuft, flower, crate, barrel, tree, lamp, board, mix, shade } from '../voxel/kit.js';
import { scatter, toy } from './common.js';
import { title, label } from '../world/title.js';
import { Carousel } from '../world/carousel.js';
import { Spring, clamp, hash, noise } from '../core/utils.js';
import { GALLERY, SITE } from '../content.js';

const def = {
  id: 'home',
  mood: {
    top: '#46c8f0', bot: '#c2f5e6', sun: '#fff1cf', sunI: 2.75, sky: '#dff6ff', ground: '#ffdca6', hemiI: 1.55,
  },
  step: (s) => {
    const v = new Vox();
    v.box(-3, -2, -3, 6, 1, 6, [0xc9a062, 0xbd9355]).box(-3, -1, -3, 6, 1, 6, [0xffe0a0, 0xf9d891]);
    v.cut(-3, -2, -3, 1, 2, 1).cut(2, -2, 2, 1, 2, 1);
    if (s) v.box(-1, -3, -1, 3, 1, 3, 0xa57f49);
    return v;
  },
};

const SAND = [0xffe3a6, 0xfbdb98, 0xffe9b6];
const WET = 0xe6c37e;

export function* build(ctx, index) {
  const isl = new Island(ctx, 'home', index);
  const P = ctx.stage.portrait;
  // phones get a narrower, taller island with the same things on it
  const L = P
    ? { rx: 11.4, rz: 13.4, cz: -0.6, pool: [3.4, 12.4], exit: [-2.6, 13], back: -11.2, title: [-7.7, -10.2], role: [-9.4, -2.5], deck: [0.6, 5.0], path: [[-2.6, 14], [-4.6, 9], [-6.8, 3], [-6.8, 0]] }
    : { rx: 16.4, rz: 9.9, cz: -0.4, pool: [3.6, 9.4], exit: [0.7, 9.9], back: -7.6, title: [-12.6, -5.7], role: [-12.4, -3.25], deck: [8.2, 1.7], path: [[0.7, 11], [0.4, 6.6], [-0.8, 2], [1.2, -2.2]] };
  isl.def = {
    ...def,
    focus: P ? [0, 0] : [0, 0.45],
    entry: [0, -9],
    exit: L.exit,
    pins: { panel: { x: -13.2, z: 1.15, w: 12.2, d: 5.0, fs: 0.52 }, boards: { x: 5.6, z: 8.2 } },
  };

  const rim = (x, z) => blob(x, z, 0, L.cz, L.rx, L.rz, 0.16, 11, 3.2);
  const pool = (x, z) => blob(x, z, L.pool[0], L.pool[1], 4.1, 3.6, 0.2, 4, 2.2);
  const path = L.path;
  const wetZ = L.pool[1] - 4.9;
  isl.land({
    x0: -18, x1: 18, z0: -15, z1: 15,
    mask: (x, z) => rim(x, z) < 1 || (!P && Math.hypot(x + 15.3, z - 5.8) < 2.1),
    water: (x, z) => pool(x, z) < 1 && z > wetZ,
    height: (x, z) => {
      const back = L.back - noise(x * 0.25, 2) * 1.6;
      if (z < back) return 1 + (z < back - 1.2 ? 1 : 0) + (x > 9 && z < back - 0.6 ? 1 : 0);
      if (x > 13 && z < -2 && noise(x * 0.4, z * 0.4, 8) > 0.45) return 1;
      return 0;
    },
    top: (x, z, h, wet) => {
      if (wet) return WET;
      const e = rim(x, z);
      const q = pool(x, z);
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      const tile = (Math.floor(x) + Math.floor(z)) & 1;
      if (z > wetZ && q < 1.18) return shade(WET, 0.12);
      const sand = e > 0.83 + noise(x * 0.4, z * 0.4, 3) * 0.12 || q < 1.75 + noise(x * 0.6, z * 0.6, 9) * 0.4 || z > wetZ + 1.1 + noise(x * 0.3, 1) * 2;
      if (polyDist(path, x, z) < 0.8 && !sand) return hash(i, k, 2) < 0.5 ? 0xf3d08a : 0xe9c47c;
      if (sand) return SAND[(hash(i, k) * 3) | 0];
      const g = noise(x * 0.28, z * 0.28, 21);
      return mix(tile ? 0x7ed957 : 0x74d04f, 0x4fbf5a, g * 0.75);
    },
    soil: (x, y, z, d, i, j, k) => {
      const s = hash(i, j, k);
      if (d < 3) return s < 0.5 ? 0xd9ac68 : 0xcf9f5b;
      if (s > 0.93) return 0xe8d3a6;
      return d < 8 ? (s < 0.5 ? 0xb07a48 : 0xa5703f) : s < 0.5 ? 0x8d6b5c : 0x826153;
    },
  });
  isl.fill({ deep: 0x19a9d6, shallow: 0x4fdce0, light: 0xc8fbff, foam: 0xffffff });
  yield isl; // the ground and its place in the chain are known; the rest can wait

  yield;
  // ---- lettering -----------------------------------------------------------------
  const cap = (x, y, z) => sway(hash(x, y, z) < 0.5 ? 0x5fcb57 : 0x49b552, 1);
  const words = P ? SITE.name.split(' ') : [SITE.name];
  title(isl, words, { x: L.title[0], z: L.title[1], s: P ? 0.182 : 0.172, depth: 7, face: glow(0xffffff, 3), side: 0xff8f5c, cap, capAll: 0.1, tilt: -0.24, tall: 1.22, delay: 0.1, gap: P ? 2.5 : 1.0 });
  if (!P) title(isl, ['About me'], { x: -12.9, z: 0.45, s: 0.056, depth: 3, face: glow(0xffffff, 3), side: 0xff8f5c, tilt: -0.24, tall: 1.2, delay: 0.7, step: 0.03 });
  // the profession, on driftwood planks
  SITE.role.forEach((line, i) => {
    const w = [58, 88][i] ;
    const v = new Vox();
    v.box(0, 0, -1, w * 1.9, 11, 2, (x, y) => (y === 0 || y === 10 ? 0x8a5a2f : y % 4 === 3 ? 0xb67a45 : 0xc98d52));
    v.box(5, -5, -1, 2, 5, 2, 0x7a4d28).box(Math.round(w * 1.9) - 8, -5, -1, 2, 5, 2, 0x7a4d28);
    v.set(1, 9, 1, 0x5f6b7d).set(Math.round(w * 1.9) - 2, 9, 1, 0x5f6b7d);
    const z = L.role[1] + i * 1.6;
    const x = L.role[0];
    const s = P ? 0.086 : 0.088;
    isl.put(v, x, z, { s, y: 5 * s, jitter: 0.03 });
    label(isl, line, x + 0.42, 5 * s + 0.18, z + s, { s, face: 0xffffff, align: 'left', depth: 1 });
  });

  yield;
  // ---- plants --------------------------------------------------------------------
  const palms = P
    ? [[8.6, -5.6, 15], [7.6, -9.2, 13], [9.4, -1.6, 12], [-9.6, 9.0, 13], [-9.9, 4.4, 11]]
    : [[12.6, -6.2, 15], [14.6, -2.2, 12], [9.0, -8.4, 14], [-14.7, -5.6, 14], [-16.1, 6.2, 12], [14.2, 5.8, 12]];
  palms.forEach(([x, z, h], i) => {
    const p = isl.mesh(palm(i + 2, h), { s: 0.25, at: [0.5, 0, 0.5] });
    isl.stand(p, x, z, { solid: 0.7 });
    const wob = new Spring(0, 60, 3.2);
    isl.hot({
      obj: p, free: true, quiet: true, box: [x, p.position.y, z, 1.4, h * 0.25 + 1.2, 1.4],
      onEnter: () => (wob.kick(1.1), ctx.audio?.rustle()),
      onClick: () => {
        wob.kick(2.4);
        ctx.audio?.rustle();
        drop(x, z, p.position.y + h * 0.25);
      },
      tick: (dt) => !wob.still && (p.rotation.z = wob.step(dt) * 0.14),
    });
  });
  // shaken palms drop a coconut
  const nut = isl.mesh(new Vox().ball(0, 1.5, 0, 1.8, 1.8, 1.8, [0x6b3f22, 0x7a4828]), { s: 0.14, at: [0, 1.5, 0] }).shape;
  const nuts = Array.from({ length: 6 }, () => {
    const m = isl.mesh(nut);
    m.visible = false;
    isl.group.add(m);
    return { m, n: 9 };
  });
  const drop = (x, z, y) => {
    const c = nuts.shift();
    nuts.push(Object.assign(c, { vy: 0, vx: (Math.random() - 0.3) * 1.5, vz: 1 + Math.random(), n: 0 }));
    c.m.visible = true;
    c.m.position.set(x + 0.3, y, z + 0.7);
    c.m.rotation.x = 0;
  };
  isl.tick((dt) => {
    for (const c of nuts) {
      if (c.n > 6) continue;
      c.vy -= 16 * dt;
      c.m.position.x += c.vx * dt;
      c.m.position.z += c.vz * dt;
      c.m.position.y += c.vy * dt;
      c.m.rotation.x += c.vz * dt * 3;
      const g = isl.heightAt(c.m.position.x, c.m.position.z);
      if (g !== null && c.m.position.y < g + 0.22 && c.vy < 0 && c.m.position.y > g - 1) {
        c.m.position.y = g + 0.22;
        c.vy *= -0.48;
        c.vx *= 0.7;
        c.vz *= 0.7;
        c.n++;
        ctx.audio?.knock(0.5 / c.n);
      }
    }
  });

  const R = isl.R;
  const [dx, dz] = L.deck;
  const free = (x, z) =>
    rim(x, z) < 0.93 && (P || Math.hypot(x + 6.1, z - 7.7) > 1.5) && pool(x, z) > 1.3 && polyDist(path, x, z) > 1.2 && !(Math.abs(x - dx) < 5.4 && Math.abs(z - dz) < 4.2) &&
    (P
      ? !(z > -10.4 && z < 0.4 && x < 8)
      : !(x > -13.6 && x < 9.6 && z > -6.4 && z < -0.6) && !(x > -14.2 && x < -2.6 && z > 0 && z < 7.6));
  scatter(isl, 280, 32, P ? 27 : 20, free, (x, z, i, r) => {
    const sandy = z > wetZ + 0.5 || rim(x, z) > 0.86;
    if (sandy) {
      if (r < 0.16) isl.put(shell(i), x, z);
      else if (r < 0.24) isl.put(rock(i, 1.6 + R() * 1.4, [0xd9c7a0, 0xcdb98e]), x, z);
      else if (r < 0.32) isl.put(tuft(i, [0x9fd35f, 0x7fc04f], 5, 3), x, z);
    } else if (r < 0.34) isl.put(tuft(i, [0x5fcb57, 0x3fae4d], 7, 4), x, z);
    else if (r < 0.5) isl.put(flower(i, [0xff6f91, 0xffc93c, 0xffffff, 0xff9d5c][i % 4]), x, z);
    else if (r < 0.56) isl.put(bush(i, 3.2, undefined, 0xff6f91), x, z);
    else if (r < 0.6) isl.put(rock(i, 2.6, undefined, 0x6fd05c), x, z);
  });
  // jungle wall along the back ridge
  for (let x = -13; x < 14; x += 1.25) {
    const z = L.back - 1.5 + Math.sin(x * 1.7) * 0.5;
    if (rim(x, z) > 0.96) continue;
    const k = Math.round(x * 4);
    if (hash(k) < 0.35) isl.put(tree(k, { h: 3, r: 3 }), x, z, { s: 0.25 });
    else isl.put(bush(k, 4 + hash(k, 1) * 3, undefined, hash(k, 2) < 0.4 ? 0xffc93c : 0xff6f91), x, z, { s: 0.16 });
  }

  yield;
  // ---- beach things ----------------------------------------------------------------
  const [px, pz] = L.pool;
  const put = (v, x, z, o) => isl.put(v, x, z, o);
  const parasol = (x, z) => {
    let w = 0;
    const m = toy(isl, ctx, umbrella(), x, z, { solid: 0.5, label: 'Parasol', enter: () => ((w = Math.max(w, 5)), ctx.audio.whoosh(0.4)), poke: () => ((w = 18), ctx.audio.whoosh(0.9)) });
    isl.tick((dt) => {
      if (w < 0.02) return;
      m.rotation.y += w * dt;
      w *= Math.exp(-1.5 * dt);
    });
  };
  if (P) {
    put(surfboard(0xff6f61, 0xffffff), -8.7, 7.2, { y: -0.2, solid: 0.4 });
    put(surfboard(0x3a86ff, 0xffc93c), -7.8, 7.5, { y: -0.3, solid: 0.4 });
    parasol(-5.6, 10.6);
    put(crate(7), 8.4, 1.2, { solid: 0.7 });
    put(crate(5, 0xc98d52), 8.5, 1.1, { y: 0.87 });
    put(barrel(0x3a86ff, 0xe9eef2), 7.3, 0.6, { solid: 0.5 });
    put(lamp(13, 0x7a4d28, 0xffb347, 2), 5.6, -3.0, { solid: 0.3 });
  } else {
    put(surfboard(0xff6f61, 0xffffff), 12.1, 7.2, { y: -0.2, solid: 0.4 });
    put(surfboard(0x3a86ff, 0xffc93c), 13.0, 6.8, { y: -0.3, solid: 0.4 });
    parasol(-3.6, 8.5);
    put(towel(0xff8f5c), -6.1, 7.7);
    put(crate(7), 10.8, -4.4, { solid: 0.7 });
    put(crate(5, 0xc98d52), 10.9, -4.5, { y: 0.87 });
    put(crate(6), 11.9, -3.8, { solid: 0.6 });
    put(barrel(0x3a86ff, 0xe9eef2), 9.9, -3.7, { solid: 0.5 });
    put(lamp(13, 0x7a4d28, 0xffb347, 2), -14.6, 1.0, { solid: 0.3 });
    put(lamp(13, 0x7a4d28, 0xffb347, 2), 2.7, -0.4, { solid: 0.3 });
    toy(isl, ctx, castle(), -8.6, 8.6, {
      solid: 0.8, label: 'Sandcastle',
      poke: ([x, y, z]) => {
        ctx.audio.fanfare();
        ctx.burst(isl, x, y - 0.6, z, 22, [0xf2cd85, 0xeac278, 0xff5d5d, 0xffffff], { speed: 2.4, up: 5, size: 0.13, life: 1, g: 10, spread: 0.9 });
      },
    });
  }
  put(rock(3, 5, [0xb9b0a0, 0xa89f90, 0xc7bfb0], 0x74d04f), px + 4, pz - 2.5, { solid: 0.7 });
  put(rock(8, 4, [0xb9b0a0, 0xa89f90], 0x74d04f), px - 4, pz - 2.1, { solid: 0.6 });
  // pier over the lagoon
  const pier = new Vox();
  for (let i = 0; i < 30; i++) pier.box(0, 0, i, 11, 1, 1, i % 3 === 2 ? 0x9a6237 : i % 2 ? 0xc98d52 : 0xbd8148);
  for (const a of [0, 10]) for (const b of [1, 14, 27]) pier.box(a, -8, b, 1, 12, 1, 0x7a4d28);
  isl.put(pier, px + 1.6, pz - 3.2, { abs: true, y: 0.12, s: 0.125 });

  // boat, bobbing
  const boat = isl.mesh(rowboat(), { s: 0.125, at: [0, 0, 0] });
  const [bx, bz] = [px - 0.8, pz - 0.9];
  isl.stand(boat, bx, bz, { abs: true, y: -0.24 });
  const bh = isl.hot({ obj: boat, box: [bx, -0.3, bz, 3, 1, 1.8], free: true, label: 'Row boat', onEnter: () => (rock2.kick(2.4), ctx.audio?.splash(0.4)), onClick: () => (rock2.kick(5), ctx.audio?.splash(0.7), ctx.burst(isl, bx, 0, bz, 14, [0xffffff, 0x9ff0ff], { speed: 2.5, up: 4 })) });
  const rock2 = new Spring(0, 30, 2);
  bh.tick = (dt, t) => {
    boat.position.y = -0.24 + Math.sin(t * 1.4) * 0.05;
    boat.rotation.z = clamp(Math.sin(t * 1.1) * 0.04 + rock2.step(dt) * 0.08, -0.1, 0.1);
    boat.rotation.y = 0.35 + Math.sin(t * 0.4) * 0.05;
  };

  // beach ball: gets kicked away from the pointer
  const ball = isl.mesh(new Vox().ball(0, 0, 0, 4, 4, 4, (x, y, z) => [0xff5d5d, 0xffffff, 0x3a86ff, 0xffffff, 0xffc93c, 0xffffff][Math.floor(((Math.atan2(z + 0.5, x + 0.5) + Math.PI) / 6.2832) * 5.999)]), { s: 0.12, at: [0, 0, 0] });
  const b0 = P ? [-6.6, 2.6] : [-0.2, 5.4];
  isl.stand(ball, ...b0, { y: 0.48 });
  const b = { x: b0[0], z: b0[1], vx: 0, vz: 0, y: 0.48, vy: 0 };
  const kick = (p) => {
    const hit = ctx.pointer?.local(isl);
    const a = hit ? Math.atan2(b.z - hit.z, b.x - hit.x) : Math.random() * 6.28;
    b.vx += Math.cos(a) * p;
    b.vz += Math.sin(a) * p;
    b.vy = p * 0.9;
    ctx.audio?.boing(0.5);
  };
  const hb = isl.hot({ obj: ball, free: true, label: 'Beach ball', box: [b.x, 0, b.z, 1.1, 1.1, 1.1], onEnter: () => kick(3.4), onClick: () => kick(6) });
  hb.tick = (dt) => {
    b.vy -= 18 * dt;
    b.y += b.vy * dt;
    if (b.y < 0.48) {
      b.y = 0.48;
      b.vy = Math.abs(b.vy) > 1 ? -b.vy * 0.55 : 0;
    }
    const nx = b.x + b.vx * dt;
    const nz = b.z + b.vz * dt;
    if (rim(nx, b.z) > 0.9 || pool(nx, b.z) < 1.25 || Math.abs(nx - b0[0]) > 3) b.vx *= -0.8;
    else b.x = nx;
    if (rim(b.x, nz) > 0.9 || pool(b.x, nz) < 1.25 || Math.abs(nz - b0[1]) > 4) b.vz *= -0.8;
    else b.z = nz;
    const f = Math.exp(-1.1 * dt);
    b.vx *= f;
    b.vz *= f;
    ball.position.set(b.x, b.y, b.z);
    ball.rotation.x += b.vz * dt * 2;
    ball.rotation.z -= b.vx * dt * 2;
    hb.min[0] = b.x - 0.55;
    hb.max[0] = b.x + 0.55;
    hb.min[2] = b.z - 0.55;
    hb.max[2] = b.z + 0.55;
  };

  // toucan that does a lap when the visitor points at it
  toucan(isl, ctx, P ? [-1.4, 3.7, -8.9] : [2.05, 3.05, -5.0]);

  // deck + carousel
  const deck = new Vox();
  deck.box(-38, 0, -20, 76, 1, 46, (x, y, z) => (((z + 20) % 5) === 4 ? 0x9a6237 : (Math.floor((z + 20) / 5) + Math.floor((x + 40) / 19)) & 1 ? 0xc98d52 : 0xd39a5f));
  deck.cut(-38, 0, -20, 4, 1, 4).cut(34, 0, -20, 4, 1, 4).cut(34, 0, 22, 4, 1, 4).cut(-38, 0, 22, 4, 1, 4);
  isl.put(deck, dx, dz, { jitter: 0.05 });
  isl.carousel = new Carousel(isl, dx, dz - 0.8, GALLERY);

  isl.nest = P ? [-4.4, 8.2] : [0.6, 6.9];
  yield* isl.raise();
}

function toucan(isl, ctx, home) {
  const g = new THREE.Group();
  const body = new Vox();
  body.box(-2, 0, -3, 4, 5, 6, (x, y, z) => (z > 0 && y > 0 ? 0xffffff : 0x232c47));
  body.box(-2, 4, 0, 4, 4, 4, (x, y, z) => (z > 1 && y < 6 ? 0xffffff : 0x232c47)).box(-1, 4, 4, 2, 3, 5, (x, y, z) => (z > 7 ? 0x232c47 : y > 5 ? 0xffb020 : 0xff7a3d));
  body.set(-2, 6, 2, 0x5fd0ff).set(1, 6, 2, 0x5fd0ff).box(-1, 1, -7, 2, 1, 4, 0x232c47).box(-1, -1, 0, 1, 1, 1, 0x3a86ff).box(1, -1, 0, 1, 1, 1, 0x3a86ff);
  const bm = isl.mesh(body, { s: 0.115, at: [0, 0, 0] });
  const wing = new Vox().box(0, 0, -2, 6, 1, 4, (x) => (x > 3 ? 0x3a4a78 : 0x232c47));
  const wl = isl.mesh(wing, { s: 0.115, at: [0, 0, 0] });
  const wr = isl.mesh(wing.flip(), { s: 0.115, at: [0, 0, 0] });
  wl.position.set(0.22, 0.42, 0);
  wr.position.set(-0.22, 0.42, 0);
  g.add(bm, wl, wr);
  isl.stand(g, home[0], home[2], { abs: true, y: home[1], ry: -0.4, pop: 0.9 });
  let fly = 0;
  const h = isl.hot({
    obj: g, free: true, label: 'Toucan', box: [home[0], home[1], home[2], 1.2, 1.2, 1.4],
    onEnter: () => go(), onClick: () => go(),
  });
  const go = () => {
    if (fly > 0) return;
    fly = 0.0001;
    ctx.audio?.chirp();
  };
  h.tick = (dt, t) => {
    const flap = fly > 0 ? Math.sin(t * 22) * 0.9 : -1.25;
    wl.rotation.z = fly > 0 ? flap : -1.3;
    wr.rotation.z = fly > 0 ? -flap : 1.3;
    if (fly > 0) {
      fly += dt / 5;
      if (fly >= 1) fly = 0;
      const a = fly * Math.PI * 2;
      const e = Math.sin(fly * Math.PI);
      const x = home[0] + Math.sin(a) * 11 * e ** 0.5;
      const z = home[2] + (1 - Math.cos(a)) * 6;
      g.rotation.y = Math.atan2(x - g.position.x, z - g.position.z + 1e-4);
      g.position.set(x, home[1] + e * 2.4 + Math.sin(t * 9) * 0.1, z);
      if (!fly) {
        g.position.set(...home);
        g.rotation.y = -0.4;
      }
    } else bm.rotation.y = Math.sin(t * 0.9) > 0.75 ? 0.5 : 0;
  };
}

function shell(i) {
  const v = new Vox();
  const c = [0xffb3c7, 0xffffff, 0xffd08a, 0xff8f7a][i % 4];
  if (i % 3 === 0) {
    // starfish
    v.box(0, 0, -2, 1, 1, 5, c).box(-2, 0, 0, 5, 1, 1, c).set(0, 1, 0, shade(c, 0.3));
  } else v.box(-1, 0, 0, 3, 1, 2, c).box(0, 1, 0, 1, 1, 1, shade(c, 0.3)).set(0, 0, -1, c);
  return v;
}
function surfboard(a, b) {
  const v = new Vox();
  for (let y = 0; y < 22; y++) {
    const w = Math.round(Math.sin(Math.min(1, (y + 2) / 23) * Math.PI) ** 0.6 * 3);
    v.box(-w, y, 0, w * 2, 1, 1, (x) => (x === 0 || x === -1 ? b : y > 6 && y < 10 ? b : a));
  }
  return v;
}
function umbrella() {
  const v = new Vox();
  v.box(0, 0, 0, 1, 16, 1, 0xe9eef2);
  for (let j = 0; j < 4; j++) {
    const r = 8 - j * 2;
    v.cyl('y', 0.5, 0.5, 14 + j, 1, r, (x, y, z) => (Math.floor(((Math.atan2(z, x) + Math.PI) / 6.2832) * 7.99) % 2 ? 0xff6f61 : 0xffffff), Math.max(0, r - 3));
  }
  return v.box(0, 18, 0, 1, 2, 1, 0xffc93c);
}
function towel(c) {
  return new Vox().box(-5, 0, -8, 10, 1, 16, (x, y, z) => ((z + 8) % 4 < 2 ? c : 0xffffff));
}
function castle() {
  const s = [0xf2cd85, 0xeac278];
  const v = new Vox();
  v.box(-6, 0, -5, 12, 4, 10, s);
  for (const [x, z] of [[-7, -6], [4, -6], [-7, 3], [4, 3]]) {
    v.box(x, 0, z, 4, 7, 4, s);
    v.set(x, 7, z, s).set(x + 3, 7, z, s).set(x, 7, z + 3, s).set(x + 3, 7, z + 3, s);
  }
  v.box(-2, 4, -2, 4, 6, 4, s).cut(-1, 0, 4, 2, 2, 1).box(0, 10, 0, 1, 4, 1, 0x7a4d28).box(1, 12, 0, 3, 2, 1, sway(0xff5d5d, 2));
  return v;
}
/** The hull goes on below the waterline and the floor is well above it, so it never fills up as it rocks. */
function rowboat() {
  const v = new Vox();
  for (let x = -12; x < 12; x++) {
    const w = Math.round(5 * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(x + 0.5) / 12.5, 3))));
    for (let z = -w; z < w; z++) {
      const edge = z === -w || z === w - 1 || Math.abs(x + 0.5) > 10.6;
      v.box(x, -2, z, 1, 2, 1, 0xd9574b).set(x, 0, z, 0xff6f61).set(x, 1, z, edge ? 0xff6f61 : x % 4 ? 0xa86b3a : 0x935a2f);
      if (edge) v.set(x, 2, z, 0xff6f61).set(x, 3, z, 0xffffff);
    }
  }
  v.box(-5, 2, -4, 2, 1, 8, 0xc98d52).box(4, 2, -4, 2, 1, 8, 0xc98d52);
  v.line(-2, 4, -9, 1, 4, 8, 0xe2b071);
  return v;
}
