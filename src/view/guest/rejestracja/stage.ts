/** What a step gives to the frame, so that the same black ball can go from one step into the next. */
export interface Spot {
  /** Middle, px of the screen; `s`: width. */
  x: number;
  y: number;
  s: number;
  /** 0 = a ball, 1 = the pin of the logo. */
  form: number;
  /** It stays there while the step is open: a pointer, a pin, a face. Otherwise it has turned into the thing itself. */
  stay: boolean;
}
export interface Part {
  /** Read once, before anything moves. */
  spot(): Spot;
  /** 0 = nothing but the ball, 1 = the whole step. `leaving`: it goes towards the next step, not away from the one before. */
  draw(shown: number, leaving: boolean): void;
}

/** Comes a little too far and back. */
export const pop = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);
/** A part of 0–1 as 0–1. */
export const span = (t: number, from: number, to: number): number => Math.max(0, Math.min(1, (t - from) / (to - from)));

/** Middle of `el` measured from the corner of the screen of the registration. */
export function middle(el: Element | null | undefined): { x: number; y: number; w: number; h: number } {
  const room = el?.closest('.rj')?.getBoundingClientRect();
  const box = el?.getBoundingClientRect();
  if (!room || !box) return { x: 0, y: 0, w: 0, h: 0 };
  return { x: box.left - room.left + box.width / 2, y: box.top - room.top + box.height / 2, w: box.width, h: box.height };
}
