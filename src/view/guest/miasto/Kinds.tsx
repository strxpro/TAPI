/** „Na co masz ochotę?”: every kind that the town has, in fields of one size, each with its thing and how many are open now. */
import { memo } from 'react';
import type { VenueCard } from '../../api/contract';
import { feel, Icon, Kafel, Pietro } from '../../kit';
import { TOWN } from '../../config/business';
import { cutOf } from '../../kit/okno/picture';
import { useT } from '../../i18n/core';
import { router } from '../../shell/app';
import { NO_FILTERS, want } from '../szukaj/store';
import { groupsIn } from './groups';
import { Surprise } from './Surprise';
import type { City } from './data';
import { words } from './words';

const NONE: readonly VenueCard[] = [];

export const Kinds = memo(function Kinds({ city, hue }: { city: City; hue: number }) {
  const t = useT(words);
  // A tile invites, and nobody is invited for wine: such a shop alone makes no tile. It is on the list of all places and on the map.
  const shown = groupsIn(city.venues.filter(({ alcohol }) => !alcohol)).map((group) => {
    const here = city.venues.filter(({ kind }) => group.kinds.includes(kind));
    const open = here.filter((venue) => venue.open.open).length;
    // The church in Kraków stands in Kraków. Elsewhere culture is what the place there shows.
    const theirs = group.id === 'art' && city.town.id !== TOWN.first ? here.flatMap(({ cover }) => cover ?? []) : [];
    const own = theirs.map(cutOf).find(Boolean);
    const note = open ? t('open', { count: open }) : here.some((venue) => !venue.open.open && (venue.open.why === 'no_hours' || venue.open.why === 'holiday')) ? t('places', { count: here.length }) : t('shut');
    return { ...group, thing: own ?? (theirs.length ? null : group.thing), photo: own ? null : (theirs[0] ?? null), all: here.length, open, note, dim: note === t('shut') };
  });
  const name = city.session?.me?.name?.split(' ')[0];
  const all = t('places', { count: city.venues.length }).replace(/\d+/, (n) => (city.hasMore ? `${n}+` : n));
  return (
    <Pietro hue={hue} title={name ? t('wantNamed', { name }) : t('want')} full={false} id="kinds">
      <div className="od-kinds" data-odd={shown.length % 2 || undefined}>
        {shown.map(({ id, kinds, hue: colour, thing, photo, all, open, note, dim }) => (
          <div key={id}><Kafel title={t(id)} note={note} dim={dim} hue={colour} field="full" look={photo ? 'okno' : 'rzecz'} photo={photo} cut={thing ?? undefined} kind={kinds[0]} height={148}
            label={[t(id), note, open ? t('places', { count: all }) : null].filter(Boolean).join(', ')}
            onPress={() => {
              feel('wybor');
              want({ ...NO_FILTERS, q: '', kinds });
              router.push('guest.places');
            }} /></div>
        ))}
      </div>
      <button type="button" className="od-all" data-press="" onClick={() => { feel('wybor'); want({ ...NO_FILTERS, q: '' }); router.push('guest.places'); }}><b>{t('allPlaces')}</b><span>{all}</span><Icon name="next" size={18} weight={2.6} /></button>
      <Surprise venues={city.venues} beside={NONE} near={city.at ?? undefined} active={city.active} />
    </Pietro>
  );
});
