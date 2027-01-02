/**
 * The one thing that matters now, right under the points: a table, a coupon that runs out, the card of the day; for
 * somebody who has been nowhere yet, where to begin. The soonest stands first. With more of them the row is pulled
 * sideways, and the dots under it are a button to the next one. Nothing to say: nothing at all.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { data, useCountdown, useQuery, useSession, useTown } from '../../api';
import type { Booking, Claim } from '../../api/contract';
import { POINTS } from '../../config/business';
import { boot } from '../../feel/bridge';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { feel, Icon, pinPath, pressOf, Rzecz, type IconName, type Press } from '../../kit';
import { calm } from '../../motion/spring';
import { router, sheets } from '../../shell/app';
import { afterCalm } from '../../shell/calm';
import { preload } from '../../shell/routes';
import { barwa } from '../../theme';
import { useCard, type CardOfDay } from '../pocztowka/useCard';
import { maybeAsked, quickLeft } from '../rejestracja/asked';
import { copy as asks } from '../rejestracja/copy';
import { Thing } from '../rejestracja/rzeczy';
import { isBirthday } from './birthday';
import { copy } from './copy';
import { useCoupons, useJoined, useTables } from './mine';
import { Miejsce } from './parts';

/** Its own entrance goes first. */
const WAITS_MS = 700;
const THING = 78;
/** A place in its pin, or the sign of a beginning. */
const PIN = 68;

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

interface SlipProps {
  /** What kind of thing it is. */
  what: string;
  big: string;
  sub: string;
  morph?: string;
  picture: ReactNode;
  onPress(press: Press): void;
}
function Slip({ what, big, sub, morph, picture, onPress }: SlipProps) {
  return (
    <button type="button" className="ty-slip" data-press="" data-morph={morph} onClick={(event) => { feel('klocek'); onPress(pressOf(event, event.currentTarget, morph)); }}>
      <span><small>{what}</small><b>{big}</b><i>{sub}</i></span>
      <span className="ty-slip-thing" aria-hidden="true">{picture}</span>
    </button>
  );
}

function Table({ booking }: { booking: Booking }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue } = booking;
  return (
    <Slip what={t(booking.status === 'pending' ? 'nowTableWaits' : 'nowTable')} big={`${capital(f.day(booking.date, { now: data.serverNow() }))}, ${f.time(booking.time)}`} sub={`${venue.name}, ${t('people', { count: booking.party })}`}
      morph={`booking-${booking.id}`} picture={<Miejsce venue={venue} size={PIN} />} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)} />
  );
}

function Coupon({ claim, onOver }: { claim: Claim; onOver(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  const over = left <= 0;
  useEffect(() => { if (over) onOver(); }, [over, onOver]);
  return (
    <Slip what={t('nowCoupon')} big={f.pick(claim.title)} sub={`${claim.venue.name}, ${t('left', { time: f.countdown(left) })}`}
      morph={`claim-${claim.id}`} picture={<Rzecz picture={claim.venue.cover} kind={claim.venue.kind} hue={claim.venue} size={THING} turn={-5} />} onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)} />
  );
}

/** The card of the last day somewhere. */
function Postcard({ card: { day, town } }: { card: CardOfDay }) {
  const t = useT(copy);
  const f = useFormat();
  const last = day.stops.at(-1)?.venue;
  // The screen grows out of this one, so it has to be here before the finger is.
  useEffect(() => afterCalm(() => void preload('guest.postcard').catch(() => {}), WAITS_MS), []);
  return (
    <Slip what={t('nowPostcard')} big={capital(f.day(day.day, { now: data.serverNow() }))} sub={`${f.pick(town.name)}, ${t('places', { count: day.stops.length })}`}
      morph="postcard" picture={last ? <Miejsce venue={last} size={PIN} /> : null} onPress={(press) => router.push('guest.postcard', {}, press)} />
  );
}

const Pin = ({ icon, hue }: { icon: IconName; hue: number }) => (
  <span className="ty-start" {...barwa(hue)} style={{ width: PIN, height: (PIN * 23) / 22, clipPath: `path('${pinPath(PIN)}')` }}><Icon name={icon} size={30} weight={2.4} /></span>
);

/** Where the first points are. */
function Start() {
  const t = useT(copy);
  return <Slip what={t('nowStart')} big={t('firstVisit', { points: POINTS.visit + POINTS.firstVisit })} sub={t(boot.can.nfc === 'system' ? 'firstHow' : 'firstScan')} onPress={() => router.select('guest.tap')} picture={<Pin icon="scan" hue={91} />} />;
}

/** To the list of places in „Odkrywaj” where somebody can say which one they wait for. */
function toList(tries = 90): void {
  const list = document.getElementById('invite');
  if (list) list.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' });
  else if (tries) requestAnimationFrame(() => toList(tries - 1));
}
/** Nobody here is in TAPI yet: there is nothing to touch, so no points are promised. */
function Early() {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  return <Slip what={t('early', { town: f.pick(town.name) })} big={t('earlyWish')} sub={t('earlyHow')} onPress={() => { router.select('guest.city'); toList(); }} picture={<Pin icon="pin" hue={330} />} />;
}

