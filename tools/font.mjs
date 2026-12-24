// Turns the block alphabet of the 3D lettering into a web font for headings, tabs and buttons.
// Run `node tools/font.mjs` after changing a letter here or in src/voxel/font.js.
import { writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { G } from '../src/voxel/font.js';

// Rows run from the top down. The last number is how many of them hang below the baseline.
const more = {
  0: ['.####./##..##/##..##/##..##/##..##/##..##/.####.'],
  a: ['.####./....##/.#####/##..##/.#####'],
  b: ['##..../##..../#####./##..##/##..##/##..##/#####.'],
  c: ['.####./##..##/##..../##..##/.####.'],
  d: ['....##/....##/.#####/##..##/##..##/##..##/.#####'],
  e: ['.####./##..##/######/##..../.####.'],
  f: ['.###/##../####/##../##../##../##..'],
  g: ['.#####/##..##/##..##/##..##/.#####/....##/.####.', 2],
  h: ['##..../##..../#####./##..##/##..##/##..##/##..##'],
  i: ['##/../##/##/##/##/##'],
  j: ['..##/..../..##/..##/..##/..##/..##/..##/###.', 2],
  k: ['##..../##..../##..##/##.##./####../##.##./##..##'],
  l: ['##./##./##./##./##./##./.##'],
  m: ['#######./##.##.##/##.##.##/##.##.##/##.##.##'],
  n: ['#####./##..##/##..##/##..##/##..##'],
  o: ['.####./##..##/##..##/##..##/.####.'],
  p: ['#####./##..##/##..##/##..##/#####./##..../##....', 2],
  q: ['.#####/##..##/##..##/##..##/.#####/....##/....##', 2],
  r: ['##.##/#####/##.../##.../##...'],
  s: ['.#####/##..../.####./....##/#####.'],
  t: ['.##./.##./####/.##./.##./.##./..##'],
  u: ['##..##/##..##/##..##/##..##/.#####'],
  v: ['##..##/##..##/##..##/.####./..##..'],
  w: ['##.##.##/##.##.##/##.##.##/########/.##..##.'],
  x: ['##..##/.####./..##../.####./##..##'],
  y: ['##..##/##..##/##..##/##..##/.#####/....##/.####.', 2],
  z: ['######/...##./..##../.##.../######'],
  ',': ['##/##/#.', 1],
  "'": ['##/##/#./../../../..'],
  '\u2019': ['##/##/#./../../../..'],
  '"': ['##.##/##.##/#..#./...../...../...../.....'],
  '&': ['.###../##.##./.###../##.###/##.##./##.##./.###.#'],
  '(': ['.##/##./##./##./##./##./.##'],
  ')': ['##./.##/.##/.##/.##/.##/##.'],
  '/': ['...##/...##/..##./..##./.##../##.../##...'],
  '#': ['.##.##./.##.##./#######/.##.##./#######/.##.##./.##.##.'],
  ';': ['##/##/../##/##/#.', 1],
};
const ASC = 935; // the same lines as Rubik, so the two sit well next to each other
const DESC = 250;
const CELL = 100;

/** The outline of a glyph: loops of corner points, filled cells to the right of each edge. */
function trace(rows, drop) {
  const on = (i, j) => rows[j]?.[i] === '#';
  const next = new Map(); // corner -> corners an edge leads to
  const edge = (a, b, c, d) => {
    const k = `${a},${b}`;
    next.set(k, [...(next.get(k) ?? []), [c, d]]);
  };
  rows.forEach((r, j) => {
    for (let i = 0; i < r.length; i++) {
      if (!on(i, j)) continue;
      if (!on(i, j - 1)) edge(i, j, i + 1, j);
      if (!on(i + 1, j)) edge(i + 1, j, i + 1, j + 1);
      if (!on(i, j + 1)) edge(i + 1, j + 1, i, j + 1);
      if (!on(i - 1, j)) edge(i, j + 1, i, j);
    }
  });
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value;
    let at = start.split(',').map(Number);
    let dir = null;
    const loop = [];
    do {
      const k = at.join();
      const ways = next.get(k);
      // where two cells touch at a corner, keep them apart
      let w = 0;
      if (ways.length > 1 && dir) w = Math.max(0, ways.findIndex(([x, y]) => dir[0] * (y - at[1]) - dir[1] * (x - at[0]) > 0));
      const [to] = ways.splice(w, 1);
      if (!ways.length) next.delete(k);
      const d = [to[0] - at[0], to[1] - at[1]];
      if (!dir || d[0] !== dir[0] || d[1] !== dir[1]) loop.push(at);
      dir = d;
      at = to;
    } while (at.join() !== start);
    // the start may lie in the middle of a straight side
    const [p, q, r] = [loop[loop.length - 1], loop[0], loop[1]];
    if ((p[0] === q[0] && q[0] === r[0]) || (p[1] === q[1] && q[1] === r[1])) loop.shift();
    loops.push(loop.map(([x, y]) => [x, rows.length - drop - y]));
  }
  return loops;
}

