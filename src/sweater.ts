// Knits the sweater: a 100 by 90 grid of stitches, coloured layer by layer from what the games earned, then drawn
// stitch by stitch with the sewn-on extras (pom-poms, bells, tinsel) on top.
import { GARISH, clamp } from './engine';
import type { Results } from './games';
import { FONT, MOTIFS } from './motifs';
import { GH, GW, PARTS, dye } from './shape';

const S = 8;
const TOP = 24;
export const SWEATER_W = GW * S;
export const SWEATER_H = GH * S + 110;
/** Without the name underneath, as shown next to a game. */
const PREVIEW_H = GH * S + 2 * TOP;

const seeded = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shade = (hex: string, f: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number): number => Math.round(clamp(v * f, 0, 255));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

const ADJECTIVES = ['Regrettable', 'Itchy', 'Unreturnable', 'Hand-me-down', 'Flammable', 'Overconfident', 'Office Party', 'Slightly Damp', 'Aggressively Festive', 'Grandma-Approved'];
const NOUNS = ['Reindeer', 'Fruitcake', 'Eggnog', 'Tinsel Incident', 'Elf', 'Yule Log', 'Snowman', 'Jingle', 'Mistletoe', 'Gift Receipt'];

export interface Knitted {
  name: string;
  /** One line per game: what it added. */
  notes: string[];
}

/** Dark wool wants light letters, and the other way round. */
const inkOn = (hex: string): string => {
  const n = parseInt(hex.slice(1), 16);
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 150 ? '#1b1b1b' : '#f6ecd6';
};

export interface KnitOptions {
  /** False leaves the name off, as shown next to a game. */
  caption?: boolean;
  /** The colour of the body. Without it, the basket decides. */
  base?: string | null;
  /** The colour of hem, cuffs and collar, and of the stitching (the zigzag at the yoke). */
  hem?: string | null;
  stitch?: string | null;
  /** The colour of the patch behind the slogan. */
  plaque?: string | null;
  /** True leaves the backdrop off: just the sweater, on nothing. */
  bare?: boolean;
}

