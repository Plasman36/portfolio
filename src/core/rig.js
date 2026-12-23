import * as THREE from 'three';
import { clamp, lerp, ease, noise1, DEG } from './utils.js';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _fwd = new THREE.Vector3();

// share of each move that is spread evenly over the whole segment: the slow drift inside a dwell
const DRIFT = 0.1;

function hermite(out, p0, m0, p1, m1, dt, x) {
  const x2 = x * x;
  const x3 = x2 * x;
  const h00 = 2 * x3 - 3 * x2 + 1;
  const h10 = x3 - 2 * x2 + x;
  const h01 = -2 * x3 + 3 * x2;
  const h11 = x3 - x2;
  out.set(
    h00 * p0.x + h10 * dt * m0.x + h01 * p1.x + h11 * dt * m1.x,
    h00 * p0.y + h10 * dt * m0.y + h01 * p1.y + h11 * dt * m1.y,
    h00 * p0.z + h10 * dt * m0.z + h01 * p1.z + h11 * dt * m1.z
  );
  return out;
}

/**
 * Camera on rails. Stations contribute keyframes ("shots") in their own local
 * space; the rig stitches them into one path over the line position u and adds
 * the human touches: damping, pointer parallax, breathing, impact shake.
 */
export class Rig {
  constructor(camera) {
    this.camera = camera;
    this.keys = [];
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.fov = 40;
    this._tp = new THREE.Vector3();
    this._tl = new THREE.Vector3();
    this.trauma = 0;
    this.px = 0;
    this.py = 0;
    this.kinetic = 0;
    this.ready = false;
  }

  /**
   * shots: [{ t, p:[x,y,z], l:[x,y,z], fov, w, hold, dwell }] in station-local coordinates.
   * dwell: the camera settles on this framing from t - dwell to t + dwell (with a slow
   * drift), so the copy beside it is never read against a pan.
   */
  addShots(index, origin, shots) {
    for (const s of shots) {
      this.keys.push({
        u: index + s.t,
        rawPos: new THREE.Vector3(...s.p).add(origin),
        pos: new THREE.Vector3(),
        rawLook: new THREE.Vector3(...s.l).add(origin),
        look: new THREE.Vector3(),
        // where the subject sits across the line (station-local x); null = a transit shot, leave it alone
        cx: s.cx === undefined ? 0 : s.cx,
        ox: origin.x,
        fov: s.fov ?? 40,
        w: s.w ?? 0,
        // the same fit for a tall (phone) frame, where a tighter or looser crop often reads better
        wp: s.wp ?? null,
        hold: s.hold ?? 0.45,
        dwell: s.dwell ?? 0,
        mp: new THREE.Vector3(),
        ml: new THREE.Vector3(),
      });
    }
  }

  /** Sort keys, fit them to the viewport aspect and precompute tangents. */
  finalize(aspect) {
    const k = this.keys;
    k.sort((a, b) => a.u - b.u);
    // Tall screens get a wider lens so subjects still fit without backing into a wall.
    const tall = clamp((1 - aspect) / 0.5);
    for (const key of k) {
      key.f = Math.min(66, key.fov * (1 + 0.5 * tall));
      key.pos.copy(key.rawPos);
      key.look.copy(key.rawLook);
      if (tall > 0 && key.cx !== null) {
        // Desktop shots park the subject beside the copy. On a tall screen the copy sits
        // at the bottom instead, so aim at the subject and tip down to lift it clear.
        const dist = key.rawPos.distanceTo(key.rawLook);
        key.look.x = lerp(key.rawLook.x, key.ox + key.cx, tall);
        key.pos.x = lerp(key.rawPos.x, key.ox + key.cx + (key.rawPos.x - key.ox - key.cx) * 0.55, tall);
        key.look.y -= tall * dist * 0.1;
      }
      if (key.w > 0) {
        // Pull the camera back until `w` metres fit across the frame at the look target.
        const d = key.pos.distanceTo(key.look);
        const fit = key.wp === null ? key.w : lerp(key.w, key.wp, tall);
        const need = fit / (2 * Math.tan((key.f * DEG) / 2) * aspect);
        if (need > d) {
          _a.subVectors(key.pos, key.look);
          key.pos.copy(key.look).addScaledVector(_a, need / d);
        }
      }
    }
    const n = k.length;
    for (let i = 0; i < n; i++) {
      const p = k[Math.max(0, i - 1)];
      const q = k[Math.min(n - 1, i + 1)];
      const span = Math.max(1e-4, q.u - p.u);
      k[i].mp.subVectors(q.pos, p.pos).divideScalar(span);
      k[i].ml.subVectors(q.look, p.look).divideScalar(span);
    }
    this.ready = true;
  }

