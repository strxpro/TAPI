import { useEffect, useRef, useState, type ReactNode } from 'react';
import { data, requireSession, usePages, useProblem, useQuery, useSession } from '../../api';
import type { LedgerEntry, LedgerReason, LevelProgress, Offer, Streak } from '../../api/contract';
import { LEVELS, POINTS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Count, feel, Item, List, Offline, Pair, Problem, Screen, Stack, Stamp, Text, toneFor, Wait, Word } from '../../kit';
import { clamp, onDraw, Spring } from '../../motion';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { lookedAt, useLooked, useShown } from './seen';
import './nagrody.css';

export default function Points({ entryKey, active }: ScreenProps<'guest.points'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = glossary[locale];
  const me = useSession()?.me;
  const points = useQuery('points.get');
  const problem = useProblem(points.error);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const close = () => void router.back();

  if (me === null) {
    return (
      <Screen left={words.terms.points} onClose={close} tone="amber">
        <Stack>
          <Block tone="active" pad="26px 22px 24px"><Word heading={1} align="middle" valign="middle" tall>{`+${POINTS.visit + POINTS.firstVisit}`}</Word><Text>{t('outText')}</Text></Block>
          <Button tone="flip" onPress={() => void requireSession(() => undefined, 'points')}>{t('signIn')}</Button>
        </Stack>
      </Screen>
    );
  }
  if (points.status === 'loading') return <Screen left={words.terms.points} onClose={close} tone="amber"><Wait blocks={[1.7, 0.8, 1]} /></Screen>;
  if (points.status === 'error') {
    const again = points.refetch;
    return <Screen left={words.terms.points} onClose={close} tone="amber">{points.error.code === 'offline' ? <Offline onAgain={again} /> : <Problem title={problem?.title ?? ''} onAgain={again}>{problem?.body}</Problem>}</Screen>;
  }
  const { balance, level, streak, places, visits } = points.data;
  return (
    <Screen left={words.terms.points} onClose={close} tone="amber" scroll scrollRef={box}>
      <Balance value={balance} personId={me?.id} active={active} />
      {visits === 0 && balance === 0 ? (
        <Block tone="active" height={168} pad="18px 20px" onPress={() => router.select('guest.tap')}>
          <Word valign="middle" style={{ marginBottom: 10 }}>{words.buttons.tap}</Word>
          <Text>{t('first', { points: f.points(POINTS.visit + POINTS.firstVisit) })}</Text>
        </Block>
      ) : <Affordable />}
      <Level level={level} />
      <Weeks streak={streak} />
      <Album places={places} />
      {visits === 0 && balance === 0 ? null : <History />}
    </Screen>
  );
}

