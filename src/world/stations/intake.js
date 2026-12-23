import * as THREE from 'three';
import { TTFLoader } from 'three/examples/jsm/loaders/TTFLoader.js';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import fontUrl from '@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff?url';
import { Station } from '../station.js';
import { Kit } from '../kit.js';
import { RobotArm } from '../arm.js';
import { createFab } from '../fab.js';
import { MorphPoints, samplePoints } from '../particles.js';
import { clamp, range, lerp, ease, rng, noise1 } from '../../core/utils.js';

const ROWS = [
  { text: 'JOSHUA', y: 3.32 },
  { text: 'CAI', y: 1.4 },
];
const SIGN_W = 7.1;
const SIGN_X = -3.55;
const FRONT_Z = -0.55;
const DEPTH = 0.55;

/**
 * Station 00. A point-cloud blueprint of the name gathers out of the air,
 * then two arms fabricate each letter as the visitor scrolls.
 */
export class Intake extends Station {
  constructor(ctx, index) {
    super(ctx, index);
    this.buildDeck({ w: 13.2 });
    this.letters = [];
    this.lit = 0;
    this._tip = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._acc = [0, 0];
    this._prevT = 0;
  }

  async init() {
    const { mats, tier } = this.ctx;
    const json = await new TTFLoader().loadAsync(fontUrl);
    const font = new Font(json);
    const res = font.data.resolution;
    const adv = (ch) => (font.data.glyphs[ch] ? font.data.glyphs[ch].ha : res * 0.5);
    const tracking = 0.012;
    const widthOf = (text, size) => [...text].reduce((w, ch) => w + (adv(ch) / res) * size * (1 + tracking), 0);
    const size = SIGN_W / widthOf(ROWS[0].text, 1);

    const face = new THREE.MeshStandardMaterial({ color: 0xdedcd6, roughness: 0.55, metalness: 0.0 });
    const side = mats.orange;
    const perLetter = Math.floor(5200 * tier.particles);
    const rand = rng(2024);

    for (const row of ROWS) {
      let x = SIGN_X;
      for (const ch of row.text) {
        const shapes = font.generateShapes(ch, size);
        const geo = new THREE.ExtrudeGeometry(shapes, {
          depth: DEPTH,
          bevelEnabled: true,
          bevelThickness: 0.03,
          bevelSize: 0.022,
          bevelSegments: 2,
          curveSegments: 10,
        });
        geo.translate(x, row.y, FRONT_Z - DEPTH);
        geo.computeBoundingBox();
        const bb = geo.boundingBox;
        const fab = createFab({ band: 0.42 });
        const mesh = new THREE.Mesh(geo, [fab.wrap(face), fab.wrap(side)]);
        mesh.customDepthMaterial = fab.depthMaterial;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.subject.add(mesh);

        // blueprint: points on the letter's surface, gathered from the air around the camera
        const to = samplePoints(geo, perLetter, this.letters.length + 5);
        const from = new Float32Array(to.length);
        for (let i = 0; i < perLetter; i++) {
          from[i * 3] = (rand() - 0.5) * 22;
          from[i * 3 + 1] = 0.5 + rand() * 8;
          from[i * 3 + 2] = 1 + rand() * 24;
        }
        const points = new MorphPoints(this.ctx, { from, to, size: 0.034, swirl: 1.1 });
        this.subject.add(points.object);

        this.letters.push({
          mesh,
          fab,
          points,
          cx: (bb.min.x + bb.max.x) / 2,
          w: bb.max.x - bb.min.x,
          y0: bb.min.y,
          y1: bb.max.y,
          arm: 0,
          p: 0,
        });
        x += (adv(ch) / res) * size * (1 + tracking);
      }
    }
    // left arm takes the left-hand letters, right arm the rest
    for (const l of this.letters) l.arm = l.cx < -0.2 ? 0 : 1;
    // fabrication order: bottom row first, then the top, each left to right
    const order = [...this.letters.slice(6), ...this.letters.slice(0, 6)];
    order.forEach((l, i) => {
      l.t0 = 0.03 + i * 0.05;
      l.t1 = l.t0 + 0.075;
    });
    this.order = order;

    // ---- the frame the letters are built on
    const k = new Kit();
    const zb = FRONT_Z - DEPTH - 0.32;
    for (const mx of [-4.15, 4.15]) {
      k.box('steelDark', 0.2, 4.5, 0.2, mx, 3.25, zb);
      k.box('steelDark', 0.5, 0.06, 0.5, mx, 1.03, zb);
      k.tube('steelDark', 0.04, [mx, 1.1, zb - 0.1], [mx, 3.6, zb - 1.5], 8);
      k.box('steelDark', 0.4, 0.05, 0.4, mx, 1.03, zb - 1.55);
    }
    for (const y of [1.18, 3.1, 5.3]) k.box('steelDark', 8.5, 0.14, 0.14, 0, y, zb);
    for (let i = 0; i < 8; i++) {
      const x0 = -4.15 + i * (8.3 / 8);
      const up = i % 2 === 0;
      k.tube('steelDark', 0.03, [x0, up ? 3.1 : 5.3, zb], [x0 + 8.3 / 8, up ? 5.3 : 3.1, zb], 6);
      k.tube('steelDark', 0.03, [x0, up ? 1.18 : 3.1, zb], [x0 + 8.3 / 8, up ? 3.1 : 1.18, zb], 6);
    }
    // shelves the rows stand on
    k.box('steelDark', 7.6, 0.1, 0.8, 0, 1.3, FRONT_Z - DEPTH / 2);
    k.box('hazard', 7.6, 0.1, 0.02, 0, 1.3, FRONT_Z + 0.13);
    k.box('steelDark', 7.6, 0.1, 0.8, 0, 3.22, FRONT_Z - DEPTH / 2);
    k.box('steelDark', 7.6, 0.3, 0.06, 0, 1.12, FRONT_Z + 0.1);
    for (let i = 0; i < 6; i++) k.box('steelDark', 0.06, 0.1, 0.5, -3.5 + i * 1.4, 3.14, zb + 0.3);
    this.group.add(k.build(mats, { name: 'sign-frame' }));

    // ---- halo bars: switched on once the name is complete
    this.haloMat = new THREE.MeshBasicMaterial();
    this.haloMat.color.setRGB(0, 0, 0);
    const halo = new Kit();
    for (const row of ROWS) {
      const w = widthOf(row.text, size);
      halo.box(this.haloMat, w - 0.3, 0.07, 0.05, SIGN_X + w / 2, row.y + 0.45, FRONT_Z - DEPTH - 0.1);
      halo.box(this.haloMat, w - 0.3, 0.07, 0.05, SIGN_X + w / 2, row.y + 1.0, FRONT_Z - DEPTH - 0.1);
    }
    this.subject.add(halo.build({}, { cast: false, receive: false }));
    this.haloLight = new THREE.PointLight(0xff7a2a, 0, 12, 1.6);
    this.haloLight.position.set(0, 3.2, FRONT_Z - DEPTH - 0.6);
    this.subject.add(this.haloLight);

    // ---- arms
    // ---- arms ride a floor rail so they can reach every letter, then park clear of the name
    const RAIL_Z = 2.45;
    const rail = new Kit();
    for (const dz of [-0.32, 0.32]) {
      rail.box('steel', 12.2, 0.07, 0.09, 0, 1.035, RAIL_Z + dz);
      rail.box('steelDark', 12.2, 0.03, 0.2, 0, 1.012, RAIL_Z + dz);
    }
    rail.box('black', 12.0, 0.1, 0.16, 0, 1.05, RAIL_Z + 0.62); // cable chain
    for (const ex of [-6.15, 6.15]) rail.box('orange', 0.1, 0.22, 0.95, ex, 1.1, RAIL_Z);
    this.group.add(rail.build(mats, { name: 'rail' }));

    this.arms = [0, 1].map((a) => {
      const arm = new RobotArm(mats, { tool: 'torch', scale: 1.7 });
      const car = new Kit();
      car.rbox('steelDark', 1.25, 0.14, 1.0, 0.03, 0, 0.07, 0);
      car.box('black', 0.5, 0.2, 0.3, a ? 0.3 : -0.3, 0.2, 0.42);
      const carriage = car.build(mats);
      carriage.position.set(a ? 5.4 : -5.4, 1.06, RAIL_Z);
      arm.root.position.y = 0.14;
      arm.root.rotation.y = Math.PI;
      carriage.add(arm.root);
      this.subject.add(carriage);
      arm.carriage = carriage;
      arm.park = a ? 5.4 : -5.4;
      return arm;
    });
    this.rest = [new THREE.Vector3(-1.1, 3.4, 1.3), new THREE.Vector3(1.1, 3.4, 1.3)];
  }

