/**
 * The gallery on the page: frames of several sizes on a wall, the last of them cut by the edge. The browser carries them, so the finger
 * can stop them at any moment; behind each frame the photograph moves a little less, and the whole row swings after a quick swipe.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Id } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { feel, Photo, pinPath, TextButton } from '../../kit';
import { pressOf } from '../../kit/press';
import { calm, clamp, move, onDraw, Spring, SPRINGS } from '../../motion';
import { router } from '../../shell/app';
import { isMood, useAlbum, type Shot } from './album';
import { copy } from './copy';
import { Floor, papersFor } from './Floor';
import type { Shown } from './Head';

type Column = 'tall' | 'pair' | 'wide' | 'pin';
type One = Shot & { at: number };

/** No two neighbours alike, and never five photographs on one screen. */
const RHYTHM: readonly Column[] = ['tall', 'pair', 'pin'];
/** What is left over at the end gets a frame of its own. */
function hang(shots: readonly One[]): { kind: Column; shots: One[] }[] {
  const all: { kind: Column; shots: One[] }[] = [];
  for (let i = 0; i < shots.length;) {
    const kind = RHYTHM[all.length % RHYTHM.length]!;
    const some = shots.slice(i, i + (kind === 'pair' ? 2 : 1));
    all.push({ kind: shots.length === 1 || (kind === 'pair' && some.length < 2) ? 'wide' : kind, shots: some });
    i += some.length;
  }
  return all;
}

/** Only so many photographs are in the memory of the phone at once: the nearest ones. The other frames hold their colour. */
const HELD = 4;
/** How far the photograph slides behind its frame, in parts of its width, and how far the nearer frames run ahead, px. */
const DEPTH = 0.09;
const AHEAD = 18;
/** Width of a frame in the shape of the pin, in heights. */
const SLIM = 0.7;
/** Frames hang on the wall: a quick swipe swings them, degrees. */
const SWING = 3.4;
const REST_MS = 90;

export function Frames({ venue }: { venue: Shown }) {
  const album = useAlbum(venue);
  // The first one hangs at the top of the page already.
  const columns = useMemo(() => hang(album.map((shot, at) => ({ ...shot, at })).slice(1)), [album]);
  return columns.length ? <Wall venue={venue} album={album} columns={columns} /> : null;
}

