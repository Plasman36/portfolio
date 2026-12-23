import * as THREE from 'three';
import { Kit } from './kit.js';
import { LINE, stationZ } from './hall.js';
import { canvasTexture, FONT_DISPLAY, FONT_MONO } from './materials.js';
import { rng, clamp } from '../core/utils.js';
import { STATIONS } from '../content.js';

export const DECK = { w: 9.4, d: 8, h: 1.0 };
export const GATE = { halfW: 1.75, top: 3.95, len: 7, wall: 0.45 };
export const gateZ = (k) => stationZ(k) - LINE.spacing / 2;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** The spine of the factory: belt runs between stations, gate tunnels, totes riding the belt. */
export class Line {
  constructor({ mats, tex }) {
    this.group = new THREE.Group();
    this.group.name = 'line';
    this.tex = tex;
    this.dist = 0;
    const { beltY, beltW } = LINE;
    const half = DECK.d / 2;

    // ---- belt segments
    this.segments = [];
    for (let k = -1; k < LINE.count; k++) {
      const zA = k < 0 ? LINE.zStart : stationZ(k) - half;
      const zB = k === LINE.count - 1 ? LINE.zEnd + 8 : stationZ(k + 1) + half;
      this.segments.push({ zA, zB, len: zA - zB });
    }

    const frame = new Kit();
    for (const seg of this.segments) {
      const zc = (seg.zA + seg.zB) / 2;
      const geo = new THREE.BoxGeometry(beltW, 0.05, seg.len);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (seg.len / 3));
      const belt = new THREE.Mesh(geo, mats.belt);
      belt.position.set(0, beltY - 0.025, zc);
      belt.receiveShadow = true;
      this.group.add(belt);

      for (const sx of [-1, 1]) {
        frame.box('alu', 0.07, 0.22, seg.len, sx * (beltW / 2 + 0.045), beltY - 0.05, zc);
        frame.box('steelDark', 0.03, 0.34, seg.len, sx * (beltW / 2 + 0.09), beltY - 0.33, zc);
        frame.cyl('steel', 0.022, seg.len, sx * (beltW / 2 + 0.1), beltY + 0.2, zc, Math.PI / 2, 0, 0, 6);
      }
      frame.box('black', beltW, 0.2, seg.len, 0, beltY - 0.17, zc);
      for (let z = seg.zA - 1.2; z > seg.zB + 0.6; z -= 2.4) {
        for (const sx of [-1, 1]) {
          frame.box('steelDark', 0.07, beltY - 0.3, 0.07, sx * (beltW / 2 + 0.02), (beltY - 0.3) / 2, z);
          frame.box('steelDark', 0.2, 0.02, 0.2, sx * (beltW / 2 + 0.02), 0.01, z);
          frame.cyl('steel', 0.014, 0.26, sx * (beltW / 2 + 0.1), beltY + 0.07, z, 0, 0, 0, 5);
        }
        frame.box('steelDark', beltW, 0.05, 0.05, 0, 0.3, z);
      }
      for (let z = seg.zA - 0.5; z > seg.zB; z -= 1.0) {
        frame.cyl('steel', 0.045, beltW + 0.04, 0, beltY - 0.3, z, 0, 0, Math.PI / 2, 8);
      }
    }

