// Deterministic seeded RNG (mulberry32). The same seed always produces the
// same AI choices and shot-mode scenes, which is what makes the screenshot
// states (?shot=play&seed=1) and the headless tests reproducible.

export function makeRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo, hi) => lo + next() * (hi - lo),
    int: (lo, hi) => Math.floor(lo + next() * (hi - lo + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    // Roughly normal jitter in [-spread, spread], for AI shot error.
    jitter: (spread) => (next() + next() + next() - 1.5) * (2 / 3) * spread,
    chance: (p) => next() < p,
  };
}

// Small string hash so ?seed=ember works as well as ?seed=7.
export function seedFromString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