/** Runs only from what this person saw the last time, and the coin falls only when there is more than then. */
function Balance({ value, personId, active }: { value: number; personId: string | undefined; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const shown = useShown(value, active);
  const [before] = useState(() => (personId ? lookedAt(personId) : undefined));
  const last = useRef(before ?? shown);
  const more = shown > last.current;
  useEffect(() => void (last.current = shown), [shown]);
  useLooked(personId, shown);
  return (
    <div className="pts-big">
      <Count value={shown} {...(before !== undefined && { from: before })} land={more ? 'punkty' : 'przeskok'} align="middle" valign="middle" heading={1} label={t('balance', { points: f.points(value) })} />
    </div>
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
    const taken = await sheets.ask('offer', { offerId: offer.id, venueId: offer.venue.id });
    busy.current = false;
    if (taken) router.push('guest.claim', { claimId: taken.claimId });
  };
  return (
    <div className="pts-shelf" role="group" aria-label={t('affordable')} data-own-drag="">
      {offers.map((offer) => {
        const cost = offer.cost ? t('costs', { points: f.points(offer.cost) }) : t('free');
        return (
          <Block key={offer.id} tone={toneFor(offer.venue.id) === 'amber' ? 'active' : toneFor(offer.venue.id)} height={176} style={{ width: offers.length === 1 ? '100%' : 216 }} pad="16px 18px" label={`${f.pick(offer.title)}, ${offer.venue.name}, ${cost}`} onPress={() => void take(offer)}>
            <div className="pts-offer"><Text kind="note">{offer.venue.name}</Text><Word valign="middle">{f.pick(offer.title)}</Word><Text kind="small">{cost}</Text></div>
          </Block>
        );
      })}
    </div>
  );
}

/** The block itself fills up on the way to the next level. */
function Level({ level }: { level: LevelProgress }) {
  const t = useT(copy);
  const f = useFormat();
  const full = useRef<HTMLDivElement>(null);
  const own = LEVELS.find((one) => one.level === level.level);
  const next = LEVELS.find((one) => one.level === level.level + 1);
  const from = own?.from ?? 0;
  const part = next ? clamp((level.earned - from) / (next.from - from), 0, 1) : 1;
  const [fill] = useState(() => new Spring(0, { k: 60, c: 16 }));
  useEffect(() => {
    const off = onDraw(() => {
      if (full.current) full.current.style.clipPath = `inset(0 ${(100 - fill.p * 100).toFixed(2)}% 0 0)`;
    });
    fill.to(part);
    return () => {
      off();
      fill.stop();
    };
  }, [fill, part]);
  const name = own ? f.pick(own.name) : '';
  const face: ReactNode = (
    <>
      <Word valign="middle" style={{ marginBottom: 4 }}>{name}</Word>
      <Pair kind="small"><span>{next && level.toNext !== null ? t('left', { points: f.points(level.toNext) }) : t('top')}</span><span>{next ? f.pick(next.name) : ''}</span></Pair>
    </>
  );
  const said = `${name}. ${t('levelOf', { level: level.level })}. ${next && level.toNext !== null ? t('toNext', { name: f.pick(next.name), points: f.points(level.toNext) }) : t('top')}`;
  return (
    <Block height={138} pad={0} role="img" label={said}>
      <div className="pts-level" aria-hidden="true">{face}</div>
      <div ref={full} className="pts-level" data-full="" aria-hidden="true" style={{ clipPath: 'inset(0 100% 0 0)' }}>{face}</div>
    </Block>
  );
}

const SHOWN = 8;
function Weeks({ streak }: { streak: Streak }) {
  const t = useT(copy);
  const f = useFormat();
  const { weeks, thisWeek, best, endsAt } = streak;
  // Eight weeks at a time. A long streak keeps the last place for the week that is still open.
  const done = weeks === 0 ? 0 : Math.min(weeks, thisWeek ? SHOWN : SHOWN - 1);
  const line = weeks === 0 ? t('streakStart') : thisWeek || !endsAt ? t('streakSafe') : t('streakDue', { day: f.day(endsAt, { now: data.serverNow() }) });
  return (
    <Block tone="card" height={236} pad="16px 20px 20px">
      <Word valign="middle" style={{ marginBottom: 7 }}>{weeks ? t('weeks', { count: weeks }) : t('noStreak')}</Word>
      <Pair kind="small"><span>{line}</span>{best > weeks ? <span>{t('bestStreak', { count: best })}</span> : <span />}</Pair>
      <ol className="pts-weeks">
        {Array.from({ length: SHOWN }, (_, i) => {
          const state = i < done ? 'done' : i === done && !thisWeek ? 'now' : 'open';
          return <li key={i} data-week={state} style={{ height: `${46 + Math.min(i, 4) * 13.5}%` }} aria-label={state === 'done' ? t('weekDone') : state === 'now' ? t('weekNow') : t('weekOpen')} />;
        })}
      </ol>
    </Block>
  );
}

function Album({ places }: { places: number }) {
  const t = useT(copy);
  const visits = useQuery('tap.history', { limit: 30 }).data?.items ?? [];
  const latest = [...new Map(visits.map((visit) => [visit.venue.id, visit.venue])).values()].slice(0, 3).reverse();
  if (!places) return null;
  return (
    <Block tone="active" height={124} pad="18px 20px" label={`${t('stamps')}: ${places}`} onPress={(press) => router.push('guest.visits', {}, press)}>
      <div style={{ width: latest.length ? 'calc(100% - 172px)' : '100%', flex: 1, display: 'flex', flexDirection: 'column' }}><Word valign="middle">{t('stamps')}</Word><Text kind="small">{places}</Text></div>
      <div className="pts-stamps" aria-hidden="true">{latest.map((venue, i) => <Stamp key={venue.id} size={88} turn={(i - 1) * 11 - 4} tone={toneFor(venue.id)}>{venue.name}</Stamp>)}</div>
    </Block>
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
  if (ledger.status === 'error') return <Problem height={300} onAgain={ledger.refetch} />;
  const items = together(ledger.data.items);
  if (!items.length) return null;
  return (
    <>
      <List title={t('history')} tone="card">
        {items.map((entry) => (
          <Item key={entry.id} end={f.points(entry.points, { sign: true })} strong={entry.points < 0}
            sub={[entry.venue ? entry.reasons.map((reason) => words.ledger[reason]).join(' + ') : (entry.note ?? ''), f.day(entry.at, { now })].filter(Boolean).join(' · ')}
            {...(entry.venue && { morph: `ledger-${entry.id}`, onPress: (press) => entry.venue && router.push('guest.venue', { venueId: entry.venue.id }, press) })}>
            {entry.venue?.name ?? words.ledger[entry.reason]}
          </Item>
        ))}
      </List>
      {ledger.hasMore || ledger.moreError ? <Button tone="flip" onPress={() => (feel('dotyk'), ledger.loadMore())}>{t('more')}</Button> : null}
    </>
  );
}
