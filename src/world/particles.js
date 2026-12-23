/** One pool of little cubes for dust, splashes, sparks, snow, petals and confetti. */
export class Particles {
  constructor({ gl }, max = 900) {
    this.gl = gl;
    this.max = max;
    this.count = 0;
    this.list = [];
    // per cube: centre, size, turn, colour
    this.data = new Float32Array(max * 6);
    this.tint = new Uint32Array(this.data.buffer);
    this.vao = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 24, 16);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  }
  /** o: { x, y, z, vx, vy, vz, size, life, color, g (gravity), drag, spin, grow, float } */
  add(o) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ vx: 0, vy: 0, vz: 0, size: 0.12, life: 0.8, g: 9, drag: 0, spin: 0, grow: 0, float: 0, ...o, t: 0, c: o.color ?? 0xffffff });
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
    const { data, tint, list, gl } = this;
    let n = 0;
    for (const p of list) {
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
      const i = n * 6;
      data[i] = p.x;
      data[i + 1] = p.y;
      data[i + 2] = p.z;
      data[i + 3] = p.size * (1 + p.grow * k) * (k < 0.12 ? k / 0.12 : k > 0.6 ? (1 - k) / 0.4 : 1);
      data[i + 4] = p.spin * p.t;
      tint[i + 5] = ((p.c >> 16) & 255) | (p.c & 0xff00) | ((p.c & 255) << 16);
      list[n++] = p;
    }
    list.length = this.count = n;
    if (!n) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 6);
  }
}
