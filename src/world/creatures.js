import * as THREE from '../core/three.js';
import { Shape, Vox, glow } from '../voxel/vox.js';
import { Batch, Part } from '../core/batch.js';
import { Spring, clamp, damp, ease, lerp, turn } from '../core/utils.js';

const S = 0.1;
const part = (vox, at = [0, 0, 0]) => new Part(new Shape(vox, { s: S, at, jitter: 0.03 }));
const INK = 0x1c2440;
const eye = (v, x, y, z) => v.set(x, y, z, INK);

/** Each model faces +z and returns its moving parts plus a pose function. */
const MODELS = {
  crab() {
    const g = new THREE.Group();
    const c = [0xff6b4a, 0xf65f3f];
    const b = new Vox().box(-5, 0, -3, 10, 4, 6, c).cut(-5, 3, -3, 1, 1, 6).cut(4, 3, -3, 1, 1, 6).box(-4, 0, 3, 8, 2, 1, 0xffb59a);
    b.box(-3, 4, 1, 1, 2, 1, 0xff6b4a).box(2, 4, 1, 1, 2, 1, 0xff6b4a).box(-4, 6, 1, 2, 2, 2, 0xffffff).box(2, 6, 1, 2, 2, 2, 0xffffff);
    eye(b, -3, 6, 2);
    eye(b, 2, 6, 2);
    const body = part(b);
    const claw = new Vox().box(0, 0, 0, 3, 3, 4, c).box(0, 3, 0, 1, 2, 4, c).box(2, 3, 0, 1, 1, 4, 0xffb59a);
    const l = part(claw, [1.5, 0, 0]);
    const r = part(claw, [1.5, 0, 0]);
    l.position.set(-0.65, 0.25, 0.25);
    r.position.set(0.65, 0.25, 0.25);
    const legs = [];
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? -1 : 1;
      const q = part(new Vox().box(0, 0, 0, 2, 1, 1, 0xd94c30).box(1, -2, 0, 1, 2, 1, 0xd94c30), [0, 0, 0.5]);
      q.rotation.y = s < 0 ? Math.PI : 0;
      q.position.set(s * 0.45, 0.16, ((i % 3) - 1) * 0.22 - 0.05);
      legs.push(q);
    }
    body.position.y = 0.18;
    g.add(body, l, r, ...legs);
    return {
      g, side: true,
      pose(t, m) {
        legs.forEach((q, i) => (q.position.y = 0.16 + Math.max(0, Math.sin(t * 26 + i * 2.1)) * 0.12 * m));
        const w = Math.sin(t * 2.4) * (1 - m) + Math.sin(t * 14) * m;
        l.rotation.x = -0.35 - Math.max(0, w) * 0.5;
        r.rotation.x = -0.35 - Math.max(0, -w) * 0.5;
      },
    };
  },
  drone() {
    const g = new THREE.Group();
    const v = new Vox().box(-3, 0, -3, 6, 3, 6, [0xf4f7fb, 0xe6ecf4]).box(-2, 3, -2, 4, 1, 4, 0xff7a3d).box(-2, 0, 3, 4, 2, 1, INK).box(-1, 1, 4, 2, 1, 1, glow(0x5fe0ff, 13));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) v.line(x * 3, 2, z * 3, x * 6 - (x > 0 ? 1 : 0), 2, z * 6 - (z > 0 ? 1 : 0), 0x3a4562, 1).set(x * 6 - (x > 0 ? 1 : 0), 3, z * 6 - (z > 0 ? 1 : 0), 0x3a4562);
    const body = part(v);
    const rot = [];
    const bl = new Vox().box(-4, 0, 0, 8, 1, 1, 0xbfe9ff);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const q = part(bl, [0, 0, 0.5]);
      q.position.set(x * 0.56, 0.42, z * 0.56);
      rot.push(q);
    }
    g.add(body, ...rot);
    return { g, fly: 1.0, pose: (t, m, c) => (rot.forEach((q, i) => (q.rotation.y = t * 34 * (i % 2 ? 1 : -1) + i)), (body.rotation.x = m * 0.25)) };
  },
  hand() {
    const g = new THREE.Group();
    const w = [0xf1f5fa, 0xe3e9f1];
    const jt = 0x2f3a5a;
    const p = new Vox().box(-3, 0, -2, 6, 6, 3, w).cut(-3, 5, -2, 1, 1, 3).cut(2, 5, -2, 1, 1, 3).box(-1, 2, 1, 2, 2, 1, glow(0x43f0a0, 13)).box(-3, 0, -2, 6, 1, 3, jt).box(-2, 6, -1, 4, 1, 1, 0xff7a3d);
    const palm = part(p, [0, 0, 0]);
    const finger = () => {
      const a = new THREE.Group();
      const up = part(new Vox().box(-1, -3, -1, 2, 3, 2, w).box(-1, 0, -1, 2, 1, 2, jt), [0, 0, 0]);
      const lo = part(new Vox().box(-1, -3, -1, 2, 3, 2, w).box(-1, 0, -1, 2, 1, 2, jt), [0, 0, 0]);
      lo.position.y = -0.35;
      up.add(lo);
      a.add(up);
      return { a, up, lo };
    };
    const f1 = finger();
    const f2 = finger();
    f1.a.position.set(-0.17, 0.0, 0);
    f2.a.position.set(0.17, 0.0, 0);
    const thumb = part(new Vox().box(0, 0, -1, 4, 2, 2, w).box(3, 0, -1, 1, 3, 2, jt), [0, 1, 0]);
    thumb.position.set(0.28, 0.2, 0);
    const curl = part(new Vox().box(-2, 0, 0, 2, 2, 2, w).box(-2, -1, 0, 2, 1, 2, jt), [0, 0, 0]);
    curl.position.set(-0.28, 0.1, 0);
    const rig = new THREE.Group();
    rig.add(palm, f1.a, f2.a, thumb, curl);
    rig.position.y = 0.68;
    g.add(rig);
    return {
      g, hop: 0.75,
      pose(t, m, c) {
        const a = c.air > 0.02 ? 1 : 0;
        const s = Math.sin(t * 17) * m;
        f1.up.rotation.x = s * 0.7 - a * 0.5;
        f2.up.rotation.x = -s * 0.7 - a * 0.5;
        f1.lo.rotation.x = Math.max(0, -s) * 0.7 + a * 0.9;
        f2.lo.rotation.x = Math.max(0, s) * 0.7 + a * 0.9;
        thumb.rotation.z = Math.sin(t * 3) * 0.18 + a * 0.5;
      },
    };
  },
  duck() {
    const g = new THREE.Group();
    const y = [0xffd23f, 0xffc92e];
    const v = new Vox().box(-3, 0, -4, 6, 4, 7, y).cut(-3, 0, -4, 1, 1, 1).cut(2, 0, -4, 1, 1, 1).box(-2, 4, -5, 4, 1, 2, y).box(-1, 5, -6, 2, 1, 2, y);
    const body = part(v);
    const h = new Vox().box(-2, 0, -2, 5 - 1, 5, 4, y).box(-1, 1, 2, 2, 1, 2, 0xff8a2a).box(-2, 1, 2, 4, 1, 1, 0xff8a2a);
    eye(h, -2, 3, 1).set(1, 3, 1, INK).box(-1, 5, -1, 2, 1, 1, y);
    const head = part(h);
    head.position.set(0, 0.55, 0.22);
    const wing = new Vox().box(0, -3, -2, 1, 3, 5, 0xf2b51d);
    const l = part(wing, [1, 0, 0]);
    const r = part(wing, [0, 0, 0]);
    l.position.set(-0.3, 0.52, 0);
    r.position.set(0.3, 0.52, 0);
    const f = new Vox().box(-1, 0, -1, 2, 1, 3, 0xff8a2a).box(0, 1, 0, 1, 1, 1, 0xff8a2a);
    const a = part(f, [0, 0, 0]);
    const b = part(f, [0, 0, 0]);
    a.position.set(-0.15, 0, 0);
    b.position.set(0.15, 0, 0);
    body.position.y = 0.2;
    head.position.y = 0.6;
    g.add(body, head, l, r, a, b);
    return {
      g, hop: 0.5,
      pose(t, m, c) {
        const s = Math.sin(t * 20);
        a.position.z = m * s * 0.12;
        b.position.z = -m * s * 0.12;
        const w = c.air > 0.15 ? 1.1 + Math.sin(t * 40) * 0.6 : 0.08;
        l.rotation.z = -w;
        r.rotation.z = w;
        head.rotation.z = Math.sin(t * 2.2) * 0.12;
        body.rotation.z = m * s * 0.06;
      },
    };
  },
  ember() {
    const g = new THREE.Group();
    const v = new Vox().box(-3, 0, -3, 6, 5, 6, (x, y) => (y < 1 ? glow(0xffd23f, 12) : y < 3 ? glow(0xff9a2e, 10) : glow(0xff6a2b, 8)));
    v.cut(-3, 4, -3, 1, 1, 1).cut(2, 4, -3, 1, 1, 1).cut(-3, 4, 2, 1, 1, 1).cut(2, 4, 2, 1, 1, 1);
    v.set(-2, 2, 2, INK).set(1, 2, 2, INK).set(-2, 3, 2, INK).set(1, 3, 2, INK).box(-1, 1, 2, 2, 1, 1, 0x7a1f14);
    const body = part(v);
    const fl = part(new Vox().box(-2, 0, -2, 4, 1, 4, glow(0xff8a2a, 12)).box(-1, 1, -1, 2, 2, 2, glow(0xffc23a, 13)).set(0, 3, 0, glow(0xfff0a0, 15)));
    fl.position.y = 0.5;
    g.add(body, fl);
    return {
      g, hop: 0.7, light: 0xffa040,
      pose: (t, m) => {
        fl.scale.set(1 + Math.sin(t * 13) * 0.08, 1 + Math.sin(t * 17) * 0.22, 1 + Math.sin(t * 11) * 0.08);
        fl.rotation.y = t * 1.3;
      },
    };
  },
  bee() {
    const g = new THREE.Group();
    const v = new Vox().box(-3, 0, -4, 6, 5, 8, (x, y, z) => (((z + 4) >> 1) % 2 ? 0x33302a : 0xffcf33)).box(-3, 0, 2, 6, 5, 2, 0xffcf33);
    v.cut(-3, 4, -4, 1, 1, 8).cut(2, 4, -4, 1, 1, 8).set(-2, 2, 3, INK).set(1, 2, 3, INK).set(-2, 3, 3, INK).set(1, 3, 3, INK);
    v.set(0, 2, -5, 0x33302a).set(-2, 5, 3, 0x33302a).set(-2, 6, 4, 0x33302a).set(1, 5, 3, 0x33302a).set(1, 6, 4, 0x33302a);
    const body = part(v);
    const w = new Vox().box(0, 0, -2, 4, 1, 4, 0xe4f7ff);
    const l = part(w, [0, 0, 0]);
    const r = part(w.flip(), [0, 0, 0]);
    l.position.set(0.1, 0.5, 0);
    r.position.set(-0.1, 0.5, 0);
    g.add(body, l, r);
    return { g, fly: 1.0, pose: (t, m) => ((l.rotation.z = 0.35 + Math.sin(t * 46) * 0.6), (r.rotation.z = -l.rotation.z), (body.rotation.x = m * 0.18)) };
  },
  frog() {
    const g = new THREE.Group();
    const c = [0x5ccf5a, 0x50c250];
    const v = new Vox().box(-4, 0, -4, 8, 4, 8, c).cut(-4, 3, -4, 1, 1, 8).cut(3, 3, -4, 1, 1, 8).box(-3, 0, 4, 6, 1, 1, 0xe9f7a8).box(-3, 2, 4, 6, 1, 1, 0x2e8b45);
    v.box(-4, 4, 1, 3, 3, 3, c).box(1, 4, 1, 3, 3, 3, c).box(-4, 5, 4, 2, 2, 1, 0xffffff).box(2, 5, 4, 2, 2, 1, 0xffffff);
    eye(v, -3, 5, 4);
    eye(v, 2, 5, 4);
    const body = part(v);
    const leg = new Vox().box(0, 0, -3, 2, 3, 5, 0x43b04a).box(0, 0, 2, 3, 1, 2, 0x43b04a);
    const l = part(leg.flip(), [0, 0, 0]);
    const r = part(leg, [0, 0, 0]);
    l.position.set(-0.36, 0, -0.1);
    r.position.set(0.36, 0, -0.1);
    g.add(body, l, r);
    return {
      g, hop: 1.0, stride: 1.9,
      pose(t, m, k) {
        const a = clamp(k.air * 1.6);
        l.rotation.x = r.rotation.x = a * 1.1;
        body.position.y = 0.05 + (a ? 0 : Math.abs(Math.sin(t * 2.4)) * 0.03);
      },
    };
  },
  turtle() {
    const g = new THREE.Group();
    const c = [0x7fd08a, 0x72c47e];
    const shell = new Vox().box(-4, 0, -5, 8, 1, 10, 0xe9d9a0).box(-4, 1, -5, 8, 2, 10, 0x2f8f7d).box(-3, 3, -4, 6, 1, 8, 0x37a18c).box(-2, 4, -3, 4, 1, 6, 0x37a18c);
    shell.cut(-4, 0, -5, 1, 3, 1).cut(3, 0, -5, 1, 3, 1).cut(-4, 0, 4, 1, 3, 1).cut(3, 0, 4, 1, 3, 1);
    shell.box(-1, 4, -2, 2, 1, 4, 0xffc93c).box(-3, 3, -1, 1, 1, 2, 0xffc93c).box(2, 3, -1, 1, 1, 2, 0xffc93c).box(-4, 1, 1, 1, 1, 2, 0x257565).box(-4, 1, -3, 1, 1, 2, 0x257565).box(3, 1, 1, 1, 1, 2, 0x257565).box(3, 1, -3, 1, 1, 2, 0x257565);
    const body = part(shell);
    const h = new Vox().box(-2, 0, 0, 4, 4, 4, c).box(-1, 0, -2, 2, 2, 2, c).box(-1, 1, 4, 2, 1, 1, 0x5cae6a);
    eye(h, -2, 2, 3);
    eye(h, 1, 2, 3);
    const head = part(h);
    head.position.set(0, 0.26, 0.5);
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => {
      const q = part(new Vox().box(-1, 0, -1, 2, 2, 3, c));
      q.position.set(x * 0.34, 0, z * 0.32);
      return q;
    });
    body.position.y = 0.16;
    g.add(body, head, ...legs);
    return {
      g, hop: 0.24, stride: 0.95,
      pose(t, m, k) {
        const s = Math.sin(t * 16) * m;
        legs.forEach((q, i) => ((q.position.y = Math.max(0, i % 3 ? s : -s) * 0.1), (q.rotation.x = k.air * 1.4 * (i < 2 ? -1 : 1))));
        head.position.z = 0.5 + Math.sin(t * 1.7) * 0.04 * (1 - m);
        head.rotation.y = Math.sin(t * 0.9) * 0.3 * (1 - m);
        body.rotation.z = s * 0.06;
      },
    };
  },
  penguin() {
    const g = new THREE.Group();
    const v = new Vox().box(-3, 0, -2, 6, 8, 5, 0x2b3557).box(-2, 0, 3, 4, 5, 1, 0xffffff).box(-2, 5, 3, 4, 2, 1, 0xffffff).cut(-3, 7, -2, 1, 1, 5).cut(2, 7, -2, 1, 1, 5);
    v.box(-1, 5, 4, 2, 1, 1, 0xff9a2e).set(-2, 6, 3, INK).set(1, 6, 3, INK).box(-4, 4, -3, 8, 1, 7, 0xff5b5b).box(2, 1, 4, 1, 3, 1, 0xff5b5b).cut(-4, 4, -3, 1, 1, 1).cut(3, 4, -3, 1, 1, 1);
    const body = part(v);
    const w = new Vox().box(0, -4, -1, 1, 4, 3, 0x222a47);
    const l = part(w, [1, 0, 0]);
    const r = part(w, [0, 0, 0]);
    l.position.set(-0.3, 0.52, 0);
    r.position.set(0.3, 0.52, 0);
    const f = new Vox().box(-1, 0, -1, 2, 1, 3, 0xff9a2e);
    const a = part(f);
    const b = part(f);
    a.position.set(-0.16, 0, 0.12);
    b.position.set(0.16, 0, 0.12);
    body.position.y = 0.1;
    g.add(body, l, r, a, b);
    return {
      g, hop: 0.28, stride: 0.75,
      pose(t, m, c) {
        const s = Math.sin(t * 15) * m;
        const w = c.wave * (2.3 + Math.sin(t * 13) * 0.45); // both flippers up: come over here
        g.children[0].rotation.z = s * 0.16 + c.wave * Math.sin(t * 6.5) * 0.1;
        l.rotation.z = -0.15 - m * 0.5 - c.air - w;
        r.rotation.z = 0.15 + m * 0.5 + c.air + w;
        a.position.y = Math.max(0, s) * 0.1;
        b.position.y = Math.max(0, -s) * 0.1;
      },
    };
  },
};

