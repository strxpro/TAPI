/** The row of stories stands on the edge of the first screen: half over the town, half on its own colour. Both sides count with the same numbers. */
import type { City, Room } from './data';

export interface Shelf {
  /** Width of a pin. */
  size: number;
  /** How far the pins stick out over the edge. */
  rise: number;
  /** How much of the next floor is seen under the first screen. */
  peek: number;
  /** From the tip of the big frame to that edge. */
  ground: number;
}
/** A town nobody has joined yet has no stories, and there the photograph keeps the room. */
export const shelfOf = (city: City, { height }: Room): Shelf | null =>
  city.listed || city.session?.flags.stories === false ? null : height > 740 ? { size: 66, rise: 34, peek: 52, ground: 44 } : { size: 54, rise: 28, peek: 43, ground: 36 };
