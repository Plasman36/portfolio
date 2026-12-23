import * as THREE from 'three';
import { letters, measure, textVox } from '../voxel/font.js';
import { voxGeometry } from '../voxel/vox.js';
import { MAT } from '../core/materials.js';
import { Spring } from '../core/utils.js';

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];

/**
 * Standing block lettering. Every letter is its own object: it pops up when the ground
 * lands and hops (with a note) when the pointer brushes past.
 */
export function title(isl, lines, { x, z, s = 0.15, up = 2, depth = 5, face, side, cap, capAll, tilt = -0.2, gap = 1.4, tall = 1.15, delay = 0, align = 'left', y = 0, step = 0.05 } = {}) {
  const all = [];
  let n = 0;
  lines.forEach((line, li) => {
    const w = measure(line) * up * s;
    const ox = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
    const zz = z + li * (7 * up * s * tall * 0.62 + gap);
    for (const l of letters(line, { up, depth, face, side, cap, capAll })) {
      const mid = l.w / 2;
      const mesh = new THREE.Mesh(voxGeometry(l.vox, { s, at: [mid, 0, depth / 2], jitter: 0.02 }), MAT.vox);
      mesh.castShadow = mesh.receiveShadow = true;
      const g = new THREE.Group();
      mesh.scale.y = tall;
      mesh.rotation.x = tilt;
      g.add(mesh);
      const px = x + ox + (l.x + mid) * s;
      isl.stand(g, px, zz, { y, pop: delay + n * step });
      const idx = n;
      g.userData.onPop = () => isl.ctx.audio?.note(SCALE[idx % SCALE.length], 0.28, 'pop');
      const hop = new Spring(0, 190, 9);
      const h = isl.hot({
        obj: g,
        free: true,
        quiet: true,
        letter: true,
        box: [px, g.position.y, zz, l.w * s, 7 * up * s * tall, depth * s + 0.5],
        note: idx,
        onEnter: () => {
          hop.kick(isl.ctx.reduced ? 0 : 7.5);
          isl.ctx.audio?.note(SCALE[idx % SCALE.length], 0.5, 'mallet');
        },
        onClick: () => {
          hop.kick(12);
          isl.ctx.audio?.note(SCALE[(idx + 4) % SCALE.length], 0.6, 'mallet');
          isl.ctx.burst?.(isl, px, g.position.y + 1.5, zz + 0.4, 10, [0xffffff, 0xffc93c], { speed: 2.5, up: 4 });
        },
      });
      const y0 = g.position.y;
      h.tick = (dt) => {
        if (hop.still) return;
        const v = hop.step(dt);
        g.position.y = y0 + Math.max(-0.05, v);
        mesh.rotation.z = v * 0.12 * (idx % 2 ? 1 : -1);
        mesh.scale.y = tall * (1 + Math.min(0.16, Math.abs(hop.v) * 0.012));
      };
      all.push(h);
      n++;
    }
  });
  return all;
}

/** Small still lettering baked onto a sign or the ground. */
export function label(isl, text, x, y, z, { s = 0.1, face = 0xffffff, side = null, depth = 1, align = 'center' } = {}) {
  const v = textVox(text, { depth, face, side: side ?? face });
  const w = v.width * s;
  const ox = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
  isl.chunkAt(x, z).geo.add(v, { x: x + ox, y, z, s, jitter: 0, ao: false });
}
