import * as THREE from '../core/three.js';
import { Island, setRod } from '../world/island.js';
import { Vox, glow } from '../voxel/vox.js';
import { shade } from '../voxel/kit.js';
import { title } from '../world/title.js';
import { cube } from '../core/batch.js';
import { Spring, clamp, damp, hash, lerp, noise } from '../core/utils.js';
import { sign, strata } from './common.js';
import { Copper, bus, bypass, capacitor, chip, inline, lamp, pulses } from './circuit.js';

const W = [0xf6f8fc, 0xebf0f7];
const INK = 0x2b3450;
const GOLD = [0xffcf4a, 0xf2bd35];
const CHIP = 0x2a3044;
const ORANGE = 0xff7a3d;
const PIN = 0xd5dde9;

/** A circuit board big enough to walk on, with the tendon-driven hand growing out of it. */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'hand', index);
  const P = ctx.stage.portrait;
  const L = P
    ? { rx: 11, rz: 14.4, title: [-7.3, -11], hand: [0.4, -0.6], joint: [-7, 8.4], mcu: [0.6, 8.6], vr: [7.4, 8.2], entry: [0, -14], exit: [0, 14] }
    : { rx: 16, rz: 9.8, title: [-14.2, -5.8], hand: [6.8, -1.6], joint: [1.7, 4.2], mcu: [6.8, 5.75], vr: [13.0, 2.6], entry: [-1.5, -9.6], exit: [-4, 9.6] };
  isl.def = {
    id: 'hand',
    focus: P ? [0, 0] : [0, 0.2],
    entry: L.entry,
    exit: L.exit,
    pins: { panel: { x: -13.8, z: -1.3, w: 12.8, d: 7.2, fs: 0.48 } },
    mood: { top: '#ff9a76', bot: '#ffe6b8', sun: '#fff0d8', sunI: 2.75, sky: '#ffeadd', ground: '#ffc9a0', hemiI: 1.5 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, (x, y, z) => (x === -3 || x === 2 || z === -3 || z === 2 ? GOLD[0] : [0x2f6fe4, 0x2a66d6][(x + z) & 1])).box(-3, -2, -3, 6, 1, 6, 0xefe3b4).box(-1 + s % 2, 0, -1, 2, 1, 2, s === 1 ? glow(0x63f2a2, 12) : CHIP),
  };
  const [hx, hz] = L.hand;
  // board outline: straight cuts and tabs rather than a coastline
  const inside = (x, z) => {
    const ax = Math.abs(x);
    const az = Math.abs(z);
    if (ax > L.rx || az > L.rz) return false;
    if (ax + az > L.rx + L.rz - 3) return false;
    if (Math.hypot(x + L.rx - 1.6, z + L.rz - 2.4) < 0.9) return true;
    if (z > L.rz - 1.2 && x > -L.rx + 5 && x < -L.rx + 6.2) return false;
    if (z > L.rz - 1.2 && x > 3.5 && x < 5) return false;
    if (z < -L.rz + 1.5 && x > 1 && x < 3) return false;
    if (x > L.rx - 1.4 && z > -1 && z < 1.4) return false;
    if (x < -L.rx + 1 && Math.abs(((z + 40) % 2) - 1) < 0.5 && z > -4 && z < 3) return false;
    return true;
  };
  const holes = P ? [[-9.2, -10.8], [9, -10.6], [-9.2, 11], [9, 11]] : [[-14, -7.4], [14, -7.2], [-13.8, 7.6], [13.8, 7.4]];
  isl.land({
    x0: -17, x1: 17, z0: -15.5, z1: 15.5,
    mask: (x, z) => inside(x, z) || (!P && x > 15.9 && x < 17 && z > -6 && z < -3.4),
    top: (x, z) => {
      for (const [a, b] of holes) {
        const d = Math.hypot(x - a, z - b);
        if (d < 0.45) return 0x1c2f63;
        if (d < 1.05) return GOLD[0];
      }
      if (z > L.rz - 1.6 && x > 5.2 && x < L.rx - 2.6) return Math.floor(x * 2) % 2 ? GOLD[1] : 0x2458bd;
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      return shade(((i >> 1) + (k >> 1)) & 1 ? 0x2f6fe4 : 0x2b69da, (noise(x * 0.3, z * 0.3, 2) - 0.5) * 0.18);
    },
    soil: strata([[1, 0x2458bd, 0x2458bd], [1, 0xefe3b4, 0xe8dba6], [1, 0xd98f4a, 0xd98f4a], [1, 0xefe3b4, 0xe8dba6], [3, 0x33406e, 0x2d3963], [30, 0x3b4a80, 0x344274]], (s) => (s > 0.985 ? glow(0x63f2a2, 11) : 0x4a5a94), 0.05),
    lip: 0,
    depth: (x, z, r) => 6 + Math.min(r, 5) + Math.floor(noise(x * 0.5, z * 0.5, 8) * 7),
  });
  yield isl; // the ground and its place in the chain are known; the rest can wait

  title(isl, ['Bionic', 'Hand'], { x: L.title[0], z: L.title[1], s: P ? 0.17 : 0.142, depth: 5, face: glow(0xffffff, 3), side: 0xffb52e, tilt: -0.24, tall: 1.18, gap: 1.3, delay: 0.1 });
  sign(isl, '2025', P ? 6.6 : 1.4, P ? -12.6 : -7.4, { wood: 0x2a3044, frame: 0x59668a, face: glow(0x63f2a2, 9), s: 0.082 });

  const fingers = bigHand(isl, ctx, hx, hz, P);
  jointStand(isl, ctx, ...L.joint);
  teensy(isl, ctx, ...L.mcu);
  headset(isl, ctx, ...L.vr);

  yield;
  // ---- wiring ----------------------------------------------------------------------------
  const cu = new Copper(isl);
  const net = wires(L, P);
  for (const f of net.frames) cu.frame(...f);
  const all = [...net.fingers, ...net.lines];
  for (const t of all) cu.line(t);
  for (const [x, z] of net.vias) cu.via(x, z);
  yield;

  // one lamp and one resistor for every finger, in its line
  const lit = net.fingers.map((t, i) => {
    const [x, , z] = [t[0][0], 0, net.lamps];
    inline(cu, 'smd', x, net.smds, 1, 1);
    const f = fingers[4 - i]; // the little finger is on the left
    return { f, m: lamp(isl, cu, x, z, 0x63f2a2, () => ((f.nudge = 0.7), ctx.audio.twang(0.7, f.i))) };
  });
  for (const [n, x, z, turn, d] of net.chips) {
    isl.put(chip(n, d), x, z, { s: 0.25, rot: turn, y: 0.05, solid: 0.9 });
  }
  net.caps.forEach(([x, z, turn], i) => capacitor(isl, ctx, cu, x, z, [0x7a4fd0, 0x2e9fd8, 0xf0568c, 0x2fa66a][i % 4], turn));
  net.across.forEach(([x, z, turn], i) => inline(cu, 'resistor', x, z, turn, i + 3));
  net.loose.forEach(([x, z, turn], i) => bypass(cu, x, z, turn, i));
  // plated holes all round the edge, where there is room
  const [ex, ez] = [L.rx - 0.75, L.rz - 0.75];
  const cut = 2.4;
  const edge = [[-ex + cut, -ez], [ex - cut, -ez], [ex, -ez + cut], [ex, ez - cut], [ex - cut, ez], [-ex + cut, ez], [-ex, ez - cut], [-ex, -ez + cut], [-ex + cut, -ez]];
  edge.slice(1).forEach(([bx, bz], i) => {
    const [ax, az] = edge[i];
    const n = Math.round(Math.hypot(bx - ax, bz - az) / 1.4);
    for (let q = 0; q < n; q++) {
      const x = Math.round((ax + ((bx - ax) * q) / n) * 8) / 8;
      const z = Math.round((az + ((bz - az) * q) / n) * 8) / 8;
      const room = [-0.6, 0.6].every((d) => inside(x + d, z) && inside(x, z + d));
      if (room && cu.clear(x, z) && !isl.taken(x, z, 0.5) && holes.every(([a, b]) => Math.hypot(x - a, z - b) > 1.5) && !(z > L.rz - 2 && x > 4.8)) cu.via(x, z);
    }
  });
  cu.bake();

  const dots = pulses(isl, all);
  const line = dots.slice(0, 5);
  let flash = 0;
  isl.onBurst = () => (flash = 1.2);
  line.forEach((p) => (p.own = false));
  isl.tick((dt) => {
    flash = Math.max(0, flash - dt);
    lit.forEach(({ f, m }, i) => {
      // the signal runs ahead of the finger
      const on = f.k.to > 0.25;
      if (on && !f.was && line[i].d < 0) line[i].d = 0;
      f.was = on;
      m.visible = flash ? Math.random() < 0.5 : f.k.x > 0.22;
    });
  });

  isl.nest = P ? [-4.6, 5.6] : [0.6, 7.6];
  yield* isl.raise();
}