  sample(u, outPos, outLook) {
    const k = this.keys;
    const n = k.length;
    if (u <= k[0].u) {
      outPos.copy(k[0].pos);
      outLook.copy(k[0].look);
      return k[0].f;
    }
    if (u >= k[n - 1].u) {
      outPos.copy(k[n - 1].pos);
      outLook.copy(k[n - 1].look);
      return k[n - 1].f;
    }
    let i = 0;
    while (i < n - 2 && u >= k[i + 1].u) i++;
    const a = k[i];
    const b = k[i + 1];
    const dt = b.u - a.u;
    const lin = (u - a.u) / dt;
    const da = Math.min(a.dwell, dt * 0.4);
    const db = Math.min(b.dwell, dt * 0.4);
    let x = clamp((u - a.u - da) / (dt - da - db));
    x = lerp(x, ease.smooth(x), b.hold);
    x = lerp(x, lin, DRIFT);
    hermite(outPos, a.pos, a.mp, b.pos, b.mp, dt, x);
    hermite(outLook, a.look, a.ml, b.look, b.ml, dt, x);
    return lerp(a.f, b.f, ease.smooth(x));
  }

  kick(amount = 0.4) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(u, dt, time, { velocity = 0, pointer = null, immediate = false, calm = false } = {}) {
    if (!this.ready) return;
    const fov = this.sample(u, this._tp, this._tl);
    const k = immediate ? 1 : 1 - Math.exp(-5.2 * dt);
    this.pos.lerp(this._tp, k);
    this.look.lerp(this._tl, k);
    this.fov = lerp(this.fov, fov, k);

    const speed = Math.min(3, Math.abs(velocity));
    this.kinetic = lerp(this.kinetic, clamp(speed / 2.2), 1 - Math.exp(-6 * dt));

    this.trauma = Math.max(0, this.trauma - dt * 1.9);

    const cam = this.camera;
    cam.position.copy(this.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(this.look);

    if (!calm) {
      // Pointer parallax: a small orbit around the subject.
      if (pointer) {
        this.px = lerp(this.px, pointer.x, 1 - Math.exp(-3 * dt));
        this.py = lerp(this.py, pointer.y, 1 - Math.exp(-3 * dt));
      }
      const dist = this.pos.distanceTo(this.look);
      const amp = Math.min(0.55, dist * 0.035);
      cam.updateMatrixWorld();
      cam.matrixWorld.extractBasis(_right, _up, _fwd);
      const bx = noise1(time * 0.23) * 0.035 + this.px * amp;
      const by = noise1(time * 0.19 + 40) * 0.03 + this.py * amp * 0.6;
      cam.position.addScaledVector(_right, bx).addScaledVector(_up, by);

      if (this.trauma > 0.001) {
        const s = this.trauma * this.trauma;
        cam.position.x += noise1(time * 38) * 0.11 * s;
        cam.position.y += noise1(time * 41 + 9) * 0.11 * s;
      }
      cam.lookAt(this.look);
      cam.rotation.z += noise1(time * 0.13 + 7) * 0.004 + (this.trauma > 0 ? noise1(time * 33) * 0.012 * this.trauma : 0);
    }

    const f = this.fov + this.kinetic * 7;
    if (Math.abs(cam.fov - f) > 0.01) {
      cam.fov = f;
      cam.updateProjectionMatrix();
    }
  }
}
