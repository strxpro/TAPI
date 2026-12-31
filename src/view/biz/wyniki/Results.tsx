/** „Wyniki”: how many, day after day, and what came of it. Seven days, a month, a quarter, a year; a report and a table to take away. */
import { useMemo, useRef, useState, type CSSProperties } from 'react';
import type { BizResults, BizVenue, DateKey, Locale, PlanId } from '../../api/contract';
import { data, useMutation, useQuery, venueToday } from '../../api';
import { DAY_STARTS, PLANS, VENUE_RANKS } from '../../config/business';
import { shareFile, sharePdf } from '../../feel/bridge';
import { pdfOf } from '../../feel/paper';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Empty, Field, Icon, Pasek, Text, TextButton, useAct, Wait, Wiersz, type IconName } from '../../kit';
import { router, useScroll, useVenueId } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Big, Dots, HUE, Part, Sun, Tile, Tiles, Way, type DotCol } from '../dzis/Sun';
import { weekdayOf } from '../rezerwacje/day';
import { bars, changeOf, estimate, estimateWords, funnel, lastMonth, rangeOf, resultsCsv, returningShare, spansFor, type Bar, type Change, type Span } from '../silnik/numbers';
import { reportOf } from '../silnik/report';
import { copy } from './copy';
import { Trouble } from './Trouble';
import './wyniki.css';

const MORNING = Number(DAY_STARTS.slice(0, 2));

export default function Results({ entryKey }: ScreenProps<'biz.results'>) {
  const t = useT(copy);
  const venueId = useVenueId() ?? '';
  const [days, setDays] = useState<Span>(7);
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);

  const venue = useQuery('biz.venue.get', { venueId }, { enabled: venueId !== '' });
  const plan = venue.data?.plan ?? 'base';
  const spans = spansFor(plan);
  const locked = spans.find((one) => one.days === days)?.locked ?? false;
  // At one in the morning it is still last night, the same as in „Dziś”.
  const today = venueToday(data.serverNow() - MORNING * 3_600_000, venue.data?.timezone);
  const results = useQuery('biz.results.get', { venueId, ...rangeOf(today, days) }, { enabled: Boolean(venue.data) && !locked });
  const failed = venue.status === 'error' ? venue.error : !locked && results.status === 'error' ? results.error : null;
  const again = () => {
    if (venue.status === 'error') venue.refetch();
    if (results.status === 'error') results.refetch();
  };

  const choice = venue.data ? (
    <Pasek label={t('range')} value={String(days)} even onChange={(id) => setDays(Number(id) as Span)}
      options={spans.map((one) => ({ id: String(one.days), name: t(`span${one.days}`), ...(one.locked && { icon: 'crown' as const, label: `${t(`span${one.days}`)}. ${t(one.days > PLANS.pro.resultsDays ? 'inVip' : 'inPro')}` }) }))} />
  ) : null;
  const frame = { name: t('title'), help: 'biz.results', onClose: () => router.back(), scrollRef: box } as const;
  if (failed) return <Sun {...frame} top={<Trouble error={failed} onAgain={again} />} />;
  if (locked) return <Sun {...frame} top={<>{choice}<Locked days={days} /></>} />;
  if (!venue.data || !results.data) return <Sun {...frame} top={<>{choice}<Wait blocks={[2.2, 1.2]} /></>} />;
  if (isEmpty(results.data)) return <Sun {...frame} top={<>{choice}<Nothing days={days} results={results.data} owner={venue.data.role === 'owner'} /></>} />;
  return (
    <Sun {...frame} top={<>{choice}<Head key={days} days={days} today={today} results={results.data} /></>}>
      <Rest venue={venue.data} plan={plan} today={today} results={results.data} old={results.old} />
    </Sun>
  );
}

