import { useEffect, useRef, useState } from 'react';
import type { BizHint, BizToday, Id } from '../../api/contract';
import { data, describeError, useMutation, useQuery } from '../../api';
import { BOOKING } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted, glossary } from '../../i18n/glossary';
import { BigToggle, Block, Count, Empty, Line, Pair, say, Screen, Stack, Text, TextButton, Wait, Word, type BlockHandle, type Press } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { AskCard } from '../rezerwacje/AskCard';
import { addDays } from '../rezerwacje/Bookings';
import { GoodNews, useGoodNews, VenueStatus } from '../start/Status';
import { copy } from './copy';
import { useShort } from './short';
import { Trouble, useHere, useLostAccess } from './venue';
import './dzis.css';

const SHAPE = [1.62, 1.02, 0.4] as const;

export default function Today({ active }: ScreenProps<'biz.today'>) {
  const t = useT(copy);
  const here = useHere();
  const [news, seen] = useGoodNews(here.venue);
  if (here.status === 'loading' || (here.id === null && here.mine.length > 0)) return <Screen><Wait blocks={SHAPE} /></Screen>;
  if (here.status === 'error') return <Screen><Trouble error={here.error} onAgain={here.again} /></Screen>;
  if (!here.venue || !here.id) {
    return <Screen><Empty title={t('none')} next={{ name: t('find'), onPress: () => router.push('biz.start') }}>{t('noneText')}</Empty></Screen>;
  }
  const { venue } = here;
  if (venue.access !== 'active' || venue.status !== 'verified') return <VenueStatus venue={venue} many={here.mine.length > 1} />;
  if (news) return <GoodNews venue={venue} onDone={seen} />;
  return <Day key={here.id} venueId={here.id} name={venue.name} active={active} />;
}

function Day({ venueId, name, active }: { venueId: Id; name: string; active: boolean }) {
  const t = useT(copy);
  const today = useQuery('biz.today.get', { venueId });
  useLostAccess(today.error);
  const old = today.status === 'ready' && today.old;
  const told = useRef(false);
  useEffect(() => {
    if (!old || !active) return void (told.current = told.current && old);
    if (!told.current) say(t('oldData'));
    told.current = true;
  }, [old, active, t]);

  return (
    <Screen>
      {today.status === 'loading' ? <Wait blocks={SHAPE} /> : today.status === 'error' ? <Trouble error={today.error} onAgain={today.refetch} /> : <Blocks venueId={venueId} name={name} now={today.data} />}
      {today.status === 'ready' ? (
        <div className="dz-name" data-tone="number">
          <TextButton label={t('change', { name })} onPress={() => sheets.open('biz-venues')}>{name}</TextButton>
        </div>
      ) : null}
    </Screen>
  );
}

