import type { Locale, VenueCard } from '@tapi/api/contract';
import { CITY, VENUE_KINDS } from '@tapi/config/business';
import { toneFor } from '@tapi/theme/tokens';
import { common } from '@/copy/common';
import { openShort } from '@/lib/format';
import { localePath } from '@/lib/i18n';
import type { Shape } from '@/lib/squeeze';
import p from '@/styles/place.module.css';
import { Picture } from './Picture';
import type { Tile } from './Squeeze';
import { Word } from './Word';

const SHAPES: Partial<Record<VenueCard['kind'], Shape>> = { shop: 'round', sweets: 'arch' };

/** One place, one pair of colours, one shape. The name is its picture. */
export function placeTile(venue: VenueCard, locale: Locale, first = false): Tile {
  const long = venue.name.length > 12;
  return {
    key: venue.id,
    tone: toneFor(venue.id),
    shape: long ? 'soft' : SHAPES[venue.kind] ?? 'soft',
    href: localePath(locale, `/v/${venue.slug}`),
    morph: `v-${venue.slug}`,
    body: (
      <span className={p.place}>
        <span className={p.name}><Word ratio={long ? 2.45 : 2.4} wide={long ? 2.5 : 2.3}>{venue.name}</Word></span>
        <span className={p.low}>
          <span className={p.facts}>
            <span data-ad={venue.sponsored ? '' : undefined}>{VENUE_KINDS[venue.kind][locale]}{venue.sponsored && ` · ${common[locale].sponsored}`}</span>
            <span>{openShort(venue.open, CITY.timezone, common[locale].open)}</span>
          </span>
          {venue.cover && <span className={p.photo}><span data-steady=""><Picture photo={venue.cover} alt="" sizes="(min-width: 48rem) 24rem, 48vw" first={first} /></span></span>}
        </span>
      </span>
    ),
  };
}