const bytes = (list) => Buffer.concat(list.map(([n, v]) => {
  const b = Buffer.alloc(n);
  if (n === 8) b.writeBigInt64BE(BigInt(v));
  else b.writeUIntBE(v < 0 ? v + 2 ** (n * 8) : v, 0, n);
  return b;
}));
const u16 = (...v) => bytes(v.map((x) => [2, x]));
const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);

function build(family, wide) {
  const X = CELL * wide;
  const glyphs = [{ code: 0, loops: [], adv: Math.round(5 * X) }, { code: 32, loops: [], adv: Math.round(4 * X) }];
  const add = (ch, rows, drop = 0) => glyphs.push({ code: ch.codePointAt(0), loops: trace(rows, drop), adv: Math.round((rows[0].length + 1) * X) });
  for (const [ch, s] of Object.entries(G)) if (!more[ch]) add(ch, s.split('/'));
  for (const [ch, [s, drop]] of Object.entries(more)) add(ch, s.split('/'), drop);
  glyphs.sort((a, b) => a.code - b.code);

  let most = [0, 0];
  const box = [1e4, 1e4, -1e4, -1e4];
  const glyf = [];
  const loca = [0];
  const hmtx = [];
  let at = 0;
  for (const g of glyphs) {
    const pts = g.loops.map((l) => l.map(([x, y]) => [Math.round((x + 0.5) * X), y * CELL]));
    const all = pts.flat();
    let b = Buffer.alloc(0);
    const x0 = all.length ? Math.min(...all.map((p) => p[0])) : 0;
    if (all.length) {
      const y0 = Math.min(...all.map((p) => p[1]));
      const x1 = Math.max(...all.map((p) => p[0]));
      const y1 = Math.max(...all.map((p) => p[1]));
      [x0, y0].forEach((v, i) => (box[i] = Math.min(box[i], v)));
      [x1, y1].forEach((v, i) => (box[i + 2] = Math.max(box[i + 2], v)));
      let n = -1;
      const ends = pts.map((l) => (n += l.length));
      let [px, py] = [0, 0];
      const xs = [];
      const ys = [];
      for (const [x, y] of all) {
        xs.push(x - px);
        ys.push(y - py);
        [px, py] = [x, y];
      }
      b = pad(Buffer.concat([u16(pts.length, x0, y0, x1, y1, ...ends, 0), Buffer.alloc(all.length, 1), u16(...xs), u16(...ys)]));
      most = [Math.max(most[0], all.length), Math.max(most[1], pts.length)];
    }
    glyf.push(b);
    at += b.length;
    loca.push(at / 2);
    hmtx.push([2, g.adv], [2, x0]);
  }
  // character map: runs of neighbouring codes
  const runs = [];
  glyphs.forEach((g, i) => {
    if (!i) return;
    const r = runs[runs.length - 1];
    if (r && r.end === g.code - 1) r.end = g.code;
    else runs.push({ from: g.code, end: g.code, id: i });
  });
  runs.push({ from: 0xffff, end: 0xffff, id: 0 });
  const n = runs.length;
  const pow = 2 ** Math.floor(Math.log2(n));
  const map = u16(4, 16 + n * 8, 0, n * 2, pow * 2, Math.log2(pow), (n - pow) * 2, ...runs.map((r) => r.end), 0, ...runs.map((r) => r.from), ...runs.map((r) => (r.id - r.from) & 0xffff), ...runs.map(() => 0));
  const cmap = Buffer.concat([u16(0, 1, 3, 1), bytes([[4, 12]]), map]);

  const names = [[1, family], [2, 'Regular'], [3, `${family} 1`], [4, family], [5, 'Version 1.0'], [6, family.replace(/ /g, '')]].map(([id, s]) => [id, Buffer.from(s, 'utf16le').swap16()]);
  let off = 0;
  const name = Buffer.concat([
    u16(0, names.length, 6 + names.length * 12),
    ...names.map(([id, b]) => {
      const r = u16(3, 1, 0x409, id, b.length, off);
      off += b.length;
      return r;
    }),
    ...names.map(([, b]) => b),
  ]);
  const wideMost = Math.max(...glyphs.map((g) => g.adv));
  const time = 3870000000; // a fixed date, so the same letters always give the same file
  const tables = {
    'OS/2': Buffer.concat([u16(4, Math.round(glyphs.reduce((a, g) => a + g.adv, 0) / glyphs.length), 700, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0), Buffer.alloc(10), bytes([[4, 3], [4, 0], [4, 0], [4, 0]]), Buffer.from('JCAI'), u16(0x40, 32, 0x2019, ASC, -DESC, 0, ASC, DESC), bytes([[4, 1], [4, 0]]), u16(500, 700, 0, 32, 1)]),
    cmap,
    glyf: Buffer.concat(glyf),
    head: Buffer.concat([u16(1, 0, 1, 0), bytes([[4, 0], [4, 0x5f0f3cf5]]), u16(3, 1000), bytes([[8, time], [8, time]]), u16(...box, 0, 8, 2, 0, 0)]),
    hhea: u16(1, 0, ASC, -DESC, 0, wideMost, 0, 0, box[2], 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length),
    hmtx: bytes(hmtx),
    loca: u16(...loca),
    maxp: u16(1, 0, glyphs.length, ...most, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0),
    name,
    post: Buffer.concat([u16(3, 0, 0, 0, -100, 50), bytes([[4, 0], [4, 0], [4, 0], [4, 0], [4, 0]])]),
  };
  return woff2(tables);
}

