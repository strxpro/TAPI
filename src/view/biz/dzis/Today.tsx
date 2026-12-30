/** „Dzisiaj u ciebie”: hand over a reward, answer a booking, see today's numbers. Everything else is one touch deeper. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { BizHint, BizToday, Id } from '../../api/contract';
import { data, describeError, useMutation, useQuery } from '../../api';
import { BOOKING } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Bars, Block, Empty, Icon, Line, PageHead, say, Screen, Stat, Switch, Wait, type IconName, type Press } from '../../kit';
import { calm } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { AskCard } from '../rezerwacje/AskCard';
import { addDays } from '../rezerwacje/day';
import { GoodNews, useGoodNews, VenueStatus } from '../start/Status';
import { copy } from './copy';
import { Trouble, useHere, useLostAccess } from './venue';
import './dzis.css';

/** What will come: the big card, two rows of numbers, the week. */
const SHAPE = [0.9, [1, 1], [1, 1], 1.9] as const;
/** Events of today that are seen at once. */
const FEED = 6;
const turn = (n: number) => ({ '--turn': n }) as CSSProperties;

export default function Today({ active, entryKey }: ScreenProps<'biz.today'>) {
  const t = useT(copy);
  const here = useHere();
  const [news, seen] = useGoodNews(here.venue);
  if (here.status === 'loading' || (here.id === null && here.mine.length > 0)) return <Screen><PageHead title={t('title')} /><Wait blocks={SHAPE} /></Screen>;
  if (here.status === 'error') return <Screen><PageHead title={t('title')} /><Trouble error={here.error} onAgain={here.again} /></Screen>;
  if (!here.venue || !here.id) {
    return <Screen><PageHead title={t('title')} /><Empty title={t('none')} next={{ name: t('find'), onPress: () => router.push('biz.start') }}>{t('noneText')}</Empty></Screen>;
  }
  const { venue } = here;
  if (venue.access !== 'active' || venue.status !== 'verified') return <VenueStatus venue={venue} many={here.mine.length > 1} />;
  if (news) return <GoodNews venue={venue} entryKey={entryKey} onDone={seen} />;
  return <Day key={here.id} venueId={here.id} name={venue.name} plan={here.owner ? venue.plan : null} active={active} entryKey={entryKey} />;
}

function Day({ venueId, name, plan, active, entryKey }: { venueId: Id; name: string; plan: string | null; active: boolean; entryKey: string }) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const today = useQuery('biz.today.get', { venueId });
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

  return (
    <Screen scroll scrollRef={box}>
      <PageHead
        title={t('title')}
        small={name}
        eyebrow={(
          <span className="dz-top">
            <button type="button" className="dz-name" data-press="" aria-label={t('change', { name })} onClick={() => sheets.open('biz-venues')}>
              <span>{name}</span><Icon name="down" size={12} weight={2.4} />
            </button>
            {plan ? <button type="button" className="k-tag dz-plan" data-press="" aria-label={t('plan', { plan: plan.toUpperCase() })} onClick={() => router.push('biz.plan')}>{plan.toUpperCase()}</button> : null}
          </span>
        )}
      />
      {today.status === 'loading' ? <Wait blocks={SHAPE} /> : today.status === 'error' ? <Trouble error={today.error} onAgain={today.refetch} /> : <Desk venueId={venueId} name={name} now={today.data} />}
    </Screen>
  );
}

function Desk({ venueId, name, now }: { venueId: Id; name: string; now: BizToday }) {
  const t = useT(copy);
  const f = useFormat();
  const { taps, bookings, coupons, hint, feed } = now;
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

  return (
    <>
      <OpenLine venueId={venueId} now={now} />
      <Redeem />
      {stays ? <Todo key="stay" icon="calendar" title={t('stay', { count: bookings.confirmed })} text={t('stayText')} onPress={() => router.select('biz.bookings')} />
        : asks ? <AskCard key="ask" venueId={venueId} booking={asks} behind={(later || bookings.pending) - 1} {...(later && { day: f.day(asks.date, { now: data.serverNow() }) })} />
        : looking ? <Wait key="ask" blocks={[1.8]} />
        : hint ? <Hint key="hint" hint={hint} /> : null}
      <Line className="k-rise" style={turn(2)}>
        <Scans name={name} taps={taps} />
        <Stat name={t('used')} value={coupons.used} {...(coupons.active > 0 && { note: t('held', { count: coupons.active }) })} onPress={() => router.select('biz.offers')} label={`${t('used')}: ${coupons.used}`} />
      </Line>
      <Line className="k-rise" style={turn(3)}>
        <Stat name={t('fresh')} value={taps.newGuests} />
        <Stat
          name={t('booked')}
          value={bookings.guests}
          {...(bookings.confirmed > 0 && { note: next?.status === 'confirmed' ? t('next', { time: next.time }) : t('bookings', { count: bookings.confirmed }) })}
          onPress={() => router.select('biz.bookings')}
          label={`${t('booked')}: ${bookings.guests}`}
        />
      </Line>
      <Week venueId={venueId} date={now.date} today={taps.today} />
      <section className="dz-card k-rise" style={turn(5)} aria-label={t('live')}>
        <p className="k-eyebrow dz-live">{t('live')}<i className="k-live" /></p>
        {feed.length ? (
          <ul>
            {feed.slice(0, FEED).map(({ at, kind }) => (
              <li key={`${at}${kind}`} className="k-rise"><time>{f.time(at)}</time><span>{t(kind)}</span></li>
            ))}
          </ul>
        ) : <p className="dz-quiet">{t('quiet')}</p>}
      </section>
    </>
  );
}

