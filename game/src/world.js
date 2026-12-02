// The game world: falling letter tiles, the word tray, score, lives, level and combo.
// Pure logic, no drawing and no sound: the renderer paints `state`, the sound module listens
// to the events `step` returns, and the autopilot in shots.js drives the same methods a
// player uses, so a staged screenshot is a real game in a real state.

import {
  COLUMNS, FALL, FIELD, GOLD_MULTIPLIER, HINT_COOLDOWN, LEVEL, LETTER_VALUE,
  LIVES, MIN_WORD, SPAWN, TILE, comboMultiplier, lengthMultiplier,
} from './config.js';
import { createRandom } from './random.js';
import { createSpawner } from './spawner.js';
import { WORDS, isValidWord } from './words.js';

/** Short, common words only, so the hint search is quick: longest first is never needed. */
const HINT_WORDS = WORDS.filter((word) => word.length >= 3 && word.length <= 5)
  .sort((a, b) => a.length - b.length);

export const EVENT_NONE = 0;
export const EVENT_CATCH = 1;
export const EVENT_WORD = 2;
export const EVENT_DUD = 4;
export const EVENT_GROUND = 8;
export const EVENT_LEVEL = 16;
export const EVENT_OVER = 32;
export const EVENT_HINT = 64;

const FIELD_LEFT = 40;
const COLUMN_WIDTH = (FIELD.width - FIELD_LEFT * 2) / COLUMNS;

/** Where a tile falls in its column, in pixels from the left edge. */
export function columnX(column) {
  return FIELD_LEFT + column * COLUMN_WIDTH + (COLUMN_WIDTH - TILE.size) / 2;
}

/** A burst of particles at (x, y), in the colour given, from the seeded generator. */
function burst(particles, x, y, colour, count, random) {
  for (let index = 0; index < count; index += 1) {
    const angle = random.next() * Math.PI * 2;
    const speed = 60 + random.next() * 220;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      life: 0.5 + random.next() * 0.5,
      age: 0,
      size: 3 + random.next() * 5,
      colour,
    });
  }
}

/** A floating "+84" style label that rises and fades. */
function floatText(state, x, y, text, colour) {
  state.floaters.push({ x, y, text, colour, age: 0, life: 1.4 });
}

/** Fresh, empty state (also what reset() restores). */
function freshState() {
  return {
    tiles: [],
    tray: [],
    score: 0,
    lives: LIVES,
    level: 1,
    combo: 0,
    bestCombo: 0,
    wordsFormed: 0,
    longestWord: '',
    submits: 0,
    validSubmits: 0,
    elapsed: 0,
    spawnTimer: 0.4,
    levelTimer: 0,
    hintTimer: 0,
    hinted: [],
    feedback: { text: '', kind: '', age: 0, life: 0 },
    particles: [],
    floaters: [],
    shake: 0,
    flash: 0,
    over: false,
    lastWord: '',
    lastPoints: 0,
    lastMultiplier: 1,
  };
}

