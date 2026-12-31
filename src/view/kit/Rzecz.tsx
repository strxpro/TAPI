import type { VenueKind } from '../api/contract';
import type { Barwa } from '../theme/tokens';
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
}

/** The thing of a place: cut out of its photograph; the photograph in a pin when nothing has been cut; a drawing when there is no photograph. */
export function Rzecz({ picture, kind = 'other', hue, size, turn }: RzeczProps) {
  const cut = cutOf(picture);
  if (cut || !picture || !refOf(picture)) return <Wycinek cut={cut} kind={kind} size={size} {...(hue !== undefined && { hue })} {...(turn !== undefined && { turn })} />;
  const w = size / PIN;
  return (
    <span className="rzecz-pin" aria-hidden="true" style={{ width: w, height: size, clipPath: `path('${pinPath(w)}')`, ...(turn !== undefined && { rotate: `${turn}deg` }) }}>
      <Photo photo={picture} />
    </span>
  );
}
