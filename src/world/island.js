import * as THREE from 'three';
import { Geo, Vox, voxGeometry } from '../voxel/vox.js';
import { MAT, flat } from '../core/materials.js';
import { Spring, clamp, ease, hash, noise, rng } from '../core/utils.js';

export const CELL = 0.5; // size of a terrain cell in world units
const CHUNK = 5; // chunk width in world units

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
 * One floating island. Terrain and still props are baked into chunks a few units wide,
 * so a whole island is a couple of dozen draw calls and every chunk can fly on its own.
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
    this.pops = [];
    this.liquids = [];
    this.anchors = {};
    this.state = 'down';
    this.t = 0;
    this.R = rng(index * 997 + 13);
    this.H = new Map();
    this.wet = new Set();
  }

  // ---- terrain ---------------------------------------------------------------

  land(spec) {
    const { x0, x1, z0, z1, mask, height = () => 0, top, soil, water = () => false, depth, lip = 0.3 } = spec;
    const v = (this.terra ??= new Vox());
    const H = this.H;
    const i0 = Math.floor(x0 / CELL);
    const i1 = Math.ceil(x1 / CELL);
    const k0 = Math.floor(z0 / CELL);
    const k1 = Math.ceil(z1 / CELL);
    const cells = [];
    const id = (i, k) => i * 4096 + k;
    for (let k = k0; k < k1; k++)
      for (let i = i0; i < i1; i++) {
        const x = (i + 0.5) * CELL;
        const z = (k + 0.5) * CELL;
        if (!mask(x, z)) continue;
        const wet = !!water(x, z);
        const h = wet ? -2 : Math.round(height(x, z));
        H.set(id(i, k), h);
        if (wet) this.wet.add(id(i, k));
        cells.push([i, k, x, z, h, wet]);
      }
    // distance to the rim, for how deep the rock hangs
    const rim = this.flood(cells.map((c) => [c[0], c[1]]), (i, k) => !H.has(id(i, k)), 8);
    for (const [i, k, x, z, h, wet] of cells) {
      const r = rim.get(id(i, k)) ?? 8;
      const d = depth
        ? depth(x, z, r)
        : 7 + Math.min(r, 6) * 0.9 + Math.floor(noise(x * 0.7, z * 0.7, 5) * 7) + (hash(i, k, 3) > 0.86 ? 3 : 0);
      const bottom = h - Math.max(3, Math.round(d));
      for (let j = h - 1; j >= bottom; j--) {
        const under = h - 1 - j;
        let c;
        if (under === 0) c = top(x, z, h, wet);
        else if (under === 1 && !wet && hash(i, k, 9) < lip) c = top(x, z, h, wet);
        else c = soil(x, j * CELL, z, under, i, j, k);
        v.set(i, j, k, c);
      }
    }
    return this;
  }

  /** Breadth-first distance (in cells) from every listed cell to the nearest cell where edge() holds. */
  flood(cells, edge, max = 12) {
    const id = (i, k) => i * 4096 + k;
    const inside = new Set(cells.map(([i, k]) => id(i, k)));
    const dist = new Map();
    let front = [];
    for (const [i, k] of cells) {
      for (const [a, b] of N4) {
        if (!inside.has(id(i + a, k + b)) && edge(i + a, k + b)) {
          dist.set(id(i, k), 0);
          front.push([i, k]);
          break;
        }
      }
    }
    for (let d = 1; d <= max && front.length; d++) {
      const next = [];
      for (const [i, k] of front)
        for (const [a, b] of N4) {
          const q = id(i + a, k + b);
          if (inside.has(q) && !dist.has(q)) {
            dist.set(q, d);
            next.push([i + a, k + b]);
          }
        }
      front = next;
    }
    return dist;
  }

  /** Surface height at a local point, or null over empty air. */
  heightAt(x, z) {
    const q = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
    const d = this.decks?.get(q);
    if (d !== undefined && this.state !== 'down') return d;
    const h = this.H.get(q);
    if (h === undefined) return null;
    return this.wet.has(q) ? -0.2 : h * CELL;
  }
  /** Mark a cell as walkable at height y, for rafts and other things that float. */
  deck(x, z, y) {
    (this.decks ??= new Map()).set(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL), y);
  }
  isWet(x, z) {
    if (this.decks?.has(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL))) return false;
    return this.wet.has(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
  }

  /** Fill everything marked wet with a liquid surface; sheets pour off any open edge. */
  fill(material, { level = -0.22, fall = 7 } = {}) {
    const id = (i, k) => i * 4096 + k;
    const cells = [...this.wet].map((q) => {
      const k = ((q % 4096) + 4096 + 2048) % 4096 - 2048;
      return [Math.round((q - k) / 4096), k];
    });
    const shore = this.flood(cells, (i, k) => this.H.has(id(i, k)), 14);
    const at = (i, k) => (this.wet.has(id(i, k)) ? (shore.get(id(i, k)) ?? 14) + 0.5 : null);
    const buf = new Map();
    const push = (chunk, quad, sh) => {
      if (!buf.has(chunk)) buf.set(chunk, { p: [], n: [], s: [], i: [] });
      const b = buf.get(chunk);
      const o = b.p.length / 3;
      for (const v of quad.v) b.p.push(...v);
      for (let q = 0; q < 4; q++) b.n.push(...quad.n);
      b.s.push(...sh);
      b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    // smooth corner distance: average of the wet cells that touch it, 0 when land does
    const corner = (i, k) => {
      let s = 0;
      let n = 0;
      for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        const v = at(i + a, k + b);
        if (v === null) {
          if (this.H.has(id(i + a, k + b))) return 0;
        } else {
          s += v;
          n++;
        }
      }
      return n ? s / n : 0;
    };
    for (const [i, k] of cells) {
      const x = i * CELL;
      const z = k * CELL;
      const c = this.chunkAt(x + 0.25, z + 0.25);
      push(
        c,
        { v: [[x, level, z], [x, level, z + CELL], [x + CELL, level, z + CELL], [x + CELL, level, z]], n: [0, 1, 0] },
        [corner(i, k), corner(i, k + 1), corner(i + 1, k + 1), corner(i + 1, k)]
      );
      const e = 0.07;
      const b = level - fall;
      const xl = this.H.has(id(i - 1, k)) ? x : x - e;
      if (!this.H.has(id(i, k + 1)))
        push(c, { v: [[xl, b, z + CELL + e], [x + CELL, b, z + CELL + e], [x + CELL, level, z + CELL + e], [xl, level, z + CELL + e]], n: [0, 0, 1] }, [-1, -1, -1, -1]);
      if (!this.H.has(id(i - 1, k)))
        push(c, { v: [[x - e, b, z], [x - e, b, z + CELL + (this.H.has(id(i, k + 1)) ? 0 : e)], [x - e, level, z + CELL + (this.H.has(id(i, k + 1)) ? 0 : e)], [x - e, level, z]], n: [-1, 0, 0] }, [-1, -1, -1, -1]);
    }
    for (const [chunk, b] of buf) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('aShore', new THREE.Float32BufferAttribute(b.s, 1));
      g.setIndex(b.i);
      const m = new THREE.Mesh(g, material);
      m.receiveShadow = true;
      chunk.obj.add(m);
    }
    this.wet.size && this.liquids.push(material);
    return this;
  }

  // ---- props -----------------------------------------------------------------

  chunkAt(x, z) {
    const a = Math.floor(x / CHUNK);
    const b = Math.floor(z / CHUNK);
    const k = `${a},${b}`;
    let c = this.chunks.get(k);
    if (!c) {
      const obj = new THREE.Group();
      this.group.add(obj);
      c = { obj, geo: new Geo(1024), a, b, cx: (a + 0.5) * CHUNK, cz: (b + 0.5) * CHUNK, bump: new Spring(0, 170, 9), landed: false };
      this.chunks.set(k, c);
    }
    return c;
  }

  /** Bake a still prop into the ground. y is an offset above the surface unless abs is set. */
  put(vox, x, z, { y = 0, s = 0.125, rot = 0, abs = false, solid = 0, jitter = 0.05, ao = true } = {}) {
    const g = abs ? 0 : (this.heightAt(x, z) ?? 0);
    const v = rot ? vox.rot(rot) : vox;
    this.chunkAt(x, z).geo.add(v, { x, y: g + y, z, s, jitter, ao });
    if (solid) this.solids.push([x, z, solid]);
    return this;
  }

  /** A part that can move: returns a Mesh, not yet placed. */
  mesh(vox, opts = {}) {
    const m = new THREE.Mesh(vox instanceof THREE.BufferGeometry ? vox : voxGeometry(vox, opts), opts.mat || MAT.vox);
    m.castShadow = opts.shadow !== false;
    m.receiveShadow = true;
    return m;
  }

  /** Attach an object to the ground under it so it rides that chunk. */
  stand(obj, x, z, { y = 0, abs = false, ry = 0, pop = -1, solid = 0 } = {}) {
    const g = abs ? 0 : (this.heightAt(x, z) ?? 0);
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
   *  label  tooltip text
   *  part   index of the matching entry in this island's text panel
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

  finish() {
    if (this.terra) {
      const inChunk = new Map();
      const cellsPer = CHUNK / CELL;
      for (const [q] of this.H) {
        const k = ((q % 4096) + 4096 + 2048) % 4096 - 2048;
        const i = Math.round((q - k) / 4096);
        const c = this.chunkAt((i + 0.5) * CELL, (k + 0.5) * CELL);
        inChunk.set(c, true);
      }
      // sort terrain cells into chunk-sized models once, then mesh each against the whole
      const parts = new Map();
      this.terra.each((x, y, z, col) => {
        const c = this.chunkAt((x + 0.5) * CELL, (z + 0.5) * CELL);
        if (!parts.has(c)) parts.set(c, []);
        parts.get(c).push(x, y, z, col);
      });
      const whole = this.terra;
      const same = (v) => Math.floor(v / cellsPer);
      for (const [c, list] of parts) {
        const view = {
          m: whole.m,
          each(fn) {
            for (let i = 0; i < list.length; i += 4) fn(list[i], list[i + 1], list[i + 2], list[i + 3]);
          },
        };
        c.geo.add(view, {
          s: CELL,
          jitter: 0.035,
          wall: (i, j, k, a, b, d) => same(i) !== same(a) || same(k) !== same(d),
        });
      }
    }
    let quads = 0;
    for (const c of this.chunks.values()) {
      quads += c.geo.n;
      if (c.geo.n) {
        const m = new THREE.Mesh(c.geo.build(), MAT.land);
        m.castShadow = m.receiveShadow = true;
        c.obj.add(m);
      }
      c.geo = null;
      c.obj.visible = false;
    }
    this.quads = quads;
    this.terra = null;
    return this;
  }

  /** How far the ground reaches above and below the island's origin on screen, in world units. */
  extent(upv) {
    let hi = -1e9;
    let lo = 1e9;
    for (const [q] of this.H) {
      const k = ((q % 4096) + 4096 + 2048) % 4096 - 2048;
      const i = Math.round((q - k) / 4096);
      const s = (i + 0.5) * CELL * upv.x + (k + 0.5) * CELL * upv.z;
      if (s > hi) hi = s;
      if (s < lo) lo = s;
    }
    return { up: hi, down: -lo };
  }

  /** Show everything at once (for pictures), or hide it again. */
  expose(on) {
    for (const c of this.chunks.values()) c.obj.visible = on;
    for (const p of this.pops) p.obj.scale.setScalar(on ? p.to : 0.0001);
    this.group.visible = true;
  }

  /** Send every chunk up from below the screen. */
  rise({ depth = 40, instant = false } = {}) {
    if (this.state !== 'down') return;
    this.state = 'rising';
    this.t = 0;
    this.depth = depth;
    let i = 0;
    this.span = 0;
    for (const c of this.chunks.values()) {
      const far = c.cx * 0.028 + c.cz * 0.05;
      c.delay = instant ? 0 : Math.max(0, 0.55 + far * 0.9 + hash(c.a, c.b, 77) * 0.5);
      c.dur = 0.85 + hash(c.b, c.a, 5) * 0.3;
      c.spin = (hash(c.a, c.b, 8) - 0.5) * 0.5;
      c.landed = instant;
      c.order = i++;
      c.obj.visible = instant;
      c.obj.position.y = 0;
      c.obj.rotation.set(0, 0, 0);
      this.span = Math.max(this.span, c.delay + c.dur);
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
    for (const c of this.chunks.values()) {
      if (!c.landed) {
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
      }
    }
    if (this.state === 'rising' && this.t > this.span + 0.1) this.state = 'up';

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

  /** Is a chunk-ish area standing yet? */
  ready() {
    return this.state === 'up' || (this.state === 'rising' && this.t > this.span * 0.7);
  }
}

const N4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Thin straight rod between two points (cables, tendons, ropes). */
export function rod(a, b, r, color) {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(BOX, flat(color));
  m.scale.set(r, d.length(), r);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  return m;
}
export function setRod(m, a, b, r) {
  _d.subVectors(b, a);
  m.scale.set(r, Math.max(0.001, _d.length()), r);
  m.position.copy(a).addScaledVector(_d, 0.5);
  m.quaternion.setFromUnitVectors(Y, _d.normalize());
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
const Y = new THREE.Vector3(0, 1, 0);
const _d = new THREE.Vector3();
