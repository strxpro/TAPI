/** What is being written. It outlives the screen, so a look at another tab does not lose it. */
import { LIMITS } from '../../config/business';
import type { Audience, BroadcastLink, Iso, L10n, Locale } from '../../api/contract';
import { toUtc, toVenueTime } from '../../api/time';

export interface Draft {
  title: L10n;
  body: L10n;
  audience: Audience;
  at: Iso | null;
  link: BroadcastLink;
  /** Of the chosen venue or event, only to show it. */
  linkName: string;
}
export const blank = (): Draft => ({ title: { pl: '', en: '', it: '' }, body: { pl: '', en: '', it: '' }, audience: {}, at: null, link: { to: 'city' }, linkName: '' });

let kept = blank();
export const keptDraft = (): Draft => kept;
export function keepDraft(next: Draft): Draft {
  kept = next;
  return next;
}

/** The languages that will get the Polish text, because their own is missing. */
export const missing = ({ title, body }: Pick<Draft, 'title' | 'body'>): Locale[] => (['en', 'it'] as const).filter((locale) => !title[locale]?.trim() || !body[locale]?.trim());

/** Nobody is woken up: what falls into the night goes out in the morning. */
export function outOfQuiet(at: number): number {
  const { date, time } = toVenueTime(at);
  if (time >= LIMITS.quietTo && time < LIMITS.quietFrom) return at;
  if (time < LIMITS.quietTo) return Date.parse(toUtc(date, LIMITS.quietTo));
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return Date.parse(toUtc(new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10), LIMITS.quietTo));
}
