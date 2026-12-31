import { useRef } from 'react';
import { PLANNER } from '../../config/business';
import { useAsk, useMutation } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, feel, PageHead, say, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { cap, Refusal, serverNow, Trouble } from '../ekipa/parts';
import { useBench } from './bench';
import { Board } from './Board';
import { copy } from './copy';
import { signOf } from './days';
import { Cost, DayLine, NoStops } from './parts';
import { draftOf } from './Planner';
import { clockOf, endOf, minutesOf, refsWith } from './times';

export default function Draft({ params: { request, stops, name, shorts }, entryKey }: ScreenProps<'guest.draft'>) {
  const t = useT(copy);
  const f = useFormat();
  const scroller = useRef<HTMLDivElement>(null);
  useScroll(entryKey, scroller);
  const bench = useBench(entryKey, request, stops, {}, shorts);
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
    bench.put(next.stops, {}, next.request, next.shorts);
    scroller.current?.scrollTo({ top: 0, behavior: 'smooth' });
    say(t('otherDone'), { undo: () => bench.put(refs, stays, before) });
  };
  const { slots } = bench;
  const hours = Math.max(1, Math.round((endOf(request) - minutesOf(request.from)) / 60));
  const short = stops.length < PLANNER.stops[request.pace];
  return (
    <Screen
      scroll scrollRef={scroller} onClose={() => router.back()}
      left={<span className="k-eyebrow">{cap(f.day(request.date, { now: serverNow() }))}</span>}
      right={<button type="button" className="pl-edit" data-press="" onClick={() => { feel('dotyk'); router.back(); }}>{t('editAsk')}</button>}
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
      <PageHead bar={false} title={t('planFor', { count: hours })} sub={short ? t('few', { count: stops.length }) : undefined} />
      {bench.status === 'loading' ? <Wait blocks={[1.4, ...stops.map(() => 1.4)]} /> : bench.status === 'error' ? <Trouble error={bench.error} height={460} onAgain={bench.refetch} />
        : bench.refs.length ? (
          <>
            <Cost draft={bench.draft} />
            <DayLine end={slots.length ? `${clockOf(slots[0]!.from)}–${clockOf(slots.at(-1)!.to)}` : ''}>{counted(f.locale, bench.refs.length, 'stop')}</DayLine>
            <Board bench={bench} board={entryKey} scroller={scroller} editable />
          </>
        ) : <NoStops onUndo={() => bench.put(stops, {}, request, shorts)} />}
    </Screen>
  );
}
