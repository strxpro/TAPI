/** The whole menu of a venue, in its colour: a search, filters, sections, and dishes one wants to look at. */
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useQuery } from '../../api';
import type { L10n, MenuItem } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, IconButton, Nazwa, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { useDishes } from './album';
import { Dishes, NearContext, usePrice, type Place } from './Dish';
import type { Shown } from './Head';
import { InFrame } from './InFrame';
import { Still } from './menu-art';
import { menuCopy } from './menu-copy';
import { Filter } from './menu-filter';
import { useGlide } from './menu-glide';
import { DishSheet, type Chosen } from './menu-more';
import { Tools, type Tag } from './menu-tools';
import { ANY, dishesOf, howMany, leftOf, offerOf, type Want } from './menu-want';
import { Named } from './Named';
import { capital, menuWord, onlyPart, Trouble } from './parts';
import './lokal.css';

export default function Menu({ params, entryKey }: ScreenProps<'guest.menu'>) {
  const { venueId } = params;
  const w = glossary[useLocale()];
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const venue = useQuery('venues.get', { venueId });
  const menu = useDishes(venueId);
  const known: Shown | null = venue.data ?? knownVenue(venueId);
  useLight(entryKey, known);
  const count = menu.data ? dishesOf(menu.data).length : 0;
  return (
    <div className="l-room" {...(known && barwa(known))}>
      <Screen
        scroll nav ground="full" scrollRef={box} className="m-screen"
        left={<><IconButton icon="back" look="glass" label={w.buttons.back} onPress={() => void router.back()} /><Named venue={known} /></>}
      >
        {menu.status === 'loading' || !known ? (venue.status === 'error' && !known ? <Trouble error={venue.error} onAgain={venue.refetch} /> : <Wait blocks={[0.8, 1.6, 1, 1, 1]} />)
          : menu.status === 'error' ? <Trouble error={menu.error} onAgain={menu.refetch} />
            : count ? <Whole view={box} venue={known} menu={menu.data} find={params.find ?? false} /> : <NoMenu venue={known} />}
      </Screen>
    </div>
  );
}

/** No menu was given: said honestly, with the quickest way to learn it. */
export function NoMenu({ venue }: { venue: Shown }) {
  const m = useT(menuCopy);
  const site = venue.links?.website;
  const number = venue.phone;
  return (
    <div className="m-none">
      <Still name="plate" of="pusty" />
      <Nazwa as="h1" max={46} lines={3}>{m('empty')}</Nazwa>
      <p>{m('emptyText')}</p>
      {number || site ? (
        <div className="l-do">
          {number ? <Button icon="phone" onPress={() => { feel('dotyk'); void phone.phone(number).catch(() => {}); }}>{m('call')}</Button> : null}
          {site ? <Button look={number ? 'line' : 'main'} icon="globe" onPress={() => { feel('dotyk'); void phone.url(site).catch(() => {}); }}>{m('site')}</Button> : null}
        </div>
      ) : <Button icon="back" onPress={() => void router.back()}>{m('toVenue')}</Button>}
    </div>
  );
}

