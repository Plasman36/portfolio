import * as THREE from '../core/three.js';
import { Island, blob, polyDist } from '../world/island.js';
import { Vox, glow } from '../voxel/vox.js';
import { barrel, bush, crate, flower, lamp, mix, palm, rock, tuft } from '../voxel/kit.js';
import { measure, textVox } from '../voxel/font.js';
import { title } from '../world/title.js';
import { clamp, damp, hash, noise } from '../core/utils.js';
import { ISLANDS } from '../content.js';
import { raft, scatter, strata } from './common.js';
import { SCENES } from './scenes.js';

const INK = 0x2b3450;
const STEEL = [0x9aa7bd, 0x8d9ab1];
const SAND = [0xf0d9ab, 0xe6cb98, 0xf6e3bc];
const PIER = [0xd8c7a2, 0xcbb992, 0xe0d1b0];
const SUN = 0xffc93c;
const MAX = 8; // rafts on the water at a time; any more wait their turn below it

/**
 * A harbour with a round canal. Every project floats on a raft of its own, and a big wheel in the
 * middle carries them around: choosing one brings it to the front. Add a project in content.js and
 * it gets a raft here (its `scene` names a model in scenes.js).
 */
export function* build(ctx, index) {
  const isl = new Island(ctx, 'projects', index);
  const P = ctx.stage.portrait;
  const L = P
    ? { rx: 11.4, rz: 15, title: [-7.4, -12.6], ring: [0.9, 3.1, 6, 6], k: 0.68, entry: [0, -14], exit: [0, 14.4], light: [8.2, -8.6], crane: [0, -40] }
    : { rx: 17.2, rz: 10.2, title: [-14.4, -7.4], ring: [7.2, 1.7, 6.6, 4.9], k: 0.74, entry: [0.6, -9.8], exit: [-4.4, 9.8], light: [13.4, -6.7], crane: [4.9, -7.7] };
  const [cx, cz, ax, az] = L.ring;
  isl.def = {
    id: 'projects',
    focus: P ? [0, 0] : [0, 0.2],
    entry: L.entry,
    exit: L.exit,
    pins: { panel: { x: -15, z: -2.4, w: 10.3, d: 7.9, fs: 0.48 } },
    mood: { top: '#08727f', bot: '#c9f3d2', sun: '#fff1cf', sunI: 2.6, sky: '#dcfbf3', ground: '#86d9b4', hemiI: 1.6, clouds: 0.9 },
    step: (s) => new Vox().box(-3, -1, -3, 6, 1, 6, (x, y, z) => ((z + 3) % 2 ? 0xc98d52 : 0xbd8148)).box(-3, -2, -3, 6, 1, 6, 0x8a5a2f).box(-2, -3, -2, 1, 1, 1, 0x7a4d28).box(1, -3, 1, 1, 1, 1, 0x7a4d28).set(-3 + s, 0, 2, 0xf4f7fb),
  };

  // the canal lies between two ovals
  const W = [3.3 * (P ? 0.92 : 1), 2.5];
  const oval = (x, z, a, b) => Math.hypot((x - cx) / a, (z - cz) / b);
  // squarer than the inner one, and wider at the front, where the chosen raft is larger
  const outer = (x, z) => (Math.abs((x - cx) / (ax + W[0] - 0.5)) ** 2.5 + Math.abs((z - cz) / (az + W[1] + (z > cz ? 0.5 : -0.3))) ** 2.5) ** 0.4;
  const inner = (x, z) => oval(x, z, ax - W[0], az - W[1] + 0.15);
  const spill = P ? [[7, 7.4], [16, 9.4]] : [[14.4, 4.4], [22, 6.4]]; // where it runs over the edge
  const canal = (x, z) => (outer(x, z) < 1 && inner(x, z) > 1) || (outer(x, z) >= 1 && polyDist(spill, x, z) < 0.95);
  const quay = (x, z) => outer(x, z) < (P ? 1.12 : 1.13);
  const rim = (x, z) => blob(x, z, 0, 0, L.rx, L.rz, 0.17, 171, 3);
  const path = P
    ? [[0, -15], [0.6, -9.4], [-6.6, -5.8], [-9.1, -1.4], [-9.3, 6], [-6.4, 11.8], [0, 14], [0, 16]]
    : [[0.6, -11], [0.4, -8], [-0.8, -5.2], [-3, -2.8], [-3.6, 1], [-3.6, 6.6], [-4.4, 11]];
  isl.land({
    x0: -19, x1: 19, z0: -17, z1: 17,
    mask: (x, z) => rim(x, z) < 1 || quay(x, z) || (!P && Math.hypot(x + 16.4, z - 7.2) < 1.6) || (!P && Math.hypot(x - 16.9, z + 3.2) < 1.3),
    water: canal,
    height: (x, z) => {
      if (quay(x, z) || polyDist(path, x, z) < 1.6) return 0;
      const back = -L.rz + 1.9 + noise(x * 0.32, 9) * 1.5;
      return z < back ? 1 + (noise(x * 0.4, z * 0.4, 7) > 0.6 ? 1 : 0) : 0;
    },
    top: (x, z, h, wet) => {
      if (wet) return 0x5d9c9a;
      const i = Math.floor(x * 2);
      const k = Math.floor(z * 2);
      if (inner(x, z) <= 1) return hash(i, k, 4) < 0.5 ? 0x5f7290 : 0x586a87;
      const o = outer(x, z);
      if (o < 1.13) return o < 1.05 ? (hash(i, k, 2) < 0.5 ? 0xf4f0e2 : 0xe6dfcb) : PIER[(hash(i >> 1, k >> 1, 5) * 3) | 0];
      if (polyDist(path, x, z) < 0.95) return ((P ? i : k) & 1 ? 0xc98d52 : 0xb87b43);
      const g = noise(x * 0.3, z * 0.3, 28);
      if (g > 0.72 || rim(x, z) > 0.9) return SAND[(hash(i, k, 8) * 3) | 0];
      return mix(((i >> 1) + (k >> 1)) & 1 ? 0x6fcf9b : 0x62c491, 0x46b08a, g * 0.8);
    },
    soil: strata([[2, 0xe6cb98, 0xd9bb84], [4, 0xc79c6a, 0xba8e5d], [30, 0x4e7f8a, 0x44727e]], 0x7fb3b0, 0.05),
  });
  isl.fill({ deep: 0x138fae, shallow: 0x55d3cc, light: 0xdcfff4, foam: 0xffffff });
  isl.deep = true; // the rafts need the water for themselves
  yield isl; // the ground and its place in the chain are known; the rest can wait

  title(isl, ['More', 'projects'], { x: L.title[0], z: L.title[1], s: P ? 0.128 : 0.115, depth: 5, face: glow(0xffffff, 3), side: 0xff7a45, tilt: -0.24, tall: 1.18, gap: 1.3, delay: 0.1 });

  yield* ring(isl, ctx, L);
  lighthouse(isl, ctx, ...L.light);
  if (!P) crane(isl, ctx, ...L.crane);
  yield;

  // ---- along the quay ---------------------------------------------------------------------
  const post = new Vox().cyl('y', 0, 0, 0, 4, 1.6, INK).cyl('y', 0, 0, 4, 1, 2.2, 0x3f4a6b);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    let r = 1;
    while (outer(cx + Math.sin(a) * r, cz + Math.cos(a) * r) < 1.06) r += 0.05;
    const [x, z] = [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
    // not in front of the name of the chosen raft
    if (polyDist(spill, x, z) > 1.4 && (z < cz || Math.abs(x - cx) > 4.4) && polyDist(path, x, z) > 1.7) isl.put(post, x, z, { s: 0.1, solid: 0.2 });
  }
  const props = P
    ? [[barrel(0xff7a45, 0xf4f7fb), 9.3, -10], [crate(6, 0xc98d52), 5.4, 12.2], [crate(5, 0xb9824a), 5.9, 13.2], [barrel(0x3aa7c4, 0xf4f7fb), 8.4, -11], [lamp(12, INK, 0xffd98a, 2), -8.8, -7.6], [lamp(12, INK, 0xffd98a, 2), 9.9, -2.6]]
    : [[barrel(0xff7a45, 0xf4f7fb), 15.4, 9.2], [barrel(0x3aa7c4, 0xf4f7fb), 14.5, 9.7], [crate(7, 0xc98d52), 2.3, -8.6], [crate(5, 0xb9824a), 2.9, -7.6], [lamp(12, INK, 0xffd98a, 2), -5.4, -3.4], [lamp(12, INK, 0xffd98a, 2), -5.7, 8.3], [lamp(12, INK, 0xffd98a, 2), 9.2, -8.2]];
  for (const [v, x, z] of props) isl.put(v, x, z, { solid: 0.45 });
  (P ? [[-9.2, 11.8], [6.6, -13.2]] : [[-15.6, -4.2], [16.8, -3.4], [-16.6, 7]]).forEach(([x, z], i) => isl.put(palm(i + 5, 12), x, z, { s: 0.2, solid: 0.6 }));
  yield;
  const [tx, tz] = L.title;
  const clear = (x, z) =>
    rim(x, z) < 0.95 && outer(x, z) > 1.17 && polyDist(path, x, z) > 1.35 && polyDist(spill, x, z) > 1.5 &&
    !(x > tx - 1 && x < tx + 16 && z > tz - 1.2 && z < tz + 4.6) &&
    [L.light, L.crane].every(([a, b]) => Math.hypot(x - a, z - b) > 2.6) && props.every(([, a, b]) => Math.hypot(x - a, z - b) > 1.1);
  scatter(isl, P ? 210 : 330, L.rx * 2, L.rz * 2, clear, (x, z, i, r) => {
    if (r < 0.42) isl.put(tuft(i, [0x4fbf8c, 0x3fae7c], 6, 4), x, z);
    else if (r < 0.6) isl.put(flower(i, [0xffffff, 0xff8a5c, SUN][i % 3]), x, z);
    else if (r < 0.7) isl.put(rock(i, 2.3, [0xd9c9a4, 0xcbb98f]), x, z);
    else if (r < 0.78) isl.put(bush(i, 3, [0x3fa97e, 0x4cb98b, 0x369a71]), x, z);
    else if (r < 0.84) isl.put(rope(), x, z);
  });
  gulls(isl, ctx, L);

  isl.nest = P ? [-7.6, -3.4] : [-3.5, 1.2];
  yield* isl.raise();
}

