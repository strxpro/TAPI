import type { VenueKind } from '../api/contract';
import { barwa, type Barwa } from '../theme/tokens';
import { Photo } from './Photo';
import { cutOf, refOf, type Picture } from './okno/picture';
import { PIN, pinPath } from './okno/shape';
import { Wycinek } from './okno/Wycinek';

export interface RzeczProps {
  /** A photograph, with a cut-out thing or without, or nothing yet. */
  picture?: Picture;
  /** Says which drawing stands here when there is no photograph. */
  kind?: VenueKind;
  hue?: Barwa;
  /** The longer side, px. */
  size: number;
  turn?: number;
  /** On a white ground: a drawing stands in a pin of its colour, so it is not white on white. */
  field?: boolean;
}

/** The thing of a place: cut out of its photograph; the photograph in a pin when nothing has been cut; a drawing when there is no photograph. */
export function Rzecz({ picture, kind = 'other', hue, size, turn, field = false }: RzeczProps) {
  const cut = cutOf(picture);
  const w = size / PIN;
  if (field && !cut && !refOf(picture)) return (
    <span className="rzecz-pin" data-drawn="" aria-hidden="true" {...(hue !== undefined && barwa(hue))} style={{ width: w, height: size, clipPath: `path('${pinPath(w)}')` }}>
      <Wycinek cut={null} kind={kind} size={size * 0.66} />
    </span>
  );
  if (cut || !picture || !refOf(picture)) return <Wycinek cut={cut} kind={kind} size={size} {...(hue !== undefined && { hue })} {...(turn !== undefined && { turn })} />;
  return (
    <span className="rzecz-pin" aria-hidden="true" style={{ width: w, height: size, clipPath: `path('${pinPath(w)}')`, ...(turn !== undefined && { rotate: `${turn}deg` }) }}>
      <Photo photo={picture} />
    </span>
  );
}