// ---- the hand ------------------------------------------------------------------------------

const POSES = [
  // curl per finger: thumb, index, middle, ring, little
  [0, 0, 0, 0, 0],
  [1, 1, 1, 1, 1],
  [1, 0, 0, 1, 1],
  [0, 0, 1, 1, 0],
  [1, 0, 1, 1, 1],
  [0, 1, 1, 1, 1],
  [0.75, 0.8, 0, 0, 0],
];

const drumY = (i) => (i % 2 ? 8.3 : 5.1);

function bigHand(isl, ctx, x, z, P) {
  const S = P ? 0.2 : 0.222;
  const g = new THREE.Group();
  // forearm: servo drums that wind the tendons
  const arm = new Vox();
  arm.box(-10, 0, -8, 20, 2, 16, (a, b) => (b ? 0x59668a : INK)).box(-8, 2, -6, 16, 1, 12, 0x6d7896);
  arm.box(-6, 3, -4, 12, 9, 7, (a, b, c) => (b === 3 || b === 11 ? ORANGE : c === 2 && a > -5 && a < 4 && b > 5 && b < 10 ? CHIP : W[(a + b) & 1])).box(-4, 12, -2, 8, 2, 4, INK);
  arm.box(-1, 7, 2, 1, 1, 1, glow(0x63f2a2, 14)).box(0, 5, 2, 1, 1, 1, glow(0xffc93c, 14));
  g.add(isl.mesh(arm, { s: S }));
  const drums = [];
  for (let i = 0; i < 5; i++) {
    const d = isl.mesh(new Vox().cyl('z', 0, 0, -1, 1, 1.6, INK).cyl('z', 0, 0, 0, 1, 1.6, (a, b) => (a === 0 ? 0xffffff : ORANGE)), { s: S });
    // two rows, far enough apart that they can turn without cutting into each other
    d.position.set((i - 2) * 2.6 * S, drumY(i) * S, 4 * S);
    d.scale.setScalar(0.9);
    g.add(d);
    drums.push(d);
  }
  const wrist = new THREE.Group();
  wrist.position.y = 14 * S;
  g.add(wrist);
  const pv = new Vox();
  pv.box(-6, 0, -2, 12, 12, 4, (a, b, c) => (b === 0 ? INK : c === 1 && b > 2 && b < 9 && a > -4 && a < 3 ? ((a + b) & 3 ? 0xdbe3ee : 0xc9d4e4) : W[(a + b) & 1]));
  pv.cut(-6, 0, -2, 2, 2, 4).cut(4, 0, -2, 2, 2, 4).box(-4, 1, 2, 8, 1, 1, ORANGE).box(-5, 10, 2, 10, 1, 1, INK).box(-1, 5, 2, 2, 2, 1, glow(0x5fd8ff, 13));
  wrist.add(isl.mesh(pv, { s: S }));

  const fingers = [];
  const seg = (w, h) => new Vox().box(-w / 2, 1, -1, w, h, 3, (a, b, c) => (b === h && w > 2 ? W[1] : W[(a + b) & 1])).box(-w / 2, 0, -1, w, 1, 2, INK).box(-w / 2, -1, -1, w, 1, 2, ORANGE);
  const defs = [
    { n: 'Thumb', x: 6.4, y: 3.4, len: [4, 4], w: 3, rz: -0.95, ry: -0.5 },
    { n: 'Index finger', x: 4.4, y: 12.6, len: [6, 4, 3], w: 3, rz: -0.1 },
    { n: 'Middle finger', x: 1.4, y: 13.2, len: [7, 5, 3], w: 3, rz: -0.02 },
    { n: 'Ring finger', x: -1.7, y: 12.8, len: [6, 5, 3], w: 3, rz: 0.06 },
    { n: 'Little finger', x: -4.7, y: 11.8, len: [5, 3, 3], w: 3, rz: 0.17 },
  ];
  for (const [i, f] of defs.entries()) {
    const root = new THREE.Group();
    root.position.set(f.x * S, f.y * S, 0.12 * S);
    root.rotation.z = f.rz;
    root.rotation.y = f.ry || 0;
    wrist.add(root);
    const joints = [];
    let at = root;
    f.len.forEach((h, k) => {
      const j = new THREE.Group();
      j.position.y = k ? (f.len[k - 1] + 2) * S : 0;
      const m = isl.mesh(seg(f.w - (k === f.len.length - 1 ? 1 : 0), h), { s: S, at: [0, 0, 0.5] });
      m.scale.x = 0.96 - k * 0.08; // a little slimmer each time, so curled segments never share a face
      j.add(m);
      at.add(j);
      at = j;
      joints.push(j);
    });
    const tip = new THREE.Object3D();
    tip.position.set(0, (f.len[f.len.length - 1] + 0.6) * S, 2.2 * S);
    at.add(tip);
    const mid = new THREE.Object3D();
    mid.position.set(0, f.len[0] * 0.8 * S, 2.6 * S);
    joints[0].add(mid);
    const cable = [0, 1, 2].map(() => {
      const m = cube(ORANGE);
      g.add(m);
      return m;
    });
    fingers.push({ ...f, i, root, joints, tip, mid, cable, k: new Spring(0, 120, 11), poke: 0, nudge: 0 });
  }
  isl.stand(g, x, z, { ry: -0.12, pop: 0.25, solid: 2.4 });
  let pose = 0;
  let hold = 0;
  let wave = 0;

  const next = () => {
    pose = (pose + 1) % POSES.length;
    hold = 5;
    ctx.audio.servo(0.8, pose % 2 === 0);
    POSES[pose].forEach((c, i) => c > 0.5 && setTimeout(() => ctx.audio.twang(0.35, i), i * 45));
  };
  // each finger answers on its own, like keys on a piano
  for (const f of fingers) {
    const len = f.len.reduce((a, b) => a + b + 2, 0) * S;
    const cx = x + f.x * S + Math.sin(-f.rz) * len * 0.5;
    const cy = 14 * S + f.y * S + Math.cos(f.rz) * len * 0.25;
    isl.hot({
      obj: f.root, free: true, label: f.n, part: f.i === 0 ? undefined : 0,
      quiet: false, box: [cx, cy, z + 0.1, (f.i ? 3.2 : 7) * S, f.i ? len * 0.95 : 8 * S, 4.4 * S],
      onEnter: () => ((f.poke = 1), ctx.audio.twang(0.8, f.i)),
      onLeave: () => (f.poke = 0),
      onClick: next,
    });
  }
  const h = isl.hot({ obj: wrist, free: true, label: 'Tendon-driven hand', part: 0, box: [x, 0, z, 15 * S, 26 * S, 10 * S], onEnter: () => ((wave = 1.4), ctx.audio.servo(0.6)), onClick: next });
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  h.tick = (dt, t) => {
    hold -= dt;
    wave = Math.max(0, wave - dt);
    if (hold < 0 && pose) pose = 0;
    wrist.rotation.z = Math.sin(t * 0.9) * 0.04 + Math.sin(wave * 9) * 0.16 * clamp(wave);
    wrist.rotation.y = damp(wrist.rotation.y, clamp(((ctx.pointer?.local(isl)?.x ?? x) - x) * 0.05, -0.4, 0.4), 4, dt);
    for (const f of fingers) {
      const roll = Math.max(0, Math.sin(t * 1.15 - f.i * 0.55)) ** 6 * 0.55;
      f.nudge = Math.max(0, f.nudge - dt);
      f.k.to = Math.max(POSES[pose][f.i], f.poke, f.nudge ? 1 : 0, pose ? 0 : roll * 0.8) + 0.06;
      const k = f.k.step(dt);
      f.joints.forEach((j, q) => {
        const m = f.i === 0 ? [0.75, 0.95][q] : [1.2, 1.5, 1.1][q];
        j.rotation.x = k * m;
        if (f.i === 0) j.rotation.z = k * 0.25;
      });
      drums[f.i].rotation.z = -k * 4;
    }
    g.updateWorldMatrix(true, true);
    for (const f of fingers) {
      a.set(((f.i - 2) * 2.6 + 1.2) * S, (drumY(f.i) + 0.5) * S, 4.8 * S);
      f.mid.getWorldPosition(b);
      f.tip.getWorldPosition(c);
      g.worldToLocal(b);
      g.worldToLocal(c);
      _w.set(f.x * 0.62 * S, 16 * S, 2.8 * S);
      setRod(f.cable[0], a, _w, 0.045);
      setRod(f.cable[1], _w, b, 0.045);
      setRod(f.cable[2], b, c, 0.045);
    }
  };
  return fingers;
}
const _w = new THREE.Vector3();