/** Create a world driven by the seeded generator `random`. */
export function createWorld(random) {
  const spawner = createSpawner(random);
  const state = freshState();
  let nextTileId = 1;

  /** A falling tile's speed at the current level, with a little per-tile jitter. */
  function tileSpeed() {
    const base = FALL.speed + FALL.speedPerLevel * (state.level - 1);
    return base * (1 + (random.next() - 0.5) * 2 * FALL.jitter);
  }

  /** Deal one letter tile at the top of its column. */
  function spawnTile() {
    const { letter, column } = spawner.nextLetter();
    state.tiles.push({
      id: nextTileId,
      letter,
      column,
      x: columnX(column),
      y: FIELD.hudHeight - TILE.size - random.next() * 40,
      speed: tileSpeed(),
      value: LETTER_VALUE[letter],
      hinted: false,
    });
    nextTileId += 1;
  }

  /** The lowest falling tile carrying `letter`, or null when none is falling. */
  function lowestTile(letter) {
    let found = null;
    for (const tile of state.tiles) {
      if (tile.letter === letter && (found === null || tile.y > found.y)) found = tile;
    }
    return found;
  }

  /** Show a short message above the tray: a burst, a dud, a warning. */
  function say(text, kind, life) {
    state.feedback = { text, kind, age: 0, life };
  }

  const world = {
    state,

    /** Back to the start: empty field, full lives, zero score. */
    reset() {
      const kept = state;
      Object.assign(kept, freshState());
    },

    /**
     * Catch the lowest falling tile of `letter` into the word tray. Returns true when a tile
     * was caught; a letter with no tile falling is ignored, never punished.
     */
    catchLetter(letter) {
      if (state.over) return false;
      const tile = lowestTile(letter);
      if (tile === null) return false;
      state.tiles = state.tiles.filter((other) => other.id !== tile.id);
      const gold = tile.y + TILE.size / 2 < FIELD.goldLineY;
      state.tray.push({ letter: tile.letter, value: tile.value, gold, tileId: tile.id });
      burst(state.particles, tile.x + TILE.size / 2, tile.y + TILE.size / 2, gold ? '#f2c94c' : '#b79cff', 8, random);
      return true;
    },

    /** Catch the tile the player clicked on, wherever it is falling. */
    catchTile(tileId) {
      if (state.over) return false;
      const tile = state.tiles.find((other) => other.id === tileId);
      if (!tile) return false;
      state.tiles = state.tiles.filter((other) => other.id !== tileId);
      const gold = tile.y + TILE.size / 2 < FIELD.goldLineY;
      state.tray.push({ letter: tile.letter, value: tile.value, gold, tileId: tile.id });
      burst(state.particles, tile.x + TILE.size / 2, tile.y + TILE.size / 2, gold ? '#f2c94c' : '#b79cff', 8, random);
      return true;
    },

    /** Drop the last letter of the tray (Backspace): the letter is lost, the tile is not refunded. */
    removeLast() {
      return state.tray.pop() ?? null;
    },

    /** Remove one letter from the tray by its position (clicking a tray letter). */
    removeAt(index) {
      if (index < 0 || index >= state.tray.length) return null;
      return state.tray.splice(index, 1)[0];
    },

    /**
     * Submit the tray as a word (Enter). A real word bursts for points: its letter values,
     * doubled above the gold line, times the word-length multiplier, times the combo
     * multiplier. A dud shakes the tray, breaks the combo and costs nothing else.
     */
    submitWord() {
      if (state.over) return EVENT_NONE;
      const word = state.tray.map((slot) => slot.letter).join('');
      state.submits += 1;
      if (word.length < MIN_WORD) {
        say(`Too short — words need ${MIN_WORD}+ letters`, 'bad', 1.4);
        state.shake = 0.35;
        return EVENT_DUD;
      }
      if (!isValidWord(word)) {
        say(`"${word}" is not a word — combo lost`, 'bad', 1.6);
        state.combo = 0;
        state.shake = 0.4;
        state.tray = [];
        return EVENT_DUD;
      }
      const base = state.tray.reduce((sum, slot) => sum + slot.value * (slot.gold ? GOLD_MULTIPLIER : 1), 0);
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      const points = Math.round(base * lengthMultiplier(word.length) * comboMultiplier(state.combo));
      state.score += points;
      state.wordsFormed += 1;
      state.validSubmits += 1;
      if (word.length > state.longestWord.length) state.longestWord = word;
      state.lastWord = word;
      state.lastPoints = points;
      state.lastMultiplier = lengthMultiplier(word.length) * comboMultiplier(state.combo);
      const goldCount = state.tray.filter((slot) => slot.gold).length;
      say(
        `${word}  +${points}  (×${lengthMultiplier(word.length)} length${state.combo > 1 ? ` · COMBO ×${comboMultiplier(state.combo).toFixed(2).replace(/\.?0+$/, '')}` : ''}${goldCount > 0 ? ` · ${goldCount} GOLD` : ''})`,
        'good',
        1.8,
      );
      const centreX = FIELD.width / 2;
      burst(state.particles, centreX - 120, FIELD.groundY - 60, '#f2c94c', 18, random);
      burst(state.particles, centreX + 120, FIELD.groundY - 60, '#7ee787', 18, random);
      floatText(state, centreX, FIELD.groundY - 110, `+${points}`, '#f2c94c');
      state.tray = [];
      return EVENT_WORD;
    },

    /**
     * Hint (H): flash the tiles of the shortest word formable from the falling tiles right
     * now. Free, but it needs its cooldown to have run out.
     */
    hint() {
      if (state.over || state.hintTimer > 0) return EVENT_NONE;
      const found = findFormableWord(state.tiles);
      if (!found) {
        say('No word on screen right now — wait for letters', 'bad', 1.4);
        return EVENT_DUD;
      }
      state.hintTimer = HINT_COOLDOWN;
      state.hinted = found.tileIds;
      for (const tile of state.tiles) tile.hinted = found.tileIds.includes(tile.id);
      say(`Hint: try ${found.word}`, 'hint', 2.2);
      return EVENT_HINT;
    },

    /**
     * Advance the world by `dt` seconds: tiles fall, spawn, level up, particles fade.
     * In `demo` mode (the title screen's falling-letter backdrop) tiles that reach the
     * floor simply vanish: no life is lost and the game never ends.
     */
    step(dt, demo = false) {
      let events = EVENT_NONE;
      if (state.over) return events;
      state.elapsed += dt;
      state.levelTimer += dt;
      if (state.hintTimer > 0) state.hintTimer -= dt;

      // Level up every LEVEL.seconds of play, up to LEVEL.max.
      if (state.level < LEVEL.max && state.levelTimer >= LEVEL.seconds) {
        state.levelTimer -= LEVEL.seconds;
        state.level += 1;
        say(`LEVEL ${state.level} — faster rain!`, 'good', 1.8);
        events |= EVENT_LEVEL;
      }

      // Deal the next letter.
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnTile();
        const interval = Math.max(
          SPAWN.minInterval,
          SPAWN.interval - SPAWN.intervalPerLevel * (state.level - 1),
        );
        state.spawnTimer = interval * (0.8 + random.next() * 0.4);
      }

      // Tiles fall; one that reaches the floor shatters and costs a life.
      const kept = [];
      for (const tile of state.tiles) {
        tile.y += tile.speed * dt;
        if (tile.y >= FIELD.groundY - TILE.size) {
          burst(state.particles, tile.x + TILE.size / 2, FIELD.groundY - 8, '#ff6b6b', 12, random);
          if (demo) continue;
          state.lives -= 1;
          state.combo = 0;
          state.flash = 0.5;
          say(`"${tile.letter}" hit the floor — a heart lost!`, 'bad', 1.6);
          events |= EVENT_GROUND;
          if (state.lives <= 0) {
            state.lives = 0;
            state.over = true;
            events |= EVENT_OVER;
            break;
          }
        } else {
          kept.push(tile);
        }
      }
      state.tiles = kept;

      // Feedback, particles, floaters and shake decay.
      if (state.feedback.life > 0) {
        state.feedback.age += dt;
        if (state.feedback.age >= state.feedback.life) state.feedback = { text: '', kind: '', age: 0, life: 0 };
      }
      if (state.shake > 0) state.shake -= dt;
      if (state.flash > 0) state.flash -= dt;
      for (const particle of state.particles) {
        particle.age += dt;
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.vy += 320 * dt;
      }
      state.particles = state.particles.filter((particle) => particle.age < particle.life);
      for (const floater of state.floaters) {
        floater.age += dt;
        floater.y -= 42 * dt;
      }
      state.floaters = state.floaters.filter((floater) => floater.age < floater.life);
      return events;
    },
  };
  return world;
}

