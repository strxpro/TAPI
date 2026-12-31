import { useMemo, useState } from 'react';
import type { VenueDetail, VenueKind } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, feel, IconButton, pressOf, Wait } from '../../kit';
import { router } from '../../shell/app';
import { useDishes } from './album';
import { copy } from './copy';
import { Dishes } from './Dish';
import { Still } from './menu-art';
import { menuCopy } from './menu-copy';
import { DishSheet, type Chosen } from './menu-more';
import { menuWord, onlyPart, Trouble } from './parts';

/** So many dishes stand on the page of the venue. A menu only a little longer is shown whole. */
const TASTE = 5;
const WHOLE = 7;

const EATS = new Set<VenueKind>(['restaurant', 'cafe', 'sweets', 'bar']);
/** Is there anything to say about the menu here? A place to eat without one says so; a page that is only being made does not. */
export const hasMenuPart = ({ hasMenu, kind, preview }: Pick<VenueDetail, 'hasMenu' | 'kind' | 'preview'>): boolean => hasMenu || (EATS.has(kind) && !preview);

/** A taste of the menu: the dishes with photographs first, the search, and the door to the whole of it. */
export function MenuPart({ venue }: { venue: VenueDetail }) {
  return venue.hasMenu ? <Taste venue={venue} /> : <None venue={venue} />;
}

function None({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const m = useT(menuCopy);
  return (
    <section className="l-part m-part" data-part="menu">
      <h2>{t(menuWord(venue))}</h2>
      <button type="button" className="m-dish" data-press="" data-wide="" onClick={(event) => { feel('dotyk'); router.push('guest.menu', { venueId: venue.id }, pressOf(event, event.currentTarget)); }}>
        <span className="m-words"><b>{m('empty')}</b><small>{m('emptyText')}</small></span>
        <span className="m-pic"><Still name="plate" of={venue.id} /></span>
      </button>
    </section>
  );
}

function Taste({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const m = useT(menuCopy);
  const menu = useDishes(venue.id);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const all = useMemo(() => (menu.data ?? []).flatMap(({ name, items }) => items.map((dish) => ({ dish, section: name }))), [menu.data]);
  const shown = useMemo(() => {
    if (all.length <= WHOLE) return all;
    const here = all.filter(({ dish }) => dish.available);
    return [...here.filter(({ dish }) => dish.photo), ...here.filter(({ dish }) => !dish.photo)].slice(0, TASTE);
  }, [all]);
  if (menu.status === 'ready' && !all.length) return null;
  return (
    <section className="l-part m-part" data-part="menu">
      <div className="m-part-head">
        <h2>{t(menuWord(venue))}</h2>
        {all.length ? <IconButton icon="search" look="soft" label={m('find')} onPress={(press) => { feel('dotyk'); router.push('guest.menu', { venueId: venue.id, find: true }, press); }} /> : null}
      </div>
      {menu.status === 'error' ? <Trouble error={menu.error} onAgain={menu.refetch} what="thing" /> : menu.status === 'loading' ? <Wait blocks={[1.4, 1, 1]} /> : (
        <>
          <Dishes dishes={shown} place={venue} onOpen={(dish, section) => setChosen({ dish, section })} />
          {all.length > shown.length ? <Button look="soft" arrow onPress={(press) => router.push('guest.menu', { venueId: venue.id }, press)}>{menuWord(venue) === 'menu' ? m(onlyPart(venue) ? 'part' : 'whole', { count: all.length }) : m('everything', { count: all.length })}</Button> : null}
        </>
      )}
      <DishSheet venue={venue} chosen={chosen} onClose={() => setChosen(null)} />
    </section>
  );
}
