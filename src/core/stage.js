import { Color, Vector3 } from './three.js';
import { Program, QuadIndex } from './gl.js';
import * as S from './shaders.js';
import { clamp, lerp } from './utils.js';

// One fixed camera angle for the whole site: a tilted, slightly turned orthographic view.
export const PITCH = (47 * Math.PI) / 180;
export const YAW = (18 * Math.PI) / 180;

const SUN = new Vector3(-0.56, 0.78, 0.3).normalize();
const SUN_X = new Vector3(0, 1, 0).cross(SUN).normalize();
const SUN_Y = new Vector3().crossVectors(SUN, SUN_X).normalize();
const FAR = 149; // depth covered by the shadow map
const SHADE = 0.72; // how dark a full shadow is, same as in the shaders
const NEAR_VIEW = 1;
const FAR_VIEW = 220;

/**
 * Camera, light and drawing. It draws `batches` (blocks), `bits` (particles) and the backdrop,
 * in that order: one shadow pass and then a handful of draws per frame.
 */
export class Stage {
  /** Takes what index.html prepared: { canvas, gl, quality, dpr, fixed }. */
  constructor({ canvas, gl, quality, dpr, fixed }) {
    if (!gl) throw new Error('WebGL 2 is not available');
    this.quality = quality;
    this.canvas = canvas;
    this.gl = gl;
    this.quads = new QuadIndex(gl);
    const soft = (src) => src.replace('__', quality === 'high' ? '#define SOFT 1.1\n' : '');
    // everything compiles side by side in the background while the islands are built
    this.vox = new Program(gl, S.VOX_VERT, soft(S.VOX_FRAG));
    this.still = new Program(gl, S.STILL_VERT, soft(S.VOX_FRAG));
    this.sky = new Program(gl, S.SKY_VERT, S.SKY_FRAG);
    this.depth = new Program(gl, S.DEPTH_VERT, S.DEPTH_FRAG);
    this.stillDepth = new Program(gl, S.STILL_DEPTH_VERT, S.DEPTH_FRAG);
    this.water = new Program(gl, S.LIQUID_VERT, soft(S.LIQUID_FRAG));
    this.bit = new Program(gl, S.BIT_VERT, S.FLAT_FRAG);
    this.line = new Program(gl, S.LINE_VERT, S.FLAT_FRAG);
    this.pic = new Program(gl, S.PIC_VERT, S.PIC_FRAG);
    this.mat = new Program(gl, S.MAT_VERT, soft(S.MAT_FRAG));
    this.fixedDpr = fixed;
    this.dpr = this.maxDpr = dpr;

    // screen axes in world space
    this.dir = new Vector3(Math.sin(YAW) * Math.cos(PITCH), -Math.sin(PITCH), -Math.cos(YAW) * Math.cos(PITCH));
    this.right = new Vector3(Math.cos(YAW), 0, Math.sin(YAW));
    this.upv = new Vector3().crossVectors(this.right, this.dir).normalize();
    this.focus = new Vector3();
    this.shake = 0;
    this.zoom = 1; // only while the page opens

    /** What to draw. Batches come first to last: nearest things first. */
    this.batches = [];
    this.bits = null;
    this.hi = 0; // highlight strength
    this.time = 0;
    this.stats = { calls: 0, quads: 0 };

    this.frame = new Float32Array(80);
    this.ubo = gl.createBuffer();
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
    gl.bufferData(gl.UNIFORM_BUFFER, this.frame.byteLength, gl.DYNAMIC_DRAW);
    this.empty = gl.createVertexArray();
    this.lineVao = gl.createVertexArray();

    this.map = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    this.mapSize = quality === 'high' ? 2048 : quality === 'mid' ? 1536 : 1024;
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, this.mapSize, this.mapSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    this.mapBuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mapBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.map, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    this.resize();
  }

  /** Can it draw without waiting for shaders? */
  get ready() {
    return this.vox.ready && this.still.ready && this.sky.ready && this.depth.ready && this.stillDepth.ready && this.water.ready && this.bit.ready;
  }

