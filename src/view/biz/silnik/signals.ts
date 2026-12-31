/** A sound and a sign for the staff when a guest has just scanned or taken a coupon, while „Dziś” is open. */
import type { BizToday, Locale } from '../../api/contract';
import { format, tOf } from '../../i18n/core';
import type { FeelName } from '../../feel/patterns';
import { guideCopy } from './guideCopy';

export interface News {
  claims: BizToday['feed'];
  scans: number;
}
/** What the second answer of `biz.today.get` has and the first one had not. `null` = nothing new, or nothing to compare with. */
export function newsOf(before: BizToday | undefined, now: BizToday): News | null {
  if (!before) return null;
  const since = before.feed[0]?.at ?? '';
  const fresh = now.feed.filter(({ at }) => at > since);
  const claims = fresh.filter(({ kind }) => kind === 'claim');
  // The feed is short: on a busy evening the counter knows better, except when the day has just turned.
  const listed = fresh.filter(({ kind }) => kind === 'tap' || kind === 'first_tap').length;
  const scans = before.date === now.date ? Math.max(0, now.taps.today - before.taps.today) : listed;
  return claims.length || scans ? { claims, scans } : null;
}
/** One sound for everything that came together. A coupon matters more: somebody is about to come to the till. */
export const feelOf = ({ claims }: News): FeelName => (claims.length ? 'punkty' : 'zatrzask');
export function newsWords({ claims, scans }: News, locale: Locale): string {
  const t = tOf(guideCopy, locale);
  const title = claims.length === 1 ? claims[0]?.title : null;
  if (claims.length) return title ? t('newCoupon', { title: format(locale).pick(title) }) : t('newCoupons', { count: claims.length });
  return scans === 1 ? t('newScan') : t('newScans', { count: scans });
}
/** `storage` of the bridge; `off` is remembered per phone, because it is the phone on the counter that makes the noise. */
export const SIGNALS_KEY = 'biz.signals';
