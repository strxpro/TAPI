/** The menu changes: what stays glides to its new place, what no longer fits melts where it stood. Nothing jumps and nothing waits. */
import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { calm } from '../../motion';

interface Was { el: HTMLElement; box: DOMRect }
/** Farther than this from the screen nobody sees it move. */
const NEAR = 120;
const GLIDE = { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' } as const;
const MELT = { duration: 210, easing: 'cubic-bezier(.4,0,1,1)' } as const;

const near = (box: DOMRect, view: DOMRect): boolean => box.bottom > view.top - NEAR && box.top < view.bottom + NEAR;

/** `before()` right before the state changes, `state` is what changes. `ghosts` is the layer where the leaving ones melt. */
export function useGlide(view: RefObject<HTMLElement | null>, ghosts: RefObject<HTMLElement | null>, state: unknown): () => void {
  const was = useRef<Map<string, Was> | null>(null);
  const all = () => view.current?.querySelectorAll<HTMLElement>('[data-glide]') ?? [];
  useLayoutEffect(() => {
    const old = was.current;
    was.current = null;
    const room = view.current?.getBoundingClientRect();
    if (!old || !room || calm()) return;
    const boxes = [...all()].map((el) => {
      for (const one of el.getAnimations()) if (one.id === 'glide') one.cancel();
      return { el, id: el.dataset['glide'] ?? '', box: el.getBoundingClientRect() };
    });
    const here = new Set<string>();
    for (const { el, id, box } of boxes) {
      here.add(id);
      if (!near(box, room)) continue;
      const from = old.get(id);
      const dx = from ? from.box.x - box.x : 0;
      const dy = from ? from.box.y - box.y : 0;
      if (from && !dx && !dy) continue;
      el.animate(from ? [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }] : [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { ...GLIDE, id: 'glide' });
    }
    const layer = ghosts.current;
    if (!layer) return;
    const base = layer.getBoundingClientRect();
    for (const [id, { el, box }] of old) {
      if (here.has(id) || el.isConnected) continue;
      const ghost = el.cloneNode(true) as HTMLElement;
      ghost.removeAttribute('data-glide');
      Object.assign(ghost.style, { position: 'absolute', margin: '0', left: `${box.x - base.x}px`, top: `${box.y - base.y}px`, width: `${box.width}px`, height: `${box.height}px` });
      layer.append(ghost);
      ghost.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.86)' }], { ...MELT, fill: 'forwards' }).finished.then(() => ghost.remove(), () => ghost.remove());
    }
    // Only what is asked for may move the list: `was` is empty for every other render.
  }, [state]);
  return useCallback(() => {
    const room = view.current?.getBoundingClientRect();
    if (!room || calm()) return;
    was.current = new Map([...all()].map((el) => [el.dataset['glide'] ?? '', { el, box: el.getBoundingClientRect() }] as const).filter(([, { box }]) => near(box, room)));
  }, []);
}
