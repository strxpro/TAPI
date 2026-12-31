/**
 * The messages. The list grows upwards from its lower edge, so opening it, older pages and a photo that has just come never move
 * what somebody reads. One pair of ears listens for all bubbles: a pull to the right answers, a hold opens what can be done, two taps leave a heart.
 */
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import type { ApiError } from '../../api';
import type { TalkItem } from '../../api';
import { useT } from '../../i18n/core';
import { BusyPin, feel, Icon } from '../../kit';
import { calm, clamp, onDraw, rubber, Spring, SPRINGS } from '../../motion';
import { Bubble } from './Bubble';
import { copy } from './copy';
import { serverNow } from './parts';

export interface Held {
  item: TalkItem;
  bubble: HTMLElement;
  x: number;
  y: number;
  /** The pointer that still holds it: it may slide on to a reaction. `null` = opened by keys, a mouse or after the finger had gone. */
  finger: number | null;
}
export interface ListHandle {
  toEnd(): void;
  /** Brings a row to the middle and lights it up. */
  show(key: string): void;
}
export interface ListProps {
  ref?: Ref<ListHandle>;
  items: readonly TalkItem[];
  active: boolean;
  hasOlder: boolean;
  loadingOlder: boolean;
  olderError: ApiError | null;
  onOlder(): void;
  onSeen(no: number): void;
  onHold(held: Held): void;
  onReply(item: TalkItem): void;
  onHeart(item: TalkItem): void;
  canWrite: boolean;
  /** Above the first message. */
  head: ReactNode;
  /** Under the last one: who is writing. */
  tail: ReactNode;
}

const HOLD_MS = 340;
/** Halfway the finger is told that something is coming. A tap is over by then. */
const SOON_MS = 190;
const TAP_MS = 290;
const SLOP = 9;
/** From here on the pull means „answer”. */
const ENOUGH = 56;
/** Left of this the finger belongs to the way back. */
const EDGE = 28;
const NEAR_END = 60;
/** Older pages are asked for this far before their edge. */
const AHEAD = 1100;
const TOUCHABLE = 'button, a, input, [role=slider]';

