import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { rng } from '../core/utils.js';

/** Scatter `count` points over the surface of a geometry. Returns xyz triples. */
export function samplePoints(geometry, count, seed = 3) {
  const mesh = new THREE.Mesh(geometry);
  const sampler = new MeshSurfaceSampler(mesh);
  const rand = rng(seed);
  sampler.setRandomGenerator(rand);
  sampler.build();
  const out = new Float32Array(count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    sampler.sample(p);
    out[i * 3] = p.x;
    out[i * 3 + 1] = p.y;
    out[i * 3 + 2] = p.z;
  }
  return out;
}

const FLOW = /* glsl */ `
  vec3 flow(vec3 p, float t) {
    return vec3(
      sin(p.y * 1.3 + t) + sin(p.z * 0.7 - t * 0.6),
      sin(p.z * 1.1 + t * 0.8) + sin(p.x * 0.9 + t * 0.5),
      sin(p.x * 1.2 - t * 0.7) + sin(p.y * 0.8 + t * 0.9)
    );
  }
`;

/**
 * A point cloud that flies from a scattered state into the shape of an object.
 * The whole motion is a function of one uniform (uMorph), so it scrubs both ways.
 */
export class MorphPoints {
  constructor(ctx, { from, to, size = 0.03, color = [0.75, 0.86, 1.0], hot = [6.0, 1.6, 0.3], swirl = 0.9 }) {
    const count = to.length / 3;
    const geo = new THREE.BufferGeometry();
    const rand = rng(count);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = rand();
    geo.setAttribute('position', new THREE.BufferAttribute(to, 3));
    geo.setAttribute('aFrom', new THREE.BufferAttribute(from, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    geo.computeBoundingSphere();
    geo.boundingSphere.radius += 40;

    this.uniforms = {
      uMorph: { value: 0 },
      uOpacity: { value: 1 },
      uSize: { value: size },
      uSwirl: { value: swirl },
      uGather: { value: 0 }, // 0..1: bias so particles nearest the shape arrive first
      uColor: { value: new THREE.Vector3(...color) },
      uHot: { value: new THREE.Vector3(...hot) },
      uCut: { value: 1e5 }, // world Y above which resting points are hidden (see fabricate)
      uTime: ctx.uTime,
      uScale: ctx.uPointScale,
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aFrom;
        attribute vec4 aSeed;
        uniform float uMorph, uTime, uSize, uScale, uSwirl, uCut;
        varying float vAlpha;
        varying float vHeat;
        ${FLOW}
        void main() {
          float d = aSeed.x * 0.55;
          float t = clamp(uMorph * 1.55 - d, 0.0, 1.0);
          float e = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
          vec3 p = mix(aFrom, position, e);
          float arc = sin(e * 3.14159265);
          p += flow(aFrom * 0.35 + aSeed.yzw * 6.283, uTime * 0.35) * arc * uSwirl;
          p += flow(p * 0.8 + aSeed.yzw * 10.0, uTime * 0.5) * (1.0 - e) * 0.22;
          p += (aSeed.yzw - 0.5) * 0.014 * e * (1.0 + sin(uTime * 3.0 + aSeed.x * 40.0));
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vec4 mv = viewMatrix * wp;
          gl_Position = projectionMatrix * mv;
          float tw = 0.75 + 0.25 * sin(uTime * (1.5 + aSeed.w * 3.0) + aSeed.z * 30.0);
          gl_PointSize = max(1.0, uSize * uScale * (0.55 + aSeed.w * 0.9) / -mv.z);
          vHeat = smoothstep(0.55, 0.96, e) * (1.0 - smoothstep(0.97, 1.0, e));
          // once fabricated, the solid replaces the points below the cut line
          float cut = 1.0 - smoothstep(uCut - 0.05, uCut + 0.02, wp.y) ;
          vAlpha = tw * mix(0.5, 1.0, e) * (1.0 - cut * step(0.999, e));
          vAlpha *= smoothstep(0.2, 1.2, -mv.z);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor, uHot;
        uniform float uOpacity;
        varying float vAlpha;
        varying float vHeat;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.08, d);
          vec3 c = mix(uColor, uHot, vHeat);
          gl_FragColor = vec4(c * a * vAlpha * uOpacity, 1.0);
        }
      `,
    });
    this.object = new THREE.Points(geo, mat);
    this.object.frustumCulled = false;
    this.object.layers.set(1);
  }

  set morph(v) {
    this.uniforms.uMorph.value = v;
  }
  set opacity(v) {
    this.uniforms.uOpacity.value = v;
    this.object.visible = v > 0.002;
  }
}

/** Welding and impact sparks: a small pool simulated on the CPU, drawn as hot streaks. */
export class Sparks {
  constructor(ctx, max = 700) {
    this.max = Math.max(160, Math.floor(max * ctx.tier.particles));
    this.pos = new Float32Array(this.max * 3);
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    this.ttl = new Float32Array(this.max);
    this.floor = new Float32Array(this.max);
    this.cursor = 0;
    this.alive = 0;

    const geo = new THREE.BufferGeometry();
    this.verts = new Float32Array(this.max * 6);
    this.heat = new Float32Array(this.max * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(this.verts, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aHeat', new THREE.BufferAttribute(this.heat, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aHeat;
        varying float vHeat;
        void main() {
          vHeat = aHeat;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vHeat;
        void main() {
          vec3 c = mix(vec3(5.0, 0.7, 0.06), vec3(9.0, 6.0, 3.0), vHeat * vHeat);
          gl_FragColor = vec4(c * smoothstep(0.0, 0.25, vHeat), 1.0);
        }
      `,
    });
    this.object = new THREE.LineSegments(geo, mat);
    this.object.frustumCulled = false;
    this.object.name = 'sparks';
    this._d = new THREE.Vector3();
  }

