/** The tour of the panel and the „?” of each screen: the words, and what this phone remembers about them. */
import type { Locale, PlanId, VenueRole } from '../../api/contract';
import { COUPON, LIMITS, PLANS } from '../../config/business';
import { storage } from '../../feel/bridge';
import { tOf } from '../../i18n/core';
import type { RouteName } from '../../shell/routes';
import { guideCopy } from './guideCopy';
import { helpKeys, stepsFor } from './guideSteps';

const TOUR = 'biz.tour';
const HELP = 'biz.help';
const SIGNALS = 'biz.signals';

export interface TourStep {
  /** The tab in the bottom bar to put the light on. */
  tab: RouteName;
  title: string;
  text: string;
}
/** Three to five steps, only about tabs this person really has. */
export function tourOf(role: VenueRole, plan: PlanId, locale: Locale): TourStep[] {
  const t = tOf(guideCopy, locale);
  return stepsFor(role, PLANS[plan].bookings).map(({ tab, title, text }) => ({ tab, title: t(title), text: t(text) }));
}
/** Once per phone, on the first „Dziś” of a venue this person runs or works in. */
export const tourWaits = (): boolean => storage.get(TOUR) === null;
/** Also after „Pomiń”. `false` = show it again, from the help. */
export const tourSeen = (seen = true): void => void storage.set(TOUR, seen ? '1' : null).catch(() => {});

/** Two to four sentences about the screen, each on its own. `null` = nothing to say about this one. */
export function helpOf(screen: RouteName, locale: Locale): string[] | null {
  const key = (helpKeys as Partial<Record<RouteName, (typeof helpKeys)[keyof typeof helpKeys]>>)[screen];
  if (!key) return null;
  const words = { code: COUPON.codeLength, minutes: COUPON.minutes, days: COUPON.weekDays, digest: LIMITS.tapsDigestMin };
  return tOf(guideCopy, locale)(key, words).split('\n');
}
const opened = (): string[] => {
  try {
    const kept: unknown = JSON.parse(storage.get(HELP) ?? '[]');
    return Array.isArray(kept) ? kept.filter((one) => typeof one === 'string') : [];
  } catch {
    return [];
  }
};
/** Has not been opened here yet: a quiet dot on the „?”. */
export const helpWaits = (screen: RouteName): boolean => screen in helpKeys && !opened().includes(screen);
export const helpSeen = (screen: RouteName): void => {
  if (helpWaits(screen)) void storage.set(HELP, JSON.stringify([...opened(), screen])).catch(() => {});
};

/** „Dźwięk przy nowym kuponie”, on from the start. Kept on the phone, because it is the one on the counter that makes the noise. */
export const signalsOn = (): boolean => storage.get(SIGNALS) === null;
export const setSignals = (on: boolean): void => void storage.set(SIGNALS, on ? null : 'off').catch(() => {});