  resize() {
    const c = this.canvas;
    const root = document.documentElement; // (the canvas is not on the page until there is something on it)
    const w = c.clientWidth || root.clientWidth;
    const h = c.clientHeight || root.clientHeight;
    this.width = w;
    this.height = h;
    this.portrait = w / h < 0.82;
    // how many pixels one world unit covers
    this.ppu = this.portrait ? w / 22.5 : Math.min(w / 36.5, h / 20.6);
    // is there room for readable writing on the ground? If not, the text stands upright in front
    this.flat = !this.portrait && this.ppu >= 25;
    this.span = Math.max(w, h * 1.25) / this.ppu / 2 + 5; // half the width of the shadow map
    this.texel = (this.span * 2) / this.mapSize;
    this.fit();
  }
  fit() {
    const w = Math.floor(this.width * this.dpr);
    const h = Math.floor(this.height * this.dpr);
    // every change makes the browser set aside new memory
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }
  setDpr(v) {
    if (this.fixedDpr) return;
    this.dpr = clamp(v, 0.6, this.maxDpr);
    this.fit();
  }

  /** Point the camera at a spot on the ground. */
  look(x, z, time, y = 0) {
    const f = this.focus.set(x, y, z);
    if (this.shake > 0.001) {
      const s = this.shake * 0.22;
      f.addScaledVector(this.right, Math.sin(time * 71) * s).addScaledVector(this.upv, Math.sin(time * 83 + 1) * s);
      this.shake *= 0.86;
    }
    // world to screen
    const d = this.frame;
    const { right: r, upv: u, dir } = this;
    const kx = (2 * this.ppu * this.zoom) / this.width;
    const ky = (2 * this.ppu * this.zoom) / this.height;
    const kz = 2 / (FAR_VIEW - NEAR_VIEW);
    const ax = ['x', 'y', 'z'];
    for (let i = 0; i < 3; i++) {
      d[i * 4] = r[ax[i]] * kx;
      d[i * 4 + 1] = u[ax[i]] * ky;
      d[i * 4 + 2] = dir[ax[i]] * kz;
    }
    d[12] = -r.dot(f) * kx;
    d[13] = -u.dot(f) * ky;
    d[14] = (100 - NEAR_VIEW - dir.dot(f)) * kz - 1;
    d[15] = 1;
    // world to shadow map, moved in whole texels so edges do not crawl
    const k = 1 / (this.span * 2);
    for (let i = 0; i < 3; i++) {
      d[16 + i * 4] = SUN_X[ax[i]] * k;
      d[17 + i * 4] = SUN_Y[ax[i]] * k;
      d[18 + i * 4] = -SUN[ax[i]] / FAR;
    }
    d[28] = 0.5 - Math.round(f.dot(SUN_X) / this.texel) * this.texel * k;
    d[29] = 0.5 - Math.round(f.dot(SUN_Y) / this.texel) * this.texel * k;
    d[30] = (74 + f.dot(SUN)) / FAR;
    d[31] = 1;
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
    if (a === this.moodA && b === this.moodB && t === this.moodT) return;
    this.moodA = a;
    this.moodB = b;
    this.moodT = t;
    const d = this.frame;
    const put = (at, x, y, k) => {
      _c.set(x).lerp(_d.set(y), t);
      if (k === 0) _c.convertLinearToSRGB();
      else _c.multiplyScalar(k / Math.PI);
      _c.toArray(d, at);
    };
    put(32, a.sun, b.sun, lerp(a.sunI, b.sunI, t));
    const hemi = lerp(a.hemiI, b.hemiI, t);
    put(36, a.sky, b.sky, hemi);
    put(40, a.ground, b.ground, hemi);
    d[43] = lerp(a.stars || 0, b.stars || 0, t);
    put(44, a.top, b.top, 0);
    d[47] = lerp(a.aurora || 0, b.aurora || 0, t);
    put(48, a.bot, b.bot, 0);
    // light on the three visible sides of everything that never turns
    [[0, 1, 0], [0, 0, 1], [-1, 0, 0]].forEach((n, i) => {
      const sun = n[0] * SUN.x + n[1] * SUN.y + n[2] * SUN.z;
      for (let c = 0; c < 3; c++) {
        const amb = lerp(d[40 + c], d[36 + c], 0.5 * n[1] + 0.5);
        d[56 + i * 4 + c] = 1.055 * (amb + d[32 + c] * sun) ** (1 / 2.4);
        d[68 + i * 4 + c] = 1.055 * (amb + d[32 + c] * sun * (1 - SHADE)) ** (1 / 2.4);
      }
    });
  }

  // ---- drawing -----------------------------------------------------------------------

  draw(quads, from = 0) {
    if (quads <= 0) return;
    const { gl, stats } = this;
    gl.drawElements(gl.TRIANGLES, quads * 6, gl.UNSIGNED_INT, from * 24);
    stats.calls++;
    stats.quads += quads;
  }

  render() {
    const { gl, frame: d, stats } = this;
    if (gl.isContextLost()) return;
    stats.calls = stats.quads = 0;
    d[35] = this.time;
    d[39] = this.hi;
    d[51] = this.canvas.height;
    SUN.toArray(d, 52);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);

