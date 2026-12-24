import * as THREE from '../core/three.js';
import { Shape, Vox } from '../voxel/vox.js';
import { Batch, Part, Picture } from '../core/batch.js';
import { Liquid } from '../core/liquid.js';
import { Spring, clamp, ease, hash, noise, rng } from '../core/utils.js';
import { CELL, N, NONE, at, col, row, under } from './grid.js';
import { Walk } from './walk.js';

const PER = 10; // cells across a chunk
const CHUNK = PER * CELL; // chunk width in world units

const NEXT = [1, -1, N, -N];

// Each island keeps its own random numbers: add new names at the end.
const SEED = ['home', 'ascension', 'hand', 'duck', 'disc', 'skills', 'experience', 'contact', 'projects'];

/** Distance from a point to a polyline [[x, z], ...]. */
export function polyDist(pts, x, z) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Ragged-edged blob, handy for coastlines. 0 at the centre, 1 on the rim. */
export const blob = (x, z, cx, cz, rx, rz, rough = 0.12, seed = 0, pow = 2.6) =>
  Math.pow(Math.pow(Math.abs((x - cx) / rx), pow) + Math.pow(Math.abs((z - cz) / rz), pow), 1 / pow) +
  (noise(x * 0.55, z * 0.55, seed) - 0.5) * rough * 2;

/**
 * One floating island. Terrain and still props are baked into chunks a few units wide, so
 * every chunk can fly on its own. What it is made of is only turned into triangles by
 * `raise`, which works in small steps and can wait until the island is needed.
 */
export class Island {
  constructor(ctx, id, index) {
    this.ctx = ctx;
    this.id = id;
    this.index = index;
    this.group = new THREE.Group();
    this.chunks = new Map();
    this.hots = [];
    this.ticks = [];
    this.solids = [];
    this.boards = {};
    this.pops = [];
    this.props = [];
    this.state = 'down';
    this.t = 0;
    this.R = rng(SEED.indexOf(id) * 997 + 13); // by name, so moving an island does not rearrange it
    this.cells = null;
    this.pool = null;
    this.built = false;
    this.moving = false;
  }

  // ---- terrain ---------------------------------------------------------------

  /** Describe the ground. It is only worked out once something asks about it. */
  land(spec) {
    this.spec = spec;
    return this;
  }
  survey() {
    const { x0, x1, z0, z1, mask, height = () => 0, water = () => false } = this.spec;
    this.taken(0, 0); // text boards need level ground
    const H = (this.H = new Int8Array(N * N).fill(NONE)); // surface height of each cell
    const wet = (this.wet = new Uint8Array(N * N));
    const cells = (this.cells = []); // the cells that have ground
    for (let k = Math.floor(z0 / CELL); k < Math.ceil(z1 / CELL); k++)
      for (let i = Math.floor(x0 / CELL); i < Math.ceil(x1 / CELL); i++) {
        const x = (i + 0.5) * CELL;
        const z = (k + 0.5) * CELL;
        const board = this.taken(x, z, 0.4);
        if (!board && !mask(x, z)) continue;
        const q = at(i, k);
        if (board) H[q] = 0;
        else if (water(x, z)) {
          wet[q] = 1;
          H[q] = -2;
        } else H[q] = Math.round(height(x, z));
        cells.push(q);
      }
    // the stepping stones always lead onto solid ground
    if (this.index) this.grow(...this.def.entry, 1.7);
    this.grow(...this.def.exit, 1.7);
  }

  /** Steps from every listed cell to the nearest cell where edge() holds, 255 if beyond max. */
  flood(cells, edge, max = 12) {
    const dist = new Uint8Array(N * N).fill(255);
    const inside = new Uint8Array(N * N);
    for (const q of cells) inside[q] = 1;
    let front = [];
    for (const q of cells)
      if (NEXT.some((n) => !inside[q + n] && edge(q + n))) {
        dist[q] = 0;
        front.push(q);
      }
    for (let d = 1; d <= max && front.length; d++) {
      const next = [];
      for (const q of front)
        for (const n of NEXT)
          if (inside[q + n] && dist[q + n] === 255) {
            dist[q + n] = d;
            next.push(q + n);
          }
      front = next;
    }
    return dist;
  }