/** Compliant knuckle, pulled apart so the pieces read. */
function jointStand(isl, ctx, x, z) {
  isl.put(new Vox().box(-9, 0, -5, 18, 2, 10, (a, b) => (b ? 0x59668a : INK)).box(-8, 2, -4, 16, 1, 8, 0x6d7896), x, z, { s: 0.17, solid: 1.6 });
  const parts = [];
  const add = (v, px, to) => {
    const m = isl.mesh(v, { s: 0.17 });
    isl.stand(m, x + px, z, { y: 1.8, pop: 0.4 });
    parts.push({ m, x: x + px, to });
  };
  add(new Vox().box(-5, -2, -2, 5, 4, 4, W).box(0, -1, -1, 1, 2, 2, INK), -0.75, -0.55);
  add(new Vox().ball(0, 0, 0, 2.2, 2.2, 2.2, ORANGE), 0, 0);
  add(new Vox().box(0, -2, -2, 5, 4, 4, [0x5fd8ff, 0x4fc8f2]).box(-1, -1, -1, 1, 2, 2, INK), 0.75, 0.55);
  let k = 0;
  const h = isl.hot({ obj: parts[1].m, free: true, part: 1, label: 'Universal knuckle joint', box: [x, 0, z, 3.2, 2.4, 1.8], onEnter: () => ctx.audio.squeak(0.5, 500), onClick: () => ctx.audio.boing(0.5) });
  isl.put(new Vox().box(-1, 0, -1, 2, 7, 2, 0x8b97b8), x, z, { y: 0.51, s: 0.17 });
  h.tick = (dt, t) => {
    k = damp(k, h.on ? 1 : 0, 8, dt);
    parts.forEach((p, i) => {
      p.m.position.x = p.x + p.to * (0.15 + k);
      p.m.rotation.x = t * 0.6 * (i === 1 ? -1 : 1);
      if (i === 2) p.m.rotation.z = (1 - k) * Math.sin(t * 2.2) * 0.35;
    });
  };
}

