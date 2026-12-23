import * as THREE from 'three';

/** One pool of little cubes for dust, splashes, sparks, snow, petals and confetti. */
export class Particles {
  constructor(scene, max = 900) {
    this.max = max;
    this.n = 0;
    const g = new THREE.BoxGeometry(1, 1, 1);
    const m = new THREE.MeshBasicMaterial();
    this.mesh = new THREE.InstancedMesh(g, m, max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.list = [];
  }
  /** o: { x, y, z, vx, vy, vz, size, life, color, g (gravity), drag, spin, grow, float } */
  add(o) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ vx: 0, vy: 0, vz: 0, size: 0.12, life: 0.8, g: 9, drag: 0, spin: 0, grow: 0, float: 0, ...o, t: 0, c: _c.set(o.color ?? 0xffffff).clone() });
  }
  burst(x, y, z, n, color, { speed = 3, up = 3, size = 0.13, life = 0.7, g = 9, spread = 0.2 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283;
      const s = speed * (0.35 + Math.random() * 0.65);
      this.add({
        x: x + (Math.random() - 0.5) * spread,
        y,
        z: z + (Math.random() - 0.5) * spread,
        vx: Math.cos(a) * s,
        vy: up * (0.4 + Math.random() * 0.6),
        vz: Math.sin(a) * s,
        size: size * (0.6 + Math.random() * 0.8),
        life: life * (0.6 + Math.random() * 0.6),
        g,
        spin: 6,
        color: Array.isArray(color) ? color[(Math.random() * color.length) | 0] : color,
      });
    }
  }
  update(dt, time) {
    const out = [];
    let i = 0;
    for (const p of this.list) {
      p.t += dt;
      if (p.t >= p.life) continue;
      p.vy -= p.g * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
        p.vz *= k;
      }
      p.x += (p.vx + (p.float ? Math.sin(time * 1.6 + p.life * 40) * p.float : 0)) * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = p.t / p.life;
      const s = p.size * (1 + p.grow * k) * (k < 0.12 ? k / 0.12 : k > 0.6 ? (1 - k) / 0.4 : 1);
      _e.set(p.spin * p.t, p.spin * p.t * 0.7, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(p.x, p.y, p.z), _q, _s.set(s, s, s));
      this.mesh.setMatrixAt(i, _m);
      this.mesh.instanceColor.setXYZ(i, p.c.r, p.c.g, p.c.b);
      i++;
      out.push(p);
    }
    this.list = out;
    this.mesh.count = i;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
const _c = new THREE.Color();
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
