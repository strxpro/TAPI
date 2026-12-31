/** „Dziś”: one number half the screen high, its hours as dots, one matter to answer, two buttons. Everything else lies on the paper under it. */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { BizHint, BizToday, BizVenueRef, Id, PlanState } from '../../api/contract';
import { data, describeError, useMutation, useQuery } from '../../api';
import { BOOKING } from '../../config/business';
import { storage } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, feel, Icon, IconButton, Okno, say, Switch, Wait, Wiersz, ZnakLokalu, type IconName, type Press } from '../../kit';
import { calm } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { AskCard } from '../rezerwacje/AskCard';
import { addDays } from '../rezerwacje/day';
import { tourSeen, tourWaits, signalsOn } from '../silnik/guide';
import { feelOf, newsOf, newsWords } from '../silnik/signals';
import { GoodNews, useGoodNews, VenueStatus } from '../start/Status';
import { copy } from './copy';
import { useShort } from './short';
import { Big, Dots, HUE, Key, Part, Sun, Tile, Tiles, Way } from './Sun';
import { Trouble, useHere, useLostAccess } from './venue';
import './dzis.css';

/** What will come: the big number, the hours, the matter. */
const SHAPE = [2.4, 1, 1.9] as const;
/** Events of today that are seen at once. */
const FEED = 6;
/** Beyond so many the columns of a day would be too thin for a finger. */
const HOURS = 16;

export default function Today({ active, entryKey }: ScreenProps<'biz.today'>) {
  const t = useT(copy);
  const here = useHere();
  const [news, seen] = useGoodNews(here.venue);
  if (here.status === 'loading' || (here.id === null && here.mine.length > 0)) return <Sun name={t('tab')} top={<Wait blocks={SHAPE} />} />;
  if (here.status === 'error') return <Sun name={t('tab')} top={<Trouble error={here.error} onAgain={here.again} />} />;
  if (!here.venue || !here.id) {
    return <Sun name={t('tab')} top={<Empty title={t('none')} next={{ name: t('find'), onPress: () => router.push('biz.start') }}>{t('noneText')}</Empty>} />;
  }
  const { venue } = here;
  if (venue.access !== 'active' || venue.status !== 'verified') return <VenueStatus venue={venue} many={here.mine.length > 1} />;
  if (news) return <GoodNews venue={venue} entryKey={entryKey} onDone={() => (seen(), tourWaits() && sheets.open('biz-tour'))} />;
  return <Day key={here.id} venue={venue} owner={here.owner} active={active} entryKey={entryKey} />;
}

function Day({ venue, owner, active, entryKey }: { venue: BizVenueRef; owner: boolean; active: boolean; entryKey: string }) {
  const t = useT(copy);
  const locale = useLocale();
  const { id: venueId, name } = venue;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const today = useQuery('biz.today.get', { venueId });
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner });
  useLostAccess(today.error);
  const old = today.status === 'ready' && today.old;
  const told = useRef(false);
  useEffect(() => {
    if (!old || !active) return void (told.current = told.current && old);
    if (!told.current) say(t('oldData'));
    told.current = true;
  }, [old, active, t]);
  useEffect(() => router.onReselect((tab) => {
    if (tab === 'biz.today') box.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  }), []);
  // The phone on the counter speaks when a guest takes a coupon: somebody is about to come to the till.
  const before = useRef<BizToday | undefined>(undefined);
  useEffect(() => {
    const now = today.data;
    if (!now) return;
    const fresh = newsOf(before.current, now);
    before.current = now;
    if (!fresh?.claims.length || !active || document.hidden || !signalsOn()) return;
    feel(feelOf(fresh));
    say(newsWords(fresh, locale), { at: 'top' });
  }, [today.data, active, locale]);

  const head = (
    <h1 className="dz-name">
      <button type="button" data-press="" aria-label={t('change', { name })} onPointerDown={() => feel('dotyk')} onClick={() => sheets.open('biz-venues')}>
        <ZnakLokalu venue={venue} size={42} />
        <span>{name}</span>
        <Icon name="down" size={16} weight={2.8} />
      </button>
    </h1>
  );
  if (today.status !== 'ready') {
    return <Sun name={head} scrollRef={box} top={today.status === 'loading' ? <Wait blocks={SHAPE} /> : <Trouble error={today.error} onAgain={today.refetch} />} />;
  }
  return (
    <Sun name={head} help="biz.today" scrollRef={box} top={<Morning venue={venue} now={today.data} plan={plan.data} />}>
      <Rest venueId={venueId} now={today.data} plan={plan.data} />
    </Sun>
  );
}