const SOUND = {
  crab: (a) => a.knock(0.5),
  drone: (a) => a.servo(0.5),
  hand: (a) => a.boing(0.45, 230),
  duck: (a) => a.quack(0.55),
  ember: (a) => a.squeak(0.45, 420),
  bee: (a) => a.buzz(0.6),
  frog: (a) => a.croak(0.6),
  penguin: (a) => a.honk(0.6),
  turtle: (a) => (a.knock(0.35), a.squeak(0.25, 300)),
};
/** Which creature lives on which island. */
const KINDS = { home: 'crab', ascension: 'drone', hand: 'hand', duck: 'duck', disc: 'ember', skills: 'bee', experience: 'frog', projects: 'turtle', contact: 'penguin' };

/** One small animal or machine per island. Once met, it joins the line behind the pointer. */
export class Creatures {
  constructor(ctx, world, names) {
    this.ctx = ctx;
    this.world = world;
    this.all = [];
    this.line = [];
    this.root = new THREE.Group();
    world.islands.forEach((isl, i) => {
      const kind = KINDS[isl.id];
      const m = MODELS[kind]();
      const g = new THREE.Group();
      g.add(m.g);
      g.visible = false;
      this.root.add(g);
      const c = {
        i, kind, isl, g, m, name: names[i], creature: true, label: names[i],
        k: i, s: -1, // where it is: on island k, or on stone s of the path from there to the next
        x: 0, z: 0, y: 0, base: 0, air: 0, vy: 0, a: 0.3, hopT: 0, hopD: 0, move: 0,
        squash: new Spring(0, 320, 14), awake: false, on: false, obj: null, seed: i * 1.7,
        clock: 0, sit: 0, wave: 0, roast: 0, rest: 0, stick: roastingStick(),
      };
      g.add(c.stick.g);
      c.onEnter = () => this.poke(c, 4.2);
      c.onClick = () => {
        this.poke(c, 7.5);
        SOUND[kind](ctx.audio);
        if (c.seated) c.roast = Math.max(c.roast, EAT);
        if (!c.awake) this.wake(c);
        for (let k = 0; k < 6; k++) ctx.particles.burst(c.x, c.y + 1, c.z, 1, [0xffffff, 0xffc93c], { speed: 1.6, up: 4, size: 0.14 });
      };
      this.all.push(c);
    });
    this.point = new THREE.Vector3(); // what the visitor points at
    this.batch = new Batch(ctx.stage, this.root);
  }

