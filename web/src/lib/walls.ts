import type { Plan } from './squeeze';

/** One, two, one, two: a big block and a pair. The last row takes what is left. */
function rows(count: number, pattern: readonly number[]): number[] {
  const out: number[] = [];
  for (let left = count, i = 0; left > 0; i++) {
    const n = Math.min(left, pattern[i % pattern.length] ?? 1);
    out.push(n);
    left -= n;
  }
  return out;
}
export const wallPlans = (count: number): { small: Plan; wide: Plan } => ({
  small: { rows: rows(count, [1, 2]), along: 'rows', open: 2.05 },
  wide: { rows: rows(count, [3, 2, 3, 4]), along: 'rows', open: 1.7 },
});
