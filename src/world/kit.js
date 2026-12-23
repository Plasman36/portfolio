import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);

/** Strip a geometry down to the attributes every part shares so merges never fail. */
function normalise(g) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const name of Object.keys(out.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') out.deleteAttribute(name);
  }
  if (!out.attributes.uv) {
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  }
  if (!out.attributes.normal) out.computeVertexNormals();
  return out;
}

/**
 * Kit: procedural modelling in a few lines. Push primitives into material
 * buckets, then build() merges each bucket into a single mesh (one draw call
 * per material, however many parts were added).
 */
export class Kit {
  constructor() {
    this.buckets = new Map();
  }

  add(mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const g = normalise(geo);
    _q.setFromEuler(_e.set(rx, ry, rz));
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    let list = this.buckets.get(mat);
    if (!list) this.buckets.set(mat, (list = []));
    list.push(g);
    return this;
  }

  box(mat, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.add(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  }

  rbox(mat, w, h, d, r, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 3) {
    return this.add(mat, new RoundedBoxGeometry(w, h, d, seg, r), x, y, z, rx, ry, rz);
  }

  /** Cylinder along Y by default. rTop lets it taper. */
  cyl(mat, r, h, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 20, rTop = r) {
    return this.add(mat, new THREE.CylinderGeometry(rTop, r, h, seg), x, y, z, rx, ry, rz);
  }

  /** Cylinder spanning two points. */
  tube(mat, r, a, b, seg = 10, rEnd = r) {
    _v1.set(a[0], a[1], a[2]);
    _v2.set(b[0], b[1], b[2]);
    const len = _v1.distanceTo(_v2);
    const g = normalise(new THREE.CylinderGeometry(rEnd, r, len, seg));
    _q.setFromUnitVectors(_yAxis, _p.subVectors(_v2, _v1).normalize());
    _m.compose(_p.addVectors(_v1, _v2).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    g.applyMatrix4(_m);
    let list = this.buckets.get(mat);
    if (!list) this.buckets.set(mat, (list = []));
    list.push(g);
    return this;
  }

  sphere(mat, r, x = 0, y = 0, z = 0, seg = 16, sx = 1, sy = 1, sz = 1) {
    return this.add(mat, new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1)), x, y, z, 0, 0, 0, sx, sy, sz);
  }

  torus(mat, R, r, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, seg = 24, arc = Math.PI * 2) {
    return this.add(mat, new THREE.TorusGeometry(R, r, 8, seg, arc), x, y, z, rx, ry, rz);
  }

  capsule(mat, r, len, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.add(mat, new THREE.CapsuleGeometry(r, len, 6, 14), x, y, z, rx, ry, rz);
  }

  /** Merge another kit in, with an optional transform. */
  merge(other, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    _q.setFromEuler(_e.set(rx, ry, rz));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.clone(), new THREE.Vector3(s, s, s));
    for (const [mat, list] of other.buckets) {
      let mine = this.buckets.get(mat);
      if (!mine) this.buckets.set(mat, (mine = []));
      for (const g of list) mine.push(g.clone().applyMatrix4(m));
    }
    return this;
  }

  /** All geometry in one piece (ignores materials). Used for point-cloud sampling. */
  geometry() {
    const all = [];
    for (const list of this.buckets.values()) all.push(...list);
    return mergeGeometries(all, false);
  }

  /** Merge each bucket into a mesh. `mats` maps string keys to materials. */
  build(mats, { cast = true, receive = true, name = '' } = {}) {
    const group = new THREE.Group();
    group.name = name;
    for (const [key, list] of this.buckets) {
      if (!list.length) continue;
      const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
      const material = typeof key === 'string' ? mats[key] : key;
      if (!material) throw new Error(`Kit: unknown material "${key}"`);
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = cast && !material.transparent && !material.isMeshBasicMaterial;
      mesh.receiveShadow = receive && !material.isMeshBasicMaterial;
      mesh.name = typeof key === 'string' ? key : material.name;
      group.add(mesh);
    }
    return group;
  }
}

/** Shortcut: build a kit with a callback. */
export function make(mats, fn, opts) {
  const k = new Kit();
  fn(k);
  return k.build(mats, opts);
}
