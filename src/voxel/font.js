import { Vox } from './vox.js';

/**
 * A chunky block alphabet drawn for this site: 7 rows tall, two-cell strokes.
 * Rows are separated by '/', '#' is filled.
 */
export const G = {
  A: '.####./##..##/##..##/######/##..##/##..##/##..##',
  B: '#####./##..##/##..##/#####./##..##/##..##/#####.',
  C: '.####./##..##/##..../##..../##..../##..##/.####.',
  D: '#####./##..##/##..##/##..##/##..##/##..##/#####.',
  E: '######/##..../##..../#####./##..../##..../######',
  F: '######/##..../##..../#####./##..../##..../##....',
  G: '.####./##..##/##..../##.###/##..##/##..##/.####.',
  H: '##..##/##..##/##..##/######/##..##/##..##/##..##',
  I: '####/.##./.##./.##./.##./.##./####',
  J: '...###/....##/....##/....##/##..##/##..##/.####.',
  K: '##..##/##.##./####../###.../####../##.##./##..##',
  L: '##..../##..../##..../##..../##..../##..../######',
  M: '##...##/###.###/#######/##.#.##/##...##/##...##/##...##',
  N: '##..##/###.##/###.##/######/##.###/##.###/##..##',
  O: '.####./##..##/##..##/##..##/##..##/##..##/.####.',
  P: '#####./##..##/##..##/#####./##..../##..../##....',
  Q: '.####./##..##/##..##/##..##/##.###/##..##/.###.#',
  R: '#####./##..##/##..##/#####./####../##.##./##..##',
  S: '.#####/##..../##..../.####./....##/....##/#####.',
  T: '######/..##../..##../..##../..##../..##../..##..',
  U: '##..##/##..##/##..##/##..##/##..##/##..##/.####.',
  V: '##..##/##..##/##..##/##..##/##..##/.####./..##..',
  W: '##...##/##...##/##...##/##.#.##/#######/###.###/##...##',
  X: '##..##/##..##/.####./..##../.####./##..##/##..##',
  Y: '##..##/##..##/##..##/.####./..##../..##../..##..',
  Z: '######/....##/...##./..##../.##.../##..../######',
  0: '.####./##..##/##.###/######/###.##/##..##/.####.',
  1: '..##/.###/####/..##/..##/..##/..##',
  2: '.####./##..##/....##/...##./..##../.##.../######',
  3: '.####./##..##/....##/..###./....##/##..##/.####.',
  4: '...###/..####/.##.##/##..##/######/....##/....##',
  5: '######/##..../#####./....##/....##/##..##/.####.',
  6: '.####./##..../##..../#####./##..##/##..##/.####.',
  7: '######/....##/...##./..##../..##../..##../..##..',
  8: '.####./##..##/##..##/.####./##..##/##..##/.####.',
  9: '.####./##..##/##..##/.#####/....##/....##/.####.',
  '-': '..../..../..../####/####/..../....',
  '.': '../../../../../##/##',
  ',': '../../../../##/##/#.',
  ':': '../##/##/../##/##/..',
  '!': '##/##/##/##/##/../##',
  '?': '.####./##..##/....##/...##./..##../....../..##..',
  '>': '..../##../.##./..##/.##./##../....',
  '%': '##..#/##.##/...#./..#../.#.../##.##/#..##',
  '+': '..../.##./.##./####/####/.##./.##.',
};
const SPACE = 3;

const glyph = (ch) => (G[ch] || G['-']).split('/');

/** Width of a string in font cells, one-cell gaps between letters. */
export function measure(str) {
  let w = 0;
  for (const ch of str.toUpperCase()) w += (ch === ' ' ? SPACE : glyph(ch)[0].length) + 1;
  return Math.max(0, w - 1);
}

/**
 * One Vox per letter, each with its own x offset, so letters can move on their own.
 *  up     sub-cells per font cell (2 rounds the corners off)
 *  depth  thickness in cells
 *  face / side / cap   colours; cap drapes unevenly over the top edge (snow, moss, sand)
 */
export function letters(str, { up = 1, depth = 3, face = 0xffffff, side = 0xc9d4de, cap = null, capAll = 0.55 } = {}) {
  const out = [];
  let pen = 0;
  let seed = 7;
  for (const ch of str.toUpperCase()) {
    if (ch === ' ') {
      pen += (SPACE + 1) * up;
      continue;
    }
    const rows = glyph(ch);
    const w = rows[0].length;
    const on = (i, j) => rows[6 - j]?.[i] === '#';
    const v = new Vox();
    for (let j = 0; j < 7 * up; j++)
      for (let i = 0; i < w * up; i++) {
        const a = Math.floor(i / up);
        const b = Math.floor(j / up);
        if (!on(a, b)) continue;
        if (up > 1) {
          // knock the outer corner off each stroke end
          const di = i % up === 0 ? -1 : i % up === up - 1 ? 1 : 0;
          const dj = j % up === 0 ? -1 : j % up === up - 1 ? 1 : 0;
          if (di && dj && !on(a + di, b) && !on(a, b + dj)) continue;
        }
        for (let k = 0; k < depth; k++) v.set(i, j, k, k === depth - 1 ? face : side);
      }
    if (cap) {
      // drape the top of every exposed stroke
      const top = [];
      for (let y = 0; y < 7 * up; y++)
        for (let x = 0; x < w * up; x++)
          for (let z = 0; z < depth; z++) if (v.has(x, y, z) && !v.has(x, y + 1, z)) top.push([x, y, z]);
      for (const [x, y, z] of top) {
        seed = (seed * 16807) % 2147483647;
        const high = y >= 7 * up - 1 - up;
        if (!high && seed % 100 > capAll * 40) continue;
        v.set(x, y + 1, z, cap);
        if (z === depth - 1) {
          const drip = seed % 5 === 0 ? 2 : seed % 3 === 0 ? 1 : 0;
          for (let q = 0; q <= drip; q++) if (v.has(x, y - q, z)) v.set(x, y - q, z, cap);
        }
      }
    }
    out.push({ ch, vox: v, x: pen, w: w * up });
    pen += (w + 1) * up;
  }
  out.width = pen - up;
  return out;
}

/** A whole string as a single Vox, for signs and labels. */
export function textVox(str, opts = {}) {
  const v = new Vox();
  const ls = letters(str, opts);
  for (const l of ls) v.add(l.vox, l.x, 0, 0);
  v.width = ls.width;
  return v;
}
