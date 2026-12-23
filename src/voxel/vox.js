import { hash } from '../core/utils.js';

/**
 * A tiny voxel modeller. Every object on the site is a `Vox`: a block of coloured cells
 * that gets meshed into quads with baked corner shading.
 *
 * A cell value packs colour (24 bits), glow (4 bits) and sway (3 bits). The top bit marks
 * the cell as filled, so an empty cell is simply 0.
 */
const FILLED = 0x80000000 | 0;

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
    this.d = null; // cells, x fastest, then y, then z
    this.x0 = this.y0 = this.z0 = 0;
    this.w = this.h = this.l = 0;
  }

  /** Make room for cells x..x1-1 and so on, always keeping one empty cell all round. */
  room(x, y, z, x1, y1, z1, slack = 0) {
    const { d, w, h, l, x0, y0, z0 } = this;
    if (d && x > x0 && y > y0 && z > z0 && x1 < x0 + w && y1 < y0 + h && z1 < z0 + l) return this;
    let [a, b, c, a1, b1, c1] = [x - 1, y - 1, z - 1, x1 + 1, y1 + 1, z1 + 1];
    if (d) {
      // grow in the direction it is heading
      a = a < x0 ? a - slack : x0;
      b = b < y0 ? b - slack : y0;
      c = c < z0 ? c - slack : z0;
      a1 = a1 > x0 + w ? a1 + slack : x0 + w;
      b1 = b1 > y0 + h ? b1 + slack : y0 + h;
      c1 = c1 > z0 + l ? c1 + slack : z0 + l;
    }
    const W = a1 - a;
    const H = b1 - b;
    const out = new Int32Array(W * H * (c1 - c));
    if (d)
      for (let k = 0; k < l; k++)
        for (let j = 0; j < h; j++) {
          const p = (k * h + j) * w;
          out.set(d.subarray(p, p + w), ((k + z0 - c) * H + j + y0 - b) * W + x0 - a);
        }
    this.d = out;
    this.x0 = a;
    this.y0 = b;
    this.z0 = c;
    this.w = W;
    this.h = H;
    this.l = c1 - c;
    return this;
  }
  /** Store an already picked value. */
  raw(x, y, z, v) {
    let i = x - this.x0;
    let j = y - this.y0;
    let k = z - this.z0;
    if (i < 1 || j < 1 || k < 1 || i > this.w - 2 || j > this.h - 2 || k > this.l - 2) {
      this.room(x, y, z, x + 1, y + 1, z + 1, 3); // with some to spare, more cells tend to follow
      i = x - this.x0;
      j = y - this.y0;
      k = z - this.z0;
    }
    this.d[(k * this.h + j) * this.w + i] = v | FILLED;
  }
  set(x, y, z, c) {
    const v = typeof c === 'number' ? c : pick(c, x, y, z);
    if (v !== null && v !== undefined) this.raw(x, y, z, v);
    return this;
  }
  at(x, y, z) {
    const i = x - this.x0;
    const j = y - this.y0;
    const k = z - this.z0;
    if (i < 0 || j < 0 || k < 0 || i >= this.w || j >= this.h || k >= this.l) return 0;
    return this.d[(k * this.h + j) * this.w + i];
  }
  get(x, y, z) {
    const v = this.at(x, y, z);
    return v ? v & 0x7fffffff : undefined;
  }
  has(x, y, z) {
    return !!this.at(x, y, z);
  }
  del(x, y, z) {
    if (this.has(x, y, z)) this.d[((z - this.z0) * this.h + y - this.y0) * this.w + x - this.x0] = 0;
    return this;
  }
  each(fn) {
    const { d, w, h, l, x0, y0, z0 } = this;
    for (let k = 0, p = 0; k < l; k++)
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++, p++) if (d[p]) fn(i + x0, j + y0, k + z0, d[p] & 0x7fffffff);
    return this;
  }
  /** Fill cells y0..y1-1 of one column inside the current room, colour to be decided when meshing. */
  pillar(x, z, y0, y1) {
    let p = ((z - this.z0) * this.h + y0 - this.y0) * this.w + x - this.x0;
    for (let y = y0; y < y1; y++, p += this.w) this.d[p] = FILLED;
  }
  /** Solid box from a corner. */
  box(x, y, z, w, h, d, c) {
    if (w <= 0 || h <= 0 || d <= 0) return this;
    // callers may use half cells here; the grid takes whole ones, as it always has
    const whole = Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z);
    if (whole) this.room(x, y, z, x + Math.ceil(w), y + Math.ceil(h), z + Math.ceil(d));
    if (whole && typeof c === 'number') {
      const n = Math.ceil(w);
      for (let k = 0; k < d; k++)
        for (let j = 0; j < h; j++) {
          const p = ((z + k - this.z0) * this.h + y + j - this.y0) * this.w + x - this.x0;
          this.d.fill(c | FILLED, p, p + n);
        }
      return this;
    }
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
    const x0 = Math.floor(cx - rx);
    const y0 = Math.floor(cy - ry);
    const z0 = Math.floor(cz - rz);
    this.room(x0, y0, z0, Math.floor(cx + rx) + 1, Math.floor(cy + ry) + 1, Math.floor(cz + rz) + 1);
    for (let k = z0; k <= cz + rz; k++)
      for (let j = y0; j <= cy + ry; j++)
        for (let i = x0; i <= cx + rx; i++) {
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
    const { x0, y0, z0, w, h, l } = other;
    if (other.d) this.room(x0 + dx + 1, y0 + dy + 1, z0 + dz + 1, x0 + dx + w - 1, y0 + dy + h - 1, z0 + dz + l - 1);
    other.each((x, y, z, c) => this.raw(x + dx, y + dy, z + dz, c));
    return this;
  }
  /** Quarter turns about Y, counter-clockwise seen from above. */
  rot(n = 1) {
    n = ((n % 4) + 4) % 4;
    if (!n) return this;
    const X = (x, z) => (n === 1 ? z : n === 2 ? -x - 1 : -z - 1);
    const Z = (x, z) => (n === 1 ? -x - 1 : n === 2 ? -z - 1 : x);
    const { x0, y0, z0, w, h, l } = this;
    const x1 = x0 + w - 2;
    const z1 = z0 + l - 2;
    const a = [X(x0 + 1, z0 + 1), X(x1, z1)];
    const b = [Z(x0 + 1, z0 + 1), Z(x1, z1)];
    const out = new Vox().room(Math.min(...a), y0 + 1, Math.min(...b), Math.max(...a) + 1, y0 + h - 1, Math.max(...b) + 1);
    this.each((x, y, z, c) => out.raw(X(x, z), y, Z(x, z), c));
    return out;
  }
  /** Mirror across x (cells -1 and 0 swap). */
  flip() {
    const { x0, y0, z0, w, h, l } = this;
    const out = new Vox().room(1 - x0 - w, y0 + 1, z0 + 1, -x0 - 1, y0 + h - 1, z0 + l - 1);
    this.each((x, y, z, c) => out.raw(-x - 1, y, z, c));
    return out;
  }
  /** Recolour every cell; return null to remove it. fn sees the model as it was before. */
  paint(fn) {
    const { d, w, h, l, x0, y0, z0 } = this;
    const out = new Int32Array(d.length);
    for (let k = 0, p = 0; k < l; k++)
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++, p++) {
          if (!d[p]) continue;
          const v = fn(i + x0, j + y0, k + z0, d[p] & 0x7fffffff);
          if (v !== null && v !== undefined) out[p] = v | FILLED;
        }
    this.d = out;
    return this;
  }
}

