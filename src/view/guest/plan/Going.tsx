/** „Idziemy teraz”: one place on the whole screen, in its colour, and how much time there is. A tick sends it away and the next one comes. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { venueToday } from '../../api';
import { storage } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { Button, Chip, Empty, feel, Icon, Nazwa, say, Screen } from '../../kit';
import { sheets, useBlock } from '../../shell/app';
import { barwa } from '../../theme';
import { serverNow } from '../ekipa/parts';
import type { Bench } from './bench';
import { hueOf, Thing } from './Board';
import { copy } from './copy';
import { PLAN_HUE } from './hue';
import { GOING, goingText, goneIn, minuteOf, nowOf, restFrom } from './now';
import { clockOf } from './times';

const AGAIN_MS = 15_000;

export function Going({ planId, bench, zone, entryKey, onEnd }: { planId: string; bench: Bench; zone: string; entryKey: string; onEnd(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const today = venueToday(serverNow(), zone);
  const [gone, setGone] = useState(() => goneIn(storage.get(GOING), planId, today));
  const [, tick] = useState(0);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), AGAIN_MS);
    return () => clearInterval(timer);
  }, []);
  useBlock(entryKey, true, () => {
    onEnd();
    return true;
  });
  const minute = minuteOf(bench.request, serverNow(), zone);
  const { state, day, current, next, way, leaveIn } = useMemo(() => nowOf(bench.request, bench.slots, minute, gone), [bench.request, bench.slots, minute, gone]);
  const mark = (key: string) => {
    const all = new Set([...gone, key]);
    setGone(all);
    void storage.set(GOING, goingText(planId, today, all));
  };
  const shown = current ?? next;
  if (!shown || day === null) {
    return <div className="pl" {...barwa(PLAN_HUE)}><Screen ground="dusk" onClose={onEnd} left=" "><Empty title={t('allDone')} next={{ name: t('backToPlan'), onPress: onEnd }} /></Screen></div>;
  }
  const { place } = shown.stop;
  const all = bench.slots.filter((slot) => slot.day === day);
  const late = !current && leaveIn !== null && leaveIn < -10;
  const said = current ? t('till', { time: clockOf(current.to) }) : leaveIn === null || leaveIn <= 0 ? t('leaveNow') : leaveIn > 120 ? t('startsAt', { time: clockOf(shown.from) }) : t('leaveIn', { time: f.duration(leaveIn) });
  /** Late: what is left moves to this moment, the lengths stay. */
  const shift = () => {
    const rest = restFrom(bench.request, bench.slots, day, minute, gone, way?.min ?? 0);
    if (!rest) return;
    const { refs, stays, request } = bench;
    feel('klocek');
    bench.put(rest.stops, {}, rest.request);
    say(t('shifted'), { undo: () => bench.put(refs, stays, request) });
  };
  return (
    <div className="pl" {...hueOf(place)}>
      <Screen
        ground="dusk" scroll scrollRef={page} onClose={onEnd} left={<Chip onPress={() => { feel('rozped'); mark(shown.key); }}>{t('skip')}</Chip>}
        footer={(
          <div className="pl-two">
            <Button look="quiet" icon="route" onPress={() => sheets.open('way', { lat: place.lat, lng: place.lng, name: f.pick(place.name), distanceM: null })}>{t('go')}</Button>
            <span data-tick=""><Button icon="check" onPress={() => { feel('stempel'); mark(shown.key); }}>{t('tick')}</Button></span>
          </div>
        )}
      >
        <div key={shown.key} className="pl-now" data-state={state}>
          <span className="pl-now-thing" aria-hidden="true"><Thing place={place} size={236} /></span>
          <Nazwa as="h1" max={58} lines={3}>{f.pick(place.name)}</Nazwa>
          <p className="pl-now-time" role="status">{said}</p>
          {way && !current ? <p className="pl-now-way"><Icon name={way.by === 'ride' ? 'car' : 'walk'} size={20} weight={2.4} />{t('about', { what: [f.duration(Math.max(1, way.min)), way.metres === null ? '' : f.distance(way.metres)].filter(Boolean).join(', ') })}</p> : null}
          {current && next ? <p className="pl-now-way">{t('thenNext', { name: f.pick(next.stop.place.name), time: clockOf(next.from) })}</p> : null}
          {late ? <Chip icon="refresh" onPress={shift}>{t('shift')}</Chip> : null}
        </div>
        <ol className="pl-now-road" aria-label={t('stopsLabel')}>
          {all.map((slot) => <li key={slot.key} {...hueOf(slot.stop.place)} data-gone={gone.has(slot.key) || slot.to <= minute || undefined} aria-current={slot.key === shown.key || undefined}><b>{clockOf(slot.from)}</b></li>)}
        </ol>
      </Screen>
    </div>
  );
}
