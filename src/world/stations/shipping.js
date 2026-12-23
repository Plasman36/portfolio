import * as THREE from 'three';
import { Station } from '../station.js';
import { Kit } from '../kit.js';
import { RobotArm } from '../arm.js';
import { canvasTexture, FONT_DISPLAY, FONT_MONO } from '../materials.js';
import { LINE } from '../hall.js';
import { clamp, range, lerp, ease, noise1 } from '../../core/utils.js';
import { SITE } from '../../content.js';

const DOOR_Z = -17;
const DOOR_W = 8.4;
const DOOR_H = 6.4;
const CR = 1.5; // crate edge
const CRATE_Z0 = 0.5;
const CRATE_Z1 = -8.5;

/**
 * Station 06. The end of the line: the crate is closed and stamped, the dock
 * shutter rolls up, and the finished work rides out into the light.
 */
export class Shipping extends Station {
  constructor(ctx, index) {
    super(ctx, index);
    const { mats } = ctx;
    this.buildDeck({ rear: false });
    this._v = new THREE.Vector3();
    this._d = new THREE.Vector3();

    // ---- bulkhead and dock door
    const W = LINE.hallW + 1;
    const H = LINE.hallH + 0.5;
    const k = new Kit();
    const sideW = (W - DOOR_W) / 2;
    for (const sx of [-1, 1]) {
      k.box('wall', sideW, H, 0.5, sx * (DOOR_W / 2 + sideW / 2), H / 2, DOOR_Z);
      k.box('steelDark', 0.5, DOOR_H + 0.4, 0.8, sx * (DOOR_W / 2 + 0.25), (DOOR_H + 0.4) / 2, DOOR_Z + 0.1);
      k.box('hazard', 0.52, 1.6, 0.82, sx * (DOOR_W / 2 + 0.25), 0.8, DOOR_Z + 0.1);
      k.box('orange', 0.12, DOOR_H, 0.1, sx * (DOOR_W / 2 - 0.02), DOOR_H / 2, DOOR_Z + 0.5);
      // bollards guarding the opening
      k.cyl('orangeMatte', 0.14, 1.1, sx * (DOOR_W / 2 + 1.1), 0.55, DOOR_Z + 2.2, 0, 0, 0, 14);
      k.cyl('black', 0.145, 0.16, sx * (DOOR_W / 2 + 1.1), 0.8, DOOR_Z + 2.2, 0, 0, 0, 14);
    }
    k.box('wall', DOOR_W, H - DOOR_H, 0.5, 0, DOOR_H + (H - DOOR_H) / 2, DOOR_Z);
    k.box('steelDark', DOOR_W + 1.0, 0.6, 0.9, 0, DOOR_H + 0.3, DOOR_Z + 0.12);
    k.cyl('steelDark', 0.3, DOOR_W + 0.6, 0, DOOR_H + 0.9, DOOR_Z + 0.2, 0, 0, Math.PI / 2, 20);
    this.group.add(k.build(mats, { name: 'dock' }));

    const sh = new Kit();
    const slat = 0.4;
    const n = Math.ceil(DOOR_H / slat);
    for (let i = 0; i < n; i++) {
      sh.box('grey', DOOR_W - 0.1, slat - 0.03, 0.06, 0, i * slat + slat / 2, 0);
      sh.box('steelDark', DOOR_W - 0.1, 0.03, 0.09, 0, i * slat + 0.015, 0);
    }
    sh.box('hazard', DOOR_W - 0.1, 0.22, 0.12, 0, 0.11, 0.01);
    this.shutter = sh.build(mats, { name: 'shutter' });
    this.shutter.position.set(0, 0, DOOR_Z + 0.32);
    this.group.add(this.shutter);

    // what is outside: daylight
    this.dayMat = new THREE.MeshBasicMaterial();
    this.dayMat.color.setRGB(5.2, 4.9, 4.4);
    const day = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W + 6, DOOR_H + 4), this.dayMat);
    day.position.set(0, DOOR_H / 2, DOOR_Z - 2.4);
    this.group.add(day);
    this.doorLight = new THREE.PointLight(0xfff0dc, 0, 46, 1.4);
    this.doorLight.position.set(0, 3.2, DOOR_Z + 2.5);
    this.group.add(this.doorLight);

    // light spilling across the floor
    const spillTex = canvasTexture(
      256,
      512,
      (g, w, h) => {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, 'rgba(255,244,226,1)');
        grad.addColorStop(0.35, 'rgba(255,238,214,0.42)');
        grad.addColorStop(1, 'rgba(255,238,214,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
        const side = g.createLinearGradient(0, 0, w, 0);
        side.addColorStop(0, 'rgba(0,0,0,1)');
        side.addColorStop(0.22, 'rgba(0,0,0,0)');
        side.addColorStop(0.78, 'rgba(0,0,0,0)');
        side.addColorStop(1, 'rgba(0,0,0,1)');
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = side;
        g.fillRect(0, 0, w, h);
      },
      { srgb: true }
    );
    this.spillMat = new THREE.MeshBasicMaterial({ map: spillTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W + 3, 26), this.spillMat);
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(0, 0.014, DOOR_Z + 13);
    spill.layers.set(1);
    this.group.add(spill);
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W + 3, 12), this.spillMat);
    haze.rotation.set(-Math.PI / 2 + 0.34, 0, 0);
    haze.position.set(0, 2.6, DOOR_Z + 6);
    haze.layers.set(1);
    this.group.add(haze);

    // beacons either side of the door
    this.beaconMat = new THREE.MeshBasicMaterial();
    this.beaconMat.color.setRGB(0.3, 0.06, 0.01);
    for (const sx of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.2, 14), this.beaconMat);
      b.position.set(sx * (DOOR_W / 2 + 0.25), DOOR_H + 0.75, DOOR_Z + 0.55);
      this.group.add(b);
    }

    // ---- the crate
    const c = new Kit();
    const half = CR / 2;
    c.box('wood', CR - 0.08, CR - 0.08, CR - 0.08, 0, half + 0.16, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) c.box('crate', 0.12, CR, 0.12, sx * (half - 0.06), half + 0.16, sz * (half - 0.06));
      c.box('crate', 0.1, 0.1, CR, sx * (half - 0.05), 0.21, 0);
      c.box('crate', 0.1, 0.1, CR, sx * (half - 0.05), CR + 0.11, 0);
      c.box('crate', 0.16, 0.14, CR + 0.1, sx * 0.45, 0.07, 0); // skids
    }
    for (const sz of [-1, 1]) {
      c.box('crate', CR, 0.1, 0.1, 0, 0.21, sz * (half - 0.05));
      c.box('crate', CR, 0.1, 0.1, 0, CR + 0.11, sz * (half - 0.05));
      c.box('crate', 0.1, CR * 1.3, 0.05, 0, half + 0.16, sz * (half - 0.03), 0, 0, sz * 0.78);
    }
    this.crate = c.build(mats, { name: 'crate' });
    this.crate.position.set(0, 1.0, CRATE_Z0);
    this.subject.add(this.crate);

    const lid = new Kit();
    lid.box('wood', CR + 0.06, 0.07, CR + 0.06, 0, 0, 0);
    for (const sx of [-0.5, 0, 0.5]) lid.box('crate', 0.14, 0.05, CR + 0.08, sx, 0.05, 0);
    this.lid = lid.build(mats);
    this.crate.add(this.lid);

    this.labelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 0.8), this.labelMat);
    label.position.set(-0.08, half + 0.2, half - 0.035);
    this.crate.add(label);
    this.stampMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    this.stamp = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.36), this.stampMat);
    this.stamp.position.set(0.24, half - 0.2, half - 0.03);
    this.stamp.rotation.z = 0.16;
    this.crate.add(this.stamp);

    // ---- the stamping arm, off to one side of the belt
    this.arm = new RobotArm(mats, { tool: 'pad', scale: 1.4 });
    this.arm.root.position.set(1.55, 1.0, 2.75);
    this.arm.root.rotation.y = Math.PI;
    this.subject.add(this.arm.root);
    this.stampPoint = new THREE.Vector3(0.24, 1.0 + half - 0.2, CRATE_Z0 + half - 0.02);
    this.stampDir = new THREE.Vector3(-0.42, -0.04, -1).normalize();

    // painted lettering over the door (texture arrives with the fonts)
    this.signMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, color: 0x555a60 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 0.9), this.signMat);
    sign.position.set(0, DOOR_H + 2.2, DOOR_Z + 0.27);
    this.group.add(sign);
  }

  onFonts() {
    this.labelMat.map = canvasTexture(848, 640, (g, w, h) => {
      g.fillStyle = '#e9e6de';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#17191c';
      g.textBaseline = 'alphabetic';
      g.font = `500 30px ${FONT_MONO}`;
      g.fillText('FROM', 44, 78);
      g.font = `900 112px ${FONT_DISPLAY}`;
      if ('fontStretch' in g) g.fontStretch = 'expanded';
      let s = 112;
      while (g.measureText('JOSHUA CAI').width > w - 88 && s > 40) {
        s -= 4;
        g.font = `900 ${s}px ${FONT_DISPLAY}`;
      }
      g.fillText('JOSHUA CAI', 40, 190);
      g.font = `500 30px ${FONT_MONO}`;
      g.fillText('MECHATRONICS SYSTEMS ENGINEERING', 44, 250);
      g.fillText('SIMON FRASER UNIVERSITY', 44, 292);
      g.fillRect(44, 330, w - 88, 6);
      g.fillText('CONTENTS', 44, 396);
      g.font = `700 38px ${FONT_DISPLAY}`;
      g.fillText('DESIGN / FABRICATION / FIRMWARE', 44, 450);
      g.font = `500 30px ${FONT_MONO}`;
      g.fillText('REPLY TO', 44, 536);
      g.fillStyle = '#c8480f';
      g.font = `600 36px ${FONT_MONO}`;
      g.fillText(SITE.email.toUpperCase(), 44, 586);
    });
    this.labelMat.needsUpdate = true;

    this.stampMat.map = canvasTexture(688, 288, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = '#ff5a12';
      g.fillStyle = '#ff5a12';
      g.lineWidth = 14;
      g.strokeRect(14, 14, w - 28, h - 28);
      g.lineWidth = 5;
      g.strokeRect(34, 34, w - 68, h - 68);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `900 92px ${FONT_DISPLAY}`;
      if ('fontStretch' in g) g.fontStretch = 'expanded';
      let s = 92;
      while (g.measureText('CLEARED TO SHIP').width > w - 110 && s > 30) {
        s -= 4;
        g.font = `900 ${s}px ${FONT_DISPLAY}`;
      }
      g.fillText('CLEARED TO SHIP', w / 2, h / 2 + 6);
      // uneven ink
      g.globalCompositeOperation = 'destination-out';
      let r = 11;
      const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.6})`;
        g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 26, 1 + rnd() * 3);
      }
    });
    this.stampMat.needsUpdate = true;

    this.signMat.map = canvasTexture(1440, 180, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `900 150px ${FONT_DISPLAY}`;
      if ('fontStretch' in g) g.fontStretch = 'expanded';
      g.letterSpacing = '24px';
      g.fillText('DISPATCH', w / 2, h / 2 + 10);
      g.globalCompositeOperation = 'destination-out';
      let r = 5;
      const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 300; i++) {
        g.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.5})`;
        g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 70, 1 + rnd() * 3);
      }
    });
    this.signMat.needsUpdate = true;
  }

  shots() {
    return [
      ...this.entryShots(),
      { t: 0.17, p: [-0.9, 2.5, 7.9], l: [-1.75, 1.95, 0.5], fov: 40, w: 6, hold: 0.5, dwell: 0.03 },
      { t: 0.36, p: [-2.6, 2.4, 8.2], l: [-4.2, 2.5, -8], fov: 40, hold: 0.4 },
      { t: 0.6, p: [-3.6, 2.25, 7.4], l: [-5.2, 2.7, -12], fov: 40, hold: 0.5 },
    ];
  }

  light() {
    return { pos: [-3.5, 10, 7.5], target: [0, 1.8, 0.5], intensity: 400, angle: 0.6, color: 0xfff1e0 };
  }

  update(t, dt, time) {
    const { ctx, arm } = this;

    // lid
    const lidP = ease.outBounce(range(t, 0.03, 0.11));
    this.lid.position.set(0, CR + 0.2 + (1 - lidP) * 1.7, 0);
    this.lid.rotation.z = (1 - lidP) * 0.12;
    this.cues.cross('lid', range(t, 0.03, 0.11), 0.36, (dir) => {
      if (dir > 0) {
        ctx.audio.play('clank', { gain: 1, rate: 0.75 });
        ctx.rig.kick(0.12);
      }
    });

    // stamp
    const reachP = ease.inOutCubic(range(t, 0.115, 0.17));
    const slam = ease.inCubic(range(t, 0.17, 0.19));
    const back = ease.inOutCubic(range(t, 0.2, 0.26));
    const inked = t >= 0.19;
    this.stampMat.opacity = inked ? 0.92 : 0;
    this.cues.cross('stamp', t, 0.19, (dir) => {
      if (dir > 0) {
        ctx.audio.play('stamp');
        ctx.rig.kick(0.34);
        this._v.copy(this.stampPoint).add(this.origin);
        ctx.sparks.emit(this._v, this._d.set(0, 0.3, 1), 14, { speed: 2.4, spread: 1, life: 0.5, floorY: 1.0 });
      }
    });
    const v = this._v;
    if (t > 0.1 && t < 0.27) {
      const off = lerp(lerp(1.3, 0.34, reachP), 0, slam);
      v.copy(this.stampPoint).addScaledVector(this.stampDir, -lerp(off, 1.2, back));
      v.y += back * 0.6;
      arm.reach(v.add(this.origin), this.stampDir);
      arm.update(dt, { stiffness: 16 });
    } else {
      v.set(1.0 + ctx.pointer.x * 0.5, 3.0 + ctx.pointer.y * 0.3 + noise1(time * 0.3) * 0.15, 1.6);
      arm.reach(v.add(this.origin), this._d.set(-0.2, -0.6, -1).normalize());
      arm.update(dt, { stiffness: 4 });
    }
    ctx.mix.servo += arm.motion * 0.8;
    ctx.mix.servoPitch = 0.45;

    // shutter
    const openRaw = range(t, 0.22, 0.5);
    const open = ease.inOutCubic(openRaw);
    const moving = openRaw > 0 && openRaw < 1;
    this.shutter.position.y = open * (DOOR_H + 0.1);
    this.shutter.position.x = moving ? noise1(time * 40) * 0.008 : 0;
    this.cues.cross('door', openRaw, 0.01, (dir) => ctx.audio.play('shutter', { gain: dir > 0 ? 1 : 0.6 }));
    this.cues.cross('doorUp', openRaw, 0.99, (dir) => dir > 0 && ctx.audio.play('lock', { rate: 0.7 }));
    const flash = moving ? (Math.sin(time * 9) > 0 ? 1 : 0.08) : 0.04;
    this.beaconMat.color.setRGB(8 * flash, 1.4 * flash, 0.15 * flash);
    this.doorLight.intensity = open * open * 620;
    this.spillMat.opacity = open * 0.2;
    ctx.mix.servo += moving ? 0.3 : 0;

    // the crate rides out
    const roll = ease.inOutCubic(range(t, 0.31, 0.585));
    this.crate.position.z = lerp(CRATE_Z0, CRATE_Z1, roll);
    this.crate.position.y = lerp(1.0, 0.9, range(-this.crate.position.z, 3.7, 4.8)) + (roll > 0 && roll < 1 ? Math.abs(noise1(time * 22)) * 0.006 : 0);
  }
}
