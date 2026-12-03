// The shape of the sweater, as a 100 by 90 grid of stitches, and the paint that can be thrown at it. Shared by
// the knitting (src/sweater.ts) and by Paint Fling, which shows the sweater as its target.
export const GW = 100;
export const GH = 90;

export type Part = 'body' | 'sleeveL' | 'sleeveR' | 'trim';

/** Which part of the sweater a stitch belongs to, or null for thin air. */
const partAt = (x: number, y: number): Part | null => {
  const mx = x < GW / 2 ? x : GW - 1 - x;
  if (mx >= 24 && y >= 9 && y <= 82) {
    const neck = Math.hypot(x - 49.5, y - 8);
    if (neck < 8) return null;
    return neck < 11 || y >= 77 ? 'trim' : 'body';
  }
  // The left sleeve: everything close to the line from shoulder to wrist. The right one is its mirror.
  const [ax, ay, bx, by] = [22, 17, 9, 60];
  const [dx, dy] = [bx - ax, by - ay];
  const t = ((mx - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
  if (t > 1) return null;
  const c = Math.max(t, 0);
  if (Math.hypot(mx - (ax + dx * c), y - (ay + dy * c)) > 8) return null;
  return t > 0.88 ? 'trim' : x < GW / 2 ? 'sleeveL' : 'sleeveR';
};

/** The part of every stitch, row by row. */
export const PARTS: readonly (Part | null)[] = Array.from({ length: GW * GH }, (_, i) => partAt(i % GW, Math.floor(i / GW)));

/** Paint on the sweater: a whole part filled, or a splash around one stitch that does not care about parts. */
export type Dye = { fill: Part; color: string } | { x: number; y: number; color: string };

/** The same "random" number for the same stitch of the same splash, every time. */
const noise = (a: number, b: number): number => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Puts one lot of paint on a grid of stitch colours. Thin air (null) stays thin air. */
export const dye = (grid: (string | null)[], op: Dye): void => {
  if ('fill' in op) {
    PARTS.forEach((p, i) => {
      if (p === op.fill) grid[i] = op.color;
    });
    return;
  }
  // A ragged blob, and drops flung further out.
  for (let dy = -12; dy <= 12; dy++) {
    for (let dx = -12; dx <= 12; dx++) {
      const [x, y] = [op.x + dx, op.y + dy];
      if (x < 0 || x >= GW || y < 0 || y >= GH || grid[y * GW + x] === null || grid[y * GW + x] === undefined) continue;
      const d = Math.hypot(dx, dy);
      const n = noise(x + op.x * 3, y + op.y * 7);
      if (d < 4 + n * 3.5 || (d < 12 && n > 0.94)) grid[y * GW + x] = op.color;
    }
  }
};
