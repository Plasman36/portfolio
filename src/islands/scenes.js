import * as THREE from '../core/three.js';
import { Vox, glow } from '../voxel/vox.js';
import { crate } from '../voxel/kit.js';
import { textVox } from '../voxel/font.js';
import { clamp, damp, ease, hash } from '../core/utils.js';

/**
 * What stands on the project rafts. Each one gets the island, the context and an empty group whose
 * origin is the middle of the raft, and returns { h: height, enter, click, tick(dt, t, front, on) }.
 * A raft is 6.4 wide (x) and 4 deep (z); its deck is at FLOOR.
 */
const FLOOR = 0.375;
const INK = 0x2b3450;
const STEEL = [0xe9eef6, 0xd9e0ec];
const WOOD = [0xc98d52, 0xbd8148, 0xd39a5f];
const PAPER = 0xfbfcff;

/** Adds models to a group: put(vox, x, y, z, cell size, pivot). */
const placer = (isl, g) => (v, x, y, z, s = 0.125, at) => {
  const m = isl.mesh(v, at ? { s, at } : { s });
  m.position.set(x, FLOOR + y, z);
  g.add(m);
  return m;
};
const pivot = (g, x, y, z) => {
  const p = new THREE.Group();
  p.position.set(x, FLOOR + y, z);
  g.add(p);
  return p;
};
/** Particles at a point of a scene, wherever its raft is now. */
const sparks = (isl, ctx, g) => {
  const q = new THREE.Vector3();
  return (x, y, z, n, color, opts) => {
    if (!isl.near) return;
    q.set(x, FLOOR + y, z);
    g.updateWorldMatrix(true, false);
    q.applyMatrix4(g.matrixWorld);
    ctx.particles.burst(q.x, q.y, q.z, n, color, opts);
  };
};

/** The sword hangs on two magnets. Click it and it leaves the holster, turns over, and snaps back. */
function holster(isl, ctx, g) {
  const put = placer(isl, g);
  const burst = sparks(isl, ctx, g);
  // a frame that carries the holster
  put(new Vox().box(-16, 0, -5, 32, 2, 10, WOOD).box(-13, 2, -2, 3, 22, 3, 0x8a5a2f).box(10, 2, -2, 3, 22, 3, 0x8a5a2f).box(-14, 24, -3, 28, 2, 5, WOOD), 0, 0, -0.5);
  const rig = pivot(g, 0, 1.72, -0.35);
  rig.rotation.z = 0.42;
  const add = (v, x, y, z, s = 0.125) => {
    const m = isl.mesh(v, { s });
    m.position.set(x, y, z);
    rig.add(m);
    return m;
  };
  const back = new Vox().box(-17, -3, 0, 30, 6, 2, (x, y) => (y === -3 || y === 2 || x === -17 || x === 12 ? 0x4a3636 : [0x6b4a42, 0x634339]));
  for (let a = -15; a < 12; a += 3) back.set(a, -2, 1, 0xe0c48d).set(a, 1, 1, 0xe0c48d);
  add(back, 0, 0, 0);
  const magnet = new Vox().box(-2, -3, 0, 4, 6, 2, (x, y) => (y < 0 ? 0x4b7bec : 0xe5484d)).box(-2, -4, 0, 4, 1, 2, STEEL).box(-2, 3, 0, 4, 1, 2, STEEL);
  add(magnet, -1.35, 0, 0.25);
  add(magnet, 0.85, 0, 0.25);
  const sword = new THREE.Group();
  const blade = new Vox().box(-22, -1, 0, 34, 3, 1, (x, y) => (y === 0 ? 0xffffff : 0xc6d0e0)).box(-23, 0, 0, 1, 1, 1, 0xffffff).set(-22, -1, 0, null).box(12, -3, -1, 2, 7, 3, 0xffc93c).box(14, -1, 0, 7, 3, 1, (x) => (x & 1 ? 0x7a2e35 : 0x64242b)).box(21, -1, -1, 2, 3, 3, 0xffc93c);
  blade.del(-22, -1, 0).del(-22, 1, 0);
  sword.add(isl.mesh(blade, { s: 0.125, at: [-2, 0.5, 0.5] }));
  sword.position.set(-0.25, 0.05, 0.62);
  rig.add(sword);
  let t0 = 9;
  let near = 0;
  const rest = 0.62;
  return {
    h: 3.7,
    enter: () => ((near = 1), ctx.audio.note(9, 0.18, 'bell')),
    click: () => {
      if (t0 < 1.2) return;
      t0 = 0;
      ctx.audio.hiss({ f: 1800, to: 5200, q: 2, d: 0.35, v: 0.2 });
    },
    tick(dt, t) {
      const was = t0;
      t0 += dt;
      near = damp(near, 0, 3, dt);
      const k = clamp(t0 / 1.1);
      if (k < 1) {
        // out, one turn, and drawn back in by the magnets
        const out = Math.sin(Math.min(1, k * 1.25) * Math.PI) * (k < 0.8 ? 1 : 0);
        sword.position.z = rest + out * 1.1;
        sword.position.y = 0.05 + out * 0.8;
        sword.rotation.z = ease.inOutCubic(clamp(k / 0.8)) * Math.PI * 2;
      } else {
        sword.rotation.z = Math.sin(t * 46) * 0.02 * near;
        sword.position.y = 0.05;
        sword.position.z = rest + near * 0.12 * Math.abs(Math.sin(t * 9));
      }
      if (was < 0.88 && t0 >= 0.88) {
        ctx.audio.clang(0.4);
        burst(-0.9, 1.5, 0.4, 7, [0xffffff, 0xffe08a], { speed: 2.4, up: 2.6, size: 0.09, life: 0.5 });
        burst(0.9, 2.2, 0.4, 7, [0xffffff, 0xffe08a], { speed: 2.4, up: 2.6, size: 0.09, life: 0.5 });
      }
    },
  };
}

