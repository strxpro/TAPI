/** „Punkty”: what is in the pocket, what the points can buy, the album of places, and where points come from. */
import { useEffect, useState } from 'react';
import { data, useCountdown, useQuery, useTown } from '../../api';
import type { Booking, Claim, LedgerEntry, Offer, Session, Streak, VenuePin } from '../../api/contract';
import { POINTS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, Offline, Photo, PinShape, pinPath, pressOf, Problem, TextButton, Wait, Wiersz, ZnakLokalu } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { CardProps } from '../../shell/cards';
import { barwa } from '../../theme';
import { useLooked, useShown } from '../nagrody/seen';
import { Group, Row } from '../ustawienia/parts';
import { copy } from './copy';
import { Going, Outside, Who } from './parts';

/** Rows before „Pokaż jeszcze”; what is still out of reach: the nearest, not a catalogue. */
const READY = 4;
const NEAR = 3;
/** Two rows of the album first. */
const PAGE = 8;
/** A town with hundreds of places is looked through on the map. */
const ALBUM = 60;
const WEEKS = 8;

export default function Points({ session, active }: CardProps) {
  const { me } = session;
  return me?.termsAccepted && !me.blocked ? <Own session={session} active={active} /> : <><Outside session={session} /><Ways /></>;
}

function Own({ session, active }: { session: Session; active: boolean }) {
  const t = useT(copy);
  const { legal } = glossary[useLocale()];
  const me = session.me;
  const points = useQuery('points.get');
  const balance = points.data?.balance;
  const shown = useShown(balance ?? 0, active);
  useLooked(balance === undefined ? undefined : me?.id, shown);
  if (points.status === 'loading') return <Wait rows={5} />;
  if (points.status === 'error') return points.error.code === 'offline' ? <Offline onAgain={points.refetch} /> : <Problem title={t('pointsFailed')} onAgain={points.refetch}>{t('again')}</Problem>;
  return (
    <div className="me-card">
      {me?.deletion ? <Going deletion={me.deletion} /> : null}
      <Pocket />
      <Afford balance={points.data.balance} />
      <Album />
      <Ways streak={points.data.streak} />
      <History />
      <Group note={`${legal.noPointsForReviews} ${legal.alcohol}`}>
        <Row icon="people" hue={293} sub={t('inviteText')} onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('invite')}</Row>
      </Group>
    </div>
  );
}

/* ─────────────────────────────────────────────── what is already yours ── */

function CouponRow({ claim, onOver }: { claim: Claim; onOver(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  const over = left <= 0;
  useEffect(() => { if (over) onOver(); }, [over, onOver]);
  if (over) return null;
  return (
    <Wiersz picture={claim.venue.cover} kind={claim.venue.kind} hue={claim.venue} code={claim.code && `${claim.code.slice(0, 3)} ${claim.code.slice(3)}`} morph={`claim-${claim.id}`}
      sub={<Who venue={claim.venue} note={t('left', { time: f.countdown(left) })} />} onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)}>
      {f.pick(claim.title)}
    </Wiersz>
  );
}
function TableRow({ booking }: { booking: Booking }) {
  const t = useT(copy);
  const f = useFormat();
  const day = f.day(booking.date, { now: data.serverNow() });
  return (
    <Wiersz picture={booking.venue.cover} kind={booking.venue.kind} hue={booking.venue} end={f.time(booking.time)} morph={`booking-${booking.id}`}
      sub={<Who venue={booking.venue} {...(booking.status === 'pending' && { note: t('waiting') })} />} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)}>
      {`${day.charAt(0).toUpperCase()}${day.slice(1)}, ${t('people', { count: booking.party })}`}
    </Wiersz>
  );
}

/** Coupons that run now and the nearest table. Nothing there: no heading either. */
function Pocket() {
  const t = useT(copy);
  const claims = useQuery('coupons.mine', { status: 'active' });
  const bookings = useQuery('bookings.mine', { when: 'upcoming' });
  const now = data.serverNow();
  const live = claims.data?.items.filter(({ expiresAt }) => Date.parse(expiresAt) > now) ?? [];
  const tables = (bookings.data?.items ?? []).filter(({ status, endsAt }) => (status === 'confirmed' || status === 'pending') && Date.parse(endsAt) > now).slice(0, 2);
  if (!live.length && !tables.length) return null;
  return (
    <Group title={t('pocket')}>
      {live.map((claim) => <CouponRow key={claim.id} claim={claim} onOver={claims.refetch} />)}
      {tables.map((booking) => <TableRow key={booking.id} booking={booking} />)}
    </Group>
  );
}

