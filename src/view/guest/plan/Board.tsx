import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { storage } from '../../feel/bridge';
import { Block, feel, Photo, Stack, Text, toneFor, Word } from '../../kit';
import { useDrag } from '../../motion';
import { sheets } from '../../shell/app';
import type { Bench } from './bench';
import { copy } from './copy';
import { useHands } from './hands';
import { clockOf, STEP, type Slot } from './times';
import './plan.css';

/** The lowest a stop can get and still be read and hit. */
const LOW = 82;
const GAP = 30;
const LEARNT = 'tapi.plan.hands';

/** The day as a pile: a stop is as high as the time spent there. */
export function Board({ bench, board, scroller, editable, foot }: { bench: Bench; board: string; scroller: RefObject<HTMLDivElement | null>; editable: boolean; foot?: ReactNode }) {
  const t = useT(copy);
  const f = useFormat();
  const box = useRef<HTMLDivElement>(null);
  const room = useRoom(scroller, box);
  const { slots, warnings, counting } = bench;
  /** The hint is there until the hands have learnt it. */
  const [known, setKnown] = useState(() => storage.get(LEARNT) !== null);
  const learn = () => {
    if (known) return;
    setKnown(true);
    void storage.set(LEARNT, '1');
  };
  const total = slots.reduce((sum, { from, to }) => sum + to - from, 0);
  const gaps = GAP * slots.length;
  const height = Math.max(room, slots.length * (LOW + 6) + gaps);
  const free = height - gaps;
  /** Time decides, but nobody gets lower than readable. */
  const shares = slots.map(({ from, to }) => Math.max(to - from, (LOW / Math.max(1, free)) * total));
  const perPx = shares.reduce((sum, share) => sum + share, 0) / Math.max(1, free);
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
    <div ref={box} className="plan" onPointerDown={hands} onContextMenu={(event) => event.preventDefault()}>
      {room ? (
        <Stack height={height} gap={0}>
          {slots.flatMap((slot, i) => {
            const name = f.pick(slot.stop.place.name);
            const warning = warnings.get(slot.key);
            const high = ((shares[i] ?? 0) / perPx) > 128;
            return [
              <Block key={slot.key} tone={toneFor(slot.stop.place.id)} grow={shares[i] ?? 1} pad="10px 12px 12px 20px" className="plan-stop" data={{ 'data-stop': slot.key, ...(warning && { 'data-warning': warning }) }}
                label={`${t('stop', { n: i + 1, name, from: clockOf(slot.from), to: clockOf(slot.to) })}${warning ? `, ${t(warning)}` : ''}`}
                onPress={() => sheets.open('plan-stop', { board, at: slot.key })}
              >
                <div className="plan-in">
                  <div className="plan-name">
                    <span className="plan-time k-text k-small" data-counting={counting || undefined}><b>{clockOf(slot.from)}</b>{warning ? <em data-tone="flip">{t(warning)}</em> : high ? <span>{f.duration(slot.to - slot.from)}</span> : null}</span>
                    <Word valign="middle">{name}</Word>
                  </div>
                  {slot.stop.place.cover ? <Photo photo={slot.stop.place.cover} shape="round" className="plan-photo" /> : null}
                </div>
              </Block>,
              <Edge key={`${slot.key}-edge`} slot={slot} next={slots[i + 1]} name={name} editable={editable && !slot.fixed} perPx={perPx} onStay={(minutes) => bench.stay(i, minutes)} />,
            ];
          })}
        </Stack>
      ) : null}
      <Text kind="note" align="middle" className="plan-foot">{foot}{editable && !known ? <><br />{t('how')}</> : null}</Text>
    </div>
  );
}

/** Between two stops: the walk, and the edge that can be pulled. */
function Edge({ slot, next, name, editable, perPx, onStay }: { slot: Slot; next: Slot | undefined; name: string; editable: boolean; perPx: number; onStay(minutes: number): void }) {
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
      const wanted = Math.round((from.current + dy * perPx) / STEP) * STEP;
      if (wanted === last.current) return;
      last.current = wanted;
      feel('przeskok');
      onStay(wanted);
    },
    onEnd: () => feel('klocek'),
  });
  const metres = next?.stop.fromPreviousM ?? null;
  return (
    <div
      className="plan-edge k-text k-note" {...(editable ? { ...drag, 'data-edge': slot.key, role: 'slider', tabIndex: 0, 'aria-label': t('edge', { name }), 'aria-valuenow': long, 'aria-valuemin': STEP, 'aria-valuemax': 1440, 'aria-valuetext': f.duration(long), 'aria-orientation': 'vertical' as const } : {})}
      onKeyDown={(event) => {
        const by = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 3 * STEP : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -3 * STEP : 0;
        if (!by || !editable) return;
        event.preventDefault();
        feel('przeskok');
        onStay(long + by);
      }}
    >
      <span>{next ? (metres !== null ? t('about', { what: f.distance(metres) }) : '') : clockOf(slot.to)}</span>
      {editable ? <i aria-hidden="true" /> : null}
      <span>{next && next.walk > 0 && metres !== null && !next.fixed ? t('about', { what: f.duration(next.walk) }) : ''}</span>
    </div>
  );
}

/** How much of the screen is left for the pile. Measured, because the footer and the bars differ. */
function useRoom(scroller: RefObject<HTMLDivElement | null>, box: RefObject<HTMLDivElement | null>): number {
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    // The ref of a parent is set after the effects of its children, so on the first pass it is found from here.
    const view = scroller.current ?? box.current?.closest<HTMLElement>('.k-view');
    if (!view) return;
    const foot = box.current?.querySelector<HTMLElement>('.plan-foot');
    const read = () => {
      if (!box.current) return;
      const pad = Number.parseFloat(getComputedStyle(view).paddingBottom) || 0;
      const top = box.current.getBoundingClientRect().top - view.getBoundingClientRect().top + view.scrollTop;
      setRoom(Math.max(300, Math.floor(view.clientHeight - pad - top - (foot?.offsetHeight ?? 0))));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(view);
    if (foot) observer.observe(foot);
    return () => observer.disconnect();
  }, [scroller, box]);
  return room;
}
