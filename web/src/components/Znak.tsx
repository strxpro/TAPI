import Image from 'next/image';
import type { CSSProperties } from 'react';
import '@tapi/kit/znak/loga';
import { letterSign, plateFor, sampleSign, type OfPlace } from '@tapi/kit/znak/znak';
import { photoSource } from '@/lib/media';
import o from '@/styles/okno.module.css';

/** The sign of a place as in the app: its logo, or the first letter of its name on a pin of its colour. */
export function Znak({ venue, size = 40 }: { venue: OfPlace; size?: number }) {
  const sample = sampleSign(venue.logo);
  const source = sample ? null : photoSource(venue.logo ?? null);
  const sign = sample ?? (source ? null : letterSign(venue));
  const style = { '--znak': `${size}px`, ...sign?.paints, ...(source && venue.logo && { '--plate': plateFor(venue.logo.color) }) } as CSSProperties;
  return (
    <span className={o.znak} style={style} aria-hidden="true">
      {sign && <svg viewBox="0 0 96 96" dangerouslySetInnerHTML={{ __html: sign.inside }} />}
      {source && venue.logo && <Image src={source} width={venue.logo.width} height={venue.logo.height} alt="" sizes={`${size}px`} />}
    </span>
  );
}
