// Ugly Sweater Arcade: pick 2 or 3 minigames, play 30 seconds of each, wear the consequences.
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-700.css';
import './style.css';
import { GAME_SECONDS, runGame } from './engine';
import { GARISH } from './engine';
import { fling, pegs, race, run, snake, spell, type FlingResult, type Results } from './games';
import { BELL, MOTIFS, STAR, type Motif } from './motifs';
import { icon, ornament, sky, tree } from './pixels';
import { knit } from './sweater';
import { hang, keep } from './wall';

interface Game {
  id: keyof Results;
  name: string;
  /** The picture on its bauble. */
  icon: Motif;
  adds: string;
  how: string;
  /** Plays the game, stores what it earned, and says so in one line. */
  play(canvas: HTMLCanvasElement, results: Results, grow: () => void, skip: AbortSignal): Promise<string>;
}

const GAMES: readonly Game[] = [
  {
    id: 'snake',
    name: 'Yarn Snake',
    icon: MOTIFS[5]!,
    adds: 'Pattern bands',
    how: 'Arrow keys, WASD or swipe. Every motif you eat is knitted into the pattern. Biting yourself snaps the yarn and leaves a hole in the sweater.',
    play: async (canvas, results, grow, skip) => {
      const r = (results.snake = await runGame(canvas, snake, (now) => ((results.snake = now), grow()), skip));
      return `${r.motifs.length} motifs for the pattern bands, ${r.snaps} holes from biting yourself.`;
    },
  },
  {
    id: 'pegs',
    name: 'Bauble Drop',
    icon: MOTIFS[1]!,
    adds: 'Pom-poms',
    how: 'Aim with the mouse, a finger or the arrow keys, and let go (or press Space) to drop. Four balls. Every peg you hit becomes a pom-pom, in that spot, in that colour. Stay off the black lumps of coal: they leave soot stains.',
    play: async (canvas, results, grow, skip) => {
      const r = (results.pegs = await runGame(canvas, pegs, (now) => ((results.pegs = now), grow()), skip));
      return `${r.hits.length} pom-poms to sew on, ${r.stains.length} soot stains.`;
    },
  },
  {
    id: 'run',
    name: 'Rooftop Dash',
    icon: BELL,
    adds: 'Bells and tinsel',
    how: 'Space, click or tap to jump, again in the air for a double jump. Grab bells for the hem. Hit a chimney and you lose a bell. Fall between the roofs and you lose three and tear the hem.',
    play: async (canvas, results, grow, skip) => {
      const r = (results.run = await runGame(canvas, run, (now) => ((results.run = now), grow()), skip));
      return `${r.bells} bells, ${r.stumbles} stumbles, ${r.falls} falls.`;
    },
  },
  {
    id: 'race',
    name: 'Sleigh Slalom',
    icon: MOTIFS[3]!,
    adds: 'Wobbly stitching',
    how: 'Steer with the mouse, a finger or the arrow keys. Your line is stitched along the bottom of the sweater: left to right, back, and across again, ten seconds each. It starts red; paint puddles change its colour from there on. Snowmen leave patches.',
    play: async (canvas, results, grow, skip) => {
      const r = (results.race = await runGame(canvas, race, (now) => ((results.race = now), grow()), skip));
      return `${r.paints.length} splashes of paint, ${r.bumps} snowmen flattened.`;
    },
  },
  {
    id: 'spell',
    name: 'Stitch the Slogan',
    icon: MOTIFS[4]!,
    adds: 'Cheesy slogan',
    how: 'Guess the cheesy slogan letter by letter: type, click or tap. It is the only writing the sweater gets. Letters you miss are knitted as question marks. There is no limit on wrong guesses, but each one melts the snowman a little and is knitted onto the sweater too.',
    play: async (canvas, results, grow, skip) => {
      const r = (results.spell = await runGame(canvas, spell, (now) => ((results.spell = now), grow()), skip));
      return `"${r.words.join(' ')}" will read "${r.shown.join(' ')}". ${r.wrong.length} wrong letters knitted on.`;
    },
  },
];

