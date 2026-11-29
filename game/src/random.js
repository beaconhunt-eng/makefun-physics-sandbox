// A tiny seeded random generator (mulberry32), so a screenshot scene staged
// from a seed always plays out the same way. No Math.random in the world.
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [min, max) from a seeded generator. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max] from a seeded generator. */
export function rangeInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
