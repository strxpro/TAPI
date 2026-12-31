import { PIN } from '../../kit';

/** A pane of ice broken by a touch: where each splinter lies and which way it goes. In hundredths of the width of the pin. */
export interface Splinter {
  points: string;
  /** Away from the place that was hit. */
  x: number;
  y: number;
  /** 0–1: how much of the picture shows through. */
  clear: number;
}
export const HIT = { x: 57, y: 45 } as const;
/** Never the same distance between two cracks: glass does not break into slices of a cake. */
const CRACKS = [8, 47, 101, 134, 183, 229, 268, 318] as const;
const RING = [24, 17, 27, 20, 25, 18, 28, 19] as const;
const FAR = 110;

const at = (degrees: number, far: number): string => {
  const a = (degrees * Math.PI) / 180;
  return `${(HIT.x + Math.cos(a) * far).toFixed(1)},${(HIT.y + Math.sin(a) * far).toFixed(1)}`;
};

export const SPLINTERS: readonly Splinter[] = CRACKS.flatMap((from, i) => {
  const next = (i + 1) % CRACKS.length;
  const to = CRACKS[next]! + (next ? 0 : 360);
  const middle = (((from + to) / 2) * Math.PI) / 180;
  const way = (far: number) => ({ x: Number((Math.cos(middle) * far).toFixed(2)), y: Number((Math.sin(middle) * far).toFixed(2)) });
  const outer: Splinter = { points: [at(from, RING[i]!), at(from, FAR), at((from + to) / 2, FAR * 1.2), at(to, FAR), at(to, RING[next]!)].join(' '), ...way(1), clear: 0.12 + (i % 3) * 0.1 };
  // Every other small one near the middle has already fallen out.
  return i % 2 ? [outer] : [outer, { points: [`${HIT.x},${HIT.y}`, at(from, RING[i]!), at(to, RING[next]!)].join(' '), ...way(1.7), clear: 0.3 }];
});
export const ICE_BOX = `0 0 100 ${(100 * PIN).toFixed(2)}`;