/** Not one of the 2 or 3: the round that decides the colours, for those who would rather win them than pick them. */
const FLING: Game = {
  id: 'fling',
  name: 'Paint Fling',
  icon: STAR,
  adds: 'Paint, filled in or splashed on',
  how: 'This round paints your sweater, and takes as long as you like. Press anywhere, drag back as if pulling the slingshot, and let go: the paint lands on the cross. FILL colours the whole part it hits (body, a sleeve, or the trim); SPLASH splats right where it lands, across parts. Tap a colour to load it. Keys: arrows aim, Space fires, F switches mode, C changes colour.',
  play: async (canvas, results, _grow, skip) => {
    // The target in the game is the sweater itself, knitted with everything that is on it so far.
    const sweater = document.createElement('canvas');
    const render = (painted: FlingResult): HTMLCanvasElement => {
      knit(sweater, { ...results, fling: painted }, seed, { caption: false, bare: true, ...colours() });
      return sweater;
    };
    const r = (results.fling = await runGame(canvas, () => fling(render), undefined, skip, false));
    return `${r.dyes.length} lots of paint on the sweater, ${r.misses} on the wall.`;
  },
};

const app = document.querySelector<HTMLElement>('#app');
if (app === null) throw new Error('Missing #app in index.html');

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className !== '') node.className = className;
  if (text !== '') node.textContent = text;
  return node;
};

let chosen = new Set<keyof Results>(['snake', 'pegs', 'run']);
/** The colours picked for body, hem (with cuffs and collar), stitching, and the patch behind the slogan. Null lets the basket of wool decide. */
const picked: Record<'body' | 'hem' | 'stitch' | 'slogan', string | null> = { body: null, hem: null, stitch: null, slogan: null };
/** True when the colours are to be won in Paint Fling, before the games, instead of picked. */
let byFling = false;
const UNDYED = '#cfc8b8';
/** The colours as the knitting wants them. */
/** What a part left on "?" gets: one colour each, rolled once, and rolled again only by its own "?". */
const rolled = ((): Record<keyof typeof picked, string> => {
  const [body, hem, stitch, slogan] = [...GARISH].sort(() => Math.random() - 0.5) as [string, string, string, string];
  return { body, hem, stitch, slogan };
})();
const colours = (): { base: string | null; hem: string | null; stitch: string | null; plaque: string | null } => ({
  base: byFling ? UNDYED : (picked.body ?? rolled.body),
  // A sweater that is going to be painted keeps its hem undyed too, unless a colour was picked for it.
  hem: picked.hem ?? (byFling ? null : rolled.hem),
  stitch: picked.stitch ?? rolled.stitch,
  plaque: picked.slogan ?? rolled.slogan,
});
/** The basket of wool: decides every colour that nothing else decided. One per sweater, so the previews tell the truth. */
const seed = Math.floor(Math.random() * 2 ** 31);

/** Where the baubles hang on the tree, in percent of it: one under the star, then two, then two. */
const HOOKS = [[50, 31], [35, 55], [65, 55], [26, 79], [74, 79]] as const;

