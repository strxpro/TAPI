/**
 * A layer of its own only while something moves. The phone keeps a ready picture of everything with `will-change` in the memory of its
 * graphics: right for what a finger holds, a waste for sixty things that stand still. So no style sheet says `will-change`: whoever
 * writes a transform in every frame writes it with `move(el, …)`, and half a second after the last change the layer is gone.
 */
const REST_MS = 500;

type Any = HTMLElement | SVGElement;
const up = new Map<Any, number>();
const asked = new WeakMap<Any, string>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** Takes the thing onto a layer of its own until nothing has asked for it for half a second. */
export function lift(el: Any | null | undefined, what: 'transform' | 'translate' | 'opacity' = 'transform'): void {
  if (!el) return;
  if (!up.has(el)) el.style.willChange = what;
  up.set(el, performance.now());
  timer ??= setTimeout(settle, REST_MS);
}
/** Writes where it stands now. The first time it is only put there; every other place is a movement. The same place costs nothing. */
export function move(el: Any | null | undefined, transform: string): void {
  if (!el) return;
  const last = asked.get(el);
  if (last === transform && el.style.transform) return;
  el.style.transform = transform;
  asked.set(el, transform);
  if (last !== undefined) lift(el);
}
/** `glide` moves it from now on: the layer is its business, and what was written here last is no longer where the thing is. */
export function handOver(el: Any): boolean {
  asked.delete(el);
  return up.delete(el);
}
function settle(): void {
  const now = performance.now();
  for (const [el, last] of up) {
    if (now - last < REST_MS) continue;
    el.style.willChange = '';
    up.delete(el);
  }
  timer = up.size ? setTimeout(settle, REST_MS) : undefined;
}
