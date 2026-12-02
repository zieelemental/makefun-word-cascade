// A tiny seeded random number generator (mulberry32): the same seed always deals the same
// falling letters, so a screenshot scene can be replayed exactly.

/** Make a generator from any 32-bit seed. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return {
    /** The next pseudo-random number in [0, 1). */
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** A random integer from 0 to `max` (exclusive). */
    int(max) {
      return Math.floor(this.next() * max);
    },
    /** One element of `array`, at random. */
    pick(array) {
      return array[this.int(array.length)];
    },
  };
}
