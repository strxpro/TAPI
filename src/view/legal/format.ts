import type { Locale } from '../api/contract';

/** 9900 → "99 zł", 9950 → "99,50 zł". */
export const zl = (grosze: number): string =>
  `${grosze % 100 === 0 ? grosze / 100 : (grosze / 100).toFixed(2).replace('.', ',')} zł`;

/** "2027-01-01" → "1 stycznia 2027" */
export const longDate = (date: string, locale: Locale): string =>
  new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
