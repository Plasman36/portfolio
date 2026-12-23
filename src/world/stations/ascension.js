import * as THREE from 'three';
import { Station } from '../station.js';
import { Kit } from '../kit.js';
import { buildDrone, makeNetPanel, CAGE } from './drone.js';
import { canvasTexture, FONT_DISPLAY, FONT_MONO } from '../materials.js';
import { clamp, range, lerp, win, ease, noise1 } from '../../core/utils.js';

const S = 1.7; // the drone is modelled at 1:1 (2 m across) and shown a little larger
const STAND_Y = 2.55;
const YAW = 2.55; // muzzle points down the line and a little to the right
const TARGET = new THREE.Vector3(1.95, 2.08, -2.9);
const BALL_FLIGHT = 0.26;
const TUBE_TIME = 0.2;
const SHOT_FLIGHT = 0.28; // ~6 m at 80 km/h

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _d = new THREE.Vector3();

/**
 * Station 02. The gunner drone: assembled from an exploded view, six hopper
 * designs tried in turn, the indexer feeding at two balls a second (with a jam
 * to clear), the net cage taking hits, then lift-off.
 */
export class Ascension extends Station {
  constructor(ctx, index) {
    super(ctx, index);
    const { mats } = ctx;
    this.buildDeck();

    // ---- the drone
    const d = buildDrone(mats);
    this.drone = d;
    d.root.scale.setScalar(S);
    d.root.position.set(0, STAND_Y, 0);
    d.root.rotation.y = YAW;
    this.subject.add(d.root);
    d.parts.forEach((p, i) => (p.userData.id = i));

    // net panels live on the cage
    const { hx, hz, y0, y1 } = CAGE;
    const h = y1 - y0;
    const yc = (y0 + y1) / 2;
    const side = (w, x, z, ry) => {
      const n = makeNetPanel(w, h, ctx);
      n.position.set(x, yc, z);
      n.rotation.y = ry;
      d.cage.add(n);
      return n;
    };
    this.nets = [
      side(hx * 2, 0, hz, 0),
      side(hx * 2, 0, -hz, Math.PI),
      side(hz * 2, hx, 0, Math.PI / 2),
      side(hz * 2, -hx, 0, -Math.PI / 2),
    ];
    const top = makeNetPanel(hx * 2, hz * 2, ctx);
    top.position.set(0, y1, 0);
    top.rotation.x = -Math.PI / 2;
    d.cage.add(top);
    this.nets.push(top);
    for (const n of this.nets) n.layers.set(1);

    // hoppers v1..v5 end up on the rack, so they live in station space
    this.slotPos = new THREE.Vector3().copy(d.hopperSlot).multiplyScalar(S).applyAxisAngle(new THREE.Vector3(0, 1, 0), YAW).add(d.root.position);
    this.rack = [];
    for (let i = 0; i < 5; i++) {
      const hop = d.hoppers[i];
      this.subject.add(hop);
      hop.scale.setScalar(S);
      this.rack.push(new THREE.Vector3(-4.05 + i * 0.68, 1.43, 2.75));
    }

    // ---- stand, rack, target, pendant
    const k = new Kit();
    const topY = STAND_Y - 0.4 * S;
    k.cyl('steelDark', 0.82, 0.06, 0, topY - 0.03, 0, 0, 0, 0, 40);
    k.cyl('hazard', 0.83, 0.05, 0, topY - 0.09, 0, 0, 0, 0, 40);
    k.cyl('steelDark', 0.13, topY - 1.1, 0, (topY + 1.0) / 2 - 0.05, 0, 0, 0, 0, 16);
    k.cyl('steelDark', 0.5, 0.08, 0, 1.04, 0, 0, 0, 0, 28);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      k.tube('steelDark', 0.03, [Math.cos(a) * 0.45, 1.08, Math.sin(a) * 0.45], [Math.cos(a) * 0.12, topY - 0.2, Math.sin(a) * 0.12], 6);
    }
    // rack for the retired hoppers
    k.box('steelDark', 3.5, 0.38, 0.74, -2.69, 1.19, 2.75);
    k.box('steel', 3.56, 0.03, 0.8, -2.69, 1.395, 2.75);
    k.box('hazard', 3.56, 0.08, 0.02, -2.69, 1.33, 3.13);
    for (let i = 0; i < 5; i++) k.cyl('black', 0.26, 0.03, -4.05 + i * 0.68, 1.42, 2.75, 0, 0, 0, 24);
    this.group.add(k.build(mats, { name: 'drone-stand' }));

