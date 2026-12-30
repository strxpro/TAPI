/**
 * The stand on /dla-lokali: photographs from every side (scripts/stand.mjs), turned like a flip book. A finger
 * turns it one to one and lets it run on; the page still scrolls under a vertical move (touch-action in CSS).
 */
export interface Turn { stop(): void }

const PX_PER_TURN = 620;

export function turning(box: HTMLElement): Turn {
  const files = JSON.parse(box.dataset.spin ?? '[]') as string[];
  const still = box.querySelector('img');
  const canvas = document.createElement('canvas');
  const to = canvas.getContext('2d');
  const pictures: HTMLImageElement[] = [];
  let [angle, speed, shown, id, last, held, x] = [0, 0, -1, 0, 0, false, 0];
  let ready = false;

  const draw = (): void => {
    const n = files.length;
    const frame = ((Math.round(angle * n) % n) + n) % n;
    const picture = pictures[frame];
    if (frame === shown || !picture || !to) return;
    shown = frame;
    to.clearRect(0, 0, canvas.width, canvas.height);
    to.drawImage(picture, 0, 0);
  };
  const tick = (now: number): void => {
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    if (!held) { angle += speed * dt; speed *= Math.exp(-dt * 2.4); }
    draw();
    id = held || Math.abs(speed) > 0.02 ? requestAnimationFrame(tick) : 0;
  };
  const run = (): void => { if (!id) { last = performance.now(); id = requestAnimationFrame(tick); } };

  const down = (event: PointerEvent): void => { if (!ready) return; held = true; x = event.clientX; speed = 0; box.setPointerCapture(event.pointerId); run(); };
  const move = (event: PointerEvent): void => {
    if (!held) return;
    const by = (event.clientX - x) / PX_PER_TURN;
    x = event.clientX;
    angle += by;
    speed = speed * 0.7 + by * 60 * 0.3;
  };
  const up = (): void => { held = false; };

  // 24 pictures come only when somebody is looking, and the first turn shows that it can be turned.
  const near = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return;
    near.disconnect();
    void Promise.all(files.map(async (src, i) => { const picture = new Image(); picture.src = src; await picture.decode(); pictures[i] = picture; })).then(() => {
      const [first] = pictures;
      if (!first || !still || !to) return;
      canvas.width = first.naturalWidth;
      canvas.height = first.naturalHeight;
      canvas.setAttribute('aria-hidden', 'true');
      draw();
      still.style.opacity = '0';
      box.append(canvas);
      ready = true;
      speed = 2.42;
      run();
    }, () => undefined);
  }, { threshold: 0.3 });
  near.observe(box);
  box.addEventListener('pointerdown', down);
  box.addEventListener('pointermove', move);
  box.addEventListener('pointerup', up);
  box.addEventListener('pointercancel', up);
  return {
    stop: () => {
      near.disconnect();
      cancelAnimationFrame(id);
      canvas.remove();
      if (still) still.style.opacity = '';
      box.removeEventListener('pointerdown', down);
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', up);
      box.removeEventListener('pointercancel', up);
    },
  };
}