  /** The solid ground. Colours are worked out later, and only for blocks that show. */
  terrain() {
    const { H, wet, cells, spec } = this;
    const { top, soil, depth, lip = 0.3 } = spec;
    // distance to the rim decides how deep the rock hangs
    const rim = this.flood(cells, (q) => H[q] === NONE, 8);
    const low = new Int16Array(cells.length);
    let [i0, i1, k0, k1, y0, y1] = [99, -99, 99, -99, 99, -99];
    cells.forEach((q, n) => {
      const i = col(q);
      const k = row(q);
      const h = H[q];
      const r = rim[q] === 255 ? 8 : rim[q];
      const x = (i + 0.5) * CELL;
      const z = (k + 0.5) * CELL;
      const d = depth
        ? depth(x, z, r)
        : 7 + Math.min(r, 6) * 0.9 + Math.floor(noise(x * 0.7, z * 0.7, 5) * 7) + (hash(i, k, 3) > 0.86 ? 3 : 0);
      low[n] = h - Math.max(3, Math.round(d));
      i0 = Math.min(i0, i);
      i1 = Math.max(i1, i + 1);
      k0 = Math.min(k0, k);
      k1 = Math.max(k1, k + 1);
      y0 = Math.min(y0, low[n]);
      y1 = Math.max(y1, h);
    });
    const vox = new Vox().room(i0, y0, k0, i1, y1, k1);
    cells.forEach((q, n) => vox.pillar(col(q), row(q), low[n], H[q]));
    const color = (i, j, k) => {
      const q = at(i, k);
      const h = H[q];
      const x = (i + 0.5) * CELL;
      const z = (k + 0.5) * CELL;
      const d = h - 1 - j;
      return d === 0 || (d === 1 && !wet[q] && hash(i, k, 9) < lip) ? top(x, z, h, !!wet[q]) : soil(x, j * CELL, z, d, i, j, k);
    };
    return { vox, color };
  }

  /** Is this spot under one of the island's text boards (or within m of one)? */
  taken(x, z, m = 0) {
    this.flat ??= Object.values(this.def.pins ?? {}).filter((p) => p.d && !this.ctx.stage.portrait);
    return this.flat.some((p) => x > p.x - m && x < p.x + p.w + m && z > p.z - m && z < p.z + p.d + m);
  }