/** The rafts, and the wheel that carries them around. */
function* ring(isl, ctx, { ring: [cx, cz, ax, az], k: K }) {
  const { parts } = ISLANDS.find((d) => d.id === 'projects');
  const n = parts.length;
  const step = (Math.PI * 2) / Math.min(n, MAX);
  const wrap = (d) => d - Math.round(d / n) * n;
  const deck = raft();
  const rafts = [];
  let at = 0; // the project at the front, in between numbers while turning
  let to = 0;
  let speed = 0;

  for (const [i, q] of parts.entries()) {
    const g = new THREE.Group();
    const float = new THREE.Group(); // bobs, while g goes round
    float.add(isl.mesh(deck, { s: 0.125 }));
    // its name along the front edge
    const name = (q.sign ?? q.tab).toUpperCase();
    const s = Math.min(0.074, 5.7 / measure(name));
    const w = Math.ceil((measure(name) * s + 0.4) / 0.125 / 2);
    const plate = isl.mesh(new Vox().box(-w, 0, 0, w * 2, 6, 1, INK), { s: 0.125 });
    plate.position.set(0, -0.02, 2.02);
    const text = textVox(name, { depth: 1, face: 0xffffff, side: 0xffffff });
    const words = isl.mesh(text, { s, at: [text.width / 2, 0, 0], jitter: 0, ao: false, shadow: false });
    words.position.set(0, 0.36 - 3.5 * s, 2.14);
    float.add(plate, words);
    g.add(float);
    const d0 = wrap(i);
    const x = cx + Math.sin(d0 * step) * ax;
    const z = cz + Math.cos(d0 * step) * az;
    isl.stand(g, x, z, { abs: true, y: -0.2, pop: 0.25 + i * 0.12 });
    const inside = new THREE.Group();
    float.add(inside);
    const scene = (SCENES[q.scene] ?? SCENES.crate)(isl, ctx, inside);
    const r = { i, g, float, scene, x, z, dip: 0, y: 0, vy: 0, d: d0, far: 0 };
    r.hot = isl.hot({
      obj: g, free: true, tip: true, label: q.tab, note: i,
      box: [x, -0.1, z, 6.6 * K, (scene.h ?? 2.6) * K, 4.2 * K],
      onEnter: () => {
        r.dip = -1.4;
        scene.enter?.();
      },
      onClick: () => {
        r.dip = -3;
        ctx.audio.splash(0.45);
        if (to === i) scene.click?.();
        else ctx.hud.select(isl.index, i, true);
      },
    });
    rafts.push(r);
    yield;
  }

  // the drive: a toothed wheel lying flat, with a hub that points at the project in front
  const big = new Vox();
  const R = 17;
  for (let x = -R - 3; x < R + 3; x++)
    for (let z = -R - 3; z < R + 3; z++) {
      const d = Math.hypot(x + 0.5, z + 0.5);
      const a = (Math.atan2(z + 0.5, x + 0.5) / Math.PI + 1) * 6;
      if (d > (a % 1 < 0.52 ? R + 2.6 : R) || (d > 7 && d < 12 && a % 2 > 0.45)) continue;
      big.box(x, 0, z, 1, 3, 1, d > R - 1 ? STEEL[1] : d > 12 ? STEEL[0] : d > 7 ? 0x7d8aa3 : SUN);
    }
  const wheel = isl.mesh(big, { s: 0.125, at: [0, 0, 0] });
  isl.stand(wheel, cx, cz, { y: 0.22, pop: 0.2 });
  const cap = isl.mesh(new Vox().cyl('y', 0, 0, 0, 3, 5, INK).cyl('y', 0, 0, 3, 2, 3.4, 0x3f4a6b).box(-1, 3, 3, 2, 2, 5, 0xff7a45).box(-2, 3, 6, 4, 2, 1, 0xff7a45), { s: 0.125, at: [0, 0, 0] });
  const hub = new THREE.Group();
  hub.add(cap);
  isl.stand(hub, cx, cz, { y: 0.6, pop: 0.35 });
  isl.put(new Vox().cyl('y', 0, 0, 0, 3, 8, 0x59668a), cx, cz, { s: 0.125 });
  const drive = isl.hot({
    obj: hub, free: true, tip: true, label: 'Next project', box: [cx, 0, cz, 3.4, 1.1, 3.2],
    onClick: () => ctx.hud.select(isl.index, (to + 1) % n, true),
  });

  /** Bring project i to the front, whichever way is shorter. */
  isl.show = (i) => {
    const d = wrap(i - at);
    if (i === to) return;
    to = i;
    if (Math.abs(d) < 0.01) return;
    goal = at + d;
    turning = true;
    if (!isl.ready()) {
      at = goal;
      return;
    }
    ctx.audio.servo(0.35, d > 0);
    ctx.audio.hiss({ f: 500, to: 900, d: 0.9, v: 0.1 });
  };
  let goal = 0;
  let turning = true;
  let click = 0;
  // the rafts come in along the canal once the island is up
  if (!ctx.reduced) at = -Math.min(2, n / 2);

  isl.tick((dt, t) => {
    if (turning && isl.ready()) {
      const was = at;
      const v = clamp((goal - at) * 3.1, -3.4, 3.4);
      speed = damp(speed, v, 7, dt);
      at += speed * dt;
      if (Math.floor(at * 6) !== click) {
        click = Math.floor(at * 6);
        if (Math.abs(speed) > 0.2) ctx.audio.tick(0.14);
      }
      if (Math.abs(goal - at) < 0.004 && Math.abs(speed) < 0.03) {
        at = goal = to;
        speed = 0;
        turning = false;
        rafts[to].dip = -1.6;
        if (Math.abs(was - at) < 1) ctx.audio.knock(0.35);
      }
    }
    const spin = at * step;
    wheel.rotation.y = -spin;
    drive.k.still || (hub.scale.setScalar(1 + 0.06 * drive.k.x));
    hub.rotation.y = -(at - goal) * step * 0.6;
    const p = isl.group.position;
    for (const r of rafts) {
      r.d = wrap(r.i - at);
      const a = r.d * step;
      const front = clamp(1 - Math.abs(r.d));
      // more rafts than the canal holds? The furthest ones are under water
      const up = clamp((MAX / 2 + 0.2 - Math.abs(r.d)) / 0.6);
      r.x = cx + Math.sin(a) * ax;
      r.z = cz + Math.cos(a) * az;
      r.g.visible = n <= MAX || up > 0.02;
      const s = K * (1 + 0.24 * front * front * (3 - 2 * front)) * (n <= MAX ? 1 : up);
      if (r.dip) {
        r.vy += r.dip;
        r.dip = 0;
      }
      r.vy += (-r.y * 60 - r.vy * 4) * dt;
      r.y += r.vy * dt;
      r.g.position.x = r.x;
      r.g.position.z = r.z;
      r.float.scale.setScalar(s);
      r.float.position.y = Math.sin(t * 1.3 + r.i * 2) * 0.04 + r.y + front * 0.14;
      r.float.rotation.z = Math.sin(t * 0.9 + r.i) * 0.013 + r.y * 0.05 - speed * Math.cos(a) * 0.03;
      r.float.rotation.x = Math.sin(t * 1.1 + r.i * 1.7) * 0.012;
      const { min, max } = r.hot;
      min[0] = r.x - 3.3 * s;
      max[0] = r.x + 3.3 * s;
      min[2] = r.z - 2.1 * s;
      max[2] = r.z + 2.2 * s;
      max[1] = (r.scene.h ?? 2.6) * s;
      r.scene.tick?.(dt, t, front > 0.9, r.hot.on);
      // spray at the bow while it moves
      if (isl.near && !ctx.reduced && Math.abs(speed) > 0.5 && Math.random() < dt * 9)
        ctx.particles.add({ x: p.x + r.x + Math.sign(speed) * -3 * s * Math.cos(a), y: 0, z: p.z + r.z + (Math.random() - 0.5) * 2, vx: (Math.random() - 0.5) * 1.2, vy: 1.4 + Math.random(), vz: 0.4, size: 0.12, life: 0.6, g: 6, color: Math.random() < 0.5 ? 0xffffff : 0xb9f4ee });
    }
  });
}

