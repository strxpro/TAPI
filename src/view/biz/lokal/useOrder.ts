/**
 * Putting things in order with a finger. Hold a thing for a moment, it lifts, the others make room.
 * Works for a column and for a grid of unequal tiles: places are the boxes measured when the finger lifts the thing.
 */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { feel } from '../../kit';
import { onDraw, Spring, SPRINGS } from '../../motion/spring';

const LIFT_MS = 230;
interface Box { x: number; y: number; w: number; h: number }
interface Tile { el: HTMLElement; x: Spring; y: Spring; s: Spring }

export function useOrder(ids: readonly string[], onOrder: (next: string[]) => void, disabled = false) {
  const tiles = useRef(new Map<string, Tile>());
  const [order, setOrder] = useState(ids);
  const [held, setHeld] = useState<string | null>(null);
  const latest = useRef({ order, onOrder });
  latest.current = { order, onOrder };
  const dragging = useRef(false);
  const before = useRef(new Map<string, Box>());

  const key = ids.join('|');
  useLayoutEffect(() => {
    if (!dragging.current) setOrder(ids);
    // The list itself is new with every render; its content is the key.
  }, [key]);

  useEffect(() => {
    const all = tiles.current;
    const off = onDraw(() => {
      for (const [, { el, x, y, s }] of all) {
        const still = !x.p && !y.p && s.p === 1;
        el.style.transform = still ? '' : `translate(${x.p.toFixed(1)}px,${y.p.toFixed(1)}px) scale(${s.p.toFixed(3)})`;
      }
    });
    return () => {
      off();
      for (const [, { x, y, s }] of all) [x, y, s].forEach((spring) => spring.stop());
    };
  }, []);

  const boxOf = (el: HTMLElement): Box => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
  const measure = () => new Map([...tiles.current].map(([id, { el }]) => [id, boxOf(el)] as const));
  // Everybody slides from where they stood to their new place.
  useLayoutEffect(() => {
    const old = before.current;
    for (const [id, tile] of tiles.current) {
      const was = old.get(id);
      const now = boxOf(tile.el);
      if (was && (was.x !== now.x || was.y !== now.y)) {
        tile.x.set(tile.x.p + was.x - now.x);
        tile.y.set(tile.y.p + was.y - now.y);
        if (id !== held) {
          tile.x.tune(SPRINGS.pack).to(0);
          tile.y.tune(SPRINGS.pack).to(0);
        }
      }
    }
    before.current = measure();
  });

  const move = (id: string, by: number) => {
    const now = latest.current.order;
    const from = now.indexOf(id);
    const to = Math.max(0, Math.min(now.length - 1, from + by));
    if (from < 0 || to === from) return feel('opor');
    const next = now.filter((one) => one !== id);
    next.splice(to, 0, id);
    feel('klocek');
    setOrder(next);
    latest.current.onOrder(next);
  };

  const bind = (id: string) => ({
    ref: (el: HTMLElement | null) => {
      const known = tiles.current.get(id);
      if (!el) tiles.current.delete(id);
      else if (known) known.el = el;
      else tiles.current.set(id, { el, x: new Spring(0, SPRINGS.pack), y: new Spring(0, SPRINGS.pack), s: new Spring(1, SPRINGS.press) });
    },
    'data-held': held === id || undefined,
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (disabled || event.button || dragging.current) return;
      const { pointerId, clientX, clientY, currentTarget: el } = event;
      const scroller = el.closest<HTMLElement>('.k-view');
      let point = { x: clientX, y: clientY };
      let grab: { x: number; y: number } | null = null;
      let scrolling = 0;
      const timer = setTimeout(lift, LIFT_MS);
      const start = latest.current.order;

      function lift() {
        const tile = tiles.current.get(id);
        if (!tile) return;
        const { left, top } = tile.el.getBoundingClientRect();
        grab = { x: point.x - left, y: point.y - top };
        dragging.current = true;
        setHeld(id);
        feel('zatrzask');
        tile.s.tune(SPRINGS.press).to(1.06);
        scrolling = requestAnimationFrame(edge);
      }
      /** Near the edge of the screen the list goes on by itself. */
      function edge() {
        if (!grab) return;
        const room = scroller?.getBoundingClientRect();
        if (scroller && room) {
          const near = point.y < room.top + 90 ? -(room.top + 90 - point.y) : point.y > room.bottom - 90 ? point.y - room.bottom + 90 : 0;
          if (near) {
            scroller.scrollTop += near * 0.14;
            follow();
          }
        }
        scrolling = requestAnimationFrame(edge);
      }
      function follow() {
        const tile = tiles.current.get(id);
        const parent = tile?.el.offsetParent;
        if (!tile || !grab || !parent) return;
        const room = parent.getBoundingClientRect();
        const at = { x: point.x - room.left - grab.x, y: point.y - room.top - grab.y + parent.scrollTop };
        const own = boxOf(tile.el);
        tile.x.set(at.x - own.x);
        tile.y.set(at.y - own.y);
        const middle = { x: point.x - room.left, y: point.y - room.top + parent.scrollTop };
        const now = latest.current.order;
        const over = now.find((other) => {
          const box = other !== id && tiles.current.get(other) ? boxOf((tiles.current.get(other) as Tile).el) : null;
          if (!box) return false;
          // In past the middle, so two tiles of unequal size do not swap back and forth.
          const later = now.indexOf(other) > now.indexOf(id);
          const enoughY = later || box.w < room.width * 0.8 ? middle.y > box.y + (box.w < room.width * 0.8 ? 0 : box.h * 0.35) : middle.y < box.y + box.h * 0.65;
          return middle.x > box.x && middle.x < box.x + box.w && middle.y > box.y && middle.y < box.y + box.h && enoughY;
        });
        if (!over) return;
        const next = now.filter((one) => one !== id);
        next.splice(now.indexOf(over), 0, id);
        latest.current.order = next;
        setOrder(next);
        feel('przeskok');
      }
      const onMove = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        point = { x: e.clientX, y: e.clientY };
        if (grab) follow();
        else if (Math.hypot(point.x - clientX, point.y - clientY) > 9) end();
      };
      // While it is held the page must not scroll under it.
      const hush = (e: TouchEvent) => {
        if (grab) e.preventDefault();
      };
      const onUp = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        const was = grab;
        end();
        if (!was) return;
        const swallow = (click: MouseEvent) => (click.stopPropagation(), click.preventDefault());
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 60);
        const next = latest.current.order;
        feel('klocek');
        if (next.join('|') !== start.join('|')) latest.current.onOrder([...next]);
      };
      function end() {
        clearTimeout(timer);
        cancelAnimationFrame(scrolling);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        el.removeEventListener('touchmove', hush);
        if (!grab) return;
        grab = null;
        dragging.current = false;
        setHeld(null);
        const tile = tiles.current.get(id);
        tile?.x.tune(SPRINGS.pack).to(0);
        tile?.y.tune(SPRINGS.pack).to(0);
        tile?.s.tune(SPRINGS.release).to(1);
      }
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      el.addEventListener('touchmove', hush, { passive: false });
    },
    onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
  });

  return { order, held, bind, move };
}
