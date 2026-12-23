import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Station } from '../station.js';
import { Kit } from '../kit.js';
import { clamp, range, lerp, ease, rng, noise1 } from '../../core/utils.js';

// playfield, in metres from its bottom-left corner
const AW = 6;
const AH = 3.3;
const AX0 = -AW / 2;
const AY0 = 1.55;
const PLATS = [
  { x0: 0, x1: AW, y: 0 },
  { x0: 0.25, x1: 1.75, y: 0.8 },
  { x0: 4.25, x1: 5.75, y: 0.8 },
  { x0: 2.1, x1: 3.9, y: 1.55 },
  { x0: 0.5, x1: 1.8, y: 2.3 },
  { x0: 4.2, x1: 5.5, y: 2.3 },
];
const SPAWNS = [
  [0.6, 0],
  [5.4, 0],
  [1.1, 2.3],
  [4.8, 2.3],
];
const GRAV = 14;
const RUN = 3.1;
const JUMP = 6.4;
const SHOT = 9.5;
const BW = 0.22; // half width of a bot
const BH = 0.54;

// the network the camera leaves through
const LAYER_Z = [-3.6, -5.8, -8.0, -10.2];
const COLS = [-2.25, -0.75, 0.75, 2.25];
const ROWS = [1.9, 3.3, 4.7];
const PER = COLS.length * ROWS.length;

/**
 * Station 05. Two bots in a platform arena, playing each other. Their skill is
 * a function of scroll: untrained at the start, sharp by the end. Behind them
 * hangs the network, which the camera flies through on its way out.
 */
