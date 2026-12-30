import type { BillingRequest, Period, PlanId } from '../../api/contract';
import { PRICES } from '../../config/business';
import type { Format, T } from '../../i18n/core';
import type { copy } from './copy';

/** What stands on the invoice. `null` = this plan has no price for that period. */
export function priceOf(plan: PlanId, period: Period, proMonthGrosze: number): number | null {
  if (plan === 'base') return 0;
  if (plan === 'vip') return PRICES.vip[period];
  return period === 'year' ? PRICES.pro.year : proMonthGrosze;
}

export const priceWords = (t: T<(typeof copy)['pl']>, f: Format, grosze: number, period: Period): string =>
  t(period === 'year' ? 'perYear' : 'perMonth', { price: f.money(grosze) });

export const requestWords = (t: T<(typeof copy)['pl']>, f: Format, { priceGrosze, period }: BillingRequest): string => priceWords(t, f, priceGrosze, period);

/** The last digit of a NIP proves the other nine. */
export function goodNip(text: string): boolean {
  const nip = text.replace(/^PL/i, '').replace(/[\s-]/g, '');
  return /^\d{10}$/.test(nip) && [6, 5, 7, 2, 3, 4, 5, 6, 7].reduce((sum, weight, i) => sum + weight * Number(nip[i]), 0) % 11 === Number(nip[9]);
}