export const knit = (canvas: HTMLCanvasElement, results: Results, seed: number, { caption = true, base = null, hem = null, stitch = null, plaque = null, bare = false }: KnitOptions = {}): Knitted => {
  const rnd = seeded(seed);
  // Each sewn-on layer rolls its own dice, so a sweater that grows during a game does not flicker.
  const dice = (layer: number): (() => number) => seeded(seed + layer * 7919);
  const any = <T>(items: readonly T[]): T => items[Math.floor(rnd() * items.length)] as T;
  const notes: string[] = [];

  // The wool. Body and hem are the colours that were picked, or the first out of the basket. Sleeves, trim and
  // the zigzag each have their own place in the basket, so changing one colour never changes another.
  const basket = [...GARISH].sort(() => rnd() - 0.5);
  const body = base ?? basket[0]!;
  // A sweater that goes to Paint Fling goes there undyed: what is not painted stays the grey it was on the wall.
  const blank = results.fling !== undefined;
  const sleeves = blank ? '#b9b2a3' : basket[1]!;
  const trim = hem ?? (blank ? '#9d968a' : basket[2]!);
  const accent = stitch ?? basket[3]!;

  const parts = PARTS;
  const grid: (string | null)[] = parts.map((p) => (p === null ? null : p === 'body' ? body : p === 'trim' ? trim : sleeves));
  // Paint Fling: whatever was thrown, in the order it landed.
  for (const op of results.fling?.dyes ?? []) dye(grid, op);
  // Hem, cuffs and collar are ribbed, whatever colour they ended up.
  parts.forEach((p, i) => {
    const c = grid[i];
    if (p === 'trim' && c !== null && c !== undefined && (i % GW) % 2 === 1) grid[i] = shade(c, 0.78);
  });
  /** Colours one stitch, if there is sweater there. Patterns leave the ribbed trim alone. */
  const put = (x: number, y: number, color: string): void => {
    if (x < 0 || x >= GW || y < 0 || y >= GH) return;
    const p = parts[y * GW + x];
    if (p === null || p === undefined || p === 'trim') return;
    grid[y * GW + x] = color;
  };

  // Every sweater gets a zigzag at the yoke.
  for (let x = 0; x < GW; x++) {
    const k = x % 4;
    put(x, 20 + (k === 3 ? 1 : k), accent);
  }

  /** Knits one line of letters, centred, each 3 by 5 stitches times the scale. */
  const write = (line: string, x0: number, y: number, scale: number, ink: string): void => {
    [...line].forEach((ch, i) => {
      const bits = FONT[ch];
      if (bits === undefined) return;
      for (let b = 0; b < 15; b++) {
        if (bits[b] !== '1') continue;
        for (let oy = 0; oy < scale; oy++) {
          for (let ox = 0; ox < scale; ox++) put(x0 + (i * 4 + (b % 3)) * scale + ox, y + Math.floor(b / 3) * scale + oy, ink);
        }
      }
    });
  };
  const centred = (line: string, y: number, scale: number, ink: string): void =>
    write(line, Math.round(50 - (line.length * 4 * scale - scale) / 2), y, scale, ink);

  // Words: only what was spelled in Stitch the Slogan, on a plaque on the chest.
  const big = results.spell?.shown ?? null;
  /** The first row below the words: the pattern bands start there. */
  let free = 25;
  if (big !== null) {
    // The patch behind them is the colour that was picked for it, or its own out of the basket, and no bigger
    // than the words need.
    const ground = plaque ?? basket[5]!;
    const wide = Math.max(...big.map((line) => line.length * 8 - 2));
    const left = Math.round(50 - wide / 2) - 2;
    for (let y = 25; y <= 47; y++) for (let x = left; x < left + wide + 4; x++) put(x, y, ground);
    big.forEach((line, row) => centred(line, 26 + row * 11, 2, inkOn(ground)));
    free = 49;
  }
  if (results.run !== undefined) {
    const { stumbles: st, falls: f, bells: b } = results.run;
    notes.push(
      `Rooftop Dash: ${b} bell${b === 1 ? '' : 's'} made it to the hem` +
        (st > 0 ? `, ${st} stumble${st === 1 ? '' : 's'} shook one loose each` : '') +
        (f > 0 ? `, and ${f} fall${f === 1 ? '' : 's'} tore pieces out of it.` : '.'),
    );
  }
  if (results.spell !== undefined) {
    const { shown, words, wrong } = results.spell;
    // Every wrong guess is knitted on as well.
    // The first six go down the sleeves; any more crowd the rest of the sweater.
    const astray = dice(6);
    wrong.forEach((ch, i) => {
      if (i >= 6) {
        // Four of each, all over, but never across the slogan itself.
        for (let copy = 0; copy < 4; copy++) {
          const [x, y] = [5 + Math.floor(astray() * 85), 13 + Math.floor(astray() * 56)];
          const onSlogan = x > 16 && x < 78 && y > 14 && y < 48;
          write(ch, x, onSlogan ? 50 + ((y - 13) % 18) : y, 2, inkOn(x < 24 || x > 75 ? sleeves : body));
        }
        return;
      }
      const x = [18, 13, 9][Math.floor(i / 2)]!;
      write(ch, i % 2 === 0 ? x : GW - 6 - x, 16 + Math.floor(i / 2) * 14, 2, inkOn(sleeves));
    });
    const [said, meant] = [shown.join(' '), words.join(' ')];
    notes.push(
      `Stitch the Slogan: ${said === meant ? `"${meant}" spelled in full` : `"${meant}" came out as "${said}"`}` +
        (wrong.length > 0 ? `, and the wrong letters (${wrong.join(', ')}) were knitted on too.` : ', without a single wrong letter.'),
    );
  }

  // Yarn snake: bands of whatever was eaten, in the order it was eaten.
  if (results.snake !== undefined) {
    const eaten = results.snake.motifs;
    const tops = free === 25 ? [27, 40, 53] : [49, 61];
    const bands = Math.min(tops.length, Math.ceil(eaten.length / 3));
    for (let b = 0; b < bands; b++) {
      const y0 = tops[b]!;
      const ground = b % 2 === 0 ? '#16324f' : '#5a0f1e';
      for (let y = y0; y < y0 + 11; y++) for (let x = 0; x < GW; x++) put(x, y, y === y0 || y === y0 + 10 ? accent : ground);
      for (let k = 0; k < 9; k++) {
        const motif = MOTIFS[eaten[(b * 3 + k) % eaten.length]!]!;
        motif.rows.forEach((row, r) => {
          for (let c = 0; c < 9; c++) if (row[c] === '#') put(1 + k * 11 + c, y0 + 1 + r, motif.color);
        });
      }
    }
    notes.push(
      eaten.length === 0
        ? 'Yarn Snake: went hungry, so no pattern bands.'
        : `Yarn Snake: ${eaten.length} motif${eaten.length === 1 ? '' : 's'} eaten, knitted into ${bands} band${bands === 1 ? '' : 's'}.`,
    );
    const snaps = results.snake.snaps;
    if (snaps > 0) notes.push(`Yarn Snake: you bit yourself ${snaps} time${snaps === 1 ? '' : 's'}, and the snapped yarn left ${snaps === 1 ? 'a hole' : 'holes'}.`);
  }

  // Sleigh slalom: the line that was driven is stitched along the bottom of the body, left to right, back, and
  // left to right again: ten seconds a pass, each in its own lane. It starts red; paint changes its colour, and only its.
  if (results.race !== undefined) {
    const { trace, bumps, paints } = results.race;
    const PASS = 100;
    let last: number | null = null;
    trace.slice(0, PASS * 3).forEach((steer, k) => {
      const pass = Math.floor(k / PASS);
      const u = (k % PASS) / (PASS - 1);
      const x = 24 + Math.round((pass % 2 === 0 ? u : 1 - u) * 51);
      const y = 72 - pass * 5 + Math.round(steer * 2);
      const color = paints.findLast((p) => p.at <= k)?.color ?? '#e4002b';
      if (k % PASS === 0) last = null;
      // Joined up with the stitch before, however hard the sleigh swerved.
      for (let row = Math.min(y, last ?? y); row <= Math.max(y, last ?? y) + 1; row++) put(x, row, color);
      last = y;
    });
    // A patch for every snowman: the first six on the elbows, the rest wherever there is body left.
    const stray = dice(5);
    const spots: (readonly [number, number])[] = [[11, 36], [83, 36], [15, 24], [79, 24], [9, 46], [85, 46]];
    while (spots.length < bumps) spots.push([26 + Math.floor(stray() * 43), 23 + Math.floor(stray() * 47)]);
    spots.slice(0, bumps).forEach(([px, py]) => {
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) put(px + x, py + y, (x + y) % 2 === 0 ? '#5b2a2a' : '#c9a27a');
    });
    const passes = Math.min(3, Math.ceil(trace.length / PASS));
    const colours = new Set(paints.map((p) => p.color)).size;
    notes.push(
      `Sleigh Slalom: your line is stitched along the bottom ${passes === 1 ? 'once' : passes === 2 ? 'there and back' : 'there, back and there again'}, ${colours === 0 ? 'in one colour, as no paint was hit' : `changing colour ${paints.length} time${paints.length === 1 ? '' : 's'} with the paint`}` +
        (bumps > 0 ? `, and ${bumps} snowm${bumps === 1 ? 'a' : 'e'}n left elbow patches.` : '.'),
    );
  }
  if (results.fling !== undefined) {
    const { dyes, misses } = results.fling;
    const fills = dyes.filter((d) => 'fill' in d).length;
    const splashes = dyes.length - fills;
    notes.push(
      `Paint Fling: ${dyes.length === 0 ? 'no paint reached the sweater' : `${fills} fill${fills === 1 ? '' : 's'} and ${splashes} splash${splashes === 1 ? '' : 'es'} of paint landed on the sweater`}` +
        (misses > 0 ? `, and ${misses} went on the wall instead.` : '.'),
    );
  }

  // Failures take stitches away again. A snapped yarn is a hole somewhere on the chest or a sleeve.
  const moth = dice(1);
  for (let i = 0; i < Math.min(results.snake?.snaps ?? 0, 12); i++) {
    const cx = 8 + moth() * 84;
    const cy = 22 + moth() * 50;
    const r = 2 + moth() * 1.6;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (x >= 0 && x < GW && y >= 0 && y < GH && Math.hypot(x - cx, y - cy) <= r && parts[y * GW + x] !== 'trim') grid[y * GW + x] = null;
      }
    }
  }
  // A fall between the roofs tears a notch out of the hem.
  const tear = dice(2);
  for (let i = 0; i < Math.min(results.run?.falls ?? 0, 8); i++) {
    const cx = 27 + Math.floor(tear() * 46);
    const depth = 5 + Math.floor(tear() * 6);
    for (let d = 0; d < depth; d++) {
      const half = Math.ceil(((depth - d) / depth) * 3);
      for (let x = cx - half; x <= cx + half; x++) grid[(82 - d) * GW + x] = null;
    }
  }

  // --- Drawing: pixel art. One stitch is one square, and everything sewn on keeps to the same grid. --------------
  canvas.width = SWEATER_W;
  canvas.height = caption ? SWEATER_H : PREVIEW_H;
  const g = canvas.getContext('2d');
  if (g === null) throw new Error('No 2d canvas');
  if (!bare) {
    g.fillStyle = '#f3d9c0';
    g.fillRect(0, 0, SWEATER_W, SWEATER_H);
  }
  // The flakes are rolled even when they are not drawn, so a bare sweater is the same sweater.
  for (let i = 0; i < 60; i++) {
    const [fx, fy] = [Math.floor(rnd() * GW), Math.floor((rnd() * SWEATER_H) / S)];
    if (bare) continue;
    g.fillStyle = '#fff8ea';
    g.fillRect(fx * S, fy * S, S, S);
  }

  g.save();
  g.translate(0, TOP);
  g.fillStyle = '#2a1a16';
  grid.forEach((c, i) => {
    if (c !== null) g.fillRect((i % GW) * S - S / 2, Math.floor(i / GW) * S - S / 2, S * 2, S * 2);
  });
  grid.forEach((c, i) => {
    if (c === null) return;
    const [x, y] = [i % GW, Math.floor(i / GW)];
    g.fillStyle = c;
    g.fillRect(x * S, y * S, S, S);
    // Every other stitch a shade darker: that is all the knitting there is.
    if ((x + y) % 2 === 0) {
      g.fillStyle = 'rgba(0,0,0,.08)';
      g.fillRect(x * S, y * S, S, S);
    }
  });
  /** One square of something sewn on, at a stitch. Nothing is sewn onto thin air, unless it dangles. */
  const dot = (x: number, y: number, color: string, dangling = false): void => {
    const [cx, cy] = [Math.round(x), Math.round(y)];
    if (!dangling && (cx < 0 || cx >= GW || cy < 0 || cy >= GH || grid[cy * GW + cx] === null || grid[cy * GW + cx] === undefined)) return;
    g.fillStyle = color;
    g.fillRect(cx * S, cy * S, S, S);
  };

  // Tinsel across the chest, one garland for every eight bells.
  const bells = results.run?.bells ?? 0;
  const garlands = Math.min(3, Math.floor(bells / 8));
  const fray = dice(3);
  for (let i = 0; i < garlands; i++) {
    const color = ['#d9dde3', '#ffd400', '#00a651'][i]!;
    for (let x = 24; x <= 75; x++) {
      const y = 12.5 + i * 3 + Math.sin(((x - 24) / 51) * Math.PI) * (5 + i * 2);
      dot(x, y, x % 3 === 0 ? '#ffffff' : color);
      if (fray() < 0.45) dot(x, y + (fray() < 0.5 ? -1 : 1), color);
    }
  }

  if (results.pegs !== undefined) {
    // Soot first, so the pom-poms sit on top of it.
    for (const stain of results.pegs.stains) {
      const soot = dice(1000 + Math.round(stain.x * 100) * 100 + Math.round(stain.y * 100));
      const [x, y] = [26 + stain.x * 48, 23 + stain.y * 52];
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) if (soot() < 1 - Math.hypot(dx, dy) / 3.6) dot(x + dx, y + dy, soot() < 0.5 ? 'rgba(20,16,14,.75)' : 'rgba(20,16,14,.45)');
      }
    }
    // A pom-pom wherever a peg was hit: three by three, lit from the top left.
    for (const hit of results.pegs.hits) {
      const [x, y] = [26 + hit.x * 48, 23 + hit.y * 52];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) dot(x + dx, y + dy, dx === -1 && dy === -1 ? '#ffffff' : dx === 1 || dy === 1 ? shade(hit.color, 0.7) : hit.color);
      }
    }
    const n = results.pegs.hits.length;
    const c = results.pegs.stains.length;
    notes.push(
      `Bauble Drop: ${n} peg${n === 1 ? '' : 's'} hit, so ${n} pom-pom${n === 1 ? '' : 's'} sewn on, right where the balls bounced` +
        (c > 0 ? `, and ${c} lump${c === 1 ? '' : 's'} of coal left soot stains.` : '.'),
    );
  }

  // Bells along the hem, each on a thread.
  const hung = Math.min(bells, 13);
  for (let i = 0; i < hung; i++) {
    const x = Math.round(26 + ((i + 0.5) / hung) * 48);
    dot(x, 83, '#2a1a16', true);
    dot(x - 1, 84, '#fff3a0', true);
    dot(x, 84, '#ffd400', true);
    dot(x - 1, 85, '#ffd400', true);
    dot(x, 85, '#a88a00', true);
  }
  g.restore();

  const name = `The ${any(ADJECTIVES)} ${any(NOUNS)}`;
  if (!caption) return { name, notes };
  g.textAlign = 'center';
  g.fillStyle = '#7a0019';
  g.font = '700 46px "Pixelify Sans", monospace';
  g.fillText(name, SWEATER_W / 2, SWEATER_H - 48, SWEATER_W - 40);
  g.font = '400 22px "Pixelify Sans", monospace';
  g.fillStyle = '#5b2a2a';
  g.fillText('Hand-knitted by playing badly on purpose', SWEATER_W / 2, SWEATER_H - 18);
  return { name, notes };
};