  shots() {
    return [
      { t: -0.3, p: [-3.2, 2.3, 16.5], l: [-0.6, 3.05, 0], fov: 38, w: 11.4 },
      { t: 0.0, p: [-3.0, 2.25, 15.5], l: [-0.7, 3.05, 0], fov: 38, w: 11.2 },
      { t: 0.28, p: [-5.6, 4.4, 12.2], l: [-0.2, 2.95, -0.4], fov: 38, w: 10.6 },
      { t: 0.56, p: [4.8, 3.3, 13.2], l: [-0.5, 3.05, -0.4], fov: 38, w: 11.2, hold: 0.3 },
      { t: 0.73, p: [2.2, 7.4, 9.5], l: [0, 3.2, -3], fov: 42, hold: 0.2, cx: null },
      { t: 0.84, p: [0, 5.0, -6.5], l: [0, 2.2, -21], fov: 48, hold: 0.2, cx: null },
    ];
  }

  light() {
    return { pos: [-4.5, 10.2, 9.5], target: [0, 3, -0.8], intensity: 400, angle: 0.66, color: 0xfff3e4 };
  }

  update(t, dt, time) {
    const { ctx } = this;
    const intro = ctx.intro;
    this.lit = ease.smooth(range(intro, 0.1, 0.8));
    const dT = Math.abs(t - this._prevT);
    this._prevT = t;
    const scrubbing = clamp(dT / Math.max(dt, 1e-3) / 0.12); // how fast the visitor is driving

    const active = [null, null];
    this.order.forEach((l, i) => {
      const gather = clamp(intro * 1.3 - i * 0.03);
      l.points.morph = ease.outCubic(gather);
      const p = range(t, l.t0, l.t1);
      l.p = p;
      const e = ease.inOutCubic(p);
      const y = lerp(l.y0 - 0.06, l.y1 + 0.08, e);
      const cut = p <= 0 ? -1e4 : p >= 1 ? 1e4 : y;
      l.fab.uniforms.uFabY.value = cut;
      l.mesh.visible = p > 0;
      l.points.uniforms.uCut.value = p <= 0 ? -1e4 : p >= 1 ? 1e4 : y;
      l.points.opacity = p >= 1 ? 0 : 1;
      l.cutY = y;
      if (p > 0 && p < 1) active[l.arm] = l;
      this.cues.cross(`done${i}`, p, 0.999, (dir) => {
        if (dir > 0) {
          ctx.audio.play('lock', { gain: 1.1 });
          ctx.rig.kick(0.16);
          this._target.set(l.cx, l.y1, FRONT_Z + 0.1).add(this.origin);
          ctx.sparks.emit(this._target, this._dir.set(0, 0.6, 1), 26, { speed: 5, spread: 0.9, life: 0.9, floorY: 1.0 });
        }
      });
    });

    // arms: weld the active letter, otherwise hover and watch the pointer
    let weld = 0;
    this.arms.forEach((arm, a) => {
      const l = active[a];
      // slide along the rail: stand just outboard of the letter being welded
      const side = a ? 1 : -1;
      const want = l ? clamp(l.cx + side * 1.5, a ? 0.9 : -5.6, a ? 5.6 : -0.9) : arm.park;
      const cx = arm.carriage.position.x;
      const nx = cx + (want - cx) * (1 - Math.exp(-(l ? 5 : 2.2) * dt));
      ctx.mix.servo += clamp((Math.abs(nx - cx) / Math.max(dt, 1e-3)) * 0.25);
      arm.carriage.position.x = nx;
      if (l) {
        const sweep = Math.sin(time * 7 + a * 2) * l.w * 0.36;
        this._target.set(l.cx + sweep, l.cutY, FRONT_Z + 0.04).add(this.origin);
        arm.reach(this._target, this._dir.set(0, -0.35, -1).normalize());
        arm.update(dt, { stiffness: 11 });
        const heat = clamp(0.25 + scrubbing);
        arm.setArc(heat);
        weld = Math.max(weld, scrubbing);
        arm.tipWorld(this._tip);
        this._acc[a] += scrubbing * 90 * dt;
        const n = Math.floor(this._acc[a]);
        if (n > 0) {
          this._acc[a] -= n;
          ctx.sparks.emit(this._tip, this._dir.set(0, 0.5, 1), n, { speed: 4.2, spread: 0.85, life: 0.8, floorY: 1.0 });
        }
        ctx.lights.setSpark(this._tip, clamp(0.3 + scrubbing));
      } else {
        const r = this.rest[a];
        const idle = 1 - range(t, 0.5, 0.56);
        this._target
          .set(
            arm.carriage.position.x + r.x + ctx.pointer.x * 0.9 * idle + noise1(time * 0.3 + a * 9) * 0.25,
            r.y + ctx.pointer.y * 0.6 * idle + noise1(time * 0.27 + a * 5) * 0.2 - (1 - idle) * 0.5,
            r.z
          )
          .add(this.origin);
        arm.reach(this._target, this._dir.set(0, -0.5, -1).normalize());
        arm.update(dt, { stiffness: 4 });
        arm.setArc(0);
      }
      ctx.mix.servo += arm.motion * 0.8;
      ctx.mix.servoPitch = 0.35 + arm.motion * 0.4;
    });
    ctx.mix.weld = Math.max(ctx.mix.weld, weld);

    // halo comes on once every letter is solid
    const h = range(t, 0.5, 0.56);
    this.cues.cross('halo', h, 0.02, (dir) => {
      if (dir > 0) ctx.audio.play('power');
    });
    const flick = h < 1 ? (noise1(time * 30) > -0.2 ? 1 : 0.2) : 1;
    const level = h * flick * (0.92 + 0.08 * Math.sin(time * 1.7));
    this.haloMat.color.setRGB(4.2 * level, 0.85 * level, 0.1 * level);
    this.haloLight.intensity = 34 * level;
  }
}