const menu = (): void => {
  const title = el('h1', '', 'Ugly Sweater Arcade');
  const lead = el('p', 'lead', `Pick 2 or 3 ornaments off the tree. Each is a ${GAME_SECONDS} second game, and whatever you do in it gets knitted into your sweater.`);
  const list = el('div', 'tree');
  list.style.backgroundImage = tree();
  const start = el('button', 'big', '');
  start.type = 'button';
  const refresh = (): void => {
    for (const card of list.children) card.setAttribute('aria-pressed', String(chosen.has((card as HTMLElement).dataset.id as keyof Results)));
    const ok = chosen.size === 2 || chosen.size === 3;
    start.disabled = !ok;
    start.textContent = ok ? `Knit with ${chosen.size} games` : 'Pick 2 or 3 games';
  };
  GAMES.forEach((game, i) => {
    const card = el('button', 'game-card');
    card.type = 'button';
    card.dataset.id = game.id;
    card.title = `${game.name}: ${game.adds}`;
    const [left, top] = HOOKS[i % HOOKS.length]!;
    card.style.left = `${left}%`;
    card.style.top = `${top}%`;
    const hanging = el('span', 'orn');
    hanging.style.backgroundImage = ornament(game.id);
    const text = el('span', 'tag');
    text.append(el('strong', '', game.name), el('span', 'adds', game.adds));
    card.append(hanging, text);
    card.addEventListener('click', () => {
      if (chosen.has(game.id)) chosen.delete(game.id);
      else chosen.add(game.id);
      refresh();
    });
    list.append(card);
  });
  const surprise = el('button', 'plain', 'Surprise me');
  surprise.type = 'button';
  surprise.addEventListener('click', () => {
    const shuffled = [...GAMES].sort(() => Math.random() - 0.5);
    chosen = new Set(shuffled.slice(0, Math.random() < 0.5 ? 2 : 3).map((g) => g.id));
    refresh();
  });
  start.addEventListener('click', () => void session());
  const row = el('p', 'row');
  row.append(start, surprise);

  // The wool: a colour each for the body, the hem (with cuffs and collar) and the stitching. Each is a surprise,
  // one of the garish eight, or any colour at all; the body can also be won with a slingshot.
  const woolBox = el('fieldset', 'wool');
  woolBox.append(el('legend', '', 'Wool: pick it, or paint it'));
  const look = el('canvas', 'look');
  let part: keyof typeof picked = 'body';
  const marks: [HTMLElement, () => boolean][] = [];
  const mark = (): void => {
    marks.forEach(([node, on]) => node.setAttribute('aria-pressed', String(on())));
    // While the slogan's colour is being picked, the sweater shows a slogan to see it on.
    const sample: Results = part === 'slogan' ? { spell: { shown: ['HO HO', 'HO!'], words: ['HO HO', 'HO!'], wrong: [] } } : {};
    knit(look, byFling ? { ...sample, fling: { dyes: [], misses: 0 } } : sample, seed, { caption: false, ...colours() });
  };
  const choose = (color: string | null): void => {
    picked[part] = color;
    if (part === 'body') byFling = false;
    mark();
  };

  const tabs = el('div', 'tabs');
  for (const [key, text] of [['body', 'Body'], ['hem', 'Hem'], ['stitch', 'Stitch'], ['slogan', 'Slogan']] as const) {
    const tab = el('button', 'tab', text);
    tab.type = 'button';
    tab.addEventListener('click', () => {
      part = key;
      mark();
    });
    marks.push([tab, () => part === key]);
    tabs.append(tab);
  }
  const swatches = el('div', 'swatches');
  const swatch = (label: string, color: string | null): void => {
    const button = el('button', 'swatch', color === null ? '?' : '');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    if (color !== null) button.style.background = color;
    button.addEventListener('click', () => {
      // "?" rolls another colour for this part, and for this part only.
      if (color === null) rolled[part] = GARISH.filter((c) => c !== rolled[part])[Math.floor(Math.random() * (GARISH.length - 1))]!;
      choose(color);
    });
    marks.push([button, () => !(part === 'body' && byFling) && picked[part] === color]);
    swatches.append(button);
  };
  swatch('Surprise me', null);
  GARISH.forEach((color, i) => swatch(['Red', 'Green', 'Yellow', 'Pink', 'Blue', 'Orange', 'Purple', 'Cream'][i] ?? color, color));
  const own = el('label', 'swatch own');
  own.title = 'Any other colour';
  const picker = el('input');
  picker.type = 'color';
  picker.setAttribute('aria-label', 'Any other colour');
  picker.value = '#7b3f00';
  picker.addEventListener('input', () => choose(picker.value));
  picker.addEventListener('click', () => choose(picker.value));
  own.append(picker);
  marks.push([own, () => !(part === 'body' && byFling) && picked[part] !== null && !GARISH.includes(picked[part] ?? '')]);
  swatches.append(own);
  // Or no picking at all: win the colours with a slingshot, in a round before the games.
  const sling = el('button', 'plain sling', `Paint it yourself: ${FLING.name}`);
  sling.type = 'button';
  sling.prepend(icon(FLING.icon));
  sling.addEventListener('click', () => {
    byFling = true;
    mark();
  });
  marks.push([sling, () => byFling]);
  woolBox.append(tabs, swatches, sling);
  mark();

  const woolRow = el('div', 'wool-row');
  woolRow.append(look, woolBox);
  // The tree on one side, the wool and the buttons on the other; on a phone, one under the other.
  const side = el('div', 'side');
  side.append(woolRow, row);
  const board = el('div', 'menu');
  board.append(list, side);
  app.replaceChildren(title, lead, board);
  // Behind the menu, and only there: the wall of sweaters made so far.
  document.querySelector('.wall')?.remove();
  document.body.append(hang());
  refresh();
};

/** The order the games are played in: the slogan is spelled before the sleigh stitches over it. */
const ORDER: (keyof Results)[] = ['snake', 'pegs', 'run', 'spell', 'race'];