export function List({ ref, items, active, hasOlder, loadingOlder, olderError, onOlder, onSeen, onHold, onReply, onHeart, canWrite, head, tail }: ListProps) {
  const t = useT(copy);
  const guard = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [born] = useState(() => serverNow() - 900);
  const [away, setAway] = useState(false);
  const [missed, setMissed] = useState(0);
  const now = useRef({ items, active, hasOlder, loadingOlder, olderError, onOlder, onSeen, onHold, onReply, onHeart, canWrite });
  now.current = { items, active, hasOlder, loadingOlder, olderError, onOlder, onSeen, onHold, onReply, onHeart, canWrite };
  const rowOf = (key: string): HTMLElement | null => list.current?.querySelector<HTMLElement>(`:scope > [data-key="${CSS.escape(key)}"]`) ?? null;

  /** Says how far somebody has read: the lowest message whose beginning is on the glass. */
  const look = useCallback(() => {
    const [host, all] = [box.current, list.current];
    if (!host || !all || !now.current.active || document.hidden) return;
    const floor = host.getBoundingClientRect().bottom - parseFloat(getComputedStyle(all).paddingBottom) - 12;
    let steps = 0;
    for (let row = all.lastElementChild; row && steps < 40; row = row.previousElementSibling, steps += 1) {
      if (!(row instanceof HTMLElement) || !row.dataset.no || row.dataset.state === 'waiting' || row.dataset.state === 'failed') continue;
      if (row.getBoundingClientRect().top < floor) return now.current.onSeen(Number(row.dataset.no));
    }
  }, []);

  /**
   * Who reads something older keeps it under the eyes, whatever grows below: a new message, a photo, a row that was only guessed until now.
   * The scroll is counted from the end, so it is enough to know how far from the end one row in the middle of the glass lies.
   */
  const anchor = useRef<{ row: HTMLElement; far: number } | null>(null);
  const farOf = (row: HTMLElement): number => (list.current?.offsetHeight ?? 0) - row.offsetTop;
  const hold = useCallback(() => {
    const [host, all] = [box.current, list.current];
    if (!host || !all) return;
    if (-host.scrollTop <= NEAR_END) return void (anchor.current = null);
    const goal = host.clientHeight * 0.55 - host.scrollTop;
    const rows = all.children;
    let [low, high] = [0, rows.length - 1];
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (farOf(rows[middle] as HTMLElement) >= goal) low = middle;
      else high = middle - 1;
    }
    const row = rows[low] as HTMLElement | undefined;
    anchor.current = row ? { row, far: farOf(row) } : null;
  }, []);
  const settle = useCallback(() => {
    const [host, kept] = [box.current, anchor.current];
    if (!host || !kept?.row.isConnected) return;
    const far = farOf(kept.row);
    if (far !== kept.far) host.scrollTop -= far - kept.far;
    kept.far = far;
  }, []);

  useEffect(() => {
    const [host, all] = [box.current, list.current];
    if (!host || !all) return;
    // The frame takes a pull down for the way out when nothing above can scroll. This list is always „at its beginning” for it, so a frame one pixel longer says otherwise.
    if (guard.current) guard.current.scrollTop = 2;
    let asked = 0;
    const onScroll = () => {
      if (asked) return;
      asked = requestAnimationFrame(() => {
        asked = 0;
        const off = -host.scrollTop;
        hold();
        setAway(off > 420);
        if (off < NEAR_END) setMissed(0);
        const { hasOlder: more, loadingOlder: busy, olderError: failed, onOlder: ask } = now.current;
        if (more && !busy && !failed && host.scrollHeight - host.clientHeight - off < AHEAD) ask();
        look();
      });
    };
    host.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', look);
    onScroll();
    // Told after the layout and before the paint, so nothing is seen to move.
    const watch = new ResizeObserver(settle);
    watch.observe(all);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(asked);
      host.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', look);
    };
  }, [look, hold, settle]);

  // A short first page: ask on until the glass is full.
  useEffect(() => {
    const host = box.current;
    if (host && hasOlder && !loadingOlder && !olderError && host.scrollHeight - host.clientHeight + host.scrollTop < AHEAD) onOlder();
  }, [items, hasOlder, loadingOlder, olderError, onOlder]);

  /* ─── something new at the end ─── */

  const last = useRef<{ key: string | undefined; low: number }>({ key: undefined, low: 0 });
  const end = items.at(-1);
  useLayoutEffect(() => {
    const [host, all] = [box.current, list.current];
    if (!host || !all) return;
    const before = last.current.key === undefined ? null : rowOf(last.current.key);
    // How much has been put under the row that was last until now.
    const more = before ? all.scrollHeight - (before.offsetTop + before.offsetHeight) - last.current.low : 0;
    const lowest = end ? rowOf(end.key) : null;
    const isNew = last.current.key !== undefined && end?.key !== last.current.key;
    last.current = { key: end?.key, low: lowest ? all.scrollHeight - (lowest.offsetTop + lowest.offsetHeight) : 0 };
    // Only what was written here and now takes one to the end, not what the same person sent from another phone.
    if (before && -host.scrollTop > NEAR_END && !(isNew && end?.message.me && end.state === 'waiting')) {
      settle();
      // The answer may be exactly as high as „writes…” that it replaces, so the height alone says nothing.
      if (isNew && !end?.message.me) setMissed((count) => count + 1);
    } else if (before && more) {
      host.scrollTop = 0;
      if (!calm() && Math.abs(more) < 700) all.animate([{ transform: `translateY(${more}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' });
    }
    look();
  }, [end, tail, look, settle]);
  useEffect(() => {
    if (active) look();
  }, [active, look]);

  useImperativeHandle(ref, () => ({
    toEnd: () => {
      const host = box.current;
      if (!host) return;
      setMissed(0);
      host.scrollTo({ top: 0, behavior: calm() || -host.scrollTop > 6000 ? 'auto' : 'smooth' });
    },
    show: (key) => {
      const host = box.current;
      let tries = 0;
      const step = () => {
        const row = rowOf(key);
        if (!host || !row) return;
        const [a, b] = [row.getBoundingClientRect(), host.getBoundingClientRect()];
        anchor.current = null;
        host.scrollTop += a.top + a.height / 2 - (b.top + b.height * 0.46);
        // Rows that were not drawn yet get their real height only now.
        if ((tries += 1) < 4) return void requestAnimationFrame(step);
        row.dataset.lit = '';
        setTimeout(() => delete row.dataset.lit, 1700);
      };
      step();
    },
  }), []);

  /* ─── fingers ─── */

  useEffect(() => {
    const all = list.current;
    if (!all) return;
    const pull = new Spring(0, SPRINGS.snap);
    let row: HTMLElement | null = null;
    const draw = () => {
      if (!row) return;
      const rest = pull.p < 0.4 && pull.still;
      row.style.setProperty('--pull', rest ? '' : `${pull.p.toFixed(1)}px`);
      row.style.setProperty('--part', rest ? '' : clamp(pull.p / ENOUGH, 0, 1).toFixed(3));
      if (rest) delete row.dataset.pulled;
      else row.dataset.pulled = '';
    };
    const offDraw = onDraw(draw);
    let finger: { id: number; x: number; y: number; at: number; bubble: HTMLElement; row: HTMLElement; item: TalkItem; mode: 'wait' | 'pull' | 'held'; far: boolean; plain: boolean } | null = null;
    let hold: ReturnType<typeof setTimeout> | undefined;
    let lastTap = { key: '', at: 0 };
    let mute = false;
    const release = () => {
      clearTimeout(hold);
      if (finger) delete finger.bubble.dataset.press;
      if (finger) delete finger.bubble.dataset.held;
      finger = null;
    };
    const itemAt = (target: EventTarget | null) => {
      const bubble = target instanceof Element ? target.closest<HTMLElement>('[data-bubble]') : null;
      const own = bubble?.closest<HTMLElement>('[data-key]') ?? null;
      const item = own && now.current.items.find(({ key }) => key === own.dataset.key);
      return bubble && own && item ? { bubble, row: own, item } : null;
    };
    const down = (event: PointerEvent) => {
      mute = false;
      if (finger || !event.isPrimary || event.button !== 0) return release();
      const found = itemAt(event.target);
      if (!found) return;
      finger = { ...found, id: event.pointerId, x: event.clientX, y: event.clientY, at: event.timeStamp, mode: 'wait', far: false, plain: !(event.target as Element).closest(TOUCHABLE) };
      if (event.target instanceof Element && event.target.closest('[role=slider]')) return;
      finger.bubble.dataset.held = '';
      hold = setTimeout(() => {
        feel('szept');
        hold = setTimeout(open, HOLD_MS - SOON_MS);
      }, SOON_MS);
    };
    const open = () => {
      if (!finger || finger.mode !== 'wait') return;
      finger.mode = 'held';
      mute = true;
      feel('zatrzask');
      const mine = finger;
      const { id, item, bubble, x, y } = mine;
      delete bubble.dataset.held;
      // A card in the bubble has been leaning after this finger, and a sheet may be waiting for it: from now on it only chooses.
      bubble.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: id, clientX: x, clientY: y }));
      finger = mine;
      now.current.onHold({ item, bubble, x, y, finger: id });
    };
    const move = (event: PointerEvent) => {
      if (!finger || event.pointerId !== finger.id || finger.mode === 'held') return;
      const [dx, dy] = [event.clientX - finger.x, event.clientY - finger.y];
      if (finger.mode === 'wait') {
        if (Math.hypot(dx, dy) < SLOP) return;
        clearTimeout(hold);
        delete finger.bubble.dataset.held;
        const left = all.getBoundingClientRect().left;
        if (dx < Math.abs(dy) * 1.3 || finger.x - left < EDGE || finger.item.state !== 'sent' || !now.current.canWrite || finger.item.message.content.type === 'removed') return release();
        finger.mode = 'pull';
        mute = true;
        if (row && row !== finger.row) {
          pull.set(0);
          draw();
        }
        row = finger.row;
        finger.x += Math.sign(dx) * SLOP;
        all.setPointerCapture(finger.id);
      }
      const way = Math.max(0, event.clientX - finger.x);
      pull.set(way < 70 ? way : 70 + rubber(way - 70, 60));
      if (way >= ENOUGH !== finger.far) {
        finger.far = !finger.far;
        feel(finger.far ? 'zatrzask' : 'przeskok');
      }
    };
    const up = (event: PointerEvent) => {
      if (!finger || event.pointerId !== finger.id) return;
      const { mode, far, item, plain, at } = finger;
      if (mode === 'pull') {
        pull.to(0);
        if (far && event.type === 'pointerup') now.current.onReply(item);
      } else if (mode === 'wait' && event.type === 'pointerup' && plain && event.timeStamp - at < HOLD_MS) {
        const again = lastTap.key === item.key && event.timeStamp - lastTap.at < TAP_MS;
        lastTap = { key: again ? '' : item.key, at: event.timeStamp };
        if (again && item.state === 'sent' && item.message.content.type !== 'removed') now.current.onHeart(item);
      }
      release();
    };
    // After a hold or a pull the finger goes up over a button: that is not a press.
    const click = (event: MouseEvent) => {
      if (!mute) return;
      mute = false;
      event.preventDefault();
      event.stopPropagation();
    };
    const still = (event: TouchEvent) => {
      if (finger && finger.mode !== 'wait' && event.cancelable) event.preventDefault();
    };
    const menu = (event: MouseEvent) => {
      const found = itemAt(event.target);
      if (!found) return;
      event.preventDefault();
      if (!finger && !mute) now.current.onHold({ item: found.item, bubble: found.bubble, x: event.clientX, y: event.clientY, finger: null });
    };
    const keys = (event: KeyboardEvent) => {
      if ((event.key !== 'Enter' && event.key !== ' ') || !(event.target instanceof HTMLElement) || !event.target.matches('[data-bubble]')) return;
      const found = itemAt(event.target);
      if (!found) return;
      event.preventDefault();
      const rect = found.bubble.getBoundingClientRect();
      now.current.onHold({ item: found.item, bubble: found.bubble, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, finger: null });
    };
    all.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    all.addEventListener('click', click, true);
    all.addEventListener('touchmove', still, { passive: false });
    all.addEventListener('contextmenu', menu);
    all.addEventListener('keydown', keys);
    return () => {
      release();
      offDraw();
      pull.stop();
      all.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      all.removeEventListener('click', click, true);
      all.removeEventListener('touchmove', still);
      all.removeEventListener('contextmenu', menu);
      all.removeEventListener('keydown', keys);
    };
  }, []);

  return (
    <>
      <div ref={guard} className="t-guard">
        <div ref={box} className="t-scroll" data-scroller="">
          <ol ref={list} className="t-list" aria-live="off">
            <li className="t-top">{hasOlder ? (olderError ? <button type="button" className="t-older" data-press="" onClick={() => { feel('dotyk'); onOlder(); }}>{t('older')}</button> : <span className="t-older" aria-hidden="true">{loadingOlder ? <BusyPin size={18} /> : null}</span>) : head}</li>
            {items.map((item) => <Bubble key={item.key} item={item} fresh={Date.parse(item.message.at) > born} />)}
            {tail}
          </ol>
        </div>
      </div>
      <button type="button" className="t-down" data-press="" data-on={away || missed > 0 || undefined} aria-hidden={!(away || missed) || undefined} tabIndex={away || missed ? 0 : -1} aria-label={missed ? t('newDown', { count: missed }) : t('down')} onClick={() => { feel('dotyk'); setMissed(0); box.current?.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); }}>
        {missed ? <b>{t('newDown', { count: missed })}</b> : null}<Icon name="down" size={20} weight={2.6} />
      </button>
    </>
  );
}
