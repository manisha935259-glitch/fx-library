// src/fx/core/random.ts — Deterministic seeded random: same seed = same result.
// Uses a string hash (FNV-1a) plus the mulberry32 generator. No Math.random,
// so every pickVariant call is reproducible on any machine.
export type Seed = string | number;

/** Hash a seed into a 32-bit unsigned integer. */
export function hashSeed(seed: Seed): number {
  const text = String(seed);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Create a deterministic random function from a seed. Returns numbers in [0, 1). */
export function createRng(seed: Seed): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random integer in [min, max] inclusive, using a seeded rng. */
export function randomInt(
  rng: () => number,
  min: number,
  max: number,
): number {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one item from an array using a seeded rng. Throws on empty array. */
export function pickOne<T>(rng: () => number, items: readonly T[]): T {
  if (items.length === 0) {
    throw new Error('pickOne: cannot pick from an empty array');
  }
  return items[Math.floor(rng() * items.length)] as T;
}
