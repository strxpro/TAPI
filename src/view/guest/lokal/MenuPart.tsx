import { useMemo, useState } from 'react';
import type { VenueDetail, VenueKind } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, feel, IconButton, pressOf, Wait } from '../../kit';
import { router } from '../../shell/app';
import { useDishes } from './album';
import { copy } from './copy';
import { Floor } from './Floor';
import { Still } from './menu-art';
import { menuCopy } from './menu-copy';
import { DishSheet, type Chosen } from './menu-more';
import { menuWord, onlyPart, Trouble } from './parts';
import { plakatCopy } from './plakat-copy';
import { Spin } from './Spin';

/** So many dishes stand on the turning table. A menu only a little longer is there whole. */
const TASTE = 12;
const WHOLE = 16;

const EATS = new Set<VenueKind>(['restaurant', 'cafe', 'sweets', 'bar']);
/** Is there anything to say about the menu here? A place to eat without one says so; a page that is only being made does not. */
export const hasMenuPart = ({ hasMenu, kind, preview }: Pick<VenueDetail, 'hasMenu' | 'kind' | 'preview'>): boolean => hasMenu || (EATS.has(kind) && !preview);

/** A taste of the menu under the awning: the dishes with photographs first, the search, and the door to the whole of it. */
export function MenuPart({ venue }: { venue: VenueDetail }) {
  return venue.hasMenu ? <Taste venue={venue} /> : <None venue={venue} />;
}

function None({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const m = useT(menuCopy);
  return (
    <Floor part="menu" edge="torn" paint="soft">
      <h2>{t(menuWord(venue))}</h2>
      <button type="button" className="l-nomenu" data-press="" onClick={(event) => { feel('dotyk'); router.push('guest.menu', { venueId: venue.id }, pressOf(event, event.currentTarget)); }}>
        <span><b>{m('empty')}</b><small>{m('emptyText')}</small></span>
        <Still name="plate" of={venue.id} />
      </button>
    </Floor>
  );
}

/** One of every section in turn, so the table does not carry twelve pizzas: photographs first, then what the card begins with. */
function taste(all: readonly Chosen[]): Chosen[] {
  const rows = new Map<unknown, Chosen[]>();
  for (const one of all) rows.set(one.section, [...(rows.get(one.section) ?? []), one]);
  const turns: Chosen[] = [];
  for (let i = 0; turns.length < all.length; i++) for (const row of rows.values()) if (row[i]) turns.push(row[i]!);
  return [...turns.filter(({ dish }) => dish.photo), ...turns.filter(({ dish }) => !dish.photo)].slice(0, TASTE);
}

function Taste({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const m = useT(menuCopy);
  const p = useT(plakatCopy);
  const menu = useDishes(venue.id);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const all = useMemo(() => (menu.data ?? []).flatMap(({ name, items }) => items.map((dish) => ({ dish, section: name }))), [menu.data]);
  const shown = useMemo(() => (all.length <= WHOLE ? all : taste(all.filter(({ dish }) => dish.available))), [all]);
  if (menu.status === 'ready' && !all.length) return null;
  return (
    <Floor part="menu" edge="none" paint="soft" className="l-under-awning">
      <Awning />
      <div className="m-part-head">
        <h2>{t(menuWord(venue))}</h2>
        {all.length ? <IconButton icon="search" look="paper" label={m('find')} onPress={(press) => { feel('dotyk'); router.push('guest.menu', { venueId: venue.id, find: true }, press); }} /> : null}
      </div>
      {menu.status === 'error' ? <Trouble error={menu.error} onAgain={menu.refetch} what="thing" /> : menu.status === 'loading' ? <Wait blocks={[1.4]} /> : (
        <>
          <Spin dishes={shown} place={venue} label={p('wheel')} onOpen={setChosen} />
          {all.length > 1 ? <Button look="main" arrow onPress={(press) => router.push('guest.menu', { venueId: venue.id }, press)}>{menuWord(venue) === 'menu' ? m(onlyPart(venue) ? 'part' : 'whole', { count: all.length }) : m('everything', { count: all.length })}</Button> : null}
        </>
      )}
      <DishSheet venue={venue} chosen={chosen} onClose={() => setChosen(null)} />
    </Floor>
  );
}

const STRIPES = 9;
/** The awning over the table: stripes in the colour of the place, each rounded at its end. */
const Awning = () => (
  <svg className="l-awning" viewBox={`0 0 ${STRIPES * 40} 46`} preserveAspectRatio="none" aria-hidden="true">
    {Array.from({ length: STRIPES }, (_, i) => <path key={i} data-odd={i % 2 || undefined} d={`M${i * 40} 0h40v26a20 20 0 0 1-40 0z`} />)}
  </svg>
);
