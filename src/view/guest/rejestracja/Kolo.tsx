/**
 * A wheel of years under the finger. The browser scrolls it, so it has the weight of every other list in the phone; what stands in the
 * middle is the answer, and it is an answer only after somebody has turned the wheel or touched the year.
 *
 *   <Kolo label="Rok urodzenia" value={year} onChange={setYear} first={1927} last={2021} start={2000} />     fills its parent
 */
import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { feel } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { calm } from '../../motion';
import './kolo.css';

export interface KoloProps {
  label: string;
  value: number | null;
  onChange(year: number): void;
  first: number;
  last: number;
  /** What stands in the middle before anybody has touched it. */
  start: number;
}
/** So many years on each side of the middle can be seen. */
const SIDE = 3;

export function Kolo({ label, value, onChange, first, last, start }: KoloProps) {
  const box = useRef<HTMLDivElement>(null);
  const near = useRef(value ?? start);
  const lit = useRef<HTMLElement[]>([]);
  /** Nobody has touched it yet: where it stands says nothing. */
  const touched = useRef(value !== null);
  const years = last - first + 1;
  const draw = () => {
    const el = box.current;
    const list = el?.firstElementChild;
    if (!el || !list) return;
    const high = (list.firstElementChild as HTMLElement | null)?.offsetHeight || 1;
    const at = el.scrollTop / high;
    for (const one of lit.current) one.style.transform = one.style.opacity = '';
    lit.current = [];
    for (let i = Math.max(0, Math.floor(at) - SIDE); i <= Math.min(years - 1, Math.ceil(at) + SIDE); i++) {
      const one = list.children[i] as HTMLElement;
      const far = Math.min(1, Math.abs(i - at) / SIDE);
      one.style.transform = `scale(${(1 - 0.56 * far ** 0.7).toFixed(3)})`;
      one.style.opacity = (1 - far ** 1.35).toFixed(2);
      lit.current.push(one);
    }
    const now = last - Math.min(years - 1, Math.max(0, Math.round(at)));
    // Until then it only finds its place: what passes the middle on the way is nobody’s year.
    if (!touched.current || now === near.current) return;
    near.current = now;
    feel('przeskok');
    onChange(now);
  };
  const stand = (year: number, smooth: boolean) => {
    const one = box.current?.firstElementChild?.children[last - year] as HTMLElement | undefined;
    if (one) box.current!.scrollTo({ top: (last - year) * one.offsetHeight, behavior: smooth && !calm() ? 'smooth' : 'instant' });
  };
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    return watchSize(el, ({ h }) => {
      // The first and the last year have to reach the middle too.
      el.style.setProperty('--high', `${h}px`);
      stand(near.current, false);
      draw();
    });
  }, []);
  const key = (event: KeyboardEvent) => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[event.key];
    if (!step) return;
    event.preventDefault();
    touched.current = true;
    stand(Math.min(last, Math.max(first, near.current + step)), false);
  };
  return (
    <div className="kolo">
      <div ref={box} className="kolo-run" role="spinbutton" tabIndex={0} aria-label={label} aria-valuemin={first} aria-valuemax={last} aria-valuenow={value ?? start} aria-valuetext={value === null ? '' : String(value)}
        onPointerDown={() => { touched.current = true; }} onWheel={() => { touched.current = true; }} onScroll={draw} onKeyDown={key}
        onClick={(event) => {
          const year = Number((event.target as HTMLElement).dataset.year);
          if (!year) return;
          if (year !== near.current) return stand(year, true);
          feel('wybor');
          onChange(year);
        }}>
        <div>{Array.from({ length: years }, (_, i) => <b key={i} data-year={last - i} aria-hidden="true">{last - i}</b>)}</div>
      </div>
      <i className="kolo-band" aria-hidden="true" />
    </div>
  );
}
