/** „Na co masz ochotę?”: every kind that the town has, in fields of one size, each with its thing and how many are open now. */
import { memo } from 'react';
import type { VenueCard, VenueKind } from '../../api/contract';
import { feel, Kafel, Pietro, type Cut } from '../../kit';
import { THINGS, type ThingId } from '../../kit/samples';
import { useT } from '../../i18n/core';
import { router } from '../../shell/app';
import { NO_FILTERS, want } from '../szukaj/store';
import { Surprise } from './Surprise';
import type { City } from './data';
import { words, type Words } from './words';

interface Group { id: Words & string; kinds: readonly VenueKind[]; hue: number; thing: ThingId }
/** The order people think in: something sweet first, a bed last. */
const GROUPS: readonly Group[] = [
  { id: 'sweet', kinds: ['sweets'], hue: 354, thing: 'lody' },
  { id: 'coffee', kinds: ['cafe'], hue: 91, thing: 'kawa' },
  { id: 'food', kinds: ['restaurant'], hue: 38, thing: 'burger' },
  { id: 'night', kinds: ['bar', 'club'], hue: 291, thing: 'latarnia' },
  { id: 'shops', kinds: ['shop'], hue: 156, thing: 'ksiazki' },
  { id: 'art', kinds: ['culture'], hue: 210, thing: 'mariacki' },
  { id: 'beauty', kinds: ['beauty'], hue: 325, thing: 'hortensje' },
  { id: 'stay', kinds: ['stay'], hue: 262, thing: 'kapelusz' },
  { id: 'rest', kinds: ['other'], hue: 195, thing: 'rower' },
];
const NONE: readonly VenueCard[] = [];
const cutOf = (thing: ThingId): Cut => THINGS[thing];

export const Kinds = memo(function Kinds({ city, hue }: { city: City; hue: number }) {
  const t = useT(words);
  const shown = GROUPS.map((group) => {
    const here = city.venues.filter(({ kind }) => group.kinds.includes(kind));
    return { ...group, all: here.length, open: here.filter(({ open }) => open.open).length };
  }).filter(({ all }) => all > 0);
  return (
    <Pietro hue={hue} title={t('want')} full={false} id="kinds">
      <div className="od-kinds" data-odd={shown.length % 2 || undefined}>
        {shown.map(({ id, kinds, hue: colour, thing, all, open }) => (
          <div key={id}><Kafel title={t(id as 'sweet')} note={open ? t('open', { count: open }) : t('shut')} dim={!open} hue={colour} field="full" look="rzecz" photo={null} cut={cutOf(thing)} kind={kinds[0]} height={148}
            label={`${t(id as 'sweet')}, ${open ? t('open', { count: open }) : t('shut')}, ${t('places', { count: all })}`}
            onPress={() => {
              feel('wybor');
              want({ ...NO_FILTERS, q: '', kinds });
              router.push('guest.places');
            }} /></div>
        ))}
      </div>
      <Surprise venues={city.venues} beside={NONE} near={city.at ?? undefined} active={city.active} />
    </Pietro>
  );
});
