/**
 * „Plan na dziś”: what to do with the rest of the day for the money there is. The knob sets the sum, the bar shows at once what it goes on,
 * the road shows where. It is the app that counts it, from the hours and the prices of places, and it says so.
 */
import { memo, useEffect, useMemo, useState } from 'react';
import { currencyIn, useQuery, useSession } from '../../api';
import type { Currency, PlanRequest, PlanStop } from '../../api/contract';
import { Button, Chip, Droga, feel, Icon, Pietro, TextButton, Wait } from '../../kit';
import { storage } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { isPlenty } from '../plan/days';
import type { City } from './data';
import { Knob } from './Knob';
import { draftOf } from './plans';
import { words } from './words';

/** What can be set, in whole złoty or euro; after the last one there is no limit. */
const SUMS: Record<Currency, readonly number[]> = {
  PLN: [0, 20, 30, 40, 50, 60, 70, 80, 90, 100, 120, 140, 160, 180, 200, 250, 300, 350, 400, 500, 600, 800, 1000],
  EUR: [0, 5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 100, 120, 150, 200, 250, 300],
};
const FIRST: Record<Currency, number> = { PLN: 120, EUR: 40 };
const KEY = 'city.budget';
const QUARTER = 15;
const MOST = 12;
const two = (n: number) => String(n).padStart(2, '0');
const hm = (minutes: number) => `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;

interface Set { sum: number | null; people: number; each: boolean }
const readSet = (currency: Currency): Set => {
  try {
    const kept = JSON.parse(storage.get(`${KEY}.${currency}`) ?? 'null') as Partial<Set> | null;
    if (kept && (kept.sum === null || typeof kept.sum === 'number') && typeof kept.people === 'number') return { sum: kept.sum, people: Math.min(MOST, Math.max(1, kept.people)), each: kept.each !== false };
  } catch { /* somebody else’s value */ }
  return { sum: FIRST[currency], people: 2, each: true };
};
const nearest = (sums: readonly number[], sum: number) => sums.reduce((best, one, i) => (Math.abs(one - sum) < Math.abs((sums[best] ?? 0) - sum) ? i : best), 0);

export const PlanFloor = memo(function PlanFloor({ city, hue }: { city: City; hue: number }) {
  const t = useT(words);
  const f = useFormat();
  const { town, now, today } = city;
  const signedIn = Boolean(useSession()?.me);
  const currency = currencyIn(town);
  const sums = SUMS[currency];
  const [set, setSet] = useState(() => readSet(currency));
  const keep = (next: Set) => {
    setSet(next);
    void storage.set(`${KEY}.${currency}`, JSON.stringify(next)).catch(() => undefined);
  };
  const [seed, setSeed] = useState(1);
  const own = useQuery('plans.today', {}, { enabled: signedIn }).data ?? null;

  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: town.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const minute = Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  // Nobody starts in the middle of the night: then the day begins at ten.
  const from = minute < 9 * 60 ? 10 * 60 : Math.ceil((minute + 10) / QUARTER) * QUARTER;
  const to = from < 20 * 60 ? 23 * 60 : from + 3 * 60;
  const perPerson = set.sum === null ? null : Math.floor((set.each ? set.sum : set.sum / set.people) * 100);
  const wish = useMemo<PlanRequest | null>(() => (from > 22 * 60 + 30 ? null : {
    date: today, from: hm(from), to: hm(to), moods: [], pace: 'slow', people: set.people, who: set.people === 1 ? 'solo' : set.people === 2 ? 'pair' : 'crew',
    budgetGrosze: perPerson, start: city.at, seed, town: town.id,
  }), [today, from, to, set.people, perPerson, city.at, seed, town.id]);
  // While the knob turns the question waits: one for the place it stopped at.
  const request = useSettled(wish, 260);
  const asked = useQuery('plans.generate', request ?? EMPTY, { enabled: request !== null && !own, keepPrevious: true, pollMs: false });
  const draft = own?.draft ?? asked.data ?? null;
  const stops: readonly PlanStop[] = draft?.stops ?? [];

  const times = set.each ? 1 : set.people;
  const last = sums.length;
  const step = set.sum === null ? last : nearest(sums, set.sum);
  const money = (grosze: number) => f.money(Math.round(grosze / 100) * 100, { currency });
  const known = stops.reduce((all, { costGrosze }) => all + (costGrosze ?? 0), 0) * times;
  const whole = set.sum === null || own ? null : set.sum * 100;
  const left = whole === null ? null : whole - known;
  /** More money would lay the same: said in the words of the plan itself. */
  const plenty = !own && request !== null && isPlenty(request, stops, (draft?.days ?? []).map(({ short }) => short), currency);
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
    <Pietro hue={hue} title={t(own ? 'planYours' : 'plan')} full={false} id="plan" edge="ticket">
      {own ? null : (
        <div className="od-set">
          <Knob step={step} last={last} label={t(set.each ? 'budget' : 'budgetAll')} text={set.sum === null ? '∞' : f.money(set.sum * 100, { currency })} note={set.sum === null ? t('noLimit') : t(set.each ? 'perPersonShort' : 'perAllShort')}
            onStep={(next) => keep({ ...set, sum: next === last ? null : sums[next] ?? null })} />
          <div>
            <div className="od-people" role="group" aria-label={t('peopleLabel')}>
              <button type="button" data-press="" aria-label={t('less')} disabled={set.people <= 1} onClick={() => count(-1)}><Icon name="minus" size={18} weight={2.8} /></button>
              <span role="status"><b>{set.people}</b><small>{t('company', { count: set.people }).replace(/^\d+\s*/, '')}</small></span>
              <button type="button" data-press="" aria-label={t('more')} disabled={set.people >= MOST} onClick={() => count(1)}><Icon name="plus" size={18} weight={2.8} /></button>
            </div>
            <div className="od-each" role="group" aria-label={t('planMoney')}>
              <Chip on={set.each} onPress={() => turn(true)}>{t('perPerson')}</Chip>
              <Chip on={!set.each} onPress={() => turn(false)}>{t('perAll')}</Chip>
            </div>
          </div>
        </div>
      )}
      {!own && !request ? <p className="od-lead">{t('planNone')}</p>
        : !own && asked.status === 'loading' ? <Wait blocks={[1, 1]} />
        : !own && asked.status === 'error' ? <p className="od-lead">{t('planOff')} <TextButton onPress={asked.refetch}>{t('again')}</TextButton></p>
        : stops.length ? (
          <>
            <Money stops={stops} times={times} whole={whole} left={left} money={money} busy={!own && (asked.refreshing || request !== wish)} />
            {plenty ? <p className="od-plenty" role="status">{t('planPlenty')}</p> : null}
            <Droga label={t('plan')} small stops={stops.map(({ place, arrive }) => ({ id: `${place.type}-${place.id}`, time: arrive, name: f.pick(place.name), picture: place.cover, ...(place.type === 'venue' && place.kind && { kind: place.kind as never }) }))}
              onStop={(id, press) => {
                const stop = stops.find(({ place }) => `${place.type}-${place.id}` === id);
                if (stop?.place.type === 'venue') router.push('guest.venue', { venueId: stop.place.id }, press);
                else if (stop?.place.type === 'event') router.push('guest.event', { eventId: stop.place.id }, press);
                else open();
              }} />
          </>
        ) : <p className="od-lead">{t(own ? 'planEmpty' : 'planPoor')}</p>}
      <div className="od-do">
        {stops.length || own ? <Button icon="route" onPress={open}>{t('planOpen')}</Button> : <Button icon="route" onPress={() => router.push('guest.planner')}>{t('planGo')}</Button>}
        {stops.length && !own ? <Button look="soft" icon="refresh" busy={asked.refreshing && request === wish} onPress={() => { feel('klocek'); setSeed(seed + 1); }}>{t('planAnother')}</Button> : null}
        <TextButton onPress={() => router.push('guest.planner')}>{t('planSay')}</TextButton>
      </div>
      <p className="od-fine">{t('planNote')}</p>
    </Pietro>
  );

  function open() {
    if (own) return router.push('guest.plan', { planId: own.id });
    if (asked.data) router.push('guest.draft', draftOf(asked.data, t('plan')));
  }
});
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
    <div className="od-money" data-busy={busy || undefined}>
      <p><b>{paid.length ? t('spent', { sum: money(known) }) : t('askPrice')}</b>{left === null || !paid.length ? null : <span>{t(over ? 'over' : 'left', { sum: money(Math.abs(left)) })}</span>}</p>
      <div className="od-money-bar" role="img" aria-label={[...paid.map(({ place, costGrosze }) => `${f.pick(place.name)}: ${money((costGrosze ?? 0) * times)}`), left !== null && left > 0 ? t('left', { sum: money(left) }) : null].filter(Boolean).join(', ')}>
        {paid.map(({ place, costGrosze }) => {
          const part = ((costGrosze ?? 0) * times) / all;
          return <i key={`${place.type}-${place.id}`} {...barwa({ id: place.id })} style={{ flexGrow: part }}>{part > 0.17 ? money((costGrosze ?? 0) * times) : null}</i>;
        })}
        {left !== null && left > 0 ? <i data-left="" style={{ flexGrow: left / all }} /> : null}
      </div>
    </div>
  );
}
