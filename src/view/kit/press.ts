import type { MouseEvent } from 'react';
import type { Point, Rect } from '../shell/router';

export interface Press {
  /** Where it was touched; the middle of the element for a keyboard. The flood between worlds starts here. */
  point: Point;
  rect: Rect;
  /** Ready for `router.push(name, params, press)` when the element has a `morph` id. */
  morph?: { id: string; rect: Rect };
}

export const rectOf = (el: Element): Rect => {
  const { x, y, width, height } = el.getBoundingClientRect();
  return { x, y, width, height };
};

/** What a click means for the router: the place it came from and, with `morph`, the card that grows. */
export function pressOf(event: MouseEvent, el: Element, morph?: string): Press {
  const rect = rectOf(el);
  const byKeys = event.detail === 0 && !event.clientX && !event.clientY;
  const point = byKeys ? { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 } : { x: event.clientX, y: event.clientY };
  return { point, rect, ...(morph && { morph: { id: morph, rect } }) };
}