/** Things hop out of a web page into the basket, and get ticked off on the list. */
function grocery(isl, ctx, g) {
  const put = placer(isl, g);
  // the page
  const page = new Vox().box(-11, 0, 0, 22, 17, 2, INK).box(-10, 1, 1, 20, 12, 1, PAPER).box(-10, 14, 1, 20, 2, 1, 0x59668a);
  page.set(-9, 14, 1, 0xff5d6c).set(-7, 14, 1, 0xffc93c).set(-5, 14, 1, 0x63c46b);
  for (let r = 0; r < 3; r++) page.box(-9, 9 - r * 4, 1, 3, 3, 1, [0xffa53c, 0xff6a6a, 0x7ccb63][r]).box(-4, 11 - r * 4, 1, 12, 1, 1, 0x8a96b3).box(-4, 9 - r * 4, 1, 8, 1, 1, 0xc2cbdf);
  page.box(-3, -1, -2, 6, 1, 5, 0x59668a);
  const w = put(page, -1.55, 0.12, -1.1);
  w.rotation.y = 0.12;
  // the list
  const list = new Vox().box(-6, 0, 0, 12, 18, 1, 0xb9824a).box(-5, 1, 0, 10, 15, 2, PAPER).box(-2, 16, 0, 4, 2, 3, 0x9aa7bd);
  for (let r = 0; r < 4; r++) list.box(-1, 12 - r * 3, 1, 5, 1, 1, 0x8a96b3);
  const board = put(list, 0.62, 0.05, -1.2);
  board.rotation.x = -0.16;
  const ticks = [0, 1, 2, 3].map((r) => {
    const m = isl.mesh(new Vox().set(0, 0, 0, 0x35a853).set(1, -1, 0, 0x35a853).set(2, 0, 0, 0x35a853).set(3, 1, 0, 0x35a853), { s: 0.11, at: [1.5, 0.5, 0.5], shadow: false });
    m.position.set(-0.38, (12.5 - r * 3) * 0.125, 0.27);
    board.add(m);
    return m;
  });
  // the basket
  const b = new Vox();
  for (let y = 0; y < 6; y++) for (let x = -9; x < 9; x++) for (let z = -6; z < 6; z++) if (y === 0 || x === -9 || x === 8 || z === -6 || z === 5) if (y === 0 || y === 5 || (x + y + z) & 1) b.set(x, y, z, y === 5 ? 0x8a5a2f : 0xd9a566);
  b.box(-9, 6, -1, 1, 5, 2, 0x8a5a2f).box(8, 6, -1, 1, 5, 2, 0x8a5a2f).box(-9, 11, -1, 18, 1, 2, 0x8a5a2f);
  put(b, 1.95, 0, 0.6);
  const items = [
    new Vox().cyl('y', 0, 0, 0, 6, 1.7, 0xff8a2a).box(-1, 6, -1, 2, 3, 2, 0x4aa544).set(-2, 7, 0, 0x4aa544),
    new Vox().box(-2, 0, -2, 4, 7, 4, (x, y) => (y > 2 && y < 5 ? 0x4b9fe8 : 0xffffff)).box(-1, 7, -2, 2, 2, 4, 0xffffff),
    new Vox().ball(0, 2, 0, 2.6, 2.5, 2.6, 0xe5484d).set(0, 5, 0, 0x7a4d28).set(1, 5, 0, 0x63c46b),
    new Vox().cyl('y', 0, 0, 0, 11, 1.8, (x, y) => (y % 3 ? 0xe0a458 : 0xf2c889)),
  ].map((v, i) => {
    const m = put(v, 0, 0, 0, 0.11);
    return { m, to: [1.35 + (i % 2) * 0.95, 0.14, 0.35 + (i >> 1) * 0.42], from: [-2.1 + i * 0.35, 1.2 - (i % 3) * 0.4, -0.8], i };
  });
  let run = 9;
  return {
    h: 2.7,
    enter: () => ctx.audio.paper(0.25),
    click: () => run > 2.6 && (run = 0),
    tick(dt) {
      const was = run;
      run += dt;
      for (const { m, to, from, i } of items) {
        const at = 0.25 + i * 0.42;
        const k = clamp((run - at) / 0.55);
        const j = 1 - k;
        m.position.set(from[0] * j + to[0] * k, FLOOR + from[1] * j + to[1] * k + Math.sin(k * Math.PI) * 1.5, from[2] * j + to[2] * k);
        m.scale.setScalar(Math.max(0.001, clamp(k * 4)));
        m.rotation.z = (i % 2 ? -1 : 1) * (0.14 + j * 2.4);
        ticks[i].scale.setScalar(Math.max(0.001, ease.outBack(clamp((run - at - 0.6) / 0.25), 3)));
        if (was < at && run >= at) ctx.audio.note(i * 2 + 2, 0.3, 'pop');
        if (was < at + 0.55 && run >= at + 0.55) ctx.audio.knock(0.25);
      }
    },
  };
}