  /** The islands have been laid out: put everyone where they belong. */
  place() {
    const { islands, trail } = this.world;
    for (const c of this.all) {
      if (!c.isl.built) continue;
      const p = islands[c.k].group.position;
      if (!c.awake) {
        const n = c.isl.walk.nearest(...c.isl.nest) ?? { x: c.isl.nest[0], z: c.isl.nest[1] };
        c.x = p.x + n.x;
        c.z = p.z + n.z;
      } else if (c.s >= 0) {
        c.s = Math.min(c.s, trail[c.k].length - 1);
        ({ x: c.x, z: c.z } = trail[c.k][c.s]);
        c.hopT = 0;
      } else {
        // the island may have moved under it
        c.x += p.x - c.ox;
        c.z += p.z - c.oz;
        c.hopT = 0;
      }
      c.ox = p.x;
      c.oz = p.z;
    }
  }

  poke(c, v) {
    if (c.air > 0.05) return;
    c.vy = v;
    c.squash.kick(-3);
  }

  wake(c, quiet = false) {
    if (c.awake) return;
    c.awake = true;
    this.line = [c, ...this.line];
    if (quiet) return;
    this.poke(c, 8);
    this.ctx.audio.coin();
    this.ctx.particles.burst(c.x, c.y + 0.8, c.z, 16, [0xffc93c, 0xffffff, 0xffe08a], { speed: 2.6, up: 5 });
    this.ctx.onCollect?.(c.i);
  }

