/**
 * The panel „Ty” as a board: my face in a pin that fills up on the way to the next level, and around it the real things
 * I have, each a block of its own shape. A block grows into its room (`Pokoj.tsx`); the switches used every day stand
 * under the thumb (`Pstryczki.tsx`).
 */
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { data, useMedia, useQuery, useTown } from '../../api';
import type { Session, VenuePin } from '../../api/contract';
import { LEVELS, POINTS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, Count, feel, Icon, Nazwa, Photo, PinShape, pinPath, Rzecz, useElastic, Wait, ZnakLokalu } from '../../kit';
import { gate, router, sheets } from '../../shell/app';
import { chooseCard, useCard, type Card, type CardProps } from '../../shell/cards';
import { levelShare, usePoints } from '../../shell/Corner';
import { PANEL } from '../../shell/router';
import { cardOf } from '../../shell/routes';
import { barwa, type Barwa } from '../../theme';
import { useLooked, useShown } from '../nagrody/seen';
import { Teaser } from '../pocztowka/Teaser';
import { copy } from './copy';
import { started } from '../rejestracja/pamiec';
import { Going, Outside } from './parts';
import { Room } from './Pokoj';
import { Pstryczki } from './Pstryczki';
import './ja.css';
import './plansza.css';

export type RoomId = Exclude<Card, 'points'>;
/** One colour for a block and the room it grows into. */
const HUE: Record<RoomId, Barwa> = { level: 91, rewards: 91, album: 232, saved: 293, coupons: 62, plans: 203, news: 325, settings: 262 };
const NAME = { level: 'rLevel', rewards: 'rRewards', album: 'rAlbum', saved: 'saved', coupons: 'kCoupons', plans: 'kPlans', news: 'rNews', settings: 'rSettings' } as const satisfies Record<RoomId, string>;

