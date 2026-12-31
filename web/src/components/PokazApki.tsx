import type { ReactNode } from 'react';
import Image from 'next/image';
import { pickText, type Locale, type VenueCard } from '@tapi/api/contract';
import { CITY, POINTS, VENUE_KINDS } from '@tapi/config/business';
import city from '@/assets/miasto.svg';
import { common } from '@/copy/common';
import { home as copy } from '@/copy/home';
import { barwa } from '@/lib/barwa';
import { menuOf, orEmpty, venueBy } from '@/lib/data';
import { money, openShort } from '@/lib/format';
import { fill } from '@/lib/i18n';
import { front } from '@/lib/stand';
import { Okno } from './Okno';
import { Pokaz } from './Pokaz';
import { Znak } from './Znak';

/** The phone one can touch, filled with places the site knows. Without a menu there is nothing to show. */
export async function PokazApki({ places, locale, title, bare }: { places: readonly VenueCard[]; locale: Locale; title?: ReactNode; bare?: boolean }) {
  const words = copy[locale].play;
  const [star] = places;
  const venue = star ? await orEmpty(venueBy(star.slug), null) : null;
  const menu = venue ? await orEmpty(menuOf(venue), []) : [];
  const dishes = menu.flatMap((section) => section.items).filter((dish) => dish.priceGrosze !== null).slice(0, 5);
  if (!star || !dishes.length) return null;
  const both = POINTS.visit + POINTS.firstVisit;
  return (
    <Pokaz
      title={title} bare={bare} points={both}
      place={{
        id: star.id, name: star.name, what: `${VENUE_KINDS[star.kind][locale]}, ${openShort(star.open, CITY.timezone, common[locale].open)}`, sign: <Znak venue={star} size={40} />,
        window: <Okno photo={star.cover} kind={star.kind} shape="okno" sizes="300px" />,
        menu: dishes.map((dish) => ({ name: pickText(dish.name, locale), price: money(dish.priceGrosze ?? 0, locale) })),
      }}
      near={places.slice(0, 4).map((place) => ({ id: place.id, name: place.name, paint: barwa(place).style, small: <Okno photo={place.cover} kind={place.kind} sizes="74px" flat /> }))}
      map={<Image src={city} alt="" unoptimized />}
      stand={<Image src={front} alt="" sizes="360px" />}
      paints={[barwa(star).style, barwa(232).style, barwa(5).style]}
      words={{ ...words, say: [words.say[0], words.say[1], fill(words.say[2], { both, visit: POINTS.visit })] }}
    />
  );
}
