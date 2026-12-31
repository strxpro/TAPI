import { useMemo, useState } from 'react';
import { useQuery } from '../../api';
import type { VenueDetail } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, feel, IconButton, Wait } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';
import { Dishes } from './Dish';
import { menuCopy } from './menu-copy';
import { DishSheet, type Chosen } from './menu-more';
import { Trouble } from './parts';

/** So many dishes stand on the page of the venue. A menu only a little longer is shown whole. */
const TASTE = 5;
const WHOLE = 7;

/** A taste of the menu: the dishes with photographs first, the search, and the door to the whole of it. */
export function MenuPart({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const m = useT(menuCopy);
  const menu = useQuery('venues.menu', { venueId: venue.id });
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
        <h2>{t('menu')}</h2>
        {all.length ? <IconButton icon="search" look="soft" label={m('find')} onPress={(press) => { feel('dotyk'); router.push('guest.menu', { venueId: venue.id, find: true }, press); }} /> : null}
      </div>
      {menu.status === 'error' ? <Trouble error={menu.error} onAgain={menu.refetch} what="thing" /> : menu.status === 'loading' ? <Wait blocks={[1.4, 1, 1]} /> : (
        <>
          <Dishes dishes={shown} place={venue} onOpen={(dish, section) => setChosen({ dish, section })} />
          {all.length > shown.length ? <Button look="soft" arrow onPress={(press) => router.push('guest.menu', { venueId: venue.id }, press)}>{m('whole', { count: all.length })}</Button> : null}
        </>
      )}
      <DishSheet venue={venue} chosen={chosen} onClose={() => setChosen(null)} />
    </section>
  );
}
