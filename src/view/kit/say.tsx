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
  /** By itself over the bar, and at the top while something stands over the bar. `top` for a screen whose own button lies there. */
  at?: 'bottom' | 'top';
  /** Before the words. By itself none; a warning when it is `urgent`. */
  icon?: IconName;
}
interface Message extends SayOptions {
  id: number;
  born: number;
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
  change([...rest, { id, text, born: performance.now(), ...options }]);
  return () => change(queue.filter((message) => message.id !== id));
}
export const hush = (): void => change([]);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** A message said together with the change of a screen belongs to the new one. */
const FRESH_MS = 700;

/** Mounted once by the shell: over the bar, or at the top edge when the bar is covered. Another screen takes the old words away. */
export function Messages({ above = 'nav', screen }: { above?: 'nav' | 'edge'; screen?: string }) {
  const all = useSyncExternalStore(subscribe, () => queue);
  const now = all[0];
  useEffect(() => change(queue.filter(({ born }) => performance.now() - born < FRESH_MS)), [screen]);
  const at = now?.at === 'top' ? 'edge' : now?.at === 'bottom' ? 'nav' : above;
  return <div className="k-say" role="region" aria-live="polite" data-at={at}>{now ? <Bubble key={now.id} message={now} hurry={all.length > 1} up={at === 'edge'} /> : null}</div>;
}

function Bubble({ message, hurry, up }: { message: Message; hurry: boolean; up: boolean }) {
  const t = useT(copy);
  const el = useRef<HTMLDivElement>(null);
  /** Which way it goes away: to the edge it hangs at. */
  const way = up ? -1 : 1;
  const away = way * 110;
  // Time to read, and to reach for "Cofnij".
  const time = Math.max(message.undo ? 5200 : 2800, message.text.length * 70);
  const [y] = useState(() => new Spring(calm() ? 0 : away, SPRINGS.snap));
  const leaving = useRef(false);
  const held = useRef(false);
  const leave = (velocity?: number) => {
    if (leaving.current) return;
    leaving.current = true;
    y.tune(SPRINGS.press).to(way * 170, velocity);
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
    onMove: ({ dy }) => void y.set(dy * way < 0 ? rubber(dy, 30) : dy),
    onEnd({ dy, vy }) {
      held.current = false;
      if ((dy + vy * 0.16) * way > 28) leave(vy);
      else y.to(0, vy);
    },
  });
  return (
    <div ref={el} className="k-say-one" role={message.urgent ? 'alert' : undefined} style={{ ...drag.style, transform: calm() ? undefined : `translateY(${away}px)` }} onPointerDown={drag.onPointerDown}>
      {message.icon || message.urgent ? <Icon name={message.icon ?? 'warning'} size={20} weight={2.2} /> : null}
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
    </div>
  );
}
