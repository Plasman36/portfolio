import * as THREE from 'three';
import { Kit } from './kit.js';
import { LINE, stationZ } from './hall.js';
import { DECK } from './line.js';
import { canvasTexture, FONT_DISPLAY, FONT_MONO } from './materials.js';
import { Cues } from '../core/utils.js';
import { STATIONS } from '../content.js';

/**
 * Base class for a work cell on the line. A station owns a deck, a subject
 * that assembles as its local progress t goes 0..1, a handful of camera
 * shots and a key-light rig. Everything in update() must be a pure function
 * of t (plus free-running loops), so scrubbing backwards just works.
 */
export class Station {
  constructor(ctx, index) {
    this.ctx = ctx;
    this.index = index;
    this.info = STATIONS[index];
    this.origin = new THREE.Vector3(0, 0, stationZ(index));
    this.group = new THREE.Group();
    this.group.name = `station-${this.info.id}`;
    this.group.position.copy(this.origin);
    // `subject` holds everything that only needs to exist while the camera is near.
    this.subject = new THREE.Group();
    this.subject.name = 'subject';
    this.group.add(this.subject);
    this.cues = new Cues();
    this.active = true;
  }

  /** Camera keyframes in station-local space. Override. */
  shots() {
    return [
      { t: 0.1, p: [5, 3.4, 11], l: [0, 2, 0], fov: 38 },
      { t: 0.5, p: [-6, 3, 8], l: [0, 2, 0], fov: 38 },
      { t: 0.92, p: [0, 2.4, 2], l: [0, 1.8, -12], fov: 46 },
    ];
  }

  /** Two keys that carry the camera through the gate upstream of this station. */
  entryShots() {
    const prev = STATIONS[this.index - 1];
    return [
      { t: -0.17 / prev.len, p: [0, 2.35, 29.5], l: [0, 2.05, 12], fov: 52, hold: 0, cx: null },
      { t: 0.2 / this.info.len, p: [0, 2.25, 18.6], l: [0, 2.3, 0], fov: 50, hold: 0, cx: null },
    ];
  }

  /** The key that lines the camera up with the belt on the way out. `screens` of scroll are left after it. */
  exitShot(screens = 0.42, y = 2.6) {
    return { t: 1 - screens / this.info.len, p: [0, y, -12], l: [0, 2.05, -30], fov: 50, hold: 0.2, cx: null };
  }

  /** Key light rig in station-local space. */
  light() {
    return { pos: [5, 10, 6.5], target: [0, 1.4, 0], intensity: 420, angle: 0.62, color: 0xfff1e0 };
  }

  setActive(v) {
    if (v === this.active) return;
    this.active = v;
    this.subject.visible = v;
    if (v) this.cues.reset();
  }

  // eslint-disable-next-line no-unused-vars
  update(t, dt, time) {}

  /** World-space point from station-local coordinates. */
  world(x, y, z, out = new THREE.Vector3()) {
    return out.set(x, y, z).add(this.origin);
  }

  /** The raised work deck every station stands on, with hazard edging, ports and steps. */
  buildDeck({ w = DECK.w, d = DECK.d, rear = true } = {}) {
    const { mats } = this.ctx;
    const h = DECK.h;
    const k = new Kit();
    k.box('steelDark', w - 0.16, h - 0.14, d - 0.16, 0, (h - 0.14) / 2 + 0.06, 0);
    k.box('black', w - 0.4, 0.06, d - 0.4, 0, 0.03, 0);
    k.add('tread', new THREE.BoxGeometry(w, 0.07, d), 0, h - 0.035, 0);
    for (const sz of [-1, 1]) k.box('hazard', w + 0.02, 0.14, 0.03, 0, h - 0.15, sz * (d / 2 + 0.005));
    for (const sx of [-1, 1]) k.box('hazard', 0.03, 0.14, d + 0.02, sx * (w / 2 + 0.005), h - 0.15, 0);
    // belt ports
    for (const sz of rear ? [-1, 1] : [1]) {
      k.box('steelDark', 2.3, 0.5, 0.7, 0, h + 0.25 - 0.3, sz * (d / 2 + 0.3));
      k.box('black', 1.7, 0.42, 0.74, 0, LINE.beltY + 0.2, sz * (d / 2 + 0.3));
      k.box('steel', 2.34, 0.03, 0.74, 0, h + 0.215, sz * (d / 2 + 0.3));
    }
    // steps on the right side
    for (let i = 0; i < 4; i++) {
      k.box('steelDark', 0.3, 0.04, 1.3, w / 2 + 0.16 + i * 0.3, h - 0.22 - i * 0.24, d / 2 - 1.4);
    }
    for (const dz of [-0.68, 0.68]) {
      k.tube('steel', 0.022, [w / 2 + 0.1, h + 0.9, d / 2 - 1.4 + dz], [w / 2 + 1.25, 0.95, d / 2 - 1.4 + dz], 6);
      k.cyl('steel', 0.022, 0.92, w / 2 + 0.1, h + 0.45, d / 2 - 1.4 + dz, 0, 0, 0, 6);
      k.cyl('steel', 0.022, 0.95, w / 2 + 1.25, 0.475, d / 2 - 1.4 + dz, 0, 0, 0, 6);
    }
    // corner bollards
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        k.cyl('grey', 0.07, 0.9, sx * (w / 2 + 0.5), 0.45, sz * (d / 2 + 0.5), 0, 0, 0, 10);
        k.cyl('black', 0.075, 0.12, sx * (w / 2 + 0.5), 0.72, sz * (d / 2 + 0.5), 0, 0, 0, 10);
      }
    }
    const deck = k.build(mats, { name: 'deck' });
    this.group.add(deck);
    this.deckW = w;
    this.deckD = d;
    return deck;
  }

  /** Painted floor marking in front of the deck: station number and name. Needs fonts. */
  addFloorMark() {
    const n = String(this.index).padStart(2, '0');
    const name = this.info.sign;
    const tex = canvasTexture(1024, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = 'rgba(228,232,236,0.86)';
      g.textBaseline = 'alphabetic';
      g.font = `900 400px ${FONT_DISPLAY}`;
      if ('fontStretch' in g) g.fontStretch = 'expanded';
      g.fillText(n, 10, 370);
      const nw = g.measureText(n).width;
      g.font = `600 44px ${FONT_MONO}`;
      g.fillStyle = 'rgba(255,106,31,0.95)';
      g.fillText('STATION', nw + 50, 150);
      g.fillStyle = 'rgba(228,232,236,0.8)';
      g.font = `800 64px ${FONT_DISPLAY}`;
      let size = 64;
      while (g.measureText(name).width > w - nw - 70 && size > 30) {
        size -= 4;
        g.font = `800 ${size}px ${FONT_DISPLAY}`;
      }
      g.fillText(name, nw + 50, 230);
      g.fillStyle = 'rgba(255,106,31,0.9)';
      g.fillRect(nw + 50, 262, 260, 10);
      // wear: scrape paint off in streaks
      g.globalCompositeOperation = 'destination-out';
      let s = 7;
      const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 520; i++) {
        g.fillStyle = `rgba(0,0,0,${0.25 + r() * 0.5})`;
        g.fillRect(r() * w, r() * h, 6 + r() * 60, 1 + r() * 2.5);
      }
    });
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      roughness: 0.75,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      depthWrite: false,
    });
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(7, 3.5), mat);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(-6.4, 0.006, this.deckD / 2 + 4.6);
    mark.receiveShadow = true;
    this.group.add(mark);
  }
}
