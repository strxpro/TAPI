/**
 * The upper edge of the menu as a strip of rubber: everything that pushes it up or presses it down is one round hill,
 * and hills simply add up. Pure numbers, px, no document: `gumEdge.test.ts` holds them.
 */

/** Something round under the edge (`h` > 0) or on it (`h` < 0): its middle, how far it goes, its radius, the soft foot beside it. */
export interface Hill {
  x: number;
  h: number;
  r: number;
  foot: number;
}

/** How far one hill moves the edge at the distance `dx` from its middle. A circle, and a foot that touches both the circle and the line. */
export function hillAt(dx: number, h: number, r: number, foot: number): number {
  const top = Math.abs(h);
  if (top < 0.05) return 0;
  const far = Math.abs(dx);
  const all = r + foot;
  const half = Math.sqrt(Math.max(0, all * all - Math.max(0, all - top) ** 2));
  if (far >= half) return 0;
  const y = far <= (half * r) / all ? top - r + Math.sqrt(Math.max(0, r * r - far * far)) : foot - Math.sqrt(Math.max(0, foot * foot - (half - far) ** 2));
  return h > 0 ? y : -y;
}

const STEP = 3;
const OVER = 4;
/** The whole strip as a path: its edge at 0 (up is less), closed at `bottom`. */
export function edgePath(width: number, bottom: number, hills: readonly Hill[]): string {
  const felt = hills.filter(({ h }) => Math.abs(h) >= 0.05);
  // A little past the glass on three sides: its outline is seen only on the edge.
  let d = `M-${OVER} ${bottom + OVER}V0`;
  let flat = false;
  for (let x = 0; x <= width + STEP - 0.01; x += STEP) {
    const at = Math.min(x, width);
    let up = 0;
    for (const { x: middle, h, r, foot } of felt) up += hillAt(at - middle, h, r, foot);
    const level = Math.abs(up) < 0.02;
    // One line over everything flat is enough.
    if (level && flat && at < width) continue;
    if (flat && !level) d += `L${(at - STEP).toFixed(1)} 0`;
    d += `L${at.toFixed(1)} ${(0 - up).toFixed(2)}`;
    flat = level;
  }
  return `${d}H${width + OVER}V${bottom + OVER}Z`;
}
