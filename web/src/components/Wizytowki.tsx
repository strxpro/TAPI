import type { VenueCard } from '@tapi/api/contract';
import { VENUE_KINDS } from '@tapi/config/business';
import type { Locale } from '@tapi/api/contract';
import { barwa } from '@/lib/barwa';
import { localePath } from '@/lib/i18n';
import { longest } from '@/lib/rzeczy';
import type { CSSProperties } from 'react';
import { Okno } from './Okno';
import { Znak } from './Znak';
import w from '@/styles/wizytowki.module.css';

/** The cards of places as the app keeps them, in a fan that opens under a finger. Each one leads to its page. */
export function Wizytowki({ places, locale }: { places: readonly VenueCard[]; locale: Locale }) {
  if (!places.length) return null;
  return (
    <ul role="list" className={w.fan} data-in="">
      {places.map((place, i) => {
        const { style, ...hue } = barwa(place);
        return (
          <li key={place.id} style={{ '--n': i - (places.length - 1) / 2 } as CSSProperties}>
            <a {...hue} href={localePath(locale, `/v/${place.slug}`)} style={{ ...style, '--em': longest(place.name) } as CSSProperties}>
              <b>{place.name}</b>
              <span className={w.what}>{VENUE_KINDS[place.kind][locale]}<br />{place.address.split(',')[0]}</span>
              <span className={w.sign}><Znak venue={place} size={40} /></span>
              <span className={w.window}><Okno photo={place.cover} kind={place.kind} sizes="140px" /></span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
