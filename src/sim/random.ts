/** One step of the mulberry32 generator. Integer maths only, so every browser agrees. */
export function nextRandom(state: number): { state: number; value: number } {
  const next = (state + 0x6d2b79f5) >>> 0;
  let mixed = next;
  mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return { state: next, value: ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296 };
}

/** A separate starting point for each stream, from one seed. */
export function streamSeed(seed: number, stream: number): number {
  return Math.floor(nextRandom((Math.imul(seed >>> 0, 0x9e3779b1) ^ Math.imul(stream, 0x85ebca6b)) >>> 0).value * 4294967296) >>> 0;
}

/** Bell-shaped value with mean 0 and standard deviation 1, always between -6 and 6. */
export function nextNormal(state: number): { state: number; value: number } {
  let sum = 0;
  let current = state;
  for (let i = 0; i < 12; i += 1) {
    const step = nextRandom(current);
    current = step.state;
    sum += step.value;
  }
  return { state: current, value: sum - 6 };
}
