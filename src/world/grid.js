// Ground heights live in one square grid of cells, big enough for any island.
export const CELL = 0.5; // size of a cell in world units
export const N = 192;
export const NONE = -128; // no ground here

export const at = (i, k) => (k + N / 2) * N + i + N / 2;
export const under = (x, z) => {
  const i = Math.floor(x / CELL);
  const k = Math.floor(z / CELL);
  return i < -N / 2 || k < -N / 2 || i >= N / 2 || k >= N / 2 ? -1 : at(i, k);
};
export const col = (q) => (q % N) - N / 2;
export const row = (q) => Math.floor(q / N) - N / 2;
/** The middle of a cell. */
export const cellX = (q) => (col(q) + 0.5) * CELL;
export const cellZ = (q) => (row(q) + 0.5) * CELL;
