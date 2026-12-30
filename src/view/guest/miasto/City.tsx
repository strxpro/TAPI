import { useEffect, useMemo, useRef, useState } from 'react';
import { data as client, useProblem, useQuery, usePages, useSession } from '../../api';
import type { EventCard, StoryRing, VenueCard } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { Block, Empty, feel, Line, Offline, Problem, say, Screen, Text, toneFor, Wait, Word, type Tone } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { CITY } from '../../config/business';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Handfuls, type Handful, type HandfulsHandle } from './Handfuls';
import { useMinute } from './hours';
import { rememberVenues } from './known';
import { findMe, forgetMe, useNear } from './near';
import { shutAdsLast } from './order';
import { EventBlock, eventTone, PlaceHandful, StoryBlock, stripsOf } from './Places';
import { isSeen, useSeen } from './seen';
import { Surprise } from './Surprise';
import './miasto.css';

const EACH = 3;
/** Farther from the middle than this is another town. */
const FAR_M = 40_000;

/**
 * Threes in the order of the list. Two places of one colour side by side would read as one block, so the next
 * place of another colour goes first when it is in the same state (open or not) and at most three places behind.
 */
function handfulsOf(venues: readonly VenueCard[]): VenueCard[][] {
  const left = [...venues];
  const all: VenueCard[][] = [];
  while (left.length) {
    const hand: VenueCard[] = [];
    while (hand.length < EACH && left.length) {
      const tones = hand.map((venue) => toneFor(venue.id));
      const at = left.slice(0, 4).findIndex((venue) => venue.open.open === left[0]?.open.open && !tones.includes(toneFor(venue.id)));
      hand.push(...left.splice(Math.max(0, at), 1));
    }
    all.push(hand);
  }
  return all;
}

function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6_371_000;
}

