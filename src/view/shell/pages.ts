/**
 * A page inside a screen: a room of the panel, a step of an account. The frame pushes it away under a finger that goes to
 * the right, the same way as a whole screen, and then calls `back`.
 *
 *   const page = useBackPage({ back: () => setStep(before), held: setHeld });
 *   <div ref={page}>…</div>
 *
 * What should be seen under it has to be in the document while `held` is true. `asks`: something would be lost, so the page
 * springs back and `back` asks, like the arrow does. An element that only carries `data-page` is left with the click of
 * the arrow in it (`button[data-back]`, `.k-back`).
 */
import { useCallback, useLayoutEffect, useRef } from 'react';

export interface BackPage {
  /** At once: the page has already gone from sight. */
  back(): void;
  /** A finger has taken it, or has let it go. */
  held?(on: boolean): void;
  asks?: boolean;
}
const pages = new WeakMap<Element, { readonly current: BackPage | null }>();

/** `null`: there is nowhere to go from here. */
export function useBackPage(page: BackPage | null): (element: HTMLElement | null) => void {
  const latest = useRef(page);
  useLayoutEffect(() => void (latest.current = page));
  const stands = page !== null;
  return useCallback((element: HTMLElement | null) => {
    if (!element) return;
    if (stands) pages.set(element, latest);
    else pages.delete(element);
    element.toggleAttribute('data-page', stands);
  }, [stands]);
}

const ARROW = 'button[data-back], .k-back';
export const pageAt = (target: Element): HTMLElement | null => target.closest<HTMLElement>('[data-page]');
export function wayOf(page: HTMLElement): BackPage & { /** Nobody here but the arrow: it may still play a way out of its own. */ arrow: boolean } | null {
  const known = pages.get(page)?.current;
  if (known) return { ...known, arrow: false };
  const arrow = page.querySelector<HTMLElement>(ARROW);
  return arrow ? { back: () => arrow.click(), arrow: true, asks: page.dataset.page === 'asks' } : null;
}
