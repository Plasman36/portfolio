import * as THREE from '../core/three.js';
import { YAW, PITCH } from '../core/stage.js';
import { Shape } from '../voxel/vox.js';
import { cloud } from '../voxel/kit.js';
import { Batch, Part } from '../core/batch.js';
import { Spring, clamp, hash, lerp } from '../core/utils.js';

const TAN = Math.tan(YAW);
/** Screen height gained per unit of z when moving straight down the screen. */
export const GROUND = Math.sin(PITCH) / Math.cos(YAW);
export const RISE = Math.cos(PITCH);

/** Lays the islands out in a chain, moves the view along it, and links them with stepping stones. */
export class World {
  constructor(ctx, islands) {
    this.ctx = ctx;
    this.islands = islands;
    this.focus = [];
    this.steps = [];
    this.paths = []; // stepping stones, one batch per gap
    this.buildClouds();
  }

  /**
   * gaps[k]    screen distance (world units) between the stops of islands k and k + 1
   * shifts[k]  how far above the middle of the screen the island rests at its stop
   */
  layout(gaps, shifts, portrait) {
    this.portrait = portrait;
    this.focus = [];
    let v = 0; // distance down the page
    this.islands.forEach((isl, k) => {
      const f = isl.def.focus;
      const zig = portrait ? 0 : (k % 2 ? 1 : -1) * 1.3;
      const z = v / GROUND;
      this.focus.push([zig - z * TAN, z]);
      const zi = (v - (shifts[k] || 0)) / GROUND;
      isl.group.position.set(zig - zi * TAN - f[0], 0, zi - f[1]);
      v += gaps[k] ?? 0;
    });
    this.placeSteps();
  }

