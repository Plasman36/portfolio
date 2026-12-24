import * as THREE from '../core/three.js';
import { letters, measure, textVox } from '../voxel/font.js';
import { Spring, hash } from '../core/utils.js';

const HIGH = 30; // where letters start to fall, in world units
const PULL = 90;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];

/**
 * Standing block lettering. Every letter is its own object: it drops out of the sky once the
 * ground under it has landed, and hops (with a note) when the pointer brushes past.
 */
export function title(isl, lines, { x, z, s = 0.15, up = 2, depth = 5, face, side, cap, capAll, tilt = -0.2, gap = 1.4, tall = 1.15, delay = 0, align = 'left', y = 0, step = 0.05 } = {}) {
  const all = [];
  let n = 0;
  const { ctx } = isl;
  const count = lines.join('').replace(/ /g, '').length;
  const heavy = s > 0.1;
  lines.forEach((line, li) => {
    const w = measure(line) * up * s;
    const ox = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
    const zz = z + li * (7 * up * s * tall * 0.62 + gap);
    for (const l of letters(line, { up, depth, face, side, cap, capAll })) {
      const mid = l.w / 2;
      const mesh = isl.mesh(l.vox, { s, at: [mid, 0, depth / 2], jitter: 0.02, iso: true });
      const g = new THREE.Group();
      mesh.scale.y = tall;
      mesh.rotation.x = tilt;
      g.add(mesh);
      const px = x + ox + (l.x + mid) * s;
      isl.stand(g, px, zz, { y });
      const idx = n;
      const hop = new Spring(0, 190, 9);
      const squash = new Spring(0, 420, 13);
      const ground = isl.chunkAt(px, zz);
      const lean = (hash(idx, lines.length, 3) - 0.5) * 0.9;
      let t = 0;
      let down = false;
      g.visible = false;
      const h = isl.hot({
        obj: g,
        free: true,
        quiet: true,
        letter: true,
        box: [px, g.position.y, zz, l.w * s, 7 * up * s * tall, depth * s + 0.5],
        note: idx,
        onEnter: () => {
          hop.kick(7.5);
          isl.ctx.audio?.note(SCALE[idx % SCALE.length], 0.5, 'mallet');
        },
        onClick: () => {
          hop.kick(12);
          isl.ctx.audio?.note(SCALE[(idx + 4) % SCALE.length], 0.6, 'mallet');
          isl.ctx.burst?.(isl, px, g.position.y + 1.5, zz + 0.4, 10, [0xffffff, 0xffc93c], { speed: 2.5, up: 4 });
        },
      });
      const y0 = g.position.y;
      const fall = (dt) => {
        if (!ground.landed) return;
        if (!ctx.reduced && isl.t < 99) {
          // on the first island they come down one at a time, and hit hard
          t += dt;
          const k = t - delay - idx * (isl.grand && heavy ? 0.13 : step);
          if (k < 0) return;
          const up = HIGH - (PULL / 2) * k * k;
          g.visible = true;
          if (up > 0) {
            g.position.y = y0 + up;
            g.rotation.z = (lean * up) / HIGH;
            return;
          }
          land();
        }
        down = g.visible = true;
        g.position.y = y0;
        g.rotation.z = 0;
      };
      const land = () => {
        squash.x = heavy ? -0.5 : -0.3;
        hop.kick(heavy ? 3.4 : 2);
        ground.bump.kick(heavy ? -2.6 : -0.8);
        ctx.audio?.note(SCALE[idx % SCALE.length], 0.28, 'pop');
        if (heavy) ctx.audio?.thud(0.45);
        ctx.burst?.(isl, px, y0 + 0.15, zz + 0.3, heavy ? 7 : 2, 0xffffff, { speed: 3.4, up: 1.6, size: 0.24, g: 3, life: 0.6, spread: l.w * s });
        if (!isl.grand || !heavy) return;
        const last = idx === count - 1;
        ctx.stage.shake = Math.min(1.5, ctx.stage.shake + (last ? 1.5 : 0.6));
        isl.ripple(px, zz, last ? 1.5 : 0.45);
        if (last) {
          ctx.audio?.tone({ f: 82, to: 34, type: 'sine', d: 1.1, v: 0.5, wet: 0.5 });
          for (let i = 0; i < 3; i++) ctx.burst(isl, px - i * 4, y0 + 1, zz + 0.5, 16, [0xffffff, 0xffc93c, side], { speed: 5, up: 9, size: 0.2, life: 1.1 });
        }
      };
      h.tick = (dt) => {
        if (!down) fall(dt);
        if (!down) return;
        if (!squash.still) {
          const q = Math.max(-0.55, squash.step(dt));
          g.scale.set(1 - q * 0.45, 1 + q, 1 - q * 0.45);
        }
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
  isl.bake(v, x, z, { x: x + ox, y, z, s, jitter: 0, ao: false });
}
