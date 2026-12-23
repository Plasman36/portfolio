import * as THREE from 'three';
import { Vox } from '../voxel/vox.js';
import { arrow, shade } from '../voxel/kit.js';
import { damp } from '../core/utils.js';

const W = 5.2;
const H = 3.9;

/** Picture boards on a turntable. The front one is readable, the rest wait behind it. */
export class Carousel {
  constructor(isl, x, z, items) {
    this.isl = isl;
    this.items = items;
    this.i = 0;
    this.pos = 0;
    this.wait = 6;
    this.group = new THREE.Group();
    isl.stand(this.group, x, z, { pop: 0.5 });
    this.x = x;
    this.z = z;
    const y0 = this.group.position.y;

    const frame = new Vox();
    const fw = 46;
    const fh = 36;
    frame.box(-fw / 2, 0, 0, fw, fh, 3, (a, b, c) => {
      const e = a < -fw / 2 + 2 || a >= fw / 2 - 2 || b < 2 || b >= fh - 2;
      if (e) return (a + b) % 9 === 0 ? 0xe9eef2 : 0xffffff;
      return c < 2 ? 0x2a3350 : null;
    });
    for (const a of [-fw / 2, fw / 2 - 2]) for (const b of [0, fh - 2]) frame.box(a, b, 3, 2, 2, 1, 0xffc93c);
    const plane = new THREE.PlaneGeometry(W, H);
    const geo = isl.mesh(frame, { s: 0.125, at: [0, 0, 1.5], jitter: 0.015 }).geometry;
    this.cards = items.map((it, k) => {
      const g = new THREE.Group();
      const f = isl.mesh(geo);
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
      m.color.set(0x9fd8e8);
      const p = new THREE.Mesh(plane, m);
      p.position.set(0, fh * 0.0625, 0.1);
      g.add(f, p);
      g.userData.pic = m;
      this.group.add(g);
      return g;
    });

    // turntable
    const base = new Vox();
    base.cyl('y', 0, 0, 0, 2, 22, (a, b, c) => ((a + c) & 7) < 4 ? 0xe2a75e : 0xd5964c);
    base.cyl('y', 0, 0, 2, 1, 20, 0xf0bd77);
    const bm = isl.mesh(base, { s: 0.16, at: [0, 0, 0] });
    bm.scale.z = 0.72;
    bm.position.y = 0;
    this.group.add(bm);
    this.base = bm;

    // block buttons
    const key = new Vox();
    key.box(-6, 0, -5, 12, 4, 10, (a, b) => (b < 1 ? 0xc78c12 : 0xffc93c));
    key.cut(-6, 0, -5, 1, 4, 1).cut(5, 0, -5, 1, 4, 1).cut(-6, 0, 4, 1, 4, 1).cut(5, 0, 4, 1, 4, 1);
    for (const side of [-1, 1]) {
      const g = new THREE.Group();
      const k = isl.mesh(key, { s: 0.125, jitter: 0.02 });
      const a = isl.mesh(arrow(0x232c47, 1), { s: 0.12, at: [0.5, 3.5, 0] });
      a.rotation.x = -Math.PI / 2;
      a.rotation.z = side < 0 ? Math.PI : 0;
      a.position.y = 0.5;
      g.add(k, a);
      const bx = x + side * 3.0;
      const bz = z + 3.1;
      isl.stand(g, bx, bz, { pop: 0.8 + side * 0.05 });
      const h = isl.hot({
        obj: g,
        box: [bx, g.position.y, bz, 1.6, 0.8, 1.4],
        label: side < 0 ? 'Previous photo' : 'Next photo',
        grow: 0.1,
        lift: 0.06,
        onClick: () => {
          h.k.kick(-9);
          this.turn(side);
        },
      });
    }

    this.hot = isl.hot({
      obj: this.group,
      box: [x, y0 + 0.4, z + 0.6, W + 0.6, 4.2, 1.6],
      label: () => this.items[this.i].caption,
      grow: 0.025,
      lift: 0.1,
      onClick: () => this.turn(1),
    });
    this.lay(1);
    isl.tick((dt) => this.update(dt));
  }

  setPicture(i, tex) {
    const m = this.cards[i].userData.pic;
    m.map = tex;
    m.color.set(0xffffff);
    m.needsUpdate = true;
  }

  turn(d) {
    const n = this.items.length;
    this.i = (this.i + d + n) % n;
    this.pos += d;
    this.wait = 9;
    this.isl.ctx.audio?.whoosh(0.35);
    this.onTurn?.(this.items[this.i]);
  }

  update(dt) {
    if (this.hot.on) this.wait = Math.max(this.wait, 2.5);
    this.wait -= dt;
    if (this.wait < 0 && !this.isl.ctx.reduced && this.isl.ready()) {
      this.i = (this.i + 1) % this.items.length;
      this.pos += 1;
      this.wait = 6;
    }
    this.now = damp(this.now ?? this.pos, this.pos, 6, dt);
    this.lay();
  }

  lay() {
    const n = this.cards.length;
    const now = this.now ?? 0;
    this.base.rotation.y = -now * ((Math.PI * 2) / n);
    this.cards.forEach((c, k) => {
      let d = (((k - now) % n) + n) % n;
      if (d > n / 2) d -= n;
      const a = Math.abs(d);
      const side = Math.sign(d) * (a < 1 ? a : 1 + (a - 1) * 0.12);
      const s = a < 1 ? 1 - a * 0.26 : Math.max(0.001, 0.74 * (1 - (a - 1) * 1.25));
      c.visible = s > 0.05;
      c.position.set(side * 2.75, 0.5 + a * 0.05, 1.5 - Math.min(a, 1.6) * 1.9);
      c.rotation.set(-0.42, -side * 0.42, 0);
      c.scale.setScalar(s);
    });
  }
}