function Blocks({ venueId, name, now }: { venueId: Id; name: string; now: BizToday }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const short = useShort();
  const number = useRef<BlockHandle>(null);
  const before = useRef(now.taps.today);
  const [fallen, setFallen] = useState(0);
  const { taps, bookings, coupons, hint } = now;

  // Somebody has just tapped: the ball falls into the number, the block gives way. The number itself is felt in the hand.
  useEffect(() => {
    const more = taps.today > before.current;
    before.current = taps.today;
    if (!more || document.hidden) return;
    setFallen((n) => n + 1);
    const timer = setTimeout(() => {
      number.current?.hit(150, 60, 150, 60);
    }, 380);
    return () => clearTimeout(timer);
  }, [taps.today]);

  const last = now.feed[0];
  const lastWord = last && t(({ first_tap: 'newGuest', tap: 'tap', coupon: 'coupon', booking: 'booking', review: 'review' } as const)[last.kind], { time: f.time(last.at) });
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
  const main = stays ? 'stay' : asks ? 'ask' : looking ? 'looking' : hint ? 'hint' : null;

  return (
    <>
      {fallen ? <i key={fallen} className="dz-dot" data-tone="action" aria-hidden="true" /> : null}
      <Stack>
        <Block
          ref={number}
          tone="number"
          grow={short ? 1.35 : 1.62}
          pad="16px 18px 14px"
          morph="biz-results"
          label={`${name}, ${taps.today ? `${taps.today} ${t('tapsToday', { count: taps.today })}` : `${t('waiting')} ${t('waitingFor')}`}. ${t('results')}`}
          onPress={(press) => router.push('biz.results', {}, press)}
        >
          <Pair><span className="dz-gap">{name}</span><span>{taps.today ? t('tapsToday', { count: taps.today }) : ''}</span></Pair>
          {taps.today ? <Count value={taps.today} align="middle" valign="middle" style={{ margin: '4px 0' }} /> : <Word align="middle" valign="middle">{t('waiting')}</Word>}
          {taps.today ? null : <Text align="middle">{t('waitingFor')}</Text>}
          {short ? null : <Pair kind="small"><span>{lastWord}</span><span>{taps.weekAgo ? t('weekAgo', { count: taps.weekAgo }) : ''}</span></Pair>}
        </Block>
        {main === 'ask' && asks ? <AskCard key="ask" venueId={venueId} booking={asks} behind={(later || bookings.pending) - 1} {...(later && { day: f.day(asks.date, { now: data.serverNow() }) })} grow={short ? 1.75 : 1.42} /> : null}
        {main === 'looking' ? <Block key="ask" tone="card" grow={short ? 1.75 : 1.42} /> : null}
        {main === 'stay' ? (
          <Block key="stay" tone="card" grow={0.8} onPress={() => router.select('biz.bookings')}><Word valign="middle">{t('stay', { count: bookings.confirmed })}</Word></Block>
        ) : null}
        {main === 'hint' && hint ? <Hint key="hint" hint={hint} /> : null}
        {!short && (bookings.confirmed || coupons.used) ? <Line grow={0.42}>
          {bookings.confirmed ? <Block pad="10px 14px" onPress={() => router.select('biz.bookings')}><Word align="middle" valign="middle" lines={1} maxSize={30}>{next?.status === 'confirmed' ? `${next.time} ${next.name.split(' ')[0]}` : t('bookings', { count: bookings.confirmed })}</Word></Block> : null}
          {coupons.used ? <Block pad="10px 14px" onPress={(press) => router.push('biz.results', {}, press)}><Word align="middle" valign="middle" maxSize={30}>{counted(locale, coupons.used, 'coupon')}</Word></Block> : null}
        </Line> : null}
        <OpenSwitch venueId={venueId} now={now} />
      </Stack>
    </>
  );
}

function OpenSwitch({ venueId, now }: { venueId: Id; now: BizToday }) {
  const t = useT(copy);
  const f = useFormat();
  const set = useMutation('biz.hours.setToday', {
    optimistic: (change, { closed }) => change('biz.today.get', (day) => ({ ...day, closedToday: closed })),
    onError: (error) => say(describeError(error).title),
  });
  const { open } = now;
  const word = open.why === 'no_hours' ? t('noHours') : open.open || (now.closedToday === false && open.why === 'closed_today') ? t('open') : open.opensAt && f.daysAway(open.opensAt, { now: data.serverNow() }) === 0 ? t('from', { time: f.time(open.opensAt) }) : t('shut');
  return (
    <BigToggle
      grow={0.52}
      label={t('venueSwitch')}
      value={!now.closedToday}
      onChange={(isOpen) => void set.run({ venueId, closed: !isOpen })}
      on={[word, t('close')]}
      off={[t('reopen'), t('closed')]}
    />
  );
}

/** One thing worth doing now, straight to the place where it is done. */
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
  return (
    <Block tone="card" grow={1} morph="biz-hint" onPress={go} pad="16px 20px">
      <Word valign="middle">{title}</Word>
    </Block>
  );
}