  /** Throw `count` sparks from pos along dir. floorY is where they bounce. */
  emit(pos, dir, count = 12, { speed = 4.5, spread = 0.7, life = 0.7, floorY = 0 } = {}) {
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      const d = this._d.set(
        dir.x + (Math.random() - 0.5) * 2 * spread,
        dir.y + (Math.random() - 0.5) * 2 * spread,
        dir.z + (Math.random() - 0.5) * 2 * spread
      );
      d.normalize().multiplyScalar(speed * (0.35 + Math.random() * 0.9));
      this.pos[i * 3] = pos.x;
      this.pos[i * 3 + 1] = pos.y;
      this.pos[i * 3 + 2] = pos.z;
      this.vel[i * 3] = d.x;
      this.vel[i * 3 + 1] = d.y;
      this.vel[i * 3 + 2] = d.z;
      this.ttl[i] = life * (0.5 + Math.random() * 0.8);
      this.life[i] = this.ttl[i];
      this.floor[i] = floorY;
    }
  }

  update(dt) {
    const { pos, vel, life, ttl, verts, heat, max } = this;
    let any = false;
    for (let i = 0; i < max; i++) {
      const j = i * 3;
      const v = i * 6;
      if (life[i] <= 0) {
        if (verts[v] !== 0 || verts[v + 3] !== 0) {
          verts[v] = verts[v + 1] = verts[v + 2] = verts[v + 3] = verts[v + 4] = verts[v + 5] = 0;
          heat[i * 2] = heat[i * 2 + 1] = 0;
          any = true;
        }
        continue;
      }
      any = true;
      life[i] -= dt;
      vel[j + 1] -= 7.5 * dt;
      const drag = Math.exp(-0.9 * dt);
      vel[j] *= drag;
      vel[j + 2] *= drag;
      pos[j] += vel[j] * dt;
      pos[j + 1] += vel[j + 1] * dt;
      pos[j + 2] += vel[j + 2] * dt;
      if (pos[j + 1] < this.floor[i] + 0.01 && vel[j + 1] < 0) {
        pos[j + 1] = this.floor[i] + 0.01;
        vel[j + 1] *= -0.38;
        vel[j] *= 0.6;
        vel[j + 2] *= 0.6;
        life[i] *= 0.7;
      }
      const h = Math.max(0, life[i] / ttl[i]);
      const tail = 0.03 + h * 0.02;
      verts[v] = pos[j];
      verts[v + 1] = pos[j + 1];
      verts[v + 2] = pos[j + 2];
      verts[v + 3] = pos[j] - vel[j] * tail;
      verts[v + 4] = pos[j + 1] - vel[j + 1] * tail;
      verts[v + 5] = pos[j + 2] - vel[j + 2] * tail;
      heat[i * 2] = h;
      heat[i * 2 + 1] = h * 0.4;
    }
    if (any) {
      this.object.geometry.attributes.position.needsUpdate = true;
      this.object.geometry.attributes.aHeat.needsUpdate = true;
    }
  }
}

