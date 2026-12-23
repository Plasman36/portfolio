import * as THREE from 'three';
import { U, SKY_GLSL } from './materials.js';
import { clamp, lerp } from './utils.js';

// One fixed camera angle for the whole site: a tilted, slightly turned orthographic view.
export const PITCH = (47 * Math.PI) / 180;
export const YAW = (18 * Math.PI) / 180;

const SUN = new THREE.Vector3(-0.56, 0.78, 0.3).normalize();

export class Stage {
  constructor(canvas, { quality = 'high', dpr = 0 } = {}) {
    this.quality = quality;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    this.renderer = r;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NoToneMapping;
    this.fixedDpr = dpr;
    this.maxDpr = dpr || Math.min(window.devicePixelRatio || 1, quality === 'high' ? 2 : quality === 'mid' ? 1.5 : 1);
    this.dpr = this.maxDpr;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 220);
    this.camera.up.set(0, 1, 0);

    // screen axes in world space
    this.dir = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), -Math.sin(PITCH), -Math.cos(YAW) * Math.cos(PITCH));
    this.right = new THREE.Vector3(Math.cos(YAW), 0, Math.sin(YAW));
    this.upv = new THREE.Vector3().crossVectors(this.right, this.dir).normalize();
    this.focus = new THREE.Vector3();
    this.shake = 0;
    this.zoom = 1;

    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = true;
    const ms = quality === 'high' ? 3072 : quality === 'mid' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(ms, ms);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 2.2;
    this.sun.shadow.intensity = 0.72;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.7);
    this.scene.add(this.hemi);

    this.buildSky();
    this.resize();
  }

  buildSky() {
    this.sky = { uStars: { value: 0 }, uAurora: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, ...this.sky },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform float uStars;
        uniform float uAurora;
        void main() {
          vec3 c = backdrop();
          vec2 px = gl_FragCoord.xy / uRes.y;
          if (uStars > 0.01) {
            vec2 g = floor(px * 54.0);
            float r = h21(g);
            float tw = 0.55 + 0.45 * sin(uTime * (1.0 + r * 2.0) + r * 40.0);
            float sz = r > 0.992 ? 0.36 : 0.2;
            vec2 f = abs(fract(px * 54.0) - 0.5);
            c += step(0.972, r) * step(max(f.x, f.y), sz) * tw * uStars * vec3(0.95, 0.95, 1.0) * 0.75;
          }
          if (uAurora > 0.01) {
            float x = floor(px.x * 40.0) / 40.0;
            float y = px.y;
            float a = 0.78 + 0.1 * sin(x * 5.0 + uTime * 0.3) + 0.05 * sin(x * 13.0 - uTime * 0.5);
            float band = smoothstep(a - 0.34, a, y) * smoothstep(a + 0.06, a, y);
            float ray = 0.55 + 0.45 * sin(x * 60.0 + uTime * 0.8);
            c = mix(c, vec3(0.5, 1.0, 0.82), band * ray * 0.55 * uAurora);
          }
          c += (h21(gl_FragCoord.xy) - 0.5) / 255.0;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = (this.skyMesh = new THREE.Mesh(g, mat));
    m.frustumCulled = false;
    m.renderOrder = -1000;
    this.scene.add(m);
  }

  /** Returns true when the canvas size changed. */
  resize() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth;
    const h = c.clientHeight || window.innerHeight;
    const changed = w !== this.width || h !== this.height;
    this.width = w;
    this.height = h;
    this.portrait = w / h < 0.82;
    // how many pixels one world unit covers
    this.ppu = this.portrait ? w / 22.5 : Math.min(w / 36.5, h / 20.6);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    U.uRes.value.set(this.renderer.domElement.width, this.renderer.domElement.height);
    this.setShadow(Math.max(w, h * 1.25) / this.ppu / 2 + 5);
    return changed;
  }

  setShadow(span) {
    const sc = this.sun.shadow.camera;
    sc.left = -span;
    sc.right = span;
    sc.top = span;
    sc.bottom = -span;
    sc.near = 1;
    sc.far = 150;
    sc.updateProjectionMatrix();
    this.texel = (span * 2) / this.sun.shadow.mapSize.x;
  }

  setDpr(v) {
    if (this.fixedDpr) return;
    this.dpr = clamp(v, 0.6, this.maxDpr);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    U.uRes.value.set(this.renderer.domElement.width, this.renderer.domElement.height);
  }

  /** Point the camera at a spot on the ground. */
  look(x, z, time, y = 0) {
    const f = this.focus.set(x, y, z);
    if (this.shake > 0.001) {
      const s = this.shake * 0.22;
      f.addScaledVector(this.right, Math.sin(time * 71) * s).addScaledVector(this.upv, Math.sin(time * 83 + 1) * s);
      this.shake *= 0.86;
    }
    const cam = this.camera;
    const hw = this.width / this.ppu / 2 / this.zoom;
    const hh = this.height / this.ppu / 2 / this.zoom;
    if (cam.right !== hw || cam.top !== hh) {
      cam.left = -hw;
      cam.right = hw;
      cam.top = hh;
      cam.bottom = -hh;
      cam.updateProjectionMatrix();
    }
    cam.position.copy(f).addScaledVector(this.dir, -100);
    cam.lookAt(f);
    cam.updateMatrixWorld();

    // move the shadow frustum in whole texels so edges do not crawl
    const t = this.sun.target.position;
    const a = _v.copy(f);
    this.sunX ??= new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize();
    this.sunY ??= new THREE.Vector3().crossVectors(SUN, this.sunX).normalize();
    const px = Math.round(a.dot(this.sunX) / this.texel) * this.texel;
    const py = Math.round(a.dot(this.sunY) / this.texel) * this.texel;
    const pz = a.dot(SUN);
    t.set(0, 0, 0).addScaledVector(this.sunX, px).addScaledVector(this.sunY, py).addScaledVector(SUN, pz);
    this.sun.position.copy(t).addScaledVector(SUN, 75);
    this.sun.target.updateMatrixWorld();
  }

  /** World point to CSS pixels. */
  project(p, out = { x: 0, y: 0 }) {
    const dx = p.x - this.focus.x;
    const dy = p.y - this.focus.y;
    const dz = p.z - this.focus.z;
    const k = this.ppu * this.zoom;
    out.x = this.width / 2 + (dx * this.right.x + dy * this.right.y + dz * this.right.z) * k;
    out.y = this.height / 2 - (dx * this.upv.x + dy * this.upv.y + dz * this.upv.z) * k;
    return out;
  }

  /** CSS pixels to the origin of a view ray (its direction is always `dir`). */
  rayAt(sx, sy, out) {
    const k = this.ppu * this.zoom;
    return out
      .copy(this.focus)
      .addScaledVector(this.right, (sx - this.width / 2) / k)
      .addScaledVector(this.upv, (this.height / 2 - sy) / k)
      .addScaledVector(this.dir, -100);
  }

  /** Blend the light and backdrop between two moods. */
  mood(a, b, t) {
    const mix = (x, y) => _c.set(x).lerp(_d.set(y), t);
    U.uTop.value.copy(mix(a.top, b.top)).convertLinearToSRGB();
    U.uBot.value.copy(mix(a.bot, b.bot)).convertLinearToSRGB();
    this.sun.color.copy(mix(a.sun, b.sun));
    this.sun.intensity = lerp(a.sunI, b.sunI, t);
    this.hemi.color.copy(mix(a.sky, b.sky));
    this.hemi.groundColor.copy(mix(a.ground, b.ground));
    this.hemi.intensity = lerp(a.hemiI, b.hemiI, t);
    this.sky.uStars.value = lerp(a.stars || 0, b.stars || 0, t);
    this.sky.uAurora.value = lerp(a.aurora || 0, b.aurora || 0, t);
  }

  /** Take a picture of part of the scene. Returns a 2D canvas. Call resize() when done. */
  shoot({ x, y = 0, z, span, w, h, mood, show }) {
    const keep = new Set([this.sun, this.sun.target, this.hemi, this.skyMesh, ...show]);
    const was = this.scene.children.map((c) => [c, c.visible]);
    for (const [c] of was) c.visible = keep.has(c);
    this.width = w;
    this.height = h;
    this.ppu = w / span;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    U.uRes.value.set(w, h);
    this.setShadow(span * 0.9 + 3);
    this.mood(mood, mood, 0);
    this.look(x, z, 0, y);
    this.render();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(this.renderer.domElement, 0, 0);
    for (const [o, v] of was) o.visible = v;
    return c;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
const _v = new THREE.Vector3();
const _c = new THREE.Color();
const _d = new THREE.Color();
