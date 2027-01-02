import type { LedgerEntry, LedgerReason } from '../../api/contract';

/** `first` = a whole first visit, its points and the extra ones together. `first_visit` alone is only the extra. */
export type Why = LedgerReason | 'first';
export type Visit = LedgerEntry & { reasons: Why[] };
/** One touch of a stand gives points for up to three reasons. It is still one visit, so one line of the story. */
export function together(entries: readonly LedgerEntry[]): Visit[] {
  const rows: Visit[] = [];
  for (const entry of entries) {
    const last = rows.at(-1);
    if (last && entry.venue && last.venue?.id === entry.venue.id && last.at === entry.at && last.points > 0 && entry.points > 0) {
      last.points += entry.points;
      last.reasons.push(entry.reason);
    } else rows.push({ ...entry, reasons: [entry.reason] });
  }
  for (const row of rows) {
    if (row.reasons.includes('first_visit') && row.reasons.includes('visit')) row.reasons = ['first', ...row.reasons.filter((reason) => reason !== 'visit' && reason !== 'first_visit')];
    row.reasons.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  }
  return rows;
}
const ORDER: readonly Why[] = ['first', 'first_visit', 'visit', 'streak', 'daily', 'claim', 'refund', 'adjust'];