    // ---- gate tunnels
    const ringCount = 7;
    this.gates = [];
    const ringGeo = new THREE.BoxGeometry(1, 1, 1);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const rings = new THREE.InstancedMesh(ringGeo, ringMat, (LINE.count - 1) * ringCount * 3);
    let ri = 0;
    for (let k = 0; k < LINE.count - 1; k++) {
      const z = gateZ(k);
      const { halfW, top, len, wall } = GATE;
      const oy = top + wall;
      for (const sx of [-1, 1]) {
        frame.box('steelDark', wall, oy, len, sx * (halfW + wall / 2), oy / 2, z);
        frame.box('orange', 0.1, oy + 0.1, 0.14, sx * (halfW + wall - 0.03), (oy + 0.1) / 2, z + len / 2 + 0.02);
        frame.box('orange', 0.1, oy + 0.1, 0.14, sx * (halfW + wall - 0.03), (oy + 0.1) / 2, z - len / 2 - 0.02);
        // louvres and bolt rows on the outer skin
        for (let i = 0; i < 5; i++) frame.box('black', 0.03, 0.08, len * 0.5, sx * (halfW + wall + 0.012), 1.5 + i * 0.22, z);
        frame.box('hazard', 0.02, 0.5, len, sx * (halfW + wall + 0.005), 0.25, z);
      }
      frame.box('steelDark', (halfW + wall) * 2, wall, len, 0, top + wall / 2, z);
      frame.box('orange', (halfW + wall) * 2, 0.1, 0.14, 0, oy + 0.02, z + len / 2 + 0.02);
      frame.box('orange', (halfW + wall) * 2, 0.1, 0.14, 0, oy + 0.02, z - len / 2 - 0.02);
      // roof plant
      frame.box('black', 1.6, 0.5, 2.2, -0.6, oy + 0.25, z - 0.8);
      frame.cyl('alu', 0.22, 2.4, 1.2, oy + 0.24, z, Math.PI / 2, 0, 0, 12);
      // inner ribs
      const gate = { z, first: ri, ribs: [] };
      for (let r = 0; r < ringCount; r++) {
        const rz = z + len / 2 - 0.5 - r * ((len - 1) / (ringCount - 1));
        for (const sx of [-1, 1]) frame.box('black', 0.1, top, 0.16, sx * (halfW - 0.05), top / 2, rz);
        frame.box('black', halfW * 2, 0.1, 0.16, 0, top - 0.05, rz);
        setInst(rings, ri++, -halfW + 0.12, (top + 0.4) / 2 + 0.2, rz, 0.045, top - 1.0, 0.05);
        setInst(rings, ri++, halfW - 0.12, (top + 0.4) / 2 + 0.2, rz, 0.045, top - 1.0, 0.05);
        setInst(rings, ri++, 0, top - 0.12, rz, halfW * 2 - 0.5, 0.045, 0.05);
        gate.ribs.push(rz);
      }
      this.gates.push(gate);
    }
    for (let i = 0; i < ri; i++) rings.setColorAt(i, _c.setRGB(0.6, 0.11, 0.012));
    rings.instanceColor.needsUpdate = true;
    rings.name = 'gate-rings';
    this.rings = rings;
    this.ringCount = ringCount;
    this.group.add(rings);
    this.group.add(frame.build(mats, { cast: true, receive: true, name: 'line-frame' }));

