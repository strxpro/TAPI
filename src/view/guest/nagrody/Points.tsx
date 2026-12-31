/** Points: how much there is, how far to the next level, what it can be swapped for, and where every one of them came from. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { data, FIRST_TOWN, requireSession, useCountdown, usePages, useProblem, useQuery, useSession, useTown } from '../../api';
import type { Claim, LedgerEntry, LedgerReason, LevelProgress, Offer, Streak } from '../../api/contract';
import { LEVELS, POINTS, TAP } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Count, feel, Icon, Offline, PinShape, Problem, Wait, Wiersz, ZnakLokalu } from '../../kit';
import { router, sheets, useAccess, useScroll, worlds } from '../../shell/app';
import { levelShare } from '../../shell/Corner';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Part, POINTS_HUE, Room, Way } from './parts';
import { PinDots } from './PinDots';
import { lookedAt, useLooked, useShown } from './seen';

export default function Points({ entryKey, active }: ScreenProps<'guest.points'>) {
  const t = useT(copy);
  const f = useFormat();
  const { terms, buttons, legal } = glossary[useLocale()];
  const me = useSession()?.me;
  const points = useQuery('points.get');
  const problem = useProblem(points.error);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const room = { hue: POINTS_HUE, title: terms.points, onClose: () => void router.back(), scrollRef: box };

  if (me === null) {
    return (
      <Room {...room} top={(
        <>
          <b className="pt-plus">{`+${POINTS.visit + POINTS.firstVisit}`}</b>
          <p className="pt-lead">{t('outText')}</p>
          <Button onPress={() => void requireSession(() => undefined, 'points')}>{t('signIn')}</Button>
        </>
      )}>
        <Ways />
        <Truth />
      </Room>
    );
  }
  if (points.status === 'loading') return <Room {...room} top={<Wait blocks={[1.6, 1, 1]} />} />;
  if (points.status === 'error') {
    const again = points.refetch;
    return <Room {...room} top={points.error.code === 'offline' ? <Offline onAgain={again} /> : <Problem title={problem?.title ?? ''} onAgain={again}>{problem?.body}</Problem>} />;
  }
  const { balance, level, streak, places, visits } = points.data;
  const fresh = visits === 0 && balance === 0;
  return (
    <Room {...room} top={(
      <>
        <Balance value={balance} personId={me?.id} active={active} />
        <Level level={level} />
        {fresh ? (
          <div className="pt-first">
            <p>{t('first', { points: f.points(POINTS.visit + POINTS.firstVisit) })}</p>
            <Button icon="scan" onPress={() => router.select('guest.tap')}>{buttons.tap}</Button>
          </div>
        ) : null}
      </>
    )}>
      <Prizes balance={balance} active={active} />
      <Weeks streak={streak} />
      {places ? <Way icon="crown" hue={78} sub={t('places', { count: places })} onPress={(press) => router.push('guest.visits', {}, press)}>{t('stamps')}</Way> : null}
      <Ladder level={level} />
      <Ways />
      <History />
      <Doors />
      <Truth legal={`${legal.noPointsForReviews} ${legal.alcohol}`} />
    </Room>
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
    <header className="pt-big" data-morph="points" style={{ '--signs': Math.max(2, f.number(value).length) } as CSSProperties}>
      <Count value={shown} {...(before !== undefined && { from: before })} land={more ? 'punkty' : 'przeskok'} heading={1} label={t('balance', { points: f.points(value) })} />
      <span aria-hidden="true">{t('word', { count: value })}</span>
    </header>
  );
}

const nameOf = (number: number) => LEVELS.find((one) => one.level === number)?.name;

function Level({ level }: { level: LevelProgress }) {
  const t = useT(copy);
  const f = useFormat();
  const own = nameOf(level.level);
  const next = nameOf(level.level + 1);
  const name = own ? f.pick(own) : '';
  const left = next && level.toNext !== null ? t('toNext', { name: f.pick(next), points: f.points(level.toNext) }) : t('top');
  return (
    <div className="pt-level" role="img" aria-label={`${name}. ${t('levelOf', { level: level.level })}. ${left}`}>
      <PinDots size={62} part={levelShare(level)} from={0} count={24} dot={4.4}><PinShape size={62} /><b>{level.level}</b></PinDots>
      <span aria-hidden="true"><b>{name}</b><small>{left}</small></span>
    </div>
  );
}

/* ───────────────────────────────────────────────── what they are enough for ── */

