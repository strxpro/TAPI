/** One observer for all windows, grids and names: a list of forty does not start forty of them. */
export interface Size {
  w: number;
  h: number;
}
const sizes = new Map<Element, Set<(size: Size) => void>>();
let resize: ResizeObserver | null = null;
/** Says the size of the inside of `el` before the next paint, and again whenever it changes. */
export function watchSize(el: HTMLElement, tell: (size: Size) => void): () => void {
  resize ??= new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) sizes.get(target)?.forEach((tell) => tell({ w: contentRect.width, h: contentRect.height }));
  });
  const all = sizes.get(el) ?? new Set();
  sizes.set(el, all.add(tell));
  resize.observe(el);
  return () => {
    all.delete(tell);
    if (all.size) return;
    sizes.delete(el);
    resize?.unobserve(el);
  };
}

let seen: IntersectionObserver | null = null;
/** Puts `data-seen` on `el` while it is on the screen. A loop runs only then. */
export function watchSeen(el: HTMLElement): () => void {
  seen ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) target.toggleAttribute('data-seen', isIntersecting);
  });
  seen.observe(el);
  return () => seen?.unobserve(el);
}

const waiting = new Map<Element, () => void>();
let near: IntersectionObserver | null = null;
/** Once, when `el` is less than a screen away. Pictures further down are not asked for. */
export function watchNear(el: HTMLElement, tell: () => void): () => void {
  near ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) if (isIntersecting) waiting.get(target)?.();
  }, { rootMargin: '700px 0px', ...{ scrollMargin: '700px 0px' } });
  waiting.set(el, tell);
  near.observe(el);
  return () => {
    waiting.delete(el);
    near?.unobserve(el);
  };
}
