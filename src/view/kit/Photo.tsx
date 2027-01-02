import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useMedia } from '../api/hooks';
import type { Photo as PhotoData } from '../api/contract';
import { noteFoto } from './foto';
import { nameOf, noteSize, useCopy } from './kopia';
import { watchSize } from './okno/watch';
import { sampleOf, sampleUrl, type SampleId, type SamplePhoto } from './samples';

export interface PhotoProps {
  /** A photo from the data, or the id of a sample. `null` = there is none: a quiet field in the colour of the block. */
  photo: PhotoData | SampleId | (string & {}) | null | undefined;
  /** What is in it. Without it the picture is decoration. */
  alt?: string;
  shape?: 'fill' | 'round' | 'soft';
  /** px; without it the picture takes the room it is given. */
  size?: number;
  height?: number;
  /** Corner in px: the corner of the card minus the gap between them, at most 20. Default 12 for `soft`. */
  radius?: number;
  grow?: number;
  className?: string;
  style?: CSSProperties;
}

function useSample(sample: SamplePhoto | null): string | null {
  const [found, setFound] = useState<{ sample: SamplePhoto; url: string } | null>(null);
  useEffect(() => {
    if (!sample) return;
    let here = true;
    void sampleUrl(sample).then((url) => here && setFound({ sample, url }));
    return () => {
      here = false;
    };
  }, [sample]);
  return found && found.sample === sample ? found.url : null;
}

/** A photograph on its own colour, cut around the point that matters. */
export function Photo({ photo, alt = '', shape = 'fill', size, height, radius, grow = 1, className, style }: PhotoProps) {
  const ref = typeof photo === 'string' ? photo : (photo?.ref ?? null);
  const sample = ref ? sampleOf(ref) : null;
  const local = useSample(sample);
  const { url: remote, error } = useMedia(sample ? null : ref);
  const [shown, setShown] = useState<string | null>(null);
  const [broken, setBroken] = useState<string | null>(null);
  const url = local ?? remote;
  const root = useRef<HTMLSpanElement>(null);
  const [room, setRoom] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (size !== undefined || !el) return;
    return watchSize(el, (next) => next.w && next.h && setRoom((was) => (was && Math.abs(was.w - next.w) < 1 && Math.abs(was.h - next.h) < 1 ? was : next)));
  }, [size]);
  if (typeof photo === 'object') noteSize(url, photo?.width, photo?.height);
  const src = useCopy(url, size !== undefined ? { w: size, h: size } : room);
  const { x, y } = (typeof photo === 'object' && photo?.focal) || sample?.focal || { x: 0.5, y: 0.5 };
  const color = (typeof photo === 'object' && photo?.color) || sample?.color;
  const gone = !ref || error !== null || (url !== null && broken === url);
  return (
    <span
      ref={root}
      className={`k-photo ${className ?? ''}`}
      data-shape={shape}
      {...(alt ? { role: 'img', 'aria-label': alt } : { 'aria-hidden': true })}
      style={
        {
          '--grow': grow,
          ...(size !== undefined && { flex: 'none', width: size, height: size }),
          ...(height !== undefined && { flex: 'none', height }),
          ...(radius !== undefined && { borderRadius: Math.min(radius, 20) }),
          ...(!gone && color && { backgroundColor: color }),
          ...style,
        } as CSSProperties
      }
    >
      {url && src && !gone ? (
        <img
          src={src}
          data-of={nameOf(url)}
          alt=""
          decoding="async"
          draggable={false}
          data-shown={shown === src || undefined}
          style={{ objectPosition: `${x * 100}% ${y * 100}%` }}
          onLoad={() => {
            setShown(src);
            noteFoto(ref, true);
          }}
          onError={() => {
            setBroken(url);
            noteFoto(ref, false);
          }}
        />
      ) : null}
    </span>
  );
}
