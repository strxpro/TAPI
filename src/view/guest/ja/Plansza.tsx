/**
 * „Profil”: who I am and what I have to spend, the one thing that matters now (`Teraz.tsx`), four things I have and a
 * few quiet rows. A tile, a row or the points grow into their room (`Pokoj.tsx`). The page scrolls under my name, which
 * stands in one line with the magnifier, so nothing ever lies under it.
 */
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { useMedia, useQuery, useTown } from '../../api';
import type { Session } from '../../api/contract';
import { LEVELS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, Count, feel, Icon, Nazwa, PinShape, pinPath, Rzecz, SwitchRow, useElastic, Wait, pressOf, ZnakLokalu, type IconName, type Press } from '../../kit';
import { gate, pointOf, router, sheets, worlds } from '../../shell/app';
import { chooseCard, useCard, type Card, type CardProps } from '../../shell/cards';
import { levelShare } from '../../shell/Corner';
import { PANEL } from '../../shell/router';
import { cardOf } from '../../shell/routes';
import { barwa, look, onTheme, type Barwa } from '../../theme';
import { useLooked, useShown } from '../nagrody/seen';
import { LANGUAGE_NAMES } from '../ustawienia/copy';
import { chooseLook } from '../ustawienia/look';
import { Pinned, Row } from '../ustawienia/parts';
import { copy } from './copy';
import { enterWorld } from './enter';
import { Going, Miejsce, Outside } from './parts';
import { Room } from './Pokoj';
import { Teraz } from './Teraz';
import { useCoupons, useTables } from './mine';
import './ja.css';
import './plansza.css';

export type RoomId = Exclude<Card, 'points'>;
/** One colour for a tile and the room it grows into. Plans are a part of what is saved. */
const HUE: Record<RoomId, Barwa> = { level: 91, rewards: 91, album: 232, saved: 293, coupons: 62, plans: 293, news: 325, settings: 262 };
const NAME = { level: 'rLevel', rewards: 'rRewards', album: 'rAlbum', saved: 'saved', coupons: 'rTables', plans: 'saved', news: 'rNews', settings: 'rSettings' } as const satisfies Record<RoomId, string>;

export default function Board({ session, active, close }: CardProps) {
  const t = useT(copy);
  const card = useCard();
  const board = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ id: RoomId; instant: boolean } | null>(() => (card === 'points' ? null : { id: card, instant: true }));
  useLayoutEffect(() => {
    if (card !== 'points') setRoom((now) => (now?.id === card ? now : { id: card, instant: false }));
  }, [card]);
  const open = room !== null && card === room.id;
  // Every way back first leads out of the room: the button, the system, Escape.
  useEffect(() => {
    const key = router.nav.sheets.find(({ sheet }) => sheet === PANEL)?.key;
    if (!open || !key) return;
    return router.block(key, () => { chooseCard('points'); return true; });
  }, [open]);
  /** Where a room belongs. `bring`: it opened from elsewhere, so its row may stand below the edge; it is scrolled into sight first. */
  const home = useCallback((id: RoomId, bring?: boolean) => {
    const block = board.current?.querySelector<HTMLElement>(`[data-room=${id === 'plans' ? 'saved' : id}]`) ?? null;
    const page = bring && block?.closest('.ty-page');
    if (block && page) {
      const [at, view] = [block.getBoundingClientRect(), page.getBoundingClientRect()];
      const low = at.top + at.height / 2 - view.top - view.height / 2;
      if (low > view.height * 0.3) page.scrollTop += low;
    }
    return block;
  }, []);
  const gone = useCallback((id: RoomId) => {
    setRoom((now) => (now?.id === id ? null : now));
    home(id)?.closest<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [home]);
  const Content = room && cardOf(room.id);
  return (
    <>
      <div ref={board} className="ty" inert={open} data-open={open ? room.id : undefined}>
        {session.me ? <Who me={session.me} /> : <header className="ty-who"><Nazwa max={46} lines={1} height={60}>{t('hey')}</Nazwa></header>}
        <div className="ty-page">{session.me ? <Mine session={session} me={session.me} active={active && !room} /> : <Stranger session={session} />}</div>
      </div>
      {room ? (
        <Room key={room.id} title={t(NAME[room.id])} hue={HUE[room.id]} home={() => home(room.id, room.instant)} open={open} instant={room.instant}
          onWish={(wanted) => chooseCard(wanted ? room.id : 'points')} onGone={() => gone(room.id)}>
          <Suspense fallback={<Wait rows={5} />}>{Content ? <Content session={session} active={active && open} close={close} /> : null}</Suspense>
        </Room>
      ) : null}
    </>
  );
}