/* ───────────────────────────────────────────────── what the points can buy ── */

const show = async (offer: Offer) => {
  const taken = await sheets.ask('offer', { offerId: offer.id, venueId: offer.venue.id });
  if (taken) router.push('guest.claim', { claimId: taken.claimId });
};

function Prize({ offer, balance }: { offer: Offer; balance: number }) {
  const t = useT(copy);
  const f = useFormat();
  const ready = offer.my.canClaim;
  return (
    <Wiersz picture={offer.photo ?? offer.venue.cover} kind={offer.venue.kind} hue={offer.venue} dim={!ready} end={offer.cost ? f.number(offer.cost) : t('free')}
      label={`${f.pick(offer.title)}, ${offer.venue.name}, ${offer.cost ? f.points(offer.cost) : t('free')}${ready ? '' : `, ${t('missing', { points: f.points(offer.cost - balance) })}`}`}
      sub={<Who venue={offer.venue} note={ready ? null : t('missing', { points: f.points(offer.cost - balance) })} />} onPress={() => void show(offer)}>
      {f.pick(offer.title)}
    </Wiersz>
  );
}

function Afford({ balance }: { balance: number }) {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const [whole, setWhole] = useState(false);
  const ready = useQuery('coupons.list', { claimable: true, town: town.id });
  const all = useQuery('coupons.list', { town: town.id });
  if (ready.status === 'loading' || all.status === 'loading') return <Group title={t('afford')}><Wait rows={3} /></Group>;
  if (ready.status === 'error' || all.status === 'error') {
    return <Problem title={t('prizesFailed')} onAgain={() => { ready.refetch(); all.refetch(); }}>{t('again')}</Problem>;
  }
  const now = [...ready.data.items].sort((a, b) => a.cost - b.cost);
  const near = all.data.items.filter(({ my, cost }) => my.why === 'points' && cost > balance).sort((a, b) => a.cost - b.cost).slice(0, NEAR);
  if (!now.length && !near.length) {
    return (
      <Group title={t('noPrizes')} note={t('noPrizesText', { town: f.pick(town.name) })}>
        <Button size="small" look="soft" icon="pin" onPress={() => void sheets.open('town', {})}>{t('otherTown')}</Button>
      </Group>
    );
  }
  return (
    <>
      {now.length ? (
        <Group title={t('afford')}>
          {(whole ? now : now.slice(0, READY)).map((offer) => <Prize key={offer.id} offer={offer} balance={balance} />)}
          {!whole && now.length > READY ? <TextButton onPress={() => setWhole(true)}>{t('morePrizes', { count: now.length - READY })}</TextButton> : null}
        </Group>
      ) : null}
      {near.length ? <Group title={t('soon')}>{near.map((offer) => <Prize key={offer.id} offer={offer} balance={balance} />)}</Group> : null}
    </>
  );
}

/* ────────────────────────────────────────────────────────────── the album ── */

const SLOT = 64;
const SHAPE = { clipPath: `path('${pinPath(SLOT)}')` };

function Slot({ pin }: { pin: VenuePin }) {
  const t = useT(copy);
  return (
    <button type="button" className="me-slot" data-press="" data-seen={pin.visited || undefined} data-morph={`venue-${pin.id}`} {...barwa(pin)} aria-label={t(pin.visited ? 'albumSeen' : 'albumNew', { name: pin.name })}
      onClick={(event) => { feel('dotyk'); router.push('guest.venue', { venueId: pin.id }, pressOf(event, event.currentTarget, `venue-${pin.id}`)); }}>
      <span className="me-slot-pin">
        {pin.visited ? <span style={SHAPE}><Photo photo={pin.cover ?? null} /></span> : <PinShape size={SLOT} />}
        <ZnakLokalu venue={pin} size={pin.visited ? 30 : 32} rim={pin.visited} />
      </span>
      <small>{pin.name}</small>
    </button>
  );
}

