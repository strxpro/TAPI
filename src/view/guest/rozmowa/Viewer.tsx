/** A photo of the conversation on the whole glass: sideways to the next one, two fingers or two taps look closer, a pull down puts it back. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Id, TalkPhoto } from '../../api/contract';
import { useMedia } from '../../api';
import { onBack } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { useFullScreen } from '../../shell/bar';
import { calm, clamp, move as place, onDraw, rubber, Spring, SPRINGS } from '../../motion';
import { copy } from './copy';
import { Glyph } from './glyphs';
import { firstName, serverNow, Twarz } from './parts';

const GAP = 16;
const CLOSEST = 4;
const DOUBLE = { ms: 300, px: 28, zoom: 2.4 } as const;
/** So far down and it goes back. */
const DROP = 110;

export function Viewer({ entryKey, photos, start, onClose, onShow, tools }: { /** The screen it lies on: the lower bar steps aside for a photo. */ entryKey: string; /** Oldest first. */ photos: readonly TalkPhoto[]; start: Id; onClose(): void; onShow?(messageId: Id): void; /** What else can be done with the one on the glass. */ tools?(photo: TalkPhoto): ReactNode }) {
  const t = useT(copy);
  const f = useFormat();
  useFullScreen(entryKey);
  const [at, setAt] = useState(() => Math.max(0, photos.findIndex(({ messageId }) => messageId === start)));
  const box = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const slides = useRef<(HTMLDivElement | null)[]>([]);
  const [all] = useState(() => ({ pos: new Spring(at, SPRINGS.swipe), z: new Spring(1, SPRINGS.swipe), x: new Spring(0, SPRINGS.swipe), y: new Spring(0, SPRINGS.swipe) }));
  const now = useRef({ at, onClose, count: photos.length });
  now.current = { at, onClose, count: photos.length };
  const one = photos[at];

  useEffect(() => {
    const before = document.activeElement;
    back.current?.focus({ preventScroll: true });
    if (!calm()) back.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
    const off = onBack(() => now.current.onClose());
    return () => {
      off();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const host = box.current;
    if (!host) return;
    const { pos, x, y, z } = all;
    const draw = () => {
      const width = host.clientWidth || 360;
      const drop = z.p < 1.02 ? Math.max(0, y.p) : 0;
      if (back.current) back.current.style.setProperty('--left', String(clamp(1 - drop / 420, 0.35, 1)));
      slides.current.forEach((slide, i) => {
        if (!slide) return;
        const off = i - pos.p;
        const here = i === now.current.at;
        slide.style.visibility = Math.abs(off) < 1.3 ? '' : 'hidden';
        place(slide, `translate(${(off * (width + GAP) + (here ? x.p : 0)).toFixed(1)}px, ${(here ? y.p : 0).toFixed(1)}px) scale(${(here ? z.p * (1 - drop / 1400) : 1).toFixed(4)})`);
      });
    };
    draw();
    const off = onDraw(draw);
    const watch = new ResizeObserver(draw);
    watch.observe(host);

    const fingers = new Map<number, { x: number; y: number }>();
    let grip: { x: number; y: number; far: number; z: number; px: number; py: number } | null = null;
    let drag: { x: number; y: number; at: number; pos: number; axis: 'x' | 'y' | null; last: { x: number; y: number; at: number }; v: number } | null = null;
    let tapped = { at: 0, x: 0, y: 0 };
    const look = (to: number, toX = 0, toY = 0) => {
      const [w, h, close] = [host.clientWidth, host.clientHeight, clamp(to, 1, CLOSEST)];
      z.to(close);
      x.to(clamp(toX, (-w * (close - 1)) / 2, (w * (close - 1)) / 2));
      y.to(clamp(toY, (-h * (close - 1)) / 2, (h * (close - 1)) / 2));
    };
    const middle = () => {
      const [a, b = a] = [...fingers.values()];
      const rect = host.getBoundingClientRect();
      if (!a || !b) return null;
      return { x: (a.x + b.x) / 2 - rect.x - rect.width / 2, y: (a.y + b.y) / 2 - rect.y - rect.height / 2, far: a === b ? 0 : Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) };
    };
    const hold = () => {
      const mid = middle();
      grip = mid && (fingers.size > 1 || z.p > 1.02) ? { ...mid, z: z.p, px: x.p, py: y.p } : null;
    };
    const go = (to: number, v = 0) => {
      const next = clamp(to, 0, now.current.count - 1);
      if (next !== now.current.at) {
        feel('klocek');
        look(1);
        setAt(next);
      }
      pos.to(next, v);
    };
    const down = (event: globalThis.PointerEvent) => {
      if (event.button !== 0) return;
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      hold();
      drag = fingers.size === 1 && !grip ? { x: event.clientX, y: event.clientY, at: event.timeStamp, pos: pos.p, axis: null, last: { x: event.clientX, y: event.clientY, at: event.timeStamp }, v: 0 } : null;
      if (fingers.size > 1) pos.to(now.current.at);
    };
    const move = (event: globalThis.PointerEvent) => {
      if (!fingers.has(event.pointerId)) return;
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const mid = middle();
      if (grip && mid) {
        const to = grip.far && mid.far ? clamp((grip.z * mid.far) / grip.far, 0.8, CLOSEST * 1.15) : grip.z;
        z.set(to);
        // The point between the fingers stays between them.
        x.set(mid.x - ((grip.x - grip.px) * to) / grip.z);
        y.set(mid.y - ((grip.y - grip.py) * to) / grip.z);
        return;
      }
      if (!drag) return;
      const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
      if (!drag.axis) {
        if (Math.hypot(dx, dy) < 8) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        host.setPointerCapture(event.pointerId);
      }
      const span = Math.max(1, event.timeStamp - drag.last.at);
      drag.v = ((drag.axis === 'x' ? event.clientX - drag.last.x : event.clientY - drag.last.y) / span) * 1000;
      drag.last = { x: event.clientX, y: event.clientY, at: event.timeStamp };
      if (drag.axis === 'y') return y.set(dy > 0 ? dy : rubber(dy, 80));
      const to = drag.pos - dx / (host.clientWidth + GAP);
      const end = now.current.count - 1;
      pos.set(to < 0 ? rubber(to, 0.3) : to > end ? end + rubber(to - end, 0.3) : to);
    };
    const up = (event: globalThis.PointerEvent) => {
      if (!fingers.delete(event.pointerId)) return;
      if (grip) {
        if (fingers.size) hold();
        else {
          look(z.p, x.p, y.p);
          grip = null;
        }
      }
      const own = drag;
      drag = null;
      if (own?.axis === 'y') {
        if (event.type === 'pointerup' && (y.p > DROP || own.v > 900)) return now.current.onClose();
        return y.to(0, own.v);
      }
      if (own?.axis === 'x') {
        const v = -own.v / host.clientWidth;
        const next = clamp(Math.round(pos.p + v * 0.18), now.current.at - 1, now.current.at + 1);
        if (next < 0 || next > now.current.count - 1) feel('kres');
        return go(next, v);
      }
      if (event.type === 'pointercancel' || fingers.size) return;
      const twice = event.timeStamp - tapped.at < DOUBLE.ms && Math.hypot(event.clientX - tapped.x, event.clientY - tapped.y) < DOUBLE.px;
      tapped = { at: twice ? 0 : event.timeStamp, x: event.clientX, y: event.clientY };
      if (!twice) return;
      feel('przeskok');
      if (z.p > 1.2) return look(1);
      const rect = host.getBoundingClientRect();
      look(DOUBLE.zoom, -(event.clientX - rect.x - rect.width / 2) * (DOUBLE.zoom - 1), -(event.clientY - rect.y - rect.height / 2) * (DOUBLE.zoom - 1));
    };
    host.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      off();
      watch.disconnect();
      for (const spring of [pos, x, y, z]) spring.stop();
      host.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [all]);

  // One was taken away: the next one takes its place.
  useEffect(() => {
    if (at > photos.length - 1) setAt(Math.max(0, photos.length - 1));
    all.pos.to(Math.min(at, photos.length - 1));
  }, [photos.length]);
  const step = (by: number) => {
    const next = clamp(at + by, 0, photos.length - 1);
    if (next === at) return void feel('kres');
    feel('klocek');
    all.z.to(1);
    all.x.to(0);
    all.y.to(0);
    setAt(next);
    all.pos.to(next);
  };
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
    } else if (event.key === 'ArrowRight') step(1);
    else if (event.key === 'ArrowLeft') step(-1);
  };
  const quiet = (event: PointerEvent) => event.stopPropagation();
  return (
    <div ref={back} className="t-viewer" role="dialog" aria-modal="true" aria-label={t('photo')} data-own-drag="" tabIndex={-1} onKeyDown={keys}>
      <header onPointerDown={quiet}>
        {one ? <><Twarz who={one.author} size={34} /><span><b>{one.me ? t('you') : firstName(one.author.name || t('someone'))}</b><small>{f.moment(one.at, { now: serverNow() })}</small></span></> : null}
        <button type="button" data-press="" aria-label={t('close')} onClick={() => { feel('dotyk'); onClose(); }}><Icon name="close" size={22} weight={2.3} /></button>
      </header>
      <div ref={box} className="t-reel">
        {photos.map((photo, i) => <div key={photo.messageId} ref={(el) => { slides.current[i] = el; }} aria-hidden={i !== at}>{Math.abs(i - at) < 2 ? <Big photo={photo} /> : null}</div>)}
      </div>
      <footer onPointerDown={quiet}>
        {one?.text ? <p>{one.text}</p> : null}
        <span>
          <small aria-live="polite">{photos.length > 1 ? t('photoAt', { at: at + 1, all: photos.length }) : ''}</small>
          {onShow && one ? <button type="button" data-press="" onClick={() => { feel('dotyk'); onShow(one.messageId); }}><Glyph name="reply" size={18} />{t('showThere')}</button> : null}
          {one ? tools?.(one) : null}
        </span>
      </footer>
    </div>
  );
}

function Big({ photo }: { photo: TalkPhoto }) {
  const t = useT(copy);
  const { url, error } = useMedia(photo.photo.ref);
  return url ? <img src={url} alt={photo.text ?? t('photoFrom', { name: firstName(photo.author.name || t('someone')) })} draggable={false} width={photo.photo.width} height={photo.photo.height} /> : error ? <small>{t('noPhotoLoad')}</small> : null;
}
