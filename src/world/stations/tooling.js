import * as THREE from 'three';
import { Station } from '../station.js';
import { Kit } from '../kit.js';
import { createFab } from '../fab.js';
import { canvasTexture, FONT_DISPLAY, FONT_MONO } from '../materials.js';
import { clamp, range, lerp, ease, noise1 } from '../../core/utils.js';

const WALL_Z = -1.7;
const GAP = 1.4; // half width of the opening the belt runs through
const CARRY_Z = WALL_Z + 0.62;
const SEAT_Z = WALL_Z + 0.19;
const CW = 1.38;
const CH = 0.46;
const CD = 0.34;
const ROW0 = 1.66;
const ROW_H = 0.6;
const COL_IN = GAP + 0.2 + CW / 2;
const COL_OUT = COL_IN + CW + 0.14;
const T0 = 0.1;
const T1 = 0.72;

function labelTexture(text, { w = 512, h = 144, size = 74, mono = false, bar = true, align = 'left' } = {}) {
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#0b0d0f';
    g.fillRect(0, 0, w, h);
    if (bar) {
      g.fillStyle = '#ff6a1f';
      g.fillRect(0, 0, 12, h);
    }
    g.fillStyle = '#eef0f2';
    g.textBaseline = 'middle';
    const font = mono ? FONT_MONO : FONT_DISPLAY;
    const weight = mono ? 500 : 800;
    let s = size;
    g.font = `${weight} ${s}px ${font}`;
    if (!mono && 'fontStretch' in g) g.fontStretch = 'expanded';
    const pad = bar ? 44 : 24;
    while (g.measureText(text).width > w - pad - 24 && s > 20) {
      s -= 2;
      g.font = `${weight} ${s}px ${font}`;
    }
    if (align === 'center') {
      g.textAlign = 'center';
      g.fillText(text, w / 2, h / 2 + 4);
    } else {
      g.fillText(text, pad, h / 2 + 4);
    }
  });
}

/**
 * Station 01. A tool crib the belt runs straight through. Two gantry pickers
 * load one cartridge per skill; a printer on the bench lays down a part.
 */
