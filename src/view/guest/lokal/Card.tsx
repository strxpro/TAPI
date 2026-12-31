/** What matters before going: is it open, is it good, how to get there, a table. Everything on the first screen. */
import { useRef } from 'react';
import { data, minutesOnFoot, requireSession, useQuery, useSession } from '../../api';
import type { DateKey, PlanPlaceRef, PlanRequest, VenueDetail } from '../../api/contract';
import { open as phone } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { kindText } from '../../i18n/kind';
import { Button, feel, Icon, IconWord, useAct } from '../../kit';
import { pressOf } from '../../kit/press';
import { calm } from '../../motion';
import { router, sheets } from '../../shell/app';
import { copy } from './copy';
import type { Shown } from './Head';
import { Here } from './Here';
import { isHoliday } from '../../api/holiday';
import { average, todayAt, useFollow, useKeep, useMetres, useOpenWords } from './parts';

/** The way there: the same sheet as on the map. */
export const goThere = (venue: { lat: number; lng: number; name: string }, distanceM: number | null): void => void sheets.open('way', { lat: venue.lat, lng: venue.lng, name: venue.name, distanceM });

const EVENING = '23:00';
const clock = (timeZone: string): string => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(data.serverNow());

/** A venue without bookings still has a second big button: it joins the plan of today, or begins one. */
export function useToPlan(venue: Shown) {
  const t = useT(copy);
  const made = useRef<string | null>(null);
  const act = useAct(async () => {
    const plan = await requireSession(() => data.call('plans.today', {}), 'plan');
    if (plan === undefined) return false;
    const zone = venue.timezone ?? 'Europe/Warsaw';
    const now = clock(zone);
    const today: DateKey = todayAt({ timezone: zone });
    const request: PlanRequest = plan?.draft.request ?? {
      date: today, from: now < '22:00' ? now : '10:00', to: EVENING, moods: [], pace: 'normal', budgetGrosze: null, start: null, seed: 1, ...(venue.town && { town: venue.town.id }),
    };
    const stops: PlanPlaceRef[] = (plan?.draft.stops ?? []).map(({ place: { type, id, stayMin, day } }) => ({ type, id, ...(stayMin && { stayMin }), ...(day && { day }) }));
    if (stops.some((stop) => stop.type === 'venue' && stop.id === venue.id)) {
      made.current = plan?.id ?? null;
      return true;
    }
    const day = plan ? Math.max(0, Math.round((Date.parse(`${today}T12:00:00Z`) - Date.parse(`${request.date}T12:00:00Z`)) / 86_400_000)) : 0;
    // A list of stops goes day by day.
    const before = stops.filter((stop) => (stop.day ?? 0) <= day);
    const after = stops.filter((stop) => (stop.day ?? 0) > day);
    const done = await data.write('plans.save', { ...(plan && { planId: plan.id }), name: plan?.name ?? t('planToday'), request, stops: [...before, { type: 'venue', id: venue.id, ...(day && { day }) }, ...after] }, { reason: 'plan' });
    if (done.ok) made.current = done.value.id;
    return done;
  }, { done: t('inPlan'), back: false });
  return { act, open: () => made.current && router.push('guest.plan', { planId: made.current }) };
}