/** Open or not, and one switch that shuts the place for today. */
function OpenLine({ venueId, now }: { venueId: Id; now: BizToday }) {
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
    <div className="dz-open" data-open={(!now.closedToday && open.open) || undefined}>
      <i aria-hidden="true" />
      <span key={words} className="k-quick">{words}</span>
      <Switch label={t('venueSwitch')} value={!now.closedToday} onChange={(isOpen) => void set.run({ venueId, closed: !isOpen })} />
    </div>
  );
}

/** The main thing of the day. The little beam passes over the code as it did in the first drawing. */
function Redeem() {
  const t = useT(copy);
  return (
    <Block tone="yes" pad={15} className="dz-redeem k-rise" onPress={() => router.select('biz.redeem')} label={`${t('redeem')}. ${t('redeemText')}`}>
      <span className="dz-redeem-in">
        <span className="dz-code"><Icon name="qr" size={22} weight={1.8} /><i /></span>
        <span><b>{t('redeem')}</b><small>{t('redeemText')}</small></span>
        <Icon name="next" size={18} weight={2} />
      </span>
    </Block>
  );
}

function Scans({ name, taps }: { name: string; taps: BizToday['taps'] }) {
  const t = useT(copy);
  const card = useRef<HTMLDivElement>(null);
  const before = useRef(taps.today);
  // Somebody has just scanned: the card nods and the number runs. The number itself is felt in the hand.
  useEffect(() => {
    const more = taps.today > before.current;
    before.current = taps.today;
    if (!more || document.hidden || calm()) return;
    const skin = card.current?.querySelector('.k-skin');
    skin?.animate([{ transform: 'scale(1)' }, { transform: 'scale(.965)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
  }, [taps.today]);
  return (
    <div ref={card} className="dz-fill">
      <Stat
        name={t('scans')}
        value={taps.today}
        note={taps.today ? (taps.weekAgo ? t('weekAgo', { count: taps.weekAgo }) : undefined) : t('waiting')}
        label={`${name}, ${taps.today ? `${taps.today} ${t('scansToday', { count: taps.today })}` : t('waiting')}. ${t('results')}`}
        onPress={(press) => router.push('biz.results', {}, press)}
      />
    </div>
  );
}

/** Seven days as bars. A touched one says its number; the arrow leads to all the results. */
function Week({ venueId, date, today }: { venueId: Id; date: string; today: number }) {
  const t = useT(copy);
  const f = useFormat();
  const [picked, setPicked] = useState<string | null>(null);
  const week = useQuery('biz.results.get', { venueId, from: addDays(date, -6), to: date });
  const bars = useMemo(() => week.data?.days.map((day) => {
    // The day is still running: its number comes from the same place as the big one above.
    const value = day.date === date ? Math.max(day.taps, today) : day.taps;
    const name = day.date === date ? t('today') : f.weekday(((new Date(`${day.date}T12:00:00Z`).getUTCDay() + 6) % 7 + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7, 'short').replace('.', '');
    return { id: day.date, name, value, label: `${f.date(day.date, 'weekday')}, ${t('scansWord', { count: value })}` };
  }), [week.data, date, today, f, t]);
  // Staff may not see the results: then the week is simply not here.
  if (week.status === 'error') return null;
  const all = bars?.reduce((sum, { value }) => sum + value, 0) ?? 0;
  if (bars && all === 0) return null;
  const best = bars?.reduce((most, one) => (one.value > most.value ? one : most));
  return (
    <section className="dz-card k-rise" style={turn(4)} aria-label={t('week')}>
      <header>
        <p className="k-eyebrow">{t('week')}</p>
        <button type="button" className="dz-more" data-press="" aria-label={t('results')} onClick={() => router.push('biz.results')}><Icon name="next" size={16} weight={2} /></button>
      </header>
      {bars ? <Bars label={t('week')} bars={bars} value={picked ?? best?.id ?? null} onSelect={setPicked} height={128} /> : <div className="dz-bars-wait" aria-hidden="true" />}
    </section>
  );
}

/** One thing worth doing now, straight to the place where it is done. */
function Todo({ icon, title, text, onPress, morph }: { icon: IconName; title: string; text: ReactNode; onPress(press: Press): void; morph?: string }) {
  return (
    <Block pad="13px 15px" className="dz-todo k-rise" onPress={onPress} {...(morph && { morph })}>
      <span className="dz-todo-in">
        <span className="k-square"><Icon name={icon} size={17} /></span>
        <span><b>{title}</b><small>{text}</small></span>
        <Icon name="next" size={16} weight={2} />
      </span>
    </Block>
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
  return <Todo icon={HINT_ICON[hint.key]} title={title} text={words.body} onPress={go} morph="biz-hint" />;
}
