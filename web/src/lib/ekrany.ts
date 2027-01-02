import 'server-only';
import type { StaticImageData } from 'next/image';
import type { Locale } from '@tapi/api/contract';
import en from '@tapi/i18n/words/en';
import it from '@tapi/i18n/words/it';
import pl from '@tapi/i18n/words/pl';

/** Pictures of the app as it is today, one for a screen and a language: scripts/ekrany.mjs takes them. */
export type EkranId = 'odkrywaj' | 'lokal' | 'mapa' | 'skanuj' | 'znajomi' | 'profil' | 'plan' | 'grupa' | 'kapsula' | 'pulpit' | 'rezerwacje' | 'odbierz' | 'oferty' | 'wizytowka';

export async function ekran(locale: Locale, id: EkranId): Promise<StaticImageData> {
  const file = (await import(`../assets/ekrany/${locale}/${id}.webp`)) as { default: StaticImageData };
  return file.default;
}

/** The screens of a guest in the order of the menu, and the place behind the window of the first one. */
export const GOSC = [
  { id: 'odkrywaj', tab: 0, hue: 37 },
  { id: 'lokal', hue: 37 },
  { id: 'mapa', tab: 1, hue: 232 },
  { id: 'skanuj', tab: 2, hue: 92 },
  { id: 'znajomi', tab: 3, hue: 293 },
  { id: 'profil', tab: 4, hue: 5 },
] as const;
/** The screens of a venue, in the order of its menu. */
export const FIRMA = [
  { id: 'pulpit', tab: 0, hue: 92 },
  { id: 'rezerwacje', tab: 1, hue: 5 },
  { id: 'odbierz', tab: 2, hue: 37 },
  { id: 'oferty', tab: 3, hue: 355 },
  { id: 'wizytowka', tab: 4, hue: 232 },
] as const;

/** The words of a menu, as the app says them. */
export const menuOf = (locale: Locale, world: 'guest' | 'biz'): string[] => Object.values({ pl, en, it }[locale]().tabs[world]);