// ---- meshing ---------------------------------------------------------------------------

/** Vertex positions are whole numbers of 1/UNIT world units, so they fit in 16 bits. */
export const UNIT = 1024;

// normal, u axis, v axis with u x v = normal. The first three are the only faces the
// fixed camera (and the sun) can ever see on unrotated geometry: top, front, left.
const FACES = [
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
];
// for each face, which side of the cell its four corners are on: x, y, z bits per corner
const SIDES = FACES.map(({ n, u, v }) =>
  [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [0, 1, 2].map((q) => Math.max(0, n[q]) + u[q] * a + v[q] * b))
);

// Corners get darker the more blocks surround them: towards a deeper, more saturated version
// of the same colour, never to grey. Colours are stored so that the shader only has to
// multiply them by the light: the 2.4th root of how much light they reflect.
const AO = [0.46275, 0.65882, 0.83922, 1];
const ROOT = AO.map((k) =>
  [0.72, 0.9].map((deep) =>
    Uint8Array.from({ length: 256 }, (_, i) => {
      const c = i / 255;
      return Math.round(255 * ((1 - k) * c ** 3.1 * deep + k * c ** 2.2) ** (1 / 2.4));
    })
  )
);

/**
 * Turns models into packed vertices, 12 bytes each:
 *   x y z   int16, 1/UNIT world units
 *   id      uint16: object number (12 bits) and glow (4 bits)
 *   r g b   uint8, see ROOT
 *   bits    uint8: face (3 bits), sway (3 bits, from bit 5)
 * and into a second, much smaller set for shadows, 8 bytes each: x y z id, without colour,
 * where all blocks that share a plane are joined into large rectangles.
 * Buffers are reused, since the result is copied to the graphics card straight away.
 */
