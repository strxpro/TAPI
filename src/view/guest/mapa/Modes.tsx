/** What the map is about: places, people, or what has been uncovered. One switch, and the ball of the logo rolls between its three words; it can be thrown too. */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useT } from '../../i18n/core';
import { feel } from '../../kit';
import { clamp, onDraw, Spring, SPRINGS, useDrag, wake } from '../../motion';
import { MARK } from '../../shell/word';
import { barwa, paint, type Barwa } from '../../theme';
import { copy } from './copy';

export type Mode = 'places' | 'people' | 'ice';
export const MODES: readonly Mode[] = ['places', 'people', 'ice'];
const HUES: Record<Mode, Barwa> = { places: 'sweets', people: 'bar', ice: 'shop' };
/** The rim of the switch, the ball, and the room it takes beside its word, px. */
const RIM = 4;
const BALL = 28;
const ROOM = BALL + 4;
const LAST = MODES.length - 1;

export function Modes({ mode, onMode, people, fresh }: { mode: Mode; onMode(mode: Mode): void; /** How many friends are somewhere now. */ people: number; /** Something has come out of the ice and nobody has looked yet. */ fresh: boolean }) {
  const t = useT(copy);
  const root = useRef<HTMLDivElement>(null);
  const door = useRef<HTMLElement>(null);
  const ball = useRef<HTMLElement>(null);
  const at = MODES.indexOf(mode);
  const [x] = useState(() => new Spring(at, SPRINGS.gum));
  /** Widths of the words, and of the whole switch. */
  const size = useRef({ wide: 0, words: [0, 0, 0] });
  const draw = useRef(() => {});
  draw.current = () => {
    const { wide, words } = size.current;
    if (!wide || !door.current || !ball.current || !root.current) return;
    const pad = (wide - 2 * RIM - ROOM - words.reduce((sum, w) => sum + w, 0)) / words.length;
    const share = words.map((_, i) => clamp(1 - Math.abs(x.p - i), 0, 1));
    let left = RIM;
    const cells = words.map((w, i) => {
      const cell = { left, width: w + pad + ROOM * share[i]! };
      left += cell.width;
      return cell;
    });
    const keys = root.current.querySelectorAll<HTMLElement>('button');
    const near = clamp(Math.round(x.p), 0, LAST);
    keys.forEach((key, i) => {
      key.style.transform = `translateX(${cells[i]!.left.toFixed(1)}px)`;
      key.style.width = `${(words[i]! + pad + (i === near ? ROOM : 0)).toFixed(1)}px`;
      (key.firstElementChild as HTMLElement).style.transform = `translateX(${(pad / 2 + ROOM * share[i]!).toFixed(1)}px)`;
      key.toggleAttribute('data-here', i === near);
    });
    // Between two words, or past the last one, the field stretches after the ball.
    const [a, b] = [cells[clamp(Math.floor(x.p), 0, LAST)]!, cells[clamp(Math.ceil(x.p), 0, LAST)]!];
    const part = clamp(x.p - Math.floor(x.p), 0, 1);
    const [from, to] = [a.left + (b.left - a.left) * part, a.left + a.width + (b.left + b.width - a.left - a.width) * part];
    const past = (x.p < 0 ? x.p : x.p > LAST ? x.p - LAST : 0) * 40;
    door.current.style.clipPath = `inset(${RIM}px ${(wide - to - Math.max(0, past)).toFixed(1)}px ${RIM}px ${(from + Math.min(0, past)).toFixed(1)}px round 21px)`;
    const go = from + Math.max(3, pad / 2 - 6) + past;
    ball.current.style.transform = `translateX(${go.toFixed(1)}px) rotate(${((go / (BALL / 2)) * (180 / Math.PI)).toFixed(1)}deg)`;
    paint(door.current, HUES[MODES[near]!]);
    paint(ball.current, HUES[MODES[near]!]);
  };
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      size.current = { wide: el.clientWidth, words: [...el.querySelectorAll<HTMLElement>('button > span')].map((word) => word.offsetWidth) };
      draw.current();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    void document.fonts?.ready.then(measure);
    return () => watch.disconnect();
  }, [t]);
  useEffect(() => {
    x.tune(SPRINGS.gum).to(at);
    wake();
  }, [at, x]);
  useEffect(() => {
    const off = onDraw(() => draw.current());
    return () => (off(), x.stop());
  }, [x]);
  const from = useRef(0);
  const near = useRef(at);
  const thrown = useRef(false);
  const step = () => (size.current.wide - 2 * RIM) / MODES.length;
  const drag = useDrag({
    axis: 'x', slop: 6,
    onStart({ dx }) {
      from.current = x.p - dx / step();
      near.current = at;
      thrown.current = true;
      return true;
    },
    onMove({ dx }) {
      x.set(clamp(from.current + dx / step(), -0.2, LAST + 0.2));
      const now = clamp(Math.round(x.p), 0, LAST);
      if (now !== near.current) feel('przeskok');
      near.current = now;
    },
    onEnd({ vx, cancelled }) {
      const goal = clamp(Math.round(x.p + (cancelled ? 0 : (vx * 0.12) / step())), 0, LAST);
      x.tune(SPRINGS.gum).to(goal, vx / step());
      if (goal !== at) feel('zatrzask'), onMode(MODES[goal]!);
      setTimeout(() => void (thrown.current = false), 0);
      wake();
    },
  });
  const tap = (one: Mode) => {
    if (thrown.current) return;
    feel(one === mode ? 'dotyk' : 'zatrzask');
    onMode(one);
  };
  const key = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = clamp(at + by, 0, LAST);
    onMode(MODES[next]!);
    root.current?.querySelectorAll<HTMLElement>('button')[next]?.focus();
  };
  const label = (one: Mode) => (one === 'people' && people ? t('modePeople', { count: people }) : one === 'ice' && fresh ? t('newFound') : t(`mode_${one}`));
  return (
    <div ref={root} className="modes" role="radiogroup" aria-label={t('mode')} data-own-drag="" onKeyDown={key} {...drag}>
      <i ref={door} className="modes-door" aria-hidden="true" />
      {MODES.map((one) => (
        <button key={one} type="button" role="radio" aria-checked={one === mode} tabIndex={one === mode ? 0 : -1} aria-label={label(one)} onClick={() => tap(one)} {...barwa(HUES[one])}>
          <span>{t(`mode_${one}`)}</span>{one === 'people' && people ? <b>{people}</b> : one === 'ice' && fresh ? <b className="modes-new" /> : null}
        </button>
      ))}
      <i ref={ball} className="modes-ball" aria-hidden="true"><svg width={BALL} height={BALL} viewBox={`${MARK.box.x} ${MARK.box.y} ${MARK.box.w} ${MARK.box.h}`} ><circle r="100" /><path d={MARK.parts.t} /></svg></i>
    </div>
  );
}
