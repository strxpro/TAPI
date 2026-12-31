/** One observer for all windows, grids and names: a list of forty does not start forty of them. */
export interface Size {
  w: number;
  h: number;
}
const sizes = new Map<Element, (size: Size) => void>();
let resize: ResizeObserver | null = null;
/** Says the size of the inside of `el` before the next paint, and again whenever it changes. */
export function watchSize(el: HTMLElement, tell: (size: Size) => void): () => void {
  resize ??= new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries) sizes.get(target)?.({ w: contentRect.width, h: contentRect.height });
  });
  sizes.set(el, tell);
  resize.observe(el);
  return () => {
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
