import { turning, type Turn } from './spin';

/**
 * Everything on the site that waits for the scroll. The page is complete without it: whoever asks for less
 * motion never starts it. The scroll itself is never touched.
 */
export function start(): () => void {
  const root = document.documentElement;
  const waiting = [...document.querySelectorAll<HTMLElement>('[data-in]')];
  // What is already on the screen (or above it) has nothing to wait for.
  for (const el of waiting) if (el.getBoundingClientRect().top < innerHeight * 0.92) el.dataset.seen = '';
  root.dataset.live = '';
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting && entry.boundingClientRect.top > 0) continue;
      (entry.target as HTMLElement).dataset.seen = '';
      seen.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -14% 0px', threshold: 0.12 });
  for (const el of waiting) if (!('seen' in el.dataset)) seen.observe(el);

  const turns: Turn[] = [...document.querySelectorAll<HTMLElement>('[data-spin]')].map(turning);
  return () => {
    seen.disconnect();
    for (const turn of turns) turn.stop();
    delete root.dataset.live;
  };
}