/** Every place of the town as a pin: discovered ones are full, the rest is a dashed line that waits. */
function Album() {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const pins = useQuery('venues.pins', { town: town.id }).data?.filter((pin) => !pin.listed);
  const quarters = useQuery('map.stats', { town: town.id }).data?.my?.quarters;
  const [whole, setWhole] = useState(false);
  if (!pins?.length) return null;
  const seen = pins.filter(({ visited }) => visited);
  const rest = pins.filter(({ visited }) => !visited);
  // Some of what is missing always stands beside what is there.
  const few = Math.max(PAGE - rest.length, Math.min(seen.length, PAGE - 3));
  const shown = whole ? [...seen, ...rest].slice(0, ALBUM) : [...seen.slice(0, few), ...rest].slice(0, PAGE);
  return (
    <Group title={t('album')} aside={<b className="me-of">{t('albumOf', { seen: seen.length, all: pins.length })}</b>}>
      <p className="me-lead">{f.pick(town.name)}. {rest.length ? t('albumLeft', { count: rest.length }) : t('albumDone')}</p>
      <div className="me-album">{shown.map((pin) => <Slot key={pin.id} pin={pin} />)}</div>
      {!whole && pins.length > PAGE ? <TextButton onPress={() => setWhole(true)}>{t('albumMore')}</TextButton> : null}
      {quarters?.all ? <Row icon="map" hue={195} sub={t('quartersOf', { seen: quarters.seen, count: quarters.all })} onPress={() => router.select('guest.map')}>{t('quarters')}</Row> : null}
      {seen.length ? <Row icon="crown" hue={78} onPress={(press) => router.push('guest.visits', {}, press)}>{t('albumAll')}</Row> : null}
    </Group>
  );
}

/* ─────────────────────────────────────────────────── where points come from ── */

function Ways({ streak }: { streak?: Streak }) {
  const t = useT(copy);
  const ways = [
    [`+${POINTS.visit + POINTS.firstVisit}`, t('forFirst'), 172], [`+${POINTS.visit}`, t('forNext'), 78], [t('upTo', { points: POINTS.streakMax }), t('forWeeks'), 293],
  ] as const;
  const full = !streak || streak.weeks === 0 ? 0 : Math.min(streak.weeks, streak.thisWeek ? WEEKS : WEEKS - 1);
  return (
    <Group title={t('ways')}>
      <ul className="me-ways">{ways.map(([points, text, hue]) => <li key={text} {...barwa(hue)}><b>{points}</b><small>{text}</small></li>)}</ul>
      {streak ? (
        <div className="me-weeks" {...barwa(293)}>
          <p><b>{streak.weeks ? t('weeks', { count: streak.weeks }) : t('noStreak')}</b> {t(!streak.weeks ? 'weekStart' : streak.thisWeek ? 'weekSafe' : 'weekDue')}</p>
          <span aria-hidden="true">{Array.from({ length: WEEKS }, (_, i) => <PinShape key={i} size={28} className={i < full ? 'me-week' : 'me-week-off'} />)}</span>
        </div>
      ) : null}
    </Group>
  );
}

const REASON = { visit: 'rVisit', first_visit: 'rFirst', streak: 'rStreak', claim: 'rClaim', refund: 'rRefund', adjust: 'rAdjust' } as const;

function Entry({ entry }: { entry: LedgerEntry }) {
  const t = useT(copy);
  const f = useFormat();
  const why = entry.note || t(REASON[entry.reason]);
  const { venue } = entry;
  return (
    <Wiersz start={venue ? <ZnakLokalu venue={venue} size={44} /> : <span className="me-coin" {...barwa(78)}><Icon name="coin" size={24} /></span>} end={`${entry.points > 0 ? '+' : ''}${f.number(entry.points)}`}
      sub={`${venue ? `${why}, ` : ''}${f.day(entry.at, { now: data.serverNow() })}`} {...(venue && { onPress: (press) => router.push('guest.venue', { venueId: venue.id }, press) })}>
      {venue?.name ?? why}
    </Wiersz>
  );
}

function History() {
  const t = useT(copy);
  const list = useQuery('points.ledger', { limit: 3 }).data?.items;
  if (!list) return null;
  return (
    <Group title={t('history')} {...(!list.length && { note: t('noHistory') })}>
      {list.map((entry) => <Entry key={entry.id} entry={entry} />)}
      <Row icon="coin" hue={78} onPress={(press) => router.push('guest.points', {}, press)}>{t('wholeHistory')}</Row>
    </Group>
  );
}
