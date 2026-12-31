import { useMemo, useRef, useState } from 'react';
import { useQuery } from '../../api';
import type { DietTag, MenuSection } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, feel, Icon, PageHead, Screen, SearchField, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { DietKeys, dietsIn, DishRow, suits } from './Dish';
import { Named } from './Named';
import { Trouble } from './parts';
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
  const [diet, setDiet] = useState<DietTag | null>(null);
  const known = venue.data ?? knownVenue(venueId);
  useLight(entryKey, known);
  const all = menu.data ?? [];
  const count = all.reduce((sum, section) => sum + section.items.length, 0);
  const found = useMemo((): readonly MenuSection[] => {
    const wanted = plain(q.trim());
    if (!wanted) return all.filter((section) => section.items.length);
    return all.map((section) => ({ ...section, items: section.items.filter((dish) => plain(`${f.pick(dish.name)} ${f.pick(dish.note)}`).includes(wanted)) })).filter((section) => section.items.length);
  }, [all, q, f]);
  const frame = { ground: 'white' as const, onClose: () => void router.back(), scrollRef: box, left: <Named venue={known} /> };
  const room = { className: 'l-room', ...(known && barwa(known)) };

  if (menu.status === 'loading') return <div {...room}><Screen {...frame}><Wait blocks={[0.6, 1, 1, 1, 1]} /></Screen></div>;
  if (menu.status === 'error') return <div {...room}><Screen {...frame}><Trouble error={menu.error} onAgain={menu.refetch} /></Screen></div>;
  if (!count) return <div {...room}><Screen {...frame}><Empty title={t('emptyMenu')}>{t('emptyMenuText')}</Empty></Screen></div>;

  const jump = (id: string) => {
    feel('przeskok');
    const view = box.current;
    const section = view?.querySelector(`[data-section="${CSS.escape(id)}"]`);
    section?.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' });
  };
  const sections = all.filter((section) => section.items.length);
  const currency = known?.currency;
  return (
    <div {...room}>
      <Screen {...frame} scroll className="l-menu">
        <PageHead bar={false} title={t('menu')} />
        {count >= LONG ? <SearchField label={t('search')} clearLabel={w.buttons.clear} value={q} onChange={setQ} /> : null}
        {sections.length > 1 && !q ? (
          <div className="l-jumps" role="group" aria-label={t('menu')}>
            {sections.map((section) => <button key={section.id} type="button" data-press="" onClick={() => jump(section.id)}>{f.pick(section.name)}<Icon name="down" size={17} weight={2.4} /></button>)}
          </div>
        ) : null}
        <DietKeys all={dietsIn(sections)} value={diet} onChange={setDiet} />
        {found.length ? found.map((section) => (
          <section key={section.id} className="l-part" data-section={section.id}>
            <h2>{f.pick(section.name)}</h2>
            <ul className="l-dishes">{section.items.map((dish) => <DishRow key={dish.id} dish={dish} dim={!suits(dish, diet)} {...(currency && { currency })} />)}</ul>
          </section>
        )) : <Empty title={t('noDish')} next={{ name: w.buttons.clear, onPress: () => setQ('') }} />}
        <p className="l-given">{t('dishHint')} {w.legal.allergensAsk}</p>
      </Screen>
    </div>
  );
}
