// The letter dealer: it drips the letters of a target word down the columns, one at a time,
// with a little random filler, so a real word is always formable from the falling tiles.

import { COLUMNS, LETTER_FREQUENCY, SPAWN } from './config.js';
import { SPAWN_WORDS } from './words.js';

/** Shuffle `array` in place with the seeded generator. */
function shuffle(array, random) {
  for (let index = array.length - 1; index > 0; index -= 1) {
    const other = random.int(index + 1);
    const held = array[index];
    array[index] = array[other];
    array[other] = held;
  }
  return array;
}

/** Create a dealer bound to `random`; call `nextLetter()` each time a tile should spawn. */
export function createSpawner(random) {
  let queue = [];
  let lastColumn = -1;

  /** Refill the queue with the letters of a fresh target word, in a shuffled order. */
  function refill() {
    const word = random.pick(SPAWN_WORDS);
    queue = shuffle(word.toUpperCase().split(''), random);
  }

  return {
    /** The next letter to drop, plus the column it falls in (never the same column twice). */
    nextLetter() {
      if (queue.length === 0) refill();
      let letter = queue.shift();
      if (random.next() < SPAWN.fillerChance) {
        letter = LETTER_FREQUENCY[random.int(LETTER_FREQUENCY.length)];
      }
      let column = random.int(COLUMNS);
      if (column === lastColumn) column = (column + 1) % COLUMNS;
      lastColumn = column;
      return { letter, column };
    },
  };
}