export default function Board({ session, active, close }: CardProps) {
  const t = useT(copy);
  const card = useCard();
  const table = useTableAhead(Boolean(session.me?.termsAccepted && !session.me.blocked));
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
  const block = useCallback((id: RoomId) => board.current?.querySelector<HTMLElement>(`[data-room=${id}]`) ?? null, []);
  const gone = useCallback((id: RoomId) => {
    setRoom((now) => (now?.id === id ? null : now));
    block(id)?.closest<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [block]);
  const Content = room && cardOf(room.id);
  return (
    <>
      <div ref={board} className="ty" inert={open} data-open={open ? room.id : undefined}>
        <Everything session={session} active={active && !room} />
      </div>
      {room ? (
        <Room key={room.id} title={room.id === 'coupons' && table ? t('tableWord') : t(NAME[room.id])} hue={HUE[room.id]} home={() => block(room.id)} open={open} instant={room.instant}
          onWish={(wanted) => chooseCard(wanted ? room.id : 'points')} onGone={() => gone(room.id)}>
          <Suspense fallback={<Wait rows={5} />}>{Content ? <Content session={session} active={active && open} close={close} /> : null}</Suspense>
        </Room>
      ) : null}
    </>
  );
}

const enter = (id: RoomId) => { feel('klocek'); chooseCard(id); };

/* ───────────────────────────────────────────────────────────── the board ── */

function Everything({ session, active }: { session: Session; active: boolean }) {
  const t = useT(copy);
  const { me } = session;
  const own = Boolean(me?.termsAccepted && !me.blocked);
  return (
    <>
      <div className="ty-page" data-guest={me ? undefined : ''}>
        <header className="ty-top"><Nazwa max={64} lines={1} height={60}>{me?.name || (me && started(me.id)?.draft.name.trim()) || t('hey')}</Nazwa></header>
        <Me session={session} active={active} own={own} />
        {me?.deletion ? <Going deletion={me.deletion} /> : null}
        {me && !own ? <div className="ty-stop"><Outside session={session} /></div> : null}
        {own ? <Teaser look="pocket" /> : null}
        <div className="ty-board">
          <Rewards own={own} />
          <Saved own={own} />
          <Album />
          <Coupons own={own} />
          <Plans own={own} />
          <News own={own} unread={session.unread} />
        </div>
      </div>
      <footer className="ty-foot">
        {me ? null : <Button arrow onPress={() => void gate.ask('account')}>{t('signIn')}</Button>}
        <Pstryczki session={session} active={active} own={own} />
      </footer>
    </>
  );
}

/** My face in the pin. Its frame is a vessel: the points rise in it towards the next level. */
const PIN = 126;
const FACE = 98;
function Me({ session, active, own }: { session: Session; active: boolean; own: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const { me } = session;
  const points = usePoints(session);
  const failed = useQuery('points.get', {}, { enabled: own }).status === 'error';
  const shown = useShown(points?.balance ?? 0, active);
  useLooked(points && me?.id, shown);
  const skin = useRef<HTMLSpanElement>(null);
  const soft = useElastic(skin);
  const { url, error } = useMedia(me?.avatar ?? null);
  const level = points && LEVELS.find((one) => one.level === points.level.level);
  const next = points && LEVELS.find((one) => one.level === points.level.level + 1);
  const share = points ? levelShare(points.level) : 0;
  const way = level && points ? (next && points.level.toNext !== null ? t('toLevel', { points: f.points(points.level.toNext), level: f.pick(next.name) }) : t('topLevel')) : null;
  const letter = (me?.name || me?.email || '').trim().charAt(0).toUpperCase();
  const weeks = points?.streak.weeks ?? 0;
  return (
    <div className="ty-me">
      <button type="button" className="ty-me-main" onClick={() => enter('level')} {...soft}
        aria-label={points && level ? `${t('rLevel')}: ${f.points(points.balance)}, ${f.pick(level.name)}. ${way}` : own ? t(failed ? 'pointsFailed' : 'rLevel') : `${t('rLevel')}: +${POINTS.visit + POINTS.firstVisit}, ${t('forFirst')}`}>
        <span ref={skin} className="ty-pin" style={{ width: PIN, height: (PIN * 23) / 22 }}>
          <span className="ty-pin-full" data-room="level" data-shape="pin" style={{ clipPath: `path('${pinPath(PIN)}')` }}>
            <i {...barwa(HUE.level)} style={{ '--share': own ? Math.max(0.05, share) : 0 } as CSSProperties} />
          </span>
          <span className="ty-pin-face" data-art="" style={{ width: FACE, height: (FACE * 23) / 22, clipPath: `path('${pinPath(FACE)}')` }}>
            {url && !error ? <img src={url} alt="" draggable={false} /> : letter ? <b>{letter}</b> : <Icon name="user" size={52} weight={1.8} />}
          </span>
        </span>
        <span className="ty-me-words">
          {points && level ? (
            <>
              <strong><Count value={shown} /></strong>
              <b>{f.pick(level.name)}</b>
              <small>{way}</small>
            </>
          ) : own ? (failed ? <small>{t('pointsFailed')}</small> : <Wait blocks={[0.7]} />) : (
            <>
              <strong>+{POINTS.visit + POINTS.firstVisit}</strong>
              <small>{t('forFirst')}</small>
            </>
          )}
        </span>
      </button>
      {own ? <button type="button" className="ty-edit" aria-label={t('editMe')} data-press="" onClick={() => { feel('dotyk'); sheets.open('my-data'); }}><Icon name="edit" size={19} weight={2.4} /></button> : null}
      {weeks > 0 ? (
        <button type="button" className="ty-streak" {...barwa(125)} data-press="" aria-label={t('weeks', { count: weeks })} onClick={() => enter('level')}>
          <b>{weeks}</b><small>{t('weekWord', { count: weeks })}</small>
        </button>
      ) : null}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────── the blocks ── */

interface BlockProps {
  id: RoomId;
  at: number;
  /** What stands in it now, when that is not what it is called. */
  name?: string | undefined;
  /** The number or the word that is the news of the block. `null`: not known yet. */
  big: string | null;
  sub?: string | null;
  children?: ReactNode;
}
function Block({ id, at, name, big, sub, children }: BlockProps) {
  const t = useT(copy);
  const skin = useRef<HTMLButtonElement>(null);
  const soft = useElastic(skin);
  return (
    <div className="ty-cell" data-cell={id} style={{ '--i': at } as CSSProperties}>
      <button ref={skin} type="button" className="ty-block" data-room={id} aria-label={[name ?? t(NAME[id]), big, sub].filter(Boolean).join(', ')} {...barwa(HUE[id])} {...soft} onClick={() => enter(id)}>
        {children}
        <span className="ty-words"><b data-title="">{name ?? t(NAME[id])}</b>{big === null ? null : <strong key={big} data-long={big.length > 4 || undefined}>{big}</strong>}{sub ? <small>{sub}</small> : null}</span>
      </button>
    </div>
  );
}

/** What I can have now: how many, and the thing itself standing on the block. */
function Rewards({ own }: { own: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const ready = useQuery('coupons.list', { claimable: true, town: town.id }, { enabled: own }).data?.items;
  const all = useQuery('coupons.list', { town: town.id }).data?.items;
  const list = own && ready?.length ? ready : all;
  const first = list && [...list].sort((a, b) => b.cost - a.cost || a.id.localeCompare(b.id)).find((one) => (one.photo ?? one.venue.cover)?.cut) ;
  const some = first ?? list?.[0];
  return (
    <Block id="rewards" at={0} big={list ? String(list.length) : null} sub={!list ? null : own && ready?.length ? t('nowYours') : list.length ? t('inTown', { town: f.pick(town.name) }) : t('noPrizes')}>
      <span className="ty-thing" data-art="">{some ? <Rzecz picture={some.photo ?? some.venue.cover} kind={some.venue.kind} hue={some.venue} size={136} turn={6} /> : list ? <Icon name="crown" size={92} weight={1.6} /> : null}</span>
    </Block>
  );
}

const SMALL = 46;
const Pin = ({ pin, size = SMALL }: { pin: Pick<VenuePin, 'id' | 'name' | 'kind' | 'cover' | 'logo' | 'hue'>; size?: number }) => (
  <span className="ty-dot" {...barwa(pin)} style={{ width: size, height: (size * 23) / 22, clipPath: `path('${pinPath(size)}')` }}>
    {pin.cover ? <Photo photo={pin.cover} /> : <ZnakLokalu venue={pin} size={size * 0.62} />}
  </span>
);

function Saved({ own }: { own: boolean }) {
  const t = useT(copy);
  const counts = useQuery('profile.counts', {}, { enabled: own }).data;
  const venues = useQuery('saves.list', {}, { enabled: own }).data?.venues;
  const count = counts ? counts.savedVenues + counts.savedEvents : null;
  return (
    <Block id="saved" at={1} big={own ? (count === null ? null : String(count)) : ''} sub={own && count !== 0 ? null : t('savedHint')}>
      <span className="ty-pile" data-art="">
        {venues?.length ? venues.slice(0, 3).map((venue) => <Pin key={venue.id} pin={venue} size={54} />) : <span className="ty-none"><Icon name="bookmark" size={34} weight={2} /></span>}
      </span>
    </Block>
  );
}

/** Places I know are full pins, the next ones wait as a line. */
function Album() {
  const t = useT(copy);
  const { town } = useTown();
  const pins = useQuery('venues.pins', { town: town.id }).data;
  const own = pins?.filter((pin) => !pin.listed);
  const all = own?.length ? own : pins;
  const seen = all?.filter(({ visited }) => visited) ?? [];
  const shown = [...seen].slice(0, all && seen.length === all.length ? 5 : 4);
  const rest = all ? Math.min(5 - shown.length, all.length - seen.length) : 0;
  return (
    <Block id="album" at={2} big={all ? t('albumOf', { seen: seen.length, all: all.length }) : null}>
      <span className="ty-row" data-art="">
        {shown.map((pin) => <Pin key={pin.id} pin={pin} />)}
        {Array.from({ length: rest }, (_, i) => <PinShape key={i} size={SMALL} className="ty-wait" />)}
      </span>
    </Block>
  );
}

/** The nearest table: as long as there is one, it is what the block of coupons is about. */
function useTableAhead(own: boolean) {
  const now = data.serverNow();
  return useQuery('bookings.mine', { when: 'upcoming' }, { enabled: own }).data?.items.find(({ status, endsAt }) => (status === 'confirmed' || status === 'pending') && Date.parse(endsAt) > now);
}

function Coupons({ own }: { own: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const claims = useQuery('coupons.mine', { status: 'active' }, { enabled: own }).data?.items;
  const now = data.serverNow();
  const live = claims?.filter(({ expiresAt }) => Date.parse(expiresAt) > now);
  const table = useTableAhead(own);
  return (
    <Block id="coupons" at={3} name={table ? t('tableWord') : undefined} big={!own ? '' : table ? f.time(table.time) : live ? String(live.length) : null} sub={table ? f.day(table.date, { now }) : live?.length ? null : t('couponsHint')} />
  );
}

function Plans({ own }: { own: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const plans = useQuery('plans.mine', {}, { enabled: own }).data?.items;
  const next = plans?.[0];
  return (
    <Block id="plans" at={4} big={!own ? '' : !plans ? null : plans.length ? String(plans.length) : ''} sub={next ? f.day(next.date, { now: data.serverNow() }) : t('planDay')}>
      <span className="ty-route" data-art="" aria-hidden="true"><Icon name="route" size={34} weight={2.2} /></span>
    </Block>
  );
}

function News({ own, unread }: { own: boolean; unread: number }) {
  const t = useT(copy);
  return (
    <Block id="news" at={5} big={own ? String(unread) : ''} sub={own ? t(unread ? 'unreadWord' : 'quietWord') : t('newsHint')}>
      <span className="ty-bell" data-rings={unread > 0 || undefined} data-art="" aria-hidden="true"><Icon name="bell" size={30} weight={2.2} /></span>
    </Block>
  );
}

