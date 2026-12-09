export type GrowthStage = 'sprout' | 'leaves' | 'buds' | 'bloom';

const DAY_MS = 86_400_000;
export const BLOOM_DAY = 18;

export function clampAge(value: number): number {
  return Number.isFinite(value) ? Math.min(BLOOM_DAY, Math.max(0, value)) : 0;
}

/** Elapsed time, never a local calendar-day calculation. Future gifts stay planted. */
export function ageInDays(sentAt: number, now = Date.now()): number {
  return clampAge((now - sentAt) / DAY_MS);
}

function smooth(a: number, b: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** All factors are bounded; full blooms remain alive indefinitely. */
export function growthAt(value: number) {
  const age = clampAge(value);
  const stage: GrowthStage = age < 2 ? 'sprout' : age < 6 ? 'leaves' : age < 11 ? 'buds' : 'bloom';
  return {
    age,
    stage,
    stem: 0.075 + 0.925 * smooth(0, 11, age),
    leaves: 0.12 + 0.88 * smooth(0, 8, age),
    bud: smooth(4, 8, age),
    bloom: smooth(7, 18, age),
    progress: age / BLOOM_DAY,
  };
}

// Preserve this module's public import while sharing the project's deterministic PRNG.
export { seededRandom } from '../core/random';
