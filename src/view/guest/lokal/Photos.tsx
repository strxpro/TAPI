/**
 * The gallery. A photograph grows out of its own frame, the finger goes sideways to the next one, two fingers (or a double
 * tap) look closer, a pull down puts it back. The pull belongs to the shell; while somebody looks closer the reel keeps every finger.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { feel, Photo, pinPath, Screen, Wait } from '../../kit';
import { clamp, move, onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import { router } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { knownVenue } from '../miasto/known';
import { useAlbum, useCaption, type Shot } from './album';
import { Credit } from './Credit';
import { copy } from './copy';
import { Named } from './Named';
import { Trouble } from './parts';
import './lokal.css';

export default function Photos({ params, entryKey }: ScreenProps<'guest.photos'>) {
  const t = useT(copy);
  const venue = useQuery('venues.get', { venueId: params.venueId });
  const known = venue.data ?? knownVenue(params.venueId);
  const photos = useAlbum(known);
  const caption = useCaption();
  const [at, setAt] = useState(params.at ?? 0);
  useLight(entryKey, known);
  const now = clamp(at, 0, Math.max(0, photos.length - 1));
  return (
    <div className="l-room" {...(known && barwa(known))}>
      <Screen ground="full" className="l-gallery" onClose={() => void router.back()} left={<Named venue={known} />}>
        {!known && venue.status === 'error' ? <Trouble error={venue.error} onAgain={venue.refetch} /> : !photos.length ? <Wait blocks={[2]} /> : (
          <>
            <Reel photos={photos} at={now} onAt={setAt} name={known?.name ?? ''} />
            {photos.length > 1 ? <Pips photos={photos} at={now} onAt={setAt} /> : null}
            <div className="l-at">
              <p aria-live="polite">{[photos.length > 1 ? t('photo', { at: now + 1, all: photos.length }) : null, photos[now] ? caption(photos[now]) : null].filter(Boolean).join(', ')}</p>
              <Credit photo={photos[now]?.photo} />
            </div>
          </>
        )}
      </Screen>
    </div>
  );
}

const PIP = pinPath(30);
/** A pin for each photograph, in its own colour: small pictures of them all would fill the memory of the phone. */
function Pips({ photos, at, onAt }: { photos: readonly Shot[]; at: number; onAt(at: number): void }) {
  const t = useT(copy);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const one = row.current?.children[at];
    if (row.current && one instanceof HTMLElement) row.current.scrollTo({ left: one.offsetLeft - (row.current.clientWidth - one.offsetWidth) / 2, behavior: 'smooth' });
  }, [at]);
  return (
    <div ref={row} className="l-pips">
      {photos.map(({ photo }, i) => (
        <button key={photo.id} type="button" data-press="" aria-label={t('photo', { at: i + 1, all: photos.length })} aria-current={i === at || undefined} onClick={() => { feel('przeskok'); onAt(i); }}>
          <i style={{ clipPath: `path('${PIP}')`, ...(photo.color && { backgroundColor: photo.color }) }} />
        </button>
      ))}
    </div>
  );
}

const GAP = 14;
/** This one, the one before and the one after are ready; the rest wait as their colour. */
const BESIDE = 1;
const CLOSEST = 4;
const DOUBLE = { ms: 300, px: 28, zoom: 2.4 } as const;

