import * as THREE from 'three';
import { Kit } from './kit.js';
import { clamp } from '../core/utils.js';

const _t = new THREE.Vector3();
const _d = new THREE.Vector3();
const _w = new THREE.Vector3();
const _inv = new THREE.Matrix4();

/**
 * A six-axis industrial arm, modelled from primitives and driven by a small
 * analytic IK: give it a world-space point and a direction for the tool and
 * it works out the joints. Joint angles are damped so the arm moves with weight.
 */
export class RobotArm {
  constructor(mats, { tool = 'torch', scale = 1, body = 'orange' } = {}) {
    this.L1 = 1.2;
    this.L2 = 1.08;
    this.L3 = 0.26;
    this.shoulder = new THREE.Vector3(0, 0.9, 0.14);
    this.toolLen = tool === 'torch' ? 0.34 : tool === 'gripper' ? 0.3 : 0.2;
    this.scale = scale;

    const root = new THREE.Group();
    root.scale.setScalar(scale);
    this.root = root;
    const build = (fn, parent, pos) => {
      const k = new Kit();
      fn(k);
      const g = k.build(mats);
      if (pos) g.position.copy(pos);
      parent.add(g);
      return g;
    };
    const XR = Math.PI / 2;

    // base: bolted pedestal
    build((k) => {
      k.cyl('steelDark', 0.46, 0.08, 0, 0.04, 0, 0, 0, 0, 28);
      k.cyl('black', 0.38, 0.2, 0, 0.18, 0, 0, 0, 0, 28, 0.34);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.cyl('steel', 0.022, 0.03, Math.cos(a) * 0.4, 0.095, Math.sin(a) * 0.4, 0, 0, 0, 6);
      }
    }, root);

    // J1 turret
    this.j1 = new THREE.Group();
    this.j1.position.y = 0.28;
    root.add(this.j1);
    build((k) => {
      k.cyl(body, 0.33, 0.3, 0, 0.15, 0, 0, 0, 0, 28, 0.3);
      k.rbox(body, 0.5, 0.34, 0.5, 0.06, 0, 0.42, 0.05);
      for (const sx of [-1, 1]) k.rbox(body, 0.09, 0.5, 0.42, 0.03, sx * 0.22, 0.6, 0.12);
      k.cyl('black', 0.15, 0.26, -0.4, 0.62, 0.14, 0, 0, XR, 18); // shoulder motor
      k.cyl('steel', 0.155, 0.02, -0.535, 0.62, 0.14, 0, 0, XR, 18);
      k.rbox('black', 0.24, 0.2, 0.2, 0.03, 0.02, 0.38, -0.3); // J1 motor
      k.cyl('steelDark', 0.345, 0.03, 0, 0.015, 0, 0, 0, 0, 28);
    }, this.j1);

    // J2 upper arm (rotates about X at the shoulder)
    this.j2 = new THREE.Group();
    this.j2.position.set(0, this.shoulder.y - 0.28, this.shoulder.z);
    this.j1.add(this.j2);
    build((k) => {
      const L = this.L1;
      k.cyl('black', 0.2, 0.36, 0, 0, 0, 0, 0, XR, 24);
      k.cyl('steel', 0.12, 0.38, 0, 0, 0, 0, 0, XR, 16);
      k.rbox(body, 0.22, L - 0.1, 0.26, 0.07, 0, L / 2, 0);
      k.rbox(body, 0.25, 0.42, 0.3, 0.08, 0, 0.16, 0);
      k.box('black', 0.225, L * 0.52, 0.06, 0, L * 0.56, 0.115);
      k.cyl('black', 0.17, 0.33, 0, L, 0, 0, 0, XR, 24);
      k.cyl('steel', 0.1, 0.35, 0, L, 0, 0, 0, XR, 16);
      // cable conduit down the back
      k.tube('rubber', 0.028, [0.07, 0.1, -0.16], [0.07, L - 0.12, -0.16], 8);
      k.tube('rubber', 0.028, [-0.06, 0.1, -0.16], [-0.06, L - 0.12, -0.16], 8);
      k.box('steel', 0.2, 0.03, 0.05, 0, L * 0.35, -0.16);
      k.box('steel', 0.2, 0.03, 0.05, 0, L * 0.72, -0.16);
    }, this.j2);