export class Mesher {
  constructor() {
    this.n = 0;
    this.m = 0;
    this.u = new Uint32Array(12 << 15);
    this.w = new Uint32Array(8 << 13);
  }
  reset() {
    this.n = this.m = 0; // quads so far, shadow quads so far
    this.job = {}; // identifies this use of the buffer
    return this;
  }
  /** The packed vertices so far. */
  get bytes() {
    return this.u.subarray(0, this.n * 12);
  }
  get shell() {
    return this.w.subarray(0, this.m * 8);
  }

  /**
   * Mesh a Vox as object `id`.
   *  s       size of one cell in world units
   *  iso     only emit faces the fixed camera can see (still props)
   *  jitter  per-cell brightness variation, 0..1
   *  ao      corner shading
   *  cells   optional [x0, x1, z0, z1]: only this part of the model
   *  walls   with cells: only the faces hidden against the parts next to it
   *  color   optional (x, y, z) => value, asked only for cells that show
   *  casts   does it throw a shadow
   *  raw     keep the colours as they are, for parts that ignore the light
   */
  add(vox, id, { x = 0, y = 0, z = 0, s = 0.125, iso = true, jitter = 0.05, ao = true, cells, walls = false, color, casts = true, raw = false } = {}) {
    const { d, w, h, l, x0, y0, z0 } = vox;
    if (!d) return;
    const faces = iso ? 3 : 6;
    const W = w;
    const L = w * h;
    const i0 = cells ? Math.max(0, cells[0] - x0) : 0;
    const i1 = cells ? Math.min(w, cells[1] - x0) : w;
    const k0 = cells ? Math.max(0, cells[2] - z0) : 0;
    const k1 = cells ? Math.min(l, cells[3] - z0) : l;
    const wallI = cells ? cells[0] - x0 : -1;
    const wallK = cells ? cells[3] - 1 - z0 : -1;
    // cell edges in packed units
    const X = edges(x, x0, w, s, _X);
    const Y = edges(y, y0, h, s, _Y);
    const Z = edges(z, z0, l, s, _Z);
    for (let k = k0; k < k1; k++)
      for (let j = 0; j < h; j++)
        for (let i = i0, p = k * L + j * W + i0; i < i1; i++, p++) {
          let c = d[p];
          if (!c || (walls && i !== wallI && k !== wallK)) continue;
          let r = -1;
          let g = 0;
          let b = 0;
          let glow = 0;
          for (let f = 0; f < faces; f++) {
            const q = f === 0 ? p + W : f === 1 ? p + L : f === 2 ? p - 1 : f === 3 ? p + 1 : f === 4 ? p - L : p - W;
            if (walls ? !d[q] || !((f === 2 && i === wallI) || (f === 1 && k === wallK)) : d[q]) continue;
            if (r < 0) {
              if (color) c = color(i + x0, j + y0, k + z0);
              const shade = jitter ? 1 + (hash(i + x0, j + y0, k + z0) - 0.5) * 2 * jitter : 1;
              r = Math.min(255, ((c >> 16) & 255) * shade) | 0;
              g = Math.min(255, ((c >> 8) & 255) * shade) | 0;
              b = Math.min(255, (c & 255) * shade) | 0;
              glow = (c >> 24) & 15;
            }
            // how many of the cells around each corner are filled
            let o0 = 3;
            let o1 = 3;
            let o2 = 3;
            let o3 = 3;
            if (ao && glow < 8) {
              const U = f === 0 || f === 2 ? L : f === 1 || f === 5 ? 1 : W;
              const V = f === 0 || f === 4 ? 1 : f === 1 || f === 2 ? W : L;
              const u0 = d[q - U] >>> 31;
              const u1 = d[q + U] >>> 31;
              const v0 = d[q - V] >>> 31;
              const v1 = d[q + V] >>> 31;
              o0 = u0 & v0 ? 0 : 3 - u0 - v0 - (d[q - U - V] >>> 31);
              o1 = u1 & v0 ? 0 : 3 - u1 - v0 - (d[q + U - V] >>> 31);
              o2 = u1 & v1 ? 0 : 3 - u1 - v1 - (d[q + U + V] >>> 31);
              o3 = u0 & v1 ? 0 : 3 - u0 - v1 - (d[q - U + V] >>> 31);
            }
            if ((this.n + 1) * 12 > this.u.length) this.u = grown(this.u);
            const u = this.u;
            const side = SIDES[f];
            const tag = (id | (glow << 12)) << 16;
            const bits = (f | (((c >> 28) & 7) << 5)) << 24;
            // split the quad along whichever diagonal shades evenly
            const turn = o0 + o2 < o1 + o3 ? 1 : 0;
            let at = this.n++ * 12;
            for (let t = 0; t < 4; t++) {
              const m = (t + turn) & 3;
              const v = side[m];
              const o = ROOT[m === 0 ? o0 : m === 1 ? o1 : m === 2 ? o2 : o3];
              u[at++] = (X[i + v[0]] & 0xffff) | (Y[j + v[1]] << 16);
              u[at++] = (Z[k + v[2]] & 0xffff) | tag;
              u[at++] = bits | (raw ? r | (g << 8) | (b << 16) : o[0][r] | (o[0][g] << 8) | (o[1][b] << 16));
            }
          }
        }
    if (casts && !walls)
      for (let f = 0; f < faces; f++) this.join(d, id, f, W, L, i0, i1, 0, h, k0, k1);
  }

