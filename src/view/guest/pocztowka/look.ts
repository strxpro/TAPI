/** The colours and the shapes that the card on the screen and the picture of it have in common. */
import type { VenueRef } from '../../api/contract';
import { pinPath, type Box } from '../../kit/okno/shape';
import { hueFor, tones, type Tones } from '../../theme';
import type { Day } from './day';

/** The hue of the ice. Paper of the same colour would swallow the window. */
const ICE = 235;
const apart = (a: number, b: number): number => Math.min(Math.abs(a - b) % 360, 360 - (Math.abs(a - b) % 360));
/** The place that gives the card its colour: of all the places of the day the one furthest from the colour of ice. */
export const faceOf = ({ stops }: Pick<Day, 'stops'>): VenueRef => stops.map(({ venue }) => venue).reduce((best, one) => (apart(hueFor(one), ICE) > apart(hueFor(best), ICE) ? one : best));
/** The card is printed: always the light tones, by night too. */
export const paperOf = (venue: VenueRef): Tones => tones(hueFor(venue), 'light');
/** The round price is a drop of another paint: raspberry, on raspberry paper a sunny one. */
export const sealHue = (venue: VenueRef): number => (apart(hueFor(venue), 355) < 45 ? 91 : 355);
export const RIM = 0.013;
/** The paper is thick: this much of its edge is seen inside of the window, in widths of the card. */
export const DEPTH = { x: 0.012, y: 0.02 } as const;

/** Everything in the window but the window moved by `dx`, `dy`: the edge of the paper, `evenodd`. */
export const wallPath = ({ w, h }: Pick<Box, 'w' | 'h'>, dx: number, dy: number): string => `M-60 -60H${w + 60}V${h + 60}H-60Z${pinPath(w, h, dx, dy)}`;

/** Serrated edge of the round price, twelve teeth. */
export function sealPath(d: number): string {
  const [r, teeth] = [d / 2, 14];
  let path = '';
  for (let i = 0; i <= teeth * 2; i++) {
    const at = (i * Math.PI) / teeth;
    const far = i % 2 ? r * 0.93 : r;
    path += `${i ? 'L' : 'M'}${(r + Math.cos(at) * far).toFixed(2)} ${(r + Math.sin(at) * far).toFixed(2)}`;
  }
  return `${path}Z`;
}
