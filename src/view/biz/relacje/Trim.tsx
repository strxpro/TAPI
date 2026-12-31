/**
 * The film in the frame of the story, running round the chosen part, and the strip under it. One finger does everything: by the
 * edge it moves the edge, by the middle the whole part, and the picture above shows the very moment under the finger.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { FILM } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { clamp, onTick, useDrag } from '../../motion';
import { copy } from './copy';
import type { HeldFilm, StoryMedia } from './media';

export function FilmLook({ film, video, still }: { film: HeldFilm; video: RefObject<HTMLVideoElement | null>; still: boolean }) {
  const part = useRef(film);
  part.current = film;
  useEffect(() => {
    const it = video.current;
    if (!it || still) return it?.pause();
    void it.play().catch(() => {});
    return onTick(() => {
      const { from, to } = part.current;
      if (!it.seeking && !it.dataset.held && (it.currentTime >= to - 0.02 || it.ended || it.currentTime < from - 0.2)) {
        it.currentTime = from;
        if (it.ended) void it.play().catch(() => {});
      }
    });
  }, [video, still, film.url]);
  return <video ref={video} key={film.url} src={film.url} muted playsInline preload="auto" disablePictureInPicture data-sending={still || undefined} />;
}

type Grip = 'from' | 'to' | 'all';
const EDGE = 26;

export function Trim({ media, film, video }: { media: StoryMedia; film: HeldFilm; video: RefObject<HTMLVideoElement | null> }) {
  const t = useT(copy);
  const f = useFormat();
  const strip = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  const { from, to, movie: { seconds } } = film;
  const grip = useRef<{ by: Grip; from: number; to: number; second: number }>({ by: 'all', from, to, second: 0 });
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const see = new ResizeObserver(() => setWidth(el.clientWidth));
    see.observe(el);
    return () => see.disconnect();
  }, []);
  useEffect(() => onTick(() => {
    const it = video.current;
    if (it && line.current) line.current.style.transform = `translateX(${(clamp(it.currentTime / seconds, 0, 1) * width).toFixed(1)}px)`;
  }), [video, seconds, width]);

  const look = (second: number) => {
    const it = video.current;
    if (it && !it.seeking) it.currentTime = clamp(second, 0, seconds - 0.05);
  };
  const round = (n: number) => Math.round(n * 20) / 20;
  const move = (by: Grip, was: { from: number; to: number }, d: number) => {
    const long = was.to - was.from;
    if (by === 'from') {
      const next = clamp(was.from + d, Math.max(0, was.to - FILM.seconds), was.to - FILM.minSeconds);
      return { from: round(next), to: was.to, stopped: next !== was.from + d };
    }
    if (by === 'to') {
      const next = clamp(was.to + d, was.from + FILM.minSeconds, Math.min(seconds, was.from + FILM.seconds));
      return { from: was.from, to: next === seconds ? seconds : round(next), stopped: next !== was.to + d };
    }
    const next = clamp(was.from + d, 0, seconds - long);
    return { from: next, to: next + long, stopped: next !== was.from + d };
  };
  const drag = useDrag({
    axis: 'x', slop: 3,
    onStart() {
      const it = video.current;
      if (it) {
        it.dataset.held = '';
        it.pause();
      }
      feel('dotyk');
    },
    onMove({ dx }) {
      const was = grip.current;
      const next = move(was.by, was, (dx / Math.max(1, width)) * seconds);
      const edge = was.by === 'to' ? next.to : next.from;
      // The end of the film, the longest and the shortest part are felt once, like whole seconds.
      const second = next.stopped ? -1 : Math.floor(edge);
      if (second !== was.second) feel(next.stopped ? 'opor' : 'przeskok');
      was.second = second;
      media.cut(next.from, next.to);
      look(edge);
    },
    onEnd() {
      const it = video.current;
      if (!it) return;
      delete it.dataset.held;
      it.currentTime = part.current.from;
      void it.play().catch(() => {});
    },
  });
  const part = useRef(film);
  part.current = film;
  const at = (second: number) => (second / seconds) * width;
  const nudge = (by: Grip) => (event: React.KeyboardEvent) => {
    const step = { ArrowLeft: -0.5, ArrowDown: -0.5, ArrowRight: 0.5, ArrowUp: 0.5 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = move(by, film, step);
    media.cut(next.from, next.to);
    look(by === 'to' ? next.to : next.from);
  };
  const said = (n: number) => t('second', { n: f.number(Math.round(n * 10) / 10) });
  return (
    <div className="r-trim k-rise">
      <div
        ref={strip} className="r-strip" style={drag.style}
        onPointerDown={(event) => {
          const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
          const [a, b] = [at(from), at(to)];
          const edge = Math.min(EDGE, (b - a) / 3);
          grip.current = { by: x < a + edge ? 'from' : x > b - edge ? 'to' : 'all', from, to, second: Math.floor(from) };
          drag.onPointerDown(event);
        }}
      >
        {[false, true].map((bright) => (
          <div key={String(bright)} className="r-stills" data-bright={bright || undefined} style={bright ? { clipPath: `inset(0 ${(width - at(to)).toFixed(1)}px 0 ${at(from).toFixed(1)}px round var(--r-hold))` } : undefined} aria-hidden="true">
            {Array.from({ length: 8 }, (_, i) => <i key={i}>{film.strip[i] ? <img src={film.strip[i]} alt="" draggable={false} /> : null}</i>)}
          </div>
        ))}
        <i ref={line} className="r-now" aria-hidden="true" />
        {(['from', 'to'] as const).map((by) => (
          <span
            key={by} className="r-hold" data-by={by} role="slider" tabIndex={0} aria-label={t(by === 'from' ? 'cutFrom' : 'cutTo')} aria-valuemin={0} aria-valuemax={Math.round(seconds * 10) / 10}
            aria-valuenow={Math.round(film[by] * 10) / 10} aria-valuetext={said(film[by])} onKeyDown={nudge(by)} style={{ transform: `translateX(${at(film[by]).toFixed(1)}px)` }}
          ><i /></span>
        ))}
      </div>
      <div className="r-length">
        <p><b className="k-num">{said(to - from)}</b>{seconds - (to - from) > 0.05 ? <span>{t('ofAll', { all: said(seconds) })}</span> : null}</p>
        {film.movie.sound ? (
          <button type="button" className="r-hush" data-press="" aria-pressed={film.sound} onClick={() => { feel('zatrzask'); media.hush(!film.sound); }}>
            <Icon name={film.sound ? 'check' : 'close'} size={15} weight={2.6} />{t(film.sound ? 'withSound' : 'noSound')}
          </button>
        ) : <span>{t('noSound')}</span>}
      </div>
    </div>
  );
}