const enter = (id: RoomId) => { feel('klocek'); chooseCard(id); };

/* ──────────────────────────────────────────────────────── with an account ── */

type Me = NonNullable<Session['me']>;

function Mine({ session, me, active }: { session: Session; me: Me; active: boolean }) {
  const t = useT(copy);
  const own = me.termsAccepted && !me.blocked;
  return (
    <>
      <div className="ty-sky">
        {own ? <><Points me={me} active={active} /><Teraz /></> : null}
      </div>
      <div className="ty-paper">
        {me.deletion ? <Going deletion={me.deletion} /> : null}
        {own ? (
          <div className="ty-tiles">
            <Rewards />
            <Coupons />
            <Saved />
            <Album />
          </div>
        ) : <Outside session={session} reason="new" />}
        <div className="ty-rows">
          <Way id="news" icon="bell" {...(session.unread && { value: t('newsCount', { count: session.unread }) })}>{t('rNews')}</Way>
          <Night />
          <Way id="settings" icon="gear" sub={t('settingsHold')}>{t('rSettings')}</Way>
          <Firm session={session} />
        </div>
      </div>
    </>
  );
}

const FACE = 60;
/** My face and my name, always in sight. */
function Who({ me }: { me: Me }) {
  const t = useT(copy);
  const { url, error } = useMedia(me.avatar ?? null);
  const name = me.name || t('hey');
  const letter = (me.name || me.email || '').trim().charAt(0).toUpperCase();
  const face = (
    <span className="ty-face" style={{ width: FACE, height: (FACE * 23) / 22, clipPath: `path('${pinPath(FACE)}')` }}>
      {url && !error ? <img src={url} alt="" draggable={false} /> : letter ? <b>{letter}</b> : <Icon name="user" size={30} weight={1.8} />}
    </span>
  );
  return (
    <header className="ty-who">
      {me.termsAccepted && !me.blocked ? <button type="button" data-press="" aria-label={t('editMe')} onClick={(event) => { feel('dotyk'); router.push('guest.profile', {}, pressOf(event, event.currentTarget.firstElementChild ?? event.currentTarget, `person-${me.id}`)); }}><span className="ty-me" data-morph={`person-${me.id}`}>{face}<i aria-hidden="true"><Icon name="edit" size={14} weight={2.4} /></i></span><Nazwa max={42} lines={1} height={52}>{name}</Nazwa></button> : <>{face}<Nazwa max={42} lines={1} height={52}>{name}</Nazwa></>}
    </header>
  );
}

