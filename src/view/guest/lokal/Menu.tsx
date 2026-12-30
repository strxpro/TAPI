import { useMemo, useRef, useState } from 'react';
import { useQuery } from '../../api';
import type { MenuSection } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, feel, PageHead, Screen, SearchField, SectionHead, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { DishRow } from './Dish';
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
  const all = menu.data ?? [];
  const count = all.reduce((sum, section) => sum + section.items.length, 0);
  const found = useMemo((): readonly MenuSection[] => {
    const wanted = plain(q.trim());
    if (!wanted) return all.filter((section) => section.items.length);
    return all.map((section) => ({ ...section, items: section.items.filter((dish) => plain(`${f.pick(dish.name)} ${f.pick(dish.note)}`).includes(wanted)) })).filter((section) => section.items.length);
  }, [all, q, f]);
  const frame = { onClose: () => void router.back(), scrollRef: box, left: venue.data?.name ?? knownVenue(venueId)?.name ?? ' ' };

  if (menu.status === 'loading') return <Screen {...frame}><Wait blocks={[0.6, 1, 1, 1, 1]} /></Screen>;
  if (menu.status === 'error') return <Screen {...frame}><Trouble error={menu.error} onAgain={menu.refetch} /></Screen>;
  if (!count) return <Screen {...frame}><Empty title={t('emptyMenu')}>{t('emptyMenuText')}</Empty></Screen>;

  const jump = (id: string) => {
    feel('przeskok');
    const view = box.current;
    const section = view?.querySelector(`[data-section="${CSS.escape(id)}"]`);
    if (!view || !section) return;
    section.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' });
    // The dishes on the way had only a guessed height: once they are drawn the goal has moved.
    view.addEventListener('scrollend', () => section.scrollIntoView({ block: 'start', behavior: 'instant' }), { once: true });
  };
  const sections = all.filter((section) => section.items.length);
  return (
    <Screen {...frame} scroll>
      <PageHead bar={false} title={t('menu')} />
      {count >= LONG ? <SearchField label={t('search')} clearLabel={w.buttons.clear} value={q} onChange={setQ} /> : null}
      {sections.length > 1 && !q ? (
        <div className="k-chips" data-line="" role="group" aria-label={t('menu')}>
          {sections.map((section) => <button key={section.id} type="button" data-press="" data-tone="card" onClick={() => jump(section.id)}>{f.pick(section.name)}</button>)}
        </div>
      ) : null}
      {found.length ? found.map((section) => (
        <section key={section.id} className="v-section" data-section={section.id}>
          <SectionHead>{f.pick(section.name)}</SectionHead>
          <ul className="v-card v-dishes">{section.items.map((dish) => <DishRow key={dish.id} dish={dish} />)}</ul>
        </section>
      )) : <Empty title={t('noDish')} next={{ name: w.buttons.clear, onPress: () => setQ('') }} />}
      <p className="v-small">{w.legal.allergensAsk}</p>
    </Screen>
  );
}
