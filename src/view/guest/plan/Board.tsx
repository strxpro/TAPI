import { useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { storage } from '../../feel/bridge';
import { feel, Icon, Photo } from '../../kit';
import { useDrag } from '../../motion';
import { sheets } from '../../shell/app';
import type { Bench } from './bench';
import { copy } from './copy';
import { useHands } from './hands';
import { clockOf, STEP, type Slot } from './times';
import './plan.css';

/** A card is this high and grows with the time spent there. */
const LOW = 88;
const PX_PER_MIN = 0.42;
const LEARNT = 'tapi.plan.hands';

/** The day hour by hour: the time and a line at the left, the places at the right. */
export function Board({ bench, board, scroller, editable }: { bench: Bench; board: string; scroller: RefObject<HTMLDivElement | null>; editable: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const box = useRef<HTMLDivElement>(null);
  const { slots, warnings, counting } = bench;
  /** The hint is there until the hands have learnt it. */
  const [known, setKnown] = useState(() => storage.get(LEARNT) !== null);
  const learn = () => {
    if (known) return;
    setKnown(true);
    void storage.set(LEARNT, '1');
  };
  const hands = useHands(box, {
    scroller, disabled: !editable || slots.length < 1,
    onMove(from, to) {
      learn();
      bench.move(from, to);
    },
    async onSwap(at) {
      learn();
      return (await bench.swap(at)) !== null;
    },
  });
  return (
    <>
      <div ref={box} className="plan" onPointerDown={hands} onContextMenu={(event) => event.preventDefault()}>
        {slots.flatMap((slot, i) => {
          const { place, costGrosze } = slot.stop;
          const name = f.pick(place.name);
          const note = f.pick(place.note) || place.address || '';
          const warning = warnings.get(slot.key);
          const long = slot.to - slot.from;
          return [
            <div key={slot.key} className="plan-stop" data-stop={slot.key} data-warning={warning} style={{ '--turn': Math.min(i, 6), minHeight: Math.round(LOW + long * PX_PER_MIN) } as CSSProperties}>
              <div className="plan-rail">
                <b data-counting={counting || undefined}>{clockOf(slot.from)}</b>
                <i>{slot.fixed ? <Icon name="calendar" size={15} /> : i + 1}</i>
                <u />
              </div>
              <button
                type="button" className="plan-card" data-press=""
                aria-label={`${t('stop', { n: i + 1, name, from: clockOf(slot.from), to: clockOf(slot.to) })}${warning ? `, ${t(warning)}` : ''}`}
                onPointerDown={() => feel('ugiecie')}
                onClick={() => sheets.open('plan-stop', { board, at: slot.key })}
              >
                <span className="plan-main">
                  <strong>{name}</strong>
                  {warning ? <em>{t(warning)}</em> : note ? <span className="plan-note">{note}</span> : null}
                  <span className="plan-price">{costGrosze === null ? null : <b>{costGrosze ? t('about', { what: f.money(costGrosze) }) : t('free')}</b>}<span>{f.duration(long)}</span></span>
                </span>
                {place.cover ? <Photo photo={place.cover} className="plan-photo" /> : null}
              </button>
            </div>,
            <Edge key={`${slot.key}-edge`} slot={slot} next={slots[i + 1]} name={name} editable={editable && !slot.fixed} onStay={(minutes) => bench.stay(i, minutes)} />,
          ];
        })}
      </div>
      {editable && !known ? <p className="pl-small">{t('how')}</p> : null}
    </>
  );
}

/** Between two stops: the walk, and the bar that can be pulled to stay longer. */
function Edge({ slot, next, name, editable, onStay }: { slot: Slot; next: Slot | undefined; name: string; editable: boolean; onStay(minutes: number): void }) {
  const t = useT(copy);
  const f = useFormat();
  const from = useRef(0);
  const last = useRef(0);
  const long = slot.to - slot.from;
  const drag = useDrag({
    axis: 'y', slop: 3, disabled: !editable,
    onStart() {
      from.current = last.current = long;
      feel('ugiecie');
    },
    onMove({ dy }) {
      const wanted = Math.round((from.current + dy / PX_PER_MIN) / STEP) * STEP;
      if (wanted === last.current) return;
      last.current = wanted;
      feel('przeskok');
      onStay(wanted);
    },
    onEnd: () => feel('klocek'),
  });
  const metres = next?.stop.fromPreviousM ?? null;
  const walk = next && metres !== null ? [f.distance(metres), next.walk > 0 && !next.fixed ? f.duration(next.walk) : ''].filter(Boolean).join(', ') : '';
  return (
    <div
      className="plan-edge" {...(editable ? { ...drag, 'data-edge': slot.key, role: 'slider', tabIndex: 0, 'aria-label': t('edge', { name }), 'aria-valuenow': long, 'aria-valuemin': STEP, 'aria-valuemax': 1440, 'aria-valuetext': f.duration(long), 'aria-orientation': 'vertical' as const } : {})}
      onKeyDown={(event) => {
        const by = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 3 * STEP : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -3 * STEP : 0;
        if (!by || !editable) return;
        event.preventDefault();
        feel('przeskok');
        onStay(long + by);
      }}
    >
      <u data-last={!next || undefined} />
      <span>{walk ? <><Icon name="walk" size={14} />{t('about', { what: walk })}</> : next ? null : t('dayEnd', { time: clockOf(slot.to) })}</span>
      {editable ? <i aria-hidden="true" /> : null}
    </div>
  );
}