/** Someone nods off over the books, until the band on their arm fires and the arm does the rest. */
function lockinator(isl, ctx, g) {
  const put = placer(isl, g);
  const burst = sparks(isl, ctx, g);
  put(new Vox().box(-14, 9, -5, 28, 2, 11, WOOD).box(-13, 0, -4, 2, 9, 2, 0x8a5a2f).box(11, 0, -4, 2, 9, 2, 0x8a5a2f).box(-13, 0, 3, 2, 9, 2, 0x8a5a2f).box(11, 0, 3, 2, 9, 2, 0x8a5a2f), 0, 0, 0.75);
  // an open book, a lamp and a phone that wants attention
  put(new Vox().box(-5, 0, -3, 5, 1, 6, PAPER).box(0, 0, -3, 5, 1, 6, 0xeef2f9).box(-4, 1, -2, 3, 0, 1, INK).box(-5, 0, 3, 10, 1, 1, 0x4b7bec), 0, 1.375, 0.85);
  put(new Vox().box(-2, 0, -2, 4, 1, 4, INK).box(-1, 1, -1, 1, 7, 1, INK).box(-1, 7, -1, 5, 1, 1, INK).box(2, 5, -2, 4, 2, 4, 0xff7a45).box(3, 4, -1, 2, 1, 2, glow(0xffe9a8, 14)), -1.45, 1.375, 0.35);
  const phone = put(new Vox().box(-2, 0, 0, 4, 1, 6, INK).box(-1, 1, 1, 2, 1, 4, glow(0x5fd8ff, 11)), 1.25, 1.375, 0.95, 0.11);
  // the person
  put(new Vox().box(-3, 0, -2, 2, 5, 3, 0x3f4a6b).box(1, 0, -2, 2, 5, 3, 0x3f4a6b).box(-5, 5, -5, 10, 1, 8, 0x59668a), 0, 0, -0.55);
  put(new Vox().box(-4, 0, -2, 8, 9, 5, (x, y, z) => (z === 2 && x > -2 && x < 1 && y > 3 ? 0xffffff : 0x35b39c)), 0, 0.75, -0.65);
  const head = pivot(g, 0, 1.92, -0.6);
  const skin = 0xf2bf94;
  const h = new Vox().box(-4, 0, -3, 8, 8, 7, skin).box(-4, 6, -4, 8, 3, 8, 0x3a2a2c).box(-4, 3, -4, 8, 4, 2, 0x3a2a2c).box(-4, 5, 3, 2, 1, 1, 0x3a2a2c);
  head.add(isl.mesh(h, { s: 0.125 }));
  const eyes = (v) => {
    const m = isl.mesh(v, { s: 0.125, shadow: false });
    m.position.set(0, 0, 0.51);
    head.add(m);
    return m;
  };
  const shut = eyes(new Vox().box(-3, 3, 0, 2, 1, 1, 0x8a5a44).box(1, 3, 0, 2, 1, 1, 0x8a5a44));
  const open = eyes(new Vox().box(-3, 2, 0, 2, 3, 1, 0xffffff).box(1, 2, 0, 2, 3, 1, 0xffffff).set(-2, 3, 0, INK).set(1, 3, 0, INK).box(-1, 0, 0, 2, 1, 1, 0x8a3a3a));
  const arm = (side) => {
    const p = pivot(g, side * 0.56, 1.72, -0.5);
    p.add(isl.mesh(new Vox().box(-1, -6, -1, 2, 7, 3, 0x2f9f8b), { s: 0.125 }));
    const fore = new THREE.Group();
    fore.position.set(0, -0.68, 0.06);
    p.add(fore);
    const v = new Vox().box(-1, -1, 0, 2, 2, 8, skin).box(-1, -1, 7, 2, 2, 2, skin);
    if (side > 0) v.box(-2, -2, 2, 4, 4, 3, PAPER).box(-2, 1, 3, 4, 1, 1, glow(0x5fd8ff, 12));
    fore.add(isl.mesh(v, { s: 0.125 }));
    return { p, fore };
  };
  const left = arm(-1);
  const right = arm(1);
  left.p.rotation.x = -0.35;
  // the box that drives it, with a dial
  const unit = put(new Vox().box(-3, 0, -2, 6, 4, 4, INK).box(-2, 1, 2, 2, 2, 1, 0xffc93c).set(1, 2, 2, glow(0x63f2a2, 13)).box(-3, 4, -2, 6, 1, 4, 0x3f4a6b), 2.3, 0, -0.6);
  let z = 0; // how sleepy
  let hit = 9;
  let wait = 2;
  const slap = () => {
    if (hit < 1.4) return;
    hit = 0;
    ctx.audio.zap(0.35);
    burst(0.7, 1.4, 0.1, 9, [0x8fe6ff, 0xffffff], { speed: 2, up: 2.4, size: 0.08, life: 0.4 });
  };
  return {
    h: 3.2,
    enter: () => ctx.audio.tick(0.3),
    click: slap,
    tick(dt, t, front) {
      const was = hit;
      hit += dt;
      z = hit < 1.6 ? damp(z, 0, 14, dt) : damp(z, 1, 0.7, dt);
      if (front && !ctx.reduced && (wait -= dt) < 0 && z > 0.9) {
        wait = 5;
        slap();
      }
      const awake = hit < 2.6;
      shut.visible = !awake;
      open.visible = awake;
      const k = clamp(hit / 0.16);
      const back = clamp((hit - 0.3) / 0.5);
      const up = hit < 1 ? k * (1 - back) : 0;
      right.p.rotation.x = -0.35 - up * 0.75;
      right.p.rotation.z = up * 0.2;
      right.fore.rotation.x = -up * 1.35 + (hit < 0.14 ? Math.sin(t * 90) * 0.1 : 0);
      right.fore.rotation.y = -up * 0.95;
      const jolt = hit < 1.2 ? Math.sin(clamp((hit - 0.15) / 0.5) * Math.PI) : 0;
      head.rotation.z = jolt * 0.34;
      head.rotation.x = z * 0.42 + Math.sin(t * 1.4) * 0.05 * z;
      head.position.y = FLOOR + 1.92 - z * 0.05;
      unit.scale.y = 1 + (hit < 0.3 ? Math.sin(t * 60) * 0.12 : 0);
      phone.position.y = FLOOR + 1.375 + Math.max(0, Math.sin(t * 24)) * 0.03 * (t % 3 < 0.7 ? 1 : 0);
      if (was < 0.15 && hit >= 0.15) {
        ctx.audio.knock(0.6);
        burst(0.45, 2.4, 0, 8, [0xffc93c, 0xffffff], { speed: 2.6, up: 2.6, size: 0.1, life: 0.5 });
      }
    },
  };
}

