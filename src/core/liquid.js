import { Color } from './three.js';
import { UNIT as SCALE } from '../voxel/vox.js';

/**
 * The water, lava and waterfalls of one island, drawn in one go. Every quad belongs to a
 * chunk of ground and moves with it.
 *  colours  { deep, shallow, light, foam, lava, glow }
 *  quads    [chunk, face, four corners, four distances to the bank or null on falling sheets]
 */
export class Liquid {
  constructor(stage, { deep, shallow, light, foam, lava = false, glow = 0 }, quads) {
    const { gl } = stage;
    this.colors = { uDeep: deep, uShallow: shallow, uLight: light, uFoam: foam };
    for (const k in this.colors) this.colors[k] = new Color(this.colors[k]).toArray();
    this.lava = [lava ? 1 : 0, glow];
    this.n = quads.length;
    const buf = new ArrayBuffer(this.n * 48);
    const i16 = new Int16Array(buf);
    const u8 = new Uint8Array(buf);
    let v = 0;
    for (const [part, face, at, shore] of quads)
      for (let q = 0; q < 4; q++, v++) {
        i16[v * 6] = Math.round(at[q][0] * SCALE);
        i16[v * 6 + 1] = Math.round(at[q][1] * SCALE);
        i16[v * 6 + 2] = Math.round(at[q][2] * SCALE);
        i16[v * 6 + 3] = Math.round((shore ? shore[q] : -1) * 1000);
        u8[v * 12 + 8] = part.slot & 255;
        u8[v * 12 + 9] = part.slot >> 8;
        u8[v * 12 + 10] = face;
      }
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribIPointer(0, 4, gl.SHORT, 12, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribIPointer(1, 4, gl.UNSIGNED_BYTE, 12, 8);
    stage.quads.fit(this.n);
    gl.bindVertexArray(null);
  }
}
