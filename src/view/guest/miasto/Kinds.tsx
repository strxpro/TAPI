/** „Na co masz ochotę?”: every kind that the town has, in fields of one size, each with its thing and how many are open now. */
import { memo } from 'react';
import type { VenueCard } from '../../api/contract';
import { feel, Icon, Kafel, Pietro } from '../../kit';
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
  const shown = groupsIn(city.venues).map((group) => {
    const here = city.venues.filter(({ kind }) => group.kinds.includes(kind));
    return { ...group, all: here.length, open: here.filter(({ open }) => open.open).length };
  });
  const name = city.session?.me?.name?.split(' ')[0];
  const all = t('places', { count: city.venues.length }).replace(/\d+/, (n) => (city.hasMore ? `${n}+` : n));
  return (
    <Pietro hue={hue} title={name ? t('wantNamed', { name }) : t('want')} full={false} id="kinds">
      <div className="od-kinds" data-odd={shown.length % 2 || undefined}>
        {shown.map(({ id, kinds, hue: colour, thing, all, open }) => (
          <div key={id}><Kafel title={t(id)} note={open ? t('open', { count: open }) : t('shut')} dim={!open} hue={colour} field="full" look="rzecz" photo={null} cut={thing} kind={kinds[0]} height={148}
            label={`${t(id)}, ${open ? t('open', { count: open }) : t('shut')}, ${t('places', { count: all })}`}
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