/** A phone looks at lunch: a line sweeps over the plate and the bars fill up. */
function calories(isl, ctx, g) {
  const put = placer(isl, g);
  put(new Vox().box(-25, 0, -7, 38, 1, 17, (x, y, z) => (((x >> 2) + (z >> 2)) & 1 ? 0xffffff : 0xff8f8f)), 0, 0, 0);
  put(new Vox().cyl('y', 0, 0, 0, 1, 9.6, 0xf4f7fb).cyl('y', 0, 0, 1, 1, 10.4, 0xffffff, 8), -1.1, 0.125, 0.3);
  const lunch = pivot(g, -1.1, 0.25, 0.3);
  const add = (v, x, y, z, s = 0.125) => {
    const m = isl.mesh(v, { s });
    m.position.set(x, y, z);
    lunch.add(m);
    return m;
  };
  const bun = [0xe0a04e, 0xd6954a];
  const burger = new Vox().cyl('y', 0, 0, 0, 2, 5, bun).cyl('y', 0, 0, 2, 2, 5.4, [0x7a4630, 0x6d3d2a]).cyl('y', 0, 0, 4, 1, 5.8, (x, y, z) => (hash(x, z) < 0.6 ? 0xffc93c : 0x7ccb63)).cyl('y', 0, 0, 5, 1, 5.2, 0xe5484d).cyl('y', 0, 0, 6, 2, 5.2, bun).cyl('y', 0, 0, 8, 1, 3.8, bun);
  for (let i = 0; i < 9; i++) burger.set(Math.round(Math.cos(i * 2.4) * (i % 4)), 9 - (i % 4 > 2 ? 1 : 0), Math.round(Math.sin(i * 2.4) * (i % 4)), 0xfff0c8);
  add(burger, -0.35, 0, 0.05, 0.12);
  const fries = new Vox().box(-3, 0, -2, 6, 4, 4, 0xe5484d);
  for (let x = -3; x < 3; x++) for (let z = -2; z < 2; z++) fries.box(x, 4, z, 1, 1 + Math.floor(hash(x, z) * 4), 1, [0xffd76a, 0xf5c44e]);
  add(fries, 0.68, 0, 0.1, 0.1);
  // the sweeping line and the corners of what the camera sees
  const line = put(new Vox().box(-11, 0, 0, 22, 1, 1, glow(0x63f2a2, 14)), -1.1, 0.5, 0.3, 0.125);
  line.castShadow = false;
  const marks = pivot(g, -1.1, 0.2, 0.3);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const m = isl.mesh(new Vox().box(0, 0, 0, 4, 1, 1, glow(0xffffff, 13)).box(0, 0, 0, 1, 1, 4, glow(0xffffff, 13)), { s: 0.11, shadow: false });
    m.position.set(a * 1.42, 0, b * 1.42);
    m.rotation.y = a < 0 ? (b < 0 ? 0 : Math.PI / 2) : b < 0 ? -Math.PI / 2 : Math.PI;
    marks.add(m);
  }
  // the phone on its stand
  const v = new Vox().box(-6, 0, 0, 12, 21, 2, INK).box(-5, 2, 1, 10, 17, 1, 0x35436b).box(-1, 0, 1, 2, 1, 1, 0x8a96b3).box(-4, 11, 1, 8, 7, 1, 0x4b7bec).box(-2, 13, 1, 4, 3, 1, 0xe0a04e).box(-2, 15, 1, 4, 1, 1, 0xf2c889).box(-2, 13, 1, 4, 1, 1, 0x7a4630);
  const phone = pivot(g, 2.05, 0.1, -0.15);
  phone.rotation.set(-0.2, -0.32, 0);
  phone.add(isl.mesh(v, { s: 0.125 }));
  put(new Vox().box(-4, 0, -4, 8, 1, 6, 0x59668a).box(-1, 1, -4, 2, 8, 1, 0x59668a), 2.05, 0, -0.25);
  const bars = [0x63f2a2, 0xffc93c, 0xff7a6a].map((c, i) => {
    const m = isl.mesh(new Vox().box(0, 0, 0, 8, 1, 1, glow(c, 10)), { s: 0.125, shadow: false });
    m.position.set(-0.5, (8 - i * 2.4) * 0.125, 0.14);
    phone.add(m);
    return m;
  });
  const full = [0.95, 0.6, 0.78];
  let run = 9;
  return {
    h: 3.1,
    enter: () => ctx.audio.note(7, 0.2, 'chip'),
    click: () => {
      if (run < 1.6) return;
      run = 0;
      ctx.audio.tone({ f: 660, to: 990, type: 'square', d: 0.09, v: 0.08 });
    },
    tick(dt, t, front) {
      const was = run;
      run += dt;
      const busy = run < 1.5;
      const s = busy ? run / 1.5 : t * 0.35;
      line.position.z = 0.3 + Math.cos(s * Math.PI * 2) * 1.25;
      line.position.y = FLOOR + 0.35 + Math.max(0, 1 - Math.abs(line.position.z - 0.35) / 0.9) * 0.75;
      line.visible = busy || front;
      marks.scale.setScalar(busy ? 1 + 0.22 * (1 - ease.outCubic(clamp(run * 4))) : 1 + Math.sin(t * 2.4) * 0.02);
      bars.forEach((b, i) => (b.scale.x = Math.max(0.02, full[i] * (busy ? 0.1 : ease.outCubic(clamp((run - 1.5 - i * 0.16) / 0.5))))));
      lunch.position.y = FLOOR + 0.25 + (run < 0.4 ? Math.sin((run / 0.4) * Math.PI) * 0.25 : 0);
      if (was < 1.5 && run >= 1.5) [0, 1, 2].forEach((i) => ctx.audio.note(i * 2 + 4, 0.3, 'chip', i * 0.12));
    },
  };
}