  hit(o, d) {
    let best = null;
    for (const c of this.all) {
      if (!c.g.visible) continue;
      const t = ((c.x - o.x) * d.x + (c.y + 0.5 - o.y) * d.y + (c.z - o.z) * d.z);
      const dx = o.x + d.x * t - c.x;
      const dy = o.y + d.y * t - (c.y + (c.m.fly && c.sit < 0.5 ? 1.3 : 0.5));
      const dz = o.z + d.z * t - c.z;
      if (dx * dx + dy * dy + dz * dz < 0.55 && (!best || t < best.t)) {
        c.t = t;
        best = c;
      }
    }
    return best;
  }

  update(dt, time, here) {
    const { ctx, world } = this;
    const p = ctx.pointer;
    // the creature of the island you are on wakes up once you point at the island
    const c0 = this.all[here];
    if (c0 && !c0.awake && c0.isl.ready() && c0.g.visible) {
      const l = p.local(c0.isl);
      const [w, d] = c0.isl.def.box ?? [17, 12];
      c0.wait = (c0.wait || 0) + dt * (l && Math.abs(l.x) < w && Math.abs(l.z) < d ? 1 : p.touch ? 0.6 : 0.12);
      if (c0.wait > 1.5) this.wake(c0);
    }
    // the local creature leads, everyone else keeps their place in line
    if (c0?.awake && this.line[0] !== c0) this.line = [c0, ...this.line.filter((c) => c !== c0)];

    const camp = c0?.isl.camp && (this.camp || c0.isl.ready());
    if (camp) this.gather(dt, c0);
    else this.camp = null;
    for (const c of this.all) {
      if (!camp) c.seated = false;
      c.sit = damp(c.sit, c.seated ? 1 : 0, 7, dt);
    }
    if (!camp && this.line.length) {
      const goal = this.goal(c0);
      let to = goal;
      this.line.forEach((c, j) => {
        if (!to) return;
        this.catchUp(c, goal);
        // as near as it gets when the pointer is out of reach, otherwise a little beside it
        this.steer(c, to, j ? 1.25 : goal.d > 0.6 ? 0 : 0.9, dt, j);
        to = c.hopT > 0 ? _to.set(j, c.k, c.s, c.tx, c.tz) : c;
      });
    }

    for (const c of this.all) {
      const near = c.awake || (c.isl.near && c.isl.ready());
      if (near && !c.g.visible) {
        c.g.visible = true;
        c.born = time;
      } else if (!near) c.g.visible = false;
      if (!c.g.visible) continue;
      this.draw(c, dt, time);
    }
  }

