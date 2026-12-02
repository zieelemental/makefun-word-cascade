// The screenshot scenes behind ?shot=start|play|combo|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (catch the letters of a word the falling tiles can spell, in order, then burst it), so
// the frame is what a short game really looks like and the same seed always gives the same
// frame. The play and combo scenes stop right after a word bursts, so the score feedback
// is still on screen; the end scene plays a word or two, then lets the rain win.

import { STEP } from './config.js';
import { EVENT_OVER, EVENT_WORD, findFormableWord } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { SPAWN_WORDS } from './words.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 60;
const COMBO_SECONDS = 120;
const END_LIMIT_SECONDS = 600;
const SAMPLE = STEP;

/** The spawner's words, longest first, so the autopilot prefers long, high-paying words. */
const LONG_WORDS = [...SPAWN_WORDS].sort((a, b) => b.length - a.length);

/** The autopilot's current target word; re-picked only when it stops being formable. */
let currentTarget = null;

/** The longest word the falling tiles can spell that starts with the tray's letters. */
function targetWord(world) {
  const state = world.state;
  const prefix = state.tray.map((slot) => slot.letter).join('');
  if (currentTarget !== null && currentTarget.startsWith(prefix)) {
    // Still on track: keep the same target instead of re-searching every step.
    const rest = currentTarget.slice(prefix.length);
    const counts = {};
    for (const tile of state.tiles) counts[tile.letter] = (counts[tile.letter] ?? 0) + 1;
    let ok = true;
    for (const letter of rest) {
      counts[letter] -= 1;
      if (counts[letter] < 0) { ok = false; break; }
    }
    if (ok) return { word: currentTarget, tileIds: [] };
  }
  const found = findFormableWord(state.tiles, prefix, true, LONG_WORDS);
  currentTarget = found === null ? null : found.word;
  return found;
}

/** One autopilot step: catch the next letter of the target word, or burst it when complete. */
function autopilotStep(world) {
  const state = world.state;
  const target = targetWord(world);
  if (target === null) {
    // Nothing formable that fits the tray: drop the tray and wait for more letters.
    while (state.tray.length > 0) world.removeLast();
    return 0;
  }
  if (state.tray.length >= target.word.length) {
    currentTarget = null;
    return world.submitWord();
  }
  const nextLetter = target.word[state.tray.length];
  // Like a human player, wait until the letter has fallen a little before catching it:
  // the frame then shows several tiles mid-fall instead of an empty field.
  let lowest = null;
  for (const tile of state.tiles) {
    if (tile.letter === nextLetter && (lowest === null || tile.y > lowest.y)) lowest = tile;
  }
  if (lowest === null || lowest.y < 200) return 0;
  world.catchLetter(nextLetter);
  return 0;
}

/**
 * Set `world` to the named scene (start, play, combo or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  currentTarget = null;
  world.reset();
  if (name !== 'play' && name !== 'combo' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / SAMPLE; index += 1) world.step(SAMPLE, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'combo' ? COMBO_SECONDS : PLAY_SECONDS;
  const wantWords = name === 'combo' ? 3 : name === 'end' ? 2 : 2;
  // Do not stop at the first word: let the field fill up first, so the frame shows a real
  // mid-game with several tiles falling and a longer word on the tray's history.
  const minSeconds = name === 'combo' ? 22 : name === 'play' ? 15 : 0;
  const stopCatchingAfter = name === 'end' ? 14 : Infinity;
  let words = 0;
  for (let index = 0; index < limit / SAMPLE; index += 1) {
    const seconds = index * SAMPLE;
    const events = world.step(SAMPLE, false);
    if (events & EVENT_OVER) break;
    if (seconds < stopCatchingAfter) {
      const acted = autopilotStep(world);
      if (acted & EVENT_WORD) {
        words += 1;
        if (name !== 'end' && words >= wantWords && seconds >= minSeconds) break;
      }
    }
  }
  let over = world.state.lives === 0;
  if (!over && (name === 'play' || name === 'combo')) {
    // Let the next letters rain in for a moment after the final burst, with the autopilot
    // still catching, so the frame shows a field in motion and a fresh tray while the
    // word's feedback is still on screen.
    for (let index = 0; index < 0.8 / SAMPLE; index += 1) {
      world.step(SAMPLE, false);
      if (world.state.over) break;
      autopilotStep(world);
    }
    over = world.state.lives === 0;
  }
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