/** The microcontroller board that runs the firmware. */
function teensy(isl, ctx, x, z) {
  const v = new Vox();
  v.box(-20, 2, -6, 40, 1, 12, (a, b, c) => (Math.abs(c + 0.5) > 5 ? (a & 1 ? GOLD[0] : 0x1f9a63) : (a + c) & 1 ? 0x23a86d : 0x20a068));
  v.box(-22, 3, -3, 6, 2, 6, PIN).box(-23, 3, -2, 1, 2, 4, 0x9aa5ba);
  v.box(-6, 3, -4, 9, 1, 8, CHIP).box(-5, 4, -3, 1, 1, 1, 0xffffff).box(7, 3, -3, 4, 1, 3, CHIP).box(7, 3, 2, 2, 1, 2, 0xc98d52).box(12, 3, -2, 5, 1, 5, PIN).box(-12, 3, -4, 3, 1, 2, CHIP);
  for (let i = -19; i < 20; i += 2) v.box(i, 0, -6, 1, 2, 1, GOLD).box(i, 0, 5, 1, 2, 1, GOLD);
  const m = isl.mesh(v, { s: 0.15 });
  isl.stand(m, x, z, { pop: 0.45, solid: 1.8 });
  const led = isl.mesh(new Vox().box(0, 0, 0, 2, 1, 2, glow(0xffb52e, 15)), { s: 0.15 });
  led.position.set(-1.62, 0.46, 0.24);
  m.add(led);
  const h = isl.hot({ obj: m, part: 2, label: 'Teensy 4.1', box: [x, 0, z, 6.4, 0.75, 1.9], lift: 0.35, grow: 0.03, onEnter: () => ctx.audio.zap(0.8), onClick: () => ctx.audio.zap(1) });
  h.tick = (dt, t) => (led.visible = h.on || t % 1 < 0.5);

}

