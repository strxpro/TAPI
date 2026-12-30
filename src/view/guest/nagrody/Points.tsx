/** Points: how much there is, the ring to the next level, what it can be swapped for, and where it all came from. */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { data, requireSession, usePages, useProblem, useQuery, useSession } from '../../api';
import type { LedgerEntry, LedgerReason, LevelProgress, Offer, Streak } from '../../api/contract';
import { LEVELS, POINTS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Count, feel, Icon, Item, List, Offline, PageHead, Photo, Problem, Screen, SectionHead, pressOf, Stamp, Wait } from '../../kit';
import { clamp } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Ring } from '../mapa/Ring';
import { copy } from './copy';
import { lookedAt, useLooked, useShown } from './seen';
import './nagrody.css';

export default function Points({ entryKey, active }: ScreenProps<'guest.points'>) {
  const t = useT(copy);
  const f = useFormat();
  const { terms, buttons, legal } = glossary[useLocale()];
  const me = useSession()?.me;
  const points = useQuery('points.get');
  const problem = useProblem(points.error);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const frame = { onClose: () => void router.back(), scroll: true, scrollRef: box };

  if (me === null) {
    return (
      <Screen {...frame}>
        <PageHead bar={false} title={terms.points} />
        <section className="pts-card pts-out">
          <Ring value={0.34} size={148} stroke={9} dot><b>+{POINTS.visit + POINTS.firstVisit}</b><small>{t('unit')}</small></Ring>
          <p>{t('outText')}</p>
          <Button onPress={() => void requireSession(() => undefined, 'points')}>{t('signIn')}</Button>
        </section>
      </Screen>
    );
  }
  if (points.status === 'loading') return <Screen {...frame}><PageHead bar={false} title={terms.points} /><Wait blocks={[1.6, 1, 1]} /></Screen>;
  if (points.status === 'error') {
    const again = points.refetch;
    return (
      <Screen {...frame}>
        <PageHead bar={false} title={terms.points} />
        {points.error.code === 'offline' ? <Offline onAgain={again} /> : <Problem title={problem?.title ?? ''} onAgain={again}>{problem?.body}</Problem>}
      </Screen>
    );
  }
  const { balance, level, streak, places, visits } = points.data;
  const fresh = visits === 0 && balance === 0;
  return (
    <Screen {...frame}>
      <Balance value={balance} personId={me?.id} active={active} />
      <Level level={level} />
      {fresh ? (
        <div className="pts-first">
          <p>{t('first', { points: f.points(POINTS.visit + POINTS.firstVisit) })}</p>
          <Button icon="scan" onPress={() => router.select('guest.tap')}>{buttons.tap}</Button>
        </div>
      ) : <Affordable />}
      {fresh ? null : <Weeks streak={streak} />}
      <Album places={places} />
      <Ladder level={level} />
      {fresh ? null : <History />}
      <p className="pts-note"><Icon name="info" size={16} weight={1.8} /><span>{legal.noPointsForReviews} {legal.alcohol}</span></p>
    </Screen>
  );
}

