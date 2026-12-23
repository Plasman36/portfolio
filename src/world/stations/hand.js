import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Station } from '../station.js';
import { Kit } from '../kit.js';
import { createFab } from '../fab.js';
import { MorphPoints, samplePoints } from '../particles.js';
import { canvasTexture, FONT_MONO } from '../materials.js';
import { clamp, range, lerp, win, ease, rng, noise1 } from '../../core/utils.js';

const XR = Math.PI / 2;
const WRIST_Y = 2.82;
const N = 22;

// index, middle, ring, little: knuckle position on the palm, segment lengths, width
const FINGERS = [
  { x: 0.335, y: 1.04, L: [0.44, 0.27, 0.21], w: 0.175 },
  { x: 0.112, y: 1.08, L: [0.48, 0.3, 0.22], w: 0.18 },
  { x: -0.112, y: 1.04, L: [0.45, 0.28, 0.21], w: 0.175 },
  { x: -0.33, y: 0.95, L: [0.35, 0.21, 0.19], w: 0.155 },
];
const SPREAD = [-1, -0.3, 0.4, 1];
const THUMB = { L: [0.36, 0.3, 0.25], w: 0.2 };

/** Joint order: wrist flex, wrist deviation, then [spread, knuckle, middle, tip] per finger, then the thumb's four. */
function pose({ spread = 0, curl, thumb = [0.2, 0, 0, 0], wrist = [0, 0] }) {
  const q = new Float32Array(N);
  q[0] = wrist[0];
  q[1] = wrist[1];
  for (let f = 0; f < 4; f++) {
    const c = curl[f];
    q[2 + f * 4] = spread * SPREAD[f];
    q[3 + f * 4] = c[0];
    q[4 + f * 4] = c[1];
    q[5 + f * 4] = c[2];
  }
  for (let i = 0; i < 4; i++) q[18 + i] = thumb[i];
  return q;
}
const STRAIGHT = [0.04, 0.05, 0.03];
const CURLED = [1.42, 1.62, 1.05];
const EASY = [0.28, 0.36, 0.22];
const POSES = {
  open: pose({ spread: 0.17, curl: [STRAIGHT, STRAIGHT, STRAIGHT, STRAIGHT], thumb: [0.3, 0, 0.05, 0.05] }),
  fist: pose({ curl: [CURLED, CURLED, CURLED, CURLED], thumb: [0.05, 0.75, 0.85, 0.9] }),
  point: pose({ curl: [STRAIGHT, CURLED, CURLED, CURLED], thumb: [0.05, 0.8, 0.9, 0.8] }),
  peace: pose({ spread: 0.3, curl: [STRAIGHT, STRAIGHT, CURLED, CURLED], thumb: [0.05, 0.85, 0.9, 0.8] }),
  pinch: pose({ spread: 0.1, curl: [[0.9, 0.85, 0.5], EASY, EASY, EASY], thumb: [0.55, 0.8, 0.4, 0.5] }),
  horns: pose({ spread: 0.2, curl: [STRAIGHT, CURLED, CURLED, STRAIGHT], thumb: [0.05, 0.8, 0.9, 0.8] }),
  easy: pose({ spread: 0.08, curl: [EASY, EASY, EASY, EASY], thumb: [0.2, 0.2, 0.2, 0.2] }),
};
const CYCLE = ['fist', 'open', 'point', 'pinch', 'peace', 'horns', 'easy'];

function phalanx(k, L, w, kind) {
  // hinge barrel at the base, axis across the finger
  k.cyl('black', w * 0.37, w * 0.98, 0, 0, 0, 0, 0, XR, 18);
  k.cyl('steel', w * 0.13, w * 1.06, 0, 0, 0, 0, 0, XR, 10);
  if (kind === 2) {
    k.rbox('white', w, L - w * 0.3, w * 0.9, w * 0.3, 0, L / 2 + w * 0.12, 0, 0, 0, 0, 4);
    k.rbox('rubber', w * 0.72, L * 0.62, 0.05, 0.02, 0, L * 0.56, w * 0.43);
    k.box('orange', w * 0.5, 0.03, 0.012, 0, L * 0.3, -w * 0.455);
  } else {
    k.rbox('white', w, L - w * 0.52, w * 0.92, w * 0.2, 0, L / 2 + w * 0.02, 0);
    k.rbox('rubber', w * 0.7, (L - w * 0.7) * 0.74, 0.04, 0.015, 0, L / 2 + w * 0.04, w * 0.45);
    k.box('black', w * 0.56, (L - w) * 0.5, 0.012, 0, L / 2, -w * 0.462);
    // tendon guide
    k.torus('steel', 0.028, 0.008, 0, L * 0.28, w * 0.5, XR, 0, 0, 10);
  }
}