  /** The shadow version of one side of a model: rows of open faces, joined where they line up. */
  join(d, id, f, W, L, i0, i1, j0, j1, k0, k1) {
    const X = _X;
    const Y = _Y;
    const Z = _Z;
    // step through slices (s), rows (r) and along each row (a)
    const top = f === 0 || f === 5;
    const front = f === 1 || f === 4;
    const [s0, s1, sp] = top ? [j0, j1, W] : front ? [k0, k1, L] : [i0, i1, 1];
    const [r0, r1, rp] = top ? [k0, k1, L] : [j0, j1, W];
    const [a0, a1, ap] = top || front ? [i0, i1, 1] : [k0, k1, L];
    const out = f === 0 || f === 1 || f === 3 ? sp : -sp;
    const far = out > 0 ? 1 : 0;
    const flip = f === 0 || f === 3 || f === 4;
    const put = (s, r, r2, a, b) => {
      if ((this.m + 1) * 8 > this.w.length) this.w = grown(this.w);
      const w = this.w;
      let at = this.m++ * 8;
      for (let t = 0; t < 4; t++) {
        const q = flip ? 3 - t : t;
        const A = q === 1 || q === 2 ? b : a;
        const R = q > 1 ? r2 : r;
        const S = s + far;
        const x = top || front ? X[A] : X[S];
        const y = top ? Y[S] : Y[R];
        const z = top ? Z[R] : front ? Z[S] : Z[A];
        w[at++] = (x & 0xffff) | (y << 16);
        w[at++] = (z & 0xffff) | (id << 16);
      }
    };
    const end = _E; // where the open rectangle starting here ends
    const row = _R; // which row it began on
    const met = _M; // the last row it was seen on
    for (let s = s0; s < s1; s++) {
      let any = false;
      for (let r = r0; r <= r1; r++) {
        if (r < r1) {
          let p = s * sp + r * rp + a0 * ap;
          let from = -1;
          for (let a = a0; a <= a1; a++, p += ap) {
            if (a < a1 && d[p] && !d[p + out]) {
              if (from < 0) from = a;
            } else if (from >= 0) {
              if (end[from] !== a) {
                if (end[from]) put(s, row[from], r, from, end[from]);
                end[from] = a;
                row[from] = r;
              }
              met[from] = r;
              any = true;
              from = -1;
            }
          }
        }
        if (!any) continue;
        any = false;
        for (let a = a0; a < a1; a++)
          if (end[a]) {
            if (met[a] === r && r < r1) any = true;
            else {
              put(s, row[a], r, a, end[a]);
              end[a] = 0;
            }
          }
      }
    }
  }

