/**
 * Another world: the ball grows from the touched point until nothing else can be seen, the ground of the new
 * world follows right behind it. The new world is built while everything is covered, so its first render
 * costs no frame that anybody can see.
 */
import { useLayoutEffect, useRef } from 'react';
import { feel } from '../feel/feel';
import { calm, onDraw, Spring, SPRINGS } from '../motion/spring';
import { look } from '../theme';
import type { World } from './routes';
import type { Point } from './router';

export interface FloodOrder {
  id: number;
  world: World;
  /** `null`: from the ball of the bottom bar. */
  origin: Point | null;
}
interface Props {
  order: FloodOrder | null;
  /** Nothing of the old world is visible any more. */
  onCovered: (id: number) => void;
}

const BALL = 96;
/** The ground sets off when the ball has come this far. */
const FOLLOWS = 0.32;

export function Flood({ order, onCovered }: Props) {
  const room = useRef<HTMLDivElement>(null);
  const covered = useRef(onCovered);
  covered.current = onCovered;

  useLayoutEffect(() => {
    const host = room.current;
    if (!host || !order) return;
    if (calm()) {
      covered.current(order.id);
      return;
    }
    const { width, height, left, top } = host.getBoundingClientRect();
    const x = order.origin ? order.origin.x - left : width / 2;
    const y = order.origin ? order.origin.y - top : height - BALL;
    const reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 8;
    const disc = (tone: string) => {
      const element = document.createElement('i');
      element.className = 'flood-disc';
      Object.assign(element.dataset, tone === 'action' ? { tone } : { world: order.world, theme: look() });
      Object.assign(element.style, { width: `${reach * 2}px`, height: `${reach * 2}px`, left: `${x - reach}px`, top: `${y - reach}px` });
      return element;
    };
    const ball = disc('action');
    const ground = disc('ground');
    const first = BALL / 2 / reach;
    const a = new Spring(first * 0.5, SPRINGS.flood).to(1.06);
    const b = new Spring(0, SPRINGS.flood);
    let done = false;
    host.replaceChildren(ball, ground);
    feel('swiat');
    const paint = () => {
      if (a.p > FOLLOWS && b.t === 0) b.to(1.06);
      ball.style.transform = `scale(${a.p})`;
      ground.style.transform = `scale(${b.p})`;
      if (!done && b.p >= 1) {
        done = true;
        covered.current(order.id);
        // One frame for React to draw the new world on the same ground, then the discs are not needed.
        requestAnimationFrame(() => host.replaceChildren());
      }
    };
    paint();
    const stop = onDraw(paint);
    return () => {
      stop();
      a.stop();
      b.stop();
      host.replaceChildren();
    };
  }, [order]);
  return <div ref={room} className="flood" aria-hidden="true" />;
}