export function Card({ venue, refetch, onHours, onTable }: { venue: Shown; refetch(): void; onHours(): void; onTable(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const w = glossary[locale];
  const open = useOpenWords(venue, refetch);
  const { on: saved, keep } = useKeep(venue);
  const follow = useFollow(venue);
  const metres = useMetres(venue);
  const plan = useToPlan(venue);
  const whole = venue.offers !== undefined;
  const books = venue.booking ? true : whole ? false : venue.takesBookings;
  const { rating, priceLevel, phone: number } = venue;
  const website = venue.links?.website;
  const signedIn = Boolean(useSession()?.me);
  const table = useQuery('bookings.mine', { when: 'upcoming' }, { enabled: signedIn && books }).data?.items
    .find((one) => one.venue.id === venue.id && (one.status === 'confirmed' || one.status === 'pending'));
  // We know its usual week, not what hangs on the door on New Year's Eve.
  const festive = venue.listed && venue.open.why === 'hours' && isHoliday(todayAt({ timezone: venue.timezone ?? 'Europe/Warsaw' }), venue.town?.country ?? 'PL');
  const known = venue.open.why !== 'no_hours';
  const far = metres === null ? null : minutesOnFoot(metres) <= 40 ? t('walk', { count: minutesOnFoot(metres) }) : f.distance(metres);
  const line = [kindText(venue, locale), far ?? venue.district].filter(Boolean).join(', ');
  const more = [venue.my?.nextTapAt ? t('scanned') : null, venue.mine ? t('yours') : null, venue.popular ? t('popular') : null, venue.sponsored ? w.legal.ad : null, venue.sample ? t('example') : null].filter((one): one is string => one !== null);
  return (
    <>
      {venue.preview || more.length ? (
        <p className="l-tags">
          {venue.preview ? <span><Icon name="eye" size={15} weight={2.2} />{t('onlyYou')}</span> : null}
          {more.map((tag) => <span key={tag}>{tag}</span>)}
        </p>
      ) : null}
      <div className="l-facts">
        <button type="button" className="l-open" data-press="" data-now={open.now || undefined} disabled={!whole || !known} onClick={() => { feel('dotyk'); onHours(); }}>
          <b>{open.text}</b>
          <span>{line}{priceLevel ? <span className="k-price" role="img" aria-label={t('price', { level: priceLevel })}>{[1, 2, 3].map((n) => <i key={n} data-on={n <= priceLevel || undefined} />)}</span> : null}</span>
        </button>
        {venue.listed ? null : <button type="button" className="l-rate" data-press="" aria-label={rating ? `${t('starsOf', { stars: average(f, rating.average) })}, ${t('reviewsCount', { count: rating.count })}` : undefined} onClick={(event) => router.push('guest.reviews', { venueId: venue.id }, pressOf(event, event.currentTarget))}>
          <b data-word={rating ? undefined : ''}>{rating ? average(f, rating.average) : venue.isNew ? t('fresh') : t('reviews')}</b>
          <u>{rating ? t('reviewsCount', { count: rating.count }) : t('noReviewsYet')}</u>
        </button>}
      </div>
      {festive ? <p className="l-given l-fest">{t('holiday')}</p> : null}
      <div className="l-do">
        <Button icon="near" onPress={() => goThere(venue, metres)}>{t('route')}</Button>
        {table ? <Button look="full" icon="calendar" morph={`booking-${table.id}`} label={t('yourTable')} onPress={(press) => router.push('guest.booking', { bookingId: table.id }, press)}>{t('tableTime', { time: f.time(table.time) })}</Button>
          : books ? <Button look="full" icon="calendar" onPress={onTable}>{t('tableShort')}</Button>
            : <Button look="full" icon={plan.act.state === 'done' ? 'check' : 'plus'} act={plan.act.state === 'done' ? undefined : plan.act} onPress={plan.act.state === 'done' ? plan.open : undefined}>{t(plan.act.state === 'done' ? 'inPlan' : 'toPlan')}</Button>}
      </div>
      <div className="l-icons">
        <IconWord icon="bookmark" on={saved} onPress={keep}>{t(saved ? 'saved' : 'save')}</IconWord>
        <IconWord icon="bell" on={follow.on} onPress={() => void follow.set(!follow.on)}>{t(follow.on ? 'following' : 'follow')}</IconWord>
        {number ? <IconWord icon="phone" onPress={() => void phone.phone(number)}>{t('call')}</IconWord> : null}
        {website ? <IconWord icon="globe" onPress={() => void phone.url(website)}>{t('site')}</IconWord> : null}
        <IconWord icon="people" label={t('invite')} onPress={() => sheets.open('venue-invite', { venueId: venue.id })}>{t('inviteShort')}</IconWord>
      </div>
      <Here venue={venue} />
    </>
  );
}

/** Rolls the page so that this part stands under the bar. */
export const rollTo = (view: HTMLElement | null, part: string): void => view?.querySelector(`[data-part="${part}"]`)?.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' });

