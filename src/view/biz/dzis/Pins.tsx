/** The numbers of the day as four pins stuck in the paper. A tap opens the number; pulled aside a pin leans on its tip with the finger, its neighbours lean after it, and they all swing back. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Count, feel, Icon, PinShape, pressOf, type IconName, type Press } from '../../kit';
import { clamp, onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { barwa } from '../../theme';
import './pins.css';

export interface PinFact { id: string; hue: number; icon: IconName; value: number; name: string; note?: string; onPress(press: Press): void }

/** Degrees after which the pin only gives way like rubber. */
const LEAN = 24;

export function Pins({ facts, label }: { facts: readonly PinFact[]; label: string }) {
  const box = useRef<HTMLUListElement>(null);
  const [leans] = useState(() => Array.from({ length: 4 }, () => new Spring(0, SPRINGS.gum)));
  const draw = useCallback(() => {
    [...(box.current?.children ?? [])].forEach((pin, i) => { (pin as HTMLElement).style.transform = `rotate(${(leans[i]?.p ?? 0).toFixed(2)}deg)`; });
  }, [leans]);
  useLayoutEffect(draw);
  useEffect(() => {
    const off = onDraw(draw);
    return () => {
      off();
      leans.forEach((lean) => lean.stop());
    };
  }, [draw, leans]);

  const held = useRef({ pin: 0, arm: 120, from: 0 });
  const pull = (dx: number) => {
    const { pin, arm, from } = held.current;
    const raw = from + (Math.atan(dx / arm) * 180) / Math.PI;
    const angle = Math.abs(raw) > LEAN ? Math.sign(raw) * (LEAN + rubber(Math.abs(raw) - LEAN, 14)) : raw;
    leans.forEach((lean, i) => (i === pin ? lean.set(angle) : lean.tune(SPRINGS.soft).to(angle * 0.34)));
  };
  const drag = useDrag({
    axis: 'x', slop: 7,
    onStart: ({ x, y, dx }) => {
      const pins = [...(box.current?.children ?? [])];
      const pin = pins.findIndex((el) => { const b = el.getBoundingClientRect(); return x - dx >= b.left && x - dx <= b.right && y >= b.top && y <= b.bottom; });
      if (pin < 0) return false;
      const { bottom } = (pins[pin] as HTMLElement).getBoundingClientRect();
      pins.forEach((el, i) => el.toggleAttribute('data-held', i === pin));
      held.current = { pin, arm: clamp(bottom - y, 60, 200), from: leans[pin]?.p ?? 0 };
      feel('ugiecie');
      return true;
    },
    onMove: ({ dx }) => pull(dx),
    onEnd: ({ vx }) => {
      const { pin, arm } = held.current;
      leans.forEach((lean, i) => lean.tune(SPRINGS.gum).to(0, i === pin ? clamp((vx / arm) * 57, -400, 400) : undefined));
      feel('klocek');
    },
  });

  return (
    <ul ref={box} className="dp" data-count={facts.length} aria-label={label} data-own-drag="" {...drag}>
      {facts.map(({ id, hue, icon, value, name, note, onPress }) => (
        <li key={id} {...barwa(hue)}>
          <button type="button" data-press="" aria-label={`${name}: ${value}${note ? `, ${note}` : ''}`} onPointerDown={() => feel('dotyk')} onClick={(event) => onPress(pressOf(event, event.currentTarget))}>
            <PinShape className="dp-shape" size={100} />
            <span><Icon name={icon} size={22} weight={2.4} /><b data-digits={Math.min(5, String(value).length)}><Count value={value} /></b><small>{name}{note ? <em>{note}</em> : null}</small></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