  /** The place closest to the pointer that has ground: on an island in view, or on a stone between two. */
  goal(c0) {
    const { ctx, world } = this;
    const p = ctx.pointer;
    const f = ctx.stage.focus;
    const at = this.point;
    if (p.seen && !p.away) {
      // panels that lie on the ground are part of the scene, the other controls are not
      const text = world.islands.some((isl) => isl.near && isl.taken(p.point.x - isl.group.position.x, p.point.z - isl.group.position.z));
      if (text || !p.overUi) at.copy(p.point);
      else if (Math.hypot(at.x - f.x, at.z - f.z) > 14) at.set(f.x, 0, f.z + 4);
    } else if (c0?.isl.nest) at.set(c0.isl.group.position.x + c0.isl.nest[0], 0, c0.isl.group.position.z + c0.isl.nest[1]);
    let best = null;
    world.islands.forEach((isl, k) => {
      if (!isl.near || !isl.built || isl.state === 'down') return;
      const o = isl.group.position;
      const q = isl.walk.nearest(at.x - o.x, at.z - o.z);
      if (q && !(q.d >= best?.d)) best = { k, s: -1, x: q.x + o.x, z: q.z + o.z, d: q.d };
    });
    for (const s of world.steps) {
      if (!steady(s)) continue;
      const d = Math.max(0.01, Math.hypot(s.x - at.x, s.z - at.z) - 0.7);
      if (!(d >= best?.d)) best = { k: s.k, s: s.i - 1, x: s.x, z: s.z, d };
    }
    return best;
  }

  /** Is a place far enough up or down the page to be out of view? */
  hidden(p) {
    const { stage } = this.ctx;
    return Math.abs((p.x - stage.focus.x) * stage.upv.x + (p.z - stage.focus.z) * stage.upv.z) > stage.height / stage.ppu / 2 + 2;
  }

  /** Whoever falls far behind catches up out of sight, on the stones that lead there from their side. */
  catchUp(c, to) {
    if (Math.hypot(c.x - to.x, c.z - to.z) < 24 || !this.hidden(c)) return;
    const { world } = this;
    const down = order(c) < order(to);
    const k = down && to.s < 0 ? to.k - 1 : to.k;
    const trail = world.trail[k];
    if (!trail) return;
    world.raiseSteps(k);
    const near = down ? [...trail].reverse() : trail;
    let s = near.find((o) => this.hidden(o));
    if (!s && Math.abs(order(to) - order(c)) > 150) {
      s = near[near.length - 1]; // all in view, and still an island away: it pops up like a new one
      c.g.visible = false;
    }
    if (!s || !steady(s) || (s.k * 100 + s.i - order(c)) * (down ? 1 : -1) <= 0) return;
    this.move(c, k, s.i - 1);
    c.x = s.x;
    c.z = s.z;
    c.hopT = 0;
  }

