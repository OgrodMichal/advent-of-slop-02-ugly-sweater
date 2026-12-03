// Pixel art drawn by code, a few dozen pixels at a time, and handed to CSS as images that are scaled up
// without smoothing: the tree, the baubles that hang on it, the icons in them, and the night sky.
import { drawMotif, type Motif } from './motifs';

const paint = (w: number, h: number, draw: (dot: (x: number, y: number, color: string) => void) => void): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (g === null) throw new Error('No 2d canvas');
  draw((x, y, color) => {
    g.fillStyle = color;
    g.fillRect(x, y, 1, 1);
  });
  return canvas;
};

const url = (canvas: HTMLCanvasElement): string => `url(${canvas.toDataURL()})`;

/** The same "random" number for the same pixel, every time. */
const noise = (x: number, y: number): number => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** A fir tree, 64 by 64: a star, three tiers of branches with lights in them, a trunk. */
export const tree = (): string =>
  url(
    paint(64, 64, (dot) => {
      for (let y = 6; y < 57; y++) {
        const f = (y - 6) / 50;
        const half = Math.round(2 + f * 24 + ((y - 6) % 17) * 0.35);
        for (let x = 32 - half; x < 32 + half; x++) {
          const edge = x === 32 - half || x === 32 + half - 1 || (y - 6) % 17 === 16 || y === 56;
          const n = noise(x, y);
          dot(x, y, edge ? '#093d27' : n > 0.86 ? '#2a9a5c' : n < 0.2 ? '#0c5232' : '#127a45');
          if (!edge && noise(y, x) > 0.965) dot(x, y, ['#ffd400', '#ff5fa2', '#00b7eb', '#ff7a00'][Math.floor(n * 4)]!);
        }
      }
      for (let y = 57; y < 64; y++) for (let x = 28; x < 36; x++) dot(x, y, x === 28 || x === 35 ? '#3a2118' : '#6b3b25');
      const star = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];
      star.forEach((row, r) => [...row].forEach((c, i) => c === '#' && dot(29 + i, r, r < 2 || i === 3 ? '#fff3a0' : '#ffd400')));
    }),
  );

/** The ornaments on the tree, one for each game and each in its own shape. 16 by 16; a letter is a colour. */
const ORNAMENTS: Record<string, { rows: string[]; colors: Record<string, string> }> = {
  // A ball of yarn, with the end hanging loose.
  snake: {
    colors: { r: '#0f8f6a', R: '#6fe0bd' },
    rows: [
      '................',
      '.....rrrrrr.....',
      '...rrRrrrrRrr...',
      '..rRrrrRRrrrRr..',
      '..rrrRRrrrRRrr..',
      '.rrRRrrrRRrrrrr.',
      '.rRrrrRRrrrRRrr.',
      '.rrrRRrrrRRrrrr.',
      '.rrRrrrRRrrrRrr.',
      '.rRrrRRrrrRRrrr.',
      '..rrRrrrRRrrrr..',
      '..rRrrRRrrrRrr..',
      '...rrRrrrrRrr...',
      '.....rrrrrr.RR..',
      '.............RR.',
      '..............R.',
    ],
  },
  // A glass bauble.
  pegs: {
    colors: { b: '#7b2fa8', B: '#d9a8f5', d: '#4f1b70', w: '#ffd400', g: '#c9a400', G: '#fff3a0' },
    rows: [
      '.......gg.......',
      '......gGGg......',
      '.....bbbbbb.....',
      '...bbbbbbbbbb...',
      '..bbBBbbbbbbbb..',
      '..bBBbbbbbbbbd..',
      '.bbBbbbbbbbbbdd.',
      '.bbbbbbbbbbbbdd.',
      '.wwwwwwwwwwwwww.',
      '.bbbbbbbbbbbbdd.',
      '.bbbbbbbbbbbddd.',
      '..bbbbbbbbbddd..',
      '..bbbbbbbbdddd..',
      '...bbbbdddddd...',
      '.....dddddd.....',
      '................',
    ],
  },
  // A stocking with presents sticking out.
  run: {
    colors: { r: '#c8102e', R: '#ff6b81', w: '#fff8ea', y: '#ffd400', g: '#00a651', d: '#8f0b20' },
    rows: [
      '.....yyy.gg.....',
      '....wwwwwwww....',
      '....wwwwwwww....',
      '....wwwwwwww....',
      '.....rrrrrr.....',
      '.....rRrrrr.....',
      '.....rRrrrr.....',
      '.....rrrrrr.....',
      '.....rrrrrrr....',
      '.....rrrrrrrrr..',
      '....rrrrrrrrrrr.',
      '...rrrrrrrrrrrr.',
      '...rrRrrrrrrrdd.',
      '...rrrrrrrrrdd..',
      '....rrrrrrddd...',
      '................',
    ],
  },
  // A sleigh.
  race: {
    colors: { r: '#d9620a', R: '#ffd400', s: '#c9cde0', d: '#9a3f00' },
    rows: [
      '................',
      '................',
      '..........rr....',
      '.rr.......rrr...',
      '.rrr......rrr...',
      '.rrrr....rrrr...',
      '.rrrrrrrrrrrr...',
      '.rRRRRRRRRRRr...',
      '.rrrrrrrrrrrr...',
      '..dddddddddd....',
      '...s......s.....',
      '...s......s...ss',
      '...s......s..s..',
      '.sssssssssssss..',
      '................',
      '................',
    ],
  },
  // The rope from a game of hangman.
  spell: {
    colors: { t: '#c9a27a', T: '#8a6a45' },
    rows: [
      '.......tt.......',
      '.......tT.......',
      '.......Tt.......',
      '.......tT.......',
      '.......Tt.......',
      '......tttt......',
      '......TTTT......',
      '......tttt......',
      '.....tt..tt.....',
      '....tt....tt....',
      '....tT....tt....',
      '....tt....Tt....',
      '....tT....tt....',
      '.....tt..tt.....',
      '......tTtt......',
      '................',
    ],
  },
};

export const ornament = (game: string): string => {
  const art = ORNAMENTS[game];
  if (art === undefined) return 'none';
  return url(
    paint(16, 16, (dot) => {
      art.rows.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && dot(x, y, art.colors[c] ?? '#ff00ff')));
    }),
  );
};

/** One of the knitting motifs as a little picture, in cream. */
export const icon = (motif: Motif): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 9;
  const g = canvas.getContext('2d');
  if (g !== null) drawMotif(g, { ...motif, color: '#fff8ea' }, 0, 0, 1);
  canvas.className = 'icon';
  return canvas;
};

/** A tile of night sky with a few stars in it. */
export const sky = (): string =>
  url(
    paint(64, 64, (dot) => {
      for (let i = 0; i < 9; i++) dot(Math.floor(noise(i, 1) * 64), Math.floor(noise(1, i) * 64), i % 3 === 0 ? '#fff8ea' : '#6f76b8');
    }),
  );