  /** Surface height at a local point, or null over empty air. */
  heightAt(x, z) {
    if (!this.cells) this.survey();
    const q = under(x, z);
    if (q < 0) return null;
    const d = this.decks?.get(q);
    if (d !== undefined && this.state !== 'down') return d;
    const h = this.H[q];
    if (h === NONE) return null;
    return this.wet[q] ? -0.2 : h * CELL;
  }
  /** Surface height for something of radius r about to be put here. Off the edge, the land grows to carry it. */
  floor(x, z, r) {
    const h = this.heightAt(x, z);
    let gaps = 0;
    if (h !== null && r) for (let a = 0; a < 6.2; a += 0.785) gaps += this.heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r) === null;
    if (h === null || gaps > 1) this.grow(x, z, Math.max(r, 0.6) + 0.3);
    return this.heightAt(x, z);
  }
  /** Add level ground within r of a spot and join it to the island. */
  grow(x, z, r) {
    const { H, wet } = this;
    const [dx, dz] = [-x / Math.hypot(x, z), -z / Math.hypot(x, z)];
    let n = 0; // half steps towards the middle until there is land
    let q;
    while (H[(q = under(x + dx * n * CELL, z + dz * n * CELL))] === NONE) n++;
    if (import.meta.env.DEV && n > 8) console.warn(`${this.id}: something was put far off the edge, at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    const h = wet[q] ? 0 : H[q];
    for (; n >= 0; n--) {
      const [cx, cz] = [x + dx * n * CELL, z + dz * n * CELL];
      const R = n ? Math.min(r, 0.8) : r;
      for (let b = cz - R; b <= cz + R; b += CELL / 2)
        for (let a = cx - R; a <= cx + R; a += CELL / 2) {
          q = under(a, b);
          if (H[q] !== NONE || Math.hypot(a - cx, b - cz) > R) continue;
          H[q] = h;
          this.cells.push(q);
        }
    }
  }
  /** Mark a cell as walkable at height y, for rafts and other things that float. */
  deck(x, z, y) {
    (this.decks ??= new Map()).set(under(x, z), y);
  }
  isWet(x, z) {
    if (!this.cells) this.survey();
    const q = under(x, z);
    return q >= 0 && !this.decks?.has(q) && !!this.wet[q];
  }

  /** Fill everything marked wet with a liquid. See Liquid for the colours. */
  fill(colors) {
    this.pool = colors;
    return this;
  }
  /** The liquid's surface; sheets pour off any open edge. */
  surface({ level = -0.22, fall = 7 } = {}) {
    const { H, wet } = this;
    const dry = (q) => H[q] !== NONE;
    const cells = this.cells.filter((q) => wet[q]);
    const shore = this.flood(cells, dry, 14);
    // smooth corner distance: average of the wet cells that touch it, 0 when land does
    const corner = (q) => {
      let s = 0;
      let n = 0;
      for (const o of [0, -1, -N, -N - 1]) {
        if (wet[q + o]) {
          s += (shore[q + o] === 255 ? 14 : shore[q + o]) + 0.5;
          n++;
        } else if (dry(q + o)) return 0;
      }
      return n ? s / n : 0;
    };
    const out = [];
    const e = 0.07;
    const b = level - fall;
    for (const q of cells) {
      const x = col(q) * CELL;
      const z = row(q) * CELL;
      const part = this.chunkAt(x + 0.25, z + 0.25).obj;
      // sheets hang just clear of the rock, so the surface has to reach out to meet them
      const front = z + CELL + (dry(q + N) ? 0 : e);
      const left = x - (dry(q - 1) ? 0 : e);
      out.push([part, 0, [[left, level, z], [left, level, front], [x + CELL, level, front], [x + CELL, level, z]], [corner(q), corner(q + N), corner(q + N + 1), corner(q + 1)]]);
      if (!dry(q + N)) out.push([part, 1, [[left, b, front], [x + CELL, b, front], [x + CELL, level, front], [left, level, front]], null]);
      if (!dry(q - 1)) out.push([part, 2, [[x - e, b, z], [x - e, b, front], [x - e, level, front], [x - e, level, z]], null]);
    }
    return out;
  }

  // ---- props -----------------------------------------------------------------

  chunkAt(x, z) {
    const a = Math.floor(x / CHUNK);
    const b = Math.floor(z / CHUNK);
    const k = `${a},${b}`;
    let c = this.chunks.get(k);
    if (!c) {
      const obj = new Part(null);
      obj.baked = [];
      obj.visible = false;
      this.group.add(obj);
      c = { obj, a, b, cx: (a + 0.5) * CHUNK, cz: (b + 0.5) * CHUNK, bump: new Spring(0, 170, 9), landed: false };
      obj.front = c.cz;
      this.chunks.set(k, c);
    }
    return c;
  }

  /** Bake a still prop into the ground. y is an offset above the surface unless abs is set. */
  put(vox, x, z, { y = 0, s = 0.125, rot = 0, abs = false, solid = 0, jitter = 0.05, ao = true } = {}) {
    const v = rot ? vox.rot(rot) : vox;
    const g = abs ? 0 : this.floor(x, z, solid);
    if (!abs) {
      // a hair out of line, each in its own way: where two props overlap, no two faces share a plane
      const n = this.props.length;
      x += (hash(n, 1, 91) - 0.5) * 0.024;
      z += (hash(n, 2, 91) - 0.5) * 0.024;
      y -= hash(n, 3, 91) * 0.018;
    }
    this.props.push({ v, x, y: g + y, z, s, abs });
    this.bake(v, x, z, { x, y: g + y, z, s, jitter, ao });
    if (solid) this.solids.push([x, z, solid]);
    return this;
  }

  /** Bake a model into whichever chunk is at x, z. */
  bake(vox, x, z, opts) {
    this.chunkAt(x, z).obj.baked.push([vox, opts]);
  }

  /** A part that can move, not yet placed. Takes a model, or the shape of another part to share it. */
  mesh(vox, opts = {}) {
    return new Part(vox instanceof Shape ? vox : new Shape(vox, opts), { casts: opts.shadow !== false });
  }

  /** Attach an object to the ground under it so it rides that chunk. */
  stand(obj, x, z, { y = 0, abs = false, ry = 0, pop = -1, solid = 0 } = {}) {
    const g = abs ? 0 : this.floor(x, z, solid);
    obj.position.set(x, g + y, z);
    if (ry) obj.rotation.y = ry;
    const c = this.chunkAt(x, z);
    c.obj.add(obj);
    if (pop >= 0) this.pops.push({ obj, c, delay: pop, k: this.ctx.reduced ? 1 : 0, done: false, to: obj.scale.x });
    if (solid) this.solids.push([x, z, solid]);
    return obj;
  }

  /**
   * Something the pointer can touch.
   *  obj    what springs when hovered
   *  box    [x, y, z, w, h, d]: base centre and size, in island space
   *  label  what it is; shown beside the pointer when `tip` is set
   *  part   index of the matching entry in this island's text
   */
  hot(o) {
    const h = {
      island: this,
      lift: 0.18,
      grow: 0.06,
      note: 0,
      ...o,
      k: new Spring(0, 260, 13),
      on: false,
      heat: 0,
    };
    if (h.obj) {
      h.base = h.obj.position.clone();
      h.scale = h.obj.scale.x;
    }
    const [x, y, z, w, hh, d] = h.box;
    h.min = [x - w / 2, y, z - d / 2];
    h.max = [x + w / 2, y + hh, z + d / 2];
    this.hots.push(h);
    return h;
  }

  tick(fn) {
    this.ticks.push(fn);
    return this;
  }

  // ---- life cycle --------------------------------------------------------------

  /** Turn everything into something that can be drawn, in small steps. */
  *raise() {
    if (!this.cells) this.survey();
    const { vox, color } = this.terrain();
    const seen = new Set();
    for (const q of this.cells) {
      const c = this.chunkAt((col(q) + 0.5) * CELL, (row(q) + 0.5) * CELL);
      if (seen.has(c)) continue;
      seen.add(c);
      const i = c.a * PER;
      const k = c.b * PER;
      c.obj.ground = { vox, color, s: CELL, jitter: 0.035, cells: [i, i + PER, k, k + PER] };
    }
    if (!this.ctx.stage.portrait) for (const [k, p] of Object.entries(this.def.pins)) if (p.d) this.boards[k] = new Board(this, p);
    yield;
    // props that come up past a creature's knees are in its way, leaves and grass are not
    const { H } = this;
    this.tall = new Uint8Array(N * N);
    let cells = 0;
    for (const { v, x, y, z, s } of this.props) {
      const low = (0.28 - y) / s;
      if (low - 4 / s > v.y0 + v.h || (cells += v.w * v.h * v.l) < 0) continue;
      v.each((i, j, k, c) => {
        if (c >> 28 || j < low) return;
        const q = under(x + (i + 0.5) * s, z + (k + 0.5) * s);
        if (q < 0 || this.tall[q] || H[q] === NONE) return;
        const up = y + (j + 0.5) * s - H[q] * CELL;
        if (up > 0.28 && up < 1.1) this.tall[q] = 1;
      });
      if (cells > 60000) {
        cells = 0;
        yield;
      }
    }
    if (!import.meta.env.DEV) this.props = [];
    this.batch = new Batch(this.ctx.stage, this.group);
    yield* this.batch.build();
    if (this.pool) this.batch.liquid = new Liquid(this.ctx.stage, this.pool, this.surface());
    this.built = true;
  }

  /** How far the ground reaches above and below the island's origin on screen, in world units. */
  extent(upv) {
    if (!this.cells) this.survey();
    let hi = -1e9;
    let lo = 1e9;
    for (const q of this.cells) {
      const s = (col(q) + 0.5) * CELL * upv.x + (row(q) + 0.5) * CELL * upv.z;
      if (s > hi) hi = s;
      if (s < lo) lo = s;
    }
    return { up: hi, down: -lo };
  }

  /** Send every chunk up from below the screen. */
  rise({ depth = 40, instant = false } = {}) {
    if (this.state !== 'down') return;
    this.state = 'rising';
    this.t = 0;
    this.depth = depth;
    let i = 0;
    this.span = 0;
    const { upv } = this.ctx.stage;
    for (const c of this.chunks.values()) {
      // on a long island each stretch waits for the view to get there
      c.wait = !instant && !!this.def.end;
      c.low = -(c.cx * upv.x + c.cz * upv.z);
      const far = c.cx * 0.028 + c.cz * 0.05;
      c.delay = instant ? 0 : Math.max(0, 0.55 + far * 0.9 + hash(c.a, c.b, 77) * 0.5);
      c.dur = 0.85 + hash(c.b, c.a, 5) * 0.3;
      c.spin = (hash(c.a, c.b, 8) - 0.5) * 0.5;
      c.landed = instant;
      c.order = i++;
      c.obj.visible = instant;
      c.obj.position.y = 0;
      c.obj.rotation.set(0, 0, 0);
      this.span = Math.max(this.span, c.wait ? 1.6 : c.delay + c.dur);
    }
    if (instant) {
      this.state = 'up';
      this.t = 99;
      for (const p of this.pops) p.k = 1;
    }
  }

  /** Ripple outward from a point, like dropping a stone on the ground. */
  ripple(x, z, power = 1) {
    if (this.ctx.reduced) return;
    for (const c of this.chunks.values()) {
      const d = Math.hypot(c.cx - x, c.cz - z);
      if (d < 14) c.wave = { at: this.t + d * 0.045, v: -power * 5.2 * Math.exp(-d * 0.16) };
    }
  }

  update(dt, time) {
    // springs need small steps, but the rise itself keeps real time so slow machines don't wait for it
    this.t += this.state === 'rising' ? this.ctx.wall : dt;
    if (this.state === 'down') return;
    const { ctx } = this;
    this.moving = false;
    let down = 0;
    for (const c of this.chunks.values()) {
      if (!c.landed) {
        this.moving = true;
        down++;
        if (c.wait) {
          if (c.low > this.low + 1.5) continue;
          c.wait = false;
          c.delay = this.t + Math.max(0, c.low - this.low + 8) * 0.05 + hash(c.a, c.b, 77) * 0.35;
        }
        const k = (this.t - c.delay) / c.dur;
        if (k < 0) continue;
        c.obj.visible = true;
        if (k >= 1) {
          c.landed = true;
          c.obj.position.y = 0;
          c.obj.rotation.set(0, 0, 0);
          c.bump.kick(-1.4);
          ctx.onLand?.(this, c);
        } else {
          // fast climb, a small overshoot, then drop into place
          const up = clamp(k / 0.7);
          const settle = clamp((k - 0.7) / 0.3);
          const y = -this.depth * Math.pow(1 - up, 2.6) + 0.75 * ease.outCubic(up) * (1 - settle * settle);
          c.obj.position.y = y;
          const s = c.spin * (1 - ease.outCubic(up)) * 0.25;
          c.obj.rotation.set(0, 0, s * 0.4);
        }
      } else {
        if (c.wave && this.t >= c.wave.at) {
          c.bump.kick(c.wave.v);
          c.wave = null;
        }
        if (!c.bump.still) {
          c.obj.position.y = c.bump.step(dt);
        } else if (c.obj.position.y !== 0) {
          c.obj.position.y = 0;
          c.bump.x = c.bump.v = 0;
        }
        if (c.obj.position.y) this.moving = true;
      }
    }
    if (this.state === 'rising' && !down) this.state = 'up';
    for (const k in this.boards) this.boards[k].update(dt, this);

    for (const p of this.pops) {
      if (p.done) continue;
      if (!p.c.landed) {
        p.obj.scale.setScalar(0.0001);
        continue;
      }
      p.t = (p.t ?? -p.delay) + dt;
      if (p.t < 0) {
        p.obj.scale.setScalar(0.0001);
        continue;
      }
      if (!p.rung) {
        p.rung = true;
        p.obj.userData.onPop?.();
      }
      const k = ctx.reduced ? 1 : clamp(p.t / 0.55);
      p.obj.scale.setScalar(Math.max(0.0001, p.to * ease.outBack(k, 2.4)));
      if (k >= 1) p.done = true;
    }

    for (const h of this.hots) {
      h.heat = clamp(h.heat + (h.on ? dt * 3 : -dt * 1.6));
      h.k.to = h.on ? 1 : 0;
      if (h.obj && (!h.k.still || h.on)) {
        const k = h.k.step(dt);
        if (!h.free) {
          h.obj.position.y = h.base.y + h.lift * k;
          h.obj.scale.setScalar(h.scale * (1 + h.grow * k));
        }
      }
      h.tick?.(dt, time, h);
    }
    for (const f of this.ticks) f(dt, time, this);
  }

  /** Where creatures can walk. Upright panels don't lie in the way, so it depends on the window. */
  get walk() {
    if (this.way?.flat !== this.ctx.stage.flat) this.way = new Walk(this);
    return this.way;
  }

  /** Is it standing, or nearly? With a point: is the ground there standing yet? */
  ready(x, z) {
    if (this.state === 'up') return true;
    if (this.state !== 'rising' || this.t < this.span * 0.7) return false;
    return x === undefined || this.chunks.get(`${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`)?.landed !== false;
  }
}

const RIM = 0.17; // width of a board's white border
const THICK = 0.2;
const block = new Shape(new Vox().set(0, 0, 0, 0xffffff), { s: 1, at: [0.5, 0, 0.5], jitter: 0, ao: false });

/**
 * A board lying on the ground. Its text is a picture painted by the hud, so whatever walks
 * over it stands on top of the words. With `bare` there is only the text.
 */
export class Board {
  constructor(isl, { x, z, w, d, y = 0, bare }) {
    Object.assign(this, { x, z, w, d, y, k: 0, t: 0, on: false, painted: false });
    this.group = new THREE.Group();
    this.group.visible = false;
    if (!bare) this.slab = [new Part(block), new Part(block)]; // two, crossed, for the stepped corners
    this.slab?.forEach((p, i) => p.scale.set(w + RIM * (i ? 0 : 2), THICK, d + RIM * (i ? 2 : 0)));
    this.top = y + (bare ? 0 : THICK); // height of the written side
    this.picture = new Picture(w, d, 0x232c47);
    this.picture.flat = true;
    this.picture.rotation.x = -Math.PI / 2;
    this.picture.position.y = this.top - y + 0.012;
    this.group.add(...(this.slab ?? []), this.picture);
    this.group.position.set(x + w / 2, y, z + d / 2);
    isl.group.add(this.group);
    // creatures walk over it
    for (let a = x + 0.25; a < x + w; a += CELL) for (let b = z + 0.25; b < z + d; b += CELL) isl.deck(a, b, this.top);
  }
  update(dt, isl) {
    const { x, z, w, d } = this;
    if (!this.on) {
      // every piece of ground under it has to be in place
      for (let a = 0; a <= w; a += Math.min(w, 1.5)) for (let b = 0; b <= d; b += Math.min(d, 1.5)) if (!isl.ready(x + a, z + b)) return;
      this.on = isl.ready(x + w, z + d);
    }
    this.group.visible = this.on && this.painted;
    if (!this.group.visible || this.k === 1) return;
    this.t += dt;
    this.k = isl.ctx.reduced ? 1 : clamp(this.t / 0.5);
    this.group.scale.setScalar(Math.max(0.001, ease.outBack(this.k, 1.4)));
  }
}

/** Stretch a cube into a thin straight rod between two points (cables, tendons, ropes). */
export function setRod(m, a, b, r) {
  _d.subVectors(b, a);
  m.scale.set(r, Math.max(0.001, _d.length()), r);
  m.position.copy(a).addScaledVector(_d, 0.5);
  m.quaternion.setFromUnitVectors(Y, _d.normalize());
}
const Y = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
