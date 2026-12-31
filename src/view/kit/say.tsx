import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { feel } from '../feel/feel';
import { useT } from '../i18n/core';
import { useDrag } from '../motion/gestures';
import { calm, clamp, onDraw, rubber, Spring, SPRINGS } from '../motion/spring';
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
  /**
   * Just above this height of the screen: the upper edge of a card answered under the finger, after which the next
   * one comes in the same place. Its buttons stay free, and so does the title of the screen.
   */
  over?: number | undefined;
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
const dropOld = (): void => change(queue.filter(({ born }) => performance.now() - born < FRESH_MS));

/**
 * Mounted once by the shell: over the bar, or at the top edge when the bar is covered.
 * Another screen, and a sheet that opens (`sheets` = how many stand), take the old words away.
 */
export function Messages({ above = 'nav', screen, sheets = 0 }: { above?: 'nav' | 'edge'; screen?: string; sheets?: number }) {
  const all = useSyncExternalStore(subscribe, () => queue);
  const now = all[0];
  useEffect(dropOld, [screen]);
  const stood = useRef(sheets);
  // Before anything is drawn: else the words would jump to the top edge for a moment.
  useLayoutEffect(() => {
    if (sheets > stood.current) dropOld();
    stood.current = sheets;
  }, [sheets]);
  const at = now?.over !== undefined ? 'near' : now?.at === 'top' ? 'edge' : now?.at === 'bottom' ? 'nav' : above;
  const style = now?.over !== undefined ? { bottom: innerHeight - now.over + 8 } : undefined;
  return <div className="k-say" role="region" aria-live="polite" data-at={at} data-over={sheets ? 'sheet' : undefined} style={style}>{now ? <Bubble key={now.id} message={now} hurry={all.length > 1} up={at !== 'nav'} near={at === 'near'} /> : null}</div>;
}

/** `near` = it stands in the middle of the screen: it rises out of the card and fades, there is no edge to hide behind. */
function Bubble({ message, hurry, up, near }: { message: Message; hurry: boolean; up: boolean; near: boolean }) {
  const t = useT(copy);
  const el = useRef<HTMLDivElement>(null);
  /** Which way it goes away: to the edge it hangs at. */
  const way = up ? -1 : 1;
  const away = near ? 44 : way * 110;
  // Time to read, and to reach for "Cofnij".
  const time = Math.max(message.undo ? 5200 : 2800, message.text.length * 70);
  const [y] = useState(() => new Spring(calm() ? 0 : away, SPRINGS.snap));
  const leaving = useRef(false);
  const held = useRef(false);
  const leave = (velocity?: number) => {
    if (leaving.current) return;
    leaving.current = true;
    y.tune(SPRINGS.press).to(way * (near ? 48 : 170), velocity);
    setTimeout(() => change(queue.filter((other) => other.id !== message.id)), calm() ? 0 : 240);
  };
  useLayoutEffect(() => {
    const off = onDraw(() => {
      if (!el.current) return;
      el.current.style.transform = `translateY(${y.p.toFixed(1)}px)`;
      if (near) el.current.style.opacity = String(1 - clamp((Math.abs(y.p) - 6) / 36, 0, 1));
    });
    y.to(0);
    return () => {
      off();
      y.stop();
    };
  }, [y, near]);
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
    <div ref={el} className="k-say-one" role={message.urgent ? 'alert' : undefined} style={{ ...drag.style, transform: calm() ? undefined : `translateY(${away}px)`, opacity: near && !calm() ? 0 : undefined }} onPointerDown={drag.onPointerDown}>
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