function palm(k) {
  // wrist block and gimbal
  k.rbox('black', 0.5, 0.2, 0.24, 0.04, 0, 0.04, 0);
  k.cyl('steel', 0.06, 0.62, 0, 0, 0, 0, 0, XR, 14);
  k.cyl('steel', 0.05, 0.34, 0, 0, 0, XR, 0, 0, 12);
  // shell: a tapered plate
  k.rbox('white', 0.94, 0.62, 0.27, 0.09, 0, 0.72, 0, 0, 0, 0, 4);
  k.rbox('white', 0.76, 0.44, 0.26, 0.09, -0.02, 0.33, 0, 0, 0, 0, 4);
  k.rbox('white', 0.3, 0.42, 0.25, 0.1, 0.33, 0.4, 0.04, 0, 0, -0.35, 4);
  // palm-side window with the tendon channels
  k.rbox('black', 0.7, 0.62, 0.03, 0.012, -0.03, 0.58, 0.13);
  for (let f = 0; f < 4; f++) {
    const F = FINGERS[f];
    k.tube('steel', 0.011, [F.x * 0.42, 0.24, 0.15], [F.x, F.y - 0.14, 0.15], 6);
  }
  k.rbox('orange', 0.2, 0.07, 0.02, 0.008, -0.22, 0.3, 0.146);
  // back of the hand: ribs and a service cover
  for (let i = 0; i < 4; i++) k.box('black', 0.6, 0.018, 0.012, -0.02, 0.5 + i * 0.1, -0.138);
  k.rbox('orange', 0.34, 0.1, 0.014, 0.006, -0.02, 0.32, -0.134);
  // knuckles: compliant universal joints
  for (const F of FINGERS) {
    k.sphere('black', 0.1, F.x, F.y, 0, 18);
    k.torus('orange', 0.092, 0.014, F.x, F.y - 0.035, 0, XR, 0, 0, 20);
  }
}

function forearm(k) {
  const yb = -1.34;
  const yt = -0.17;
  const h = yt - yb;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl('alu', 0.03, h, sx * 0.31, (yb + yt) / 2, sz * 0.2, 0, 0, 0, 8);
  k.rbox('steelDark', 0.74, 0.06, 0.52, 0.02, 0, yt, 0);
  k.rbox('steelDark', 0.8, 0.08, 0.58, 0.02, 0, yb + 0.04, 0);
  k.rbox('steelDark', 0.7, 0.03, 0.48, 0.01, 0, yb + 0.62, 0);
  // tendon motors and spools
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < 4; c++) {
      const x = -0.225 + c * 0.15;
      const y = yb + 0.3 + row * 0.56;
      k.cyl('black', 0.058, 0.3, x, y, 0, XR, 0, 0, 14);
      for (const sz of [-1, 1]) {
        k.cyl('orange', 0.064, 0.045, x, y, sz * 0.18, XR, 0, 0, 16);
        k.cyl('steel', 0.03, 0.02, x, y, sz * 0.21, XR, 0, 0, 10);
      }
    }
  }
  // wrist yoke
  for (const sx of [-1, 1]) k.rbox('steelDark', 0.06, 0.34, 0.2, 0.02, sx * 0.33, -0.04, 0);
  // controller board
  k.box('pcb', 0.34, 0.1, 0.012, 0.0, yb + 0.9, 0.262);
  k.box('black', 0.07, 0.07, 0.016, -0.02, yb + 0.9, 0.268);
  k.box('steel', 0.05, 0.06, 0.02, -0.145, yb + 0.9, 0.268);
  for (let i = 0; i < 12; i++) {
    k.box('brass', 0.008, 0.012, 0.014, -0.11 + i * 0.022, yb + 0.944, 0.268);
    k.box('brass', 0.008, 0.012, 0.014, -0.11 + i * 0.022, yb + 0.856, 0.268);
  }
  k.box('steelDark', 0.42, 0.16, 0.01, 0, yb + 0.9, 0.254);
}

/**
 * Builds the articulated hand. `make(fn)` turns a Kit callback into an Object3D,
 * so the same skeleton serves the solid hand and its ghost.
 */
