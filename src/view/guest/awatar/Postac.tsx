/** The portrait, big and alive: it blinks now and then, and a paper that has changed is laid again with a spring. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { pinPath, PIN } from '../../kit';
import { calm } from '../../motion/spring';
import { LAYERS, layersOf, TALL, WIDE } from './draw';
import { read } from './recipe';
import './awatar.css';

const ONE = { __html: '' };
/** Between two blinks, ms: a person does it every few seconds and never to a beat. */
const BLINK = [2_600, 6_200] as const;

export function Postac({ word, size, active = true }: { word: string; size: number; /** It stands on top: only then it blinks. */ active?: boolean }) {
  const layers = useMemo(() => layersOf(read(word)), [word]);
  const before = useRef(layers);
  const turn = useRef<Partial<Record<(typeof LAYERS)[number], number>>>({});
  if (before.current !== layers) {
    const moved = LAYERS.filter((name) => name !== 'ground' && layers[name] !== before.current[name]);
    for (const name of moved) turn.current[name] = (turn.current[name] ?? 0) + 1;
    before.current = layers;
  }
  const eyes = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!active || calm()) return;
    let timer = 0;
    const wait = () => {
      timer = window.setTimeout(() => {
        if (!document.hidden) eyes.current?.animate({ transform: ['scaleY(1)', 'scaleY(.06)', 'scaleY(1)'] }, { duration: 170, easing: 'ease-in-out' });
        wait();
      }, BLINK[0] + Math.random() * (BLINK[1] - BLINK[0]));
    };
    wait();
    return () => clearTimeout(timer);
  }, [active]);
  const [w, h] = [size, size * PIN];
  // The pin is a window cut in the paper around the portrait: nothing that moves has to be clipped.
  return (
    <span className="aw-pin" style={{ width: w, height: h }} aria-hidden="true">
      {LAYERS.map((name) => (
        <svg key={`${name}${turn.current[name] ?? 0}`} ref={name === 'eyes' ? eyes : undefined} data-layer={name} data-fresh={turn.current[name] ? '' : undefined} viewBox={`0 0 ${WIDE} ${TALL}`} preserveAspectRatio="xMidYMid slice"
          dangerouslySetInnerHTML={layers[name] ? { __html: layers[name] } : ONE} />
      ))}
      <svg className="aw-cut" viewBox={`0 0 ${w} ${h}`}><path fillRule="evenodd" d={`M-2 -2H${w + 2}V${h + 2}H-2Z${pinPath(w)}`} /></svg>
    </span>
  );
}

/** The width a portrait may take, from the room it stands in. */
export function usePinSize(room: { current: HTMLElement | null }, most: number): number {
  const [size, setSize] = useState(0);
  useEffect(() => {
    const el = room.current;
    if (!el) return;
    const measure = () => setSize(Math.round(Math.min(most, el.clientHeight / PIN, el.clientWidth)));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [room, most]);
  return size;
}