/** Headset on a stand, showing a small ghost hand: the control system still to come. */
function headset(isl, ctx, x, z) {
  isl.put(new Vox().cyl('y', 0, 0, 0, 2, 8, (a, b) => (b ? 0x59668a : INK)).box(-1, 2, -1, 2, 5, 2, 0x8b97b8), x, z, { s: 0.16, solid: 1.3 });
  const v = new Vox().box(-7, 0, -2, 14, 7, 5, W).cut(-7, 0, 2, 2, 1, 1).cut(5, 0, 2, 2, 1, 1).cut(-7, 6, 2, 1, 1, 1).cut(6, 6, 2, 1, 1, 1).box(-6, 1, 3, 12, 5, 1, CHIP).box(-5, 4, 3, 3, 1, 1, glow(0x5fd8ff, 14)).box(2, 4, 3, 3, 1, 1, glow(0x5fd8ff, 14)).box(-7, 2, -8, 1, 3, 6, INK).box(6, 2, -8, 1, 3, 6, INK).box(-7, 2, -9, 14, 3, 1, INK);
  const m = isl.mesh(v, { s: 0.165 });
  isl.stand(m, x, z, { y: 1.1, ry: -0.3, pop: 0.5 });
  const ghost = new THREE.Group();
  const piece = (w, hh, d, a, b, c) => {
    const q = cube(0x9ff4ff, 0.72);
    q.scale.set(w, hh, d);
    q.position.set(a, b, c);
    ghost.add(q);
    return q;
  };
  piece(0.62, 0.62, 0.2, 0, 0.31, 0);
  const fs = [-0.24, -0.08, 0.08, 0.24].map((a, i) => piece(0.12, 0.5, 0.14, a, 0.9 - Math.abs(i - 1.6) * 0.04, 0));
  piece(0.34, 0.14, 0.14, 0.46, 0.36, 0);
  isl.stand(ghost, x, z, { y: 2.6 });
  const h = isl.hot({ obj: m, part: 3, label: 'VR control, planned', box: [x, 0, z, 2.6, 3.8, 2.2], onEnter: () => ctx.audio.note(12, 0.5, 'bell'), onClick: () => ctx.audio.note(16, 0.5, 'bell') });
  h.tick = (dt, t) => {
    const k = 0.35 + h.heat * 0.65;
    ghost.scale.setScalar(k * 1.35);
    ghost.position.y = 2.5 + Math.sin(t * 2) * 0.08;
    ghost.rotation.y = Math.sin(t * 0.8) * 0.6;
    fs.forEach((f, i) => (f.scale.y = 0.5 - Math.max(0, Math.sin(t * 3 - i)) * 0.24 * h.heat));
    const see = 0.55 + Math.sin(t * 23) * 0.06 + h.heat * 0.2;
    for (const q of ghost.children) q.alpha = see;
  };
}