function buildHand(make) {
  const root = new THREE.Group();
  const joints = new Array(N);
  const chains = [];
  const wrist = new THREE.Group();
  root.add(wrist);
  joints[0] = { obj: wrist, axis: 'x' };
  joints[1] = { obj: wrist, axis: 'z' };
  wrist.add(make(palm));

  const guide = (parent, x, y, z) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };

  FINGERS.forEach((F, f) => {
    const mcp = new THREE.Group();
    mcp.position.set(F.x, F.y, 0);
    wrist.add(mcp);
    mcp.add(make((k) => phalanx(k, F.L[0], F.w, 0)));
    const pip = new THREE.Group();
    pip.position.y = F.L[0];
    mcp.add(pip);
    pip.add(make((k) => phalanx(k, F.L[1], F.w * 0.94, 1)));
    const dip = new THREE.Group();
    dip.position.y = F.L[1];
    pip.add(dip);
    dip.add(make((k) => phalanx(k, F.L[2], F.w * 0.88, 2)));
    joints[2 + f * 4] = { obj: mcp, axis: 'z' };
    joints[3 + f * 4] = { obj: mcp, axis: 'x' };
    joints[4 + f * 4] = { obj: pip, axis: 'x' };
    joints[5 + f * 4] = { obj: dip, axis: 'x' };
    const z = F.w * 0.5 + 0.012;
    chains.push([guide(wrist, F.x * 0.42, 0.22, 0.16), guide(mcp, 0, 0.0, z), guide(pip, 0, 0, z), guide(dip, 0, 0, z * 0.95), guide(dip, 0, F.L[2] * 0.7, z * 0.9)]);
  });

  // thumb: leans out from the palm edge and is twisted so it closes across the palm
  const base = new THREE.Group();
  base.position.set(0.4, 0.3, 0.07);
  base.rotation.z = -0.82;
  wrist.add(base);
  const twist = new THREE.Group();
  twist.rotation.y = -1.05;
  base.add(twist);
  const cmc = new THREE.Group();
  twist.add(cmc);
  cmc.add(make((k) => phalanx(k, THUMB.L[0], THUMB.w, 0)));
  const mcp = new THREE.Group();
  mcp.position.y = THUMB.L[0];
  cmc.add(mcp);
  mcp.add(make((k) => phalanx(k, THUMB.L[1], THUMB.w * 0.95, 1)));
  const ip = new THREE.Group();
  ip.position.y = THUMB.L[1];
  mcp.add(ip);
  ip.add(make((k) => phalanx(k, THUMB.L[2], THUMB.w * 0.9, 2)));
  joints[18] = { obj: cmc, axis: 'z', sign: -1 };
  joints[19] = { obj: cmc, axis: 'x' };
  joints[20] = { obj: mcp, axis: 'x' };
  joints[21] = { obj: ip, axis: 'x' };
  const tz = THUMB.w * 0.5 + 0.012;
  chains.push([guide(wrist, 0.22, 0.2, 0.16), guide(cmc, 0, 0, tz), guide(mcp, 0, 0, tz), guide(ip, 0, 0, tz * 0.95), guide(ip, 0, THUMB.L[2] * 0.7, tz * 0.9)]);

  const apply = (q) => {
    for (let i = 0; i < N; i++) {
      const j = joints[i];
      j.obj.rotation[j.axis] = q[i] * (j.sign || 1);
    }
  };
  return { root, wrist, joints, chains, apply };
}

/**
 * Station 04. The 22-DOF tendon-driven hand: gathered from a point cloud,
 * fabricated bottom-up, then driven by proportional control toward a target
 * pose the visitor can change.
 */
