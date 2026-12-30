import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useQuery } from '../../api';
import type { Photo as PhotoData } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel, Photo, Screen, toneFor, Wait } from '../../kit';
import { onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { knownVenue } from '../miasto/known';
import { copy } from './copy';
import { Trouble } from './parts';
import './lokal.css';

export default function Photos({ params }: ScreenProps<'guest.photos'>) {
  const venue = useQuery('venues.get', { venueId: params.venueId });
  const photos = venue.data?.photos.length ? venue.data.photos : venue.data?.cover ? [venue.data.cover] : [];
  const [at, setAt] = useState(params.at ?? 0);
  const frame = { tone: toneFor(params.venueId), onClose: () => void router.back(), left: photos.length > 1 ? `${at + 1}/${photos.length}` : ' ' };
  const cover = knownVenue(params.venueId)?.cover;
  if (venue.status === 'loading') return <Screen {...frame}>{cover ? <Photo photo={cover} grow={1} radius={44} /> : <Wait blocks={[1]} tone="tint" />}</Screen>;
  if (venue.status === 'error') return <Screen {...frame}><Trouble error={venue.error} onAgain={venue.refetch} tone="tint" /></Screen>;
  return <Screen {...frame}><Reel photos={photos} at={Math.min(at, Math.max(0, photos.length - 1))} onAt={setAt} name={venue.data.name} /></Screen>;
}

const GAP = 6;

/** One photograph fills the screen; the finger moves to the next. The pull down that closes belongs to the frame. */
function Reel({ photos, at, onAt, name }: { photos: readonly PhotoData[]; at: number; onAt(at: number): void; name: string }) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const slides = useRef<(HTMLDivElement | null)[]>([]);
  const width = useRef(390);
  const from = useRef(0);
  const [pos] = useState(() => new Spring(at, SPRINGS.tab));
  useEffect(() => {
    const draw = () => slides.current.forEach((slide, i) => {
      if (!slide) return;
      const off = i - pos.p;
      slide.style.visibility = Math.abs(off) < 1.02 ? '' : 'hidden';
      slide.style.transform = `translateX(${(off * (width.current + GAP)).toFixed(1)}px)`;
    });
    const measure = () => {
      width.current = box.current?.clientWidth ?? 390;
      draw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (box.current) watch.observe(box.current);
    const off = onDraw(draw);
    return () => {
      off();
      watch.disconnect();
      pos.stop();
    };
  }, [pos]);
  const go = (next: number, v = 0) => {
    const to = Math.min(photos.length - 1, Math.max(0, next));
    if (to !== at) {
      feel('klocek');
      onAt(to);
    }
    pos.tune(SPRINGS.tab).to(to, v);
  };
  const drag = useDrag({
    axis: 'x',
    onStart: ({ dx }) => {
      if (photos.length < 2) return false;
      from.current = pos.p + dx / width.current;
      return true;
    },
    onMove: ({ dx }) => {
      const to = from.current - dx / width.current;
      const last = photos.length - 1;
      pos.set(to < 0 ? rubber(to, 0.3) : to > last ? last + rubber(to - last, 0.3) : to);
    },
    onEnd: ({ vx }) => {
      const v = -vx / width.current;
      const goal = Math.round(pos.p + v * 0.18);
      const next = Math.min(at + 1, Math.max(at - 1, goal));
      if (next < 0 || next > photos.length - 1) feel('opor');
      go(next, v);
    },
  });
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') go(at + 1);
    if (event.key === 'ArrowLeft') go(at - 1);
  };
  return (
    <div ref={box} className="v-reel" tabIndex={0} role="group" aria-roledescription="carousel" aria-label={t('photosOf', { name })} onPointerDown={drag.onPointerDown} onKeyDown={keys} style={drag.style}>
      {photos.map((photo, i) => (
        <div key={photo.id} ref={(el) => { slides.current[i] = el; }} aria-hidden={i !== at}>
          <Photo photo={photo} alt={t('photo', { at: i + 1, all: photos.length })} radius={44} style={{ width: '100%', height: '100%' }} />
        </div>
      ))}
    </div>
  );
}