const TAG: Record<Locale, string> = { pl: 'pl-PL', en: 'en-GB', it: 'it-IT' };
/** „grudzień”, „gru”, „28 gru”: a date without its year, for a column and its sentence. */
const show = (date: DateKey, locale: Locale, how: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(TAG[locale], { ...how, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`)).replace('.', '');

const isEmpty = ({ taps, coupons, bookings, views }: BizResults): boolean => !taps && !coupons.used && !coupons.claimed && !bookings.count && !views;

function Locked({ days }: { days: Span }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  return (
    <Empty title={days > PLANS.pro.resultsDays ? t('inVip') : t('lockedTitle')} next={{ name: words.buttons.seePlans, onPress: () => router.push('biz.plan') }}>
      {t('locked', { base: PLANS.base.resultsDays, pro: PLANS.pro.resultsDays })}
    </Empty>
  );
}
function Nothing({ days, results, owner }: { days: number; results: BizResults; owner: boolean }) {
  const t = useT(copy);
  const next = owner ? { next: { name: t('emptyStep'), onPress: () => router.push('biz.stands') } } : {};
  return results.before
    ? <Empty title={t('quietTitle')} {...next}>{t('quiet', { days })}</Empty>
    : <Empty title={t('emptyTitle')} {...next}>{owner ? t('emptyOwner') : t('emptyStaff')}</Empty>;
}

/** „o 5 więcej”. Nothing at all when there is no earlier time to compare with. */
function useSaid(): (change: Change | null) => string | undefined {
  const t = useT(copy);
  return (change) => (!change ? undefined : change.trend === 'same' ? t('even') : t(change.trend === 'up' ? 'up' : 'down', { count: Math.abs(change.by) }));
}

const SHORT = { day: 'numeric', month: 'short' } as const;
/** The big number and its days. A touched column puts its own number in the place of the sum. */
function Head({ days, today, results }: { days: Span; today: DateKey; results: BizResults }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const said = useSaid();
  const [picked, setPicked] = useState<string | null>(null);
  const kind = days <= 31 ? 'day' : days <= 100 ? 'week' : 'month';
  const made = useMemo(() => {
    const words = ({ from, to }: Bar) => (kind === 'day' ? f.date(from, 'weekday') : kind === 'month' ? show(from, locale, { month: 'long', year: 'numeric' }) : `${show(from, locale, SHORT)} – ${show(to, locale, SHORT)}`);
    return bars(results.days).map((bar): DotCol & { words: string } => {
      const value = bar.taps;
      const name = kind === 'month' ? show(bar.from, locale, { month: 'short' })
        : kind === 'week' ? `${Number(bar.from.slice(8))}.${bar.from.slice(5, 7)}`
        : days > 7 ? String(Number(bar.from.slice(8)))
        : bar.from === today ? t('today') : f.weekday(weekdayOf(bar.from), 'short').replace('.', '');
      return { id: bar.from, name, value, now: bar.from <= today && today <= bar.to, label: `${words(bar)}, ${t('scans', { count: value })}`, words: words(bar) };
    });
  }, [results.days, kind, days, today, locale, f, t]);
  const open = made.find(({ id }) => id === picked);
  const count = open?.value ?? results.taps;
  const compared = open ? open.words : said(results.before ? changeOf(results.taps, results.before.taps) : null);
  return (
    <>
      <div className="wy-big">
        <Big value={count} unit={open ? t('inDay', { count }) : t('inDays', { count, days })} share={0.94} note={compared ?? ' '} format={(n) => f.number(n, 0)} />
      </div>
      <Dots label={t('chart')} cols={made} value={picked} onSelect={setPicked} rows={7} idle={t(kind === 'day' ? 'perDay' : kind === 'week' ? 'perWeek' : 'perMonth')} of={(n) => t('scans', { count: n })} />
    </>
  );
}

const STEP: Record<ReturnType<typeof funnel>[number]['key'], { word: 'views' | 'taps' | 'took' | 'gave'; hue: number }> = {
  views: { word: 'views', hue: HUE.guests }, taps: { word: 'taps', hue: HUE.scans }, claimed: { word: 'took', hue: HUE.points }, used: { word: 'gave', hue: HUE.coupons },
};

function Rest({ venue, plan, today, results, old }: { venue: BizVenue; plan: PlanId; today: DateKey; results: BizResults; old: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const said = useSaid();
  const { guests, before, coupons, bookings, reviews, followers } = results;
  const owner = venue.role === 'owner';
  const note = (now: number, then: number | undefined) => {
    const words = said(then === undefined ? null : changeOf(now, then));
    return words ? { note: words } : {};
  };
  const back = returningShare(results);
  const more: { icon: IconName; hue: number; name: string; value: number; sub?: string; onPress?(): void }[] = [
    ...(bookings.guests ? [{ icon: 'people' as const, hue: HUE.bookings, name: t('guestsSeated'), value: bookings.guests }] : []),
    ...(bookings.noShows ? [{ icon: 'clock' as const, hue: HUE.events, name: t('noShows'), value: bookings.noShows }] : []),
    ...(reviews.count ? [{ icon: 'star' as const, hue: HUE.reviews, name: t('reviews'), value: reviews.count, ...(reviews.average !== null && { sub: t('average', { stars: f.number(reviews.average) }) }), onPress: () => router.push('biz.reviews') }] : []),
    ...(followers?.now ? [{ icon: 'bell' as const, hue: HUE.stories, name: t('followers'), value: followers.now, ...(followers.new > 0 && { sub: t('followersNew', { count: followers.new }) }) }] : []),
  ];
  const steps = funnel(results);
  return (
    <>
      <Tiles>
        <Tile tall hue={HUE.guests} icon="user" value={guests.new} name={t('fresh')} {...note(guests.new, before?.newGuests)} />
        <Tile hue={HUE.stories} value={guests.returning} name={t('back')} {...(back !== null ? { note: t('share', { percent: f.percent(back) }) } : {})} />
        <Tile hue={HUE.coupons} value={coupons.used} name={t('coupons')} {...note(coupons.used, before?.coupons)} onPress={() => router.select('biz.offers')} />
        {PLANS[plan].bookings || bookings.count > 0 ? <Tile wide hue={HUE.bookings} icon="calendar" value={bookings.count} name={t('bookings')} {...note(bookings.count, before?.bookings)} onPress={() => router.select('biz.bookings')} /> : null}
      </Tiles>

      {steps.length > 1 ? (
        <Part title={t('way')}>
          <ol className="wy-way">
            {steps.map(({ key, value, width, share }, i) => (
              <li key={key} style={{ '--turn': i, '--w': Math.max(0.03, width) } as CSSProperties} {...barwa(STEP[key].hue)}>
                <b className="t-num">{f.number(value, 0)}</b>
                <span>{t(STEP[key].word)}{share !== null ? <small>{t('of', { percent: f.percent(share) })}</small> : null}</span>
                <i aria-hidden="true" />
              </li>
            ))}
          </ol>
        </Part>
      ) : null}

      {results.hours.length ? <Hours hours={results.hours} /> : null}

      {results.offers.length ? (
        <Part title={t('offers')} aside={t('used')}>
          <div className="su-list">{results.offers.map(({ id, title, used }) => <Wiersz key={id} start={<Pin icon="tag" hue={HUE.coupons} />} end={<b className="su-way-end">{f.number(used, 0)}</b>}>{f.pick(title)}</Wiersz>)}</div>
        </Part>
      ) : null}
      {more.length ? (
        <Part title={t('details')}>
          <div className="su-list">{more.map(({ icon, hue, name, value, sub, onPress }) => onPress
            ? <Way key={name} icon={icon} hue={hue} end={f.number(value, 0)} {...(sub && { sub })} onPress={onPress}>{name}</Way>
            : <Wiersz key={name} start={<Pin icon={icon} hue={hue} />} end={<b className="su-way-end">{f.number(value, 0)}</b>} {...(sub && { sub })}>{name}</Wiersz>)}</div>
        </Part>
      ) : null}

      {results.rank ? <Rank rank={results.rank} /> : null}
      {owner ? <Money venueId={venue.id} results={results} /> : null}
      <Take venue={venue} today={today} results={results} />

      {plan === 'base' && owner ? <Way card icon="crown" hue={HUE.stories} sub={t('limitMore', { pro: PLANS.pro.resultsDays })} onPress={(press) => router.push('biz.plan', {}, press)}>{t('limit', { base: PLANS.base.resultsDays })}</Way> : null}
      {old ? <Text kind="note" align="middle">{t('old')}</Text> : null}
    </>
  );
}
const Pin = ({ icon, hue }: { icon: IconName; hue: number }) => <span className="wy-pin" {...barwa(hue)}><Icon name={icon} size={20} weight={2.2} /></span>;

/** Midnight comes after eleven in the evening here, as it does behind a bar. */
const inNight = (hour: number) => (hour - MORNING + 24) % 24;

function Hours({ hours }: { hours: BizResults['hours'] }) {
  const t = useT(copy);
  const f = useFormat();
  const [picked, setPicked] = useState<string | null>(null);
  const { cols, best } = useMemo(() => {
    const sums = new Map<number, number>();
    for (const { hour, taps } of hours) sums.set(hour, (sums.get(hour) ?? 0) + taps);
    const places = [...sums.keys()].map(inNight);
    const first = Math.min(...places);
    const list = Array.from({ length: Math.max(...places) - first + 1 }, (_, i): DotCol => {
      const hour = (first + i + MORNING) % 24;
      const value = sums.get(hour) ?? 0;
      const time = f.time(`${String(hour).padStart(2, '0')}:00`);
      return { id: time, value, name: String(hour), label: `${time}, ${t('scans', { count: value })}` };
    });
    return { cols: list, best: list.reduce((most, one) => (one.value > most.value ? one : most)) };
  }, [hours, f, t]);
  return (
    <Part title={t('hourTitle', { time: best.id })}>
      <Dots label={t('hours')} cols={cols} value={picked} onSelect={setPicked} rows={5} idle={t('scans', { count: best.value })} of={(n) => t('scans', { count: n })} />
    </Part>
  );
}

/** The badge from all scans since the beginning. It gives no better place and no discount, so it promises none. */
function Rank({ rank }: { rank: NonNullable<BizResults['rank']> }) {
  const t = useT(copy);
  const f = useFormat();
  const nameOf = (key: string) => f.pick(VENUE_RANKS.find((one) => one.key === key)?.name ?? { pl: key, en: key, it: key });
  const from = VENUE_RANKS.find((one) => one.key === rank.key)?.from ?? 0;
  const share = rank.next ? Math.min(1, Math.max(0, (rank.taps - from) / (rank.next.from - from))) : 1;
  const left = rank.next ? rank.next.from - rank.taps : 0;
  return (
    <section className="wy-rank" {...barwa(HUE.events)} aria-label={t('rank')}>
      <svg viewBox="0 0 120 120" aria-hidden="true"><path d={RING} pathLength={100} /><path d={RING} pathLength={100} style={{ strokeDasharray: `${(share * 100).toFixed(1)} 200` }} /></svg>
      <Icon name="crown" size={38} weight={2} />
      <div>
        <h2>{rank.key ? nameOf(rank.key) : t('rank')}</h2>
        <p>{rank.next ? (rank.key ? t('rankNext', { count: left, name: nameOf(rank.next.key).toLocaleLowerCase() }) : t('rankNone')) : t('rankTop')}</p>
        <small>{t('rankAll', { count: rank.taps })}</small>
      </div>
    </section>
  );
}
/** The pin as a ring, drawn from its point. */
const RING = 'M60 112C28 94 10 74 10 52C10 26 32 8 60 8C88 8 110 26 110 52C110 74 92 94 60 112Z';

/** The owner's own average bill times the coupons really used. We say plainly whose assumption it is. */
function Money({ venueId, results }: { venueId: string; results: BizResults }) {
  const t = useT(copy);
  const locale = useLocale();
  const bill = results.averageBillGrosze ?? null;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(bill ? String(bill / 100).replace('.', ',') : '');
  const [wrong, setWrong] = useState(false);
  const set = useMutation('biz.results.setBill');
  const go = useAct(async () => {
    const amount = Math.round(Number(text.replace(/\s/g, '').replace(',', '.')) * 100);
    const good = Number.isFinite(amount) && amount >= 100 && amount <= 1_000_000;
    setWrong(!good);
    if (!good) return false;
    const answer = await set.run({ venueId, averageBillGrosze: amount });
    if (answer.ok) setOpen(false);
    return answer;
  });
  const made = estimate(results);
  const words = made && estimateWords(made, locale);
  return (
    <Part title={t('money')}>
      {words && !open ? <div className="wy-money k-rise" {...barwa(HUE.points)}><b>{words.total}</b><p>{words.assumption}</p><TextButton onPress={() => setOpen(true)}>{t('moneyChange')}</TextButton></div>
        : bill && !open ? <><p className="su-text">{t('moneyNone')}</p><TextButton onPress={() => setOpen(true)}>{t('moneyChange')}</TextButton></>
        : (
          <form className="wy-bill" onSubmit={(event) => (event.preventDefault(), void go.run())}>
            <p className="su-text">{t('moneyText')}</p>
            <Field label={t('moneyAsk')} value={text} onChange={(next) => (setText(next), setWrong(false))} inputMode="decimal" enterKeyHint="done" maxLength={8} end="zł" {...(wrong && { error: t('moneyBad') })} />
            <Button look="soft" act={go}>{t('moneyGo')}</Button>
          </form>
        )}
    </Part>
  );
}

/** The report of the last whole month as a page, and the numbers on the screen as a table. Both without anything about any guest. */
function Take({ venue, today, results }: { venue: BizVenue; today: DateKey; results: BizResults }) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const month = lastMonth(today);
  const report = useAct(async () => {
    const [numbers, { reportImage }] = await Promise.all([data.call('biz.results.get', { venueId: venue.id, ...month }), import('../silnik/reportImage')]);
    const page = reportOf(numbers, venue, locale);
    await sharePdf(await pdfOf(await reportImage(page, venue, locale), 'A5'), page.file, page.title);
  }, { done: t('saved') });
  const table = useAct(async () => {
    const { text, mime, name } = resultsCsv(results, venue.name, locale);
    await shareFile({ text, mime, name, title: t('title') });
  }, { net: false, done: t('saved') });
  // The base plan keeps seven days: a whole month is not there to be printed.
  const whole = PLANS[venue.plan].resultsDays >= 30;
  return (
    <Part title={t('take')}>
      <div className="wy-take">
        {whole ? <div><Button icon="share" act={report}>{t('report')}</Button><small>{t('reportText', { month: show(month.from, locale, { month: 'long', year: 'numeric' }) })}</small></div> : null}
        <div><Button look="soft" icon="share" act={table}>{t('csv')}</Button><small>{t('csvText')}</small></div>
      </div>
    </Part>
  );
}
