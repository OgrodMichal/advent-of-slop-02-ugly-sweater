// The four minigames. Each lasts at most 30 seconds and hands back one layer of the sweater.
import { GARISH, H, W, clamp, hud, pick, rand, type Play } from './engine';
import { MOTIFS, drawMotif } from './motifs';
import { GH, GW, PARTS, type Dye } from './shape';

export interface SnakeResult {
  /** Indexes into MOTIFS, in the order they were eaten. */
  motifs: number[];
  /** How often the snake bit itself: each one is a hole. */
  snaps: number;
}
export interface PegResult {
  /** Pegs that were hit: where (0 to 1 across the board) and the colour of the ball that hit them. */
  hits: { x: number; y: number; color: string }[];
  /** Lumps of coal that were hit: each one is a soot stain, in that spot. */
  stains: { x: number; y: number }[];
}
export interface RunResult {
  bells: number;
  stumbles: number;
  /** Falls between the roofs: each one tears the hem. */
  falls: number;
}
export interface RaceResult {
  /** Where the sleigh was, -1 (left) to 1 (right), sampled along the whole run. */
  trace: number[];
  /** Paint driven through, and when: `at` counts samples of the trace. */
  paints: { at: number; color: string }[];
  bumps: number;
}
export interface SpellResult {
  /** The two lines of the slogan as they will be knitted: letters that were not found are '?'. */
  shown: [string, string];
  words: [string, string];
  /** Wrong guesses: each of these letters ends up on a sleeve. */
  wrong: string[];
}
export interface FlingResult {
  /** The paint that landed on the sweater, in the order it landed. */
  dyes: Dye[];
  /** Paint that hit the wall instead. */
  misses: number;
}
export interface Results {
  fling?: FlingResult;
  spell?: SpellResult;
  snake?: SnakeResult;
  pegs?: PegResult;
  run?: RunResult;
  race?: RaceResult;
}

const snow = (g: CanvasRenderingContext2D, t: number, color = 'rgba(255,255,255,.5)'): void => {
  g.fillStyle = color;
  for (let i = 0; i < 40; i++) {
    const x = (i * 97 + Math.sin(t + i) * 12) % W;
    const y = (i * 53 + t * (20 + (i % 5) * 9)) % H;
    g.fillRect(x, y, 2, 2);
  }
};

const label = (_g: CanvasRenderingContext2D, text: string): void => {
  hud.text = text;
};

// --- Yarn snake: every motif eaten is knitted into the pattern bands -------------------------------------------

export const snake = (): Play<SnakeResult> => {
  const cell = 20;
  const cols = W / cell;
  const rows = H / cell;
  let body = [
    { x: 8, y: 13 },
    { x: 7, y: 13 },
    { x: 6, y: 13 },
  ];
  let dir = { x: 1, y: 0 };
  const turns: { x: number; y: number }[] = [];
  const eaten: number[] = [];
  let wait = 0;
  let tangled = 0;
  let snaps = 0;
  let t = 0;
  const dirs: Record<string, { x: number; y: number }> = {
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 },
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
  };
  const drop = (): { x: number; y: number; motif: number } => {
    for (;;) {
      const at = { x: Math.floor(rand(1, cols - 1)), y: Math.floor(rand(2, rows - 1)), motif: Math.floor(rand(0, MOTIFS.length)) };
      if (!body.some((b) => b.x === at.x && b.y === at.y)) return at;
    }
  };
  let food = [drop(), drop(), drop()];

  return {
    update(dt, input) {
      t += dt;
      tangled = Math.max(0, tangled - dt);
      for (const key of input.pressed) {
        const d = dirs[key];
        if (d !== undefined && turns.length < 3) turns.push(d);
      }
      wait -= dt;
      if (wait > 0) return;
      wait = 0.1;
      const next = turns.shift();
      if (next !== undefined && (next.x !== -dir.x || next.y !== -dir.y)) dir = next;
      const head = body[0]!;
      const to = { x: (head.x + dir.x + cols) % cols, y: (head.y + dir.y + rows) % rows };
      // Biting yourself does not end the game: the yarn snaps and the tail is lost.
      const bite = body.findIndex((b) => b.x === to.x && b.y === to.y);
      if (bite > 0) {
        body = body.slice(0, Math.max(3, bite));
        tangled = 0.5;
        snaps++;
      }
      body.unshift(to);
      const got = food.findIndex((f) => f.x === to.x && f.y === to.y);
      if (got >= 0) {
        eaten.push(food[got]!.motif);
        food[got] = drop();
      } else body.pop();
    },
    draw(g) {
      g.fillStyle = '#16324f';
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,.04)';
      for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) if ((x + y) % 2 === 0) g.fillRect(x * cell, y * cell, cell, cell);
      for (const f of food) drawMotif(g, MOTIFS[f.motif]!, f.x * cell + 2, f.y * cell + (Math.sin(t * 5 + f.x) > 0 ? 2 : 0), 2);
      body.forEach((b, i) => {
        g.fillStyle = tangled > 0 ? '#fff' : i === 0 ? '#ff5252' : i % 2 === 0 ? '#e4002b' : '#f6ecd6';
        g.beginPath();
        g.roundRect(b.x * cell + 1, b.y * cell + 1, cell - 2, cell - 2, 6);
        g.fill();
      });
      label(g, `Knitted in: ${eaten.length}   Holes: ${snaps}`);
    },
    result: () => ({ motifs: [...eaten], snaps }),
  };
};

