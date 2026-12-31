/** The streets around the door, in a window shaped like the pin. The map is the one kept in the app, drawn once; the way there is one touch away. */
import { useEffect, useRef, useState } from 'react';
import type { VenueDetail } from '../../api/contract';
import { feel, Okno, PIN, pinPath, ZnakLokalu } from '../../kit';
import { watchNear } from '../../kit/okno/watch';
import { GUEST_DARK, GUEST_LIGHT } from '../../map/colors';
import { drawMini } from '../../map/mini';
import { miniOf } from '../../map/minis';
import { useLook } from '../miasto/known';

const WIDE = 212;
const TALL = Math.round(WIDE * PIN * 1.06);
const ZOOM = 16.1;

export function Spot({ venue, label, onPress }: { venue: VenueDetail; label: string; onPress(): void }) {
  const box = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const dark = useLook() === 'dark';
  const { lat, lng } = venue;
  const town = venue.town?.id;
  useEffect(() => {
    const el = box.current;
    if (!el || !town) return;
    let here = true;
    const off = watchNear(el, () => void miniOf(town).then((known) => {
      if (!here || !known || !canvas.current) return;
      drawMini(canvas.current, known.mini, { center: { lat, lng }, zoom: ZOOM, width: WIDE, height: TALL, colors: dark ? GUEST_DARK : GUEST_LIGHT });
      setDrawn(true);
    }));
    return () => {
      here = false;
      off();
    };
  }, [town, lat, lng, dark]);
  return (
    <button ref={box} type="button" className="l-spot" aria-label={label} data-press="" style={{ width: WIDE, height: TALL }} onClick={() => { feel('dotyk'); onPress(); }}>
      <span style={{ clipPath: `path('${pinPath(WIDE, TALL)}')` }}>
        {drawn ? null : <Okno photo={venue.cover} kind={venue.kind} size={WIDE} tall={TALL / WIDE} cut={null} />}
        <canvas ref={canvas} style={{ width: WIDE, height: TALL, opacity: drawn ? 1 : 0 }} />
      </span>
      <ZnakLokalu venue={venue} size={56} rim />
    </button>
  );
}
