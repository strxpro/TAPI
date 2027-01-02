import { useEffect, useRef } from 'react';
import { useAsk, useMutation } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Chip, feel, Nazwa, say, Screen, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { cap, Refusal, serverNow, Trouble } from '../ekipa/parts';
import { askedOf, draftOf, leave } from './asked';
import { useBench } from './bench';
import { copy } from './copy';
import { DayRow } from './DayRow';
import { lengthOf, peopleOf, signOf, spanOf } from './days';
import { PLAN_HUE } from './hue';
import { Table } from './parts';
import { plentyOf, Purse, timesOf, useWallet } from './Purse';
import { clockOf, hoursOf, refsWith } from './times';
import './plan.css';

export default function Draft({ params: { request, stops, name, shorts }, entryKey }: ScreenProps<'guest.draft'>) {
  const t = useT(copy);
  const f = useFormat();
  const scroller = useRef<HTMLDivElement>(null);
  useScroll(entryKey, scroller);
  useLight(entryKey, PLAN_HUE);
  const bench = useBench(entryKey, request, stops, {}, shorts);
  const wallet = useWallet(bench, request, shorts !== undefined);
  const save = useMutation('plans.save', { reason: 'plan' });
  const again = useAsk('plans.generate');
  const keep = async () => {
    const done = await save.run({ name, request: bench.request, stops: refsWith(bench.refs, bench.stays) });
    if (!done.ok) return;
    feel('zgoda');
    say(t('saved'), { at: 'top' });
    router.replace('guest.plan', { planId: done.value.id });
  };
  /** The same answers, another throw. What was there comes back with one touch. */
  const shuffle = async () => {
    const answer = await again.run({ ...bench.request, seed: Math.floor(Math.random() * 1_000_000) });
    if (!answer.ok || router.screen.key !== entryKey) return;
    const next = draftOf(answer.value, name);
    const same = signOf(next.stops) === signOf(bench.refs);
    if (!next.stops.length || same) {
      feel('opor');
      return say(t('otherSame'));
    }
    feel('klocek');
    const { refs, stays, request: before } = bench;
    wallet.laid(next.stops);
    bench.put(next.stops, {}, next.request, next.shorts);
    scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });
    say(t('otherDone'), { undo: () => bench.put(refs, stays, before) });
  };
  const change = () => {
    feel('dotyk');
    // „Zmień” goes back to the questions. A plan from the city has none yet: they open filled in.
    if (router.nav.stacks[router.tab].at(-2)?.name === 'guest.planner') return router.back();
    leave({ text: '', asked: askedOf(bench.request, wallet.money.each) });
    router.push('guest.planner');
  };
  useLanding(bench.slots.length);
  const { from, to } = hoursOf(bench.request, bench.day);
  const people = peopleOf(bench.request);
  return (
    <div className="pl" {...barwa(PLAN_HUE)}>
      <Screen
        ground="dusk" scroll scrollRef={scroller} onClose={() => router.back()} left={<Chip icon="edit" onPress={change}>{t('change')}</Chip>}
        footer={bench.refs.length ? (
          <>
            <Refusal error={save.error ?? again.error} />
            <div className="pl-two">
              <Button look="quiet" icon="refresh" busy={again.busy} onPress={() => void shuffle()}>{t('otherOne')}</Button>
              <span data-save=""><Button icon="bookmark" busy={save.busy} onPress={() => void keep()}>{t('savePlan')}</Button></span>
            </div>
          </>
        ) : undefined}
      >
        <Nazwa as="h1" max={50} lines={2}>{name}</Nazwa>
        <p className="pl-when">{[lengthOf(bench.request) > 1 ? spanOf(bench.request.date, lengthOf(bench.request), (date) => f.date(date)) : `${cap(f.day(bench.request.date, { now: serverNow() }))}, ${clockOf(from)}–${clockOf(to)}`, t('people', { count: people })].join(' · ')}</p>
        <Purse bench={bench} wallet={wallet} />
        <DayRow bench={bench} editable times={timesOf(bench, wallet)} />
        {bench.status === 'loading' ? <Wait blocks={stops.map(() => 1.4)} /> : bench.status === 'error' ? <Trouble error={bench.error} height={360} onAgain={bench.refetch} />
          : <Table bench={bench} board={entryKey} scroller={scroller} editable busy={wallet.busy} times={timesOf(bench, wallet)} plenty={plentyOf(bench, wallet)} />}
        <p className="pl-fine">{t('honest')}</p>
      </Screen>
    </div>
  );
}

/** The plan is laid before one’s eyes: a touch for every card that comes down. */
const LAND_MS = 110;
function useLanding(count: number): void {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !count || calm()) return;
    done.current = true;
    const timers = Array.from({ length: Math.min(count, 7) }, (_, i) => setTimeout(() => feel('klocek'), 220 + i * LAND_MS));
    return () => timers.forEach(clearTimeout);
  }, [count]);
}