/** Red and white, with a lamp that sweeps round. Click it for the horn. */
function lighthouse(isl, ctx, x, z) {
  const S = 0.125;
  const v = new Vox().cyl('y', 0, 0, 0, 2, 9, [0xb9bfcc, 0xadb4c2]);
  for (let y = 0; y < 26; y++) v.cyl('y', 0, 0, 2 + y, 1, 6.6 - y * 0.1, (y / 6) & 1 ? 0xff6a4d : 0xf7f9fc);
  v.box(-2, 2, 5, 4, 6, 2, 0x7a4d28).box(-1, 14, 5, 2, 3, 1, INK).box(-5, 9, -1, 1, 3, 2, INK);
  v.cyl('y', 0, 0, 28, 1, 6, INK);
  for (let a = 0; a < 12; a++) v.set(Math.round(Math.cos(a * 0.5236) * 5), 29, Math.round(Math.sin(a * 0.5236) * 5), INK);
  v.cyl('y', 0, 0, 29, 1, 3, 0x59668a).cyl('y', 0, 0, 35, 1, 4.6, 0xff6a4d).cyl('y', 0, 0, 36, 1, 3.4, 0xff6a4d).cyl('y', 0, 0, 37, 1, 2, 0xf0563a).box(-1, 38, -1, 2, 2, 2, INK);
  for (const [a, b] of [[-3, -3], [2, -3], [-3, 2], [2, 2]]) v.box(a, 30, b, 1, 5, 1, INK);
  isl.put(v, x, z, { s: S, solid: 1.3 });
  const lamp = isl.mesh(new Vox().cyl('y', 0, 0, 0, 4, 2.2, glow(0xfff0b0, 15)).box(-1, 0, 2, 2, 4, 1, glow(0xffffff, 15)), { s: S, shadow: false });
  const beam = isl.mesh(new Vox().box(-1, 1, 3, 2, 2, 30, (a, b, c) => ((c * 7 + a + b) % 5 < 5 - c / 7 ? glow(0xfff6cf, 12) : null)), { s: S, shadow: false, ao: false });
  const top = new THREE.Group();
  top.add(lamp, beam);
  isl.stand(top, x, z, { y: 30.2 * S, pop: 0.7 });
  let fast = 0;
  const h = isl.hot({
    obj: null, quiet: true, box: [x, 0, z, 1.9, 4.9, 1.9],
    onEnter: () => ((fast = Math.max(fast, 0.6)), ctx.audio.note(4, 0.2, 'bell')),
    onClick: () => {
      fast = 2.6;
      ctx.audio.tone({ f: 118, to: 112, type: 'sawtooth', d: 1.1, a: 0.05, v: 0.22, lp: 700, wet: 0.7 });
      ctx.burst(isl, x, 4.2, z, 14, [0xfff0b0, 0xffffff], { speed: 2.4, up: 2, size: 0.12 });
    },
  });
  h.tick = (dt) => {
    fast = damp(fast, 0, 0.9, dt);
    if (!ctx.reduced || fast > 0.05) top.rotation.y += dt * (0.55 + fast * 3.4);
  };
}