/** On the sun: open or not, the number, the hours, one matter, two buttons. */
function Morning({ venue, now, plan }: { venue: BizVenueRef; now: BizToday; plan: PlanState | undefined }) {
  const t = useT(copy);
  const f = useFormat();
  const short = useShort();
  const { id: venueId, name } = venue;
  const { taps, bookings, hint } = now;
  const next = bookings.next;

  // `next` is whoever comes next; the one that waits for an answer may come later in the evening, or on another day.
  // Either way it is answered here, with one touch.
  const later = bookings.pending === 0 && hint?.key === 'answer_bookings' ? hint.count : 0;
  const days = useQuery('biz.bookings.days', { venueId, from: now.date, to: addDays(now.date, BOOKING.daysAhead) }, { enabled: later > 0 });
  const askDate = later ? days.data?.find(({ pending }) => pending > 0)?.date : now.date;
  const list = useQuery('biz.bookings.list', { venueId, date: askDate ?? now.date }, { enabled: bookings.pending > 0 || (later > 0 && askDate !== undefined), keepPrevious: true });
  const pending = bookings.pending || later ? (list.data?.bookings.filter(({ status, date }) => status === 'pending' && date === askDate) ?? []) : [];
  const asks = pending[0] ?? (next?.status === 'pending' ? next : undefined);
  const looking = later > 0 && !asks && (days.status === 'loading' || (askDate !== undefined && list.status === 'loading'));
  const stays = now.closedToday && bookings.confirmed > 0;
  const asked = stays || asks !== undefined || looking;
  const badge = plan ? (plan.by === 'trial' ? t('trialBadge', { plan: plan.plan.toUpperCase() }) : plan.plan.toUpperCase()) : null;
  const wide = String(taps.today).length;

  return (
    <>
      <div className="dz-row">
        <OpenPill venueId={venueId} now={now} />
        {badge && plan ? <button type="button" className="dz-plan" data-press="" aria-label={t('plan', { plan: badge })} onPointerDown={() => feel('dotyk')} onClick={() => router.push('biz.plan')}><b>{plan.plan.toUpperCase()}</b>{plan.by === 'trial' ? <small>{t('trialShort')}</small> : null}</button> : null}
        <Key icon="qr" label={t('code')} onPress={(press) => router.push('biz.stands', {}, press)} />
      </div>
      <div className="dz-hero" data-digits={Math.min(4, wide)}>
        <button type="button" className="dz-number" data-press="" onPointerDown={() => feel('dotyk')} onClick={() => router.push('biz.results')}
          aria-label={`${name}, ${taps.today ? `${taps.today} ${t('scansToday', { count: taps.today })}` : t('waiting')}. ${t('results')}`}>
          <Big value={taps.today} unit={taps.today ? t('scansToday', { count: taps.today }) : t('waiting')} share={wide > 2 ? 0.62 : 0.52} note={taps.today && taps.weekAgo ? t('weekAgo', { count: taps.weekAgo }) : undefined} />
        </button>
        <button type="button" className="dz-window" data-press="" aria-label={t('eyes')} onPointerDown={() => feel('dotyk')} onClick={() => router.push('biz.preview')}>
          <Okno photo={venue.cover} kind={venue.kind} hue={venue} home={({ w }) => ({ x: 0, y: 0, w, h: w * (short ? 1.08 : 1.24) })} alive />
        </button>
      </div>
      {short ? null : <Hours venueId={venueId} date={now.date} taps={taps.today} />}
      <div className="dz-matter su-card">
        {stays ? <Way card key="stay" icon="calendar" sub={t('stayText')} onPress={() => router.select('biz.bookings')}>{t('stay', { count: bookings.confirmed })}</Way>
          : asks ? <AskCard key="ask" venueId={venueId} booking={asks} behind={(later || bookings.pending) - 1} {...(later && { day: f.day(asks.date, { now: data.serverNow() }) })} />
          : looking ? <Wait key="ask" blocks={[1.8]} />
          : now.letters ? <Letters key="letters" count={now.letters} />
          : hint ? <Hint key="hint" hint={hint} /> : null}
      </div>
      <div className="dz-two">
        <Button icon="ticket" label={`${t('redeem')}. ${t('redeemText')}`} onPress={() => router.select('biz.redeem')}>{t('redeemShort')}</Button>
        <Button look="quiet" icon="camera" onPress={() => router.push('biz.story-new')}>{t('addStory')}</Button>
      </div>
      {/* What had to give way to something more urgent stays within reach. */}
      {now.letters && (asked || hint) ? <div className="dz-matter su-card">{asked ? <Letters count={now.letters} /> : hint ? <Hint hint={hint} /> : null}</div> : null}
    </>
  );
}

