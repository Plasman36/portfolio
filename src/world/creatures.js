import * as THREE from 'three';
import { Vox, glow, voxGeometry } from '../voxel/vox.js';
import { cloud } from '../voxel/kit.js';
import { MAT } from '../core/materials.js';
import { Spring, clamp, damp, ease, turn } from '../core/utils.js';

const S = 0.1;
const part = (vox, at = [0, 0, 0], s = S) => {
  const m = new THREE.Mesh(voxGeometry(vox, { s, at, jitter: 0.03 }), MAT.vox);
  m.castShadow = m.receiveShadow = true;
  return m;
};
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
        const w = Math.sin(t * (m ? 14 : 2.4));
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
        const s = m ? Math.sin(t * 17) : 0;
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
        g.children[0].rotation.z = s * 0.16;
        l.rotation.z = -0.15 - m * 0.5 - c.air;
        r.rotation.z = 0.15 + m * 0.5 + c.air;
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
};
export const KINDS = ['crab', 'drone', 'hand', 'duck', 'ember', 'bee', 'frog', 'penguin'];

/** One small animal or machine per island. Once met, it joins the line behind the pointer. */
export class Creatures {
  constructor(ctx, world, names) {
    this.ctx = ctx;
    this.world = world;
    this.all = [];
    this.line = [];
    world.islands.forEach((isl, i) => {
      const kind = KINDS[i];
      const m = MODELS[kind]();
      const g = new THREE.Group();
      g.add(m.g);
      g.visible = false;
      ctx.stage.scene.add(g);
      const c = {
        i, kind, isl, g, m, name: names[i], creature: true, label: names[i],
        x: 0, z: 0, y: 0, base: 0, air: 0, vy: 0, a: 0.3, hopT: 0, hopD: 0, move: 0,
        squash: new Spring(0, 320, 14), awake: false, on: false, obj: null, seed: i * 1.7,
      };
      c.onEnter = () => this.poke(c, 4.2);
      c.onClick = () => {
        this.poke(c, 7.5);
        SOUND[kind](ctx.audio);
        if (!c.awake) this.wake(c);
        for (let k = 0; k < 6; k++) ctx.particles.burst(c.x, c.y + 1, c.z, 1, [0xffffff, 0xffc93c], { speed: 1.6, up: 4, size: 0.14 });
      };
      this.all.push(c);
    });
    const pg = [1, 2].map((s) => voxGeometry(cloud(s, 5), { s: 0.16, at: [0, 3, 0], jitter: 0.01 }));
    this.puffs = Array.from({ length: 16 }, (_, i) => {
      const m = new THREE.Mesh(pg[i % 2], MAT.vox);
      m.visible = false;
      m.receiveShadow = true;
      ctx.stage.scene.add(m);
      return { m, t: 9 };
    });
    this.pi = 0;
  }

  /** Put every creature back on its own island. */
  place() {
    for (const c of this.all) {
      if (c.awake) continue;
      const [x, z] = c.isl.nest;
      c.x = c.isl.group.position.x + x;
      c.z = c.isl.group.position.z + z;
    }
  }

  poke(c, v) {
    if (c.air > 0.05) return;
    c.vy = this.ctx.reduced ? 0 : v;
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
      const dy = o.y + d.y * t - (c.y + (c.m.fly ? 1.3 : 0.5));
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
      c0.wait = (c0.wait || 0) + dt * (l && Math.hypot(l.x, l.z) < 17 ? 1 : p.touch ? 0.6 : 0.12);
      if (c0.wait > 1.5) this.wake(c0);
    }
    // the local creature leads, everyone else keeps their place in line
    if (c0?.awake && this.line[0] !== c0) this.line = [c0, ...this.line.filter((c) => c !== c0)];

    const f = ctx.stage.focus;
    const lead = _t;
    if (p.seen && !p.away) {
      if (!p.overUi) lead.copy(p.point);
      else if (Math.hypot(lead.x - f.x, lead.z - f.z) > 14) lead.set(f.x, 0, f.z + 4);
    } else if (c0) lead.set(c0.isl.group.position.x + c0.isl.nest[0], 0, c0.isl.group.position.z + c0.isl.nest[1]);

    let px = lead.x;
    let pz = lead.z;
    this.line.forEach((c, j) => {
      const gap = j === 0 ? 0.9 : 1.25;
      let dx = px - c.x;
      let dz = pz - c.z;
      let d = Math.hypot(dx, dz);
      if (d > 34) {
        // left far behind by a jump in the menu: catch up just off screen
        c.x = px - (dx / d) * 16;
        c.z = pz - (dz / d) * 16;
        dx = px - c.x;
        dz = pz - c.z;
        d = 16;
      }
      this.steer(c, dx, dz, d, gap, dt, j);
      px = c.x;
      pz = c.z;
    });

