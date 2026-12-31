import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { feel, fill as filling } from '../feel/feel';
import { beats } from '../feel/patterns';
import { useT } from '../i18n/core';
import { calm, HOLD_MS, onDraw, onTick, Spring, SPRINGS } from '../motion/spring';
import type { Tone } from '../theme/tokens';
import { Block, type BlockHandle } from './Block';
import { Button } from './Button';
import { copy } from './copy';
import { Line } from './Stack';

export interface HoldProps {
  /** What lies on the block. Drawn twice: the second time on a darker field, uncovered as it fills. */
  children: ReactNode;
  /** Called once, when it is full. `false` (or a promise of it) = refused: it empties and can be held again. */
  onDone(): unknown;
  /** What will happen, for a screen reader: "Odbierz Gyoza za 80 punktów". */
  label: string;
  tone?: Tone;
  grow?: number;
  height?: number;
  radius?: number;
  pad?: number | string;
  disabled?: boolean;
  /** After `onDone`: stays full until the screen moves on. */
  busy?: boolean;
  morph?: string;
}

/**
 * The screen may have changed under a finger that still rests on it. Lifting that finger must not press
 * whatever stands there now, e.g. the button that undoes what the hold has just done.
 */
export function swallowClick() {
  const eat = (event: MouseEvent) => {
    event.stopPropagation();
    event.preventDefault();
    window.removeEventListener('click', eat, true);
  };
  window.addEventListener('click', eat, true);
  setTimeout(() => window.removeEventListener('click', eat, true), 300);
}

/** How long a full block waits for something to begin. */
const GRACE_MS = 500;
const LEAVING_MS = 360;

