import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { useDrag } from '../motion/gestures';
import { calm, onDraw, rubber, Spring, SPRINGS } from '../motion/spring';
import type { Tone } from '../theme/tokens';
import { copy } from './copy';
import { Icon, type IconName } from './icons';

export interface SayOptions {
  /** Takes it back. The message then stays longer. */
  undo?(): void;
  /** Another verb than "Cofnij". */
  action?: string;
  tone?: Tone;
  /** Read out at once, also while something else is being read. */
  urgent?: boolean;
  /** Kept for older screens: every message comes from the top now, as in the original design. */
  at?: 'bottom' | 'top';
  /** In the round field at the left. A tick by itself; `info` or `warning` when nothing has been done. */
  icon?: IconName;
}
interface Message extends SayOptions {
  id: number;
  text: string;
}

let last = 0;
let queue: Message[] = [];
const listeners = new Set<() => void>();
const change = (next: Message[]) => {
  queue = next;
  listeners.forEach((listener) => listener());
};

/**
 * A short message after the fact: say('Zapisane'), say('Usunięte', { undo }). One at a time, the rest wait.
 * It is never the only place where a result can be seen. Returns the way to take it off.
 */
export function say(text: string, options: SayOptions = {}): () => void {
  const id = ++last;
  // The same words twice in a row are one message.
  const rest = queue.filter((message) => message.text !== text || message.undo);
  change([...rest, { id, text, ...options }]);
  return () => change(queue.filter((message) => message.id !== id));
}
export const hush = (): void => change([]);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Mounted once by the shell. The props are kept for it; a message hangs under the top edge on every screen. */
export function Messages(_: { above?: 'nav' | 'edge'; screen?: string }) {
  const all = useSyncExternalStore(subscribe, () => queue);
  const now = all[0];
  return <div className="k-say" role="region" aria-live="polite">{now ? <Bubble key={now.id} message={now} hurry={all.length > 1} /> : null}</div>;
}

function Bubble({ message, hurry }: { message: Message; hurry: boolean }) {
  const t = useT(copy);
  const el = useRef<HTMLDivElement>(null);
  const away = -130;
  // Time to read, and to reach for "Cofnij".
  const time = Math.max(message.undo ? 6000 : 2600, message.text.length * 75);
  const [y] = useState(() => new Spring(calm() ? 0 : away, SPRINGS.pack));
  const leaving = useRef(false);
  const held = useRef(false);
  const leave = (velocity?: number) => {
    if (leaving.current) return;
    leaving.current = true;
    y.tune(SPRINGS.shrink).to(-140, velocity);
    setTimeout(() => change(queue.filter((other) => other.id !== message.id)), calm() ? 0 : 240);
  };
  useLayoutEffect(() => {
    const off = onDraw(() => {
      if (el.current) el.current.style.transform = `translateY(${y.p.toFixed(1)}px)`;
    });
    y.to(0);
    return () => {
      off();
      y.stop();
    };
  }, [y]);
  useEffect(() => {
    let timer = setTimeout(function end() {
      if (held.current || el.current?.contains(document.activeElement)) timer = setTimeout(end, 800);
      else leave();
    }, hurry && !message.undo ? 1300 : time);
    return () => clearTimeout(timer);
  }, [message, hurry]);
  const drag = useDrag({
    axis: 'y',
    onStart: () => void (held.current = true),
    onMove: ({ dy }) => void y.set(dy > 0 ? rubber(dy, 30) : dy),
    onEnd({ dy, vy }) {
      held.current = false;
      if (dy + vy * 0.16 < -28) leave(vy);
      else y.to(0, vy);
    },
  });
  return (
    <div ref={el} className="k-say-one" role={message.urgent ? 'alert' : undefined} style={{ ...drag.style, transform: calm() ? undefined : `translateY(${away}px)` }} onPointerDown={drag.onPointerDown}>
      <span className="k-say-mark" aria-hidden="true"><Icon name={message.icon ?? (message.urgent ? 'warning' : 'check')} size={13} weight={2.6} /></span>
      <p>{message.text}</p>
      {message.undo ? (
        <button
          type="button"
          data-press=""
          onClick={() => {
            if (leaving.current) return;
            feel('cofnij');
            message.undo?.();
            leave();
          }}
        >
          {message.action ?? t('undo')}
        </button>
      ) : null}
      <i className="k-say-time" aria-hidden="true" style={{ animationDuration: `${hurry && !message.undo ? 1300 : time}ms` }} />
    </div>
  );
}
