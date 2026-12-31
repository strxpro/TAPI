/**
 * Who stands on the hill of the day: a place keeps its spot for as long as it is open, and who comes takes a free one.
 * The first `front` spots are never empty while somebody stands behind them.
 */
export function seat<T extends { id: string }>(was: readonly (T | null)[], open: readonly T[], spots: number, front = spots): (T | null)[] {
  const here = new Map(open.map((one) => [one.id, one]));
  const next: (T | null)[] = Array.from({ length: spots }, (_, i) => {
    const one = was[i];
    return (one && here.get(one.id)) ?? null;
  });
  const sitting = new Set(next.flatMap((one) => one?.id ?? []));
  const waiting = open.filter(({ id }) => !sitting.has(id));
  const all = next.map((one) => one ?? waiting.shift() ?? null);
  for (let i = 0; i < Math.min(front, spots); i++) {
    if (all[i]) continue;
    const behind = all.findIndex((one, k) => k >= front && one);
    if (behind < 0) break;
    [all[i], all[behind]] = [all[behind]!, null];
  }
  return all;
}

/** The hour shown for a number of half hours from now. `base` = the last whole half hour, `now` = the hour of the clock, both in hours. */
export const hourOf = (step: number, now: number): number => (step <= 0 ? now : Math.floor(now * 2) / 2 + step / 2);
/** And back: how many half hours of the clock lie between now and where the wheel stands. */
export const stepOf = (hour: number, now: number, most: number): number => Math.max(0, Math.min(most, hour - now < 0.2 ? 0 : Math.round((hour - Math.floor(now * 2) / 2) * 2)));

/** Colours of the sky, one field after another, so that two of them never mix into a grey. From which hour, and the hue. */
export const SKY = [
  { from: 0, to: 5, hue: 268 },
  { from: 5, to: 8, hue: 350 },
  { from: 8, to: 11, hue: 91 },
  { from: 11, to: 16, hue: 232 },
  { from: 16, to: 19, hue: 60 },
  { from: 19, to: 22, hue: 14 },
  { from: 22, to: 24, hue: 300 },
] as const;