/** Hold to confirm: for what cannot be taken back. 1150 ms, because it shows time. */
export function Hold({ children, onDone, label, tone = 'yes', grow = 1, height, radius, pad = '16px 20px', disabled = false, busy = false, morph }: HoldProps) {
  const t = useT(copy);
  const block = useRef<BlockHandle>(null);
  const fill = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  const [hint, setHint] = useState('');
  const [part] = useState(() => new Spring(0, SPRINGS.hold));
  const run = useRef({ on: false, x: 0, y: 0, far: 1, since: 0, lastTap: -Infinity, askedAt: 0, full: false, over: false, fired: false, hush: () => {} });
  const done = useRef(onDone);
  done.current = onDone;
  const working = useRef(busy);
  working.current = busy;
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const empty = () => {
    if (!run.current.full) return;
    run.current.full = run.current.over = false;
    part.tune(SPRINGS.hold).to(0);
  };
  const finish = () => {
    const refused = (answer: unknown) => {
      if (answer === false && !working.current) empty();
    };
    void Promise.resolve(done.current()).then(refused, () => refused(false));
    // Nothing has begun and the screen is still here: a refusal that nobody has called one.
    clearTimeout(waiting.current);
    waiting.current = setTimeout(() => working.current || empty(), GRACE_MS);
  };

  useEffect(() => {
    const off = onDraw(() => {
      const el = fill.current;
      if (!el) return;
      const { x, y, far } = run.current;
      const v = part.p;
      el.style.visibility = v > 0.004 ? '' : 'hidden';
      if (v > 0.004) el.style.clipPath = `circle(${(far * v).toFixed(1)}px at ${x}px ${y}px)`;
    });
    return () => {
      off();
      run.current.on = false;
      run.current.hush();
      clearTimeout(waiting.current);
      part.stop();
    };
  }, [part]);
  // Done and no longer busy: it can be held again, now. It empties a moment later: a success opens the next
  // screen, and it must not blink back before that.
  useEffect(() => {
    if (busy || !run.current.full) return;
    run.current.over = true;
    const timer = setTimeout(empty, LEAVING_MS);
    return () => clearTimeout(timer);
  }, [busy]);

  const start = (x: number, y: number) => {
    const r = run.current;
    const handle = block.current;
    if (r.on || (r.full && !r.over) || disabled || busy || !handle) return;
    const rect = handle.rect();
    r.x = x - rect.x;
    r.y = y - rect.y;
    r.far = Math.hypot(Math.max(r.x, rect.width - r.x), Math.max(r.y, rect.height - r.y));
    r.on = true;
    r.full = r.over = r.fired = false;
    r.since = performance.now();
    // Taken again on the way back: goes on from there, but never from full.
    let time = Math.min(part.p, 0.5) * HOLD_MS;
    // The phone plays the whole hold by itself; here the block only jumps in the same rhythm.
    const rhythm = beats(time, HOLD_MS);
    let next = rhythm.next().value ?? HOLD_MS;
    part.set(part.p);
    feel('ugiecie');
    r.hush();
    r.hush = filling(time, HOLD_MS);
    handle.hit(-60);
    onTick((dt) => {
      if (!r.on) return false;
      time += dt * 1000;
      const v = Math.min(1, time / HOLD_MS);
      part.set(v);
      if (!calm()) handle.scale(1 + v * 0.5);
      if (v < 1) {
        if (time > next) {
          next = rhythm.next().value ?? HOLD_MS;
          handle.hit(14 + v * 60);
        }
        return true;
      }
      r.on = false;
      r.full = true;
      r.fired = true;
      r.hush();
      feel('pekniecie');
      handle.scale(1, { k: 420, c: 15 });
      finish();
      return false;
    });
  };
  const stop = () => {
    const r = run.current;
    if (!r.on) return;
    r.on = false;
    r.hush();
    part.tune(SPRINGS.hold).to(0);
    block.current?.scale(1, { k: 420, c: 15 });
    feel('opor');
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button || run.current.on) return;
    const { pointerId, clientX, clientY } = event;
    start(clientX, clientY);
    if (!run.current.on) return;
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId === pointerId && Math.hypot(e.clientX - clientX, e.clientY - clientY) > 24) end();
    };
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerId === pointerId) end();
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (run.current.fired) swallowClick();
      stop();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };
  /** Not held but tapped. A screen reader can only tap, so the second tap asks in plain words. */
  const tapped = (detail: number) => {
    const r = run.current;
    if (disabled || busy || r.full) return;
    const now = performance.now();
    if (detail !== 0 && now - r.since > 400) return;
    if (detail === 0 || now - r.lastTap < 4000) {
      r.askedAt = now;
      return setAsking(true);
    }
    r.lastTap = now;
    setHint(t('holdLonger'));
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    if (event.type === 'keyup') return stop();
    if (event.repeat || !block.current) return;
    const { x, y, width, height: h } = block.current.rect();
    start(x + width / 2, y + h / 2);
  };

  if (asking) {
    return (
      <div className="k-ask" role="group" aria-label={label} style={{ '--grow': grow, ...(height !== undefined && { flex: 'none', height }) } as CSSProperties}>
        <p className="k-text k-small" role="alert">{label}?</p>
        <Line>
          <Button look="quiet" onPress={() => setAsking(false)}>{t('no')}</Button>
          <Button
            onPress={() => {
              // The question appears under a thumb that has just tapped twice: a third tap is not an answer.
              if (performance.now() - run.current.askedAt < 700) return;
              setAsking(false);
              feel('zgoda');
              void done.current();
            }}
          >
            {t('yes')}
          </Button>
        </Line>
      </div>
    );
  }
  return (
    <Block
      ref={block}
      tone={tone}
      grow={grow}
      pad={0}
      className="k-hold"
      {...(height !== undefined && { height })}
      {...(radius !== undefined && { radius })}
      {...(morph && { morph })}
    >
      <button
        type="button"
        className="k-hold-hand"
        aria-label={`${label}. ${hint || t('holdLonger')}`}
        disabled={disabled}
        data-press=""
        onPointerDown={onPointerDown}
        onKeyDown={keys}
        onKeyUp={keys}
        onBlur={stop}
        onClick={(event) => tapped(event.detail)}
        onContextMenu={(event) => event.preventDefault()}
      />
      <div className="k-hold-face" style={{ padding: pad }}>{children}</div>
      <div ref={fill} className="k-hold-face k-hold-fill" aria-hidden="true" style={{ padding: pad, visibility: 'hidden' }}>{children}</div>
      <span className="k-sr" role="status">{hint}</span>
    </Block>
  );
}
