import { corners, resting, squeeze, type Plan, type Shape } from '@/lib/squeeze';

const wideScreen = '(min-width: 48rem)';
const clamp = (x: number): number => Math.min(1, Math.max(0, x));

export interface Living { frame(dt: number): boolean; measure(): void; stop(): void; open(i: number): void; count: number }

/** Makes one wall live: scroll opens the blocks in turn, a finger or a pointer makes one swell. */
export function living(track: HTMLElement, wake: () => void): Living {
  const wall = track.querySelector<HTMLElement>('ul');
  const tiles = [...track.querySelectorAll<HTMLElement>('[data-tile]')];
  const faces = tiles.map((tile) => tile.firstElementChild as HTMLElement);
  const photos = tiles.map((tile) => [...tile.querySelectorAll<HTMLElement>('[data-steady]')]);
  const shapes = tiles.map((tile) => (tile.dataset.shape ?? 'soft') as Shape);
  const push = tiles.map(() => ({ at: 0, speed: 0, to: 0 }));
  const plans = { small: JSON.parse(track.dataset.small ?? '{}') as Plan, wide: JSON.parse(track.dataset.wide ?? '{}') as Plan };
  let plan = plans.small;
  let size = { w: 1, h: 1, radius: 44, run: 1 };
  let rest: { w: number; h: number }[] = [];
  let at = -1;
  let shown = -1;
  let moved = true;

  const progress = (): number => clamp(-track.getBoundingClientRect().top / size.run);
  function measure(): void {
    if (!wall) return;
    plan = matchMedia(wideScreen).matches ? plans.wide : plans.small;
    size = { w: wall.clientWidth, h: wall.clientHeight, radius: 44, run: Math.max(1, track.offsetHeight - innerHeight) };
    rest = resting(plan, size.w, size.h);
    rest.forEach(({ w, h }, i) => {
      const tile = tiles[i];
      if (tile) { tile.style.width = `${w}px`; tile.style.height = `${h}px`; }
    });
    moved = true;
  }
  function frame(dt: number): boolean {
    const want = progress();
    if (at < 0) at = want;
    // The wall follows the scroll with a little weight, never behind by more than a moment.
    at += (want - at) * (1 - Math.exp(-dt * 16));
    if (Math.abs(want - at) < 0.0004) at = want;
    let busy = at !== want;
    for (const spring of push) {
      const force = 480 * (spring.to - spring.at) - 24 * spring.speed;
      spring.speed += force * dt;
      spring.at += spring.speed * dt;
      if (Math.abs(spring.speed) < 0.002 && Math.abs(spring.to - spring.at) < 0.001) { spring.at = spring.to; spring.speed = 0; } else busy = true;
    }
    if (!busy && !moved && shown === at) return false;
    moved = false;
    shown = at;
    squeeze(plan, size.w, size.h, at, (i) => push[i]?.at ?? 0).forEach((rect, i) => {
      const [tile, face, base] = [tiles[i], faces[i], rest[i]];
      if (!tile || !face || !base) return;
      const sx = rect.w / base.w;
      const sy = rect.h / base.h;
      tile.style.transform = `translate3d(${rect.x.toFixed(2)}px,${rect.y.toFixed(2)}px,0) scale(${sx.toFixed(4)},${sy.toFixed(4)})`;
      tile.style.borderRadius = corners(shapes[i] ?? 'soft', rect, sx, sy, size.radius);
      face.style.opacity = clamp((Math.min(rect.h, rect.w) - 44) / 60).toFixed(2);
      // Letters may stretch with the block, a photograph may not.
      const keep = Math.max(sx, sy);
      for (const photo of photos[i] ?? []) photo.style.transform = `scale(${(keep / sx).toFixed(4)},${(keep / sy).toFixed(4)})`;
    });
    return busy;
  }
  const swell = (i: number, to: number): void => { const spring = push[i]; if (spring) spring.to = to; };
  const undo: (() => void)[] = [];
  tiles.forEach((tile, i) => {
    const on = (type: string, run: (event: Event) => void) => {
      tile.addEventListener(type, run, { passive: true });
      undo.push(() => tile.removeEventListener(type, run));
    };
    on('pointerenter', (event) => { if ((event as PointerEvent).pointerType === 'mouse') { swell(i, 0.55); wake(); } });
    on('pointerdown', () => { swell(i, 1); wake(); });
    for (const type of ['pointerleave', 'pointercancel', 'pointerup']) on(type, () => { swell(i, 0); wake(); });
    // Tab walks through the wall: the block with the focus is always open.
    on('focusin', () => { if (tile.querySelector(':focus-visible')) open(i); });
    on('focusout', () => { swell(i, 0); wake(); });
  });
  function open(i: number): void {
    let row = 0;
    let before = 0;
    while (plan.along === 'rows' && before + (plan.rows[row] ?? 0) <= i) before += plan.rows[row++] ?? 1;
    const mine = plan.along === 'rows' ? row : i;
    const count = plan.along === 'rows' ? plan.rows.length : tiles.length;
    const span = Math.max(1, count - plan.open);
    scrollTo({ top: track.getBoundingClientRect().top + scrollY + clamp((mine + 0.5 - plan.open / 2) / span) * size.run, behavior: 'smooth' });
    push.forEach((spring, n) => (spring.to = n === i ? 1 : 0));
    wake();
  }
  return { frame, measure, open, count: tiles.length, stop: () => undo.forEach((run) => run()) };
}
