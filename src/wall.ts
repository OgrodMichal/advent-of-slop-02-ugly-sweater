// The wall of shame behind the menu: sweaters that players made here, kept in this browser, and enough made-up
// ones to fill the wall. The made-up ones are knitted from invented game results, so they look played for.
import { GARISH } from './engine';
import { SLOGANS, type Results } from './games';
import { knit } from './sweater';

export interface Kept {
  results: Results;
  seed: number;
  base: string | null;
  hem?: string | null;
  stitch?: string | null;
  plaque?: string | null;
}

const KEY = 'ugly-sweater-arcade:made';
const ON_WALL = 10;

/** The sweaters made in this browser, newest first. */
const kept = (): Kept[] => {
  try {
    const found: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(found) ? (found as Kept[]) : [];
  } catch {
    return [];
  }
};

/** Remembers a sweater. `again` replaces the newest one: the same games, knitted from other wool. */
export const keep = (sweater: Kept, again = false): void => {
  const all = kept();
  if (again) all.shift();
  try {
    localStorage.setItem(KEY, JSON.stringify([sweater, ...all].slice(0, ON_WALL)));
  } catch {
    // No storage (private window, full disk): the wall just will not remember.
  }
};

const int = (a: number, b: number): number => a + Math.floor(Math.random() * (b - a + 1));
const colour = (): string => GARISH[int(0, GARISH.length - 1)]!;
const several = <T>(n: number, make: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => make(i));

const invent: Record<'snake' | 'pegs' | 'run' | 'race' | 'spell', (r: Results) => void> = {
  snake: (r) => {
    r.snake = { motifs: several(int(3, 9), () => int(0, 5)), snaps: Math.random() < 0.3 ? int(1, 2) : 0 };
  },
  pegs: (r) => {
    const balls = [colour(), colour(), colour()];
    r.pegs = {
      hits: several(int(8, 22), () => ({ x: Math.random(), y: Math.random(), color: balls[int(0, 2)]! })),
      stains: several(int(0, 2), () => ({ x: Math.random(), y: Math.random() })),
    };
  },
  run: (r) => {
    r.run = { bells: int(6, 26), stumbles: int(0, 3), falls: Math.random() < 0.4 ? int(1, 2) : 0 };
  },
  race: (r) => {
    const [slow, fast, shift] = [15 + Math.random() * 20, 5 + Math.random() * 8, Math.random() * 6];
    r.race = {
      trace: several(300, (i) => Math.sin(i / slow + shift) * 0.6 + Math.sin(i / fast) * 0.3),
      paints: several(int(1, 4), () => ({ at: int(0, 280), color: colour() })).sort((a, b) => a.at - b.at),
      bumps: int(0, 3),
    };
  },
  spell: (r) => {
    const words = SLOGANS[int(0, SLOGANS.length - 1)]!;
    const letters = [...new Set(words.join('').replaceAll(' ', ''))];
    const missed = Math.random() < 0.5 ? letters[int(0, letters.length - 1)] : null;
    const mask = (w: string): string => w.replaceAll(missed ?? '?', '?');
    r.spell = {
      shown: [mask(words[0]), mask(words[1])],
      words,
      wrong: ['Q', 'X', 'Z', 'V', 'K', 'B'].filter((c) => !letters.includes(c)).slice(0, int(0, 3)),
    };
  },
};

const invented = (): Kept => {
  const results: Results = {};
  const games = (Object.keys(invent) as (keyof typeof invent)[]).sort(() => Math.random() - 0.5).slice(0, int(2, 3));
  for (const game of games) invent[game](results);
  if (Math.random() < 0.4) {
    results.fling = {
      dyes: [
        ...(['body', 'sleeveL', 'sleeveR', 'trim'] as const).map((fill) => ({ fill, color: colour() })),
        ...several(int(0, 3), () => ({ x: int(15, 85), y: int(15, 75), color: colour() })),
      ],
      misses: 0,
    };
  }
  return { results, seed: int(1, 2 ** 30), base: Math.random() < 0.7 ? colour() : null };
};

/** The wall: the player's own sweaters first, then invented ones until it is full. */
export const hang = (): HTMLElement => {
  const wall = document.createElement('div');
  wall.className = 'wall';
  wall.setAttribute('aria-hidden', 'true');
  const full = document.createElement('canvas');
  for (const sweater of [...kept(), ...several(ON_WALL, invented)]) {
    if (wall.childElementCount >= ON_WALL) break;
    try {
      knit(full, sweater.results, sweater.seed, { caption: false, base: sweater.base, hem: sweater.hem, stitch: sweater.stitch, plaque: sweater.plaque, bare: true });
    } catch {
      // Something kept by an older version of the page that no longer knits: leave it off the wall.
      continue;
    }
    const small = document.createElement('canvas');
    // Two pixels for every stitch: the sweater is pixel art, so nothing is lost.
    small.width = full.width / 4;
    small.height = full.height / 4;
    const g = small.getContext('2d');
    if (g !== null) {
      g.imageSmoothingEnabled = false;
      g.drawImage(full, 0, 0, small.width, small.height);
    }
    small.style.rotate = `${int(-9, 9)}deg`;
    wall.append(small);
  }
  return wall;
};