/** Private messages of guests that nobody has answered yet. */
function Letters({ count }: { count: number }) {
  const t = useT(copy);
  return <Way card icon="chat" hue={HUE.reviews} sub={t('lettersText')} onPress={(press) => router.push('biz.letters', {}, press)}>{t('letters', { count })}</Way>;
}

/** Open or not, and one switch that shuts the place for today. */
function OpenPill({ venueId, now }: { venueId: Id; now: BizToday }) {
  const t = useT(copy);
  const f = useFormat();
  const set = useMutation('biz.hours.setToday', {
    optimistic: (change, { closed }) => change('biz.today.get', (day) => ({ ...day, closedToday: closed })),
    onError: (error) => say(describeError(error).title),
  });
  const { open } = now;
  const soon = open.opensAt && f.daysAway(open.opensAt, { now: data.serverNow() }) === 0 ? f.time(open.opensAt) : null;
  const words = now.closedToday ? t('closed')
    : open.why === 'no_hours' ? t('noHours')
    : open.open ? (open.closesAt ? t('until', { time: f.time(open.closesAt) }) : t('open'))
    : open.why === 'closed_today' ? t('open')
    : soon ? t('from', { time: soon }) : t('shut');
  return (
    <div className="dz-open">
      <span key={words} className="k-quick">{words}</span>
      <Switch label={t('venueSwitch')} value={!now.closedToday} onChange={(isOpen) => void set.run({ venueId, closed: !isOpen })} />
    </div>
  );
}

/** Today hour by hour. A day at work ends at five in the morning, so one at night stands after eleven. */
function Hours({ venueId, date, taps }: { venueId: Id; date: string; taps: number }) {
  const t = useT(copy);
  const f = useFormat();
  const [picked, setPicked] = useState<string | null>(null);
  const day = useQuery('biz.results.get', { venueId, from: date, to: date }, { keepPrevious: true });
  const read = useRef(taps);
  const { refetch } = day;
  useEffect(() => {
    if (read.current === taps) return;
    read.current = taps;
    refetch();
  }, [taps, refetch]);
  const cols = useMemo(() => {
    if (!day.data) return null;
    const at = (hour: number) => (hour + 19) % 24;
    const byHour = new Map<number, number>();
    for (const { hour, taps: count } of day.data.hours) byHour.set(at(hour), (byHour.get(at(hour)) ?? 0) + count);
    const now = at(Number(f.time(new Date(data.serverNow()).toISOString()).slice(0, 2)));
    const used = [...byHour].filter(([, count]) => count > 0).map(([hour]) => hour);
    if (!used.length) return null;
    const last = Math.max(now, ...used);
    const first = Math.max(0, last - HOURS + 1, Math.min(...used, last - 7));
    return Array.from({ length: last - first + 1 }, (_, i) => {
      const slot = first + i;
      const hour = (slot + 5) % 24;
      const value = byHour.get(slot) ?? 0;
      return { id: String(slot), name: String(hour), value, now: slot === now, label: `${hour}:00, ${t('scansWord', { count: value })}` };
    });
  }, [day.data, f, t]);
  // Staff may not see the results: then the hours are simply not here.
  if (day.status === 'error' || (day.data && !cols)) return null;
  if (!cols) return <div className="dz-hours" aria-hidden="true" />;
  return <div className="dz-hours"><Dots label={t('hours')} cols={cols} value={picked} onSelect={setPicked} rows={4} idle={t('hours')} of={(count) => t('scansWord', { count })} /></div>;
}