/** A side-on level. The hero runs it, and every earlier life runs along, making the same moves. */
function again(isl, ctx, g) {
  const put = placer(isl, g);
  const burst = sparks(isl, ctx, g);
  const S = 0.125;
  // the set: a backdrop with a floor, steps, spikes and a door
  const v = new Vox().box(-23, 0, -3, 46, 22, 2, (x, y) => (hash(x >> 2, y >> 2, 3) < 0.12 ? 0x34406b : 0x2b3558)).box(-24, 22, -3, 48, 1, 3, 0x59668a).box(-24, 0, -3, 1, 22, 3, 0x59668a).box(23, 0, -3, 1, 22, 3, 0x59668a);
  const block = [0x6d7fb8, 0x6273ab];
  v.box(-23, 0, -1, 16, 3, 7, block).box(-3, 0, -1, 26, 3, 7, block).box(-23, 3, -1, 16, 1, 7, 0x8fe0b0).box(-3, 3, -1, 26, 1, 7, 0x8fe0b0);
  v.box(1, 9, -1, 9, 2, 6, block).box(1, 11, -1, 9, 1, 6, 0x8fe0b0).box(14, 13, -1, 9, 2, 6, block).box(14, 15, -1, 9, 1, 6, 0x8fe0b0);
  for (let x = -7; x < -3; x += 2) v.box(x, 0, 0, 2, 1, 5, 0xd9455a).box(x, 1, 1, 1, 2, 1, 0xff8a94).box(x, 1, 3, 1, 2, 1, 0xff8a94);
  v.box(18, 16, -1, 4, 6, 1, glow(0xffe08a, 12)).box(17, 16, -1, 1, 6, 2, 0xffc93c).box(17, 21, -1, 5, 1, 2, 0xffc93c);
  put(v, 0, 0, -0.55, S);
  // [time, x, y] on the set: run, jump the spikes, up both ledges and through the door
  const way = [[0, -20, 4], [0.7, -11, 4], [1.15, 0, 4], [1.5, 4, 4], [1.95, 5, 12], [2.35, 8, 12], [2.85, 16, 16], [3.2, 19.5, 16]];
  const jump = [0, 4, 0, 5, 0, 4, 0];
  const LAST = way[way.length - 1][0];
  const at = (t, o) => {
    let i = way.findIndex(([q]) => q > t) - 1;
    if (i < 0) i = t <= 0 ? 0 : way.length - 2;
    const [a, b] = [way[i], way[i + 1]];
    const k = clamp((t - a[0]) / (b[0] - a[0]));
    o.x = (a[1] + (b[1] - a[1]) * k) * S;
    o.y = (a[2] + (b[2] - a[2]) * k + Math.sin(k * Math.PI) * jump[i]) * S;
    o.air = jump[i] > 0 && k > 0 && k < 1;
  };
  const hero = (c, d) => new Vox().box(-2, 0, -2, 4, 5, 4, c).set(-1, 3, 2, INK).set(1, 3, 2, INK).box(-2, 5, -2, 4, 1, 4, d);
  const cast = [[0xffc93c, 0xf2a71b], [0x9fd8ff, 0x7fc0f0], [0x7f96d8, 0x6a80c4], [0x5a6aa6, 0x4d5b92]].map(([c, d], i) => {
    const m = put(hero(c, d), 0, 0, 0.12 - i * 0.02, 0.14, [0, 0, 0]);
    return { m, late: i * 0.42, o: {} };
  });
  let t = 1.2;
  let fall = 0; // the hero missed a jump
  let gone = 0;
  return {
    h: 3.1,
    enter: () => ctx.audio.note(5, 0.2, 'chip'),
    click: () => {
      if (gone > 0) return;
      gone = 0.9;
      fall = 1;
      const { x, y } = cast[0].o;
      burst(x, y + 0.3, 0.2, 14, [0xffc93c, 0xffffff], { speed: 2.6, up: 3.4, size: 0.12, life: 0.7 });
      ctx.audio.tone({ f: 520, to: 90, type: 'square', d: 0.35, v: 0.14, lp: 2400 });
    },
    tick(dt) {
      if (gone > 0) {
        gone -= dt;
        if (gone <= 0) {
          t = 0; // and again
          ctx.audio.note(0, 0.25, 'chip');
          ctx.audio.note(4, 0.25, 'chip', 0.08);
        }
      } else t += dt;
      if (t > LAST + cast.length * 0.42 + 0.7) t = 0;
      for (const { m, late, o } of cast) {
        const q = t - late;
        at(Math.max(0, q), o);
        const on = clamp(q * 6 + 1) * (1 - clamp((q - LAST) * 6)) * (gone > 0 && !late ? 0 : 1);
        m.position.x = o.x;
        m.position.y = FLOOR + o.y;
        m.scale.set(Math.max(0.001, on * (o.air ? 0.88 : 1)), Math.max(0.001, on * (o.air ? 1.14 : 1 + Math.abs(Math.sin(q * 13)) * 0.08)), Math.max(0.001, on));
      }
    },
  };
}

