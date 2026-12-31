/** The first picture of the firm: three places in the city, each looking out of its own window. */
import { useState } from 'react';
import type { VenueKind } from '../../api/contract';
import { feel, Okno } from '../../kit';
import { HUE } from '../dzis/Sun';

const PLACES: readonly [VenueKind, number, 'left' | 'right' | 'middle'][] = [['bar', HUE.coupons, 'left'], ['restaurant', HUE.guests, 'right'], ['cafe', HUE.reviews, 'middle']];

export function Drawing() {
  const [front, setFront] = useState<string | null>(null);
  return (
    <div className="st-places" aria-hidden="true">
      {PLACES.map(([kind, hue, side]) => (
        <span key={kind} data-side={side} data-front={front === kind || undefined} data-press="" onPointerDown={() => (feel('klocek'), setFront(front === kind ? null : kind))}>
          <Okno photo={null} kind={kind} hue={hue} home={({ w, h }) => ({ x: w * 0.06, y: 0, w: w * 0.88, h })} />
        </span>
      ))}
    </div>
  );
}
