/** The town everybody starts in. Apart from the list, so that nobody reads eight thousand towns to see it. */
import { COUNTRIES, TOWN } from '../../config/business';
import type { Currency, Town, TownRef } from '../contract';

/** The same as in the list: `towns.test.ts` compares them. */
export const FIRST_TOWN: Town = {
  id: TOWN.first,
  name: { pl: 'Kraków', en: 'Kraków', it: 'Cracovia' },
  country: 'PL',
  region: { pl: 'małopolskie', en: 'Lesser Poland', it: 'Piccola Polonia' },
  lat: 50.06,
  lng: 19.94,
  timezone: COUNTRIES.PL.timezone,
  people: 720_000,
};

export const townRef = ({ id, name, country }: TownRef): TownRef => ({ id, name, country });
export const currencyIn = (town: Pick<TownRef, 'country'> | null | undefined): Currency => COUNTRIES[town?.country ?? FIRST_TOWN.country].currency;
