import { Group, Object3D } from './three.js';
import { Mesher, Shape, Vox } from '../voxel/vox.js';

/** Settings a part carries to the shader, added together. */
const RECEIVES = 1;
const FADES = 2;

/** A model that can move, turn, scale and hide on its own. */
export class Part extends Object3D {
  constructor(shape, { casts = true, receives = true, flat = false, alpha = 1 } = {}) {
    super();
    this.shape = shape;
    this.casts = casts;
    this.receives = receives;
    this.flat = flat; // plain colour: no light, no shadow
    this.alpha = alpha; // anything below 1 is drawn last, blended
    this.hi = false; // under the pointer
    this.baked = null; // ground chunks: still props to mesh into it, [vox, options]
    this.ground = null; // ground chunks: the terrain cells it is made of
  }
}

/** Moving line pieces: `at` holds pairs of points. */
export class Lines extends Group {
  constructor(at, color) {
    super();
    this.at = at;
    this.color = color;
    this.fresh = true;
    this.kind = 'lines';
  }
}

/** A flat rectangle showing an image, or one colour until the image is there. */
export class Picture extends Group {
  constructor(w, h, color) {
    super();
    this.size = [w, h];
    this.color = color;
    this.image = null;
    this.kind = 'picture';
  }
}

const cubes = new Map();
/** Plain-coloured unit cube, for cables, pulses and other thin things. */
export function cube(color, alpha = 1) {
  if (!cubes.has(color)) cubes.set(color, new Shape(new Vox().set(0, 0, 0, color), { s: 1, at: [0.5, 0.5, 0.5], jitter: 0, ao: false, raw: true }));
  return new Part(cubes.get(color), { flat: true, casts: false, receives: false, alpha });
}

const spare = []; // meshing buffers not in use
const WIDTH = 1024; // texels across the matrix texture, four per object

/**
 * Everything under one root, drawn in one go. The shapes sit still in one buffer; each
 * vertex knows which object it belongs to and finds that object's matrix in a small texture.
 */
export class Batch {
  constructor(stage, root) {
    this.stage = stage;
    this.root = root;
    this.on = false;
    this.lines = [];
    this.pictures = [];
    this.liquid = null;
    this.gone = []; // how to give everything back
  }

  /** Build the buffers in small steps, so it can be spread over several frames. */
  *build() {
    const parts = [];
    const seen = (o) => {
      if (o instanceof Part) parts.push(o);
      else if (o.kind === 'lines') this.lines.push(o);
      else if (o.kind === 'picture') this.pictures.push(o);
      for (const c of o.children) seen(c);
    };
    seen(this.root);
    parts.forEach((p, i) => (p.slot = i));
    // nearest things first, so hidden pixels are skipped: props, then ground from front to back
    const solid = parts.filter((p) => p.shape && p.alpha >= 1);
    const clear = parts.filter((p) => p.shape && p.alpha < 1);
    const ground = parts.filter((p) => p.baked).sort((a, b) => b.front - a.front);
    const mesher = (spare.pop() || new Mesher()).reset();
    let cost = 0;
    const paid = () => {
      const did = mesher.n - cost > 900;
      if (did) cost = mesher.n;
      return did;
    };
    for (const p of solid) {
      p.shape.mesh(mesher, p.slot, p.casts);
      if (paid()) yield;
    }
    this.own = mesher.n; // things with a place of their own end here, and the ground begins
    this.ownShade = mesher.m;
    for (const p of ground) {
      for (const [vox, o] of p.baked) mesher.add(vox, p.slot, o);
      p.baked = [];
      if (p.ground) mesher.add(p.ground.vox, p.slot, p.ground);
      if (paid()) yield;
    }
    this.solid = mesher.n;
    this.shade = mesher.m;
    // walls between chunks only show while the ground is moving
    for (const p of ground) if (p.ground) mesher.add(p.ground.vox, p.slot, { ...p.ground, walls: true });
    for (const p of ground) p.ground = null;
    this.whole = mesher.n;
    for (const p of clear) p.shape.mesh(mesher, p.slot, false);
    this.all = mesher.n;
    yield;

    const { gl, quads } = this.stage;
    const load = (data, stride) => {
      const vao = gl.createVertexArray();
      const buffer = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribIPointer(0, 4, gl.SHORT, stride, 0);
      if (stride > 8) {
        gl.enableVertexAttribArray(1);
        gl.vertexAttribIPointer(1, 4, gl.UNSIGNED_BYTE, stride, 8);
      }
      quads.fit(this.all);
      this.gone.push(() => {
        gl.deleteVertexArray(vao);
        gl.deleteBuffer(buffer);
      });
      return vao;
    };
    this.vao = load(mesher.bytes, 12);
    if (this.shade) this.shadeVao = load(mesher.shell, 8);
    gl.bindVertexArray(null);
    spare.push(mesher);

    this.count = parts.length;
    this.rows = Math.ceil(parts.length / (WIDTH / 4));
    this.data = new Float32Array(WIDTH * 4 * this.rows);
    this.mats = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mats);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, WIDTH, this.rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    for (const l of this.lines) l.buffer = gl.createBuffer();
    this.on = true;
  }

  /** Collect where everything is and send it to the graphics card. */
  update() {
    const { gl } = this.stage;
    this.root.updateMatrixWorld(true);
    this.walk(this.root, true);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mats);
    const w = this.rows > 1 ? WIDTH : this.count * 4;
    if (w) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, this.rows, gl.RGBA, gl.FLOAT, this.data);
  }
  walk(o, shown) {
    shown = shown && o.visible;
    if (o.slot !== undefined) {
      const d = this.data;
      const i = o.slot * 16;
      if (shown) {
        const m = o.matrixWorld.elements;
        d[i] = m[0];
        d[i + 1] = m[4];
        d[i + 2] = m[8];
        d[i + 3] = m[12];
        d[i + 4] = m[1];
        d[i + 5] = m[5];
        d[i + 6] = m[9];
        d[i + 7] = m[13];
        d[i + 8] = m[2];
        d[i + 9] = m[6];
        d[i + 10] = m[10];
        d[i + 11] = m[14];
        d[i + 12] = o.hi && !o.flat ? 1 : 0;
        d[i + 13] = o.flat ? 1 : 0;
        d[i + 14] = o.alpha;
        d[i + 15] = (o.receives ? RECEIVES : 0) + (o.baked ? FADES : 0);
      } else d.fill(0, i, i + 12); // squashed to nothing
    } else if (o.kind) o.shown = shown;
    const c = o.children;
    for (let i = 0; i < c.length; i++) this.walk(c[i], shown);
  }

  dispose() {
    if (!this.on) return;
    const { gl } = this.stage;
    for (const f of this.gone) f();
    gl.deleteTexture(this.mats);
    this.on = false;
  }
}