export class SelfPlay extends Station {
  constructor(ctx, index) {
    super(ctx, index);
    const { mats } = ctx;
    this.buildDeck();
    this.rand = rng(909);
    this._v = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this._c = new THREE.Color();
    this.focus = false;

    // ---- arena frame and platforms
    const k = new Kit();
    k.box('steelDark', AW + 0.5, AY0 - 1.0 - 0.02, 0.9, 0, (AY0 + 1.0) / 2 - 0.01, 0);
    k.box('hazard', AW + 0.52, 0.1, 0.02, 0, 1.2, 0.46);
    for (const sx of [-1, 1]) {
      k.box('steelDark', 0.22, AH + 0.5, 0.5, sx * (AW / 2 + 0.14), AY0 + AH / 2 + 0.1, 0);
      k.box('orange', 0.24, 0.3, 0.52, sx * (AW / 2 + 0.14), AY0 + AH + 0.2, 0);
      k.box('orange', 0.24, 0.3, 0.52, sx * (AW / 2 + 0.14), AY0 + 0.15, 0);
      k.box('glowSoft', 0.02, AH - 0.5, 0.04, sx * (AW / 2 + 0.02), AY0 + AH / 2, 0.2);
    }
    k.box('steelDark', AW + 0.5, 0.22, 0.5, 0, AY0 + AH + 0.34, 0);
    for (let i = 1; i < PLATS.length; i++) {
      const p = PLATS[i];
      const w = p.x1 - p.x0;
      const cx = AX0 + (p.x0 + p.x1) / 2;
      k.box('steelDark', w, 0.14, 0.5, cx, AY0 + p.y - 0.07, 0);
      k.box('glowSoft', w, 0.016, 0.02, cx, AY0 + p.y - 0.004, 0.252);
      k.box('black', 0.05, 0.14, 0.52, cx - w / 2, AY0 + p.y - 0.07, 0);
      k.box('black', 0.05, 0.14, 0.52, cx + w / 2, AY0 + p.y - 0.07, 0);
    }
    k.box('glowSoft', AW, 0.016, 0.02, 0, AY0 - 0.006, 0.44);
    this.group.add(k.build(mats, { name: 'arena' }));

    // ---- bots
    const bodyGeo = new RoundedBoxGeometry(BW * 2, BH, 0.36, 3, 0.09);
    const visorGeo = new THREE.BoxGeometry(0.2, 0.09, 0.37);
    const gunGeo = new THREE.BoxGeometry(0.26, 0.075, 0.09);
    const footGeo = new THREE.BoxGeometry(0.13, 0.07, 0.16);
    this.bots = [0, 1].map((i) => {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: i ? 0xdfe1e0 : 0xff5e14, roughness: 0.45, metalness: 0.05 });
      const body = new THREE.Mesh(bodyGeo, mat);
      body.position.y = BH / 2 + 0.03;
      body.castShadow = true;
      const visor = new THREE.Mesh(visorGeo, new THREE.MeshBasicMaterial());
      visor.position.set(0.13, BH * 0.68, 0);
      const gun = new THREE.Mesh(gunGeo, mats.black);
      gun.position.set(0.28, BH * 0.42, 0.1);
      const feet = [-1, 1].map((s) => {
        const f = new THREE.Mesh(footGeo, mats.black);
        f.position.set(s * 0.1, 0.035, 0);
        g.add(f);
        return f;
      });
      g.add(body, visor, gun);
      this.subject.add(g);
      return {
        obj: g,
        body,
        mat,
        visor,
        feet,
        x: SPAWNS[i][0],
        y: 0,
        vx: 0,
        vy: 0,
        face: i ? -1 : 1,
        ground: true,
        alive: true,
        respawn: 0,
        safe: 0,
        cd: 0.5 + i * 0.3,
        think: 0,
        goalX: SPAWNS[i][0],
        wantY: 0,
        drop: 0,
        squash: 0,
        step: 0,
        recoil: 0,
      };
    });

    const shotGeo = new THREE.BoxGeometry(0.34, 0.06, 0.06);
    this.shotMats = [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()];
    this.shotMats[0].color.setRGB(8, 1.6, 0.2);
    this.shotMats[1].color.setRGB(3.6, 3.8, 4.4);
    this.bullets = Array.from({ length: 14 }, () => {
      const m = new THREE.Mesh(shotGeo, this.shotMats[0]);
      m.visible = false;
      this.subject.add(m);
      return { mesh: m, alive: false, x: 0, y: 0, vx: 0, owner: 0, seen: false };
    });

    // ---- the network
    const posts = new Kit();
    LAYER_Z.forEach((z, l) => {
      for (const sx of [-1, 1]) {
        posts.box('steelDark', 0.12, 5.6, 0.12, sx * 3.15, 2.8, z);
        posts.box('steelDark', 0.4, 0.04, 0.4, sx * 3.15, 0.02, z);
      }
      posts.box('steelDark', 6.42, 0.12, 0.12, 0, 5.6, z);
      posts.box(l === LAYER_Z.length - 1 ? 'orange' : 'steelDark', 6.42, 0.03, 0.14, 0, 5.52, z);
    });
    this.group.add(posts.build(mats, { name: 'net-frames' }));

    const nodeCount = LAYER_Z.length * PER;
    this.nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), nodeCount);
    const m = new THREE.Matrix4();
    const nodePos = [];
    LAYER_Z.forEach((z) => {
      for (const y of ROWS) for (const x of COLS) nodePos.push([x, y, z]);
    });
    nodePos.forEach((p, i) => {
      m.makeTranslation(p[0], p[1], p[2]);
      this.nodes.setMatrixAt(i, m);
      this.nodes.setColorAt(i, this._c.setRGB(0.2, 0.2, 0.25));
    });
    this.nodes.frustumCulled = false;
    this.subject.add(this.nodes);
    this.nodeSeed = nodePos.map(() => this.rand());
    this.act = new Float32Array(4); // left, right, jump, shoot

    const lines = [];
    const tAttr = [];
    const seed = [];
    const link = (a, b) => {
      lines.push(...a, ...b);
      tAttr.push(0, 1);
      const s0 = this.rand();
      const s1 = this.rand();
      seed.push(s0, s1, s0, s1);
    };
    // observations: from the arena into the first layer
    for (let i = 0; i < PER; i++) {
      const src = [AX0 + (0.5 + (i % 4)) * (AW / 4), AY0 + 0.5 + Math.floor(i / 4) * 1.1, -0.3];
      link(src, nodePos[i]);
    }
    for (let l = 0; l < LAYER_Z.length - 1; l++) {
      for (let a = 0; a < PER; a++) for (let b = 0; b < PER; b++) link(nodePos[l * PER + a], nodePos[(l + 1) * PER + b]);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    lg.setAttribute('aT', new THREE.Float32BufferAttribute(tAttr, 1));
    lg.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 2));
    this.netUniforms = { uTime: ctx.uTime, uLevel: { value: 0 }, uOn: { value: 0 } };
    this.links = new THREE.LineSegments(
      lg,
      new THREE.ShaderMaterial({
        uniforms: this.netUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aT;
          attribute vec2 aSeed;
          varying float vT;
          varying vec2 vSeed;
          varying float vDepth;
          void main() {
            vT = aT;
            vSeed = aSeed;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime, uLevel, uOn;
          varying float vT;
          varying vec2 vSeed;
          varying float vDepth;
          void main() {
            float head = fract(uTime * (0.3 + vSeed.x * 0.5) + vSeed.x * 7.0);
            float pulse = exp(-pow((vT - head) * 7.0, 2.0));
            // training prunes the weak links and strengthens the ones that matter
            float strong = smoothstep(0.6, 0.92, vSeed.y);
            float w = mix(0.11, mix(0.02, 1.0, strong), uLevel);
            vec3 c = mix(vec3(0.5, 0.64, 0.9), vec3(4.2, 1.0, 0.16), strong * uLevel);
            float near = smoothstep(0.3, 2.2, vDepth);
            gl_FragColor = vec4(c * (w * 0.3 + pulse * w * 1.7) * uOn * near, 1.0);
          }
        `,
      })
    );
    this.links.frustumCulled = false;
    this.links.layers.set(1);
    this.subject.add(this.links);
  }

  shots() {
    return [
      ...this.entryShots(),
      { t: 0.17, p: [1.5, 3.3, 10.6], l: [-2.1, 3.15, 0], fov: 38, w: 8.5, hold: 0.5, dwell: 0.08 },
      { t: 0.47, p: [-3.6, 4.0, 8.8], l: [1.9, 3.3, -1.6], fov: 38, w: 8, hold: 0.5, dwell: 0.08 },
      { t: 0.75, p: [2.3, 3.1, 7.6], l: [-1.5, 3.1, 0], fov: 38, w: 7.5, hold: 0.5, dwell: 0.045 },
      { t: 0.85, p: [0.15, 4.05, 1.4], l: [0, 3.2, -9], fov: 50, hold: 0.15, cx: null },
      this.exitShot(0.42),
    ];
  }

  light() {
    return { pos: [-3.5, 10.2, 8], target: [0, 3, 0], intensity: 420, angle: 0.62, color: 0xfff1e0 };
  }

  chance(rate, dt) {
    return this.rand() < 1 - Math.exp(-rate * dt);
  }

  spawn(bot, foe) {
    // come back as far from the other bot as possible
    let best = SPAWNS[0];
    let far = -1;
    for (const s of SPAWNS) {
      const d = Math.abs(s[0] - foe.x) + Math.abs(s[1] - foe.y) * 0.5;
      if (d > far) {
        far = d;
        best = s;
      }
    }
    bot.x = best[0];
    bot.y = best[1];
    bot.vx = bot.vy = 0;
    bot.alive = true;
    bot.safe = 0.7;
    bot.ground = true;
    bot.cd = 0.5;
  }

  fire(bot, i) {
    const b = this.bullets.find((x) => !x.alive);
    if (!b) return;
    b.alive = true;
    b.owner = i;
    b.x = bot.x + bot.face * 0.4;
    b.y = bot.y + BH * 0.42;
    b.vx = bot.face * SHOT;
    b.seen = false;
    b.mesh.material = this.shotMats[i === 0 ? 0 : this.veteran ? 1 : 0];
    bot.recoil = 1;
    if (i === 0) this.act[3] = 1;
    if (this.focus) this.ctx.audio.play('laser', { gain: 0.28, rate: i ? 0.85 : 1.1 });
  }

  think(bot, foe, i, skill, dt) {
    const r = this.rand;
    bot.think -= dt;
    if (bot.think <= 0) {
      bot.think = lerp(1.5, 0.3, skill) * (0.6 + r() * 0.8);
      if (r() < skill && foe.alive) {
        // deliberate: hold shooting range, on the other bot's level
        const side = bot.x < foe.x ? -1 : 1;
        bot.goalX = clamp(foe.x + side * (1.5 + r() * 0.9), 0.3, AW - 0.3);
        bot.wantY = foe.y;
      } else {
        bot.goalX = 0.4 + r() * (AW - 0.8);
        bot.wantY = r() < 0.45 ? bot.y + 1 : r() < 0.5 ? bot.y - 1 : bot.y;
      }
    }
    const dx = bot.goalX - bot.x;
    const want = clamp(dx * 4, -1, 1) * RUN;
    bot.vx += (want - bot.vx) * (1 - Math.exp(-10 * dt));
    if (i === 0) {
      if (want < -0.5) this.act[0] = 1;
      if (want > 0.5) this.act[1] = 1;
    }
    if (skill > 0.3 && foe.alive) bot.face = foe.x > bot.x ? 1 : -1;
    else if (Math.abs(bot.vx) > 0.4) bot.face = Math.sign(bot.vx);

    let jump = false;
    if (bot.ground) {
      if (bot.wantY > bot.y + 0.3 && this.chance(2.5 + skill * 5, dt)) jump = true;
      if (this.chance((1 - skill) * 0.9, dt)) jump = true;
      if (bot.wantY < bot.y - 0.3 && bot.y > 0.1 && this.chance(2 + skill * 4, dt)) bot.drop = 0.28;
    }
    // see a shot coming on this level: jump it
    for (const b of this.bullets) {
      if (!b.alive || b.owner === i || b.seen) continue;
      const toward = Math.sign(b.vx) === Math.sign(bot.x - b.x);
      if (toward && Math.abs(b.y - (bot.y + BH * 0.45)) < 0.3 && Math.abs(b.x - bot.x) < 1.7) {
        b.seen = true;
        if (bot.ground && r() < skill * 0.92) jump = true;
      }
    }
    if (jump && bot.ground) {
      bot.vy = JUMP;
      bot.ground = false;
      bot.squash = -0.35;
      if (i === 0) this.act[2] = 1;
    }

    bot.cd -= dt;
    if (bot.cd <= 0 && foe.alive) {
      const aligned = Math.abs(foe.y - bot.y) < 0.3 && Math.sign(foe.x - bot.x) === bot.face;
      if ((aligned && this.chance(3 + skill * 14, dt)) || (!aligned && this.chance((1 - skill) * 1.1, dt))) {
        this.fire(bot, i);
        bot.cd = lerp(1.2, 0.42, skill);
      }
    }
  }

  physics(bot, dt) {
    bot.drop -= dt;
    bot.vy -= GRAV * dt;
    const y0 = bot.y;
    bot.x = clamp(bot.x + bot.vx * dt, BW, AW - BW);
    bot.y += bot.vy * dt;
    bot.ground = false;
    if (bot.vy <= 0) {
      for (let p = 0; p < PLATS.length; p++) {
        const pl = PLATS[p];
        if (p > 0 && bot.drop > 0) continue;
        if (bot.x > pl.x0 - BW * 0.5 && bot.x < pl.x1 + BW * 0.5 && y0 >= pl.y - 1e-3 && bot.y <= pl.y) {
          if (bot.vy < -3) bot.squash = 0.4;
          bot.y = pl.y;
          bot.vy = 0;
          bot.ground = true;
          break;
        }
      }
    }
  }

  update(t, dt, time) {
    const { ctx } = this;
    this.focus = t > -0.04 && t < 0.98 && !this.cues.muted;
    const train = ease.smooth(range(t, 0.33, 0.6));
    this.veteran = t > 0.63;
    const skills = [lerp(0.08, 1, train), this.veteran ? 0.45 : lerp(0.08, 1, train)];
    const [a, b] = this.bots;
    // the sparring partner swaps from a copy of the agent to a "veteran"
    b.mat.color.setHex(this.veteran ? 0xdfe1e0 : 0xff5e14);

    const step = Math.min(dt, 0.033);
    for (let i = 0; i < 2; i++) {
      const bot = this.bots[i];
      const foe = this.bots[1 - i];
      if (!bot.alive) {
        bot.respawn -= step;
        if (bot.respawn <= 0) this.spawn(bot, foe);
      } else {
        bot.safe -= step;
        this.think(bot, foe, i, skills[i], step);
        this.physics(bot, step);
      }
      // draw
      const o = bot.obj;
      o.visible = bot.alive && (bot.safe <= 0 || Math.sin(time * 40) > 0);
      o.position.set(AX0 + bot.x - bot.face * bot.recoil * 0.05, AY0 + bot.y, 0);
      bot.squash *= Math.exp(-step * 9);
      bot.recoil *= Math.exp(-step * 14);
      const sq = bot.squash;
      o.scale.set(bot.face * (1 + sq * 0.5), 1 - sq * 0.5, 1);
      bot.step += Math.abs(bot.vx) * step * 9;
      const run = bot.ground ? Math.min(1, Math.abs(bot.vx) / RUN) : 0;
      bot.feet[0].position.y = 0.035 + Math.max(0, Math.sin(bot.step)) * 0.06 * run;
      bot.feet[1].position.y = 0.035 + Math.max(0, -Math.sin(bot.step)) * 0.06 * run;
      const v = 1.4 + bot.recoil * 5;
      if (i === 0 || !this.veteran) bot.visor.material.color.setRGB(v * 2.4, v * 2.4, v * 2.6);
      else bot.visor.material.color.setRGB(v * 0.2, v * 0.24, v * 0.3);
    }

    for (const bl of this.bullets) {
      if (!bl.alive) {
        bl.mesh.visible = false;
        continue;
      }
      bl.x += bl.vx * step;
      const foe = this.bots[1 - bl.owner];
      let gone = bl.x < 0 || bl.x > AW;
      let hit = false;
      if (!gone && foe.alive && foe.safe <= 0 && Math.abs(bl.x - foe.x) < BW + 0.1 && bl.y > foe.y && bl.y < foe.y + BH) {
        hit = true;
        gone = true;
      }
      if (gone) {
        bl.alive = false;
        bl.mesh.visible = false;
        this._v.set(AX0 + clamp(bl.x, 0, AW), AY0 + bl.y, 0).add(this.origin);
        ctx.sparks.emit(this._v, this._d.set(-Math.sign(bl.vx), 0.4, 0.3), hit ? 22 : 4, { speed: hit ? 4.5 : 2, spread: 0.9, life: hit ? 0.8 : 0.3, floorY: AY0 });
        if (hit) {
          foe.alive = false;
          foe.respawn = 0.9;
          if (this.focus) {
            ctx.audio.play('zap', { gain: 0.7, rate: bl.owner ? 0.8 : 1.15 });
            ctx.rig.kick(0.09);
          }
        }
        continue;
      }
      bl.mesh.visible = true;
      bl.mesh.position.set(AX0 + bl.x, AY0 + bl.y, 0.06);
    }

    // ---- network
    const on = range(t, -0.02, 0.1);
    this.netUniforms.uOn.value = on;
    this.netUniforms.uLevel.value = train;
    const c = this._c;
    const total = this.nodeSeed.length;
    for (let i = 0; i < total; i++) {
      const s = this.nodeSeed[i];
      const layer = Math.floor(i / PER);
      let lum = (0.35 + 0.65 * Math.max(0, noise1(time * (0.8 + s * 2.2) + s * 50))) * on;
      const strong = s > lerp(0, 0.55, train) ? 1 : 0.18;
      lum *= strong;
      let hot = 0;
      if (layer === LAYER_Z.length - 1) {
        const k = i % PER;
        if (k >= 4 && k < 8) hot = this.act[k - 4];
      }
      c.setRGB(lum * 1.5 + hot * 8, lum * 1.7 + hot * 1.6, lum * 2.2 + hot * 0.2);
      this.nodes.setColorAt(i, c);
    }
    this.nodes.instanceColor.needsUpdate = true;
    for (let i = 0; i < 4; i++) this.act[i] *= Math.exp(-step * 7);
  }
}