  /** Repeat quads that are already in the buffer as another object. */
  copy(from, count, from2, count2, id) {
    while ((this.n + count) * 12 > this.u.length) this.u = grown(this.u);
    while ((this.m + count2) * 8 > this.w.length) this.w = grown(this.w);
    const { u, w } = this;
    let at = this.n * 12;
    u.copyWithin(at, from * 12, (from + count) * 12);
    for (let i = at + 1; i < at + count * 12; i += 3) u[i] = (u[i] & 0xf000ffff) | (id << 16);
    this.n += count;
    at = this.m * 8;
    w.copyWithin(at, from2 * 8, (from2 + count2) * 8);
    for (let i = at + 1; i < at + count2 * 8; i += 2) w[i] = (w[i] & 0xffff) | (id << 16);
    this.m += count2;
  }
}
const grown = (a) => {
  const b = new Uint32Array(a.length * 2);
  b.set(a);
  return b;
};
const _E = new Int32Array(256);
const _R = new Int32Array(256);
const _M = new Int32Array(256);
let _X = new Int32Array(256);
let _Y = new Int32Array(256);
let _Z = new Int32Array(256);
function edges(at, from, n, s, out) {
  if (out.length <= n) out = new Int32Array(n + 1);
  for (let i = 0; i <= n; i++) out[i] = Math.round((at + (from + i) * s) * UNIT);
  return out;
}

/** A model ready to be meshed once and used by any number of parts. `at` is the pivot in cells. */
export class Shape {
  constructor(vox, { s = 0.125, at = [0, 0, 0], iso = false, jitter = 0.04, ao = true, raw = false } = {}) {
    this.vox = vox;
    this.o = { x: -at[0] * s, y: -at[1] * s, z: -at[2] * s, s, iso, jitter, ao, raw };
    this.owner = null;
  }
  /** Add this model to a buffer as object `id`, copying it if that buffer already holds one. */
  mesh(mesher, id, casts) {
    if (this.owner === mesher.job && this.casts === casts) mesher.copy(this.from, this.count, this.from2, this.count2, id);
    else {
      this.owner = mesher.job;
      this.casts = casts;
      this.from = mesher.n;
      this.from2 = mesher.m;
      mesher.add(this.vox, id, { ...this.o, casts });
      this.count = mesher.n - this.from;
      this.count2 = mesher.m - this.from2;
    }
  }
}