// --- Bauble drop: every peg a ball touches becomes a pom-pom on the chest -------------------------------------

export const pegs = (): Play<PegResult> => {
  const R = 9;
  const PEG = 7;
  const top = 110;
  const bottom = 480;
  const board: { x: number; y: number; hit: string | null; glow: number; coal: boolean }[] = [];
  for (let row = 0; row < 9; row++) {
    const n = row % 2 === 0 ? 8 : 7;
    for (let i = 0; i < n; i++) {
      board.push({ x: (row % 2 === 0 ? 35 : 60) + i * 50, y: top + 25 + row * 40, hit: null, glow: 0, coal: row > 0 && Math.random() < 0.13 });
    }
  }
  const balls: { x: number; y: number; vx: number; vy: number; color: string; still: number }[] = [];
  const BALLS = 4;
  let toDrop = BALLS;
  let aim = W / 2;
  let drift = 1;
  let sweep = 0;
  /** The colour of the ball waiting in the dropper: the same one that falls when it is let go. */
  const waiting = (): string => GARISH[(BALLS - toDrop) % GARISH.length]!;

  return {
    update(dt, input) {
      sweep += dt;
      if (input.pointing) aim = clamp(input.x, 20, W - 20);
      else if (input.held.has('ArrowLeft') || input.held.has('ArrowRight')) {
        aim = clamp(aim + (input.held.has('ArrowLeft') ? -260 : 260) * dt, 20, W - 20);
      } else {
        // No pointer and no keys: the dropper swings on its own, carrying on from wherever it is.
        aim += drift * 170 * dt;
        if (aim < 20 || aim > W - 20) [aim, drift] = [clamp(aim, 20, W - 20), -drift];
      }
      // A ball falls when the finger or the mouse button comes up, so on a phone you can drag to aim first.
      const letGo = input.released || input.typed.includes(' ') || input.typed.includes('Enter');
      if (letGo && toDrop > 0) {
        balls.push({ x: aim, y: 70, vx: rand(-20, 20), vy: 0, color: waiting(), still: 0 });
        toDrop--;
      }
      const steps = 4;
      const h = dt / steps;
      for (let s = 0; s < steps; s++) {
        for (const b of balls) {
          b.vy += 700 * h;
          b.x += b.vx * h;
          b.y += b.vy * h;
          if (b.x < R) [b.x, b.vx] = [R, Math.abs(b.vx) * 0.8];
          if (b.x > W - R) [b.x, b.vx] = [W - R, -Math.abs(b.vx) * 0.8];
          for (const p of board) {
            const dx = b.x - p.x;
            const dy = b.y - p.y;
            const d = Math.hypot(dx, dy);
            if (d >= R + PEG || d === 0) continue;
            const nx = dx / d;
            const ny = dy / d;
            b.x = p.x + nx * (R + PEG);
            b.y = p.y + ny * (R + PEG);
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx = (b.vx - 2 * dot * nx) * 0.78 + rand(-8, 8);
              b.vy = (b.vy - 2 * dot * ny) * 0.78;
            }
            p.hit = p.coal ? '#1b1b1b' : b.color;
            p.glow = 1;
          }
        }
      }
      for (const b of balls) b.still = Math.hypot(b.vx, b.vy) < 12 ? b.still + dt : 0;
      for (const p of board) p.glow = Math.max(0, p.glow - dt * 3);
      for (let i = balls.length - 1; i >= 0; i--) if (balls[i]!.y > H + 20 || balls[i]!.still > 0.8) balls.splice(i, 1);
      if (toDrop === 0 && balls.length === 0) this.done = true;
    },
    draw(g) {
      g.fillStyle = '#3b1f4a';
      g.fillRect(0, 0, W, H);
      snow(g, sweep, 'rgba(255,255,255,.18)');
      // The outline of the chest the pegs sit on.
      g.strokeStyle = 'rgba(255,255,255,.18)';
      g.setLineDash([6, 6]);
      g.lineWidth = 2;
      g.strokeRect(12, top, W - 24, bottom - top);
      g.setLineDash([]);
      for (const p of board) {
        g.fillStyle = p.coal ? '#1b1b1b' : (p.hit ?? '#8d7a99');
        g.beginPath();
        g.arc(p.x, p.y, PEG + p.glow * 4, 0, Math.PI * 2);
        g.fill();
        if (p.coal) {
          // Coal: black with a glowing rim, and a cloud of soot once it has been hit.
          g.strokeStyle = p.hit === null ? '#ff7a00' : '#555';
          g.lineWidth = 2;
          g.stroke();
          if (p.hit !== null) {
            g.fillStyle = 'rgba(0,0,0,.35)';
            g.beginPath();
            g.arc(p.x, p.y, PEG + 9, 0, Math.PI * 2);
            g.fill();
          }
        } else if (p.hit !== null) {
          g.fillStyle = 'rgba(255,255,255,.6)';
          g.beginPath();
          g.arc(p.x - 2, p.y - 2, 2, 0, Math.PI * 2);
          g.fill();
        }
      }
      for (const b of balls) {
        g.fillStyle = b.color;
        g.beginPath();
        g.arc(b.x, b.y, R, 0, Math.PI * 2);
        g.fill();
      }
      if (toDrop > 0) {
        g.fillStyle = waiting();
        g.beginPath();
        g.arc(aim, 70, R, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,.35)';
        g.beginPath();
        g.moveTo(aim, 82);
        g.lineTo(aim, top);
        g.stroke();
      }
      label(g, `Balls: ${toDrop}   Pom-poms: ${board.filter((p) => p.hit !== null && !p.coal).length}   Soot: ${board.filter((p) => p.hit !== null && p.coal).length}`);
    },
    result: () => {
      const at = (p: { x: number; y: number }): { x: number; y: number } => ({ x: (p.x - 12) / (W - 24), y: (p.y - top) / (bottom - top) });
      return {
        hits: board.flatMap((p) => (p.hit === null || p.coal ? [] : [{ ...at(p), color: p.hit }])),
        stains: board.filter((p) => p.hit !== null && p.coal).map(at),
      };
    },
  };
};

