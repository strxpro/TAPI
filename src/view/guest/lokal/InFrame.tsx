/** A photograph inside its frame, in a box that says how big it is. What is cut out of it may only peep over the edge: the name stands above. */
import { useLayoutEffect, useRef, useState } from 'react';
import type { Photo, VenueKind } from '../../api/contract';
import { Okno } from '../../kit';
import { cutOf, focalOf } from '../../kit/okno/picture';
import { cutSpot, photoSpot } from '../../kit/okno/place';

const OPEN = 0.93;
/** In widths of the frame. */
const PEEP = 0.1;

/** How far the thing comes out above a frame of this size. */
function above(photo: Photo, w: number, h: number): number {
  const cut = cutOf(photo);
  if (!cut) return 0;
  const box = { x: 0, y: 0, w, h };
  const scene = { ratio: photo.width / photo.height, focal: focalOf(photo), cut: { ...cut, ratio: cut.width / cut.height } };
  return -cutSpot(box, scene, photoSpot(box, scene, OPEN), OPEN).y / w;
}

export function InFrame({ photo, kind, alive, corner = 36 }: { photo: Photo | null; kind?: VenueKind; alive?: boolean; corner?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const [inside, setInside] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !photo) return setInside(false);
    const look = () => el.clientWidth && setInside(above(photo, el.clientWidth, el.clientHeight) > PEEP);
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, [photo]);
  return <span ref={box} className="l-inframe"><Okno photo={photo} open={OPEN} corner={corner} calmAt="none" {...(kind && { kind })} {...(alive && { alive })} {...(inside && { cut: null })} /></span>;
}