  /** Note where a creature is, or is about to be. */
  move(c, k, s) {
    const p = this.world.islands[k].group.position;
    c.k = k;
    c.s = s;
    c.ox = p.x;
    c.oz = p.z;
  }

  /**
   * On the last island nobody follows the pointer. The penguin calls everyone over, met or not,
   * and they sit down around the fire and toast marshmallows.
   */
  gather(dt, host) {
    const { isl } = host;
    const { x: fx, z: fz, seats } = isl.camp;
    const { audio } = this.ctx;
    const o = isl.group.position;
    if (!this.camp) {
      this.camp = { t: 0, hop: 0.5 };
      for (const c of this.all) if (c !== host) this.wake(c, true);
    }
    const q = this.camp;
    q.t += dt;
    if (q.t > 0.5) this.wake(host, true);
    const calling = q.t > 0.5 && q.t < CALL;
    host.wave = damp(host.wave, calling ? 1 : 0, 11, dt);
    if (calling) host.aim = -0.32; // towards the viewer
    if (calling && q.t > q.hop) {
      q.hop = q.t + 0.62;
      this.poke(host, 5.4);
      SOUND.penguin(audio);
    }
    this.all.forEach((c, i) => {
      const x = o.x + seats[i][0];
      const z = o.z + seats[i][1];
      const seat = { k: isl.index, s: -1, x, z };
      const start = c === host ? CALL : 1.3 + i * 0.16;
      if (!c.seated) this.catchUp(c, seat); // those left behind come up the stones too
      if (!c.seated && q.t > start) {
        const here = c.s < 0 && c.k === isl.index;
        const d = Math.hypot(x - c.x, z - c.z);
        if (c.hopT > 0) this.steer(c, seat, 0, dt, 9);
        else if (here && d < 0.05) {
          c.seated = true;
          c.roast = -i * 0.7;
          c.squash.kick(-3);
          audio.tick(0.4);
          audio.note(i * 2, 0.3, 'pluck');
          this.ctx.onCollect?.(c.i, true);
        } else if (here && d < 2.2) this.leap(c, x, z, 0.3, 0.8);
        else if (q.t > start + 8) {
          // nobody misses the fire: whoever is held up takes one big jump
          this.move(c, isl.index, -1);
          this.leap(c, x, z, 0.9, 5);
        } else this.steer(c, seat, 0, dt, 9);
      } else if (c.seated) {
        c.x = damp(c.x, x, 14, dt);
        c.z = damp(c.z, z, 14, dt);
        c.move = damp(c.move, 0, 10, dt);
        c.arc = 0;
        c.hopT = 0;
        c.aim = Math.atan2(o.x + fx - x, o.z + fz - z);
        c.a += turn(c.a, c.aim) * (1 - Math.exp(-9 * dt));
      } else this.steer(c, c, 0, dt, 9);
    });
  }

  /** A marshmallow goes from white to golden to brown, gets eaten, and another one takes its place. */
  toast(c, dt, time) {
    const { g, all } = c.stick;
    g.visible = c.sit > 0.05;
    if (!g.visible) return;
    if (c.seated) c.roast += dt * (c.kind === 'ember' ? 1.7 : 1);
    const t = c.roast;
    const eat = clamp((t - EAT) / 0.5) * (1 - clamp((t - EAT - 1.1) / 0.4));
    const gone = t > EAT + 0.55 && t < EAT + 1.7;
    all.forEach((m, i) => {
      m.visible = !gone && t > 0 && i === (t < 5.5 || t > EAT + 1.7 ? 0 : t < 10.5 ? 1 : 2);
      m.scale.setScalar(ease.outBack(clamp(t > EAT + 1.7 ? (t - EAT - 1.7) / 0.4 : t / 0.4), 2));
    });
    if (gone && !c.ate) {
      c.squash.kick(-2.6);
      this.ctx.particles.burst(c.x, c.y + 0.75, c.z, 5, [0xffffff, 0xe9b567], { speed: 0.9, up: 2, size: 0.08 });
      this.ctx.audio.tick(0.25);
    }
    c.ate = gone;
    if (t > EAT + 2.2) c.roast = 0.5;
    g.scale.setScalar(Math.max(0.001, c.sit));
    g.rotation.x = 0.04 + Math.sin(time * 1.3 + c.seed) * 0.05 - eat * 1.15;
    g.rotation.y = -0.1 + Math.sin(time * 0.9 + c.seed * 2) * 0.05;
  }

