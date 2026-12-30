'use client';

import { useEffect } from 'react';

const CALM = '(prefers-reduced-motion: reduce)';

/** Starts what follows the scroll after the page is readable, and only for people who want motion. */
export function Motion() {
  useEffect(() => {
    // A browser leaves a half visible link where it is: in a row that scrolls sideways the keyboard needs the whole card.
    const whole = (event: FocusEvent): void => {
      const card = event.target instanceof Element && event.target.matches(':focus-visible') ? event.target.closest('[data-row] li') : null;
      card?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    addEventListener('focusin', whole);
    return () => removeEventListener('focusin', whole);
  }, []);
  useEffect(() => {
    // Without this query (Safari before 17) the page stays still, and the script must not touch it.
    if (!matchMedia('(scripting: enabled)').matches) return;
    if (!document.querySelector('[data-in], [data-scene], [data-spin]')) return;
    let stop: (() => void) | null = null;
    let gone = false;
    const calm = matchMedia(CALM);
    const sync = (): void => {
      stop?.();
      stop = null;
      if (calm.matches) return;
      void import('@/motion').then(({ start }) => { if (!gone && !calm.matches && !stop) stop = start(); });
    };
    sync();
    calm.addEventListener('change', sync);
    return () => { gone = true; calm.removeEventListener('change', sync); stop?.(); };
  }, []);
  return null;
}
