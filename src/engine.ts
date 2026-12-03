// The loop every minigame runs in: a fixed-size canvas, a 30 second clock, and keyboard, mouse and touch folded
// into one small input object.
export const W = 420;
export const H = 520;
export const GAME_SECONDS = 30;
/** Games are drawn at half size and shown without smoothing: every pixel of the art is two by two on screen. */
const PIXEL = 0.5;
/** The line of score at the top of a game. Games set it; it is written sharp, on top of the pixels. */
export const hud = { text: '' };

export interface Input {
  /** Keys held right now (KeyboardEvent.key, lower case for letters). */
  held: Set<string>;
  /** Keys pressed since the last frame. A swipe counts as an arrow key. */
  pressed: string[];
  /** Every key pressed since the last frame, as typed (KeyboardEvent.key). */
  typed: string[];
  /** A tap, click or Space/Enter since the last frame. */
  tapped: boolean;
  /** A tap or click only, at x and y. */
  clicked: boolean;
  /** True while the mouse button or the finger is down. */
  down: boolean;
  /** The mouse button or the finger came up since the last frame, at x and y. */
  released: boolean;
  /** Where the pointer is, in canvas units. */
  x: number;
  y: number;
  /** True once the pointer has moved over the canvas, so games can follow it. */
  pointing: boolean;
}

export interface Play<R> {
  update(dt: number, input: Input, timeLeft: number): void;
  draw(g: CanvasRenderingContext2D): void;
  /** Letters and anything else that has to stay sharp: drawn at full size, on top of the pixels. */
  sharp?(g: CanvasRenderingContext2D): void;
  /** Set to end the game before the clock does. */
  done?: boolean;
  result(): R;
}

export const GARISH = ['#e4002b', '#00a651', '#ffd400', '#ff5fa2', '#00b7eb', '#ff7a00', '#8e44ad', '#f6ecd6'];

export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)] as T;
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/**
 * Runs one game until its 30 seconds are over, and resolves with what it earned for the sweater. Twice a second
 * it also reports what has been earned so far, so the sweater can grow while the game is on. Aborting `finish`
 * ends the game early, with what was earned until then. A game that is not `timed` has no clock at all and only
 * ends that way.
 */
export const runGame = <R>(canvas: HTMLCanvasElement, create: () => Play<R>, soFar?: (result: R) => void, finish?: AbortSignal, timed = true): Promise<R> =>
  new Promise((resolve) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const g = canvas.getContext('2d');
    if (g === null) throw new Error('No 2d canvas');

    const small = document.createElement('canvas');
    small.width = W * PIXEL;
    small.height = H * PIXEL;
    const lo = small.getContext('2d');
    if (lo === null) throw new Error('No 2d canvas');
    hud.text = '';

    const input: Input = { held: new Set(), pressed: [], typed: [], tapped: false, clicked: false, down: false, released: false, x: W / 2, y: H / 2, pointing: false };
    const play = create();
    const stop = new AbortController();
    const on = { signal: stop.signal };

    const place = (e: PointerEvent): void => {
      const box = canvas.getBoundingClientRect();
      input.x = ((e.clientX - box.left) / box.width) * W;
      input.y = ((e.clientY - box.top) / box.height) * H;
    };
    let swipeFrom: { x: number; y: number } | null = null;
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        place(e);
        input.pointing = true;
        input.tapped = true;
        input.clicked = true;
        input.down = true;
        swipeFrom = { x: input.x, y: input.y };
        canvas.setPointerCapture(e.pointerId);
      },
      on,
    );
    canvas.addEventListener(
      'pointermove',
      (e) => {
        place(e);
        input.pointing = true;
        if (swipeFrom === null) return;
        const dx = input.x - swipeFrom.x;
        const dy = input.y - swipeFrom.y;
        if (Math.hypot(dx, dy) < 22) return;
        input.pressed.push(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : dy > 0 ? 'ArrowDown' : 'ArrowUp');
        swipeFrom = { x: input.x, y: input.y };
      },
      on,
    );
    const lift = (): void => {
      if (input.down) input.released = true;
      input.down = false;
      swipeFrom = null;
    };
    canvas.addEventListener('pointerup', lift, on);
    canvas.addEventListener('pointercancel', lift, on);

    const wasd: Record<string, string> = { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight' };
    const name = (e: KeyboardEvent): string => wasd[e.key.toLowerCase()] ?? e.key;
    window.addEventListener(
      'keydown',
      (e) => {
        const key = name(e);
        if (key.startsWith('Arrow') || key === ' ') e.preventDefault();
        if (e.repeat) return;
        input.held.add(key);
        input.pressed.push(key);
        input.typed.push(e.key);
        if (key === ' ' || key === 'Enter') input.tapped = true;
        // Keys take over from a pointer that was left lying on the canvas.
        if (key.startsWith('Arrow')) input.pointing = false;
      },
      on,
    );
    window.addEventListener('keyup', (e) => input.held.delete(name(e)), on);

    let left = GAME_SECONDS;
    let last = performance.now();
    let frame = 0;
    let report = 0;

    const tick = (now: number): void => {
      // A tab left in the background must not come back with one giant step.
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (timed) left -= dt;
      play.update(dt, input, Math.max(left, 0));
      input.pressed.length = 0;
      input.tapped = false;
      input.typed.length = 0;
      input.clicked = false;
      input.released = false;

      lo.setTransform(PIXEL, 0, 0, PIXEL, 0, 0);
      lo.clearRect(0, 0, W, H);
      play.draw(lo);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.imageSmoothingEnabled = false;
      g.clearRect(0, 0, W, H);
      g.drawImage(small, 0, 0, W, H);
      play.sharp?.(g);
      if (hud.text !== '') {
        g.font = '700 16px "Pixelify Sans", monospace';
        g.textAlign = 'left';
        g.fillStyle = '#14162e';
        g.fillRect(8, 14, Math.ceil(g.measureText(hud.text).width) + 16, 26);
        g.fillStyle = '#fff8ea';
        g.fillText(hud.text, 16, 32);
      }
      if (timed) {
        // The clock: a strand of yarn that unravels along the top.
        g.fillStyle = 'rgba(0,0,0,.35)';
        g.fillRect(0, 0, W, 8);
        g.fillStyle = left < 5 ? '#ff5252' : '#ffd400';
        g.fillRect(0, 0, (W * Math.max(left, 0)) / GAME_SECONDS, 8);
      }

      report -= dt;
      if (report <= 0) {
        report = 0.5;
        soFar?.(play.result());
      }
      if (left <= 0 || play.done === true || finish?.aborted === true) {
        stop.abort();
        resolve(play.result());
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    stop.signal.addEventListener('abort', () => cancelAnimationFrame(frame));
  });