  /**
   * The next point on the way from a creature to a place, and how long the whole way is.
   * Between islands it leads from stone to stone; `to` is then the stone or the shore to hop to.
   */
  next(c, to) {
    const { islands, trail } = this.world;
    const w = _next;
    const dir = Math.sign(order(to) - order(c));
    const at = (x, z, far, last, hop) => Object.assign(w, { x, z, far, last, hop });
    const stay = () => at(c.x, c.z, 0, true, null);
    if (c.s < 0) {
      const isl = islands[c.k];
      if (!isl.built || isl.state === 'down') return stay();
      const o = isl.group.position;
      const { walk } = isl;
      if (!dir) {
        const r = walk.route(c.x - o.x, c.z - o.z, to.x - o.x, to.z - o.z, _route);
        return at(r.x + o.x, r.z + o.z, r.far, r.last, null);
      }
      const path = trail[dir > 0 ? c.k : c.k - 1];
      const s = path?.[dir > 0 ? 0 : path.length - 1];
      const shore = s && walk.shore(s.x - o.x, s.z - o.z);
      if (!shore) return stay();
      const rest = Math.hypot(to.x - shore.x - o.x, to.z - shore.z - o.z);
      const r = walk.route(c.x - o.x, c.z - o.z, shore.x, shore.z, _route);
      if (r.far > 0.3) return at(r.x + o.x, r.z + o.z, r.far + rest, false, null);
      return this.stone(c, s, to, w, stay);
    }
    if (!dir) return at(to.x, to.z, Math.hypot(to.x - c.x, to.z - c.z), true, null);
    const path = trail[c.k];
    let n = c.s + dir;
    // two at a time when in a hurry
    if (apart(c, to) > 9 && path[n + dir] && steady(path[n + dir])) n += dir;
    if (path[n]) return this.stone(c, path[n], to, w, stay);
    const k = n < 0 ? c.k : c.k + 1;
    const isl = islands[k];
    if (!isl.built || isl.state === 'down') return stay();
    const o = isl.group.position;
    const shore = isl.walk.shore(c.x - o.x, c.z - o.z);
    if (!shore) return stay();
    const [x, z] = [shore.x + o.x, shore.z + o.z];
    return at(x, z, Math.hypot(x - c.x, z - c.z) + Math.hypot(to.x - x, to.z - z), false, [k, -1]);
  }
  stone(c, s, to, w, stay) {
    if (!steady(s)) return stay();
    // room for two on the last one; whoever comes later waits further back
    const mates = this.line.filter((o) => o !== c && o.k === s.k && o.s === s.i - 1).length;
    if (to.k === s.k && to.s === s.i - 1 && mates > 1) return stay();
    const x = s.x + (this.line.indexOf(c) % 2 ? 0.36 : -0.36);
    return Object.assign(w, { x, z: s.z, far: Math.hypot(x - c.x, s.z - c.z) + Math.hypot(to.x - x, to.z - s.z), last: false, hop: [s.k, s.i - 1] });
  }

  /** Take c towards a place, up to `gap` from it. */
  steer(c, to, gap, dt, j) {
    const m = c.m;
    if (m.fly) return this.glide(c, to, gap, dt);
    if (c.hopT > 0) {
      c.hopT -= dt;
      const t = clamp(1 - c.hopT / c.hopD);
      c.x = lerp(c.fx, c.tx, t);
      c.z = lerp(c.fz, c.tz, t);
      c.arc = Math.sin(t * Math.PI) * c.hopH;
      if (c.hopT <= 0) this.land(c, j);
    } else {
      const w = this.next(c, to);
      const dx = w.x - c.x;
      const dz = w.z - c.z;
      const d = Math.hypot(dx, dz);
      const far = w.far - gap;
      if (far > 0.25 && d > 0.05) {
        const top = clamp(far * 3.4, 0, 19);
        if (w.hop) {
          // from stone to stone, always a whole hop
          this.move(c, ...w.hop);
          this.leap(c, w.x, w.z, clamp(d / (6 + top * 0.7), 0.17, 0.34), (m.hop ?? 0.35) * 0.6 + d * 0.22);
        } else {
          const stride = Math.min((m.stride || 1.15) * clamp(0.75 + top / 9, 0.75, 2.6), w.last ? Math.min(d, far) : d);
          this.leap(
            c, c.x + (dx / d) * stride, c.z + (dz / d) * stride,
            clamp(0.24 - top * 0.004, 0.15, 0.26) * (m.stride > 1.5 ? 1.35 : 1),
            (m.hop ?? 0.35) * clamp(stride / 1.2, 0.45, 1.3)
          );
        }
      } else {
        c.move = c.move < 0.02 ? 0 : damp(c.move, 0, 12, dt);
        c.arc = 0;
        c.rest += dt;
        if (this.ctx.pointer.seen) c.aim = m.side ? 0.3 : -0.32; // look at the viewer
        if (c.rest > 0.35) this.spread(c, to, gap);
      }
    }
    if (c.aim !== undefined) c.a += turn(c.a, c.aim) * (1 - Math.exp(-14 * dt));
  }

  /** One hop to a point, taking t seconds. */
  leap(c, x, z, t, h) {
    c.fx = c.x;
    c.fz = c.z;
    c.tx = x;
    c.tz = z;
    c.hopT = c.hopD = t;
    c.hopH = h;
    c.move = 1;
    c.rest = 0;
    c.aim = Math.atan2(x - c.x, z - c.z) + (c.m.side ? Math.PI / 2 : 0);
  }

  /** Resting on somebody's toes? Then hop aside. */
  spread(c, to, gap) {
    if (c.s >= 0 || c.sit > 0.1) return;
    const mine = this.line.indexOf(c);
    const near = (x, z) => this.line.some((o, j) => o !== c && !o.m.fly && Math.hypot((o.hopT > 0 ? o.tx : o.x) - x, (o.hopT > 0 ? o.tz : o.z) - z) < 0.85 && (j < mine || x !== c.x));
    if (!near(c.x, c.z)) return;
    c.rest = 0;
    const isl = this.world.islands[c.k];
    const o = isl.group.position;
    for (let n = 0; n < 8; n++) {
      const a = c.seed + n * 2.36;
      const x = c.x + Math.sin(a) * 0.95;
      const z = c.z + Math.cos(a) * 0.95;
      if (near(x, z) || Math.hypot(to.x - x, to.z - z) > gap + 0.24 || !isl.walk.clear(c.x - o.x, c.z - o.z, x - o.x, z - o.z)) continue;
      this.leap(c, x, z, 0.24, (c.m.hop ?? 0.35) * 0.6);
      return;
    }
  }