export class Tooling extends Station {
  constructor(ctx, index) {
    super(ctx, index);
    const { mats } = ctx;
    this.buildDeck();
    this._v = new THREE.Vector3();
    this._d = new THREE.Vector3();

    const groups = this.info.beats.find((b) => b.groups).groups;
    const [design, tech, fabr] = groups;

    // ---- slots: which cartridge goes where
    const slots = [];
    const add = (text, x, row, panel) => slots.push({ text: text.toUpperCase(), x, y: ROW0 + row * ROW_H, panel });
    design.items.forEach((s, i) => add(s, -COL_OUT, 4 - i, 0));
    fabr.items.forEach((s, i) => add(s, -COL_IN, 4 - i, 0));
    tech.items.forEach((s, i) => add(s, i < 5 ? COL_IN : COL_OUT, 4 - (i % 5), 1));
    for (const panel of [0, 1]) {
      const mine = slots.filter((s) => s.panel === panel);
      const step = (T1 - T0) / mine.length;
      mine.forEach((s, i) => {
        s.t0 = T0 + i * step;
        s.t1 = s.t0 + step;
        s.hx = panel ? (COL_IN + COL_OUT) / 2 : -(COL_IN + COL_OUT) / 2;
      });
    }
    this.slots = slots;

    // ---- the wall
    const k = new Kit();
    for (const s of [-1, 1]) {
      const w = 4.62 - GAP;
      const xc = (s * (GAP + 4.62)) / 2;
      k.box('steelDark', w, 3.75, 0.3, xc, 1 + 3.75 / 2, WALL_Z - 0.15);
      k.box('black', w - 0.1, 3.5, 0.02, xc, 2.9, WALL_Z + 0.011);
      k.box('orange', 0.08, 3.75, 0.56, s * (GAP + 0.04), 1 + 3.75 / 2, WALL_Z - 0.1);
      k.box('steelDark', 0.26, 4.6, 0.5, s * 4.74, 3.3, WALL_Z - 0.1);
      k.tube('steelDark', 0.05, [s * 4.74, 4.5, WALL_Z - 0.3], [s * 4.74, 1.05, WALL_Z - 2.1], 8);
      k.box('steelDark', 0.4, 0.05, 0.4, s * 4.74, 1.03, WALL_Z - 2.1);
      // top rail the picker hangs from, and the floor channel it tracks in
      k.box('alu', w + 0.1, 0.09, 0.12, xc, 4.62, CARRY_Z);
      k.box('steelDark', w + 0.1, 0.16, 0.05, xc, 4.62, CARRY_Z - 0.09);
      for (const e of [0.12, 0.5, 0.88]) k.box('steelDark', 0.08, 0.1, 0.62, s * (GAP + w * e), 4.66, WALL_Z + 0.3);
      k.box('black', w + 0.1, 0.012, 0.1, xc, 1.007, CARRY_Z);
      // feed hatch in the deck
      k.box('black', CW + 0.24, 0.014, CD + 0.5, s * ((COL_IN + COL_OUT) / 2), 1.008, CARRY_Z + 0.08);
      k.box('hazard', CW + 0.34, 0.012, 0.06, s * ((COL_IN + COL_OUT) / 2), 1.008, CARRY_Z + 0.36);
      // vent grille in the spare bay under Fabrication
      if (s < 0) for (let i = 0; i < 7; i++) k.box('steelDark', CW, 0.05, 0.03, -COL_IN, ROW0 - 0.14 + i * 0.16, WALL_Z + 0.03, 0.5);
    }
    for (const s of slots) {
      k.box('steelDark', CW + 0.1, CH + 0.1, 0.05, s.x, s.y, WALL_Z + 0.03);
      k.box('rubber', CW + 0.02, CH + 0.02, 0.06, s.x, s.y, WALL_Z + 0.032);
    }
    k.box('steelDark', 9.74, 0.82, 0.6, 0, 5.16, WALL_Z - 0.1);
    k.box('orange', 9.74, 0.06, 0.66, 0, 4.74, WALL_Z - 0.1);
    k.box('glowSoft', GAP * 2 - 0.4, 0.03, 0.34, 0, 4.7, WALL_Z - 0.1);
    for (const s of [-1, 1]) k.box('glowSoft', 0.03, 3.3, 0.05, s * (GAP - 0.012), 2.8, WALL_Z - 0.1);
    this.group.add(k.build(mats, { name: 'tool-wall' }));

    // ---- status light beside every slot
    this.leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, CH - 0.12, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }), slots.length);
    const m = new THREE.Matrix4();
    slots.forEach((s, i) => {
      m.makeTranslation(s.x - CW / 2 - 0.085, s.y, WALL_Z + 0.06);
      this.leds.setMatrixAt(i, m);
      this.leds.setColorAt(i, new THREE.Color(0.04, 0.04, 0.05));
    });
    this.subject.add(this.leds);

    // ---- cartridges
    const body = new Kit();
    body.rbox('steelDark', CW, CH, CD, 0.035, 0, 0, 0);
    body.box('orange', 0.07, CH - 0.1, CD + 0.02, CW / 2 - 0.1, 0, 0);
    body.box('alu', 0.05, 0.05, 0.1, -CW / 2 + 0.1, CH / 2 - 0.09, CD / 2);
    body.box('alu', 0.05, 0.05, 0.1, -CW / 2 + 0.1, -CH / 2 + 0.09, CD / 2);
    const bodyGeo = { dark: null, orange: null, alu: null };
    const built = body.build(mats);
    for (const mesh of built.children) bodyGeo[mesh.name === 'steelDark' ? 'dark' : mesh.name] = mesh.geometry;
    const labelGeo = new THREE.PlaneGeometry(CW - 0.34, CH - 0.14);
    for (const s of slots) {
      const g = new THREE.Group();
      const add3 = (geo, mat) => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        g.add(mesh);
      };
      add3(bodyGeo.dark, mats.steelDark);
      add3(bodyGeo.orange, mats.orange);
      add3(bodyGeo.alu, mats.alu);
      s.labelMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
      const label = new THREE.Mesh(labelGeo, s.labelMat);
      label.position.set(-0.05, 0, CD / 2 + 0.004);
      g.add(label);
      g.visible = false;
      this.subject.add(g);
      s.obj = g;
      s.flash = -10;
      s.p = 0;
    }

    // ---- pickers
    this.pickers = [-1, 1].map((sx) => {
      const bar = new Kit();
      bar.box('alu', 0.09, 3.62, 0.09, 0, 2.81, 0);
      bar.rbox('black', 0.3, 0.2, 0.26, 0.03, 0, 4.62, 0);
      bar.box('black', 0.16, 0.06, 0.2, 0, 1.03, 0);
      bar.box('rubber', 0.03, 3.3, 0.03, 0.06, 2.8, -0.05);
      const barObj = bar.build(mats);
      barObj.position.set(sx * ((COL_IN + COL_OUT) / 2), 0, CARRY_Z + 0.1);
      const head = new Kit();
      head.rbox('black', 0.46, 0.2, 0.34, 0.03, 0, 0, -0.1);
      head.box('orange', 0.47, 0.04, 0.35, 0, 0.075, -0.1);
      for (const fx of [-0.3, 0.3]) head.box('steel', 0.04, 0.34, 0.2, fx, -0.24, -0.1);
      head.cyl('steel', 0.03, 0.3, 0, 0, 0.05, Math.PI / 2, 0, 0, 10);
      const headObj = head.build(mats);
      headObj.position.set(0, 2, 0);
      barObj.add(headObj);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.02), new THREE.MeshBasicMaterial());
      lamp.material.color.setRGB(1.6, 1.7, 2.0);
      lamp.position.set(0, 0.02, 0.075);
      headObj.add(lamp);
      this.subject.add(barObj);
      return { bar: barObj, head: headObj, hx: barObj.position.x, lamp };
    });

    // ---- signs (textures arrive once the fonts have loaded)
    this.signMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 0.54), this.signMat);
    sign.position.set(0, 5.2, WALL_Z + 0.21);
    this.group.add(sign);
    this.groupLabels = [
      [design.label, -COL_OUT, CW],
      [fabr.label, -COL_IN, CW],
      [tech.label, (COL_IN + COL_OUT) / 2, CW * 2 + 0.14],
    ].map(([text, x, w]) => {
      const mat = new THREE.MeshBasicMaterial({ color: 0x9aa0a6 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.2), mat);
      mesh.position.set(x, 1.21, WALL_Z + 0.03);
      this.group.add(mesh);
      return { text: text.toUpperCase(), mat, w };
    });

    this.buildPrinter();
  }

  buildPrinter() {
    const { mats } = this.ctx;
    const X = 3.25;
    const Z = 2.45;
    const top = 1.82; // bench top
    const k = new Kit();
    k.box('steelDark', 1.5, 0.06, 0.9, X, top - 0.03, Z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('steelDark', 0.06, top - 1.06, 0.06, X + sx * 0.68, (top + 0.94) / 2, Z + sz * 0.38);
    k.box('steelDark', 1.4, 0.04, 0.8, X, 1.3, Z);
    k.rbox('black', 0.5, 0.34, 0.5, 0.03, X - 0.4, 1.49, Z);
    // printer frame
    const px = X + 0.2;
    const s = 0.34;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) k.box('alu', 0.035, 0.78, 0.035, px + sx * s, top + 0.39, Z + sz * s);
      k.box('alu', 0.035, 0.035, s * 2, px + sx * s, top + 0.78, Z);
      k.box('alu', 0.035, 0.035, s * 2, px + sx * s, top + 0.02, Z);
    }
    for (const sz of [-1, 1]) k.box('alu', s * 2, 0.035, 0.035, px, top + 0.78, Z + sz * s);
    k.box('black', 0.56, 0.02, 0.56, px, top + 0.06, Z);
    k.cyl('black', 0.1, 0.05, px - 0.2, top + 0.83, Z - 0.34, Math.PI / 2, 0, 0, 20); // spool
    k.cyl('orange', 0.085, 0.04, px - 0.2, top + 0.83, Z - 0.34, Math.PI / 2, 0, 0, 20);
    this.group.add(k.build(mats, { name: 'printer' }));

    // the part: a knob with teeth, printed layer by layer
    const part = new Kit();
    part.cyl('x', 0.13, 0.26, 0, 0.13, 0, 0, 0, 0, 28);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      part.box('x', 0.06, 0.26, 0.04, Math.cos(a) * 0.14, 0.13, Math.sin(a) * 0.14, 0, -a, 0);
    }
    part.cyl('x', 0.07, 0.12, 0, 0.32, 0, 0, 0, 0, 20);
    part.cyl('x', 0.045, 0.1, 0, 0.42, 0, 0, 0, 0, 6);
    this.printFab = createFab({ band: 0.035, wobble: 0.001 });
    const mesh = new THREE.Mesh(part.geometry(), this.printFab.wrap(mats.white));
    mesh.customDepthMaterial = this.printFab.depthMaterial;
    mesh.castShadow = true;
    mesh.position.set(px, top + 0.07, Z);
    this.subject.add(mesh);
    this.printBase = top + 0.07;
    this.printPos = new THREE.Vector3(px, 0, Z);

    const gantry = new Kit();
    gantry.box('steel', s * 2, 0.03, 0.03, 0, 0.07, 0);
    this.gantry = gantry.build(mats);
    this.gantry.position.set(px, 0, Z);
    const hot = new Kit();
    hot.rbox('black', 0.09, 0.1, 0.09, 0.01, 0, 0.09, 0);
    hot.cyl('brass', 0.012, 0.04, 0, 0.02, 0, 0, 0, 0, 8, 0.004);
    this.hotend = hot.build(mats);
    this.gantry.add(this.hotend);
    this.subject.add(this.gantry);
  }

  onFonts() {
    for (const s of this.slots) {
      s.labelMat.map = labelTexture(s.text);
      s.labelMat.color.setScalar(0.16);
      s.labelMat.needsUpdate = true;
    }
    this.signMat.map = canvasTexture(2048, 128, (g, w, h) => {
      g.fillStyle = '#0a0c0e';
      g.fillRect(0, 0, w, h);
      g.textBaseline = 'middle';
      g.fillStyle = '#eef0f2';
      g.font = `800 76px ${FONT_DISPLAY}`;
      if ('fontStretch' in g) g.fontStretch = 'expanded';
      g.fillText('MECHATRONICS SYSTEMS ENGINEERING', 40, h / 2 + 4);
      const tw = g.measureText('MECHATRONICS SYSTEMS ENGINEERING').width;
      g.fillStyle = '#ff6a1f';
      g.fillRect(tw + 76, 30, 8, h - 60);
      g.fillStyle = 'rgba(238,240,242,0.72)';
      g.font = `500 40px ${FONT_MONO}`;
      g.fillText('SIMON FRASER UNIVERSITY', tw + 116, h / 2 + 4);
    });
    this.signMat.needsUpdate = true;
    for (const l of this.groupLabels) {
      l.mat.map = labelTexture(l.text, { w: Math.round(l.w * 300), h: 60, size: 30, mono: true, bar: false });
      l.mat.needsUpdate = true;
    }
  }

  shots() {
    return [
      ...this.entryShots(),
      { t: 0.2, p: [0.6, 3.0, 11.6], l: [-2.4, 2.9, WALL_Z], fov: 40, w: 9, wp: 11.6, cx: 0.65, hold: 0.5, dwell: 0.08 },
      { t: 0.37, p: [2.8, 2.7, 8.4], l: [-1.3, 2.8, WALL_Z], fov: 40, hold: 0.3 },
      { t: 0.58, p: [-0.2, 3.0, 11.4], l: [3.7, 2.9, WALL_Z], fov: 40, w: 9, wp: 11.6, cx: 0.65, hold: 0.5, dwell: 0.1 },
      { t: 0.76, p: [-0.9, 2.55, 5.6], l: [0.8, 2.6, WALL_Z], fov: 42, hold: 0.3, cx: null },
      this.exitShot(0.4),
    ];
  }

  light() {
    return { pos: [1.5, 10.4, 8.5], target: [0, 2.6, WALL_Z], intensity: 430, angle: 0.62, color: 0xfff1e0 };
  }

  update(t, dt, time) {
    const { ctx } = this;
    const active = [null, null];
    const pos = this._v;

    this.slots.forEach((s, i) => {
      const p = range(t, s.t0, s.t1);
      s.p = p;
      s.obj.visible = p > 0;
      if (p > 0) {
        const rise = ease.outCubic(range(p, 0, 0.2));
        const move = ease.inOutCubic(range(p, 0.16, 0.72));
        const push = ease.inCubic(range(p, 0.76, 0.98));
        s.obj.position.set(lerp(s.hx, s.x, move), lerp(lerp(0.62, 1.52, rise), s.y, move), lerp(CARRY_Z, SEAT_Z, push));
        if (p < 1) active[s.panel] = s;
      }
      this.cues.cross(`seat${i}`, p, 0.985, (dir) => {
        if (dir > 0) {
          s.flash = time;
          ctx.audio.play('lock', { gain: 0.8, rate: 1.15 + (i % 5) * 0.05 });
          ctx.rig.kick(0.07);
          pos.set(s.x, s.y, SEAT_Z + 0.2).add(this.origin);
          ctx.sparks.emit(pos, this._d.set(0, 0.2, 1), 8, { speed: 2.6, spread: 0.9, life: 0.5, floorY: 1.0 });
        }
      });
      this.cues.cross(`pick${i}`, p, 0.02, (dir) => {
        if (dir > 0) ctx.audio.play('tick', { gain: 0.8 });
      });
      const seated = range(p, 0.97, 1);
      const pulse = Math.exp(-Math.max(0, time - s.flash) * 5);
      s.labelMat.color.setScalar(lerp(0.16, 1.35, seated) + pulse * 2.2 * seated);
      _col.setRGB(0.04 + seated * (2.6 + pulse * 5), 0.04 + seated * (2.9 + pulse * 2), 0.05 + seated * 3.3);
      this.leds.setColorAt(i, _col);
    });
    this.leds.instanceColor.needsUpdate = true;

    // pickers chase whichever cartridge is in flight
    this.pickers.forEach((pk, a) => {
      const s = active[a];
      let tx = pk.hx;
      let ty = 1.95;
      let tz = 0;
      if (s && s.p > 0.1) {
        tx = s.obj.position.x;
        ty = s.obj.position.y + 0.36;
        tz = s.obj.position.z - CARRY_Z;
      }
      const kx = 1 - Math.exp(-16 * dt);
      const bx = pk.bar.position.x;
      const hy = pk.head.position.y;
      pk.bar.position.x += (tx - bx) * kx;
      pk.head.position.y += (ty - hy) * kx;
      pk.head.position.z += (tz - 0.1 - pk.head.position.z) * kx;
      const speed = (Math.abs(pk.bar.position.x - bx) + Math.abs(pk.head.position.y - hy)) / Math.max(dt, 1e-3);
      ctx.mix.servo += clamp(speed * 0.22);
      ctx.mix.servoPitch = 0.62;
      const busy = s ? 1 : 0.35;
      pk.lamp.material.color.setRGB(1.6 * busy, 1.7 * busy, 2.0 * busy);
    });

    // header sign strikes as the camera clears the gate
    const on = range(t, 0.0, 0.05);
    const flick = on < 1 ? (noise1(time * 28) > -0.1 ? 1 : 0.15) : 1;
    this.signMat.color.setScalar(on * flick * 1.5);

    // printer: one layer per scroll tick
    const pr = range(t, 0.06, 0.8);
    const y = this.printBase + pr * 0.47;
    this.printFab.uniforms.uFabY.value = pr >= 1 ? 1e4 : y;
    this.gantry.position.y = y;
    const live = pr > 0 && pr < 1;
    this.hotend.position.x = live ? Math.sin(time * 9) * 0.13 : 0;
    this.gantry.position.z = this.printPos.z + (live ? Math.sin(time * 2.3) * 0.1 : 0);
  }
}

const _col = new THREE.Color();
