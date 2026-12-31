/** While the first screen rests: the places of the town and where the guest is, so that „W pobliżu” opens at once in its own colour, over the right place. Draws nothing. */
import { useEffect, useState } from 'react';
import type { LatLng } from '../../api/contract';
import { foretell } from '../../shell/light';
import { lookAround } from '../miasto/near';
import { closestFirst, heartOf, inTown, usePlaces } from './places';

export default function Ahead() {
  const { pins, town } = usePlaces();
  const [me, setMe] = useState<LatLng | null | undefined>();
  useEffect(() => {
    let here = true;
    void lookAround().then((at) => here && setMe(at));
    return () => void (here = false);
  }, []);
  useEffect(() => {
    const first = me !== undefined && pins.length ? closestFirst(pins, me && inTown(me, town) ? me : heartOf(pins))[0] : null;
    foretell('guest.map', first ?? null);
  }, [pins, me, town]);
  return null;
}
