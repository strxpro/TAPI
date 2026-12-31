/** When a card pushed to the side has been decided about, and when it has only been brushed. */

/** Slowly pushed this far, it goes. Before that letting go means nothing. */
export const FAR = 0.46;
/** A throw may end sooner, but never before a third of the card is gone: a thumb that scrolls does not get there. */
export const THROWN = 0.34;
/** …and never before this many px, on the narrowest phone too. */
export const LEAST = 104;
/** px/s: a throw. */
const FAST = 520;
/** px/s back to the middle: the finger has changed its mind. */
const BACK = 140;

/**
 * 1 = to the right, −1 = to the left, 0 = comes back.
 * @param at  where the card is, px from its place
 * @param v   px/s when the finger let go
 * @param w   width of the card, px
 */
export function verdict(at: number, v: number, w: number): -1 | 0 | 1 {
  const side = at < 0 ? -1 : 1;
  const gone = Math.abs(at);
  const speed = v * side;
  if (!w || gone < LEAST || speed < -BACK) return 0;
  return gone >= w * FAR || (gone >= w * THROWN && speed >= FAST) ? side : 0;
}
