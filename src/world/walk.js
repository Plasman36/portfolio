import { CELL, N, NONE, cellX, cellZ, under } from './grid.js';

const STEP = 1.05; // highest ledge anyone hops up or down
const WADE = 3; // how much longer a way through water seems
const SIDES = [1, -1, N, -N];
const AROUND = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1];

// room for one search at a time, shared by all islands
const cost = new Float32Array(N * N);
const from = new Int32Array(N * N);
const seen = new Uint32Array(N * N);
const done = new Uint32Array(N * N);
let search = 0;

/**
 * Where creatures can go on one island: every cell that is on solid ground, a step in from the
 * edge, and clear of text, lettering and anything standing there. Only cells that can be walked
 * to from each other count.
 */
export class Walk {
  constructor(isl) {
    this.isl = isl;
    this.flat = isl.ctx.stage.flat;
    const { H, wet, decks, solids, pool, tall } = isl;
    const h = (this.h = new Float32Array(N * N).fill(NaN)); // height, or NaN where nobody can stand
    this.wet = new Uint8Array(N * N);
    let open = [];
    const near = (list, x, z) => list.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + 0.34);
    const boxes = isl.hots.filter((o) => o.letter).map((o) => [o.min[0] - 0.2, o.min[2] - 0.2, o.max[0] + 0.2, o.max[2] + 0.2]);
    // creatures hide what is behind them, so they keep a little further from the lower edge of text
    if (this.flat) for (const b of Object.values(isl.boards)) boxes.push([b.x - 0.5, b.z - 0.5, b.x + b.w + 0.5, b.z + b.d + 1.3]);
    const doors = [isl.def.entry, isl.def.exit];
    for (const q of isl.cells) {
      const deck = decks?.get(q);
      if (wet[q] && (pool.lava || isl.deep) && deck === undefined) continue;
      const x = cellX(q);
      const z = cellZ(q);
      // where the stepping stones start, the very edge and low plants are fine
      if (!doors.some((d) => Math.hypot(x - d[0], z - d[1]) < 1.6)) {
        if (AROUND.some((n) => H[q + n] === NONE)) continue;
        if (deck === undefined && tall[q]) continue;
      }
      if (boxes.some((b) => x > b[0] && x < b[2] && z > b[1] && z < b[3])) continue;
      if (near(solids, x, z)) continue;
      h[q] = deck ?? (wet[q] ? -0.2 : H[q] * CELL);
      this.wet[q] = wet[q] && deck === undefined ? 1 : 0;
      open.push(q);
    }
    // keep the largest connected area
    let best = [];
    const met = new Uint8Array(N * N);
    for (const q0 of open) {
      if (met[q0]) continue;
      met[q0] = 1;
      const area = [q0];
      for (let i = 0; i < area.length; i++)
        for (const n of SIDES) {
          const q = area[i] + n;
          if (met[q] || !(Math.abs(h[q] - h[area[i]]) <= STEP)) continue;
          met[q] = 1;
          area.push(q);
        }
      if (area.length > best.length) best = area;
    }
    this.share = best.length / open.length;
    met.fill(0);
    for (const q of best) met[q] = 1;
    for (const q of open) if (!met[q]) h[q] = NaN;
    this.list = best;
    this.chunk = best.map((q) => isl.chunkAt(cellX(q), cellZ(q))); // the ground under each
    this.id = new Int16Array(N * N);
    best.forEach((q, i) => (this.id[q] = i));
  }

  /** Can someone stand in this cell right now? */
  open(q) {
    return this.h[q] === this.h[q] && (this.isl.state === 'up' || this.chunk[this.id[q]].landed);
  }
  can(x, z) {
    const q = under(x, z);
    return q >= 0 && this.open(q);
  }

  /** The closest spot to a point where someone can stand: { x, z, d }, or null while there is none. */
  nearest(x, z) {
    if (this.can(x, z)) return { x, z, d: 0 };
    let best = -1;
    let d = 1e9;
    for (const q of this.list) {
      const a = cellX(q) - x;
      const b = cellZ(q) - z;
      const e = a * a + b * b;
      if (e < d && this.open(q)) {
        d = e;
        best = q;
      }
    }
    return best < 0 ? null : { x: cellX(best), z: cellZ(best), d: Math.sqrt(d) };
  }

  /** Where to hop off to, or land from, a stone at x, z. Null while that bit of ground is not up yet. */
  shore(x, z) {
    const key = `${x.toFixed(1)},${z.toFixed(1)}`;
    this.shores ??= new Map();
    let q = this.shores.get(key);
    if (q === undefined) {
      const d = (p) => (cellX(p) - x) ** 2 + (cellZ(p) - z) ** 2;
      q = this.list.reduce((a, b) => (d(b) < d(a) ? b : a));
      this.shores.set(key, q);
    }
    return this.open(q) ? { x: cellX(q), z: cellZ(q) } : null;
  }

  /** Is the straight line between two points free all the way? Lines that lead through water don't count. */
  clear(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.18);
    let was = under(ax, az);
    const swim = this.wet[was] || this.wet[under(bx, bz)];
    for (let i = 1; i <= n; i++) {
      const q = under(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
      if (q === was) continue;
      if (q < 0 || !this.open(q) || !(Math.abs(this.h[q] - this.h[was]) <= STEP) || (!swim && this.wet[q])) return false;
      was = q;
    }
    return true;
  }

  /**
   * The way from a to b: the next corner to head for and the length of the whole way.
   * If there is none, it is the point itself with length 0.
   */
  route(ax, az, bx, bz, out = {}) {
    out.x = bx;
    out.z = bz;
    out.last = true;
    out.far = Math.hypot(bx - ax, bz - az);
    if (!this.can(ax, az)) {
      // pushed off, or the ground changed: get back first
      const p = this.nearest(ax, az);
      if (!p) return Object.assign(out, { x: ax, z: az, far: 0 });
      out.x = p.x;
      out.z = p.z;
      out.last = false;
      return out;
    }
    if (this.clear(ax, az, bx, bz)) return out;
    const goal = under(bx, bz);
    const start = under(ax, az);
    if (!this.find(start, goal)) return Object.assign(out, { x: ax, z: az, far: 0 });
    // `from` leads from the start to the goal, since the search began there: cut the corners
    let q = start;
    let len = 0;
    let turn = -1;
    while (q !== goal) {
      const p = from[q];
      len += Math.hypot(cellX(p) - cellX(q), cellZ(p) - cellZ(q));
      if (len < 9 && this.clear(ax, az, cellX(p), cellZ(p))) turn = p;
      q = p;
    }
    if (turn < 0) turn = from[start];
    out.x = cellX(turn);
    out.z = cellZ(turn);
    out.last = turn === goal;
    out.far = len;
    return out;
  }

  /** A* from the goal back to the start; fills `from` with the next cell on the way. */
  find(start, goal) {
    if (goal < 0 || !this.open(goal)) return false;
    search++;
    const sx = cellX(start);
    const sz = cellZ(start);
    const guess = (q) => {
      const a = Math.abs(cellX(q) - sx);
      const b = Math.abs(cellZ(q) - sz);
      return a > b ? a + b * 0.414 : b + a * 0.414;
    };
    heap.length = 0;
    cost[goal] = 0;
    seen[goal] = search;
    push(goal, guess(goal));
    while (heap.length) {
      const q = pop();
      if (q === start) return true;
      if (done[q] === search) continue;
      done[q] = search;
      for (let i = 0; i < 8; i++) {
        const p = q + AROUND[i];
        if (done[p] === search || !this.open(p) || !(Math.abs(this.h[p] - this.h[q]) <= STEP)) continue;
        // no squeezing diagonally between two obstacles
        if (i > 3 && (!this.open(q + (AROUND[i] > 0 ? N : -N)) || !this.open(q + (i === 4 || i === 6 ? 1 : -1)))) continue;
        const c = cost[q] + (i > 3 ? CELL * 1.414 : CELL) * (this.wet[p] ? WADE : 1);
        if (seen[p] === search && cost[p] <= c) continue;
        seen[p] = search;
        cost[p] = c;
        from[p] = q;
        push(p, c + guess(p));
      }
    }
    return false;
  }
}

// a small binary heap of [cell, priority]
const heap = [];
function push(q, f) {
  let i = heap.length;
  const e = { q, f };
  while (i) {
    const up = (i - 1) >> 1;
    if (heap[up].f <= f) break;
    heap[i] = heap[up];
    i = up;
  }
  heap[i] = e;
}
function pop() {
  const top = heap[0].q;
  const e = heap.pop();
  const n = heap.length;
  if (!n) return top;
  let i = 0;
  for (;;) {
    let c = i * 2 + 1;
    if (c >= n) break;
    if (c + 1 < n && heap[c + 1].f < heap[c].f) c++;
    if (heap[c].f >= e.f) break;
    heap[i] = heap[c];
    i = c;
  }
  heap[i] = e;
  return top;
}
