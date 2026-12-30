import { turning, type Turn } from './spin';

const clamp = (x: number): number => Math.min(1, Math.max(0, x));

/**
 * Everything on the site that waits for the scroll. The page is complete without it: whoever asks for less
 * motion never starts it. The scroll itself is never touched. The loop sleeps when nothing moves.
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

  const steps = [...document.querySelectorAll<HTMLElement>('[data-scene=steps]')].map((el) => ({ el, parts: [el, ...el.querySelectorAll<HTMLElement>('[data-p]')], at: null as number | null }));
  const turns: Turn[] = [...document.querySelectorAll<HTMLElement>('[data-spin]')].map(turning);
  let asleep = true;
  let before = 0;
  let id = 0;
  const wake = (): void => {
    if (!asleep || !steps.length) return;
    asleep = false;
    before = performance.now();
    id = requestAnimationFrame(tick);
  };
  function tick(now: number): void {
    // The time of a frame can be earlier than the clock that woke the loop: never step backwards.
    const dt = clamp((now - before) / 1000 / 0.034) * 0.034;
    before = now;
    let busy = false;
    // How far a pinned scene is, for its style sheet: 0 when it sticks, 1 when it lets go.
    for (const scene of steps) {
      const want = clamp(-scene.el.getBoundingClientRect().top / Math.max(1, scene.el.offsetHeight - innerHeight));
      const from = scene.at ?? want;
      const next = from + (want - from) * (1 - Math.exp(-dt * 14));
      const done = Math.abs(want - next) < 0.0005;
      const value = done ? want : next;
      if (value !== scene.at) for (const part of scene.parts) part.style.setProperty('--p', value.toFixed(4));
      scene.at = value;
      busy = busy || !done;
    }
    if (busy) id = requestAnimationFrame(tick);
    else asleep = true;
  }
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake);
  wake();
  return () => {
    cancelAnimationFrame(id);
    seen.disconnect();
    removeEventListener('scroll', wake);
    removeEventListener('resize', wake);
    for (const turn of turns) turn.stop();
    for (const { parts } of steps) for (const part of parts) part.style.removeProperty('--p');
    delete root.dataset.live;
  };
}
