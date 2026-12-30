/**
 * The vermilion dot, the only hero that travels. Every scene keeps a seat for it. When the next scene comes in,
 * the dot leaves its seat, flies along with the scroll and lands on the next one. At home the seat paints itself,
 * so words can lie on it and it stays a real button.
 */
const BASE = 100;
const clamp = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => { const t = clamp(x); return t * t * (3 - 2 * t); };

interface Place { x: number; y: number; w: number; h: number }
const visible = (scene: HTMLElement): HTMLElement | null =>
  [...scene.querySelectorAll<HTMLElement>('[data-seat]')].find((seat) => seat.getBoundingClientRect().width > 0) ?? null;

export interface Dot { frame(dt: number): boolean; measure(): void; stop(): void }

export function travelling(scenes: HTMLElement[]): Dot {
  const dot = document.createElement('div');
  dot.className = 'dot';
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(dot);
  let seats: { scene: HTMLElement; seat: HTMLElement }[] = [];
  let home: HTMLElement | null = null;
  let flew = false;
  let last: Place | null = null;
  let squash = 0;

  const measure = (): void => {
    seats = scenes.flatMap((scene) => { const seat = visible(scene); return seat ? [{ scene, seat }] : []; });
  };
  /** `null` = in the air. */
  function settle(next: HTMLElement | null): void {
    if (next === home) return;
    home?.removeAttribute('data-home');
    next?.setAttribute('data-home', '');
    dot.style.opacity = next ? '0' : '1';
    if (next && flew) next.animate([{ scale: '1.35 0.72' }, { scale: '0.86 1.16', offset: 0.4 }, { scale: '1.06 0.95', offset: 0.7 }, { scale: '1 1' }], { duration: 420, easing: 'ease-out' });
    flew = next === null;
    home = next;
  }
  function frame(dt: number): boolean {
    const height = innerHeight;
    const boxes = seats.map(({ scene, seat }) => ({ top: scene.getBoundingClientRect().top, r: seat.getBoundingClientRect(), seat }));
    let place: Place | null = null;
    let at: HTMLElement | null = null;
    for (const { top, r, seat } of boxes) {
      const here: Place = { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
      if (!place) { place = here; at = seat; continue; }
      // A scene that already looks into the first screen must not steal the dot before anybody scrolled.
      const from0 = Math.min(height * 0.86, top + scrollY - 24);
      const t = smooth((from0 - top) / (height * 0.52));
      if (t === 0) break;
      if (t === 1) { place = here; at = seat; continue; }
      at = null;
      const arc = Math.sin(t * Math.PI) * Math.min(90, innerWidth * 0.14);
      const from: Place = place;
      place = { x: from.x + (here.x - from.x) * t + arc, y: from.y + (here.y - from.y) * t, w: from.w + (here.w - from.w) * t, h: from.h + (here.h - from.h) * t };
    }
    if (!place) return false;
    settle(at);
    // Fast flights stretch the dot along the way it goes.
    const speed = last && dt > 0 ? (place.y - last.y) / dt / 3200 : 0;
    squash += (Math.max(-0.28, Math.min(0.28, speed)) - squash) * (1 - Math.exp(-dt * 14));
    const [long, thin] = [1 + Math.abs(squash), 1 - Math.abs(squash) * 0.7];
    dot.style.transform = `translate3d(${(place.x - BASE / 2).toFixed(1)}px,${(place.y - BASE / 2).toFixed(1)}px,0) scale(${((place.w / BASE) * thin).toFixed(4)},${((place.h / BASE) * long).toFixed(4)})`;
    last = place;
    return Math.abs(squash) > 0.004;
  }
  return { frame, measure, stop: () => { dot.remove(); home?.removeAttribute('data-home'); } };
}