/** Cards ride down a stepped slope from red to blue and land on two piles, against the clock. */
function gradient(isl, ctx, g) {
  const put = placer(isl, g);
  // the slope, high at the back left
  const stops = [0xe5484d, 0xf2784b, 0xffb03a, 0xffd34d, 0xa8d65c, 0x4fc48a, 0x3aa7c4, 0x3f7fd6];
  const drop = (x, z) => clamp((x + 22) / 40 + (z + 12) / 90 + (Math.sin(x * 0.3) + Math.cos(z * 0.45)) * 0.02);
  const v = new Vox();
  for (let x = -24; x < 16; x++)
    for (let z = -14; z < 6; z++) {
      const d = drop(x, z);
      const h = Math.round(15 * (1 - d) ** 1.7 / 2) * 2 + 1;
      v.box(x, 0, z, 1, h, 1, (a, y) => stops[Math.min(7, Math.floor((1 - (y + 1) / 17) * 8.4))]);
    }
  put(v, 0, 0, 0);
  const top = (x, z) => {
    const d = drop(x / 0.125, z / 0.125);
    return x > 1.95 ? 0.02 : (Math.round(15 * (1 - d) ** 1.7 / 2) * 2 + 1) * 0.125;
  };
  // two piles on a felt mat
  put(new Vox().box(-24, 0, 0, 48, 1, 9, 0x23765c).box(-24, 0, 8, 48, 1, 1, 0x1b5c48), 0, 0, 0.8);
  const spots = [[0.5, 1.4], [1.75, 1.4]];
  const card = (red, n) => {
    const q = new Vox().box(-4, 0, -5, 8, 1, 11, (x, y, z) => ((x === -4 || x === 3) && (z === -5 || z === 5) ? null : PAPER));
    const c = red ? 0xe5484d : INK;
    q.set(-3, 0, -4, c).set(2, 0, 4, c);
    if (n % 3 === 0) q.box(-1, 0, -1, 2, 1, 3, c).box(-2, 0, 0, 4, 1, 1, c);
    else if (n % 3 === 1) q.box(-2, 0, -1, 1, 1, 2, c).box(1, 0, -1, 1, 1, 2, c).box(-1, 0, 0, 2, 1, 2, c);
    else q.box(-1, 0, -2, 2, 1, 2, c).box(-1, 0, 1, 2, 1, 2, c);
    return q;
  };
  spots.forEach(([x, z], i) => {
    for (let k = 0; k < 4; k++) put(card((k + i) % 2, k + i), x + (hash(k, i) - 0.5) * 0.1, 0.125 + k * 0.05, z, 0.1).rotation.y = (hash(k, i, 2) - 0.5) * 0.3;
  });
  put(new Vox().box(-4, 0, -5, 8, 5, 11, (x, y, z) => (y === 4 || (x + z) & 1 ? 0x4b7bec : 0x3f6fe0)).box(-3, 4, -4, 6, 1, 9, (x, y, z) => ((x + z) & 1 ? 0xffffff : 0x4b7bec)), -2.1, 0.125, 1.4, 0.1);
  // the timer
  const clock = new Vox().cyl('z', 0, 0, 0, 2, 5.6, INK).cyl('z', 0, 0, 1, 1, 4.6, PAPER).box(-1, 5, 0, 2, 2, 2, INK).box(-4, -7, -1, 2, 3, 4, INK).box(2, -7, -1, 2, 3, 4, INK);
  put(clock, 2.4, 0.88, -1.1);
  const handle = pivot(g, 2.4, 0.88, -0.83);
  handle.add(isl.mesh(new Vox().box(0, 0, 0, 1, 4, 1, 0xe5484d), { s: 0.125, at: [0.5, 0, 0.5], shadow: false }));
  const deal = [0, 1, 2, 3].map((i) => ({ m: put(card(i % 2, i), 0, 0, 0, 0.1), k: i / 4, i }));
  let fast = 0;
  return {
    h: 3,
    enter: () => ctx.audio.paper(0.3),
    click: () => ((fast = 1), ctx.audio.paper(0.5)),
    tick(dt, t, front) {
      fast = damp(fast, 0, 0.7, dt);
      handle.rotation.z = -Math.floor(t * (1 + fast * 9)) * (Math.PI / 6);
      const v = (front || fast > 0.05 ? 0.2 : 0.09) + fast * 1.1;
      for (const c of deal) {
        c.k += dt * v;
        if (c.k >= 1) {
          c.k -= 1;
          c.i = (c.i + 1) % 2;
          if (front && isl.near) ctx.audio.paper(0.12);
        }
        const [px, pz] = spots[c.i % 2];
        const k = c.k;
        if (k < 0.78) {
          // riding the steps
          const q = k / 0.78;
          const x = -2.6 + q * 3.9;
          const z = -1.05 + Math.sin(q * 5 + c.i) * 0.35;
          c.m.position.set(x, FLOOR + top(x, z) + 0.05 + Math.abs(Math.sin(q * 20)) * 0.1, z);
          c.m.rotation.set(0, 0.3 + Math.sin(q * 6) * 0.4, -0.18);
          c.m.scale.setScalar(clamp(q * 9 + 0.01));
        } else {
          const q = (k - 0.78) / 0.22;
          const [x0, z0] = [1.3, -1.05 + Math.sin(5 + c.i) * 0.35];
          c.m.position.set(x0 + (px - x0) * q, FLOOR + 0.33 + Math.sin(q * Math.PI) * 0.8, z0 + (pz - z0) * q);
          c.m.rotation.set(0, q * Math.PI * 2, 0);
          c.m.scale.setScalar(1);
        }
      }
    },
  };
}

/** For a project that has no scene yet. */
function boxed(isl, ctx, g) {
  const put = placer(isl, g);
  const c = put(crate(14, 0xc98d52, 0x8a5a2f), 0, 0, 0);
  const mark = isl.mesh(textVox('?', { depth: 1, face: 0xffc93c, side: 0xffc93c }), { s: 0.16, at: [3, 0, 0], jitter: 0 });
  mark.position.set(0, FLOOR + 0.3, 0.9);
  g.add(mark);
  let hop = 0;
  return { h: 2.3, click: () => ((hop = 1), ctx.audio.knock(0.6)), tick: (dt, t) => ((hop = damp(hop, 0, 5, dt)), (c.rotation.z = Math.sin(t * 30) * 0.05 * hop)) };
}

export const SCENES = { holster, grocery, lockinator, calories, again, gradient, crate: boxed };
