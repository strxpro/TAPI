import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useCopy } from '../kopia';
import { useAddress } from '../okno/picture';
import { letterSign, loadSigns, plateFor, sampleSign, type OfPlace } from './znak';

export interface ZnakLokaluProps {
  /** Any place from the data: `VenueRef`, `VenueCard`, `ContactCard`. Without a logo its first letter is drawn. */
  venue: OfPlace;
  /** Side in px, 24–96. The shape is the same at every size. */
  size?: number;
  /** A white rim, for a sign that lies on a photograph or on the edge of a window. */
  rim?: boolean;
  /** Said by a screen reader when the name of the place is not written beside it. */
  alt?: string;
  className?: string;
  style?: CSSProperties;
}

/** The sign of a place: its own logo, or its first letter in its colour. One shape and one size everywhere. */
export function ZnakLokalu({ venue, size = 40, rim = false, alt, className, style }: ZnakLokaluProps) {
  const { logo } = venue;
  const sample = sampleSign(logo);
  const [, again] = useState(false);
  useEffect(() => {
    if (sample !== undefined) return;
    let here = true;
    void loadSigns().then(() => here && again(true), () => undefined);
    return () => {
      here = false;
    };
  }, [sample]);
  const { url, gone } = useAddress(sample === null && logo ? logo.ref : null);
  const [broken, setBroken] = useState<string | null>(null);
  const src = useCopy(url, { w: size, h: size, clear: true });
  const picture = sample === null && !!logo && !gone && broken !== url;
  const sign = sample ?? (picture ? null : sample === undefined ? undefined : letterSign(venue));
  return (
    <span
      className={`znak ${className ?? ''}`}
      data-rim={rim || undefined}
      data-own={picture || undefined}
      {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      style={{ '--znak': `${size}px`, ...sign?.paints, ...(!sign && logo && { '--plate': plateFor(logo.color) }), ...style } as CSSProperties}
    >
      {sign ? <svg viewBox="0 0 96 96" dangerouslySetInnerHTML={{ __html: sign.inside }} /> : null}
      {picture && url && src ? <img src={src} alt="" draggable={false} decoding="async" onError={() => setBroken(url)} /> : null}
    </span>
  );
}

export interface PodpisLokaluProps {
  venue: OfPlace;
  /** One quiet line under the name: what it is and until when. */
  note?: ReactNode;
  /** Side of the sign in px. The letters follow it. */
  size?: number;
  /** On a photograph or half over the edge of a window: a white plate under it, and its corner fits the corner of the sign. */
  plate?: boolean;
  /** The name is a heading of its part of the screen. */
  as?: 'b' | 'h2' | 'h3';
  /** At the end of the row: hours, a distance, a mark. */
  end?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** The sign and the name of a place, always together. It belongs beside every photograph of the place. */
export function PodpisLokalu({ venue, note, size = 40, plate = false, as: Tag = 'b', end, className, style }: PodpisLokaluProps) {
  return (
    <span className={`podpis ${className ?? ''}`} data-plate={plate || undefined} style={{ '--znak': `${size}px`, ...style } as CSSProperties}>
      <ZnakLokalu venue={venue} size={size} />
      <span className="podpis-main">
        <Tag className="podpis-name">{venue.name}</Tag>
        {note ? <span className="podpis-note">{note}</span> : null}
      </span>
      {end ? <span className="podpis-end">{end}</span> : null}
    </span>
  );
}