/** Runs only from what this person saw the last time, and the coin falls only when there is more than then. */
function Balance({ value, personId, active }: { value: number; personId: string | undefined; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const { terms } = glossary[useLocale()];
  const shown = useShown(value, active);
  const [before] = useState(() => (personId ? lookedAt(personId) : undefined));
  const last = useRef(before ?? shown);
  const more = shown > last.current;
  useEffect(() => void (last.current = shown), [shown]);
  useLooked(personId, shown);
  return (
    <header className="pts-big">
      <p className="k-eyebrow">{terms.points}</p>
      <div>
        <Count value={shown} {...(before !== undefined && { from: before })} land={more ? 'punkty' : 'przeskok'} heading={1} label={t('balance', { points: f.points(value) })} />
        <span aria-hidden="true">{t('unit')}</span>
      </div>
    </header>
  );
}

/** The card of the first drawing: the ring with the level inside, what is missing, and three ways to earn. */
function Level({ level }: { level: LevelProgress }) {
  const t = useT(copy);
  const f = useFormat();
  const own = LEVELS.find((one) => one.level === level.level);
  const next = LEVELS.find((one) => one.level === level.level + 1);
  const from = own?.from ?? 0;
  const part = next ? clamp((level.earned - from) / (next.from - from), 0, 1) : 1;
  const name = own ? f.pick(own.name) : '';
  const left = next && level.toNext !== null ? t('toNext', { name: f.pick(next.name), points: f.points(level.toNext) }) : t('top');
  const ways: [string, string][] = [
    [`+${POINTS.visit + POINTS.firstVisit}`, t('wayFirst')],
    [`+${POINTS.visit}`, t('wayNext')],
    [t('upTo', { points: POINTS.streakMax }), t('wayWeeks')],
  ];
  return (
    <section className="pts-card">
      <div className="pts-level" role="img" aria-label={`${name}. ${t('levelOf', { level: level.level })}. ${left}`}>
        <Ring value={part} size={96} stroke={7} dot><small>{t('level')}</small><b>{level.level}</b></Ring>
        <div aria-hidden="true"><b>{name}</b><p>{left}</p></div>
      </div>
      <ul>{ways.map(([value, text], i) => <li key={text} className="k-rise" style={{ '--turn': i } as CSSProperties}><b>{value}</b><span>{text}</span></li>)}</ul>
    </section>
  );
}

function Affordable() {
  const t = useT(copy);
  const f = useFormat();
  const offers = useQuery('coupons.list', { claimable: true, limit: 12 }).data?.items ?? [];
  const busy = useRef(false);
  if (!offers.length) return null;
  const take = async (offer: Offer) => {
    if (busy.current) return;
    busy.current = true;
    feel('dotyk');
    const taken = await sheets.ask('offer', { offerId: offer.id, venueId: offer.venue.id });
    busy.current = false;
    if (taken) router.push('guest.claim', { claimId: taken.claimId });
  };
  return (
    <section>
      <SectionHead aside={offers.length > 1 ? offers.length : undefined}>{t('affordable')}</SectionHead>
      <div className="pts-prizes" data-one={offers.length === 1 || undefined} data-own-drag="" role="group" aria-label={t('affordable')}>
        {offers.map((offer, i) => (
          <button key={offer.id} type="button" className="pts-prize k-rise" data-press="" style={{ '--turn': Math.min(i, 6) } as CSSProperties} onClick={() => void take(offer)}>
            <Photo photo={offer.photo ?? offer.venue.cover} />
            <span><b>{f.pick(offer.title)}</b><small>{offer.venue.name}</small><em>{offer.cost ? f.points(offer.cost) : t('free')}</em></span>
          </button>
        ))}
      </div>
    </section>
  );
}

const SHOWN = 8;
function Weeks({ streak }: { streak: Streak }) {
  const t = useT(copy);
  const { weeks, thisWeek, best } = streak;
  // Eight weeks at a time. A long streak keeps the last place for the week that is still open.
  const done = weeks === 0 ? 0 : Math.min(weeks, thisWeek ? SHOWN : SHOWN - 1);
  const line = weeks === 0 ? t('streakStart') : thisWeek ? t('streakSafe') : t('streakDue');
  return (
    <section className="pts-card">
      <div className="pts-weeks-head"><h2>{weeks ? t('weeks', { count: weeks }) : t('noStreak')}</h2>{best > weeks ? <span>{t('bestStreak', { count: best })}</span> : null}</div>
      <p>{line}</p>
      <ol className="pts-weeks">
        {Array.from({ length: SHOWN }, (_, i) => {
          const state = i < done ? 'done' : i === done && !thisWeek ? 'now' : 'open';
          return <li key={i} data-week={state} aria-label={state === 'done' ? t('weekDone') : state === 'now' ? t('weekNow') : t('weekOpen')}>{state === 'done' ? <Icon name="check" size={13} weight={3} /> : null}</li>;
        })}
      </ol>
    </section>
  );
}

function Album({ places }: { places: number }) {
  const t = useT(copy);
  const visits = useQuery('tap.history', { limit: 30 }).data?.items ?? [];
  const latest = [...new Map(visits.map((visit) => [visit.venue.id, visit.venue])).values()].slice(0, 2).reverse();
  if (!places) return null;
  return (
    <button type="button" className="pts-card pts-album" data-press="" aria-label={`${t('stamps')}: ${places}`} onClick={(event) => (feel('dotyk'), router.push('guest.visits', {}, pressOf(event, event.currentTarget)))}>
      <span><b>{t('stamps')}</b><small>{t('places', { count: places })}</small></span>
      <span className="pts-stamps" aria-hidden="true">{latest.map((venue, i) => <Stamp key={venue.id} size={72} turn={(i - 1) * 11 - 4}>{venue.name}</Stamp>)}</span>
      <Icon name="next" size={15} weight={2} />
    </button>
  );
}

/** All the levels, one under another: behind, now, ahead. */
function Ladder({ level }: { level: LevelProgress }) {
  const t = useT(copy);
  const f = useFormat();
  const end = (one: (typeof LEVELS)[number]): ReactNode => (one.level === level.level ? <em>{t('now')}</em> : <small>{f.points(one.from)}</small>);
  return (
    <section>
      <SectionHead>{t('levels')}</SectionHead>
      <ol className="pts-card pts-ladder">
        {LEVELS.map((one) => (
          <li key={one.level} data-at={one.level < level.level ? 'done' : one.level === level.level ? 'now' : 'ahead'} aria-current={one.level === level.level || undefined}>
            <i>{one.level < level.level ? <Icon name="check" size={12} weight={3} /> : one.level}</i>
            <b>{f.pick(one.name)}</b>
            {end(one)}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** One touch of a stand can give points for three reasons. It is still one line of the story. */
type Row = LedgerEntry & { reasons: LedgerReason[] };
function together(entries: readonly LedgerEntry[]): Row[] {
  const rows: Row[] = [];
  for (const entry of entries) {
    const last = rows.at(-1);
    if (last && entry.venue && last.venue?.id === entry.venue.id && last.at === entry.at && last.points > 0 && entry.points > 0) {
      last.points += entry.points;
      last.reasons.push(entry.reason);
      last.reasons.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    } else rows.push({ ...entry, reasons: [entry.reason] });
  }
  return rows;
}
const ORDER: readonly LedgerReason[] = ['visit', 'first_visit', 'streak', 'claim', 'refund', 'adjust'];

function History() {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const ledger = usePages('points.ledger', { limit: 20 });
  const now = data.serverNow();
  if (ledger.status === 'loading') return <Wait rows={5} />;
  if (ledger.status === 'error') return <Problem onAgain={ledger.refetch} />;
  const items = together(ledger.data.items);
  if (!items.length) return null;
  return (
    <section>
      <SectionHead>{t('history')}</SectionHead>
      <List label={t('history')}>
        {items.map((entry) => (
          <Item key={entry.id} end={f.points(entry.points, { sign: true })} 
            sub={[entry.venue ? entry.reasons.map((reason) => words.ledger[reason]).join(' + ') : (entry.note ?? ''), f.day(entry.at, { now })].filter(Boolean).join(' · ')}
            {...(entry.venue && { morph: `ledger-${entry.id}`, onPress: (press) => entry.venue && router.push('guest.venue', { venueId: entry.venue.id }, press) })}>
            {entry.venue?.name ?? words.ledger[entry.reason]}
          </Item>
        ))}
      </List>
      {ledger.hasMore || ledger.moreError ? <Button look="quiet" onPress={() => (feel('dotyk'), ledger.loadMore())}>{t('more')}</Button> : null}
    </section>
  );
}
