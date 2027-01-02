import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { EventKind, PlanStop, VenueKind } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { storage } from '../../feel/bridge';
import { feel, Icon, KIND_ICON, Rzecz, say, type IconName } from '../../kit';
import { calm, onDraw, Spring, SPRINGS } from '../../motion';
import { sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { EVENT_ICON } from '../miasto/rows';
import type { Bench } from './bench';
import { copy } from './copy';
import { partOf } from './days';
import { useHands } from './hands';
import { usePlanCurrency } from './Purse';
import { clockOf, STEP, type Slot } from './times';
import './plan.css';

/** A card is this high and grows with the time spent there. */
const LOW = 104;
const PX_PER_MIN = 0.36;
const LEARNT = 'tapi.plan.hands';
/** Free time worth filling: shorter than this is only a slow walk. */
const FREE_MIN = 45;

export const iconOf = ({ type, kind }: PlanStop['place']): IconName => (type === 'venue' ? KIND_ICON[(kind ?? 'other') as VenueKind] : type === 'event' ? EVENT_ICON[(kind ?? 'other') as EventKind] : 'flag') ?? 'pin';
export const hueOf = ({ id }: PlanStop['place']) => barwa({ id });
/** The thing of a place. A square or a park without a photograph has no thing of its own: its sign stands there, not somebody else's drawing. */
export const Thing = ({ place, size }: { place: PlanStop['place']; size: number }) => (place.type === 'venue' || place.cover
  ? <Rzecz picture={place.cover} {...(place.type === 'venue' && { kind: (place.kind ?? 'other') as VenueKind })} hue={{ id: place.id }} size={size} />
  : <Icon name={iconOf(place)} size={Math.round(size * 0.66)} weight={1.9} />);

/** The day as a pile of coloured cards. They change places by themselves when the plan does, and under the finger when it is carried. */
export function Board({ bench, board, scroller, editable, times }: { bench: Bench; board: string; scroller: RefObject<HTMLDivElement | null>; editable: boolean; times: number }) {
  const t = useT(copy);
  const f = useFormat();
  const box = useRef<HTMLDivElement>(null);
  const byHand = useRef(false);
  const { slots, warnings, counting } = bench;
  const currency = usePlanCurrency(bench.draft);
  /** The hint is there until the hands have learnt it. */
  const [known, setKnown] = useState(() => storage.get(LEARNT) !== null);
  const learn = () => {
    if (known) return;
    setKnown(true);
    void storage.set(LEARNT, '1');
  };
  useFlip(box, slots.map(({ key }) => key).join(), byHand);
  const hands = useHands(box, {
    scroller, disabled: !editable || slots.length < 1,
    onMove(from, to) {
      learn();
      byHand.current = true;
      bench.move(from, to);
    },
    async onSwap(at) {
      learn();
      return (await bench.swap(at)) !== null;
    },
  });
  const more = () => {
    feel('dotyk');
    sheets.open('plan-add', { board });
  };
  const last = slots.at(-1);
  return (
    <>
      {editable && !known && slots.length > 1 ? <p className="pl-how">{t('how')}</p> : null}
      <div ref={box} className="plan" onPointerDown={hands} onContextMenu={(event) => event.preventDefault()}>
        {slots.flatMap((slot, i) => {
          const { place, costGrosze } = slot.stop;
          const name = f.pick(place.name);
          const warning = warnings.get(slot.key);
          const long = slot.to - slot.from;
          const next = slots[i + 1];
          return [
            <div key={slot.key} className="plan-stop" data-at-start="" data-stop={slot.key} data-shows={(editable && !known && i === 0 && slots.length > 1) || undefined} data-warning={warning} {...hueOf(place)} style={{ '--turn': Math.min(i, 6), minHeight: Math.round(LOW + Math.min(long, 240) * PX_PER_MIN) } as CSSProperties}>
              <button
                type="button" className="plan-card" data-press=""
                aria-label={`${t('stop', { n: i + 1, name, from: clockOf(slot.from), to: clockOf(slot.to) })}${warning ? `, ${t(warning)}` : place.holiday ? `, ${t('dayOff')}` : ''}${place.sample ? `, ${t('sample')}` : ''}`}
                onPointerDown={() => feel('ugiecie')}
                onClick={() => sheets.open('plan-stop', { board, at: slot.key })}
              >
                <span className="plan-main">
                  <span className="plan-time"><b data-counting={counting || undefined}>{clockOf(slot.from)}</b><small>{f.duration(long)}</small></span>
                  <strong>{name}</strong>
                  {warning || place.holiday ? <em>{warning ? t(warning) : t('dayOff')}</em> : null}
                  <span className="plan-under"><Icon name={iconOf(place)} size={16} weight={2.4} />{[t(partOf(clockOf(slot.from))), place.district].filter(Boolean).join(' · ')}{place.sample ? <i className="plan-sample">{t('sample')}</i> : null}</span>
                  <span className="plan-price">{costGrosze === null ? t('priceThere') : costGrosze ? t('about', { what: f.money(costGrosze * times, { currency }) }) : t('free')}</span>
                </span>
                <span className="plan-thing" aria-hidden="true"><Thing place={place} size={118} /></span>
              </button>
            </div>,
            <Edge key={`${slot.key}-edge`} slot={slot} next={next} name={name} editable={editable && !slot.fixed} onStay={(minutes) => bench.stay(i, minutes)} onUndo={() => { const { refs, stays } = bench; return () => bench.put(refs, stays); }} />,
            ...(editable && next && next.rest >= FREE_MIN ? [
              <button key={`${slot.key}-free`} type="button" className="plan-free" data-press="" onClick={more}><b>{clockOf(slot.to)}</b><span>{t('freeTime', { time: f.duration(next.rest) })}</span><Icon name="plus" size={22} weight={2.8} /></button>,
            ] : []),
          ];
        })}
      </div>
      {editable ? <button type="button" className="plan-free" data-add="" data-press="" onClick={more}><b>{last ? clockOf(last.to) : ''}</b><span>{t('whatHere')}</span><Icon name="plus" size={22} weight={2.8} /></button> : null}
    </>
  );
}

/** Another order: every card goes from where it was to where it is. Stretching a card is not an order, and a carried one has already arrived. */
function useFlip(box: RefObject<HTMLElement | null>, order: string, byHand: RefObject<boolean>): void {
  const was = useRef<{ order: string; tops: Map<string, number> }>({ order, tops: new Map() });
  const moving = useRef(new Map<string, () => void>());
  useLayoutEffect(() => {
    const all = [...(box.current?.querySelectorAll<HTMLElement>('[data-stop]') ?? [])];
    const tops = new Map(all.map((el) => [el.dataset.stop!, el.offsetTop]));
    if (order !== was.current.order && !byHand.current && !calm()) {
      for (const el of all) {
        const key = el.dataset.stop!;
        const by = (was.current.tops.get(key) ?? tops.get(key)!) - tops.get(key)!;
        moving.current.get(key)?.();
        if (Math.abs(by) < 1) continue;
        const spring = new Spring(by, SPRINGS.gum);
        const draw = () => { el.style.transform = spring.still ? '' : `translateY(${spring.p.toFixed(1)}px)`; };
        const off = onDraw(() => {
          draw();
          if (spring.still) stop();
        });
        const stop = () => {
          off();
          spring.stop();
          el.style.transform = '';
          moving.current.delete(key);
        };
        moving.current.set(key, stop);
        spring.to(0);
        draw();
      }
    }
    byHand.current = false;
    was.current = { order, tops };
  });
  useLayoutEffect(() => () => moving.current.forEach((stop) => stop()), []);
}

/** So long the finger rests on the dash before it takes it: quicker than that, it is scrolling. */
const TAKE_MS = 180;
const STILL = 8;

/** Between two stops: the walk, and in the middle a dash to hold and pull to stay longer. Everywhere else a finger scrolls. */
function Edge({ slot, next, name, editable, onStay, onUndo }: { slot: Slot; next: Slot | undefined; name: string; editable: boolean; onStay(minutes: number): void; /** The plan as it is now, to come back to. */ onUndo(): () => void }) {
  const t = useT(copy);
  const f = useFormat();
  const long = slot.to - slot.from;
  const latest = useRef({ long, onStay, onUndo });
  latest.current = { long, onStay, onUndo };
  const end = useRef<(() => void) | null>(null);
  const [held, setHeld] = useState(false);
  useEffect(() => () => end.current?.(), []);
  const take = (event: ReactPointerEvent<HTMLElement>) => {
    // The card under it is not to be carried.
    event.stopPropagation();
    if (event.button || end.current) return;
    const { pointerId, clientX: x0, clientY: y0 } = event;
    const from = latest.current.long;
    const back = latest.current.onUndo();
    let [on, y, zero, last] = [false, y0, y0, from];
    const timer = setTimeout(() => {
      on = true;
      zero = y;
      setHeld(true);
      feel('klocek');
    }, TAKE_MS);
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      y = e.clientY;
      if (!on) return Math.hypot(e.clientX - x0, y - y0) > STILL ? stop() : undefined;
      const wanted = Math.round((from + (y - zero) / PX_PER_MIN) / STEP) * STEP;
      if (wanted === last) return;
      last = wanted;
      feel('przeskok');
      latest.current.onStay(wanted);
    };
    // Taken, it may not turn into scrolling any more.
    const keep = (e: TouchEvent) => { if (on && e.cancelable) e.preventDefault(); };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const was = on;
      stop();
      if (!was) return;
      if (e.type === 'pointercancel') return void (last !== from && back());
      if (last === from) return feel('cofnij');
      feel('zatrzask');
      say(t('stayed', { name, time: f.duration(latest.current.long) }), { undo: back });
    };
    const stop = () => {
      clearTimeout(timer);
      end.current = null;
      setHeld(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('touchmove', keep);
    };
    end.current = stop;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('touchmove', keep, { passive: false });
  };
  const metres = next?.stop.fromPreviousM ?? null;
  const walk = next && metres !== null ? [next.walk > 0 ? f.duration(next.walk) : '', f.distance(metres)].filter(Boolean).join(', ') : '';
  return (
    <div className="plan-edge" data-at-start="" data-last={!next || undefined}>
      <span>{walk ? <><Icon name={next?.stop.by === 'ride' ? 'car' : 'walk'} size={16} weight={2.3} />{t('about', { what: walk })}</> : next ? null : t('dayEnd', { time: clockOf(slot.to) })}</span>
      {editable ? (
        <div
          className="plan-grip" data-edge={slot.key} data-held={held || undefined} role="slider" tabIndex={0} aria-label={t('edge', { name })} aria-valuenow={long} aria-valuemin={STEP} aria-valuemax={1440} aria-valuetext={f.duration(long)} aria-orientation="vertical"
          onPointerDown={take} onContextMenu={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            const by = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 3 * STEP : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -3 * STEP : 0;
            if (!by) return;
            event.preventDefault();
            feel('przeskok');
            onStay(long + by);
          }}
        ><i aria-hidden="true" />{next ? null : <small aria-hidden="true">{t('longer')}</small>}</div>
      ) : null}
    </div>
  );
}
