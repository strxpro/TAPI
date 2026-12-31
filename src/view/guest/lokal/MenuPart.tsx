import { useMemo, useState } from 'react';
import { useQuery } from '../../api';
import type { DietTag, VenueDetail } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Wait } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';
import { DietKeys, dietsIn, DishRow, suits } from './Dish';
import { Trouble } from './parts';

/** So many dishes stand on the page of the venue; a longer menu has its own screen with a search. */
const WHOLE = 8;

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export function MenuPart({ venue }: { venue: VenueDetail }) {
  const t = useT(copy);
  const f = useFormat();
  const menu = useQuery('venues.menu', { venueId: venue.id });
  const [diet, setDiet] = useState<DietTag | null>(null);
  const all = useMemo(() => (menu.data ?? []).filter((section) => section.items.length), [menu.data]);
  const count = all.reduce((sum, { items }) => sum + items.length, 0);
  let room = WHOLE;
  const shown = all.map((section) => {
    const items = section.items.slice(0, Math.max(0, room));
    room -= items.length;
    return { ...section, items };
  }).filter((section) => section.items.length);
  if (menu.status === 'ready' && !count) return null;
  return (
    <section className="l-part" data-part="menu">
      <h2>{t('menu')}</h2>
      {menu.status === 'error' ? <Trouble error={menu.error} onAgain={menu.refetch} what="thing" /> : menu.status === 'loading' ? <Wait blocks={[0.6, 0.6, 0.6]} /> : (
        <>
          <DietKeys all={dietsIn(all)} value={diet} onChange={setDiet} />
          {shown.map((section) => (
            <div key={section.id}>
              <h3>{f.pick(section.name)}</h3>
              <ul className="l-dishes">{section.items.map((dish) => <DishRow key={dish.id} dish={dish} dim={!suits(dish, diet)} {...(venue.currency && { currency: venue.currency })} />)}</ul>
            </div>
          ))}
          <p className="l-given">{venue.listing?.menuNote ? capital(f.pick(venue.listing.menuNote)) : t('dishHint')}</p>
          {count > WHOLE ? <Button look="soft" arrow onPress={(press) => router.push('guest.menu', { venueId: venue.id }, press)}>{t('wholeMenu', { count })}</Button> : null}
        </>
      )}
    </section>
  );
}
