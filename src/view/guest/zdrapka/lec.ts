/** Points fly out of the card and into the face in the corner, where they are kept. */
import { feel } from '../../kit';
import { calm } from '../../motion/spring';
import { pinPath } from '../../kit/okno/shape';
import { barwa } from '../../theme';

const MANY = 7;
const FLIES = 640;
const GAP = 55;
const SIZE = 20;

/** Where the points live on this screen: what it marks itself, or the face in the corner. `null` when it is not on the glass. */
function home(near: Element): DOMRect | null {
  const screen = near.closest('[data-screen]') ?? document;
  const there = screen.querySelector('[data-punkty]') ?? document.querySelector('.corner:not([hidden]) .ava-face');
  const rect = there?.getBoundingClientRect();
  return rect && rect.width && rect.bottom > 0 && rect.right > 0 && rect.left < innerWidth ? rect : null;
}

/** `onLand`: the first one has come. Returns the way to stop it. */
export function fly(from: Element, onLand: () => void): () => void {
  const to = home(from);
  if (!to || calm()) {
    onLand();
    return () => {};
  }
  const start = from.getBoundingClientRect();
  const [x0, y0] = [start.x + start.width / 2, start.y + start.height / 2];
  const [x1, y1] = [to.x + to.width / 2, to.y + to.height / 2];
  const sky = document.createElement('div');
  sky.className = 'zd-sky';
  sky.setAttribute('aria-hidden', 'true');
  for (const [name, value] of Object.entries(barwa('guest'))) sky.setAttribute(name, String(value));
  let landed = false;
  for (let i = 0; i < MANY; i++) {
    const coin = document.createElement('i');
    coin.style.clipPath = `path('${pinPath(SIZE)}')`;
    sky.append(coin);
    // First a little burst aside, then all the same way home.
    const [bx, by] = [x0 + Math.cos(i * 2.4) * start.width * 0.42, y0 + Math.sin(i * 2.4) * start.width * 0.34];
    const at = (x: number, y: number, scale: number) => `translate3d(${(x - SIZE / 2).toFixed(1)}px,${(y - SIZE / 2).toFixed(1)}px,0) scale(${scale})`;
    const trip = coin.animate(
      [
        { transform: at(x0, y0, 0.2), opacity: 0, easing: 'cubic-bezier(.2,.8,.4,1)' },
        { transform: at(bx, by, 1.15), opacity: 1, offset: 0.34, easing: 'cubic-bezier(.55,0,.75,.4)' },
        { transform: at(x1, y1, 0.5), opacity: 1 },
      ],
      { duration: FLIES, delay: i * GAP, fill: 'both' },
    );
    trip.onfinish = () => {
      coin.remove();
      if (landed) return;
      landed = true;
      feel('punkty');
      onLand();
    };
  }
  document.body.append(sky);
  const over = setTimeout(() => sky.remove(), FLIES + MANY * GAP + 400);
  return () => {
    clearTimeout(over);
    sky.remove();
  };
}