  at(u) {
    const n = this.focus.length - 1;
    const c = clamp(u, 0, n);
    const i = Math.max(0, Math.min(n - 1, Math.floor(c)));
    let f = c - i;
    if (this.portrait) {
      // follow the finger exactly
      const [a, b] = [this.focus[i], this.focus[Math.min(n, i + 1)]];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, i, f];
    }
    // linger on each island, hurry between them
    f -= (0.5 * Math.sin(f * Math.PI * 2)) / (Math.PI * 2);
    const p = (k) => this.focus[clamp(k, 0, n)];
    const cr = (a, b, d, e, t) =>
      0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
    const [p0, p1, p2, p3] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    // z is linear (steady scroll), x is a spline (no corners)
    return [cr(p0[0], p1[0], p2[0], p3[0], f), lerp(p1[1], p2[1], f), i, f];
  }

  placeSteps() {
    for (const p of this.paths) p.dispose();
    this.steps = [];
    this.paths = [];
    for (let k = 0; k < this.islands.length - 1; k++) {
      const a = this.islands[k];
      const b = this.islands[k + 1];
      const p = [a.def.exit[0] + a.group.position.x, a.def.exit[1] + a.group.position.z];
      const q = [b.def.entry[0] + b.group.position.x, b.def.entry[1] + b.group.position.z];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const n = Math.max(1, Math.min(16, Math.round(len / 2.1) - 1));
      const root = new THREE.Group();
      const shapes = (b.stones ??= [0, 1, 2].map((s) => new Shape(b.def.step(s), { s: 0.25, jitter: 0.06, iso: true })));
      for (let i = 1; i <= n; i++) {
        const t = i / (n + 1);
        const side = Math.sin(t * Math.PI) * 1.3 * (k % 2 ? 1 : -1);
        const x = lerp(p[0], q[0], t) + side + (hash(i, k, 4) - 0.5) * 0.5;
        const z = lerp(p[1], q[1], t);
        const mesh = new Part(shapes[i % 3]);
        mesh.position.set(x, -40, z);
        mesh.rotation.y = (hash(i, k, 6) - 0.5) * 0.4;
        mesh.visible = false;
        root.add(mesh);
        this.steps.push({ mesh, x, z, k, i, t: -1, k2: new Spring(0, 160, 8), seed: hash(i, k) * 9 });
      }
      const path = new Batch(this.ctx.stage, root);
      path.mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      path.reach = Math.abs(p[1] - q[1]) / 2 + 4;
      this.paths.push(path);
    }
  }

  buildClouds() {
    this.clouds = [];
    const shapes = [1, 2, 3].map((s) => new Shape(cloud(s, 9 + s * 2), { s: 0.42, jitter: 0.01, iso: true }));
    const n = this.ctx.stage.quality === 'low' ? 8 : 16;
    const root = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const m = new Part(shapes[i % 3], { casts: false, receives: false });
      const far = hash(i, 5);
      root.add(m);
      this.clouds.push({ m, a: hash(i, 1) * 80, b: hash(i, 2) * 60, far, v: 0.25 + hash(i, 3) * 0.4, s: 0.45 + (1 - far) * 0.65 });
    }
    this.sky = new Batch(this.ctx.stage, root);
    this.sky.seen = true;
    this.sky.casts = false;
  }

  moodAt(u) {
    const [, , i, f] = this.at(u);
    const t = clamp((f - 0.3) / 0.4);
    return [this.islands[i].def.mood, this.islands[Math.min(i + 1, this.islands.length - 1)].def.mood, t * t * (3 - 2 * t)];
  }

  update(dt, time, u) {
    const { stage } = this.ctx;
    const f = stage.focus;
    const halfH = stage.height / stage.ppu / 2;
    for (let k = 0; k < this.islands.length; k++) {
      const isl = this.islands[k];
      const p = isl.group.position;
      // how far the island's middle is below the middle of the screen, in world units
      const dx = p.x - f.x;
      const dz = p.z - f.z;
      const down = -(dx * stage.upv.x + dz * stage.upv.z) + (0 - f.y) * -stage.upv.y;
      const reach = halfH + 15;
      // on phones an island also counts as here while the text docked under it is on screen
      const tail = this.portrait ? isl.tail : 0;
      const near = down < reach && down > -reach - 4 - tail;
      const live = near || isl.state === 'rising';
      isl.near = near;
      if (isl.state === 'down' && this.live && down < halfH + 6.5 && down > -halfH - 12 - tail && this.ctx.need(k)) {
        isl.rise({ depth: (halfH + Math.max(0, down)) / RISE * 0.95 + 14, instant: this.ctx.reduced });
        this.raiseSteps(k - 1);
        this.ctx.onRise?.(isl);
      }
      if (live) isl.update(dt, time);
      if (!isl.built) continue;
      // draw it only while some of it is on screen (props reach up, rock hangs down)
      const e = (isl.reach ??= isl.extent(stage.upv));
      isl.batch.seen = isl.state === 'rising' || (live && isl.state !== 'down' && down - e.up - 7 < halfH && down + e.down + 9 > -halfH);
      isl.batch.moving = isl.moving;
    }
    for (const p of this.paths) {
      const down = -((p.mid[0] - f.x) * stage.upv.x + (p.mid[1] - f.z) * stage.upv.z);
      p.seen = Math.abs(down) < halfH + p.reach * GROUND + 2;
      // build the stones once they are wanted
      if (p.seen && !p.on) for (const _ of p.build());
    }
    for (const s of this.steps) {
      if (s.t < 0) continue;
      s.t += dt;
      const k = clamp((s.t - s.i * 0.09) / 0.8);
      s.mesh.visible = s.t > s.i * 0.09;
      const rise = -30 * Math.pow(1 - k, 3);
      s.k2.to = 0;
      s.mesh.position.y = rise + s.k2.step(dt) + (this.ctx.reduced ? 0 : Math.sin(time * 1.1 + s.seed) * 0.09) - 0.1;
    }
    const mood = this.moodAt(u);
    const c = lerp(mood[0].clouds ?? 1, mood[1].clouds ?? 1, mood[2]);
    const w = stage.width / stage.ppu + 24;
    const h = stage.height / stage.ppu + 14;
    const fr = f.x * stage.right.x + f.z * stage.right.z;
    const fu = f.x * stage.upv.x + f.z * stage.upv.z;
    for (const q of this.clouds) {
      const par = 0.35 + (1 - q.far) * 0.35;
      const a = wrap(q.a + time * q.v * (this.ctx.reduced ? 0 : 1) - fr * par, w) - w / 2;
      const b = wrap(q.b - fu * par, h) - h / 2;
      q.m.position.copy(f).addScaledVector(stage.right, a).addScaledVector(stage.upv, b).addScaledVector(stage.dir, 70);
      const s = q.s * c;
      q.m.visible = s > 0.02;
      q.m.scale.setScalar(s);
    }
  }

  raiseSteps(k) {
    for (const s of this.steps) if (s.k === k && s.t < 0) s.t = this.ctx.reduced ? 9 : 0;
  }

  /** Ground height at a world point: { h, wet } or null over the void. */
  ground(x, z) {
    for (const isl of this.islands) {
      if (isl.state === 'down') continue;
      const p = isl.group.position;
      const lx = x - p.x;
      const lz = z - p.z;
      if (Math.abs(lx) > 21 || Math.abs(lz) > 17) continue;
      const h = isl.heightAt(lx, lz);
      if (h !== null) return { h, wet: isl.isWet(lx, lz), isl, lx, lz };
    }
    for (const s of this.steps) {
      if (s.t > 0.8 && Math.abs(x - s.x) < 0.85 && Math.abs(z - s.z) < 0.85) return { h: s.mesh.position.y, step: s };
    }
    return null;
  }
}
const wrap = (x, m) => ((x % m) + m) % m;
