import { useMemo, useRef, useState } from 'react';
import { useQuery } from '../../api';
import type { MenuItem, MenuSection } from '../../api/contract';
import { ALLERGENS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, Field, feel, Pair, Photo, Screen, Text, toneFor, Wait, Word } from '../../kit';
import { calm } from '../../motion';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { capital, Trouble } from './parts';
import './lokal.css';

/** From this many dishes a search is quicker than scrolling. */
const LONG = 16;
const plain = (text: string) => text.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');

export default function Menu({ params, entryKey }: ScreenProps<'guest.menu'>) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { venueId } = params;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const venue = useQuery('venues.get', { venueId });
  const menu = useQuery('venues.menu', { venueId });
  const [q, setQ] = useState('');
  const all = menu.data ?? [];
  const count = all.reduce((sum, section) => sum + section.items.length, 0);
  const found = useMemo((): readonly MenuSection[] => {
    const wanted = plain(q.trim());
    if (!wanted) return all.filter((section) => section.items.length);
    return all.map((section) => ({ ...section, items: section.items.filter((dish) => plain(`${f.pick(dish.name)} ${f.pick(dish.note)}`).includes(wanted)) })).filter((section) => section.items.length);
  }, [all, q, f]);
  const frame = { tone: toneFor(venueId), onClose: () => void router.back(), scrollRef: box, left: venue.data?.name ?? knownVenue(venueId)?.name ?? ' ' };

  if (menu.status === 'loading') return <Screen {...frame}><Wait blocks={[0.6, 1, 1, 1, 1]} tone="tint" /></Screen>;
  if (menu.status === 'error') return <Screen {...frame}><Trouble error={menu.error} onAgain={menu.refetch} tone="tint" /></Screen>;
  if (!count) return <Screen {...frame}><Empty tone="tint" title={t('emptyMenu')}>{t('emptyMenuText')}</Empty></Screen>;

  const jump = (id: string) => {
    feel('przeskok');
    box.current?.querySelector(`[data-section="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' });
  };
  const sections = all.filter((section) => section.items.length);
  return (
    <Screen
      {...frame} scroll
      {...(sections.length > 1 && !q && {
        footer: (
          <div className="k-chips" data-line="" role="group" aria-label={t('menu')}>
            {sections.map((section) => <button key={section.id} type="button" data-press="" data-tone="tint" onClick={() => jump(section.id)}>{f.pick(section.name)}</button>)}
          </div>
        ),
      })}
    >
      {count >= LONG ? <div className="v-menu-search"><Field tone="tint" label={t('search')} type="search" enterKeyHint="search" value={q} onChange={setQ} /></div> : null}
      {found.length ? found.map((section, i) => (
        <section key={section.id} className="v-section" data-section={section.id}>
          <h2><Word height={58} maxSize={74} valign="middle" {...(i === 0 && { heading: 1 as const })}>{f.pick(section.name)}</Word></h2>
          <ul className="v-dishes">{section.items.map((dish) => <Dish key={dish.id} dish={dish} />)}</ul>
        </section>
      )) : <Empty height={300} tone="tint" title={t('noDish')} next={{ name: w.buttons.clear, onPress: () => setQ('') }} />}
      <div className="v-quiet" style={{ paddingTop: 18, paddingBottom: 18 }}><Text read>{w.legal.allergensAsk}</Text></div>
    </Screen>
  );
}

function Dish({ dish }: { dish: MenuItem }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const price = dish.priceGrosze === null ? null : f.money(dish.priceGrosze);
  const note = f.pick(dish.note);
  const list = dish.allergens;
  // "Vegan" already says "vegetarian".
  const diet = dish.diet.filter((one) => !(one === 'vegetarian' && dish.diet.includes('vegan'))).map((one) => t(one));
  const allergens = list === null ? w.legal.allergensUnknown : list.length ? t('contains', { list: list.map((one) => f.pick(ALLERGENS[one])).join(', ') }) : t('noAllergens');
  return (
    <li className="v-dish" data-out={dish.available ? undefined : ''}>
      <div>
        <Pair kind="sub"><span>{f.pick(dish.name)}</span><span>{dish.available ? price : t('soldOut')}</span></Pair>
        {dish.discount ? <Text kind="note">{t('discount', { regular: f.money(dish.discount.regularGrosze), lowest: f.money(dish.discount.lowest30Grosze) })}</Text> : null}
        {note ? <Text kind="small">{note}</Text> : null}
        <Text kind="note" style={{ opacity: 0.86 }}>{[diet.length ? `${capital(diet.join(', '))}.` : '', allergens].filter(Boolean).join(' ')}</Text>
      </div>
      {dish.photo ? <Photo photo={dish.photo} size={84} radius={22} /> : null}
    </li>
  );
}