/** A small loading crane that swings its crate about. */
function crane(isl, ctx, x, z) {
  const S = 0.14;
  isl.put(new Vox().box(-5, 0, -5, 10, 2, 10, 0x8a93a8).box(-3, 2, -3, 6, 1, 6, 0x59668a), x, z, { s: S, solid: 1 });
  const v = new Vox();
  for (let y = 0; y < 18; y++) for (const [a, b] of [[-2, -2], [1, -2], [-2, 1], [1, 1]]) v.set(a, y, b, SUN);
  for (let y = 0; y < 18; y += 3) v.box(-2, y, -2, 4, 1, 4, SUN);
  v.box(-3, 18, -3, 6, 5, 6, SUN).box(-2, 19, 3, 4, 3, 1, 0xbfe9ff).box(-4, 23, -4, 8, 1, 8, INK);
  for (let a = 3; a < 24; a++) v.box(a, 19 + ((a % 4) === 0 ? 0 : 2), -1, 1, (a % 4) === 0 ? 3 : 1, 2, SUN).set(a, 19, 0, SUN);
  v.box(-9, 19, -2, 6, 4, 4, 0x59668a);
  const g = new THREE.Group();
  g.add(isl.mesh(v, { s: S }));
  const load = new THREE.Group();
  load.position.set(21.5 * S, 19 * S, 0.07);
  load.add(isl.mesh(new Vox().box(0, -9, 0, 1, 9, 1, INK), { s: S * 0.7, at: [0.5, 0, 0.5] }));
  const box = isl.mesh(crate(7, 0xff8a5c, 0xc95a30), { s: 0.12 });
  box.position.y = -1.7;
  load.add(box);
  g.add(load);
  isl.stand(g, x, z, { y: 3 * S, ry: 0.5, pop: 0.4 });
  let kick = 0;
  let swing = 0;
  let vs = 0;
  const h = isl.hot({
    obj: null, quiet: true, box: [x, 0, z, 1.6, 3.6, 1.6],
    onEnter: () => ((kick = 1), ctx.audio.servo(0.25)),
    onClick: () => ((kick = 3), ctx.audio.servo(0.5), ctx.audio.clang(0.2)),
  });
  let a = 0.5;
  h.tick = (dt, t) => {
    const want = 0.5 + Math.sin(t * 0.32) * 0.55 + kick * 0.5;
    const was = a;
    a = damp(a, want, 1.6, dt);
    kick = damp(kick, 0, 0.8, dt);
    g.rotation.y = a;
    vs += (-swing * 9 - vs * 0.9 - ((a - was) / Math.max(dt, 0.001)) * 0.8) * dt;
    swing += vs * dt;
    load.rotation.x = swing * 0.7;
  };
}

