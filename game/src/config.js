// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, hudHeight: 64, groundY: 620, goldLineY: 330 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const COLUMNS = 7;
export const TILE = { size: 62, gap: 8 };
export const LIVES = 5;

/** A word must be at least this long to burst. */
export const MIN_WORD = 3;

/** Letter values, Scrabble-style: rare letters are worth more, so long rare words pay off. */
export const LETTER_VALUE = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1,
  M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8,
  Y: 4, Z: 10,
};

/** How often a letter appears as random filler (vowels and common consonants dominate). */
export const LETTER_FREQUENCY = 'AAAAAAAAABBCCDDDDEEEEEEEEEEEEFFGGGHHIIIIIIIIIJKLLLLMMNNNNNNOOOOOOOOPPQRRRRRRSSSSTTTTTTUUUUVVWWXYYZ';

export const SPAWN = {
  /** Seconds between falling letters at level 1; shrinks as the level rises. */
  interval: 0.95,
  intervalPerLevel: 0.06,
  minInterval: 0.34,
  /** Chance a spawned letter is random filler instead of the next letter of a target word. */
  fillerChance: 0.18,
};

export const FALL = {
  /** Pixels per second at level 1; grows as the level rises. */
  speed: 52,
  speedPerLevel: 9,
  /** Per-tile speed jitter, as a fraction of the base speed. */
  jitter: 0.25,
};

/** Seconds of play per level, and the last level: speeds and spawn rates stop growing there. */
export const LEVEL = { seconds: 45, max: 10 };

/** A letter caught while it is still above the gold line scores double its value. */
export const GOLD_MULTIPLIER = 2;

/** Word-length multiplier: a 3-letter word pays x1, a 4-letter word x2, ... an 8-letter word x6. */
export function lengthMultiplier(wordLength) {
  return Math.max(1, wordLength - 2);
}

/** Combo multiplier: each consecutive word without a drop or a dud adds a quarter, capped at x3. */
export function comboMultiplier(combo) {
  return Math.min(3, 1 + 0.25 * (combo - 1));
}

/** Hint: seconds before the hint key works again. */
export const HINT_COOLDOWN = 10;

export const PALETTE = {
  backdrop: '#171224',
  skyTop: '#241a3d',
  skyBottom: '#171224',
  ground: '#2c2140',
  goldLine: '#f2c94c',
  panel: '#241b38',
  panelEdge: '#4a3670',
  text: '#f5f0ff',
  muted: '#b3a6d6',
  accent: '#f2c94c',
  accentInk: '#2a1f00',
  good: '#7ee787',
  bad: '#ff6b6b',
  tile: '#f7f3ff',
  tileInk: '#241a3d',
  tileGold: '#ffe9a8',
  tray: '#241b38',
  button: '#f2c94c',
  buttonInk: '#2a1f00',
  heart: '#ff6b81',
  combo: '#ff9f43',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'word-cascade.best';
