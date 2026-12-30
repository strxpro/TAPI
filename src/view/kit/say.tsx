import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { useDrag } from '../motion/gestures';
import { calm, onDraw, rubber, Spring, SPRINGS } from '../motion/spring';
import type { Tone } from '../theme/tokens';
import { copy } from './copy';

export interface SayOptions {
  /** Takes it back. The message then stays longer. */
  undo?(): void;
  /** Another verb than "Cofnij". */
  action?: string;
  tone?: Tone;
  /** Read out at once, also while something else is being read. */
  urgent?: boolean;
  /** `top`: where the bottom of the screen has buttons that are needed at once (a pile of decisions). */
  at?: 'bottom' | 'top';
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

/** Mounted once by the shell, above the bottom bar. `screen`: the key of the screen on top. */
export function Messages({ above = 'nav', screen }: { above?: 'nav' | 'edge'; screen?: string }) {
  const all = useSyncExternalStore(subscribe, () => queue);
  // What hung at the top belongs to the screen it was said on. The next one needs its header: "Cofnij" goes down.
  const seen = useRef(screen);
  useLayoutEffect(() => {
    if (seen.current === screen) return;
    seen.current = screen;
    if (queue.some((message) => message.at === 'top')) change(queue.map((message) => (message.at === 'top' ? { ...message, at: 'bottom' as const } : message)));
  }, [screen]);
  const now = all[0];
  return <div className="k-say" data-above={now?.at === 'top' ? 'top' : above} role="region" aria-live="polite">{now ? <Bubble key={`${now.id}${now.at ?? ''}`} message={now} hurry={all.length > 1} /> : null}</div>;
}

function Bubble({ message, hurry }: { message: Message; hurry: boolean }) {
  const t = useT(copy);
  const el = useRef<HTMLDivElement>(null);
  /** Which way out: down, or up when it hangs at the top. */
  const side = message.at === 'top' ? -1 : 1;
  const away = side * 130;
  const [y] = useState(() => new Spring(calm() ? 0 : away, SPRINGS.pack));
  const leaving = useRef(false);
  const held = useRef(false);
  const leave = (velocity?: number) => {
    if (leaving.current) return;
    leaving.current = true;
    y.tune(SPRINGS.shrink).to(side * 140, velocity);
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
    // Time to read, and to reach for "Cofnij".
    const time = Math.max(message.undo ? 6000 : 2600, message.text.length * 75);
    let timer = setTimeout(function end() {
      if (held.current || el.current?.contains(document.activeElement)) timer = setTimeout(end, 800);
      else leave();
    }, hurry && !message.undo ? 1300 : time);
    return () => clearTimeout(timer);
  }, [message, hurry]);
  const drag = useDrag({
    axis: 'y',
    onStart: () => void (held.current = true),
    onMove: ({ dy }) => void y.set(dy * side < 0 ? rubber(dy, 30) : dy),
    onEnd({ dy, vy }) {
      held.current = false;
      if ((dy + vy * 0.16) * side > 40) leave(vy);
      else y.to(0, vy);
    },
  });
  return (
    <div ref={el} className="k-say-one" data-tone={message.tone ?? 'active'} role={message.urgent ? 'alert' : undefined} style={{ ...drag.style, transform: calm() ? undefined : `translateY(${away}px)` }} onPointerDown={drag.onPointerDown}>
      <p className="k-text k-small">{message.text}</p>
      {message.undo ? (
        <button
          type="button"
          data-tone="flip"
          data-press=""
          className="k-text k-small"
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
    </div>
  );
}
