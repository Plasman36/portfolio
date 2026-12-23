import * as THREE from 'three';
import { hash } from '../core/utils.js';

/**
 * A tiny voxel modeller. Every object on the site is a `Vox`: a sparse grid of
 * coloured cells that gets meshed into quads with baked corner shading.
 *
 * A cell value packs colour (24 bits), glow (4 bits) and sway (3 bits).
 */
const OFF = 512;
const SZ = 1024;
const key = (x, y, z) => x + OFF + (y + OFF) * SZ + (z + OFF) * SZ * SZ;

/** Self-lit cell: lamps, lava, LEDs. n is 1..15. */
export const glow = (c, n = 15) => (c & 0x70ffffff) | (n << 24);
/** Cell that moves in the wind. n is 1..7. */
export const sway = (c, n = 3) => (c & 0x0fffffff) | (n << 28);

const pick = (c, x, y, z) => {
  if (typeof c === 'function') c = c(x, y, z); // may itself hand back a palette
  if (Array.isArray(c)) return c[(hash(x, y, z) * c.length) | 0];
  return c;
};

export class Vox {
  constructor() {
    this.m = new Map();
  }
  set(x, y, z, c) {
    const v = pick(c, x, y, z);
    if (v === null || v === undefined) return this;
    this.m.set(key(x, y, z), v);
    return this;
  }
  get(x, y, z) {
    return this.m.get(key(x, y, z));
  }
  has(x, y, z) {
    return this.m.has(key(x, y, z));
  }
  del(x, y, z) {
    this.m.delete(key(x, y, z));
    return this;
  }
  each(fn) {
    for (const [k, c] of this.m) {
      const z = Math.floor(k / (SZ * SZ));
      const y = Math.floor((k - z * SZ * SZ) / SZ);
      fn((k % SZ) - OFF, y - OFF, z - OFF, c);
    }
    return this;
  }
  /** Solid box from a corner. */
  box(x, y, z, w, h, d, c) {
    for (let k = 0; k < d; k++)
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, z + k, c);
    return this;
  }
  cut(x, y, z, w, h, d) {
    for (let k = 0; k < d; k++)
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.del(x + i, y + j, z + k);
    return this;
  }
  /** Ellipsoid around a centre. */
  ball(cx, cy, cz, rx, ry, rz, c) {
    for (let k = Math.floor(cz - rz); k <= cz + rz; k++)
      for (let j = Math.floor(cy - ry); j <= cy + ry; j++)
        for (let i = Math.floor(cx - rx); i <= cx + rx; i++) {
          const a = (i + 0.5 - cx) / rx;
          const b = (j + 0.5 - cy) / ry;
          const e = (k + 0.5 - cz) / rz;
          if (a * a + b * b + e * e <= 1) this.set(i, j, k, c);
        }
    return this;
  }
  /** Cylinder. axis 'x' | 'y' | 'z', centre (a, b) on the other two axes, optional inner radius. */
  cyl(axis, a, b, from, len, r, c, inner = 0) {
    for (let i = Math.floor(a - r); i <= a + r; i++)
      for (let j = Math.floor(b - r); j <= b + r; j++) {
        const q = Math.hypot(i + 0.5 - a, j + 0.5 - b);
        if (q > r || q < inner) continue;
        for (let k = from; k < from + len; k++) {
          if (axis === 'y') this.set(i, k, j, c);
          else if (axis === 'x') this.set(k, i, j, c);
          else this.set(i, j, k, c);
        }
      }
    return this;
  }
  line(x0, y0, z0, x1, y1, z1, c, w = 1) {
    const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), 1));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = Math.round(x0 + (x1 - x0) * t);
      const y = Math.round(y0 + (y1 - y0) * t);
      const z = Math.round(z0 + (z1 - z0) * t);
      if (w === 1) this.set(x, y, z, c);
      else this.box(x, y, z, w, w, w, c);
    }
    return this;
  }
  add(other, dx = 0, dy = 0, dz = 0) {
    other.each((x, y, z, c) => this.m.set(key(x + dx, y + dy, z + dz), c));
    return this;
  }
  /** Quarter turns about Y, counter-clockwise seen from above. */
  rot(n = 1) {
    n = ((n % 4) + 4) % 4;
    if (!n) return this;
    const out = new Vox();
    this.each((x, y, z, c) => {
      let a = x;
      let b = z;
      for (let i = 0; i < n; i++) [a, b] = [b, -a - 1];
      out.m.set(key(a, y, b), c);
    });
    return out;
  }
  /** Mirror across x (cells -1 and 0 swap). */
  flip() {
    const out = new Vox();
    this.each((x, y, z, c) => out.m.set(key(-x - 1, y, z), c));
    return out;
  }
  paint(fn) {
    const out = new Vox();
    this.each((x, y, z, c) => {
      const v = fn(x, y, z, c);
      if (v !== null && v !== undefined) out.m.set(key(x, y, z), v);
    });
    this.m = out.m;
    return this;
  }
  bounds() {
    const b = { x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9 };
    this.each((x, y, z) => {
      b.x0 = Math.min(b.x0, x);
      b.y0 = Math.min(b.y0, y);
      b.z0 = Math.min(b.z0, z);
      b.x1 = Math.max(b.x1, x + 1);
      b.y1 = Math.max(b.y1, y + 1);
      b.z1 = Math.max(b.z1, z + 1);
    });
    return b;
  }
  clone() {
    const v = new Vox();
    v.m = new Map(this.m);
    return v;
  }
}