/** Waits for a click on a button. */
const clicked = (button: HTMLButtonElement): Promise<void> => new Promise((resolve) => button.addEventListener('click', () => resolve(), { once: true }));

const session = async (): Promise<void> => {
  document.querySelector('.wall')?.remove();
  const playing = [...(byFling ? [FLING] : []), ...GAMES.filter((g) => chosen.has(g.id)).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))];
  const results: Results = byFling ? { fling: { dyes: [], misses: 0 } } : {};
  const growing = el('figure', 'growing');
  const preview = el('canvas');
  growing.append(preview, el('figcaption', '', 'Your sweater so far'));
  const grow = (): void => void knit(preview, results, seed, { caption: false, ...colours() });
  grow();
  for (const [i, game] of playing.entries()) {
    const head = el('h2', 'stage-head', `${game === FLING ? 'Colour round' : `Game ${i + 1 - (byFling ? 1 : 0)} of ${playing.length - (byFling ? 1 : 0)}`}: ${game.name}`);
    const stage = el('div', game === FLING ? 'stage roomy' : 'stage');
    const canvas = el('canvas');
    const over = el('div', 'over');
    const go = el('button', 'big', 'Start');
    go.type = 'button';
    over.append(el('h3', '', game.name), el('p', '', game.how), el('p', 'adds', `Adds: ${game.adds}`), go);
    stage.append(canvas, over);
    const play = el('div', 'play');
    // While painting there is one sweater only: the one being painted.
    play.append(stage, ...(game === FLING ? [] : [growing]));
    // The way out of a game that has given all it is going to give: what was earned so far stays.
    const enough = new AbortController();
    const skip = el('button', game === FLING ? 'big' : 'plain', game === FLING ? 'Done painting →' : i + 1 < playing.length ? 'Enough, next game →' : 'Enough, show my sweater →');
    skip.type = 'button';
    skip.disabled = true;
    skip.addEventListener('click', () => enough.abort());
    const row = el('p', 'row tight');
    row.append(skip);
    app.replaceChildren(head, play, row);
    go.focus();
    await clicked(go);
    over.hidden = true;
    skip.disabled = false;
    const summary = await game.play(canvas, results, grow, enough.signal);
    grow();
    row.hidden = true;

    const next = el('button', 'big', i + 1 < playing.length ? 'Next game' : 'See my sweater');
    next.type = 'button';
    over.replaceChildren(el('h3', '', game === FLING ? 'Painted!' : enough.signal.aborted ? 'Enough!' : 'Time!'), el('p', '', summary), next);
    over.hidden = false;
    // A moment before the button takes the focus, so that a last frantic Space does not skip this.
    await new Promise((resolve) => setTimeout(resolve, 600));
    next.focus();
    await clicked(next);
  }
  reveal(results, seed);
};

const reveal = (results: Results, seed: number): void => {
  const canvas = el('canvas', 'sweater');
  let knitted = knit(canvas, results, seed, colours());
  keep({ results, seed, ...colours() });
  const title = el('h1', '', knitted.name);
  const notes = el('ul', 'notes');
  notes.append(...knitted.notes.map((n) => el('li', '', n)));

  const save = el('button', 'big', 'Download PNG');
  save.type = 'button';
  save.addEventListener('click', () => {
    const link = el('a');
    link.download = `${knitted.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  });
  const again = el('button', 'plain', 'Replay these games');
  again.type = 'button';
  again.addEventListener('click', () => void session());
  const fresh = el('button', 'plain', 'Pick other games');
  fresh.type = 'button';
  fresh.addEventListener('click', menu);
  const reknit = el('button', 'plain', 'Reknit (other wool, same shame)');
  reknit.type = 'button';
  reknit.addEventListener('click', () => {
    const other = Math.floor(Math.random() * 2 ** 31);
    knitted = knit(canvas, results, other, colours());
    keep({ results, seed: other, ...colours() }, true);
    title.textContent = knitted.name;
  });
  const row = el('p', 'row');
  row.append(save, reknit, again, fresh);
  app.replaceChildren(title, canvas, row, notes);
};

document.body.style.backgroundImage = sky();
// The pixel font has to be there before anything is written on a canvas with it.
void Promise.allSettled([document.fonts.load('700 16px "Pixelify Sans"'), document.fonts.load('400 16px "Pixelify Sans"')]).then(menu);
