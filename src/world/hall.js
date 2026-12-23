import * as THREE from 'three';
import { Kit } from './kit.js';
import { rng, clamp, noise1 } from '../core/utils.js';

/** Shared dimensions of the factory. One unit is one metre. */
export const LINE = {
  spacing: 48, // distance between stations along -Z
  count: 7,
  beltY: 0.9,
  beltW: 1.5,
  hallW: 31,
  hallH: 11.5,
  zStart: 44,
  colX: 11.6,
  stripX: 5.2,
  stripY: 9.1,
  bay: 12,
};
LINE.zEnd = -(LINE.count - 1) * LINE.spacing - 50;
export const stationZ = (k) => -k * LINE.spacing;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function setInst(mesh, i, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
  _q.setFromEuler(_e.set(rx, ry, rz));
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  mesh.setMatrixAt(i, _m);
}

/** A small studio of strip lights, baked into the reflection environment. */
export function buildEnvironment(renderer) {
  const env = new THREE.Scene();
  const add = (w, h, d, x, y, z, r, g, b) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial());
    m.material.color.setRGB(r, g, b);
    m.position.set(x, y, z);
    env.add(m);
  };
  const shell = new THREE.Mesh(
    new THREE.BoxGeometry(60, 30, 60),
    new THREE.MeshBasicMaterial({ color: 0x06080b, side: THREE.BackSide })
  );
  env.add(shell);
  // overhead strips
  for (const x of [-9, -3, 3, 9]) add(0.7, 0.1, 30, x, 12, 0, 9, 9.6, 11);
  add(26, 0.1, 0.7, 0, 12, -12, 6, 6.4, 7.4);
  add(26, 0.1, 0.7, 0, 12, 12, 6, 6.4, 7.4);
  // a warm bounce on one side, cool windows on the other
  add(0.2, 7, 18, -28, 4, 0, 2.2, 1.0, 0.45);
  add(0.2, 4, 26, 28, 9, 0, 0.35, 0.6, 1.3);
  // floor bounce
  add(50, 0.1, 50, 0, -8, 0, 0.05, 0.055, 0.065);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(env, 0.03);
  pmrem.dispose();
  env.traverse((o) => {
    if (o.isMesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return rt.texture;
}

/**
 * Polished concrete with a real planar reflection. The reflection is rendered
 * once per frame at reduced size and blurred through its mip chain by the
 * floor's roughness, so worn patches smear the lights and polished ones mirror them.
 */
export class Floor {
  constructor({ tex, tier }) {
    this.scale = tier.refl;
    this.enabled = this.scale > 0;
    this.rt = new THREE.WebGLRenderTarget(256, 256, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    this.vcam = new THREE.PerspectiveCamera();
    this.vcam.layers.set(0);
    this.texMatrix = new THREE.Matrix4();
    this.uniforms = {
      tRefl: { value: this.rt.texture },
      tNoise: { value: tex.noise },
      uReflMatrix: { value: this.texMatrix },
      uReflStrength: { value: this.enabled ? 1 : 0 },
      uPowerZ: { value: 1e5 },
      uPoolGain: { value: 1 },
    };

    const mat = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.5, metalness: 0.0 });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform mat4 uReflMatrix;
           varying vec4 vReflUv;
           varying vec3 vWPos;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
           vReflUv = uReflMatrix * vec4(position, 1.0);
           vWPos = (modelMatrix * vec4(position, 1.0)).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D tRefl;
           uniform sampler2D tNoise;
           uniform float uReflStrength;
           uniform float uPowerZ;
           uniform float uPoolGain;
           varying vec4 vReflUv;
           varying vec3 vWPos;
           float fWear;
           vec3 fN2;`
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           vec3 fN1 = texture2D(tNoise, vWPos.xz * 0.037).rgb;
           fN2 = texture2D(tNoise, vWPos.xz * 0.29 + 0.37).rgb;
           vec3 fN3 = texture2D(tNoise, vWPos.xz * 1.7).rgb;
           fWear = smoothstep(0.38, 0.7, fN1.g * 0.72 + fN2.g * 0.28);
           diffuseColor.rgb *= mix(0.72, 1.18, fN1.r * 0.6 + fN3.r * 0.4);
           // expansion joints every 6 m
           vec2 jt = abs(fract(vWPos.xz / 6.0 + 0.5) - 0.5) * 6.0;
           float joint = 1.0 - smoothstep(0.0, 0.035, min(jt.x, jt.y));
           diffuseColor.rgb *= 1.0 - joint * 0.55;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           roughnessFactor = mix(0.16, 0.62, fWear) + (fN2.b - 0.5) * 0.08;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           // pools of light under the overhead strips, switched on bank by bank
           float px = exp(-pow((abs(vWPos.x) - ${LINE.stripX.toFixed(1)}) / 3.4, 2.0));
           float pz = 0.7 + 0.3 * cos(vWPos.z * 6.2831853 / ${LINE.bay.toFixed(1)});
           float powered = smoothstep(uPowerZ - 1.0, uPowerZ + 9.0, vWPos.z);
           totalEmissiveRadiance += diffuseColor.rgb * vec3(0.86, 0.93, 1.0) * px * pz * powered * 0.42 * uPoolGain;`
        )
        .replace(
          '#include <opaque_fragment>',
          `vec2 ruv = vReflUv.xy / vReflUv.w;
           ruv += (fN2.rg - 0.5) * 0.012 * (0.4 + fWear);
           float lod = (0.4 + fWear * 3.4) * 1.5;
           vec3 refl = textureLod(tRefl, ruv, lod).rgb;
           float fres = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.2);
           float rs = uReflStrength * mix(0.1, 0.95, fres) * (1.0 - fWear * 0.72);
           outgoingLight += refl * rs;
           #include <opaque_fragment>`
        );
    };
    this.material = mat;

    const len = LINE.zStart - LINE.zEnd + 40;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LINE.hallW + 10, len), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, 0, (LINE.zStart + LINE.zEnd) / 2);
    mesh.receiveShadow = true;
    mesh.name = 'floor';
    this.mesh = mesh;

    this._n = new THREE.Vector3(0, 1, 0);
    this._rp = new THREE.Vector3();
    this._cp = new THREE.Vector3();
    this._view = new THREE.Vector3();
    this._look = new THREE.Vector3();
    this._tgt = new THREE.Vector3();
    this._rot = new THREE.Matrix4();
    this._plane = new THREE.Plane();
    this._clip = new THREE.Vector4();
    this._qv = new THREE.Vector4();
  }

  resize(w, h, dpr) {
    if (!this.enabled) return;
    this.rt.setSize(Math.max(64, Math.round(w * dpr * this.scale)), Math.max(64, Math.round(h * dpr * this.scale)));
  }

  /** Mirror the camera through the floor plane and render the scene into the reflection target. */
  render(renderer, scene, camera) {
    if (!this.enabled) return;
    const { vcam, _n: n, _rp: rp, _cp: cp, _view: view, _look: look, _tgt: tgt, _rot: rot } = this;
    rp.set(0, 0, 0);
    cp.setFromMatrixPosition(camera.matrixWorld);
    view.subVectors(rp, cp);
    if (view.dot(n) > 0) return;
    view.reflect(n).negate().add(rp);
    rot.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rot).add(cp);
    tgt.subVectors(rp, look).reflect(n).negate().add(rp);
    vcam.position.copy(view);
    vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(n);
    vcam.lookAt(tgt);
    vcam.near = camera.near;
    vcam.far = camera.far;
    vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(camera.projectionMatrix);

    this.texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.texMatrix.multiply(vcam.projectionMatrix);
    this.texMatrix.multiply(vcam.matrixWorldInverse);
    this.texMatrix.multiply(this.mesh.matrixWorld);

    // Oblique near plane so nothing below the floor leaks into the mirror.
    this._plane.setFromNormalAndCoplanarPoint(n, rp);
    this._plane.applyMatrix4(vcam.matrixWorldInverse);
    const clip = this._clip.set(this._plane.normal.x, this._plane.normal.y, this._plane.normal.z, this._plane.constant);
    const pm = vcam.projectionMatrix;
    const q = this._qv;
    q.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    pm.elements[2] = clip.x;
    pm.elements[6] = clip.y;
    pm.elements[10] = clip.z + 1.0 - 0.003;
    pm.elements[14] = clip.w;

    this.mesh.visible = false;
    const prevTarget = renderer.getRenderTarget();
    const prevAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, vcam);
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevAuto;
    this.mesh.visible = true;
  }
}

