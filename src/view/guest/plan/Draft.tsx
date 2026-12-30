import { useRef } from 'react';
import { PLANNER } from '../../config/business';
import { useMutation } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { feel, Line, say, Screen, Wait } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { cap, Refusal, serverNow, Trouble } from '../ekipa/parts';
import { useBench } from './bench';
import { Board } from './Board';
import { copy } from './copy';
import { Big, keepStays, NoStops, useSums } from './parts';
import { refOf } from './times';

export default function Draft({ params: { request, stops, name }, entryKey }: ScreenProps<'guest.draft'>) {
  const t = useT(copy);
  const f = useFormat();
  const scroller = useRef<HTMLDivElement>(null);
  useScroll(entryKey, scroller);
  const bench = useBench(entryKey, request, stops);
  const save = useMutation('plans.save', { reason: 'plan' });
  const sums = useSums(bench.draft);
  const keep = async () => {
    const done = await save.run({ name, request, stops: bench.refs.map(refOf) });
    if (!done.ok) return;
    const changed = Object.keys(bench.stays).length > 0;
    if (changed) await keepStays(done.value.id, bench.stays);
    feel('zgoda');
    // At the top: the next thing to do is the button at the bottom.
    say(t(changed ? 'savedHere' : 'saved'), { at: 'top' });
    router.replace('guest.plan', { planId: done.value.id });
  };
  const short = stops.length < PLANNER.stops[request.pace];
  return (
    <Screen scroll scrollRef={scroller} onClose={() => router.back()} left={<h1 style={{ font: 'inherit', fontStretch: 'inherit' }}>{cap(f.day(request.date, { now: serverNow() }))}</h1>}
      footer={bench.refs.length ? <><Line height={92}><Big busy={save.busy} onPress={() => void keep()} data={{ 'data-save': '' }}>{t('save')}</Big></Line><Refusal error={save.error} /></> : undefined}
    >
      {bench.status === 'loading' ? <Wait height={520} blocks={stops.map(() => 1)} /> : bench.status === 'error' ? <Trouble error={bench.error} height={460} onAgain={bench.refetch} />
        : bench.refs.length ? <Board bench={bench} board={entryKey} scroller={scroller} editable foot={short ? <>{t('few', { count: stops.length })}<br />{sums}</> : sums} /> : <NoStops onUndo={() => bench.put(stops, {})} />}
    </Screen>
  );
}
