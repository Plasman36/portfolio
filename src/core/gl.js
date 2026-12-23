/**
 * A linked shader pair. Building starts straight away in the background; `ready` says
 * whether using it now would be free of waiting.
 */
export class Program {
  constructor(gl, vert, frag) {
    this.gl = gl;
    this.wait = gl.getExtension('KHR_parallel_shader_compile');
    const p = (this.p = gl.createProgram());
    this.shaders = [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].map(([type, src]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    this.at = null;
  }
  get ready() {
    return !!this.at || !this.wait || this.gl.getProgramParameter(this.p, this.wait.COMPLETION_STATUS_KHR);
  }
  use() {
    const { gl, p } = this;
    if (!this.at) {
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
        throw new Error(this.shaders.map((s) => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      for (const s of this.shaders) gl.deleteShader(s);
      // every uniform by name; samplers get fixed texture units
      this.at = {};
      gl.useProgram(p);
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const { name } = gl.getActiveUniform(p, i);
        const loc = gl.getUniformLocation(p, name);
        this.at[name] = loc;
        if (name in UNIT) gl.uniform1i(loc, UNIT[name]);
      }
      const b = gl.getUniformBlockIndex(p, 'Frame');
      if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0);
    } else gl.useProgram(p);
    return this.at;
  }
}
/** Texture units. */
export const UNIT = { uMats: 0, uShadow: 1, uPic: 2 };

/** Corner order for quads, shared by everything made of them. */
export class QuadIndex {
  constructor(gl) {
    this.gl = gl;
    this.buffer = gl.createBuffer();
    this.n = 0;
  }
  /** Make sure there are at least n quads. Leaves the buffer bound to the current vertex array. */
  fit(n) {
    const { gl } = this;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buffer);
    if (n <= this.n) return;
    n = Math.ceil(n * 1.25);
    const a = new Uint32Array(n * 6);
    for (let q = 0, o = 0, v = 0; q < n; q++, v += 4) {
      a[o++] = v;
      a[o++] = v + 1;
      a[o++] = v + 2;
      a[o++] = v;
      a[o++] = v + 2;
      a[o++] = v + 3;
    }
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW);
    this.n = n;
  }
}