function Reel({ photos, at, onAt, name }: { photos: readonly Shot[]; at: number; onAt(at: number): void; name: string }) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const slides = useRef<(HTMLDivElement | null)[]>([]);
  const size = useRef({ w: 350, h: 500 });
  const from = useRef(0);
  const now = useRef(at);
  now.current = at;
  const [pos] = useState(() => new Spring(at, SPRINGS.swipe));
  /** How close, and where the middle of the photograph lies then. */
  const [near] = useState(() => ({ z: new Spring(1, SPRINGS.swipe), x: new Spring(0, SPRINGS.swipe), y: new Spring(0, SPRINGS.swipe) }));
  const [close, setClose] = useState(false);
  const closeNow = useRef(false);

  useEffect(() => {
    const draw = () => slides.current.forEach((slide, i) => {
      if (!slide) return;
      const off = i - pos.p;
      const here = i === now.current;
      const seen = Math.abs(off) < 1.3;
      slide.style.visibility = seen ? '' : 'hidden';
      if (seen) move(slide, `translate(${(off * (size.current.w + GAP) + (here ? near.x.p : 0)).toFixed(1)}px,${(here ? near.y.p : 0).toFixed(1)}px) scale(${(here ? near.z.p : 1).toFixed(4)})`);
      slide.style.zIndex = here ? '1' : '';
    });
    const measure = () => {
      if (box.current) size.current = { w: box.current.clientWidth || 350, h: box.current.clientHeight || 500 };
      draw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (box.current) watch.observe(box.current);
    const off = onDraw(draw);
    return () => {
      off();
      watch.disconnect();
      for (const spring of [pos, near.x, near.y, near.z]) spring.stop();
    };
  }, [pos, near]);

  const look = (z: number, x = 0, y = 0) => {
    const { w, h } = size.current;
    const to = clamp(z, 1, CLOSEST);
    near.z.to(to);
    near.x.to(clamp(x, (-w * (to - 1)) / 2, (w * (to - 1)) / 2));
    near.y.to(clamp(y, (-h * (to - 1)) / 2, (h * (to - 1)) / 2));
    closeNow.current = to > 1.02;
    setClose(closeNow.current);
  };
  // Another photograph was chosen, here or in the row of small ones.
  useEffect(() => {
    if (closeNow.current) look(1);
    pos.tune(SPRINGS.swipe).to(at);
  }, [at, pos]);
  const go = (next: number, v = 0) => {
    const to = clamp(next, 0, photos.length - 1);
    if (to !== at) feel('klocek');
    pos.tune(SPRINGS.swipe).to(to, v);
    if (to !== at) onAt(to);
  };
  const drag = useDrag({
    axis: 'x',
    onStart: ({ dx }) => {
      if (photos.length < 2 || closeNow.current || fingers.current.size > 1) return false;
      from.current = pos.p + dx / size.current.w;
      return true;
    },
    onMove: ({ dx }) => {
      const to = from.current - dx / size.current.w;
      const last = photos.length - 1;
      pos.set(to < 0 ? rubber(to, 0.3) : to > last ? last + rubber(to - last, 0.3) : to);
    },
    onEnd: ({ vx }) => {
      const v = -vx / size.current.w;
      const next = Math.min(at + 1, Math.max(at - 1, Math.round(pos.p + v * 0.18)));
      if (next < 0 || next > photos.length - 1) feel('opor');
      go(next, v);
    },
  });

  /** Two fingers, and one finger while the photograph is close. */
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const grip = useRef<{ x: number; y: number; far: number; z: number; px: number; py: number } | null>(null);
  const tapped = useRef({ at: 0, x: 0, y: 0 });
  const middle = () => {
    const [a, b] = [...fingers.current.values()];
    const rect = box.current?.getBoundingClientRect();
    if (!a || !rect) return null;
    const other = b ?? a;
    return { x: (a.x + other.x) / 2 - rect.x - rect.width / 2, y: (a.y + other.y) / 2 - rect.y - rect.height / 2, far: b ? Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) : 0 };
  };
  const hold = () => {
    const mid = middle();
    grip.current = mid && (fingers.current.size > 1 || closeNow.current) ? { ...mid, z: near.z.p, px: near.x.p, py: near.y.p } : null;
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.current.size > 1) {
      closeNow.current = true;
      setClose(true);
      pos.tune(SPRINGS.swipe).to(at);
    }
    hold();
    if (!closeNow.current) drag.onPointerDown(event);
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const track = (event: globalThis.PointerEvent) => {
      if (!fingers.current.has(event.pointerId)) return;
      fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const start = grip.current;
      const mid = middle();
      if (!start || !mid) return;
      const z = start.far && mid.far ? clamp((start.z * mid.far) / start.far, 0.8, CLOSEST * 1.15) : start.z;
      // The point between the fingers stays between them.
      near.z.set(z);
      near.x.set(mid.x - ((start.x - start.px) * z) / start.z);
      near.y.set(mid.y - ((start.y - start.py) * z) / start.z);
    };
    const up = (event: globalThis.PointerEvent) => {
      const start = fingers.current.get(event.pointerId);
      if (!start) return;
      const only = fingers.current.size === 1;
      fingers.current.delete(event.pointerId);
      if (grip.current) {
        if (fingers.current.size) hold();
        else look(near.z.p, near.x.p, near.y.p);
      }
      if (!only || event.type === 'pointercancel') return;
      const last = tapped.current;
      const twice = event.timeStamp - last.at < DOUBLE.ms && Math.hypot(event.clientX - last.x, event.clientY - last.y) < DOUBLE.px;
      tapped.current = { at: twice ? 0 : event.timeStamp, x: event.clientX, y: event.clientY };
      if (!twice) return;
      feel('przeskok');
      if (near.z.p > 1.2) return look(1);
      const rect = el.getBoundingClientRect();
      look(DOUBLE.zoom, -(event.clientX - rect.x - rect.width / 2) * (DOUBLE.zoom - 1), -(event.clientY - rect.y - rect.height / 2) * (DOUBLE.zoom - 1));
    };
    // The browser must not take the second finger for itself.
    const keep = (event: TouchEvent) => {
      if (event.cancelable && (event.touches.length > 1 || closeNow.current)) event.preventDefault();
    };
    window.addEventListener('pointermove', track);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('touchmove', keep, { passive: false });
    return () => {
      window.removeEventListener('pointermove', track);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('touchmove', keep);
    };
  }, [near]);

  const keys = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') go(at + 1);
    if (event.key === 'ArrowLeft') go(at - 1);
    if (event.key === '+') look(near.z.p + 1);
    if (event.key === '-') look(near.z.p - 1);
  };
  return (
    <div
      ref={box} className="l-reel" tabIndex={0} role="group" aria-roledescription="carousel" aria-label={t('photosOf', { name })} data-close={close || undefined} {...(close && { 'data-own-drag': '' })}
      onPointerDown={down} onKeyDown={keys} style={drag.style}
    >
      {photos.map(({ photo }, i) => (
        <div key={photo.id} ref={(el) => { slides.current[i] = el; }} data-held={Math.abs(i - at) <= BESIDE || undefined} aria-hidden={i !== at}>
          <span {...(i === at && { 'data-share': 'photo' })} style={{ aspectRatio: String(photo.width / photo.height), ...(photo.color && { backgroundColor: photo.color }) }}>{Math.abs(i - at) <= BESIDE ? <Photo photo={photo} alt={t('photo', { at: i + 1, all: photos.length })} radius={0} style={{ width: '100%', height: '100%' }} /> : null}</span>
        </div>
      ))}
    </div>
  );
}