/**
 * Motes hanging in the air. They live in a box that wraps around the camera,
 * so there is always dust nearby without simulating the whole hall. At speed
 * a second pass draws them as streaks.
 */
export class Dust {
  constructor(ctx, count = 2600) {
    const n = Math.floor(count * (0.4 + 0.6 * ctx.tier.particles));
    const rand = rng(1234);
    const seeds = new Float32Array(n * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
    const box = new THREE.Vector3(26, 9, 40);

    this.uniforms = {
      uTime: ctx.uTime,
      uScale: ctx.uPointScale,
      uCam: { value: new THREE.Vector3() },
      uBox: { value: box },
      uStreak: { value: new THREE.Vector3() },
      uAlpha: { value: 1 },
    };
    const head = /* glsl */ `
      uniform float uTime, uScale;
      uniform vec3 uCam, uBox, uStreak;
      varying float vAlpha;
      vec3 place(vec3 seed) {
        vec3 drift = vec3(sin(uTime * 0.11 + seed.z * 9.0) * 0.02, uTime * 0.006 * (seed.x - 0.4), uTime * 0.004);
        vec3 s = seed + drift;
        vec2 q = fract(s.xz - uCam.xz / uBox.xz) - 0.5;
        return vec3(q.x * uBox.x + uCam.x, fract(s.y) * uBox.y + 0.2, q.y * uBox.z + uCam.z);
      }
      float fade(vec3 world, float depth) {
        vec3 r = abs(world - uCam) / (uBox * 0.5);
        float edge = 1.0 - smoothstep(0.7, 1.0, max(r.x, r.z));
        return edge * smoothstep(0.6, 2.5, depth);
      }
    `;

    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    const pm = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        ${head}
        void main() {
          vec3 w = place(position);
          vec4 mv = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          float s = 0.012 + position.y * 0.02;
          gl_PointSize = max(1.0, s * uScale / -mv.z);
          vAlpha = fade(w, -mv.z) * (0.25 + 0.75 * position.x);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAlpha;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vec3(0.62, 0.72, 0.9) * a * vAlpha * 0.5 * uAlpha, 1.0);
        }
      `,
    });
    const points = new THREE.Points(pg, pm);
    points.frustumCulled = false;

    // streaks: same motes, drawn as short lines stretched along the direction of travel
    const ln = Math.floor(n * 0.5);
    const lseed = new Float32Array(ln * 2 * 3);
    const lend = new Float32Array(ln * 2);
    for (let i = 0; i < ln; i++) {
      for (let k = 0; k < 2; k++) {
        lseed[(i * 2 + k) * 3] = seeds[i * 3];
        lseed[(i * 2 + k) * 3 + 1] = seeds[i * 3 + 1];
        lseed[(i * 2 + k) * 3 + 2] = seeds[i * 3 + 2];
        lend[i * 2 + k] = k;
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lseed, 3));
    lg.setAttribute('aEnd', new THREE.BufferAttribute(lend, 1));
    const lm = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aEnd;
        ${head}
        void main() {
          vec3 w = place(position) + uStreak * aEnd * (0.4 + position.x);
          vec4 mv = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          vAlpha = fade(w, -mv.z) * (1.0 - aEnd) * length(uStreak);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(vec3(0.7, 0.8, 1.0) * vAlpha * 0.6, 1.0);
        }
      `,
    });
    const lines = new THREE.LineSegments(lg, lm);
    lines.frustumCulled = false;
    this.lines = lines;

    this.object = new THREE.Group();
    this.object.add(points, lines);
    this.object.name = 'dust';
    points.layers.set(1);
    lines.layers.set(1);
    this._prev = new THREE.Vector3();
    this._vel = new THREE.Vector3();
  }

  update(dt, time, camera) {
    const cam = camera.position;
    this.uniforms.uCam.value.copy(cam);
    this._vel.subVectors(cam, this._prev).divideScalar(Math.max(dt, 1e-3));
    this._prev.copy(cam);
    const speed = this._vel.length();
    // streak length grows with speed, but only once the camera is really moving
    const k = Math.min(1.6, Math.max(0, speed - 5) * 0.035);
    this.uniforms.uStreak.value.copy(this._vel).multiplyScalar(speed > 0.001 ? k / speed : 0);
    this.lines.visible = k > 0.01;
  }
}