/** The building: columns, trusses, strip lights, walls, services and clutter. */
export class Hall {
  constructor({ mats, tex, tier }) {
    this.group = new THREE.Group();
    this.group.name = 'hall';
    const { hallW: W, hallH: H, zStart, zEnd, colX, stripX, stripY, bay } = LINE;
    const len = zStart - zEnd;
    const zMid = (zStart + zEnd) / 2;
    const rand = rng(42);

    // ---- structure (one instanced unit box does all the steelwork)
    const bays = [];
    for (let z = Math.floor(zStart / bay) * bay; z >= zEnd; z -= bay) bays.push(z);
    const perBay = 2 * 3 + 2 + 2 * 9 + 9; // columns + chords + webs + posts
    const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mats.steelDark, bays.length * perBay + 16);
    let bi = 0;
    for (const z of bays) {
      for (const sx of [-1, 1]) {
        const x = sx * colX;
        setInst(beams, bi++, x, H / 2, z - 0.17, 0.36, H, 0.035);
        setInst(beams, bi++, x, H / 2, z + 0.17, 0.36, H, 0.035);
        setInst(beams, bi++, x, H / 2, z, 0.03, H, 0.32);
      }
      // truss chords
      setInst(beams, bi++, 0, H - 0.35, z, colX * 2 + 0.4, 0.16, 0.16);
      setInst(beams, bi++, 0, H - 1.75, z, colX * 2 + 0.4, 0.14, 0.14);
      const panels = 9;
      const pw = (colX * 2) / panels;
      for (let i = 0; i < panels; i++) {
        const x0 = -colX + i * pw;
        const up = i % 2 === 0;
        const ang = Math.atan2(1.4, pw) * (up ? 1 : -1);
        setInst(beams, bi++, x0 + pw / 2, H - 1.05, z, Math.hypot(pw, 1.4), 0.07, 0.07, 0, 0, ang);
        setInst(beams, bi++, x0, H - 1.05, z, 0.07, 1.4, 0.07);
      }
      for (let i = 0; i < panels; i++) {
        // knee brace hints at the column heads
        if (i === 0 || i === panels - 1) {
          const sx = i === 0 ? -1 : 1;
          setInst(beams, bi++, sx * (colX - 0.7), H - 2.6, z, 2.0, 0.08, 0.08, 0, 0, sx * -0.9);
        } else {
          setInst(beams, bi++, 0, -50, 0, 0.01, 0.01, 0.01);
        }
      }
    }
    // purlins running the length of the hall
    for (const x of [-10, -6.7, -3.3, 0, 3.3, 6.7, 10]) setInst(beams, bi++, x, H - 0.2, zMid, 0.12, 0.18, len);
    beams.count = bi;
    beams.instanceMatrix.needsUpdate = true;
    beams.castShadow = false;
    beams.receiveShadow = false;
    beams.name = 'beams';
    this.group.add(beams);