// normal, u axis, v axis with u x v = normal. The first three are the only faces the
// fixed camera can ever see on unrotated geometry (top, front, left).
const FACES = [
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
];
const CORNERS = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
const AO = [118, 168, 214, 255];

/** Growable quad buffer. One of these becomes one draw call. */
export class Geo {
  constructor(quads = 512) {
    this.n = 0;
    this.alloc(quads);
  }
  alloc(q) {
    const old = this.n ? this : null;
    const pos = new Float32Array(q * 12);
    const nrm = new Int8Array(q * 16);
    const col = new Uint8Array(q * 16);
    const fx = new Uint8Array(q * 16);
    const flip = new Uint8Array(q);
    if (old) {
      pos.set(this.pos.subarray(0, this.n * 12));
      nrm.set(this.nrm.subarray(0, this.n * 16));
      col.set(this.col.subarray(0, this.n * 16));
      fx.set(this.fx.subarray(0, this.n * 16));
      flip.set(this.flip.subarray(0, this.n));
    }
    Object.assign(this, { pos, nrm, col, fx, flip, cap: q });
  }
  /**
   * Mesh a Vox into this buffer.
   *  s      size of one cell in world units
   *  iso    only emit faces the fixed camera can see (static props)
   *  jitter per-cell brightness variation, 0..1
   *  only   optional filter: only mesh cells where only(x, y, z) is true
   *  wall   optional: treat a neighbour as empty (used between terrain chunks)
   */
  add(vox, { x = 0, y = 0, z = 0, s = 0.125, iso = true, jitter = 0.05, only, wall, ao = true } = {}) {
    const faces = iso ? 3 : 6;
    const m = vox.m;
    vox.each((i, j, k, c) => {
      if (only && !only(i, j, k)) return;
      let shade = 0;
      for (let f = 0; f < faces; f++) {
        const F = FACES[f];
        const a = i + F.n[0];
        const b = j + F.n[1];
        const d = k + F.n[2];
        if (m.has(key(a, b, d)) && !(wall && wall(i, j, k, a, b, d))) continue;
        if (!shade) shade = 1 + (hash(i, j, k) - 0.5) * 2 * jitter;
        if (this.n >= this.cap) this.alloc(this.cap * 2);
        const q = this.n++;
        const r = Math.min(255, ((c >> 16) & 255) * shade);
        const g = Math.min(255, ((c >> 8) & 255) * shade);
        const bl = Math.min(255, (c & 255) * shade);
        const gl = ((c >> 24) & 15) * 17;
        const sw = ((c >> 28) & 7) * 36;
        const occ = [3, 3, 3, 3];
        for (let t = 0; t < 4; t++) {
          const cu = CORNERS[t][0];
          const cv = CORNERS[t][1];
          if (ao) {
            const su = cu ? 1 : -1;
            const sv = cv ? 1 : -1;
            const s1 = m.has(key(a + F.u[0] * su, b + F.u[1] * su, d + F.u[2] * su)) ? 1 : 0;
            const s2 = m.has(key(a + F.v[0] * sv, b + F.v[1] * sv, d + F.v[2] * sv)) ? 1 : 0;
            const s3 = m.has(
              key(
                a + F.u[0] * su + F.v[0] * sv,
                b + F.u[1] * su + F.v[1] * sv,
                d + F.u[2] * su + F.v[2] * sv
              )
            )
              ? 1
              : 0;
            occ[t] = s1 && s2 ? 0 : 3 - s1 - s2 - s3;
          }
          const p = q * 12 + t * 3;
          this.pos[p] = x + (i + Math.max(0, F.n[0]) + F.u[0] * cu + F.v[0] * cv) * s;
          this.pos[p + 1] = y + (j + Math.max(0, F.n[1]) + F.u[1] * cu + F.v[1] * cv) * s;
          this.pos[p + 2] = z + (k + Math.max(0, F.n[2]) + F.u[2] * cu + F.v[2] * cv) * s;
          const e = q * 16 + t * 4;
          this.nrm[e] = F.n[0] * 127;
          this.nrm[e + 1] = F.n[1] * 127;
          this.nrm[e + 2] = F.n[2] * 127;
          this.col[e] = r;
          this.col[e + 1] = g;
          this.col[e + 2] = bl;
          this.col[e + 3] = gl;
          this.fx[e] = AO[occ[t]];
          this.fx[e + 1] = sw;
        }
        this.flip[q] = occ[0] + occ[2] < occ[1] + occ[3] ? 1 : 0;
      }
    });
    return this;
  }
  build() {
    const n = this.n;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 12), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, n * 16), 4, true));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col.slice(0, n * 16), 4, true));
    g.setAttribute('aFx', new THREE.BufferAttribute(this.fx.slice(0, n * 16), 4, true));
    const idx = n * 4 > 65535 ? new Uint32Array(n * 6) : new Uint16Array(n * 6);
    for (let q = 0; q < n; q++) {
      const v = q * 4;
      const o = q * 6;
      if (this.flip[q]) idx.set([v + 1, v + 2, v + 3, v + 1, v + 3, v], o);
      else idx.set([v, v + 1, v + 2, v, v + 2, v + 3], o);
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** Geometry for a stand-alone part (all six faces, so it can turn). `at` is the pivot in cells. */
export function voxGeometry(vox, { s = 0.125, at = [0, 0, 0], iso = false, jitter = 0.04, ao = true } = {}) {
  return new Geo(256)
    .add(vox, { x: -at[0] * s, y: -at[1] * s, z: -at[2] * s, s, iso, jitter, ao })
    .build();
}