function Wall({ venue, album, columns }: { venue: Shown; album: readonly Shot[]; columns: ReturnType<typeof hang> }) {
  const t = useT(copy);
  const f = useFormat();
  const row = useRef<HTMLUListElement>(null);
  const [swing] = useState(() => new Spring(0, SPRINGS.gum));
  const [held, setHeld] = useState<readonly number[]>([]);

  useEffect(() => {
    const view = row.current;
    if (!view) return;
    let cells: { el: HTMLElement; deep: HTMLElement | null; at: number; mid: number; w: number; near: boolean }[] = [];
    let wide = 390;
    let here = false;
    let last = '';
    const hold = (x: number) => {
      if (!here) return;
      const nearest = [...cells].sort((a, b) => Math.abs(a.mid - x - wide / 2) - Math.abs(b.mid - x - wide / 2)).slice(0, HELD).map(({ at }) => at);
      const key = nearest.toSorted((a, b) => a - b).join();
      if (key === last) return;
      last = key;
      setHeld(nearest);
    };
    const draw = () => {
      const x = view.scrollLeft;
      const still = calm();
      const lean = swing.p.toFixed(3);
      for (const { el, deep, mid, w, near } of cells) {
        const off = (mid - x - wide / 2) / wide;
        // The ones off the screen stand still until the row brings them.
        if (cells.length > HELD && Math.abs(off) > 0.7 + w / wide / 2) continue;
        move(el, still ? '' : `translateX(${(near ? off * AHEAD : 0).toFixed(1)}px) rotate(${lean}deg)`);
        move(deep, still ? '' : `translateX(${(-clamp(off, -1, 1) * DEPTH * w).toFixed(1)}px)`);
      }
    };
    const measure = () => {
      wide = view.clientWidth || 390;
      cells = [...view.querySelectorAll<HTMLElement>('[data-cell]')].map((el) => ({ el, deep: el.querySelector<HTMLElement>('.l-deep'), at: Number(el.dataset.at), w: el.offsetWidth, mid: el.offsetLeft + (el.offsetParent instanceof HTMLElement && el.offsetParent !== view ? el.offsetParent.offsetLeft : 0) + el.offsetWidth / 2, near: el.dataset.cell === 'near' }));
      hold(view.scrollLeft);
      draw();
    };
    let before = { x: view.scrollLeft, at: 0 };
    let rest = 0;
    const scroll = (event: Event) => {
      const x = view.scrollLeft;
      const ms = event.timeStamp - before.at;
      if (ms > 0 && ms < 120) swing.to(clamp(((x - before.x) / ms) * 1.5, -SWING, SWING));
      before = { x, at: event.timeStamp };
      window.clearTimeout(rest);
      rest = window.setTimeout(() => swing.to(0), REST_MS);
      hold(x);
      draw();
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(view);
    // They come in one after another, once. Far below the screen there are only colours, and a page that has rolled past lets the pictures go.
    const seen = new IntersectionObserver((entries) => {
      const now = entries.at(-1);
      if (!now) return;
      here = now.isIntersecting;
      if (here) hold(view.scrollLeft);
      else {
        last = '';
        setHeld([]);
      }
    }, { rootMargin: '60% 0px' });
    const comes = new IntersectionObserver((entries) => {
      if (!entries.some((one) => one.isIntersecting)) return;
      view.dataset.here = '';
      comes.disconnect();
    }, { threshold: 0.15 });
    seen.observe(view);
    comes.observe(view);
    view.addEventListener('scroll', scroll, { passive: true });
    // Everything on the page that moves calls this: only the swing of the row is ours.
    let leans = 0;
    const off = onDraw(() => {
      if (swing.p === leans) return;
      leans = swing.p;
      draw();
    });
    return () => {
      off();
      watch.disconnect();
      seen.disconnect();
      comes.disconnect();
      window.clearTimeout(rest);
      view.removeEventListener('scroll', scroll);
      swing.stop();
    };
  }, [columns, swing]);

  const all = album.length;
  const tall = Math.round(clamp(window.innerHeight * 0.4, 236, 300));
  // Pictures of another place are said at once, also when there is only one among them.
  const drawn = album.find(({ photo }) => photo.source?.kind === 'render')?.photo.source;
  const moods = album.filter(({ photo }) => isMood(photo) && photo.source?.kind !== 'render').length;
  const given = moods ? t(moods === all ? 'illustrativeAll' : 'illustrativeSome') : drawn ? t('rendersAll') : null;
  const show = (at: number, el: HTMLElement, event: Parameters<typeof pressOf>[0]) => router.push('guest.photos', { venueId: venue.id, at }, pressOf(event, el, morphOf(venue.id, at)));
  return (
    <Floor part="photos" edge="wave" paint="full" hue={papersFor(venue).near}>
      <div className="l-wall-head">
        <h2>{t('photos')}<i aria-hidden="true">{f.number(all, 0)}</i></h2>
        <TextButton label={`${t('photos')}: ${t('seeAll')}`} onPress={() => router.push('guest.photos', { venueId: venue.id })}>{t('seeAll')}</TextButton>
      </div>
      <ul ref={row} className="l-frames" style={{ '--tall': `${tall}px`, '--slim': SLIM } as CSSProperties}>
        {columns.map(({ kind, shots }, i) => (
          <li key={shots[0]?.photo.id ?? i} data-kind={kind} style={{ '--n': Math.min(i, 3) } as CSSProperties}>
            {shots.map(({ photo, dish, at }, n) => (
              <span key={photo.id} data-cell={kind === 'pair' && n === 0 ? 'near' : ''} data-at={at} data-held={held.includes(at) || undefined}>
                <button
                  type="button" data-press="" data-morph={morphOf(venue.id, at)} aria-label={[dish ? f.pick(dish) : null, t('photo', { at: at + 1, all })].filter(Boolean).join(', ')}
                  style={{ ...(photo.color && { backgroundColor: photo.color }), ...(kind === 'pin' && { clipPath: `path('${pinPath(tall * SLIM, tall)}')` }) }}
                  onClick={(event) => show(at, event.currentTarget, event)}
                >
                  <span className="l-in" data-share="photo"><span className="l-deep">{held.includes(at) ? <Photo photo={photo} radius={0} style={{ width: '100%', height: '100%' }} /> : null}</span></span>
                  {dish && kind !== 'pin' ? <b className="l-dish-name">{f.pick(dish)}</b> : null}
                </button>
              </span>
            ))}
          </li>
        ))}
        {all > 3 ? (
          <li data-kind="end" style={{ '--n': 3 } as CSSProperties}>
            <button type="button" className="l-wall-end" data-press="" onClick={() => { feel('dotyk'); router.push('guest.photos', { venueId: venue.id }); }}>
              <svg viewBox="0 0 150 216" aria-hidden="true"><path d={pinPath(150, 216)} /></svg>
              <span><b>{f.number(all, 0)}</b>{t('allPhotos', { count: all })}</span>
            </button>
          </li>
        ) : null}
      </ul>
      {given ? <p className="l-given">{given}</p> : null}
    </Floor>
  );
}

/** The frame a photograph belongs to: the same on the page and in the gallery the size of the screen. */
export const morphOf = (venueId: Id, at: number): string => `photo-${venueId}-${at}`;
