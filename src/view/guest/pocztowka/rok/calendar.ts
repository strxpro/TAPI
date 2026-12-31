/** The year that begins: on the last day of the old one and on the first day of the new one, by the clock of the phone. */
export function yearOf(now: Date): number | null {
  const [month, day] = [now.getMonth(), now.getDate()];
  if (month === 11 && day === 31) return now.getFullYear() + 1;
  return month === 0 && day === 1 ? now.getFullYear() : null;
}