/**
 * A word formable from the letters of the tiles now falling, with the ids of the tiles
 * spelling it — or null when no word is on screen. `prefix` limits the search to words
 * starting with those letters (the tray's letters so far); `longest` takes the longest
 * such word instead of the shortest.
 */
export function findFormableWord(tiles, prefix = '', longest = false, wordList = HINT_WORDS) {
  // This is a small search over the falling multiset; it runs on demand (hint, autopilot),
  // never every frame.
  const letters = tiles.map((tile) => tile.letter);
  const counts = {};
  for (const letter of letters) counts[letter] = (counts[letter] ?? 0) + 1;
  const candidates = longest ? [...wordList].sort((a, b) => b.length - a.length) : wordList;
  for (const word of candidates) {
    if (prefix !== '' && !word.toUpperCase().startsWith(prefix)) continue;
    // Only the letters after the prefix still need a falling tile: the prefix letters are
    // already caught in the tray.
    const rest = word.toUpperCase().slice(prefix.length);
    const need = {};
    let ok = true;
    for (const letter of rest) {
      need[letter] = (need[letter] ?? 0) + 1;
      if (need[letter] > (counts[letter] ?? 0)) { ok = false; break; }
    }
    if (!ok) continue;
    const used = new Set();
    const tileIds = [];
    for (const letter of rest) {
      const tile = tiles.find((candidate) => candidate.letter === letter && !used.has(candidate.id));
      if (!tile) { ok = false; break; }
      used.add(tile.id);
      tileIds.push(tile.id);
    }
    if (ok) return { word: word.toUpperCase(), tileIds };
  }
  return null;
}