function Whole({ view, venue, menu, find }: { view: RefObject<HTMLDivElement | null>; venue: Shown; menu: Parameters<typeof leftOf>[0]; find: boolean }) {
  const t = useT(copy);
  const m = useT(menuCopy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const place: Place = venue;
  const price = usePrice(place);
  const [query, setQuery] = useState('');
  const [want, setWant] = useState<Want>(ANY);
  const [filtering, setFiltering] = useState(false);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const ghosts = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const all = useMemo(() => dishesOf(menu), [menu]);
  const offer = useMemo(() => offerOf(all), [all]);
  const left = useMemo(() => leftOf(menu, want, query, f.pick), [menu, want, query, f]);
  const countOf = useCallback((next: Want) => leftOf(menu, next, query, f.pick).count, [menu, query, f]);
  const glide = useGlide(view, ghosts, left);
  /** Whatever they ask for, the answer begins right under the row. */
  const answer = (change: () => void) => {
    glide();
    const top = list.current;
    const box = view.current;
    if (top && box) box.scrollTop = Math.min(box.scrollTop, Math.max(0, box.scrollTop + top.getBoundingClientRect().top - (top.previousElementSibling?.getBoundingClientRect().bottom ?? 0)));
    change();
  };
  const latest = useRef(answer);
  latest.current = answer;
  const onQuery = useCallback((next: string) => latest.current(() => setQuery(next)), []);
  const wish = (next: Want) => answer(() => setWant(next));

  const near = useNear(view);
  const open = useCallback((dish: MenuItem, section: L10n) => setChosen({ dish, section }), []);
  const tags: Tag[] = [
    ...want.diets.map((diet) => ({ id: diet, name: m(`diet_${diet}`), onDrop: () => wish({ ...want, diets: want.diets.filter((one) => one !== diet) }) })),
    ...(want.upTo === null ? [] : [{ id: 'price', name: m('upTo', { price: price(want.upTo) }), onDrop: () => wish({ ...want, upTo: null }) }]),
    ...(want.photo ? [{ id: 'photo', name: m('photo'), onDrop: () => wish({ ...want, photo: false }) }] : []),
    ...(want.here ? [{ id: 'here', name: m('here'), onDrop: () => wish({ ...want, here: false }) }] : []),
    ...(want.cheap ? [{ id: 'cheap', name: m('cheap'), onDrop: () => wish({ ...want, cheap: false }) }] : []),
  ];
  const useful = offer.diets.length > 0 || offer.prices.length > 1 || offer.photo || offer.here;
  const note = venue.listing?.menuNote;
  const site = venue.links?.website;
  return (
    <>
      <div className="m-hero">
        <Nazwa as="h1" max={104} lines={1}>{t(menuWord(venue))}</Nazwa>
        <span><InFrame photo={venue.cover} kind={venue.kind} corner={26} /></span>
      </div>
      <Tools view={view} sections={left.groups.flatMap(({ id, name }) => (name ? [{ id, name }] : []))} query={query} onQuery={onQuery} find={find} chosen={useful ? howMany(want) : null} onFilter={() => { feel('dotyk'); setFiltering(true); }} tags={tags} />
      <div ref={list} className="m-list" aria-live="off">
        <span className="k-sr" role="status">{query || howMany(want) ? m('found', { count: left.count }) : ''}</span>
        <NearContext value={near}>
          {left.groups.map((group) => (
            <section key={group.id} data-section={group.id} {...(group.name ? { 'aria-label': f.pick(group.name) } : { 'aria-label': m('cheap') })}>
              {group.name ? <h2 data-glide={`h-${group.id}`}>{f.pick(group.name)}</h2> : null}
              <Dishes dishes={group.dishes} place={place} hits={left.hits} onOpen={open} />
            </section>
          ))}
        </NearContext>
        {left.count ? null : (
          <div className="m-none" data-glide="none">
            <Still name="plate" of="pusty" />
            <h2>{m('nothing')}</h2>
            <p>{m('nothingText')}</p>
            <Button onPress={() => { feel('cofnij'); answer(() => { setWant(ANY); setQuery(''); }); }}>{m('all')}</Button>
          </div>
        )}
        {left.count ? <p className="m-foot">{note ? `${capital(f.pick(note))}. `.replace('..', '.') : ''}{all.some(({ photo }) => !photo) ? `${m('drawings')} ` : ''}{w.legal.allergensAsk}</p> : null}
        {left.count && onlyPart(venue) && menuWord(venue) === 'menu' ? (
          <div className="m-rest">
            <p>{m(site ? 'partText' : 'partCall')}</p>
            {site ? <Button look="soft" icon="globe" onPress={() => { feel('dotyk'); void phone.url(site).catch(() => {}); }}>{m('wholeSite')}</Button> : null}
          </div>
        ) : null}
      </div>
      <div ref={ghosts} className="m-ghosts" aria-hidden="true" />
      <Filter open={filtering} offer={offer} dishes={all} want={want} hue={venue} price={price} countOf={countOf} onDone={(next) => { setFiltering(false); if (next !== want) wish(next); }} />
      <DishSheet venue={venue} chosen={chosen} onClose={() => setChosen(null)} />
    </>
  );
}

/** One observer for the whole menu. */
function useNear(view: RefObject<HTMLDivElement | null>) {
  const watcher = useRef<{ see: IntersectionObserver; tell: Map<Element, () => void> } | null>(null);
  useEffect(() => () => { watcher.current?.see.disconnect(); watcher.current = null; }, []);
  return useCallback((el: Element, seen: () => void) => {
    const own = (watcher.current ??= (() => {
      const tell = new Map<Element, () => void>();
      const see: IntersectionObserver = new IntersectionObserver((entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          tell.get(target)?.();
          tell.delete(target);
          see.unobserve(target);
        }
      }, { root: view.current, rootMargin: '420px 0px' });
      return { see, tell };
    })());
    own.tell.set(el, seen);
    own.see.observe(el);
    return () => { own.tell.delete(el); own.see.unobserve(el); };
  }, [view]);
}