/** Packs font tables into a WOFF2 file, as they are (no table transforms). */
function woff2(tables) {
  const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca'];
  const base128 = (v) => {
    const out = [v & 127];
    while ((v >>= 7)) out.unshift((v & 127) | 128);
    return Buffer.from(out);
  };
  const sum = (b) => {
    let s = 0;
    for (let i = 0; i < b.length; i += 4) s = (s + b.readUInt32BE(i)) >>> 0;
    return s;
  };
  // the checksum in `head` covers the plain font file
  const list = Object.entries(tables).sort(([a], [b]) => (a < b ? -1 : 1));
  const n = list.length;
  const pow = 2 ** Math.floor(Math.log2(n));
  let at = 12 + n * 16;
  const dir = [bytes([[4, 0x10000]]), u16(n, pow * 16, Math.log2(pow), (n - pow) * 16)];
  for (const [tag, b] of list) {
    dir.push(Buffer.from(tag), bytes([[4, sum(pad(b))], [4, at], [4, b.length]]));
    at += pad(b).length;
  }
  const total = at;
  const plain = Buffer.concat([...dir, ...list.map(([, b]) => pad(b))]);
  tables.head.writeUInt32BE((0xb1b0afba - sum(plain)) >>> 0, 8);

  const index = Buffer.concat(list.map(([tag, b]) => Buffer.concat([Buffer.from([KNOWN.indexOf(tag) | (tag === 'glyf' || tag === 'loca' ? 0xc0 : 0)]), base128(b.length)])));
  const data = brotliCompressSync(Buffer.concat(list.map(([, b]) => b)), { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT } });
  const size = 48 + index.length + data.length;
  return pad(Buffer.concat([Buffer.from('wOF2'), bytes([[4, 0x10000], [4, size + ((4 - (size % 4)) % 4)]]), u16(n, 0), bytes([[4, total], [4, data.length]]), u16(1, 0), Buffer.alloc(20), index, data]));
}

// a little taller than wide, like the standing titles
const out = build('Blocks', 0.85);
writeFileSync(new URL('../src/ui/blocks.woff2', import.meta.url), out);
console.log(`src/ui/blocks.woff2, ${out.length} bytes`);