  /** The same for those that fly: they keep to the paths too, but without touching down. */
  glide(c, to, gap, dt) {
    const w = (c.way ??= {});
    if (c.hopT > 0) {
      // called to the fire: down onto the log
      c.hopT -= dt;
      const t = clamp(1 - c.hopT / c.hopD);
      c.x = lerp(c.fx, c.tx, t);
      c.z = lerp(c.fz, c.tz, t);
      c.arc = Math.sin(t * Math.PI) * c.hopH;
      return;
    }
    c.arc = 0;
    let d = Math.hypot(w.x - c.x, w.z - c.z);
    if (!(w.t > 0) || (d < 0.1 && !w.last)) {
      if (w.hop && d < 0.1) this.move(c, ...w.hop);
      Object.assign(w, this.next(c, to), { t: 0.12 });
      d = Math.hypot(w.x - c.x, w.z - c.z);
      w.rest = w.far - d;
    }
    w.t -= dt;
    const far = d + w.rest - gap;
    const top = clamp(far * 3.4, 0, 17);
    const k = far > 0.02 ? Math.min(top, (w.last ? Math.min(d, far) : d) / dt) : 0;
    c.move = damp(c.move, clamp(k / 5), 7, dt);
    if (d > 0.001 && k > 0) {
      c.x += ((w.x - c.x) / d) * k * dt;
      c.z += ((w.z - c.z) / d) * k * dt;
      if (k > 0.4) c.a += turn(c.a, Math.atan2(w.x - c.x, w.z - c.z)) * (1 - Math.exp(-9 * dt));
    }
  }

  land(c, j) {
    c.arc = 0;
    c.squash.kick(-2.2);
    if (j === 0) this.ctx.audio.tick(0.22);
    const g = this.world.ground(c.x, c.z);
    if (g?.wet) {
      this.ctx.particles.burst(c.x, 0, c.z, 5, [0xffffff, 0xbdf3ff], { speed: 1.4, up: 2.4, size: 0.1 });
      if (j === 0) this.ctx.audio.splash(0.25);
    }
    if (g?.step) g.step.k2.kick(-2.4);
  }

  draw(c, dt, time) {
    const g = this.world.ground(c.x, c.z);
    const h = g ? g.h : 0;
    c.base = h > c.base ? damp(c.base, h, 26, dt) : damp(c.base, h, 12, dt);
    c.vy -= 24 * dt;
    c.air = Math.max(0, c.air + c.vy * dt);
    if (c.air === 0 && c.vy < 0) {
      if (c.vy < -3) c.squash.kick(-2.5);
      c.vy = 0;
    }
    const m = c.m;
    const arc = c.arc || 0;
    const hover = m.fly ? (m.fly + Math.sin(time * 2.6 + c.seed) * 0.12) * (1 - c.sit) : 0;
    c.clock += dt * (m.fly ? 1 - c.sit * 0.93 : 1); // wings and rotors rest while sitting
    c.y = c.base + c.air + arc;
    const s = c.squash.step(dt) * 0.12;
    const born = clamp((time - c.born) / 0.4);
    const k = ease.outBack(born, 2.2) * (c.kind === 'penguin' ? 1.05 : 1);
    c.g.position.set(c.x, c.y + hover, c.z);
    c.g.scale.set(k * (1 - s), k * (1 + s), k * (1 - s));
    c.g.rotation.y = c.a;
    const air = c.air;
    c.air = air + arc;
    m.pose(c.clock + c.seed, c.move, c);
    c.air = air;
    this.toast(c, dt, time);
  }
}
const CALL = 3.6; // seconds the penguin spends calling everyone
const EAT = 13; // seconds until a marshmallow is done

// places in the order of the way down the page: islands and the stones between them
const order = (p) => p.k * 100 + p.s + 1;
const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const steady = (s) => s.t - s.wait > 0.8; // a stone that has come to rest
const _next = {};
const _route = {};
/** Where each one in line is about to land. */
const _to = { all: [], set(j, k, s, x, z) { return Object.assign((this.all[j] ??= {}), { k, s, x, z }); } };

let rod;
let mallows;
/** A stick with a marshmallow in three states: white, golden and brown. */
function roastingStick() {
  rod ??= new Shape(new Vox().box(0, 0, 0, 1, 1, 17, (x, y, z) => (z % 5 === 3 ? 0x5a3820 : 0x7a4f2c)), { s: S, at: [0.5, 0.5, 0], jitter: 0.03 });
  mallows ??= [[0xffffff, 0xf4f0ea], [0xf0c274, 0xe4b05c], [0x9a5f30, 0x84502a]].map((c) => new Shape(new Vox().box(-2, -2, 0, 4, 4, 4, c), { s: 0.075, jitter: 0.02 }));
  const g = new THREE.Group();
  const stick = new Part(rod);
  stick.scale.set(0.55, 0.55, 1);
  g.add(stick);
  const all = mallows.map((m) => {
    const p = new Part(m);
    p.position.z = 1.6;
    g.add(p);
    return p;
  });
  g.position.set(0.3, 0.36, 0.3);
  g.visible = false;
  return { g, all };
}
