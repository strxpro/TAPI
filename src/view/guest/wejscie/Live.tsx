/**
 * What somebody writes, as big as the screen lets it be: every letter jumps in and the whole word makes room for the next.
 * Under the finger lies an ordinary field, so the keyboard, autofill, paste and a screen reader work as everywhere.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type Ref } from 'react';
import { fontReady, shake, widthOf } from '../../kit';
import { TRACK } from '../../kit/okno/fit';
import { watchSize } from '../../kit/okno/watch';
import { lay, stopNear, type Laid } from './letters';
import './live.css';

const advance = (sign: string): number => widthOf(sign) + TRACK;
/** A little restless, always the same letter in the same way. */
const TURN = [-2.5, 1.5, 0, 2.5, -1, 1, -2] as const;

type Native = Pick<InputHTMLAttributes<HTMLInputElement>, 'type' | 'inputMode' | 'autoComplete' | 'autoCapitalize' | 'autoCorrect' | 'spellCheck' | 'enterKeyHint' | 'maxLength'>;
export interface LiveProps extends Native {
  label: string;
  value: string;
  onChange(value: string): void;
  /** Shown while nothing is written: an example. */
  sample?: string;
  hint?: string | undefined;
  error?: string | undefined;
  /** An address: breaks before "@". */
  mail?: boolean;
  /** The biggest letters, px. */
  most?: number;
  /** Height of the room for letters: any CSS length. */
  room?: string;
  /** The cursor stands here when a sheet opens (`data-autofocus`), or at once. */
  focus?: 'sheet' | 'now' | undefined;
  ref?: Ref<HTMLInputElement>;
}

export function Live({ label, value, onChange, sample = '', hint, error, mail = false, most = 104, room = '168px', focus, ref, ...native }: LiveProps) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [, setLetters] = useState(0);
  const [on, setOn] = useState(false);
  const [mark, setMark] = useState<[number, number]>([0, 0]);
  const [gone, setGone] = useState<{ id: number; sign: string; x: number; y: number; size: number }[]>([]);

  useLayoutEffect(() => (box.current ? watchSize(box.current, setSize) : undefined), []);
  useEffect(() => void fontReady.then(() => setLetters(1)), []);
  useEffect(() => {
    if (focus === 'now') input.current?.focus({ preventScroll: true });
  }, [focus]);
  useEffect(() => {
    if (error) shake(box.current);
  }, [error]);

  const place = (text: string): Laid | null => (size.w ? lay(text, { width: size.w, height: size.h, most, least: 22 }, advance, mail) : null);
  const laid = place(value || sample);
  const last = useRef<{ value: string; laid: Laid | null }>({ value, laid });
  const count = useRef(0);
  useLayoutEffect(() => {
    const before = last.current;
    last.current = { value, laid };
    // The letter that was just taken away falls off the end.
    if (before.laid && before.value.length === value.length + 1 && before.value.startsWith(value)) {
      const { letters, size: big } = before.laid;
      const fell = letters.at(-1);
      if (fell && fell.sign !== ' ') setGone((all) => [...all.slice(-5), { id: ++count.current, ...fell, size: big }]);
    }
  });

  const read = () => {
    const el = input.current;
    if (!el) return;
    // A field for addresses does not tell where its caret is.
    let [from, to] = [el.value.length, el.value.length];
    try {
      [from, to] = [el.selectionStart ?? from, el.selectionEnd ?? to];
    } catch { /* The end, then. */ }
    setMark((old) => (old[0] === from && old[1] === to ? old : [from, to]));
  };
  /** The finger came to a field that was already being written in: only then it points at a letter. */
  const inside = useRef(false);
  const touch = (event: { clientX: number; clientY: number }) => {
    const [el, room] = [input.current, box.current?.getBoundingClientRect()];
    if (!el || !room || !laid || !value || el.selectionStart !== el.selectionEnd) return;
    const at = inside.current ? stopNear(laid, event.clientX - room.left, event.clientY - room.top) : value.length;
    try {
      el.setSelectionRange(at, at);
    } catch { /* The same. */ }
    read();
  };
  const caret = laid ? (value ? laid.stops[Math.min(mark[1], laid.stops.length - 1)] : { x: 0, y: 0 }) : null;
  const note = error ?? hint;
  return (
    <div className="we-live" data-empty={!value || undefined} data-on={on || undefined} data-wrong={error ? '' : undefined}>
      <div ref={box} className="we-live-room" style={{ height: room }}>
        <div className="we-live-signs" aria-hidden="true">
          {laid?.letters.map(({ sign, x, y }, i) => (
            <span key={i} data-picked={(value && i >= mark[0] && i < mark[1]) || undefined} style={{ transform: `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${(laid.size / 100).toFixed(4)})` }}>
              <b key={`${sign}${value ? '' : '?'}`} style={{ '--turn': `${TURN[(i * 5 + sign.charCodeAt(0)) % TURN.length]}deg` } as CSSProperties}>{sign === ' ' ? '\u00a0' : sign}</b>
            </span>
          ))}
          {gone.map(({ id: key, sign, x, y, size: big }) => (
            <span key={`x${key}`} style={{ transform: `translate(${x}px,${y}px) scale(${big / 100})` }}><b className="we-live-gone" onAnimationEnd={() => setGone((all) => all.filter((one) => one.id !== key))}>{sign}</b></span>
          ))}
          {caret && laid ? <i className="we-live-caret" style={{ transform: `translate(${caret.x.toFixed(2)}px,${caret.y.toFixed(2)}px) scale(${(laid.size / 100).toFixed(4)})` }}><u key={`${value.length}:${mark[1]}`} /></i> : null}
        </div>
        <input
          {...native}
          ref={(el) => {
            input.current = el;
            if (typeof ref === 'function') ref(el);
            else if (ref) ref.current = el;
          }}
          id={id}
          // A field of the type "email" keeps its caret for itself. The keyboard comes from `inputMode`, the filling in from `autoComplete`.
          type={native.type === 'email' ? 'text' : native.type}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}n` : undefined}
          value={value}
          data-autofocus={focus === 'sheet' ? '' : undefined}
          onChange={(event) => { onChange(event.target.value); read(); }}
          onSelect={read}
          onKeyUp={read}
          onFocus={() => { setOn(true); read(); }}
          onBlur={() => setOn(false)}
          onPointerDown={() => { inside.current = document.activeElement === input.current; }}
          onClick={touch}
        />
      </div>
      {note ? <p id={`${id}n`} className="we-note" key={note} role={error ? 'alert' : undefined}>{note}</p> : null}
    </div>
  );
}