    // J3 forearm
    this.j3 = new THREE.Group();
    this.j3.position.y = this.L1;
    this.j2.add(this.j3);
    build((k) => {
      const L = this.L2;
      k.rbox(body, 0.27, 0.36, 0.3, 0.07, 0, 0.02, -0.02);
      k.rbox('black', 0.2, 0.22, 0.26, 0.04, 0, -0.2, -0.04); // elbow motor pack
      k.cyl(body, 0.105, L - 0.24, 0, L / 2 + 0.06, 0, 0, 0, 0, 20, 0.082);
      k.cyl('black', 0.112, 0.05, 0, 0.3, 0, 0, 0, 0, 20);
      k.cyl('steel', 0.09, 0.03, 0, L - 0.075, 0, 0, 0, 0, 20);
    }, this.j3);

    // J5 wrist
    this.j5 = new THREE.Group();
    this.j5.position.y = this.L2;
    this.j3.add(this.j5);
    build((k) => {
      k.cyl('black', 0.1, 0.2, 0, 0, 0, 0, 0, XR, 20);
      k.cyl(body, 0.085, 0.215, 0, 0, 0, 0, 0, XR, 12);
      k.cyl('black', 0.07, this.L3 - 0.05, 0, this.L3 / 2 + 0.02, 0, 0, 0, 0, 16);
      k.cyl('alu', 0.085, 0.035, 0, this.L3, 0, 0, 0, 0, 20);
    }, this.j5);