    for (const c of this.all) {
      const near = c.awake || (c.isl.near && c.isl.ready());
      if (near && !c.g.visible) {
        c.g.visible = true;
        c.born = time;
      } else if (!near) c.g.visible = false;
      if (!c.g.visible) continue;
      this.draw(c, dt, time);
    }

    for (const q of this.puffs) {
      if (q.t > 1.1) {
        q.m.visible = false;
        continue;
      }
      q.t += dt;
      const k = q.t / 1.1;
      q.m.visible = true;
      q.m.scale.setScalar(Math.max(0.01, k < 0.15 ? ease.outBack(k / 0.15) : 1 - Math.max(0, k - 0.45) / 0.55));
      q.m.position.y = q.y - k * k * 0.7;
    }
  }

  steer(c, dx, dz, d, gap, dt, j) {
    const m = c.m;
    const far = d - gap;
    const top = clamp(far * 3.4, 0, 19);
    if (m.fly) {
      const k = far > 0 ? Math.min(top, far / dt) : 0;
      c.move = damp(c.move, clamp(k / 5), 7, dt);
      if (d > 0.01 && k > 0) {
        c.x += (dx / d) * k * dt;
        c.z += (dz / d) * k * dt;
      }
      if (k > 0.4) c.a += turn(c.a, Math.atan2(dx, dz)) * (1 - Math.exp(-9 * dt));
      return;
    }
    if (c.hopT > 0) {
      c.hopT -= dt;
      const t = clamp(1 - c.hopT / c.hopD);
      c.x = c.fx + (c.tx - c.fx) * t;
      c.z = c.fz + (c.tz - c.fz) * t;
      c.arc = Math.sin(t * Math.PI) * c.hopH;
      if (c.hopT <= 0) this.land(c, j);
    } else if (far > 0.25) {
      const stride = Math.min((m.stride || 1.15) * clamp(0.75 + top / 9, 0.75, 2.6), far);
      c.hopD = clamp(0.24 - top * 0.004, 0.15, 0.26) * (m.stride > 1.5 ? 1.35 : 1);
      c.hopT = c.hopD;
      c.fx = c.x;
      c.fz = c.z;
      let tx = c.x + (dx / d) * stride;
      let tz = c.z + (dz / d) * stride;
      // step around trees, rocks and signs
      const g = this.world.ground(tx, tz);
      if (g?.isl)
        for (const [sx, sz, r] of g.isl.solids) {
          const ex = g.lx - sx;
          const ez = g.lz - sz;
          const q = Math.hypot(ex, ez);
          const R = r + 0.45;
          if (q < R) {
            tx += (ex / (q || 1)) * (R - q) - (ez / (q || 1)) * 0.3;
            tz += (ez / (q || 1)) * (R - q) + (ex / (q || 1)) * 0.3;
          }
        }
      c.tx = tx;
      c.tz = tz;
      c.hopH = (m.hop ?? 0.35) * clamp(stride / 1.2, 0.45, 1.3) * (this.ctx.reduced ? 0.25 : 1);
      const face = Math.atan2(dx, dz) + (m.side ? Math.PI / 2 : 0);
      c.aim = face;
      c.move = 1;
      const land = this.world.ground(tx, tz);
      if (!land) {
        const q = this.puffs[this.pi++ % this.puffs.length];
        q.t = 0;
        q.y = -0.05;
        q.m.position.set(tx, 0, tz);
      }
    } else {
      c.move = damp(c.move, 0, 10, dt);
      c.arc = 0;
      if (this.ctx.pointer.seen && far < 0.3) c.aim = m.side ? 0.3 : -0.32; // look at the viewer
    }
    if (c.aim !== undefined) c.a += turn(c.a, c.aim) * (1 - Math.exp(-14 * dt));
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
    const hover = m.fly ? m.fly + (this.ctx.reduced ? 0 : Math.sin(time * 2.6 + c.seed) * 0.12) : 0;
    c.y = c.base + c.air + arc;
    const s = c.squash.step(dt) * 0.12;
    const born = clamp((time - c.born) / 0.4);
    const k = ease.outBack(born, 2.2) * (c.kind === 'penguin' ? 1.05 : 1);
    c.g.position.set(c.x, c.y + hover, c.z);
    c.g.scale.set(k * (1 - s), k * (1 + s), k * (1 - s));
    c.g.rotation.y = c.a;
    const air = c.air;
    c.air = air + arc;
    m.pose(this.ctx.reduced ? 0 : time + c.seed, c.move, c);
    c.air = air;
  }

  /** Model only, for the pictures in the menu. */
  portrait(i) {
    const m = MODELS[KINDS[i]]();
    m.pose(0.35, 0, { air: 0 });
    m.g.rotation.y = -0.25;
    return m.g;
  }
}
const _t = new THREE.Vector3();