// --- Rooftop dash: bells are sewn to the hem, a stumble shakes one loose, a fall tears the hem ------------------------------

export const run = (): Play<RunResult> => {
  const ground = 400;
  const px = 90;
  let y = ground;
  let vy = 0;
  let jumps = 0;
  let speed = 230;
  let nextChimney = 1.2;
  let nextBell = 0.6;
  let hurt = 0;
  let t = 0;
  let bells = 0;
  let stumbles = 0;
  let falls = 0;
  let falling = false;
  const gaps: { x: number; w: number }[] = [];
  const chimneys: { x: number; w: number; h: number; hit: boolean }[] = [];
  const loot: { x: number; y: number }[] = [];

  return {
    update(dt, input) {
      t += dt;
      speed += dt * 7;
      hurt = Math.max(0, hurt - dt);
      if (input.tapped || input.pressed.includes('ArrowUp')) {
        if (jumps < 2 && !falling) {
          vy = jumps === 0 ? -560 : -470;
          jumps++;
        }
      }
      vy += 1500 * dt;
      y += vy * dt;
      // Over a gap there is nothing to land on. A fall costs three bells and tears the hem.
      const overGap = gaps.some((gap) => px > gap.x + 8 && px < gap.x + gap.w - 8);
      if (y > ground + 6 && overGap) falling = true;
      if (y >= ground && !falling && !overGap) [y, vy, jumps] = [ground, 0, 0];
      if (y > H + 60) {
        falls++;
        bells = Math.max(0, bells - 3);
        [y, vy, jumps, falling, hurt] = [ground - 220, 0, 1, false, 1.2];
      }
      for (const gap of gaps) gap.x -= speed * dt;
      while (gaps.length > 0 && gaps[0]!.x < -140) gaps.shift();

      nextChimney -= dt;
      if (nextChimney <= 0) {
        if (Math.random() < 0.38) gaps.push({ x: W + 30, w: rand(64, 100) });
        else chimneys.push({ x: W + 30, w: rand(26, 40), h: rand(34, 78), hit: false });
        nextChimney = rand(0.9, 1.6) * (230 / speed) + 0.25;
      }
      nextBell -= dt;
      if (nextBell <= 0) {
        loot.push({ x: W + 20, y: ground - rand(30, 170) });
        nextBell = rand(0.35, 0.8);
      }
      for (const c of chimneys) {
        c.x -= speed * dt;
        if (!c.hit && hurt === 0 && px + 12 > c.x && px - 12 < c.x + c.w && y > ground - c.h) {
          c.hit = true;
          stumbles++;
          bells = Math.max(0, bells - 1);
          hurt = 0.7;
        }
      }
      for (let i = loot.length - 1; i >= 0; i--) {
        const b = loot[i]!;
        b.x -= speed * dt;
        if (Math.hypot(b.x - px, b.y - (y - 20)) < 28) {
          bells++;
          loot.splice(i, 1);
        } else if (b.x < -20) loot.splice(i, 1);
      }
      while (chimneys.length > 0 && chimneys[0]!.x < -60) chimneys.shift();
    },
    draw(g) {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#0b1d3a');
      sky.addColorStop(1, '#2d4a7c');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fdf6c9';
      g.beginPath();
      g.arc(340, 90, 34, 0, Math.PI * 2);
      g.fill();
      snow(g, t);
      // Roofs sliding by.
      g.fillStyle = '#5b2a2a';
      g.fillRect(0, ground, W, H - ground);
      g.fillStyle = '#f4f8ff';
      g.fillRect(0, ground, W, 10);
      g.fillStyle = 'rgba(0,0,0,.18)';
      for (let x = -((t * speed) % 40); x < W; x += 40) g.fillRect(x, ground + 22, 20, 6);
      for (const gap of gaps) {
        g.fillStyle = '#16294a';
        g.fillRect(gap.x, ground, gap.w, H - ground);
        g.fillStyle = '#0b1426';
        g.fillRect(gap.x, ground + 40, gap.w, H - ground - 40);
      }
      for (const c of chimneys) {
        g.fillStyle = '#9c3b2e';
        g.fillRect(c.x, ground - c.h, c.w, c.h);
        g.fillStyle = '#f4f8ff';
        g.fillRect(c.x - 4, ground - c.h - 6, c.w + 8, 9);
      }
      for (const b of loot) {
        g.fillStyle = '#ffd400';
        g.beginPath();
        g.arc(b.x, b.y, 8, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#8a6d00';
        g.fillRect(b.x - 5, b.y + 1, 10, 2);
      }
      // The runner: an elf in a hurry. Blinks while stumbling.
      if (hurt === 0 || Math.floor(t * 20) % 2 === 0) {
        const step = y === ground ? Math.sin(t * 22) * 6 : 0;
        g.fillStyle = '#1b1b1b';
        g.fillRect(px - 8 + step, y - 8, 6, 8);
        g.fillRect(px + 2 - step, y - 8, 6, 8);
        g.fillStyle = '#00a651';
        g.fillRect(px - 11, y - 30, 22, 23);
        g.fillStyle = '#ffd9b3';
        g.fillRect(px - 8, y - 43, 16, 13);
        g.fillStyle = '#e4002b';
        g.beginPath();
        g.moveTo(px - 10, y - 43);
        g.lineTo(px + 10, y - 43);
        g.lineTo(px - 6, y - 60);
        g.fill();
      }
      label(g, `Bells: ${bells}   Stumbles: ${stumbles}   Falls: ${falls}`);
    },
    result: () => ({ bells, stumbles, falls }),
  };
};

// --- Sleigh slalom: the paint you drive through dyes the wool, and your wobbly line is knitted across -----------

export const race = (): Play<RaceResult> => {
  const roadL = 50;
  const roadR = W - 50;
  const py = 430;
  let x = W / 2;
  let t = 0;
  let scroll = 0;
  let speed = 260;
  let spin = 0;
  let nextThing = 0.5;
  let sample = 0;
  let bumps = 0;
  const trace: number[] = [];
  const paints: { at: number; color: string }[] = [];
  let lastPaint: string | null = null;
  const things: { x: number; y: number; paint: string | null }[] = [];

  return {
    update(dt, input) {
      t += dt;
      spin = Math.max(0, spin - dt);
      speed = Math.min(speed + dt * 9, 520);
      const steer = (input.held.has('ArrowRight') ? 1 : 0) - (input.held.has('ArrowLeft') ? 1 : 0);
      if (steer !== 0) x += steer * 330 * dt;
      else if (input.pointing) x += clamp(input.x - x, -420 * dt, 420 * dt);
      x = clamp(x, roadL + 16, roadR - 16);
      const v = spin > 0 ? speed * 0.4 : speed;
      scroll += v * dt;

      nextThing -= dt;
      if (nextThing <= 0) {
        things.push({ x: rand(roadL + 24, roadR - 24), y: -30, paint: Math.random() < 0.42 ? pick(GARISH.filter((c) => c !== lastPaint)) : null });
        lastPaint = things.at(-1)?.paint ?? lastPaint;
        nextThing = rand(0.28, 0.5) * (260 / speed) + 0.12;
      }
      for (let i = things.length - 1; i >= 0; i--) {
        const o = things[i]!;
        o.y += v * dt;
        if (Math.abs(o.y - py) < 26 && Math.abs(o.x - x) < 28) {
          if (o.paint !== null) paints.push({ at: trace.length, color: o.paint });
          else if (spin === 0) {
            bumps++;
            spin = 0.6;
          } else continue;
          things.splice(i, 1);
        } else if (o.y > H + 40) things.splice(i, 1);
      }
      sample -= dt;
      // Ten samples a second, without drift: thirty seconds must come to 300 of them.
      while (sample <= 0) {
        sample += 0.1;
        trace.push(((x - roadL) / (roadR - roadL)) * 2 - 1);
      }
    },
    draw(g) {
      g.fillStyle = '#e9f3fb';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#cfe2f1';
      g.fillRect(roadL, 0, roadR - roadL, H);
      g.fillStyle = '#b3cde3';
      for (let y = (scroll % 60) - 60; y < H; y += 60) {
        g.fillRect(W / 2 - 3, y, 6, 30);
        // Trees at the roadside.
        for (const tx of [22, W - 22]) {
          g.fillStyle = '#1e7a46';
          g.beginPath();
          g.moveTo(tx, y);
          g.lineTo(tx - 13, y + 30);
          g.lineTo(tx + 13, y + 30);
          g.fill();
          g.fillStyle = '#b3cde3';
        }
      }
      // The line the sleigh leaves: this is what ends up on the sweater.
      g.strokeStyle = paints.at(-1)?.color ?? '#e4002b';
      g.lineWidth = 4;
      g.beginPath();
      trace.slice(-30).forEach((p, i, all) => {
        const tx = roadL + ((p + 1) / 2) * (roadR - roadL);
        const ty = py + (all.length - i) * 0.1 * speed;
        if (i === 0) g.moveTo(tx, ty);
        else g.lineTo(tx, ty);
      });
      g.lineTo(x, py);
      g.stroke();
      for (const o of things) {
        if (o.paint !== null) {
          g.fillStyle = o.paint;
          g.beginPath();
          g.ellipse(o.x, o.y, 20, 13, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,.5)';
          g.beginPath();
          g.ellipse(o.x - 6, o.y - 4, 6, 3, 0, 0, Math.PI * 2);
          g.fill();
        } else {
          g.fillStyle = '#fff';
          g.strokeStyle = '#8fa9bf';
          g.lineWidth = 2;
          for (const [dy, r] of [[8, 15], [-10, 10]] as const) {
            g.beginPath();
            g.arc(o.x, o.y + dy, r, 0, Math.PI * 2);
            g.fill();
            g.stroke();
          }
          g.fillStyle = '#ff7a00';
          g.fillRect(o.x - 2, o.y - 10, 9, 3);
        }
      }
      g.save();
      g.translate(x, py);
      g.rotate(spin > 0 ? spin * 21 : 0);
      g.fillStyle = '#e4002b';
      g.beginPath();
      g.roundRect(-14, -24, 28, 48, 8);
      g.fill();
      g.fillStyle = '#ffd400';
      g.fillRect(-17, -20, 4, 44);
      g.fillRect(13, -20, 4, 44);
      g.fillStyle = '#5b2a2a';
      g.fillRect(-9, -4, 18, 20);
      g.restore();
      label(g, `Paint: ${paints.length}   Snowmen hit: ${bumps}`);
    },
    result: () => ({ trace: [...trace], paints: [...paints], bumps }),
  };
};

// --- Stitch the slogan: guess the letters of a cheesy slogan; wrong letters get knitted on too -------------------

export const SLOGANS: readonly [string, string][] = [
  ['JINGLE', 'JUNKIE'],
  ['ELFIE', 'TIME'],
  ['GET', 'LIT'],
  ['SANTAS', 'FAVE'],
  ['TREE', 'HUGGER'],
  ['SNOW', 'WAY'],
  ['OH', 'SNAP'],
  ['FA LA', 'LLAMA'],
  ['WRAP', 'STAR'],
  ['YULE', 'ROCK'],
  ['COOKIE', 'TESTER'],
  ['NICE', 'ISH'],
  ['GRINCH', 'MODE'],
  ['MERRY', 'WHATEV'],
  ['SLEIGH', 'GOALS'],
  ['BIG', 'ELF'],
  ['UGLY', 'INSIDE'],
];
/** Wrong guesses it takes to melt the snowman all the way. Guessing goes on after that. */
const MAX_WRONG = 6;

export const spell = (): Play<SpellResult> => {
  const words = pick(SLOGANS);
  const found = new Set<string>();
  const wrong: string[] = [];
  const all = words.join('');
  let t = 0;
  let endIn: number | null = null;
  let shake = 0;
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  // Four rows of keys; the last one has five and sits in the middle.
  const keyAt = (i: number): { x: number; y: number } => ({ x: 14 + (i % 7) * 56 + (i >= 21 ? 56 : 0), y: 318 + Math.floor(i / 7) * 48 });
  const has = (c: string): boolean => c === ' ' || found.has(c);
  const mask = (w: string): string => [...w].map((c) => (has(c) ? c : '?')).join('');
  const guess = (c: string): void => {
    if (endIn !== null || found.has(c) || wrong.includes(c)) return;
    if (all.includes(c)) found.add(c);
    else {
      wrong.push(c);
      shake = 0.3;
    }
    // No limit on wrong guesses: only the whole slogan, or the clock, ends it.
    if ([...all].every(has)) endIn = 1;
  };

  return {
    update(dt, input) {
      t += dt;
      shake = Math.max(0, shake - dt);
      for (const key of input.typed) if (/^[a-z]$/i.test(key)) guess(key.toUpperCase());
      if (input.clicked) {
        const i = [...ABC].findIndex((_, k) => {
          const at = keyAt(k);
          return input.x >= at.x && input.x < at.x + 52 && input.y >= at.y && input.y < at.y + 44;
        });
        if (i >= 0) guess(ABC[i]!);
      }
      if (endIn !== null) {
        endIn -= dt;
        if (endIn <= 0) this.done = true;
      }
    },
    draw(g) {
      g.fillStyle = '#243b2f';
      g.fillRect(0, 0, W, H);
      snow(g, t, 'rgba(255,255,255,.25)');
      // A snowman who melts a little with every wrong letter: hat, arms, nose, head, belly.
      const melted = Math.min(wrong.length, MAX_WRONG);
      const left = MAX_WRONG - melted;
      const sx = W / 2 + (shake > 0 ? Math.sin(t * 60) * 4 : 0);
      g.fillStyle = '#bfe3f5';
      g.beginPath();
      g.ellipse(sx, 186, 46 + melted * 9, 7 + melted, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(sx, 158, 30, 0, Math.PI * 2);
      if (left >= 1) g.arc(sx, 116, 23, 0, Math.PI * 2);
      if (left >= 2) g.arc(sx, 82, 17, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#5b2a2a';
      g.lineWidth = 3;
      g.beginPath();
      if (left >= 4) {
        g.moveTo(sx + 20, 112);
        g.lineTo(sx + 52, 92);
      }
      if (left >= 5) {
        g.moveTo(sx - 20, 112);
        g.lineTo(sx - 52, 92);
      }
      g.stroke();
      if (left >= 2) {
        g.fillStyle = '#1b1b1b';
        g.fillRect(sx - 8, 76, 4, 4);
        g.fillRect(sx + 4, 76, 4, 4);
      }
      if (left >= 3) {
        g.fillStyle = '#ff7a00';
        g.fillRect(sx - 2, 83, 16, 5);
      }
      if (left >= 6) {
        g.fillStyle = '#e4002b';
        g.fillRect(sx - 20, 62, 40, 6);
        g.fillRect(sx - 12, 42, 24, 22);
      }
      // The slogan, one box per letter.
      words.forEach((word, row) => {
        const x0 = W / 2 - (word.length * 40) / 2;
        [...word].forEach((c, i) => {
          if (c === ' ') return;
          g.fillStyle = has(c) ? '#b8232f' : endIn !== null ? '#5a5a5a' : '#f6ecd6';
          g.fillRect(x0 + i * 40 + 2, 204 + row * 52, 36, 44);
        });
      });
      [...ABC].forEach((c, i) => {
        const at = keyAt(i);
        const used = found.has(c) || wrong.includes(c);
        g.fillStyle = found.has(c) ? '#00a651' : wrong.includes(c) ? '#5b2a2a' : '#ffd400';
        g.globalAlpha = used ? 0.55 : 1;
        g.beginPath();
        g.roundRect(at.x, at.y, 52, 44, 8);
        g.fill();
        g.globalAlpha = 1;
      });
      label(g, `Wrong: ${wrong.join(' ') || 'none'}`);
    },
    sharp(g) {
      g.textAlign = 'center';
      g.font = '700 30px "Pixelify Sans", monospace';
      words.forEach((word, row) => {
        const x0 = W / 2 - (word.length * 40) / 2;
        [...word].forEach((c, i) => {
          if (c === ' ' || !(has(c) || endIn !== null)) return;
          g.fillStyle = has(c) ? '#fff' : '#bbb';
          g.fillText(c, x0 + i * 40 + 20, 237 + row * 52);
        });
      });
      g.font = '700 24px "Pixelify Sans", monospace';
      [...ABC].forEach((c, i) => {
        const at = keyAt(i);
        const used = found.has(c) || wrong.includes(c);
        g.fillStyle = used ? 'rgba(255,255,255,.7)' : '#3a2420';
        g.fillText(c, at.x + 26, at.y + 30);
      });
    },
    result: () => ({ shown: [mask(words[0]), mask(words[1])], words, wrong: [...wrong] }),
  };
};

// --- Paint fling: a slingshot, and the sweater itself hanging on the wall as the target ---------------------------
// Fill paints the whole part that was hit (body, a sleeve, or the trim). Splash goes where it lands, across parts.

export const fling = (render: (painted: FlingResult) => CanvasImageSource): Play<FlingResult> => {
  // The sweater on the wall: three pixels a stitch.
  const [SC, X0, Y0] = [3, 60, 96];
  const sling = { x: 210, y: 452 };
  const dyes: Dye[] = [];
  let misses = 0;
  // The target is the sweater itself, knitted afresh whenever paint lands on it.
  let picture = render({ dyes, misses });
  let mode: 'fill' | 'splash' = 'fill';
  let color = 0;
  let t = 0;
  let wasDown = false;
  let armed = false;
  let start = { x: 0, y: 0 };
  let pull: { x: number; y: number } | null = null;
  const keyAim = { x: 210, y: 230 };
  const shots: { to: { x: number; y: number }; age: number; color: string; mode: 'fill' | 'splash' }[] = [];
  const wall: { x: number; y: number; color: string }[] = [];
  const FLIGHT = 0.4;
  const modes = [
    { mode: 'fill' as const, x: 10, y: 50, w: 62, h: 32 },
    { mode: 'splash' as const, x: 76, y: 50, w: 88, h: 32 },
  ];
  const swatchAt = (i: number): { x: number; y: number; w: number; h: number } => ({ x: 176 + i * 30, y: 50, w: 26, h: 32 });
  const inside = (b: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
  const target = (): { x: number; y: number } => (pull !== null ? { x: sling.x + pull.x * 3.7, y: sling.y + pull.y * 3.7 } : keyAim);
  const fire = (): void => {
    shots.push({ to: { ...target() }, age: 0, color: GARISH[color]!, mode });
  };

  return {
    update(dt, input) {
      t += dt;
      if (input.clicked) {
        // A click on a button is a choice, not the start of a pull.
        const m = modes.find((b) => inside(b, input.x, input.y));
        const sw = GARISH.findIndex((_, i) => inside(swatchAt(i), input.x, input.y));
        if (m !== undefined) mode = m.mode;
        if (sw >= 0) color = sw;
        armed = m === undefined && sw < 0;
        // The pull is measured from wherever the finger went down, so there is room for it anywhere.
        start = { x: input.x, y: input.y };
      }
      if (input.down && armed) {
        const [dx, dy] = [start.x - input.x, start.y - input.y];
        const d = Math.hypot(dx, dy);
        const len = Math.min(d, 100);
        pull = d > 8 ? { x: (dx / d) * len, y: (dy / d) * len } : null;
      } else {
        if (wasDown && armed && pull !== null) fire();
        pull = null;
      }
      wasDown = input.down;
      const [kx, ky] = [
        (input.held.has('ArrowRight') ? 1 : 0) - (input.held.has('ArrowLeft') ? 1 : 0),
        (input.held.has('ArrowDown') ? 1 : 0) - (input.held.has('ArrowUp') ? 1 : 0),
      ];
      keyAim.x = clamp(keyAim.x + kx * 230 * dt, 10, W - 10);
      keyAim.y = clamp(keyAim.y + ky * 230 * dt, Y0 - 10, 400);
      for (const key of input.typed) {
        if (key === ' ') fire();
        if (key === 'f' || key === 'F') mode = mode === 'fill' ? 'splash' : 'fill';
        if (key === 'c' || key === 'C') color = (color + 1) % GARISH.length;
      }

      for (let i = shots.length - 1; i >= 0; i--) {
        const shot = shots[i]!;
        shot.age += dt;
        if (shot.age < FLIGHT) continue;
        shots.splice(i, 1);
        const [gx, gy] = [Math.floor((shot.to.x - X0) / SC), Math.floor((shot.to.y - Y0) / SC)];
        const part = gx >= 0 && gx < GW && gy >= 0 && gy < GH ? (PARTS[gy * GW + gx] ?? null) : null;
        if (part === null) {
          misses++;
          wall.push({ ...shot.to, color: shot.color });
          continue;
        }
        const op: Dye = shot.mode === 'fill' ? { fill: part, color: shot.color } : { x: gx, y: gy, color: shot.color };
        if (dyes.length < 120) dyes.push(op);
        picture = render({ dyes, misses });
      }
    },
    draw(g) {
      g.imageSmoothingEnabled = false;
      g.fillStyle = '#3a3357';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#332c4d';
      for (let y = 0; y < H; y += 24) for (let x = (y / 24) % 2 === 0 ? 0 : 24; x < W; x += 48) g.fillRect(x, y, 24, 24);
      g.fillStyle = '#5b2a2a';
      g.fillRect(0, 412, W, H - 412);
      for (const s of wall) {
        g.fillStyle = s.color;
        g.fillRect(s.x - 8, s.y - 6, 16, 12);
        g.fillRect(s.x - 4, s.y - 12, 8, 26);
        g.fillRect(s.x + 10, s.y + 8, 4, 4);
        g.fillRect(s.x - 14, s.y - 10, 4, 4);
      }
      // The hanger. The sweater on it is drawn sharp, stitch for stitch.
      g.fillStyle = '#14162e';
      g.fillRect(W / 2 - 2, Y0 - 14, 4, 40);

      for (const b of modes) {
        g.fillStyle = b.mode === mode ? '#ffd400' : '#59607a';
        g.fillRect(b.x, b.y, b.w, b.h);
      }
      GARISH.forEach((c, i) => {
        const b = swatchAt(i);
        g.fillStyle = i === color ? '#ffffff' : '#14162e';
        g.fillRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);
        g.fillStyle = c;
        g.fillRect(b.x + (i === color ? 2 : 0), b.y + (i === color ? 2 : 0), b.w - (i === color ? 4 : 0), b.h - (i === color ? 4 : 0));
      });

      // The slingshot: a forked branch, and the band pulled back to the hand.
      const hand = pull === null ? sling : { x: sling.x - pull.x * 0.6, y: sling.y - pull.y * 0.6 };
      g.strokeStyle = '#2a1a16';
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(sling.x, H);
      g.lineTo(sling.x, sling.y + 26);
      g.lineTo(sling.x - 16, sling.y - 4);
      g.moveTo(sling.x, sling.y + 26);
      g.lineTo(sling.x + 16, sling.y - 4);
      g.stroke();
      g.strokeStyle = '#e4002b';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(sling.x - 16, sling.y - 4);
      g.lineTo(hand.x, hand.y);
      g.lineTo(sling.x + 16, sling.y - 4);
      g.stroke();
      g.fillStyle = GARISH[color]!;
      g.fillRect(hand.x - 8, hand.y - 8, 16, 16);
      label(g, `On the sweater: ${dyes.length}   On the wall: ${misses}`);
    },
    sharp(g) {
      // The sweater as it will be knitted (its picture has three stitches of margin above it), then what flies.
      g.drawImage(picture, X0, Y0 - 3 * SC, GW * SC, GW * SC * 0.96);
      const at = target();
      g.fillStyle = '#ffffff';
      g.fillRect(at.x - 12, at.y - 2, 8, 4);
      g.fillRect(at.x + 4, at.y - 2, 8, 4);
      g.fillRect(at.x - 2, at.y - 12, 4, 8);
      g.fillRect(at.x - 2, at.y + 4, 4, 8);
      // Paint in the air: up, over, and smaller as it gets further away.
      for (const shot of shots) {
        const u = shot.age / FLIGHT;
        const size = 16 - Math.round(u * 4) * 2;
        g.fillStyle = shot.color;
        g.fillRect(Math.round(sling.x + (shot.to.x - sling.x) * u - size / 2), Math.round(sling.y + (shot.to.y - sling.y) * u - Math.sin(u * Math.PI) * 50 - size / 2), size, size);
      }
      g.font = '700 18px "Pixelify Sans", monospace';
      g.textAlign = 'center';
      for (const b of modes) {
        g.fillStyle = b.mode === mode ? '#14162e' : '#fff8ea';
        g.fillText(b.mode.toUpperCase(), b.x + b.w / 2, b.y + 22);
      }
    },
    result: () => ({ dyes: [...dyes], misses }),
  };
};