const NO_TRIAL = 'biz.trial.hidden';
const NO_TOUR = 'biz.tour.hidden';

/** On the paper: the other numbers, the week, what has happened today. */
function Rest({ venueId, now, plan }: { venueId: Id; now: BizToday; plan: PlanState | undefined }) {
  const t = useT(copy);
  const f = useFormat();
  const { taps, bookings, coupons, feed } = now;
  const [trial, setTrial] = useState(() => storage.get(NO_TRIAL) === null);
  const [tour, setTour] = useState(() => tourWaits() && storage.get(NO_TOUR) === null);
  const next = bookings.next;
  const left = plan?.by === 'trial' && plan.until ? Math.max(0, Math.ceil((Date.parse(plan.until) - data.serverNow()) / 86_400_000)) : null;
  const hide = (key: string, set: (shown: false) => void) => () => {
    feel('klocek');
    void storage.set(key, '1').catch(() => {});
    set(false);
  };
  return (
    <>
      <Tiles>
        <Tile tall hue={HUE.coupons} icon="ticket" value={coupons.used} name={t('used')} {...(coupons.active > 0 && { note: t('held', { count: coupons.active }) })} onPress={() => router.select('biz.offers')} />
        <Tile hue={HUE.guests} value={taps.newGuests} name={t('fresh')} onPress={() => router.push('biz.results')} />
        <Tile hue={HUE.bookings} value={bookings.guests} name={t('booked')} {...(bookings.confirmed > 0 && { note: next?.status === 'confirmed' ? t('next', { time: next.time }) : t('bookings', { count: bookings.confirmed }) })} onPress={() => router.select('biz.bookings')} />
        {now.points !== undefined ? <Tile wide hue={HUE.points} icon="coin" value={now.points} name={t('points')} onPress={() => router.push('biz.results')} /> : null}
      </Tiles>

      {left !== null && plan ? <Way card icon="crown" hue={HUE.stories} sub={t('trialText')} onPress={(press) => router.push('biz.plan', {}, press)}>{t('trialLeft', { count: left, plan: plan.plan.toUpperCase() })}</Way>
        : plan?.trialAvailable && trial ? (
          <Offer hue={HUE.stories} title={t('tryPro')} text={t('tryProText')} go={t('tryProGo')} onGo={() => router.push('biz.plan')} hide={t('hide')} onHide={hide(NO_TRIAL, setTrial)} />
        ) : null}
      {tour ? <Offer hue={HUE.guests} title={t('tour')} text={t('tourText')} go={t('tourGo')} onGo={() => (setTour(false), sheets.open('biz-tour'))} hide={t('hide')} onHide={() => (tourSeen(), hide(NO_TOUR, setTour)())} /> : null}

      <Week venueId={venueId} date={now.date} today={taps.today} />
      <Part title={t('live')}>
        {feed.length ? (
          <ul className="dz-feed" aria-live="off">
            {feed.slice(0, FEED).map(({ at, kind, title }) => (
              <li key={`${at}${kind}`} className="k-rise" {...barwa(FEED_LOOK[kind][1])}>
                <Wiersz start={<span className="dz-feed-pin"><Icon name={FEED_LOOK[kind][0]} size={20} weight={2.2} /></span>} end={<time>{f.time(at)}</time>} {...(title && { sub: f.pick(title) })}>{t(kind)}</Wiersz>
              </li>
            ))}
          </ul>
        ) : <p className="su-text">{t('quiet')}</p>}
      </Part>
    </>
  );
}
const FEED_LOOK: Record<BizToday['feed'][number]['kind'], readonly [IconName, number]> = {
  tap: ['tap', HUE.scans], first_tap: ['spark', HUE.guests], claim: ['ticket', HUE.points], coupon: ['check', HUE.coupons], booking: ['calendar', HUE.bookings], review: ['star', HUE.reviews], story: ['camera', HUE.stories],
};