    // J6 tool
    this.j6 = new THREE.Group();
    this.j6.position.y = this.L3 + 0.018;
    this.j5.add(this.j6);
    this.tip = new THREE.Object3D();
    this.tip.position.y = this.toolLen;
    this.j6.add(this.tip);
    if (tool === 'torch') {
      build((k) => {
        k.cyl('black', 0.05, 0.1, 0, 0.05, 0, 0, 0, 0, 14);
        k.cyl('steel', 0.032, 0.16, 0, 0.17, 0, 0, 0, 0, 12);
        k.cyl('copper', 0.03, 0.08, 0, 0.28, 0, 0, 0, 0, 12, 0.012);
        k.tube('rubber', 0.016, [0.04, 0.03, 0], [0.11, -0.2, -0.06], 6);
      }, this.j6);
      this.glow = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial());
      this.glow.material.color.setRGB(0, 0, 0);
      this.glow.position.y = this.toolLen + 0.005;
      this.j6.add(this.glow);
    } else if (tool === 'gripper') {
      build((k) => {
        k.rbox('black', 0.2, 0.08, 0.1, 0.015, 0, 0.05, 0);
        k.cyl('steel', 0.045, 0.03, 0, 0.015, 0, 0, 0, 0, 12);
      }, this.j6);
      this.fingers = [-1, 1].map((sx) => {
        const f = build((k) => {
          k.rbox('steel', 0.03, 0.2, 0.07, 0.008, 0, 0.1, 0);
          k.rbox('rubber', 0.012, 0.09, 0.06, 0.004, -sx * 0.02, 0.15, 0);
        }, this.j6);
        f.position.set(sx * 0.08, 0.09, 0);
        f.userData.sx = sx;
        return f;
      });
    } else {
      build((k) => {
        k.cyl('black', 0.05, 0.12, 0, 0.06, 0, 0, 0, 0, 14);
        k.cyl('rubber', 0.06, 0.06, 0, 0.16, 0, 0, 0, 0, 14, 0.035);
      }, this.j6);
    }

    // status ring on the turret
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.012, 6, 40), new THREE.MeshBasicMaterial());
    this.ring.material.color.setRGB(1.6, 1.7, 2.0);
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = 0.3;
    this.j1.add(this.ring);

    root.traverse((o) => {
      if (o.isMesh && !o.material.isMeshBasicMaterial) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });

    this.q = [0, 0.5, 1.5, 0, 0.6, 0]; // current joint angles
    this.goal = [0, 0.5, 1.5, 0, 0.6, 0];
    this.motion = 0; // how hard the joints are working, 0..1 (drives the servo sound)
    this.grip = 0;
    this._apply();
  }

  /**
   * Aim the tool tip at a world-space point. dir is the direction the tool
   * points (world space), default straight down.
   */
  reach(target, dir) {
    this.root.updateWorldMatrix(true, false);
    _inv.copy(this.root.matrixWorld).invert();
    _t.copy(target).applyMatrix4(_inv);
    if (dir) _d.copy(dir).transformDirection(_inv).normalize();
    else _d.set(0, -1, 0);

    const reach3 = this.L3 + 0.018 + this.toolLen;
    _w.copy(_t).addScaledVector(_d, -reach3);
    const yaw = Math.atan2(_w.x, _w.z);
    const r = Math.hypot(_w.x, _w.z) - this.shoulder.z;
    const h = _w.y - this.shoulder.y;
    const { L1, L2 } = this;
    const dist = clamp(Math.hypot(r, h), Math.abs(L1 - L2) + 0.05, L1 + L2 - 0.02);
    const phi = Math.atan2(r, h);
    const A = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
    const B = Math.acos(clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1));
    const a2 = phi - A;
    const a3 = Math.PI - B;
    // tool direction inside the arm's vertical plane
    const fwd = _d.x * Math.sin(yaw) + _d.z * Math.cos(yaw);
    const thetaD = Math.atan2(fwd, _d.y);
    let a5 = thetaD - (a2 + a3);
    while (a5 > Math.PI) a5 -= Math.PI * 2;
    while (a5 < -Math.PI) a5 += Math.PI * 2;
    this.goal[0] = yaw;
    this.goal[1] = a2;
    this.goal[2] = a3;
    this.goal[4] = a5;
  }

  /** Set joint goals directly (radians): yaw, shoulder, elbow, roll, wrist, tool. */
  pose(yaw, a2, a3, a5 = 0.6, roll = 0) {
    this.goal[0] = yaw;
    this.goal[1] = a2;
    this.goal[2] = a3;
    this.goal[3] = roll;
    this.goal[4] = a5;
  }

  update(dt, { snap = false, stiffness = 7 } = {}) {
    const k = snap ? 1 : 1 - Math.exp(-stiffness * dt);
    let moved = 0;
    for (let i = 0; i < 6; i++) {
      let d = this.goal[i] - this.q[i];
      if (i === 0) {
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
      }
      const step = d * k;
      this.q[i] += step;
      moved += Math.abs(step);
    }
    const speed = dt > 0 ? moved / dt : 0;
    this.motion += (clamp(speed / 2.2) - this.motion) * Math.min(1, dt * 12);
    this._apply();
    if (this.fingers) {
      for (const f of this.fingers) f.position.x = f.userData.sx * (0.045 + (1 - this.grip) * 0.05);
    }
  }

  _apply() {
    const q = this.q;
    this.j1.rotation.y = q[0];
    this.j2.rotation.x = q[1];
    this.j3.rotation.x = q[2];
    this.j3.rotation.y = q[3];
    this.j5.rotation.x = q[4];
    this.j6.rotation.y = q[5];
  }

  /** World position of the tool tip. */
  tipWorld(out) {
    this.tip.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(this.tip.matrixWorld);
  }

  /** Torch glow: 0 off, 1 arc struck. */
  setArc(level) {
    if (!this.glow) return;
    this.glow.material.color.setRGB(14 * level, 8 * level, 4 * level);
    this.glow.scale.setScalar(0.6 + level * 0.9);
  }
}
