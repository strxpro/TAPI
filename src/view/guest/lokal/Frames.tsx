import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useFormat, useT } from '../../i18n/core';
import { feel, Photo, pinPath, TextButton } from '../../kit';
import { pressOf } from '../../kit/press';
import { calm, clamp, onDraw, Spring, SPRINGS } from '../../motion';
import { router } from '../../shell/app';
import { isMood, useAlbum, type Shot } from './album';
import type { Shown } from './Head';
import { copy } from './copy';

type Column = 'tall' | 'pair' | 'wide' | 'pin';
type One = Shot & { at: number };

/** Different frames beside one another, never the same two in a row. What is left over at the end gets a frame of its own. */
function hang(shots: readonly One[]): { kind: Column; shots: One[] }[] {
  const rhythm: readonly Column[] = ['tall', 'pair', 'pin', 'pair'];
  const all: { kind: Column; shots: One[] }[] = [];
  for (let i = 0; i < shots.length;) {
    const kind = rhythm[all.length % rhythm.length] ?? 'tall';
    const some = shots.slice(i, i + (kind === 'pair' ? 2 : 1));
    all.push({ kind: shots.length === 1 || (kind === 'pair' && some.length < 2) ? 'wide' : kind, shots: some });
    i += some.length;
  }
  return all;
}

/** How far the photograph slides behind its frame, in parts of its width, and how far the nearer frames run ahead, px. */
const DEPTH = 0.09;
const AHEAD = 18;
/** Width of a frame in the shape of the pin, in heights. */
const SLIM = 0.7;
/** Frames hang on the wall: a quick swipe swings them, degrees. */
const SWING = 3.4;

/**
 * The gallery on the page: frames of several sizes, the last of them cut by the edge. The browser carries them, so the finger can
 * stop them at any moment; behind each frame the photograph moves a little less, and the whole row swings after a quick swipe.
 */
export function Frames({ venue }: { venue: Shown }) {
  const t = useT(copy);
  const f = useFormat();
  const album = useAlbum(venue);
  const row = useRef<HTMLDivElement>(null);
  const [swing] = useState(() => new Spring(0, SPRINGS.gum));
  // The first one hangs at the top of the page already.
  const columns = useMemo(() => hang(album.map((shot, at) => ({ ...shot, at })).slice(1)), [album]);
  const some = columns.length > 0;

  useEffect(() => {
    const view = row.current;
    if (!view || !some) return;
    let cells: { el: HTMLElement; photo: HTMLElement | null; mid: number; w: number; near: boolean }[] = [];
    let wide = 390;
    const draw = () => {
      const x = view.scrollLeft;
      const lean = swing.p.toFixed(3);
      for (const { el, photo, mid, w, near } of cells) {
        const off = (mid - x - wide / 2) / wide;
        if (Math.abs(off) > 1.4) continue;
        el.style.transform = calm() ? '' : `translateX(${(near ? off * AHEAD : 0).toFixed(1)}px) rotate(${lean}deg)`;
        if (photo) photo.style.transform = calm() ? '' : `translateX(${(-clamp(off, -1, 1) * DEPTH * w).toFixed(1)}px)`;
      }
    };
    const measure = () => {
      wide = view.clientWidth || 390;
      cells = [...view.querySelectorAll<HTMLElement>('[data-cell]')].map((el) => ({ el, photo: el.querySelector<HTMLElement>('.k-photo'), w: el.offsetWidth, mid: el.offsetLeft + (el.offsetParent instanceof HTMLElement && el.offsetParent !== view ? el.offsetParent.offsetLeft : 0) + el.offsetWidth / 2, near: el.dataset.cell === 'near' }));
      draw();
    };
    let before = { x: view.scrollLeft, at: 0 };
    let rest = 0;
    const move = (event: Event) => {
      const x = view.scrollLeft;
      const ms = event.timeStamp - before.at;
      if (ms > 0 && ms < 120) swing.to(clamp(((x - before.x) / ms) * 1.5, -SWING, SWING));
      before = { x, at: event.timeStamp };
      window.clearTimeout(rest);
      rest = window.setTimeout(() => swing.to(0), 70);
      draw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(view);
    // They come in one after another, once, when the row is first on the screen.
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((one) => one.isIntersecting)) return;
      view.dataset.here = '';
      seen.disconnect();
    }, { threshold: 0.15 });
    seen.observe(view);
    view.addEventListener('scroll', move, { passive: true });
    const off = onDraw(draw);
    return () => {
      off();
      watch.disconnect();
      seen.disconnect();
      window.clearTimeout(rest);
      view.removeEventListener('scroll', move);
      swing.stop();
    };
  }, [columns, some, swing]);

  if (!some) return null;
  const all = album.length;
  const tall = Math.round(clamp(window.innerHeight * 0.4, 236, 300));
  // Pictures of another place are said at once, also when there is only one among them.
  const drawn = album.find(({ photo }) => photo.source?.kind === 'render')?.photo.source;
  const moods = album.filter(({ photo }) => isMood(photo) && photo.source?.kind !== 'render').length;
  const given = moods ? t(moods === all ? 'illustrativeAll' : 'illustrativeSome') : drawn ? t('rendersAll') : null;
  return (
    <section className="l-part l-wall" data-part="photos" style={{ '--tall': `${tall}px`, '--slim': SLIM } as CSSProperties}>
      <div className="l-wall-head">
        <h2>{t('photos')}<i aria-hidden="true">{f.number(all, 0)}</i></h2>
        <TextButton label={`${t('photos')}: ${t('seeAll')}`} onPress={() => router.push('guest.photos', { venueId: venue.id })}>{t('seeAll')}</TextButton>
      </div>
      <div ref={row} className="l-frames" role="list">
        {columns.map(({ kind, shots }, i) => (
          <div key={shots[0]?.photo.id ?? i} data-kind={kind} style={{ '--n': i } as CSSProperties}>
            {shots.map(({ photo, dish, at }, n) => (
              <span key={photo.id} role="listitem" data-cell={kind === 'pair' && n === 0 ? 'near' : ''}>
                <button
                  type="button" data-press="" data-morph={`photo-${venue.id}-${at}`} aria-label={[dish ? f.pick(dish) : null, t('photo', { at: at + 1, all })].filter(Boolean).join(', ')}
                  {...(kind === 'pin' && { style: { clipPath: `path('${pinPath(tall * SLIM, tall)}')` } })}
                  onClick={(event) => router.push('guest.photos', { venueId: venue.id, at }, pressOf(event, event.currentTarget, `photo-${venue.id}-${at}`))}
                >
                  <span className="l-deep" data-share="photo"><Photo photo={photo} radius={0} style={{ width: '100%', height: '100%' }} /></span>
                  {dish && kind !== 'pin' ? <b className="l-dish-name">{f.pick(dish)}</b> : null}
                </button>
              </span>
            ))}
          </div>
        ))}
        {all > 3 ? (
          <div data-kind="end" style={{ '--n': columns.length } as CSSProperties}>
            <button type="button" className="l-wall-end" data-press="" onClick={() => { feel('dotyk'); router.push('guest.photos', { venueId: venue.id }); }}>
              <svg viewBox="0 0 150 216" aria-hidden="true"><path d={pinPath(150, 216)} /></svg>
              <span><b>{f.number(all, 0)}</b>{t('allPhotos', { count: all })}</span>
            </button>
          </div>
        ) : null}
      </div>
      {given ? <p className="l-given">{given}</p> : null}
    </section>
  );
}