    // ---- totes riding the belt
    const perSeg = 5;
    this.perSeg = perSeg;
    const toteGeo = new Kit()
      .rbox('x', 0.78, 0.42, 0.58, 0.04, 0, 0.21, 0)
      .box('x', 0.84, 0.05, 0.64, 0, 0.4, 0)
      .geometry();
    const toteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.05 });
    const totes = new THREE.InstancedMesh(toteGeo, toteMat, this.segments.length * perSeg);
    totes.castShadow = true;
    totes.receiveShadow = true;
    const rand = rng(77);
    this.toteData = [];
    const tints = [0x2a2f35, 0x3b4148, 0x15181b, 0x2a2f35, 0xe4551a, 0x9da3a9];
    for (let i = 0; i < totes.count; i++) {
      this.toteData.push({ phase: rand(), yaw: (rand() - 0.5) * 0.25, x: (rand() - 0.5) * 0.3 });
      totes.setColorAt(i, _c.setHex(tints[(rand() * tints.length) | 0]));
    }
    totes.instanceColor.needsUpdate = true;
    totes.name = 'totes';
    this.totes = totes;
    this.group.add(totes);

    this.speed = 0.5;
  }

  /** Signs need the web fonts, so they are added once those have loaded. */
  addSigns() {
    this.signs = [];
    for (let k = 0; k < LINE.count - 1; k++) {
      const next = STATIONS[k + 1];
      const tex = canvasTexture(1024, 256, (g, w, h) => {
        g.fillStyle = '#0a0c0e';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,255,255,0.16)';
        g.lineWidth = 3;
        g.strokeRect(10, 10, w - 20, h - 20);
        g.fillStyle = '#ff6a1f';
        g.fillRect(34, 40, 14, h - 80);
        g.fillStyle = '#f2f4f6';
        g.textBaseline = 'middle';
        g.font = `800 132px ${FONT_DISPLAY}`;
        if ('fontStretch' in g) g.fontStretch = 'expanded';
        g.letterSpacing = '2px';
        let text = next.sign;
        let size = 132;
        while (g.measureText(text).width > w - 300 && size > 60) {
          size -= 6;
          g.font = `800 ${size}px ${FONT_DISPLAY}`;
        }
        g.fillText(text, 240, h / 2 + 6);
        g.font = `500 46px ${FONT_MONO}`;
        g.fillStyle = '#ff6a1f';
        g.fillText(String(k + 1).padStart(2, '0'), 78, h / 2 - 34);
        g.fillStyle = 'rgba(242,244,246,0.55)';
        g.font = `500 26px ${FONT_MONO}`;
        g.fillText('STN', 78, h / 2 + 30);
      });
      const mat = new THREE.MeshBasicMaterial({ map: tex });
      mat.color.setRGB(1.5, 1.5, 1.5);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), mat);
      sign.position.set(0, GATE.top + GATE.wall + 0.85, gateZ(k) + GATE.len / 2 + 0.08);
      this.group.add(sign);
      // The last cell before this gate is see-through, so its sign stays dark until the camera turns to it.
      if (STATIONS[k].lateSign) this.signs.push({ mat, z: sign.position.z, level: -1 });
      const back = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.3, 0.14), this.group.getObjectByName('line-frame').children[0].material);
      back.position.copy(sign.position);
      back.position.z -= 0.08;
      this.group.add(back);
    }
  }

  update(dt, time, velocity, camZ) {
    // Belt speed breathes with the scroll: it is the line you are driving.
    const target = 0.55 + clamp(Math.abs(velocity), 0, 3) * 2.6;
    this.speed += (target - this.speed) * Math.min(1, dt * 3);
    this.dist += this.speed * dt;
    this.tex.belt.offset.y = (this.dist / 3) % 1;

    const totes = this.totes;
    const { perSeg } = this;
    let i = 0;
    for (const seg of this.segments) {
      for (let j = 0; j < perSeg; j++, i++) {
        const d = this.toteData[i];
        const along = (((d.phase + j / perSeg) * seg.len + this.dist) % seg.len + seg.len) % seg.len;
        const z = seg.zA - along;
        // shrink into the hoods at both ends instead of popping
        const edge = Math.min(along, seg.len - along);
        const s = clamp(edge / 0.7);
        _q.setFromEuler(_e.set(0, d.yaw, 0));
        _m.compose(_p.set(d.x, LINE.beltY, z), _q, _s.set(s, s, s));
        totes.setMatrixAt(i, _m);
      }
    }
    totes.instanceMatrix.needsUpdate = true;

    // A late sign powers up over a couple of metres of camera travel. It is a function of
    // position, not time, so it stutters as you move and holds still when you stop.
    for (const s of this.signs || []) {
      const d = camZ - s.z;
      const on = clamp((27.3 - d) / 2);
      const level = on <= 0 ? 0.07 : on >= 1 ? 1 : Math.sin(d * 13) > 0 ? 0.25 + on * 0.75 : 0.16;
      if (level !== s.level) {
        s.level = level;
        s.mat.color.setRGB(1.5 * level, 1.5 * level, 1.5 * level);
      }
    }

    // Gate rings chase down the tunnel nearest to the camera.
    for (const gate of this.gates) {
      const near = Math.abs(camZ - gate.z) < 40;
      if (!near && gate.idle) continue;
      gate.idle = !near;
      for (let r = 0; r < this.ringCount; r++) {
        const ph = (time * 1.6 - r * 0.16) % 1;
        const pulse = near ? Math.pow(Math.max(0, 1 - ((ph + 1) % 1) * 2.2), 2) : 0;
        const inside = clamp(1 - Math.abs(camZ - gate.z) / 9);
        const level = 0.1 + pulse * 0.9 + inside * 0.5;
        _c.setRGB(6.5 * level, 1.15 * level, 0.13 * level);
        const base = gate.first + r * 3;
        this.rings.setColorAt(base, _c);
        this.rings.setColorAt(base + 1, _c);
        this.rings.setColorAt(base + 2, _c);
      }
      this.rings.instanceColor.needsUpdate = true;
    }
  }
}

function setInst(mesh, i, x, y, z, sx, sy, sz) {
  _q.identity();
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  mesh.setMatrixAt(i, _m);
}
