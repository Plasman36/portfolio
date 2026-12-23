import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Station } from '../station.js';
import { Kit } from '../kit.js';
import { RobotArm } from '../arm.js';
import { canvasTexture, FONT_DISPLAY } from '../materials.js';
import { clamp, range, lerp, ease, noise1 } from '../../core/utils.js';

const B = 0.58; // block edge
const PITCH = 0.6;
const CX = 1.5; // the wall sits right of the belt line, leaving the left for words
const WALL_Z = -0.4;
const BIN = new THREE.Vector3(4.0, 1.0, -2.3);
const ARM = new THREE.Vector3(CX, 1.0, -2.35);
const BELL = new THREE.Vector3(3.55, 1.62, -1.05);
const ROWS = ['TREEHOUSE', 'TOYS'];
const T0 = 0.1;
const T1 = 0.62;

/**
 * Station 03. One arm, working the floor alone: it stacks toy blocks into the
 * shop's name, then rings the counter bell.
 */
export class Treehouse extends Station {
  constructor(ctx, index) {
    super(ctx, index);
    const { mats } = ctx;
    this.buildDeck();
    this._v = new THREE.Vector3();
    this._d = new THREE.Vector3(0, -1, 0);

    const bodies = [mats.wood, mats.white, mats.orangeMatte];
    const geo = new RoundedBoxGeometry(B, B, B, 3, 0.05);
    const face = new THREE.PlaneGeometry(B * 0.86, B * 0.86);
    this.blocks = [];
    this.faceMats = new Map();
    ROWS.forEach((word, r) => {
      const x0 = CX - ((word.length - 1) * PITCH) / 2;
      [...word].forEach((ch, i) => {
        const n = this.blocks.length;
        const tone = (n * 2 + r) % 3;
        const g = new THREE.Group();
        const body = new THREE.Mesh(geo, bodies[tone]);
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);
        const key = `${ch}${tone === 2 ? 'w' : 'd'}`;
        let fm = this.faceMats.get(key);
        if (!fm) {
          fm = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 });
          fm.userData = { ch, light: tone === 2 };
          this.faceMats.set(key, fm);
        }
        for (const s of [1, -1]) {
          const f = new THREE.Mesh(face, fm);
          f.position.z = s * (B / 2 + 0.002);
          if (s < 0) f.rotation.y = Math.PI;
          g.add(f);
        }
        g.visible = false;
        this.subject.add(g);
        this.blocks.push({
          obj: g,
          home: new THREE.Vector3(x0 + i * PITCH, 1.0 + B / 2 + r * (B + 0.005), WALL_Z),
          turn: ((n % 3) - 1) * Math.PI * 0.5,
        });
      });
    });
    const step = (T1 - T0) / this.blocks.length;
    this.blocks.forEach((b, i) => {
      b.t0 = T0 + i * step;
      b.t1 = b.t0 + step;
    });

    // the arm, alone on the floor
    this.arm = new RobotArm(mats, { tool: 'gripper', scale: 1.5 });
    this.arm.root.position.copy(ARM);
    this.subject.add(this.arm.root);

    // supply bin, counter and bell
    const k = new Kit();
    k.box('crate', 1.1, 0.7, 1.1, BIN.x, 1.35, BIN.z);
    k.box('black', 0.96, 0.02, 0.96, BIN.x, 1.705, BIN.z);
    for (const sx of [-1, 1]) k.box('steelDark', 0.04, 0.74, 1.14, BIN.x + sx * 0.55, 1.37, BIN.z);
    k.box('wood', 0.9, 0.5, 0.6, BELL.x, 1.25, BELL.z);
    k.box('steelDark', 0.96, 0.04, 0.66, BELL.x, 1.52, BELL.z);
    k.cyl('steelDark', 0.13, 0.02, BELL.x, 1.55, BELL.z, 0, 0, 0, 24);
    k.add('chrome', new THREE.SphereGeometry(0.11, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), BELL.x, 1.555, BELL.z);
    k.cyl('black', 0.018, 0.035, BELL.x, 1.68, BELL.z, 0, 0, 0, 10);
    // a few spare blocks left on the deck
    k.add('wood', new RoundedBoxGeometry(B, B, B, 3, 0.05), -0.2, 1 + B / 2, -2.6, 0, 0.5, 0);
    k.add('white', new RoundedBoxGeometry(B, B, B, 3, 0.05), 0.5, 1 + B / 2, -2.9, 0, -0.3, 0);
    k.add('orangeMatte', new RoundedBoxGeometry(B, B, B, 3, 0.05), 0.1, 1 + B * 1.5 + 0.005, -2.75, 0, 0.15, 0);
    this.group.add(k.build(mats, { name: 'shop' }));
    this.bellTime = -10;
  }

  onFonts() {
    for (const fm of this.faceMats.values()) {
      const { ch, light } = fm.userData;
      fm.map = canvasTexture(256, 256, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.strokeStyle = light ? 'rgba(255,255,255,0.9)' : 'rgba(20,22,25,0.85)';
        g.lineWidth = 10;
        g.strokeRect(18, 18, w - 36, h - 36);
        g.fillStyle = light ? '#ffffff' : '#15171a';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `900 190px ${FONT_DISPLAY}`;
        g.fillText(ch, w / 2, h / 2 + 12);
      });
      fm.needsUpdate = true;
    }
  }

  shots() {
    return [
      ...this.entryShots(),
      { t: 0.3, p: [0.3, 2.6, 8.6], l: [-1.2, 2.2, WALL_Z], fov: 38, w: 8, hold: 0.5, cx: 1.5, dwell: 0.06 },
      { t: 0.56, p: [2.6, 3.0, 8.0], l: [-0.2, 2.0, WALL_Z], fov: 40, w: 8, hold: 0.4, cx: 1.5, dwell: 0.05 },
      { t: 0.73, p: [-2.9, 2.7, 2.6], l: [0.4, 2.0, -3.5], fov: 44, hold: 0.3, cx: null },
      this.exitShot(0.34),
    ];
  }

  light() {
    return { pos: [4, 10.2, 7], target: [CX, 1.8, WALL_Z], intensity: 430, angle: 0.58, color: 0xfff0dc };
  }

  update(t, dt, time) {
    const { ctx, arm } = this;
    let held = null;
    this.blocks.forEach((b, i) => {
      const p = range(t, b.t0, b.t1);
      b.obj.visible = p > 0;
      if (p <= 0) return;
      const rise = ease.outCubic(range(p, 0, 0.16));
      const move = ease.inOutCubic(range(p, 0.14, 0.8));
      const drop = ease.inQuad(range(p, 0.8, 1));
      const pos = b.obj.position;
      pos.set(BIN.x, lerp(1.2, 2.5, rise), BIN.z);
      pos.x = lerp(pos.x, b.home.x, move);
      pos.z = lerp(pos.z, b.home.z, move);
      pos.y = lerp(pos.y, b.home.y + 0.42, move) + Math.sin(move * Math.PI) * 0.9;
      pos.y = lerp(pos.y, b.home.y, drop);
      b.obj.rotation.y = b.turn * (1 - move);
      if (p < 1) held = b;
      this.cues.cross(`set${i}`, p, 0.995, (dir) => {
        if (dir > 0) {
          ctx.audio.play('knock', { gain: 0.9, rate: 0.85 + (i % 5) * 0.08 });
          ctx.rig.kick(0.06);
        }
      });
    });

    // the arm carries whichever block is in the air, then rings the bell
    const ring = range(t, 0.66, 0.7);
    this.cues.cross('bell', ring, 0.6, (dir) => {
      if (dir > 0) {
        this.bellTime = time;
        ctx.audio.play('chime', { gain: 1.2, rate: 1.5 });
      }
    });
    const v = this._v;
    if (held) {
      v.copy(held.obj.position);
      v.y += B / 2 + 0.02;
      arm.grip = 1;
      arm.reach(v.add(this.origin), this._d);
      arm.update(dt, { stiffness: 12 });
    } else if (t > T1 && t < 0.76) {
      const tap = Math.sin(clamp(ring) * Math.PI);
      v.copy(BELL);
      v.y += 0.34 - tap * 0.26;
      arm.grip = 1;
      arm.reach(v.add(this.origin), this._d);
      arm.update(dt, { stiffness: 9 });
    } else {
      v.set(CX + ctx.pointer.x * 0.8 + noise1(time * 0.3) * 0.2, 3.3 + ctx.pointer.y * 0.4, -0.9);
      arm.grip = 0;
      arm.reach(v.add(this.origin), this._d);
      arm.update(dt, { stiffness: 4 });
    }
    ctx.mix.servo += arm.motion * 0.8;
    ctx.mix.servoPitch = 0.5 + arm.motion * 0.3;
    const glow = 0.6 + 2.4 * Math.exp(-(time - this.bellTime) * 3);
    arm.ring.material.color.setRGB(1.6 * glow, 1.7 * glow, 2.0 * glow);
  }
}