    const tg = new Kit();
    tg.cyl('steelDark', 0.5, 0.05, 0, 0, 0, Math.PI / 2, 0, 0, 36);
    tg.cyl('black', 0.42, 0.06, 0, 0, 0, Math.PI / 2, 0, 0, 36);
    tg.box('steelDark', 0.08, 1.2, 0.08, 0, -0.6, -0.1);
    tg.box('steelDark', 0.5, 0.05, 0.5, 0, -1.06, -0.1);
    tg.box('steelDark', 1.3, 1.3, 0.04, 0, 0.05, -0.32);
    this.target = tg.build(mats);
    this.target.position.copy(TARGET);
    this.target.lookAt(this.slotPos.x, TARGET.y, this.slotPos.z);
    this.targetRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 8, 40), new THREE.MeshBasicMaterial());
    this.targetRing.position.z = 0.04;
    this.target.add(this.targetRing);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), this.targetRing.material);
    dot.position.z = 0.035;
    this.target.add(dot);
    this.group.add(this.target);
    this.hitTime = -10;

    // andon board hung over the cell: what the anti-jam routine is doing right now
    const bd = new Kit();
    bd.rbox('black', 2.36, 1.44, 0.12, 0.03, 0, 0, 0);
    bd.box('steelDark', 2.46, 0.07, 0.18, 0, 0.75, 0);
    bd.box('orange', 2.46, 0.03, 0.19, 0, -0.74, 0);
    this.board = bd.build(mats);
    this.board.position.set(1.3, 4.0, -3.3);
    this.board.scale.setScalar(0.85);
    this.board.rotation.set(0.16, -0.1, 0);
    this.screenMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.29), this.screenMat);
    screen.position.set(0, 0, 0.065);
    this.board.add(screen);
    this.group.add(this.board);
    const hang = new Kit();
    for (const sx of [-1, 1]) hang.cyl('steelDark', 0.018, 7, 1.3 + sx * 0.8, 4.0 + 0.6 + 3.5, -3.4, 0, 0, 0, 6);
    this.group.add(hang.build(mats, { cast: false }));
    this.screens = null;
    this.screenState = '';

    // ---- balls in flight (ammunition) and incoming shots (what the net is for)
    const ballGeo = new THREE.SphereGeometry(0.03, 12, 8);
    this.balls = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(ballGeo, mats.glowOrange);
      m.visible = false;
      this.subject.add(m);
      return { mesh: m, t0: -10 };
    });
    this.ballCursor = 0;
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial());
    this.flash.material.color.setRGB(0, 0, 0);
    d.muzzle.add(this.flash);

    const shotGeo = new THREE.SphereGeometry(0.055, 14, 10);
    this.shots_ = Array.from({ length: 4 }, () => {
      const mat = new THREE.MeshBasicMaterial();
      const m = new THREE.Mesh(shotGeo, mat);
      m.visible = false;
      this.subject.add(m);
      return { mesh: m, mat, t0: -10, from: new THREE.Vector3(), to: new THREE.Vector3(), vel: new THREE.Vector3(), hit: false, panel: null, u: 0, v: 0 };
    });
    this.shotCursor = 0;
    this.shotClock = 0;

    this.feedClock = 0;
    this.lastShot = -1;
    this.wheelAngle = 0;
    this.jamState = 0;
    this.spin = 0;
  }

  onFonts() {
    const make = (big, small, hot) =>
      canvasTexture(512, 300, (g, w, h) => {
        g.fillStyle = '#06080a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = hot ? '#ff6a1f' : 'rgba(238,240,242,0.5)';
        g.font = `500 30px ${FONT_MONO}`;
        g.textBaseline = 'alphabetic';
        g.fillText(small, 34, 70);
        g.fillStyle = hot ? '#ff6a1f' : '#eef0f2';
        g.font = `800 84px ${FONT_DISPLAY}`;
        if ('fontStretch' in g) g.fontStretch = 'expanded';
        let s = 84;
        while (g.measureText(big).width > w - 60 && s > 30) {
          s -= 4;
          g.font = `800 ${s}px ${FONT_DISPLAY}`;
        }
        g.fillText(big, 34, 190);
        g.fillStyle = hot ? '#ff6a1f' : 'rgba(238,240,242,0.3)';
        g.fillRect(34, 232, w - 68, 6);
      });
    this.screens = {
      idle: make('STANDBY', 'DRONE CELL', false),
      build: make('ASSEMBLY', 'GUNNER DRONE', false),
      feed: make('120 / MIN', 'INDEXER FEEDING', false),
      jam: make('JAM', 'FEED ISSUE DETECTED', true),
      clear: make('CLEARING', 'ANTI-JAM SOFTWARE', true),
      net: make('42 MM', 'PROTECTIVE NETTING', false),
      tear: make('TEARDOWN', 'FULL DISASSEMBLY', false),
      lift: make('LIFT OFF', 'ROTORS UP', true),
    };
    for (let i = 1; i <= 6; i++) this.screens[`hop${i}`] = make(`${i} OF 6`, 'HOPPER DESIGN', i === 6);
    this.setScreen('idle');
  }

  setScreen(state) {
    if (!this.screens || state === this.screenState) return;
    this.screenState = state;
    this.screenMat.map = this.screens[state];
    this.screenMat.color.setScalar(1.25);
    this.screenMat.needsUpdate = true;
  }

  shots() {
    return [
      ...this.entryShots(),
      { t: 0.11, p: [2.2, 3.6, 6.0], l: [-1.7, 2.7, 0], fov: 40, w: 7, wp: 5, hold: 0.5, dwell: 0.03 },
      { t: 0.2, p: [1.7, 3.3, 5.0], l: [-1.2, 2.7, 0], fov: 40, w: 6.5, wp: 4.8, hold: 0.3, dwell: 0.01 },
      { t: 0.335, p: [-2.8, 3.7, 5.6], l: [1.5, 2.5, 0.5], fov: 38, w: 7, wp: 4.8, hold: 0.5, dwell: 0.055 },
      { t: 0.54, p: [1.6, 3.3, 5.2], l: [-0.95, 2.6, 0], fov: 40, w: 6.5, wp: 4.6, hold: 0.5, dwell: 0.055 },
      { t: 0.73, p: [-3.8, 3.3, 6.4], l: [1.9, 2.6, 0], fov: 38, w: 8, wp: 5.8, hold: 0.5, dwell: 0.045 },
      { t: 0.85, p: [-2.7, 1.95, 6.8], l: [0.3, 3.0, 0], fov: 40, w: 7, wp: 5.6, hold: 0.4, dwell: 0.015 },
      { t: 0.895, p: [-0.5, 2.5, 2.2], l: [0, 4.7, -1.6], fov: 48, hold: 0.2, cx: null },
      this.exitShot(0.34),
    ];
  }

  light() {
    return { pos: [4.5, 10.2, 6.5], target: [0, 2.3, 0], intensity: 440, angle: 0.6, color: 0xfff1e0 };
  }

  fireBall(time) {
    const b = this.balls[this.ballCursor];
    this.ballCursor = (this.ballCursor + 1) % this.balls.length;
    b.t0 = time;
    b.live = true;
    b.popped = false;
  }

  fireShot(time) {
    const s = this.shots_[this.shotCursor];
    this.shotCursor = (this.shotCursor + 1) % this.shots_.length;
    // pick a panel and a point on it, then come in roughly along its normal
    const panel = this.nets[(Math.random() * this.nets.length) | 0];
    const size = panel.userData.uniforms.uSize.value;
    const px = (Math.random() - 0.5) * size.x * 0.6;
    const py = (Math.random() - 0.5) * size.y * 0.6;
    panel.updateWorldMatrix(true, false);
    s.to.set(px, py, 0).applyMatrix4(panel.matrixWorld);
    _d.set((Math.random() - 0.5) * 0.9, (Math.random() - 0.2) * 0.5, 1).normalize().transformDirection(panel.matrixWorld);
    s.from.copy(s.to).addScaledVector(_d, 6.2);
    s.vel.copy(_d).multiplyScalar(2.2);
    s.vel.y += 1.6;
    s.panel = panel;
    s.u = px + size.x / 2;
    s.v = py + size.y / 2;
    s.t0 = time;
    s.hit = false;
    s.live = true;
    this.ctx.audio.play('laser', { gain: 0.5, rate: 0.7 });
  }

  update(t, dt, time) {
    const { ctx } = this;
    const d = this.drone;

    // ---- 1. assembly from the exploded view, and one teardown later on
    const A = range(t, 0.02, 0.2);
    const tear = win(t, 0.8, 0.875, 0.03) * 0.26;
    this.cues.cross('tear', tear, 0.12, (dir) => ctx.audio.play(dir > 0 ? 'hiss' : 'lock'));
    for (const part of d.parts) {
      if (part.userData.manual) continue;
      const [a, b] = part.userData.win;
      const p = ease.outCubic(range(A, a, b));
      const e = Math.max(1 - p, tear);
      part.position.copy(part.userData.home).addScaledVector(part.userData.away, e);
      if (part.userData.dir === undefined) part.rotation.z = e * 0.5;
      this.cues.cross(`asm${part.userData.id}`, p, 0.985, (dir) => {
        if (dir > 0) {
          ctx.audio.play('clank', { gain: 0.7, rate: 0.9 + (part.userData.id % 4) * 0.1 });
          ctx.rig.kick(0.05);
          part.getWorldPosition(_v);
          ctx.sparks.emit(_v, _d.set(0, 1, 0), 6, { speed: 2.4, spread: 1, life: 0.5, floorY: 1.0 });
        }
      });
    }

    // ---- 2. six hoppers, each lighter than the last
    const H = range(t, 0.235, 0.4) * 6;
    d.hoppers.forEach((hop, i) => {
      const local = H - i;
      hop.visible = local > 0;
      if (local <= 0) return;
      const arrive = ease.outCubic(range(local, 0, 0.42));
      if (i < 5) {
        const leave = ease.inOutCubic(range(local, 1.0, 1.5));
        _v.copy(this.slotPos);
        _v.y += (1 - arrive) * 2.2;
        _v.lerp(this.rack[i], leave);
        _v.y += Math.sin(leave * Math.PI) * 1.3;
        hop.position.copy(_v);
        hop.rotation.y = lerp(YAW, 0.4, leave) + (1 - arrive) * 2;
        hop.rotation.z = Math.sin(leave * Math.PI) * 0.5;
      } else {
        hop.position.copy(d.hopperSlot);
        hop.position.y += ((1 - arrive) * 2.2) / S;
        hop.rotation.y = (1 - arrive) * 2;
      }
      this.cues.cross(`hop${i}`, local, 0.4, (dir) => {
        if (dir > 0) {
          ctx.audio.play(i === 5 ? 'lock' : 'clank', { gain: 0.9, rate: 0.8 + i * 0.09 });
          ctx.rig.kick(i === 5 ? 0.16 : 0.07);
        }
      });
    });
    d.pile.visible = H > 5.42;

    // ---- 3. the indexer: two balls a second, and a jam every so often
    const feeding = t > 0.445 && t < 0.645;
    let rate = 0;
    let state = 'idle';
    if (feeding) {
      this.feedClock += dt;
      const phase = this.feedClock % 4.2;
      if (phase < 3.0) {
        state = 'feed';
        rate = 2.094;
        const k = Math.floor(this.feedClock / 4.2) * 6 + Math.floor(phase / 0.5);
        if (k !== this.lastShot) {
          this.lastShot = k;
          this.fireBall(time);
        }
      } else if (phase < 3.45) {
        state = 'jam';
        rate = Math.sin(time * 70) * 3;
      } else if (phase < 3.85) {
        state = 'clear';
        rate = -4.2;
      } else {
        state = 'feed';
        rate = 4.2;
      }
    } else {
      this.feedClock = 0;
      this.lastShot = -1;
    }
    if (state !== this.jamState) {
      if (state === 'jam') {
        ctx.audio.play('jam');
        ctx.rig.kick(0.1);
      } else if (state === 'clear') ctx.audio.play('clear');
      this.jamState = state;
    }
    // the andon board follows whatever the cell is doing
    let screen = state;
    if (!feeding) {
      if (t < 0.2) screen = 'build';
      else if (t >= 0.235 && t < 0.445) screen = `hop${clamp(Math.floor(H) + 1, 1, 6)}`;
      else if (t >= 0.645 && t < 0.8) screen = 'net';
      else if (t >= 0.8 && t < 0.855) screen = 'tear';
      else if (t >= 0.855) screen = 'lift';
    }
    this.setScreen(screen);
    this.wheelAngle += rate * dt;
    d.wheel.rotation.y = this.wheelAngle;
    d.gimbal.rotation.y = Math.sin(time * 0.7) * 0.04;

    d.muzzle.getWorldPosition(_w);
    let flash = 0;
    for (const b of this.balls) {
      if (!b.live) {
        b.mesh.visible = false;
        continue;
      }
      const tau = time - b.t0;
      b.mesh.visible = true;
      if (tau < TUBE_TIME) {
        // down the feed tube, in the drone's own space
        const x = tau / TUBE_TIME;
        if (x < 0.5) _v.set(0.085, lerp(0.085, -0.02, x * 2), lerp(0.085, 0.1, x * 2));
        else _v.set(lerp(0.085, 0, x * 2 - 1), lerp(-0.02, -0.2, x * 2 - 1), lerp(0.1, 0.14, x * 2 - 1));
        d.root.localToWorld(_v);
      } else {
        const x = (tau - TUBE_TIME) / BALL_FLIGHT;
        if (!b.popped) {
          b.popped = true;
          ctx.audio.play('pop', { gain: 0.75, rate: 1 + Math.random() * 0.12 });
        }
        flash = Math.max(flash, 1 - x * 5);
        if (x >= 1) {
          b.live = false;
          b.mesh.visible = false;
          this.hitTime = time;
          _v.copy(TARGET).add(this.origin);
          ctx.sparks.emit(_v, _d.set(-0.5, 0.3, 0.87), 5, { speed: 2.5, spread: 0.8, life: 0.4, floorY: 1.0 });
          ctx.audio.play('tick', { gain: 0.9, rate: 0.7 });
          continue;
        }
        _v.copy(TARGET).add(this.origin).sub(_w).multiplyScalar(x).add(_w);
        _v.y += Math.sin(x * Math.PI) * 0.1;
      }
      b.mesh.position.copy(_v).sub(this.origin);
    }
    flash = Math.max(0, flash);
    this.flash.material.color.setRGB(9 * flash, 4 * flash, 1.2 * flash);
    this.flash.scale.setScalar(0.4 + flash * 1.4);
    const ring = 0.5 + 6 * Math.exp(-(time - this.hitTime) * 9);
    this.targetRing.material.color.setRGB(1.6 * ring, 0.3 * ring, 0.04 * ring);

    // ---- 4. the net cage, and what it is for
    const cageP = ease.outCubic(range(t, 0.645, 0.69));
    d.cage.visible = t > 0.645;
    d.cage.position.copy(d.cage.userData.away).multiplyScalar(1 - cageP + tear * 0.5);
    this.cues.cross('cage', cageP, 0.97, (dir) => {
      if (dir > 0) {
        ctx.audio.play('lock', { gain: 1.1, rate: 0.8 });
        ctx.rig.kick(0.2);
      }
    });
    const deploy = range(t, 0.685, 0.735);
    this.cues.cross('net', deploy, 0.05, (dir) => dir > 0 && ctx.audio.play('zap', { gain: 0.6 }));
    for (const n of this.nets) {
      n.visible = deploy > 0;
      n.userData.uniforms.uDeploy.value = deploy;
    }
    if (deploy >= 1 && t < 0.8) {
      this.shotClock -= dt;
      if (this.shotClock <= 0) {
        this.shotClock = 0.7 + Math.random() * 0.5;
        this.fireShot(time);
      }
    } else this.shotClock = 0.25;
    for (const s of this.shots_) {
      if (!s.live) {
        s.mesh.visible = false;
        continue;
      }
      const tau = time - s.t0;
      s.mesh.visible = true;
      if (tau < SHOT_FLIGHT) {
        _v.lerpVectors(s.from, s.to, tau / SHOT_FLIGHT);
        s.mat.color.setRGB(3.4, 3.6, 4.0);
      } else {
        if (!s.hit) {
          s.hit = true;
          s.panel.userData.uniforms.uHit.value.set(s.u, s.v, time);
          ctx.audio.play('thump', { gain: 1, rate: 0.9 + Math.random() * 0.3 });
          ctx.rig.kick(0.22);
          ctx.sparks.emit(s.to, s.vel, 10, { speed: 3, spread: 0.8, life: 0.5, floorY: 1.0 });
          s.pos = s.to.clone();
        }
        const k = Math.min(dt, 0.05);
        s.vel.y -= 9 * k;
        s.pos.addScaledVector(s.vel, k);
        if (s.pos.y < 1.06 && s.vel.y < 0) {
          s.pos.y = 1.06;
          s.vel.y *= -0.4;
          s.vel.x *= 0.6;
          s.vel.z *= 0.6;
        }
        _v.copy(s.pos);
        const cool = clamp(1 - (tau - SHOT_FLIGHT) / 1.6);
        s.mat.color.setRGB(0.2 + 3 * cool, 0.2 + 3 * cool, 0.25 + 3.4 * cool);
        if (cool <= 0) s.live = false;
      }
      s.mesh.position.copy(_v).sub(this.origin);
    }

    // ---- 5. lift-off
    const spin = ease.inOutCubic(range(t, 0.855, 0.89));
    const lift = ease.inOutCubic(range(t, 0.872, 0.93));
    this.cues.cross('spool', spin, 0.05, (dir) => dir > 0 && ctx.audio.play('power', { gain: 0.9 }));
    this.spin += (spin - this.spin) * Math.min(1, dt * 4);
    d.root.position.set(noise1(time * 0.5) * 0.12 * lift, STAND_Y + lift * 3.1 + Math.sin(time * 1.3) * 0.06 * lift, noise1(time * 0.4 + 9) * 0.12 * lift);
    d.root.rotation.set(noise1(time * 0.7 + 3) * 0.05 * lift, YAW, noise1(time * 0.6) * 0.05 * lift);
    for (const prop of d.props) {
      prop.rotation.y += prop.userData.dir * this.spin * 60 * dt;
      prop.userData.disc.position.copy(prop.position);
      prop.userData.disc.material.opacity = this.spin * 0.2;
      prop.userData.disc.visible = this.spin > 0.02;
    }
    ctx.mix.rotor = Math.max(ctx.mix.rotor, this.spin * (0.55 + 0.45 * lift));
  }
}