export class Hand extends Station {
  constructor(ctx, index) {
    super(ctx, index);
    const { mats, tier } = ctx;
    this.buildDeck();
    this.t = 0;
    this._a = new THREE.Vector3();
    this._b = new THREE.Vector3();
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._scale = new THREE.Vector3(1, 1, 1);
    this._c = new THREE.Color();

    // pedestal
    const k = new Kit();
    k.cyl('steelDark', 1.12, 0.12, 0, 1.06, 0, 0, 0, 0, 48);
    k.cyl('hazard', 1.13, 0.06, 0, 1.03, 0, 0, 0, 0, 48);
    k.cyl('black', 0.94, 0.3, 0, 1.27, 0, 0, 0, 0, 40, 0.78);
    k.cyl('steel', 0.62, 0.04, 0, 1.44, 0, 0, 0, 0, 32);
    k.torus('glowSoft', 0.98, 0.012, 0, 1.13, 0, XR, 0, 0, 64);
    this.group.add(k.build(mats, { name: 'pedestal' }));

    // ---- solid hand: every material shares one fabrication cut
    this.fab = createFab({ band: 0.3 });
    const fm = {};
    for (const key of ['white', 'black', 'steel', 'rubber', 'orange', 'alu', 'steelDark', 'pcb', 'brass']) fm[key] = this.fab.wrap(mats[key]);
    const make = (fn) => {
      const kit = new Kit();
      fn(kit);
      const g = kit.build(fm);
      for (const m of g.children) m.customDepthMaterial = this.fab.depthMaterial;
      return g;
    };
    this.turn = new THREE.Group();
    this.turn.position.set(0, WRIST_Y, 0);
    this.turn.add(make(forearm));
    this.hand = buildHand(make);
    this.turn.add(this.hand.root);
    this.hand.apply(POSES.open);

    // spool anchors for the tendons
    this.spools = [0, 1, 2, 3, 4].map((i) => {
      const o = new THREE.Object3D();
      o.position.set(-0.225 + Math.min(i, 3) * 0.15, i === 4 ? -1.04 : -0.48, 0.21);
      this.turn.add(o);
      return o;
    });

    // blueprint: sample the finished hand before it joins the scene graph
    this.turn.updateMatrixWorld(true);
    const parts = [];
    this.turn.traverse((o) => {
      if (o.isMesh) parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
    });
    const merged = mergeGeometries(parts, false);
    const count = Math.floor(26000 * tier.particles);
    const to = samplePoints(merged, count, 17);
    merged.dispose();
    const from = new Float32Array(count * 3);
    const rand = rng(404);
    for (let i = 0; i < count; i++) {
      from[i * 3] = (rand() - 0.5) * 20;
      from[i * 3 + 1] = 0.6 + rand() * 8;
      from[i * 3 + 2] = -4 + rand() * 22;
    }
    this.points = new MorphPoints(ctx, { from, to, size: 0.03, swirl: 1.2 });
    this.subject.add(this.points.object);
    this.subject.add(this.turn);

    // ---- ghost: the pose the controller is chasing
    this.ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.ghostMat.color.setRGB(0.5, 0.72, 1.0);
    this.ghost = buildHand((fn) => {
      const kit = new Kit();
      fn(kit);
      const m = new THREE.Mesh(kit.geometry(), this.ghostMat);
      m.layers.set(1);
      return m;
    });
    this.ghost.root.scale.setScalar(1.012);
    this.turn.add(this.ghost.root);

    // ---- tendons: thin cables re-strung every frame
    const tg = new THREE.CylinderGeometry(0.011, 0.011, 1, 6);
    this.tendons = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color: 0xffffff }), 25);
    this.tendons.frustumCulled = false;
    this.tendons.setColorAt(0, this._c.setRGB(0, 0, 0));
    this.subject.add(this.tendons);

    // ---- one ring per degree of freedom
    this.ringMat = new THREE.MeshBasicMaterial();
    this.ringMat.color.setRGB(7, 1.3, 0.15);
    const ringGeo = new THREE.TorusGeometry(0.15, 0.008, 6, 36);
    this.rings = this.hand.joints.map((j, i) => {
      const r = new THREE.Mesh(ringGeo, this.ringMat);
      if (j.axis === 'x') r.rotation.y = XR;
      const s = i < 2 ? 2.4 : i >= 18 ? 1.1 : 1;
      r.scale.setScalar(s * (j.axis === 'z' ? 1.25 : 1));
      r.visible = false;
      r.layers.set(1);
      j.obj.add(r);
      return r;
    });

    // controller status light and label
    this.led = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.012), new THREE.MeshBasicMaterial());
    this.led.position.set(0.12, -1.34 + 0.9, 0.275);
    this.turn.add(this.led);
    this.tagMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true });
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.07), this.tagMat);
    tag.position.set(0, -1.34 + 1.02, 0.262);
    this.turn.add(tag);
    this.tag = tag;

    this.q = new Float32Array(POSES.open);
    this.target = new Float32Array(POSES.open);
    this.poseIndex = 0;
    this.poseClock = 0;
    this.manualUntil = 0;
    this.count = 0;
    this.err = new Float32Array(5);
  }

  onFonts() {
    this.tagMat.map = canvasTexture(420, 70, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#eef0f2';
      g.font = `500 40px ${FONT_MONO}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('TEENSY 4.1', w / 2, h / 2 + 2);
    });
    this.tagMat.color.setScalar(1.1);
    this.tagMat.needsUpdate = true;
  }

  onPointerDown() {
    if (this.t < 0.22 || this.t > 1.02) return;
    this.poseIndex = (this.poseIndex + 1) % CYCLE.length;
    this.poseClock = 0;
    this.manualUntil = this.ctx.time + 7;
    this.ctx.audio.play('blip', { rate: 0.9 + (this.poseIndex % 4) * 0.12 });
    this.ctx.rig.kick(0.05);
  }

  shots() {
    return [
      ...this.entryShots(),
      { t: 0.12, p: [1.9, 3.7, 6.4], l: [-1.5, 3.3, 0], fov: 40, w: 5, hold: 0.5, dwell: 0.03 },
      { t: 0.22, p: [1.5, 3.8, 5.2], l: [-1.1, 3.5, 0], fov: 40, w: 4.6, hold: 0.3, dwell: 0.02 },
      { t: 0.39, p: [-1.5, 4.2, 4.2], l: [0.95, 3.85, 0], fov: 40, w: 4, hold: 0.5, dwell: 0.07 },
      { t: 0.61, p: [1.6, 3.7, 4.6], l: [-0.9, 3.5, 0], fov: 40, w: 4.2, hold: 0.5, dwell: 0.065 },
      { t: 0.79, p: [-1.7, 3.8, 5.0], l: [1.1, 3.6, 0], fov: 40, w: 4.4, hold: 0.5, dwell: 0.04 },
      { t: 0.88, p: [-2.6, 3.0, 1.0], l: [-0.3, 2.6, -7], fov: 46, hold: 0.2, cx: null },
      this.exitShot(0.4),
    ];
  }

  light() {
    return { pos: [3.5, 10.4, 7.5], target: [0, 3.2, 0], intensity: 460, angle: 0.52, color: 0xfff1e0 };
  }

  update(t, dt, time) {
    const { ctx } = this;
    this.t = t;

    // ---- gather, then fabricate from the pedestal up
    const G = range(t, -0.16, 0.075);
    const F = range(t, 0.07, 0.2);
    this.points.morph = ease.outCubic(G);
    const cut = lerp(1.42, 5.2, ease.inOutCubic(F));
    this.fab.uniforms.uFabY.value = F <= 0 ? -1e4 : F >= 1 ? 1e4 : cut;
    this.turn.visible = F > 0;
    this.points.uniforms.uCut.value = F <= 0 ? -1e4 : F >= 1 ? 1e4 : cut;
    this.points.opacity = F >= 1 ? 0 : 1;
    this.cues.cross('fabdone', F, 0.995, (dir) => {
      if (dir > 0) {
        ctx.audio.play('lock', { gain: 1.2, rate: 0.85 });
        ctx.rig.kick(0.25);
      }
    });
    this.cues.cross('fabstart', F, 0.01, (dir) => dir > 0 && ctx.audio.play('hiss'));
    ctx.mix.weld = Math.max(ctx.mix.weld, F > 0 && F < 1 ? 0.35 : 0);

    // ---- choose the target pose
    const awake = range(t, 0.2, 0.26);
    const target = this.target;
    const counting = t > 0.29 && t < 0.5;
    const n = clamp(Math.floor(range(t, 0.3, 0.44) * N + 0.001), 0, N);
    let kp = 7;
    if (F < 1) {
      target.set(POSES.open);
    } else if (t < 0.29) {
      // waking up: a ripple through the fingers
      target.set(POSES.open);
      for (let f = 0; f < 4; f++) {
        const w = (0.5 + 0.5 * Math.sin(time * 3.2 - f * 0.8)) * awake;
        target[3 + f * 4] = w * 0.9;
        target[4 + f * 4] = w * 1.0;
        target[5 + f * 4] = w * 0.6;
      }
      target[19] = (0.5 + 0.5 * Math.sin(time * 3.2 + 1)) * 0.5 * awake;
    } else if (counting) {
      // each joint is exercised as it is counted
      target.set(POSES.open);
      if (n > 0 && n <= N && t < 0.45) {
        const j = n - 1;
        const flex = this.hand.joints[j].axis === 'x';
        target[j] += Math.sin(time * 7) * (flex ? 0.5 : 0.22) + (flex && j > 1 ? 0.5 : 0);
      }
    } else {
      const auto = time > this.manualUntil;
      if (auto) {
        this.poseClock += dt;
        const every = t < 0.74 ? 1.7 : 3.0;
        if (this.poseClock > every) {
          this.poseClock = 0;
          this.poseIndex = (this.poseIndex + 1) % CYCLE.length;
          if (t > 0 && t < 1) ctx.audio.play('blip', { gain: 0.5, rate: 0.8 + (this.poseIndex % 4) * 0.1 });
        }
      }
      target.set(POSES[CYCLE[this.poseIndex]]);
      kp = t < 0.74 ? 3.4 : 6;
    }
    if (this.count !== n) {
      if (counting && n > this.count && !this.cues.muted) ctx.audio.play('tick', { gain: 0.9, rate: 0.8 + n * 0.035 });
      this.count = n;
    }
    // the pointer steers the wrist and turns the forearm
    const steer = awake * (counting ? 0.3 : 1);
    target[0] += -ctx.pointer.y * 0.32 * steer + noise1(time * 0.4) * 0.05 * awake;
    target[1] += -ctx.pointer.x * 0.26 * steer;
    const yaw = ctx.pointer.x * 0.5 * steer + Math.sin(time * 0.35) * 0.08 * awake;
    this.turn.rotation.y += (yaw - this.turn.rotation.y) * (1 - Math.exp(-3 * dt));

    // ---- proportional control: every joint closes a fraction of its error each step
    const q = this.q;
    const k = F < 1 ? 1 : 1 - Math.exp(-kp * dt);
    let total = 0;
    this.err.fill(0);
    for (let i = 0; i < N; i++) {
      const e = target[i] - q[i];
      q[i] += e * k;
      const a = Math.abs(e);
      total += a;
      if (i >= 2) this.err[Math.min(4, (i - 2) >> 2)] += a;
    }
    this.hand.apply(q);
    this.ghost.apply(target);
    ctx.mix.servo += clamp(total * 0.35) * (F >= 1 ? 1 : 0);
    ctx.mix.servoPitch = 0.75;

    // ghost only shows while there is error to close
    const showGhost = win(t, 0.5, 1.05, 0.03);
    this.ghostMat.opacity = clamp(total * 0.5) * 0.3 * showGhost;
    this.ghost.root.visible = this.ghostMat.opacity > 0.004;

    // rings
    const ringsOn = t > 0.295 && t < 0.52;
    for (let i = 0; i < N; i++) this.rings[i].visible = ringsOn && i < n;
    if (ringsOn) {
      const p = 0.75 + 0.25 * Math.sin(time * 5);
      this.ringMat.color.setRGB(7 * p, 1.3 * p, 0.15 * p);
    }

    // ---- tendons
    const tendonsOn = F >= 1;
    this.tendons.visible = tendonsOn;
    if (tendonsOn) {
      const { _a: a, _b: b, _m: m, _q: qt, _s: s, _c: c } = this;
      let idx = 0;
      for (let f = 0; f < 5; f++) {
        const chain = this.hand.chains[f];
        const heat = clamp(this.err[f] * 0.9);
        c.setRGB(0.35 + heat * 7, 0.38 + heat * 1.6, 0.44 + heat * 0.1);
        this.spools[f].getWorldPosition(a);
        for (let g = 0; g < 5; g++) {
          chain[g].getWorldPosition(b);
          const len = a.distanceTo(b);
          qt.setFromUnitVectors(this._up, s.subVectors(b, a).divideScalar(Math.max(len, 1e-5)));
          s.addVectors(a, b).multiplyScalar(0.5).sub(this.origin);
          m.compose(s, qt, this._scale.set(1, len, 1));
          this.tendons.setMatrixAt(idx, m);
          this.tendons.setColorAt(idx, c);
          idx++;
          a.copy(b);
        }
      }
      this.tendons.instanceMatrix.needsUpdate = true;
      this.tendons.instanceColor.needsUpdate = true;
    }

    // controller heartbeat: quick when it is working hard
    const beat = Math.sin(time * (6 + clamp(total) * 30)) > 0 ? 1 : 0.1;
    const lit = F >= 1 ? beat : 0;
    this.led.material.color.setRGB(6 * lit, 1.4 * lit, 0.2 * lit);
    this.led.visible = this.tag.visible = F >= 1;
  }
}