/** Where every line runs: from the controller to the part it drives, with corners of 45 degrees. */
function wires(L, P) {
  const [hx, hz] = L.hand;
  const [mx, mz] = L.mcu;
  const [vx, vz] = L.vr;
  const [jx, jz] = L.joint;
  // five lines side by side, one per finger, closing in on the foot of the hand
  const [turnAt, foot, tight] = P ? [2.5, 0.7, 0.72] : [1.35, -0.1, 0.72];
  const fingers = [-2, -1, 0, 1, 2].map((o) => {
    const a = mx + o;
    const b = hx + o * tight;
    return [[a, mz - 0.6], [a, turnAt], [b, turnAt - Math.abs(a - b)], [b, foot]];
  });
  const frames = [[hx, hz, P ? 5.2 : 5.75, P ? 4.4 : 4.75], [mx + 0.1, mz, 6.5, 2.5], [jx, jz, 3.375, 2.375], [vx, vz, 3.25, 3.25]];
  if (P)
    return {
      fingers, frames, smds: 5.75, lamps: 3.9,
      lines: [
        ...bus([[-5.8, 8.5], [-2.4, 8.5]], 2), // the joint
        ...bus([[3.2, 8.5], [6.6, 8.5]], 2), // the headset
        [[5.75, 13], [5.75, 12.25], [2.75, 9.25], [2.75, 9]], // supply
        [[6.75, 13], [6.75, 12.5], [3.4, 9.15], [3.4, 9]],
        [[7.75, 13], [7.75, 8.6]],
        [[-6.9, 11], [-2.5, 11], [-0.75, 9.25], [-0.75, 9]], // rails with the capacitors between them
        [[-8.2, 12.25], [-1.5, 12.25], [0.25, 10.5], [0.25, 9]],
        ...bus([[-5.2, 1.375], [-4.5, 1.375], [-2.5, -0.625], [-1, -0.625]], 4), // drivers beside the hand
        ...bus([[6.4, -2.625], [5.5, -2.625], [3.5, -0.625], [1.8, -0.625]], 4),
        ...bus([[-6.8, 1.375], [-7.6, 1.375], [-8.5, 2.275], [-8.5, 6.3], [-7.5, 7.3], [-7.5, 8]], 2),
        ...bus([[8, -2.625], [8.4, -2.625], [9, -2.025], [9, 5.6], [8, 6.6], [8, 8]], 2),
        [[4.75, 1.5], [4.75, 6.25], [3.25, 7.75], [3.25, 8.4]],
        [[6.5, 1.5], [6.5, 6.75]],
      ],
      vias: [[6.5, 1.5], [6.5, 6.75], [4.75, 1.5], [-6.9, 11]],
      chips: [[4, -6, 1.5, 1], [4, 7.2, -2.5, 1]],
      caps: [[-6, 11.625, 0], [-3.6, 11.625, 0], [5.625, 2.6, 1], [5.625, 5.2, 1]],
      across: [],
      loose: [[-4.4, 4.6, 0], [-4.4, 6, 0], [-9, -2.6, 1], [-5.4, -2.2, 0], [5.6, -5.4, 0], [8.2, -5.4, 1]],
    };
  return {
    fingers, frames, smds: 3.75, lamps: 2.3,
    lines: [
      ...bus([[1.5, 3.8], [1.5, 2.85], [2, 2.35], [3.5, 2.35], [4, 2.85], [4, 5.2]], 2), // the joint
      ...bus([[9.4, 5.5], [11, 5.5], [12.75, 3.75], [12.75, 2.8]], 2), // the headset
      [[5.75, 8.4], [5.75, 6.4]], // supply
      [[6.75, 8.4], [6.75, 6.4]],
      [[7.75, 8.4], [7.75, 6.4]],
      [[9.75, 8.4], [9.75, 7.65], [8.75, 6.65], [8.75, 6.3]],
      [[11.75, 8.4], [11.75, 7.25]],
      [[11, 6.75], [10.25, 6.0], [9.4, 6.0]],
      [[-10.9, 6.75], [2.4, 6.75], [3.4, 5.75], [3.8, 5.75]], // rails with the capacitors between them
      [[-12.6, 8], [3, 8], [4.5, 6.5], [4.5, 6.3]],
      ...bus([[2, -3.125], [2.6, -3.125], [4, -1.725], [5.2, -1.725]], 4), // drivers beside the hand
      ...bus([[11.6, -4.125], [11.1, -4.125], [9.1, -2.125], [8.4, -2.125]], 4),
      ...bus([[0.6, -3.125], [0.2, -3.125], [-0.4, -3.725], [-0.4, -6.2], [0.4, -7], [0.4, -7.4]], 3), // the year sign
      ...bus([[13, -4.125], [13.4, -4.125], [13.75, -3.775], [13.75, 0.6], [13.25, 1.1], [13.25, 2.4]], 2),
      [[13.2, -6.6], [8.6, -6.6]],
      [[12.8, -8], [8.6, -8]],
    ],
    vias: [[-10.9, 6.75], [8.6, -6.6], [8.6, -8]],
    chips: [[4, 1.3, -3, 1], [4, 12.3, -4, 1]],
    caps: [[-10, 7.375, 0], [-7.4, 7.375, 0], [-1.2, 7.375, 0], [11.75, 6.75, 1], [11.7, -7.3, 0]],
    across: [[-4.75, 7.375, 1], [-3.75, 7.375, 1], [9.75, -7.3, 1]],
    loose: [[1.2, 0.2, 0], [11.6, 0.4, 1], [3.6, -5.6, 1], [4.8, -7.6, 0], [15.1, 4.1, 1]],
  };
}
