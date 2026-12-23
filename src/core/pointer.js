import * as THREE from 'three';
import { CELL } from '../world/island.js';
import { MAT } from './materials.js';

const _o = new THREE.Vector3();

/** Tracks the pointer, works out what it is touching, and where it meets the ground. */
export class Pointer {
  constructor(ctx, world) {
    this.ctx = ctx;
    this.world = world;
    this.x = innerWidth / 2;
    this.y = innerHeight / 2;
    this.seen = false; // has the visitor moved a pointer yet?
    this.touch = matchMedia('(hover: none)').matches;
    this.overUi = false;
    this.hot = null;
    this.moved = 0;
    this.point = new THREE.Vector3();
    this.onGround = null;
    this.down = null;

    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      this.touch = false;
      this.move(e);
    });
    addEventListener('pointerdown', (e) => {
      this.touch = e.pointerType === 'touch';
      this.move(e);
      this.down = { x: e.clientX, y: e.clientY, at: performance.now(), ui: this.overUi };
    });
    addEventListener('pointerup', (e) => {
      const d = this.down;
      this.down = null;
      if (!d || d.ui || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9 || performance.now() - d.at > 600) return;
      this.move(e);
      this.cast();
      this.tap = true;
      this.click();
    });
    document.addEventListener('pointerleave', () => {
      this.away = true;
      this.set(null);
    });
  }
  move(e) {
    this.away = false;
    this.moved += Math.abs(e.clientX - this.x) + Math.abs(e.clientY - this.y);
    this.x = e.clientX;
    this.y = e.clientY;
    this.seen = true;
    this.overUi = !!e.target.closest?.('[data-ui]');
  }

  /** The pointer's ground position relative to an island. */
  local(isl) {
    if (!this.seen) return null;
    const p = isl.group.position;
    return { x: this.point.x - p.x, z: this.point.z - p.z };
  }

  /** Every frame: ground position and the nearest touchable thing under the pointer. */
  cast() {
    const { stage } = this.ctx;
    const d = stage.dir;
    stage.rayAt(this.x, this.y, _o);
    // walk down through the terrain steps until the ray meets a surface
    this.onGround = null;
    for (let h = 6; h >= 0; h--) {
      const y = h * CELL;
      const t = (y - _o.y) / d.y;
      const x = _o.x + d.x * t;
      const z = _o.z + d.z * t;
      const g = this.world.ground(x, z);
      if (h === 0) this.point.set(x, 0, z);
      if (g && Math.abs(g.h - y) < 0.3) {
        this.point.set(x, g.h, z);
        this.onGround = g;
        break;
      }
    }
    if (this.away || (this.overUi && !this.touch) || !this.seen) {
      this.set(null);
      return;
    }
    if (this.touch && !this.tap && !this.hot) return;
    let best = null;
    let bt = 1e9;
    for (const isl of this.world.islands) {
      if (!isl.near || !isl.ready()) continue;
      const p = isl.group.position;
      for (const h of isl.hots) {
        const t = slab(_o.x - p.x, _o.y, _o.z - p.z, d, h.min, h.max);
        if (t < bt) {
          bt = t;
          best = h;
        }
      }
    }
    const c = this.ctx.creatures?.hit(_o, d);
    if (c && c.t < bt + 0.4) best = c;
    this.set(best);
  }

  set(h) {
    if (h === this.hot) return;
    const old = this.hot;
    this.hot = h;
    if (old) {
      old.on = false;
      if (old.obj) swap(old.obj, false);
      old.onLeave?.();
    }
    if (h) {
      h.on = true;
      if (h.obj && !h.plain) swap(h.obj, true);
      this.ctx.onHover?.(h, old);
      h.onEnter?.();
    } else this.ctx.onHover?.(null, old);
    document.documentElement.classList.toggle('is-hot', !!h && !h.quiet);
  }

  click() {
    const h = this.hot;
    if (h) {
      h.onClick?.();
      this.ctx.onPick?.(h);
    } else if (this.onGround) this.ctx.onGround?.(this.onGround, this.point);
    if (this.touch) {
      // taps have no "leave", so let the highlight fade by itself
      clearTimeout(this.fade);
      this.fade = setTimeout(() => {
        this.tap = false;
        this.set(null);
      }, 1600);
    }
  }
}

function swap(obj, on) {
  obj.traverse((m) => {
    if (m.material === (on ? MAT.vox : MAT.hi)) m.material = on ? MAT.hi : MAT.vox;
  });
}

function slab(ox, oy, oz, d, a, b) {
  let t0 = 0;
  let t1 = 1e9;
  const o = [ox, oy, oz];
  const v = [d.x, d.y, d.z];
  for (let i = 0; i < 3; i++) {
    const q = 1 / v[i];
    let n = (a[i] - o[i]) * q;
    let f = (b[i] - o[i]) * q;
    if (n > f) [n, f] = [f, n];
    if (n > t0) t0 = n;
    if (f < t1) t1 = f;
    if (t0 > t1) return 1e9;
  }
  return t0;
}