/** Two gulls that circle over the harbour. */
function gulls(isl, ctx, { ring: [cx, cz] }) {
  const body = new Vox().box(-1, 0, -3, 2, 2, 6, 0xffffff).box(-1, 1, 3, 2, 2, 2, 0xffffff).box(0, 1, 5, 1, 1, 1, 0xff9a2e).set(-1, 2, 4, INK).set(0, 2, 4, INK).box(-1, 0, -4, 2, 1, 1, INK);
  const wing = new Vox().box(0, 0, -1, 5, 1, 3, 0xeef3f8).box(5, 0, -1, 2, 1, 2, INK);
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const l = isl.mesh(wing, { s: 0.11 });
    const r = isl.mesh(wing.flip(), { s: 0.11 });
    l.position.set(0.1, 0.16, 0);
    r.position.set(-0.1, 0.16, 0);
    g.add(isl.mesh(body, { s: 0.11 }), l, r);
    isl.stand(g, cx, cz, { abs: true, y: 5.4, pop: 0.9 + i * 0.2 });
    isl.tick((dt, t) => {
      const a = t * (0.42 + i * 0.07) * (i ? -1 : 1) + i * 2.4;
      const R = 7.4 + i * 1.6 + Math.sin(t * 0.3 + i) * 1.2;
      g.position.set(cx + Math.cos(a) * R, 5.2 + i * 0.8 + Math.sin(t * 0.7 + i * 2) * 0.5, cz + Math.sin(a) * R * 0.7);
      g.rotation.y = Math.atan2(-Math.sin(a) * (i ? -1 : 1), Math.cos(a) * 0.7 * (i ? -1 : 1));
      const f = Math.sin(t * 7 + i) * Math.max(0, Math.sin(t * 0.8 + i * 1.7)) * 0.6;
      l.rotation.z = 0.12 + f;
      r.rotation.z = -0.12 - f;
    });
  }
}

const rope = () => {
  const v = new Vox();
  for (let y = 0; y < 3; y++) v.cyl('y', 0, 0, y, 1, 3.4 - y * 0.3, [0xe0c48d, 0xcfb078], 1.6);
  return v;
};
