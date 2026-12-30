import { travelling, type Dot } from './dot';
import { living, type Living } from './squeeze';

const clamp = (x: number): number => Math.min(1, Math.max(0, x));

/**
 * Everything on the site that follows the scroll. One loop, and it sleeps when nothing moves.
 * The page is complete without it: whoever asks for less motion never starts it.
 */
export function start(): () => void {
  const root = document.documentElement;
  root.dataset.live = '';
  const scenes = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
  const steps = scenes.filter((scene) => scene.dataset.scene === 'steps').map((el) => ({ el, at: null as number | null }));
  let asleep = true;
  let before = 0;
  let id = 0;
  const wake = (): void => {
    if (!asleep) return;
    asleep = false;
    before = performance.now();
    id = requestAnimationFrame(tick);
  };
  const walls = new Map<HTMLElement, Living>();
  document.querySelectorAll<HTMLElement>('[data-squeeze]').forEach((track) => walls.set(track, living(track, wake)));
  const dot: Dot = travelling(scenes);
  const measure = (): void => { walls.forEach((wall) => wall.measure()); dot.measure(); wake(); };

  function tick(now: number): void {
    // The time of a frame can be earlier than the clock that woke the loop: never step backwards.
    const dt = clamp((now - before) / 1000 / 0.034) * 0.034;
    before = now;
    let busy = false;
    walls.forEach((wall, track) => {
      const { top, bottom } = track.getBoundingClientRect();
      if (bottom > -200 && top < innerHeight + 200) busy = wall.frame(dt) || busy;
    });
    // How far a pinned scene is, for its style sheet: 0 when it sticks, 1 when it lets go.
    for (const scene of steps) {
      const want = clamp(-scene.el.getBoundingClientRect().top / Math.max(1, scene.el.offsetHeight - innerHeight));
      const from = scene.at ?? want;
      const next = from + (want - from) * (1 - Math.exp(-dt * 14));
      const done = Math.abs(want - next) < 0.0005;
      const value = done ? want : next;
      if (value !== scene.at) scene.el.style.setProperty('--p', value.toFixed(4));
      scene.at = value;
      busy = busy || !done;
    }
    busy = dot.frame(dt) || busy;
    if (busy) id = requestAnimationFrame(tick);
    else asleep = true;
  }

  // „Nie wiem”: the wall opens one place, then its block grows into the page.
  const draw = (event: Event): void => {
    const button = (event.target as Element).closest?.('[data-draw]');
    const track = button?.closest('[data-scene]')?.querySelector<HTMLElement>('[data-squeeze]');
    const wall = track && walls.get(track);
    if (!wall || !track) return;
    const links = [...track.querySelectorAll<HTMLAnchorElement>('[data-tile] > a')];
    const chosen = Math.floor(Math.random() * links.length);
    navigator.vibrate?.([4, 30, 4]);
    wall.open(chosen);
    setTimeout(() => links[chosen]?.click(), 1_100);
  };
  document.addEventListener('click', draw);

  const size = new ResizeObserver(measure);
  size.observe(document.body);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', measure);
  void document.fonts.ready.then(measure);
  measure();
  return () => {
    cancelAnimationFrame(id);
    size.disconnect();
    removeEventListener('scroll', wake);
    removeEventListener('resize', measure);
    document.removeEventListener('click', draw);
    walls.forEach((wall) => wall.stop());
    dot.stop();
    delete root.dataset.live;
  };
}
