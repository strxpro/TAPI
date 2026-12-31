/** A finger that slides across fields: they swell under it. A lift chooses, a scroll of the page lets go. */
export interface SlideHandlers {
  at(x: number, y: number): number;
  over(i: number): void;
  pick(i: number): void;
  off(): void;
}
/** Held this long, a field swells before the finger has moved. */
const HOLD_MS = 60;
const SLOP = 6;
/** So far above or below the row the choice still counts. */
const AWAY = 40;

/** Returns the way to stop listening. After `pick` the click of the same touch still comes: see `Pasek`. */
export function slideOver(host: HTMLElement, o: SlideHandlers): () => void {
  let on = false;
  let i = -1;
  let from = { x: 0, y: 0 };
  let hold = 0;
  const place = (e: PointerEvent): [number, number] => {
    const { left, top } = host.getBoundingClientRect();
    return [e.clientX - left, e.clientY - top];
  };
  const down = (e: PointerEvent) => {
    if (e.button || !e.isPrimary) return;
    on = true;
    from = { x: e.clientX, y: e.clientY };
    i = o.at(...place(e));
    clearTimeout(hold);
    hold = window.setTimeout(() => on && o.over(i), HOLD_MS);
  };
  const move = (e: PointerEvent) => {
    if (!on || Math.hypot(e.clientX - from.x, e.clientY - from.y) < SLOP) return;
    const now = o.at(...place(e));
    if (now === i) return;
    i = now;
    clearTimeout(hold);
    o.over(i);
  };
  const end = (e: PointerEvent) => {
    if (!on) return;
    on = false;
    clearTimeout(hold);
    const [x, y] = place(e);
    if (e.type === 'pointerup' && y > -AWAY && y < host.offsetHeight + AWAY) o.pick(o.at(x, y));
    else o.off();
  };
  host.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  return () => {
    on = false;
    clearTimeout(hold);
    host.removeEventListener('pointerdown', down);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
  };
}
