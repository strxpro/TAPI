/**
 * „Plan na dziś”, grown out of its button in „Odkrywaj”: what to do with the rest of the day for the money there is. The knob sets the
 * sum, the bar shows at once what it goes on, the road shows where. The app counts it from the hours and prices of places, and says so.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { currencyIn, metresBetween, useQuery, useTown } from '../../api';
import type { PlanRequest, PlanStop } from '../../api/contract';
import { Button, Chip, Droga, feel, Icon, IconWord, Naglowek, Screen, TextButton, Wait } from '../../kit';
import { dateKey, useFormat, useT } from '../../i18n/core';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { useMinute } from '../miasto/hours';
import { useNear } from '../miasto/near';
import { draftOf } from '../miasto/plans';
import { words } from '../miasto/words';
import { keepDay, nearest, readDay, SUMS, type Day } from './day';
import { isPlenty } from './days';
import { PLAN_HUE } from './hue';
import { Knob } from './Knob';
import './today.css';

/** Nobody plans by foot in a town they only look at, m. */
const HERE_M = 40_000;
const QUARTER = 15;
const MOST = 12;
const two = (n: number) => String(n).padStart(2, '0');
const hm = (minutes: number) => `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;

export default function Today({ entryKey, active }: ScreenProps<'guest.today'>) {
  const t = useT(words);
  const f = useFormat();
  const view = useRef<HTMLDivElement>(null);
  useScroll(entryKey, view);
  useLight(entryKey, PLAN_HUE);
  const { town } = useTown();
  const now = useMinute(active);
  const today = dateKey(now, town.timezone);
  const near = useNear();
  const at = near.status === 'on' && metresBetween(near.at, town) < HERE_M ? near.at : null;
  const currency = currencyIn(town);
  const sums = SUMS[currency];
  const [set, setSet] = useState(() => readDay(currency));
  const keep = (next: Day) => {
    setSet(next);
    keepDay(currency, next);
  };
  const [seed, setSeed] = useState(1);

  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: town.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const minute = Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  // Nobody starts in the middle of the night: then the day begins at ten.
  const from = minute < 9 * 60 ? 10 * 60 : Math.ceil((minute + 10) / QUARTER) * QUARTER;
  const to = from < 20 * 60 ? 23 * 60 : from + 3 * 60;
  const perPerson = set.sum === null ? null : Math.floor((set.each ? set.sum : set.sum / set.people) * 100);
  const wish = useMemo<PlanRequest | null>(() => (from > 22 * 60 + 30 ? null : {
    date: today, from: hm(from), to: hm(to), moods: [], pace: 'slow', people: set.people, who: set.people === 1 ? 'solo' : set.people === 2 ? 'pair' : 'crew',
    budgetGrosze: perPerson, start: at, seed, town: town.id,
  }), [today, from, to, set.people, perPerson, at, seed, town.id]);
  // While the knob turns the question waits: one for the place it stopped at.
  const request = useSettled(wish, 260);
  const asked = useQuery('plans.generate', request ?? EMPTY, { enabled: request !== null, keepPrevious: true, pollMs: false });
  const stops: readonly PlanStop[] = asked.data?.stops ?? [];

  const times = set.each ? 1 : set.people;
  const last = sums.length;
  const step = set.sum === null ? last : nearest(sums, set.sum);
  const money = (grosze: number) => f.money(Math.round(grosze / 100) * 100, { currency });
  const known = stops.reduce((all, { costGrosze }) => all + (costGrosze ?? 0), 0) * times;
  const whole = set.sum === null ? null : set.sum * 100;
  const left = whole === null ? null : whole - known;
  /** More money would lay the same: said in the words of the plan itself. */
  const plenty = request !== null && isPlenty(request, stops, (asked.data?.days ?? []).map(({ short }) => short), currency);
  const turn = (each: boolean) => {
    if (each === set.each) return;
    feel('wybor');
    keep({ ...set, each, sum: set.sum === null ? null : sums[nearest(sums, each ? set.sum / set.people : set.sum * set.people)] ?? null });
  };
  const count = (by: number) => {
    feel('przeskok');
    keep({ ...set, people: set.people + by });
  };
  return (
    <div className="dn" {...barwa(PLAN_HUE)}>
      <Screen ground="dusk" scroll scrollRef={view} onClose={() => router.back()} {...(stops.length > 0 && { footer: (
        <div className="dn-foot">
          <Button icon="route" onPress={open}>{t('planOpen')}</Button>
          <IconWord icon="refresh" label={t('planAnother')} onPress={() => { feel('klocek'); setSeed(seed + 1); }}>{t('planOther')}</IconWord>
        </div>
      ) })}>
        <Naglowek as="h1">{t('plan')}</Naglowek>
        <div className="dn-set">
          <Knob step={step} last={last} label={t(set.each ? 'budget' : 'budgetAll')} text={set.sum === null ? '∞' : f.money(set.sum * 100, { currency })} note={set.sum === null ? t('noLimit') : t(set.each ? 'perPersonShort' : 'perAllShort')}
            onStep={(next) => keep({ ...set, sum: next === last ? null : sums[next] ?? null })} />
          <div>
            <div className="dn-people" role="group" aria-label={t('peopleLabel')}>
              <button type="button" data-press="" aria-label={t('less')} disabled={set.people <= 1} onClick={() => count(-1)}><Icon name="minus" size={18} weight={2.8} /></button>
              <span role="status"><b>{set.people}</b><small>{t('company', { count: set.people }).replace(/^\d+\s*/, '')}</small></span>
              <button type="button" data-press="" aria-label={t('more')} disabled={set.people >= MOST} onClick={() => count(1)}><Icon name="plus" size={18} weight={2.8} /></button>
            </div>
            <div className="dn-each" role="group" aria-label={t('planMoney')}>
              <Chip on={set.each} onPress={() => turn(true)}>{t('perPerson')}</Chip>
              <Chip on={!set.each} onPress={() => turn(false)}>{t('perAll')}</Chip>
            </div>
          </div>
        </div>
        {!request ? <p className="od-lead">{t('planNone')}</p>
          : asked.status === 'loading' ? <Wait blocks={[1, 1]} />
          : asked.status === 'error' ? <p className="od-lead">{t('planOff')} <TextButton onPress={asked.refetch}>{t('again')}</TextButton></p>
          : stops.length ? (
            <>
              <Money stops={stops} times={times} whole={whole} left={left} money={money} busy={asked.refreshing || request !== wish} />
              {plenty ? <p className="dn-plenty" role="status">{t('planPlenty')}</p> : null}
              <Droga label={t('plan')} small stops={stops.map(({ place, arrive }) => ({ id: `${place.type}-${place.id}`, time: arrive, name: f.pick(place.name), picture: place.cover, ...(place.type === 'venue' && place.kind && { kind: place.kind as never }) }))}
                onStop={(id, press) => {
                  const stop = stops.find(({ place }) => `${place.type}-${place.id}` === id);
                  if (stop?.place.type === 'venue') router.push('guest.venue', { venueId: stop.place.id }, press);
                  else if (stop?.place.type === 'event') router.push('guest.event', { eventId: stop.place.id }, press);
                  else open();
                }} />
            </>
          ) : <p className="od-lead">{t('planPoor')}</p>}
        <div className="dn-more">
          <TextButton onPress={() => router.push('guest.planner')}>{t(request ? 'planSay' : 'planGo')}</TextButton>
          <p className="dn-fine">{t('planNote')}</p>
        </div>
      </Screen>
    </div>
  );

  function open() {
    if (asked.data) router.push('guest.draft', draftOf(asked.data, t('plan')));
  }
}
const EMPTY: PlanRequest = { date: '2000-01-01', from: '10:00', to: '12:00', moods: [], pace: 'slow', budgetGrosze: null, start: null, seed: 0 };

function useSettled<T>(value: T, ms: number): T {
  const [now, setNow] = useState(value);
  useEffect(() => {
    if (now === value) return;
    const timer = setTimeout(() => setNow(value), ms);
    return () => clearTimeout(timer);
  }, [value, now, ms]);
  return now;
}

/** Where the money goes: one field for every stop, as wide as its cost, in the colour of the place, and what is left. */
function Money({ stops, times, whole, left, money, busy }: { stops: readonly PlanStop[]; times: number; whole: number | null; left: number | null; money(grosze: number): string; busy: boolean }) {
  const t = useT(words);
  const f = useFormat();
  const paid = stops.filter(({ costGrosze }) => costGrosze);
  const known = paid.reduce((all, { costGrosze }) => all + (costGrosze ?? 0), 0) * times;
  const all = Math.max(known, whole ?? 0) || 1;
  const over = left !== null && left < 0;
  return (
    <div className="dn-money" data-busy={busy || undefined}>
      <p><b>{paid.length ? t('spent', { sum: money(known) }) : t('askPrice')}</b>{left === null || !paid.length ? null : <span>{t(over ? 'over' : 'left', { sum: money(Math.abs(left)) })}</span>}</p>
      <div className="dn-money-bar" role="img" aria-label={[...paid.map(({ place, costGrosze }) => `${f.pick(place.name)}: ${money((costGrosze ?? 0) * times)}`), left !== null && left > 0 ? t('left', { sum: money(left) }) : null].filter(Boolean).join(', ')}>
        {paid.map(({ place, costGrosze }) => {
          const part = ((costGrosze ?? 0) * times) / all;
          return <i key={`${place.type}-${place.id}`} {...barwa({ id: place.id })} style={{ flexGrow: part }}>{part > 0.17 ? money((costGrosze ?? 0) * times) : null}</i>;
        })}
        {left !== null && left > 0 ? <i data-left="" style={{ flexGrow: left / all }} /> : null}
      </div>
    </div>
  );
}