/** Something worth knowing once: it can be put away for good. */
function Offer({ hue, title, text, go, onGo, hide, onHide }: { hue: number; title: string; text: string; go: string; onGo(): void; hide: string; onHide(): void }) {
  return (
    <section className="dz-offer k-rise" {...barwa(hue)} aria-label={title}>
      <IconButton icon="close" look="bare" label={hide} onPress={onHide} />
      <h2>{title}</h2>
      <p>{text}</p>
      <Button size="small" onPress={onGo}>{go}</Button>
    </section>
  );
}

/** Seven days as dots. A touched one says its number; the arrow leads to all the results. */
function Week({ venueId, date, today }: { venueId: Id; date: string; today: number }) {
  const t = useT(copy);
  const f = useFormat();
  const [picked, setPicked] = useState<string | null>(null);
  const week = useQuery('biz.results.get', { venueId, from: addDays(date, -6), to: date });
  const cols = useMemo(() => week.data?.days.map((day) => {
    // The day is still running: its number comes from the same place as the big one above.
    const value = day.date === date ? Math.max(day.taps, today) : day.taps;
    const name = day.date === date ? t('today') : f.weekday(((new Date(`${day.date}T12:00:00Z`).getUTCDay() + 6) % 7 + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7, 'short').replace('.', '');
    return { id: day.date, name, value, now: day.date === date, label: `${f.date(day.date, 'weekday')}, ${t('scansWord', { count: value })}` };
  }), [week.data, date, today, f, t]);
  // Staff may not see the results: then the week is simply not here.
  if (week.status === 'error') return null;
  const all = cols?.reduce((sum, { value }) => sum + value, 0) ?? 0;
  if (cols && all === 0) return null;
  const best = cols?.reduce((most, one) => (one.value > most.value ? one : most));
  return (
    <section className="dz-week" aria-label={t('week')} style={{ '--turn': 4 } as CSSProperties}>
      <button type="button" className="su-head" data-press="" aria-label={t('results')} onPointerDown={() => feel('dotyk')} onClick={() => router.push('biz.results')}><h2>{t('week')}</h2><Icon name="next" size={22} weight={2.4} /></button>
      {cols ? <Dots label={t('week')} cols={cols} value={picked} onSelect={setPicked} rows={7} idle={best ? t('best', { day: best.label }) : undefined} of={(count) => t('scansWord', { count })} /> : <div className="dz-week-wait" aria-hidden="true" />}
    </section>
  );
}

const HINT_ICON: Record<BizHint['key'], IconName> = {
  finish_card: 'edit', add_hours: 'clock', add_photo: 'camera', add_menu: 'menu', add_offer: 'tag', order_stand: 'stand', waiting_for_tapi: 'clock',
  answer_bookings: 'calendar', answer_reviews: 'chat', offer_ending: 'tag', trial_ending: 'crown', plan_ending: 'crown', quiet: 'stand',
};

function Hint({ hint }: { hint: BizHint }) {
  const f = useFormat();
  const words = glossary[useLocale()].hint[hint.key];
  const options = { now: data.serverNow() };
  const title = words.title
    .replace('{count}', 'count' in hint ? String(hint.count) : '')
    .replace('{days}', 'days' in hint ? String(hint.days) : '')
    .replace('{time}', 'at' in hint ? f.moment(hint.at, options) : '')
    .replace('{date}', 'at' in hint ? f.date(hint.at, 'long', options) : '');
  const go = (press: Press) => {
    switch (hint.key) {
      case 'answer_bookings': return router.select('biz.bookings');
      case 'answer_reviews': return router.push('biz.reviews', {}, press);
      case 'finish_card': case 'waiting_for_tapi': return router.push('biz.start', {}, press);
      case 'add_hours': return router.push('biz.hours', {}, press);
      case 'add_photo': return router.push('biz.photos', {}, press);
      case 'add_menu': return router.push('biz.menu', {}, press);
      case 'add_offer': return router.push('biz.offer-edit', {}, press);
      case 'offer_ending': return router.push('biz.offer-edit', { offerId: hint.offerId }, press);
      case 'trial_ending': case 'plan_ending': return router.push('biz.plan', {}, press);
      case 'order_stand': case 'quiet': return router.push('biz.stands', {}, press);
    }
  };
  return <Way card icon={HINT_ICON[hint.key]} sub={words.body} onPress={go} morph="biz-hint">{title}</Way>;
}