    const list = this.batches.filter((b) => b.on && b.seen);
    for (const b of list) b.update();

    // what the sun sees
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mapBuffer);
    gl.viewport(0, 0, this.mapSize, this.mapSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    const casts = list.filter((b) => b.casts !== false && b.shade);
    this.depth.use();
    for (const b of casts) {
      gl.bindVertexArray(b.shadeVao);
      gl.bindTexture(gl.TEXTURE_2D, b.mats);
      this.draw(b.moving ? b.shade : b.ownShade);
    }
    let at = this.stillDepth.use();
    for (const b of casts) {
      if (b.moving || b.shade === b.ownShade) continue;
      gl.bindVertexArray(b.shadeVao);
      gl.uniform3fv(at.uAt, b.root.position.toArray());
      this.draw(b.shade - b.ownShade, b.ownShade);
    }

    // what the visitor sees
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.vox.use();
    let clear = false;
    for (const b of list) {
      gl.bindVertexArray(b.vao);
      gl.bindTexture(gl.TEXTURE_2D, b.mats);
      this.draw(b.moving ? b.whole : b.own);
      clear ||= b.all > b.whole;
    }
    at = this.still.use();
    for (const b of list) {
      if (b.moving || b.solid === b.own) continue;
      gl.bindVertexArray(b.vao);
      gl.uniform3fv(at.uAt, b.root.position.toArray());
      this.draw(b.solid - b.own, b.own);
    }
    for (const b of list) if (b.liquid) this.drawLiquid(b);
    for (const b of list) for (const l of b.lines) if (l.shown) this.drawLines(l);
    gl.disable(gl.CULL_FACE);
    for (const b of list) for (const p of b.pictures) if (p.shown) this.drawPicture(p);
    if (this.bits?.count) {
      this.bit.use();
      gl.bindVertexArray(this.bits.vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 14, this.bits.count);
      stats.calls++;
    }
    // the backdrop goes last so it only fills what is left
    this.sky.use();
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    stats.calls++;
    gl.enable(gl.CULL_FACE);
    if (clear) {
      this.vox.use();
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
      gl.depthMask(false);
      for (const b of list) {
        if (b.all === b.whole) continue;
        gl.bindVertexArray(b.vao);
        gl.bindTexture(gl.TEXTURE_2D, b.mats);
        this.draw(b.all - b.whole, b.whole);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }

  drawLiquid(b) {
    const { gl } = this;
    const at = this.water.use();
    const l = b.liquid;
    for (const k in l.colors) gl.uniform3fv(at[k], l.colors[k]);
    gl.uniform2fv(at.uLava, l.lava);
    gl.bindVertexArray(l.vao);
    gl.bindTexture(gl.TEXTURE_2D, b.mats);
    this.draw(l.n);
  }

  drawLines(l) {
    if (!this.line.ready) return;
    const { gl } = this;
    const at = this.line.use();
    gl.bindVertexArray(this.lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, l.buffer);
    if (l.fresh) gl.bufferData(gl.ARRAY_BUFFER, l.at, gl.DYNAMIC_DRAW);
    l.fresh = false;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(at.uModel, false, l.matrixWorld.elements);
    gl.uniform3fv(at.uTint, rgb(l.color));
    gl.drawArrays(gl.LINES, 0, l.at.length / 3);
    this.stats.calls++;
  }

  drawPicture(p) {
    const program = p.flat ? this.mat : this.pic;
    if (!program.ready) return;
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE2);
    if (!p.texture || p.image) {
      p.texture ??= gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, p.texture);
      if (p.image) {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!p.flat);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, p.image);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.generateMipmap(gl.TEXTURE_2D);
        const more = gl.getExtension('EXT_texture_filter_anisotropic');
        if (more) gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        p.image.close?.();
        p.image = null;
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...rgb(p.color).map((v) => v * 255), 255]));
        gl.generateMipmap(gl.TEXTURE_2D);
      }
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    } else gl.bindTexture(gl.TEXTURE_2D, p.texture);
    gl.activeTexture(gl.TEXTURE0);
    const at = program.use();
    if (p.flat) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.bindVertexArray(this.empty);
    gl.uniformMatrix4fv(at.uModel, false, p.matrixWorld.elements);
    gl.uniform2fv(at.uSize, p.size);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (p.flat) gl.disable(gl.BLEND);
    this.stats.calls++;
  }
}
const rgb = (c) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const _c = new Color();
const _d = new Color();