/** What I can spend, big. Under it the other sum, which only grows: what I have gathered for the level. */
function Points({ me, active }: { me: Me; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('points.get');
  const points = list.data;
  const shown = useShown(points?.balance ?? 0, active);
  useLooked(points && me.id, shown);
  if (!points) return list.status === 'error' ? <p className="ty-nopoints" role="status">{t(list.error.code === 'offline' ? 'pointsOffline' : 'pointsFailed')}</p> : <div className="ty-points"><Wait blocks={[0.8]} /></div>;
  const { level, toNext, earned } = points.level;
  const now = LEVELS.find((one) => one.level === level);
  const name = now ? t('levelIs', { level: f.pick(now.name) }) : '';
  const sum = toNext === null ? t('earned', { points: f.number(earned) }) : t('earnedOf', { points: f.number(earned), all: f.number(earned + toNext) });
  return (
    <button type="button" className="ty-points" data-press="" aria-label={`${f.number(points.balance)} ${t('toSpend', { count: points.balance })}. ${name}. ${sum}`} onClick={() => enter('level')}>
      <span><Count value={shown} /><em>{t('toSpend', { count: points.balance })}</em><Icon name="next" size={22} weight={2.6} /></span>
      <i className="ty-bar" data-room="level" {...barwa(HUE.level)} style={{ '--share': Math.max(0.04, levelShare(points.level)) } as CSSProperties}><i /></i>
      <small><b>{name}</b><i>{sum}</i></small>
    </button>
  );
}

/* ─────────────────────────────────────────────────────────── the four tiles ── */

interface TileProps {
  id: RoomId;
  /** `undefined`: not known yet, or no network. Zero is said in words. */
  count: number | undefined;
  word: string;
  /** What is inside once something is. Each tile says its own, or three empty ones read like three failures. */
  none: string;
  /** The real thing from inside. */
  children?: ReactNode;
  icon: IconName;
}
function Tile({ id, count, word, none, icon, children }: TileProps) {
  const t = useT(copy);
  const f = useFormat();
  const skin = useRef<HTMLButtonElement>(null);
  const soft = useElastic(skin);
  const says = count === undefined ? null : count ? <><strong>{f.number(count)}</strong> {word}</> : none;
  return (
    <button ref={skin} type="button" className="ty-tile" data-room={id} {...barwa(HUE[id])} {...soft} onClick={() => enter(id)}>
      <b data-title="">{t(NAME[id])}</b>
      {says ? <small>{says}</small> : null}
      <span className="ty-thing" data-art="" aria-hidden="true">{children ?? <Icon name={icon} size={48} weight={1.9} />}</span>
    </button>
  );
}
const THING = 70;
const PLACE = 60;

/** What I can have now, and when that is nothing: what there is to have. */
function Rewards() {
  const t = useT(copy);
  const { town } = useTown();
  const ready = useQuery('coupons.list', { claimable: true, town: town.id }).data?.items;
  const all = useQuery('coupons.list', { town: town.id }).data?.items;
  const list = ready?.length ? ready : all;
  // What somebody already has stands on the card above: here comes something else.
  const had = useKept()?.[0]?.id;
  const inside = list && [...list, ...(all ?? [])];
  const cut = inside?.filter((one) => (one.photo ?? one.venue.cover)?.cut);
  const some = cut?.find(({ venue }) => venue.id !== had) ?? cut?.[0] ?? inside?.[0];
  return (
    <Tile id="rewards" icon="crown" count={ready && list?.length} word={t(ready?.length ? 'toTake' : 'toEarn')} none={t('noneRewards')}>
      {some ? <Rzecz picture={some.photo ?? some.venue.cover} kind={some.venue.kind} hue={some.venue} size={THING} turn={6} /> : undefined}
    </Tile>
  );
}

/** The places where a coupon or a table waits, the coupons first. */
function useKept() {
  const coupons = useCoupons(true).live;
  const tables = useTables(true).ahead;
  return coupons && tables && [...coupons, ...tables].map(({ venue }) => venue);
}

function Coupons() {
  const t = useT(copy);
  const kept = useKept();
  const venues = kept?.filter(({ id }, i) => kept.findIndex((one) => one.id === id) === i).slice(0, 2);
  return (
    <Tile id="coupons" icon="ticket" count={kept?.length} word={t('waits', { count: kept?.length ?? 0 })} none={t('noneTables')}>
      {venues?.length ? <span className="ty-signs">{venues.map((venue) => <ZnakLokalu key={venue.id} venue={venue} size={54} rim />)}</span> : undefined}
    </Tile>
  );
}

function Saved() {
  const t = useT(copy);
  const counts = useQuery('profile.counts').data;
  const venues = useQuery('saves.list').data?.venues;
  // The place of the next table is already on two pictures above.
  const taken = useTables(true).ahead?.[0]?.venue.id;
  const first = venues?.find(({ id, cover }) => id !== taken && cover) ?? venues?.[0];
  return (
    <Tile id="saved" icon="bookmark" count={counts && counts.savedVenues + counts.savedEvents + counts.plans} word={t('forLater')} none={t('noneSaved')}>
      {first ? <Miejsce venue={first} size={PLACE} /> : undefined}
    </Tile>
  );
}

function Album() {
  const t = useT(copy);
  const { town } = useTown();
  const pins = useQuery('venues.pins', { town: town.id }).data;
  const joined = pins?.filter((pin) => !pin.listed);
  const all = joined?.length ? joined : pins;
  const seen = all?.filter(({ visited }) => visited);
  const last = seen?.at(-1);
  return (
    <Tile id="album" icon="flag" count={all && (seen?.length || all.length)} word={seen?.length ? t('ofPlaces', { count: all?.length ?? 0 }) : t('toFind')} none={t('noneAlbum')}>
      {last ? <Miejsce venue={last} size={PLACE} /> : <PinShape size={PLACE} className="ty-wait" />}
    </Tile>
  );
}

/* ────────────────────────────────────────────────────────────── quiet rows ── */

/** A row whose sign grows into a room. */
const Way = ({ id, icon, children, ...rest }: { id: RoomId; icon: IconName; children: string; sub?: string; value?: string }) => (
  <Row start={<span data-room={id} data-shape="pin"><Pinned icon={icon} hue={HUE[id]} /></span>} {...rest} onPress={() => enter(id)}>{children}</Row>
);

/** The night opens as a circle under the finger. */
function Night() {
  const t = useT(copy);
  const night = useSyncExternalStore(onTheme, look) === 'dark';
  const touched = useRef({ x: 0, y: 0 });
  return <div className="ty-night" onClickCapture={(event) => { touched.current = pointOf(event); }}><Pinned icon="moon" hue={91} /><SwitchRow value={night} onChange={(on) => chooseLook(on ? 'dark' : 'light', touched.current)}>{t('night')}</SwitchRow></div>;
}

/** My venue, or the way to have one here. */
function Firm({ session }: { session: Session }) {
  const t = useT(copy);
  if (session.hasVenues) return <Row icon="shop" hue={37} sub={t('myVenueText')} onPress={(press: Press) => void worlds.open({ name: 'biz.today', params: {} }, { origin: press.point })}>{t('myVenue')}</Row>;
  return session.flags.biz_signup ? <Row icon="shop" hue={37} sub={t('haveVenueText')} onPress={(press) => void enterWorld('biz', press)}>{t('iHaveVenue')}</Row> : null;
}

/* ───────────────────────────────────────────────────── without an account ── */

/** What an account is for, one way in, and below it quietly what works without one. */
function Stranger({ session }: { session: Session }) {
  const t = useT(copy);
  const { town } = useTown();
  const offers = useQuery('coupons.list', { town: town.id }).data?.items;
  const shown = offers && [...offers].sort((a, b) => Number(Boolean((b.photo ?? b.venue.cover)?.cut)) - Number(Boolean((a.photo ?? a.venue.cover)?.cut))).slice(0, 3);
  return (
    <>
      <div className="ty-sky ty-hello">
        <p>{t('helloText')}</p>
        <Button arrow onPress={() => void gate.ask('new')}>{t('open')}</Button>
        <small>{t('already')}</small>
      </div>
      <div className="ty-paper">
        <div className="ty-tiles" data-one="">
          <Tile id="rewards" icon="crown" count={offers?.length} word={t('toEarn')} none={t('noneRewards')}>
            {shown?.length ? shown.map((one, i) => <Rzecz key={one.id} picture={one.photo ?? one.venue.cover} kind={one.venue.kind} hue={one.venue} size={THING} turn={[-7, 5, -3][i]!} />) : undefined}
          </Tile>
        </div>
        <div className="ty-rows">
          <Night />
          <Way id="settings" icon="globe" sub={Object.values(LANGUAGE_NAMES).join(', ')}>{t('speakAndSet')}</Way>
          <Firm session={session} />
        </div>
      </div>
    </>
  );
}