export default function City({ active }: ScreenProps<'guest.city'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const now = useMinute(active);
  const near = useNear();
  const at = near.status === 'on' ? near.at : undefined;
  const flags = useSession()?.flags;
  const poll = { pollMs: active ? 60_000 : (false as const), keepPrevious: true };
  const venues = usePages('venues.list', { ...(at && { near: at }) }, poll);
  const events = useQuery('events.list', { limit: 5, ...(at && { near: at }) }, poll);
  const stories = useQuery('stories.list', { ...(at && { near: at }) }, poll);
  const problem = useProblem(venues.error);
  const seen = useSeen();
  const pager = useRef<HandfulsHandle>(null);
  const [index, setIndex] = useState(0);
  const [rolling, setRolling] = useState(false);

  useEffect(() => router.onReselect((tab) => {
    if (tab !== 'guest.city') return;
    setRolling(false);
    pager.current?.go(0);
  }), []);

  // One more turn of the wall: the next page is read before anybody gets there.
  const { hasMore, loadMore } = venues;
  const count = venues.data?.items.length ?? 0;
  useEffect(() => {
    if (hasMore && (index + 2) * EACH >= count) void loadMore();
  }, [index, count, hasMore, loadMore]);

  const happening = events.data?.items.filter((one) => !one.cancelled) ?? [];
  const event: EventCard | undefined = happening[0];
  const others = happening.length > 1;
  const rings: readonly StoryRing[] = flags?.stories === false ? [] : stories.data ?? [];
  const ring = rings.find((one) => !isSeen(one, seen)) ?? rings[0];
  const planner = flags?.planner !== false;

  const list = venues.data?.items;
  useEffect(() => { if (list) rememberVenues(list); }, [list]);
  const handfuls = useMemo<Handful[]>(() => {
    if (!list?.length) return [];
    const hands = handfulsOf(shutAdsLast(list));
    const pages = hands.map((hand, way): Handful => ({
      key: `hand-${way}`,
      strips: stripsOf(hand, way),
      render: (on) => {
        const roll = rolling && on;
        return (
          <PlaceHandful
            venues={hand}
            way={way}
            rolling={roll}
            dunno={<Surprise venues={list} beside={hand} near={at} active={active && on} rolling={roll} onRolling={setRolling} grow={way % 3 ? 1 : 0.92} />}
          />
        );
      },
    }));
    // What goes on in the city stands once, between the first places and the rest.
    if (event || ring || planner) {
      const plan: Tone = 'active';
      const small: Tone[] = [...(ring ? [toneFor(ring.venue.id)] : []), ...(planner ? [plan] : [])];
      pages.splice(1, 0, {
        key: 'today',
        strips: [...(event ? [[eventTone(event)]] : []), ...(small.length ? [small] : [])],
        render: () => (
          <>
            {event ? <EventBlock event={event} now={now} /> : null}
            {others ? (
              <Block grow={0.34} pad="12px 20px" morph="events" onPress={(press) => router.push('guest.events', {}, press)}>
                <Word align="middle" valign="middle" lines={1}>{t('events')}</Word>
              </Block>
            ) : null}
            {small.length ? (
              <Line grow={0.92}>
                {ring ? <StoryBlock ring={ring} seen={isSeen(ring, seen)} /> : null}
                {planner ? (
                  <Block tone={plan} shape="arch" morph="planner" pad="26px 20px 34px" onPress={(press) => router.push('guest.planner', {}, press)}>
                    <Word align="middle" valign="middle">{t('planDay').replace(' ', '\n')}</Word>
                  </Block>
                ) : null}
              </Line>
            ) : null}
          </>
        ),
      });
    }
    return pages;
  }, [list, at, active, rolling, event, others, ring, seen, planner, now, t]);

  const searchNear = async () => {
    if (near.status === 'asking') return;
    feel('dotyk');
    if (near.status === 'on') {
      forgetMe();
      return pager.current?.go(0);
    }
    const words = glossary[locale].permissions.locationNear;
    // The reason stands on the screen while the system asks.
    const hide = say(words.body);
    const found = await findMe();
    hide();
    if (found.status === 'on') {
      feel('klocek');
      setRolling(false);
      pager.current?.go(0);
      const away = metres(found.at, CITY.center);
      if (away > FAR_M) say(t('farAway', { city: CITY.name, distance: f.distance(away) }));
    } else if (found.status === 'denied') say(words.off, { action: glossary[locale].buttons.openSettings, undo: () => void phone.settings() });
    else say(t(found.status === 'disabled' ? 'nearOff' : 'nearSlow'));
  };

  const old = venues.status === 'ready' && venues.old && venues.at ? f.time(new Date(client.toServer(venues.at)).toISOString()) : null;
  const head = {
    left: (
      <button type="button" className="k-textbutton" onClick={() => { setRolling(false); pager.current?.go(0); }} aria-label={`${CITY.name}, ${f.date(new Date(now).toISOString())}`}>
        {old && venues.error?.code !== 'offline' ? t('asOf', { time: old }) : <>{old ? t('offline') : CITY.name}<span className="c-date">{old ?? f.date(new Date(now).toISOString(), 'short')}</span></>}
      </button>
    ),
    right: (
      <div className="c-head">
        <button type="button" className="k-textbutton" data-press="" data-tone={at ? 'active' : undefined} aria-pressed={Boolean(at)} aria-busy={near.status === 'asking'} onClick={() => void searchNear()}>{t('near')}</button>
        <button type="button" className="k-textbutton" data-press="" onClick={() => { feel('dotyk'); sheets.open('search', {}); }}>{t('search')}</button>
      </div>
    ),
  };

  if (venues.status === 'loading') return <Screen {...head}><Wait blocks={[1.02, [1.04, 1]]} /></Screen>;
  if (venues.status === 'error')
    return (
      <Screen {...head}>
        {venues.error.code === 'offline' ? <Offline onAgain={venues.refetch} /> : <Problem onAgain={venues.refetch}>{problem?.body}</Problem>}
      </Screen>
    );
  if (!handfuls.length)
    return <Screen {...head}><Empty title={t('emptyTitle')} next={{ name: t('map'), onPress: () => router.select('guest.map') }}>{t('emptyText')}</Empty></Screen>;
  return (
    <Screen {...head}>
      <h1 className="c-hidden"><Text as="span">{CITY.name}</Text></h1>
      <Handfuls ref={pager} handfuls={handfuls} next={t('next')} onIndex={(i) => { setIndex(i); setRolling(false); }} />
    </Screen>
  );
}
