/**
 * One WebGL context at a time for the whole app. A phone keeps only a few, and takes the oldest
 * away without asking; here the newest picture on the screen draws and the one below gives its
 * context back first. When the newest is gone, the one below starts again.
 */
import { useEffect, useState } from 'react';

export interface GlUser {
  /** Create the context. */
  take(): void;
  /** Give it back before returning: somebody else creates theirs right after. */
  drop(): void;
}

const users: GlUser[] = [];

/** Returns the way out. Calling it twice does no harm. */
export function holdGl(user: GlUser): () => void {
  users.at(-1)?.drop();
  users.push(user);
  user.take();
  return () => {
    const at = users.indexOf(user);
    if (at < 0) return;
    const drawing = at === users.length - 1;
    users.splice(at, 1);
    if (!drawing) return;
    user.drop();
    users.at(-1)?.take();
  };
}

/**
 * `now` = on the screen and the app in front. `lately` stays true for a few seconds longer when it is only scrolled away or the
 * app is left for a moment. A tab nobody sees, and everything under the camera, gives its memory back at once.
 */
export function useOnScreen(target: { readonly current: HTMLElement | null }, graceMs = 5_000): { now: boolean; lately: boolean } {
  const [now, setNow] = useState(false);
  const [lately, setLately] = useState(false);
  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const layer = element.closest<HTMLElement>('.layer');
    const root = document.documentElement;
    let near = false;
    const update = () => {
      const gone = layer?.dataset.away !== undefined || root.dataset.covered !== undefined;
      setNow(near && !gone && document.visibilityState === 'visible');
      if (gone) setLately(false);
    };
    // Also says "no" when a parent gets `display: none`.
    const watcher = new IntersectionObserver((entries) => {
      near = entries.at(-1)?.isIntersecting ?? false;
      update();
    });
    watcher.observe(element);
    const marks = new MutationObserver(update);
    if (layer) marks.observe(layer, { attributeFilter: ['data-away'] });
    marks.observe(root, { attributeFilter: ['data-covered'] });
    document.addEventListener('visibilitychange', update);
    return () => {
      watcher.disconnect();
      marks.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [target]);
  useEffect(() => {
    if (now) return setLately(true);
    const timer = setTimeout(() => setLately(false), graceMs);
    return () => clearTimeout(timer);
  }, [now, graceMs]);
  return { now, lately };
}