    // ---- shell
    const kit = new Kit();
    kit.box('roof', W + 2, 0.2, len + 20, 0, H + 0.1, zMid);
    kit.box('roof', W + 2, H + 4, 0.4, 0, H / 2, zStart + 4);
    this.group.add(kit.build({ roof: new THREE.MeshBasicMaterial({ color: 0x040506 }) }, { cast: false, receive: false }));

    const wallGeo = new THREE.PlaneGeometry(len + 20, H);
    wallGeo.attributes.uv.array.forEach((v, i, a) => {
      if (i % 2 === 0) a[i] = v * ((len + 20) / 1.1);
    });
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(wallGeo, mats.wall);
      wall.position.set(sx * (W / 2), H / 2, zMid);
      wall.rotation.y = -sx * Math.PI * 0.5;
      this.group.add(wall);
    }

    // ---- clerestory windows: faint night sky, the only cool light in the building
    const winCount = Math.floor(len / 6) * 2;
    const windows = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.6, 1.5), mats.glowBlue, winCount);
    let wi = 0;
    for (let z = zStart - 4; z > zEnd; z -= 6) {
      for (const sx of [-1, 1]) {
        setInst(windows, wi++, sx * (W / 2 - 0.06), 8.4, z, 1, 1, 1, 0, -sx * Math.PI * 0.5, 0);
      }
    }
    windows.count = wi;
    this.group.add(windows);

    // ---- services: pipe runs, a main duct, cable trays
    const svc = new Kit();
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - 0.5);
      svc.cyl('steel', 0.11, len, x, 6.3, zMid, Math.PI / 2, 0, 0, 10);
      svc.cyl('alu', 0.075, len, x, 6.62, zMid, Math.PI / 2, 0, 0, 8);
      svc.cyl('steelDark', 0.16, len, x - sx * 0.1, 5.85, zMid, Math.PI / 2, 0, 0, 10);
      svc.box('steelDark', 0.5, 0.06, len, sx * (colX - 1.1), 7.4, zMid); // cable tray
      svc.box('steelDark', 0.04, 0.14, len, sx * (colX - 1.35), 7.46, zMid);
      svc.box('steelDark', 0.04, 0.14, len, sx * (colX - 0.85), 7.46, zMid);
    }
    svc.cyl('alu', 0.55, len, 8.2, H - 2.9, zMid, Math.PI / 2, 0, 0, 18);
    for (let z = zStart; z > zEnd; z -= 4) svc.torus('steelDark', 0.57, 0.035, 8.2, H - 2.9, z, 0, 0, 0, 18);
    for (const z of bays) {
      svc.box('steelDark', 0.05, 1.3, 0.05, 8.2, H - 2.05, z); // duct hangers
      for (const sx of [-1, 1]) svc.box('steelDark', 0.04, H - 7.5, 0.04, sx * (colX - 1.1), (H + 7.4) / 2, z - 0.4);
    }
    this.group.add(svc.build(mats, { cast: false, receive: false, name: 'services' }));

    // ---- strip lights (instanced so each can flicker on by itself)
    const strips = [];
    for (let z = Math.floor(zStart / bay) * bay - bay / 2; z > zEnd; z -= bay) {
      for (const sx of [-1, 1]) strips.push({ x: sx * stripX, z, len: 7.4, cross: false });
    }
    for (let k = 0; k < LINE.count; k++) {
      // cross strips over each station
      strips.push({ x: 0, z: stationZ(k) + 4.2, len: 9, cross: true });
      strips.push({ x: 0, z: stationZ(k) - 4.2, len: 9, cross: true });
    }
    this.strips = strips;
    const tubeGeo = new THREE.BoxGeometry(0.16, 0.07, 1);
    const tubeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const tubes = new THREE.InstancedMesh(tubeGeo, tubeMat, strips.length);
    const housings = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.1, 1), mats.steelDark, strips.length);
    const hangers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 1, 0.025), mats.steelDark, strips.length * 2);
    strips.forEach((s, i) => {
      const ry = s.cross ? Math.PI / 2 : 0;
      const y = s.cross ? stripY - 0.5 : stripY;
      setInst(tubes, i, s.x, y, s.z, 1, 1, s.len, 0, ry, 0);
      setInst(housings, i, s.x, y + 0.085, s.z, 1, 1, s.len + 0.2, 0, ry, 0);
      const hh = H - 1.75 - y;
      const off = s.len * 0.4;
      setInst(hangers, i * 2, s.x + (s.cross ? off : 0), y + hh / 2, s.z + (s.cross ? 0 : off), 1, hh, 1);
      setInst(hangers, i * 2 + 1, s.x - (s.cross ? off : 0), y + hh / 2, s.z - (s.cross ? 0 : off), 1, hh, 1);
      s.on = 0; // 0 off, 1 on
      s.t0 = Infinity; // time it was switched
      s.seed = rand() * 100;
      tubes.setColorAt(i, _c.setRGB(0.012, 0.013, 0.016));
    });
    tubes.instanceColor.needsUpdate = true;
    tubes.name = 'strips';
    this.tubes = tubes;
    this.group.add(tubes, housings, hangers);

    // ---- racking and clutter down both walls: free parallax
    const clutter = new Kit();
    const crateMats = ['steelDark', 'grey', 'black', 'crate'];
    for (const z of bays) {
      for (const sx of [-1, 1]) {
        const r = rand();
        const cx = sx * (colX + 1.6);
        const cz = z - bay / 2;
        if (Math.abs(cz - Math.round(cz / LINE.spacing) * LINE.spacing) > 60) continue;
        if (r < 0.62) {
          // pallet rack: uprights, beams, boxes
          const w = 7.6;
          for (const dz of [-w / 2, 0, w / 2]) {
            clutter.box('steel', 0.09, 6.4, 0.09, cx - 0.55, 3.2, cz + dz);
            clutter.box('steel', 0.09, 6.4, 0.09, cx + 0.55, 3.2, cz + dz);
          }
          for (const y of [0.2, 2.1, 4.0, 5.9]) {
            clutter.box('steelDark', 0.07, 0.12, w, cx - 0.55, y, cz);
            clutter.box('steelDark', 0.07, 0.12, w, cx + 0.55, y, cz);
            if (y > 5) continue;
            for (let s = 0; s < 4; s++) {
              if (rand() < 0.22) continue;
              const bw = 1.1 + rand() * 0.5;
              const bh = 0.7 + rand() * 0.9;
              clutter.box(crateMats[(rand() * 4) | 0], 0.95, bh, bw, cx, y + 0.08 + bh / 2, cz - w / 2 + 1 + s * 1.85, 0, (rand() - 0.5) * 0.08, 0);
            }
          }
        } else if (r < 0.86) {
          // floor stack of crates and drums
          for (let s = 0; s < 5; s++) {
            const bw = 0.9 + rand() * 0.6;
            const bh = 0.6 + rand() * 0.8;
            const px = cx - sx * rand() * 1.8;
            const pz = cz + (rand() - 0.5) * 7;
            clutter.box('crate', bw + 0.2, 0.14, bw + 0.2, px, 0.07, pz, 0, rand() * 0.4, 0);
            clutter.box(crateMats[(rand() * 4) | 0], bw, bh, bw, px, 0.14 + bh / 2, pz, 0, rand() * 0.4, 0);
            if (rand() < 0.5) clutter.cyl('steelDark', 0.29, 0.88, px + 1.1, 0.44, pz + 0.3, 0, 0, 0, 14);
          }
        }
      }
    }
    // walkway rails
    for (const sx of [-1, 1]) {
      const x = sx * 8.4;
      clutter.cyl('steel', 0.03, len, x, 1.05, zMid, Math.PI / 2, 0, 0, 6);
      clutter.cyl('steel', 0.03, len, x, 0.55, zMid, Math.PI / 2, 0, 0, 6);
      for (let z = zStart; z > zEnd; z -= 3) clutter.cyl('steel', 0.035, 1.05, x, 0.525, z, 0, 0, 0, 6);
    }
    this.group.add(clutter.build(mats, { cast: false, receive: true, name: 'clutter' }));

    // ---- painted floor lines
    const paint = new Kit();
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xd9571a, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    for (const sx of [-1, 1]) {
      paint.add(lineMat, new THREE.PlaneGeometry(0.12, len), sx * 2.6, 0.004, zMid, -Math.PI / 2, 0, 0);
      paint.add(whiteMat, new THREE.PlaneGeometry(0.1, len), sx * 7.2, 0.004, zMid, -Math.PI / 2, 0, 0);
      paint.add(whiteMat, new THREE.PlaneGeometry(0.1, len), sx * 9.6, 0.004, zMid, -Math.PI / 2, 0, 0);
    }
    const painted = paint.build({}, { cast: false, receive: true, name: 'paint' });
    this.group.add(painted);

    this.powerZ = 1e5; // everything with z greater than this is lit
    this._dirty = false;
  }

  /** Switch on every strip between zFrom and zTo, rolling away from zFrom. */
  powerBank(zFrom, zTo, time, { instant = false, stagger = 0.085 } = {}) {
    const lo = Math.min(zFrom, zTo);
    const hi = Math.max(zFrom, zTo);
    const hits = this.strips.filter((s) => !s.on && s.z >= lo && s.z <= hi);
    hits.sort((a, b) => Math.abs(a.z - zFrom) - Math.abs(b.z - zFrom));
    hits.forEach((s, i) => {
      s.on = 1;
      s.t0 = instant ? -100 : time + Math.floor(i / 2) * stagger + (i % 2) * 0.03;
    });
    this._dirty = true;
    return hits.length ? hits.map((s) => s.t0) : [];
  }

  update(time) {
    // Animate only strips that are mid-flicker; settled ones keep their colour.
    let front = 1e5;
    let changed = false;
    const strips = this.strips;
    for (let i = 0; i < strips.length; i++) {
      const s = strips[i];
      if (!s.on) continue;
      const age = time - s.t0;
      if (age < 0) continue;
      if (!s.cross) front = Math.min(front, s.z - LINE.bay * 0.5);
      if (s.done) continue;
      let level;
      if (age > 0.9) {
        level = 1;
        s.done = true;
      } else {
        // fluorescent start: a couple of stutters, then it catches
        const stutter = noise1(time * 34 + s.seed) > 0.1 - age * 1.4 ? 1 : 0.08;
        level = clamp(age * 2.2) * stutter;
        level = Math.max(level, clamp((age - 0.55) * 3));
      }
      this.tubes.setColorAt(i, _c.setRGB(0.012 + 3.4 * level, 0.013 + 3.6 * level, 0.016 + 4.0 * level));
      changed = true;
    }
    if (changed) this.tubes.instanceColor.needsUpdate = true;
    if (front < 9e4) {
      if (this.powerZ > 9e4) this.powerZ = front + 30;
      this.powerZ += (front - this.powerZ) * 0.06;
    }
  }
}
