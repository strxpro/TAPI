/** What lies in every ball of „Co lubisz”: a thing cut out of a photograph, or one drawn in the same paper. */
import type { InterestId, VenueKind } from '../../api/contract';
import { Wycinek } from '../../kit';
import type { SampleId } from '../../kit';

type Thing = { cut: readonly [ref: SampleId, width: number, height: number] } | { kind: VenueKind } | { drawn: 'cinema' };
/** In front first, then the ring around it, then the edge: neighbours are never of one colour. */
export const LIKES: readonly { id: InterestId; hue: number; thing: Thing }[] = [
  { id: 'coffee', hue: 92, thing: { cut: ['rzecz-kawa', 420, 299] } },
  { id: 'pizza', hue: 22, thing: { cut: ['wycinek-pizza', 632, 640] } },
  { id: 'live_music', hue: 293, thing: { cut: ['wycinek-trabka', 720, 448] } },
  { id: 'sweets', hue: 355, thing: { cut: ['rzecz-tort', 440, 299] } },
  { id: 'drinks', hue: 62, thing: { cut: ['wycinek-lemoniada', 243, 520] } },
  { id: 'ice_cream', hue: 325, thing: { cut: ['rzecz-lody', 347, 460] } },
  { id: 'vinyl', hue: 203, thing: { cut: ['wycinek-plyta', 640, 639] } },
  { id: 'street_food', hue: 92, thing: { cut: ['rzecz-burger', 362, 400] } },
  { id: 'art', hue: 125, thing: { kind: 'culture' } },
  { id: 'trips', hue: 355, thing: { cut: ['rzecz-rower', 420, 259] } },
  { id: 'dates', hue: 5, thing: { cut: ['wycinek-swieca', 342, 620] } },
  { id: 'books', hue: 262, thing: { cut: ['rzecz-ksiazki', 248, 520] } },
  { id: 'dinner', hue: 37, thing: { cut: ['wycinek-ramen', 760, 607] } },
  { id: 'clubs', hue: 303, thing: { cut: ['rzecz-latarnia', 219, 480] } },
  { id: 'breakfast', hue: 92, thing: { cut: ['wycinek-croissanty', 700, 497] } },
  { id: 'cinema', hue: 22, thing: { drawn: 'cinema' } },
  { id: 'sights', hue: 262, thing: { cut: ['rzecz-mariacki', 253, 520] } },
  { id: 'markets', hue: 125, thing: { cut: ['rzecz-hortensje', 393, 440] } },
  { id: 'beauty', hue: 325, thing: { kind: 'beauty' } },
];

export function Thing({ thing, size, edge = false }: { thing: Thing; size: number; edge?: boolean }) {
  if ('cut' in thing) return <Wycinek cut={{ ref: `sample/${thing.cut[0]}`, width: thing.cut[1], height: thing.cut[2] }} size={size} edge={edge} />;
  if ('kind' in thing) return <Wycinek kind={thing.kind} size={size * 0.9} />;
  return <span className="wycinek" aria-hidden="true" style={{ width: size, height: size }}>{POPCORN}</span>;
}

/** Same rules as `kit/okno/drawings.tsx`: `a` the paint, `b` its dark side, `w` white. */
const POPCORN = (
  <svg className="rysunek" viewBox="0 0 100 100">
    <g className="w"><circle cx="30" cy="30" r="13" /><circle cx="50" cy="21" r="14" /><circle cx="70" cy="30" r="13" /><circle cx="40" cy="38" r="12" /><circle cx="61" cy="38" r="12" /></g>
    <path className="line-b" strokeWidth="2.4" opacity=".4" d="M24 27c4-4 8-4 11 0M45 16c4-3 8-3 11 1M65 27c4-3 8-3 11 1M36 38c3-3 7-3 9 0" />
    <path className="w" d="M18 42h64l-8 52H26z" />
    <path className="b" d="M18 42h11l5 52h-8zM42 42h16l-2 52H44zM71 42h11l-8 52h-8z" />
    <path className="b" d="M66 42h16l-8 52H61z" opacity=".16" />
  </svg>
);