function Birthday({ name }: { name: string }) {
  const t = useT(copy);
  return <Slip what={t('nowBirthday')} big={t('birthday', { name: name.trim().split(/\s+/)[0] || name })} sub={t('birthdayWhy')} picture={<Pin icon="cake" hue={354} />} onPress={(press) => router.push('guest.planner', {}, press)} />;
}

/** The account asks only for a name. The rest is asked here, one thing at a time, and only until it is told. */
type Ask = 'askLikes' | 'askFace' | 'askHeard';
const ASKS: Record<Ask, { thing: Parameters<typeof Thing>[0]['thing']; open(press: Press): void }> = {
  askLikes: { thing: { cut: ['wycinek-pizza', 632, 640] }, open: (press) => router.push('guest.interests', {}, press) },
  askFace: { thing: { cut: ['rzecz-kapelusz', 220, 174] }, open: (press) => router.push('guest.avatar', {}, press) },
  askHeard: { thing: { cut: ['rzecz-rower', 420, 259] }, open: () => void sheets.open('heard') },
};
function useAsk(): Ask | null {
  const me = useSession()?.me;
  if (!me) return null;
  return !me.interests.length ? 'askLikes' : !me.avatar ? 'askFace' : quickLeft(me).length && maybeAsked() ? 'askHeard' : null;
}
function Asked({ ask }: { ask: Ask }) {
  const t = useT(copy);
  const q = useT(asks);
  const me = useSession()?.me;
  // The sheet begins with the first one that is still without an answer, and so does the card.
  const [left] = ask === 'askHeard' && me ? quickLeft(me) : [];
  const { thing, open } = ASKS[ask];
  return <Slip what={t('nowAsk')} big={left ? q(`${left}Ask`) : t(ask)} sub={left ? q(`${left}Why`) : t(`${ask}Why`)} picture={<Thing thing={thing} size={THING} />} onPress={open} />;
}

export function Teraz() {
  const t = useT(copy);
  const ask = useAsk();
  const tables = useTables(true);
  const coupons = useCoupons(true);
  const { card } = useCard();
  const points = useQuery('points.get').data;
  const me = useSession()?.me;
  const joined = useJoined();
  const soonest = coupons.live && [...coupons.live].sort((a, b) => Date.parse(a.expiresAt) - Date.parse(b.expiresAt))[0];
  const table = tables.ahead?.[0];
  const all: { id: string; name: string; at: number; slip: ReactNode }[] = [];
  if (table) all.push({ id: 'table', name: t('nowTable'), at: Date.parse(table.startsAt), slip: <Table booking={table} /> });
  if (soonest) all.push({ id: 'coupon', name: t('nowCoupon'), at: Date.parse(soonest.expiresAt), slip: <Coupon claim={soonest} onOver={coupons.list.refetch} /> });
  all.sort((a, b) => a.at - b.at);
  if (me && isBirthday(me.birthday, dateKey(data.serverNow()))) all.unshift({ id: 'birthday', name: t('birthday', { name: me.name }), at: 0, slip: <Birthday name={me.name} /> });
  if (card) all.push({ id: 'postcard', name: t('nowPostcard'), at: Infinity, slip: <Postcard card={card} /> });
  if (!all.length && points && !points.visits && joined !== undefined) all.push({ id: 'start', name: t('nowStart'), at: 0, slip: joined ? <Start /> : <Early /> });
  if (ask) all.push({ id: 'ask', name: t(ask), at: Infinity, slip: <Asked ask={ask} /> });

  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const now = Math.min(at, all.length - 1);
  const see = () => {
    const el = row.current;
    const step = (el?.children[1] as HTMLElement | undefined)?.offsetLeft;
    if (!el || !step) return;
    const first = (el.children[0] as HTMLElement).offsetLeft;
    // The last one cannot come all the way to the left edge.
    const end = el.scrollLeft >= el.scrollWidth - el.clientWidth - 2;
    const next = end ? all.length - 1 : Math.round(el.scrollLeft / (step - first));
    if (next === at) return;
    setAt(next);
    feel('przeskok');
  };
  // The cards come one by one from the server, and the browser would keep its eye on the one that came first.
  const touched = useRef(false);
  const order = all.map(({ id }) => id).join();
  useLayoutEffect(() => {
    if (touched.current || !row.current) return;
    row.current.scrollLeft = 0;
    setAt(0);
  }, [order]);
  if (!all.length) return null;
  const next = all[(now + 1) % all.length]!;
  const turn = () => {
    const el = row.current;
    const to = el?.children[(now + 1) % all.length] as HTMLElement | undefined;
    if (!el || !to) return;
    touched.current = true;
    el.scrollTo({ left: to.offsetLeft - (el.children[0] as HTMLElement).offsetLeft, behavior: calm() ? 'instant' : 'smooth' });
  };
  return (
    <section className="ty-now" aria-label={t('now')}>
      <div ref={row} className="ty-slips" data-more={all.length > 1 || undefined} onPointerDown={() => { touched.current = true; }} onScroll={see}>{all.map(({ id, slip }) => <div key={id}>{slip}</div>)}</div>
      {all.length > 1 ? <button type="button" className="ty-dots" aria-label={t('nextOne', { name: next.name })} onClick={turn}>{all.map(({ id }, i) => <i key={id} data-on={i === now || undefined} />)}</button> : null}
    </section>
  );
}