const READY = 5;
const HOUR = 3_600_000;
const NEAR = 3;

function Prizes({ balance, active }: { balance: number; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const here = useTown().town;
  /** Nothing in this town: the rewards of the one where there are some, without leaving it. */
  const [away, setAway] = useState(false);
  const town = away ? FIRST_TOWN : here;
  const [whole, setWhole] = useState(false);
  const ready = useQuery('coupons.list', { claimable: true, town: town.id, limit: 50 });
  const all = useQuery('coupons.list', { town: town.id, limit: 50 });
  const there = useQuery('coupons.list', { town: FIRST_TOWN.id, limit: 50 }, { enabled: all.data?.items.length === 0 && !away }).data?.items.length;
  const mine = useQuery('coupons.mine', { status: 'active' }).data?.items ?? [];
  /** Taken a moment ago: its row lights up when the coupon is closed again. */
  const [won, setWon] = useState<string | null>(null);
  const asking = useRef(false);
  if (ready.status === 'loading' || all.status === 'loading') return <Wait rows={3} />;
  if (ready.status === 'error' || all.status === 'error') return <Problem title={t('prizesFailed')} onAgain={() => { ready.refetch(); all.refetch(); }} />;
  const holds = (offer: Offer) => mine.some((claim) => claim.offerId === offer.id);
  const held = all.data.items.filter(holds);
  // One coupon runs at a time: the others wait for it, but the points are there.
  const next = all.data.items.filter((offer) => offer.my.why === 'other_active' && !holds(offer) && offer.cost <= balance);
  const open = [...ready.data.items.filter((offer) => !holds(offer)), ...next].sort((a, b) => a.cost - b.cost);
  const near = all.data.items.filter(({ my, cost }) => my.why === 'points' && cost > balance).sort((a, b) => a.cost - b.cost).slice(0, NEAR);
  if (!all.data.items.length) {
    return (
      <Part title={t('noPrizes')}>
        <p className="pt-text">{t('noPrizesText', { town: f.pick(town.name) })}</p>
        {there ? <Button icon="crown" onPress={() => { feel('klocek'); setAway(true); }}>{t('prizesThere')}</Button> : null}
        <Button size="small" look="soft" icon="pin" onPress={() => void sheets.open('town', {})}>{t('otherTown')}</Button>
      </Part>
    );
  }
  const show = async (offer: Offer) => {
    if (asking.current) return;
    asking.current = true;
    const taken = await sheets.ask('offer', { offerId: offer.id, venueId: offer.venue.id });
    asking.current = false;
    if (!taken) return;
    setWon(offer.id);
    router.push('guest.claim', { claimId: taken.claimId });
  };
  const row = (offer: Offer) => <Prize key={offer.id} offer={offer} balance={balance} claim={mine.find((one) => one.offerId === offer.id)} won={active && won === offer.id} onShow={() => void show(offer)} />;
  return (
    <>
      {away ? <Part title={t('prizesThere')}><p className="pt-text">{t('noPrizesText', { town: f.pick(here.name) })}</p></Part> : null}
      {held.length ? <Part title={t('mine', { count: held.length })}>{held.map(row)}</Part> : null}
      {open.length ? (
        <Part title={t('affords', { count: open.length })}>
          {next.length ? <p className="pt-text">{t('oneByOne')}</p> : null}
          <div role="group" aria-label={t('affords', { count: open.length })}>{(whole ? open : open.slice(0, READY)).map(row)}</div>
          {!whole && open.length > READY ? <Button look="soft" onPress={() => setWhole(true)}>{t('morePrizes', { count: open.length - READY })}</Button> : null}
        </Part>
      ) : null}
      {near.length ? <Part title={t('soon')}>{near.map(row)}</Part> : null}
    </>
  );
}

function Prize({ offer, balance, claim, won, onShow }: { offer: Offer; balance: number; claim: Claim | undefined; won: boolean; onShow(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const { venue, cost, reward, my } = offer;
  const lacks = my.why === 'points' ? cost - balance : 0;
  const title = f.pick(offer.title);
  // Only what a venue has really written down has a price. Nothing is added up: the rest has none.
  const usual = reward.type === 'price' ? t('usual', { price: f.money(reward.regularGrosze) }) : null;
  const left = useCountdown(claim?.expiresAt ?? null);
  const note = lacks > 0 ? t('missing', { points: f.points(lacks) }) : claim ? (left < HOUR ? t('left', { time: f.countdown(left) }) : t('until', { when: f.moment(claim.expiresAt, { now: data.serverNow() }) })) : usual;
  useEffect(() => {
    if (won) feel('zgoda');
  }, [won]);
  return (
    <div className="pt-prize" data-won={won || undefined} {...barwa(venue)}>
      {won ? <span className="pt-coins" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--x': `${Math.round(Math.cos(i * 0.63) * (54 + (i % 3) * 22))}px`, '--y': `${Math.round(Math.sin(i * 0.63) * (38 + (i % 2) * 18))}px`, '--late': `${i * 18}ms` } as CSSProperties} />)}</span> : null}
      <Wiersz
        picture={offer.photo ?? venue.cover} kind={venue.kind} hue={venue} dim={lacks > 0} code={claim?.code ? `${claim.code.slice(0, 3)} ${claim.code.slice(3)}` : null} end={cost ? f.number(cost) : t('free')}
        label={[title, venue.name, cost ? f.points(cost) : t('free'), claim ? t('yours') : note].filter(Boolean).join(', ')}
        sub={<span className="pt-who"><ZnakLokalu venue={venue} size={24} /><span>{venue.name}{note ? `, ${note}` : ''}</span></span>}
        onPress={claim ? (press) => router.push('guest.claim', { claimId: claim.id }, press) : onShow}
      >
        {title}
      </Wiersz>
      {lacks > 0 ? <i className="pt-bar"><i style={{ transform: `scaleX(${Math.max(0.02, balance / cost).toFixed(3)})` }} /></i> : null}
    </div>
  );
}

/* ──────────────────────────────────────────────────── weeks, levels, ways ── */

const SHOWN = 8;
function Weeks({ streak }: { streak: Streak }) {
  const t = useT(copy);
  const { weeks, thisWeek, best } = streak;
  // Eight weeks at a time. A long streak keeps the last place for the week that is still open.
  const done = weeks === 0 ? 0 : Math.min(weeks, thisWeek ? SHOWN : SHOWN - 1);
  const line = weeks === 0 ? t('streakStart') : thisWeek ? t('streakSafe') : t('streakDue');
  return (
    <section className="pt-weeks" {...barwa(293)}>
      <div className="pt-head"><h2>{weeks ? t('weeks', { count: weeks }) : t('noStreak')}</h2>{best > weeks ? <span>{t('bestStreak', { count: best })}</span> : null}</div>
      <p>{line}</p>
      <ol>
        {Array.from({ length: SHOWN }, (_, i) => {
          const state = i < done ? 'done' : i === done && !thisWeek ? 'now' : 'open';
          return <li key={i} data-week={state} aria-label={state === 'done' ? t('weekDone') : state === 'now' ? t('weekNow') : t('weekOpen')} style={{ '--n': i } as CSSProperties}><PinShape size={32} />{state === 'done' ? <Icon name="check" size={14} weight={3.2} /> : null}</li>;
        })}
      </ol>
    </section>
  );
}

/** All the levels, one under another: behind, now, ahead. */
function Ladder({ level }: { level: LevelProgress }) {
  const t = useT(copy);
  const f = useFormat();
  return (
    <Part title={t('levels')}>
      <ol className="pt-ladder" {...barwa(POINTS_HUE)}>
        {LEVELS.map((one) => (
          <li key={one.level} data-at={one.level < level.level ? 'done' : one.level === level.level ? 'now' : 'ahead'} aria-current={one.level === level.level || undefined}>
            <span><PinShape size={44} /><b>{one.level}</b></span>
            <b>{f.pick(one.name)}</b>
            {one.level === level.level ? <em>{t('now')}</em> : <small>{f.points(one.from)}</small>}
          </li>
        ))}
      </ol>
    </Part>
  );
}

/** The real numbers, the same that the server counts with. */
function Ways() {
  const t = useT(copy);
  const ways = [
    { points: `+${POINTS.visit + POINTS.firstVisit}`, name: t('wayFirst'), text: t('wayFirstText'), hue: POINTS_HUE },
    { points: `+${POINTS.visit}`, name: t('wayNext'), text: t('wayNextText', { hours: TAP.againAfterHours }), hue: 78 },
    { points: t('upTo', { points: POINTS.streakMax }), name: t('wayWeeks'), text: t('wayWeeksText', { points: POINTS.streakMax }), hue: 293 },
  ];
  return (
    <Part title={t('ways')}>
      <ul className="pt-ways">{ways.map(({ points, name, text, hue }) => <li key={name} {...barwa(hue)}><b>{points}</b><span><b>{name}</b><small>{text}</small></span></li>)}</ul>
    </Part>
  );
}

/** To the friends, and for somebody with a venue to its own numbers: those live in the other world. */
function Doors() {
  const t = useT(copy);
  const staff = useAccess('biz') === 'open';
  return (
    <div className="pt-doors">
      <Way icon="people" hue={293} sub={t('inviteText')} onPress={() => sheets.open('crew-invite', { kind: 'friend' })}>{t('invite')}</Way>
      {staff ? <Way icon="chart" hue="biz" sub={t('resultsText')} onPress={({ point }) => void worlds.open({ name: 'biz.results', params: {} }, { origin: point })}>{t('results')}</Way> : null}
    </div>
  );
}

function Truth({ legal }: { legal?: string }) {
  const t = useT(copy);
  return <p className="pt-truth"><b>{t('gratis')}</b>{legal ? ` ${legal}` : ''}</p>;
}

/* ─────────────────────────────────────────────────────────────── history ── */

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
  return (
    <Part title={t('history')}>
      {items.length ? (
        <ul className="pt-history" aria-label={t('history')}>
          {items.map((entry) => {
            const { venue } = entry;
            const why = venue ? entry.reasons.map((reason) => words.ledger[reason]).join(' + ') : (entry.note ?? '');
            return (
              <li key={entry.id} data-less={entry.points < 0 || undefined}>
                <Wiersz start={venue ? <ZnakLokalu venue={venue} size={46} /> : <span className="pt-coin"><Icon name="coin" size={24} /></span>} end={`${entry.points > 0 ? '+' : '−'}${f.number(Math.abs(entry.points))}`}
                  sub={[why, f.day(entry.at, { now })].filter(Boolean).join(', ')} {...(venue && { morph: `ledger-${entry.id}`, onPress: (press) => router.push('guest.venue', { venueId: venue.id }, press) })}>
                  {venue?.name ?? words.ledger[entry.reason]}
                </Wiersz>
              </li>
            );
          })}
        </ul>
      ) : <p className="pt-text">{t('noHistory')}</p>}
      {ledger.hasMore || ledger.moreError ? <Button look="soft" onPress={() => ledger.loadMore()}>{t('more')}</Button> : null}
    </Part>
  );
}
