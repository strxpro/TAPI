import { useLayoutEffect, useRef, type RefObject } from 'react';
import { calm } from '../../motion';

/** Children with `data-flip` slide from where they were to where they are after every change of `key`. */
export function useFlip(box: RefObject<HTMLElement | null>, key: string): void {
  const before = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    for (const el of box.current?.querySelectorAll<HTMLElement>('[data-flip]') ?? []) {
      const id = el.dataset.flip ?? '';
      now.set(id, el.offsetTop);
      const from = before.current.get(id);
      if (from === undefined || from === el.offsetTop || calm()) continue;
      el.animate([{ transform: `translateY(${from - el.offsetTop}px)` }, { transform: 'none' }], { duration: 460, easing: getComputedStyle(el).getPropertyValue('--ease') || 'ease-out' });
    }
    before.current = now;
  }, [box, key]);
}
