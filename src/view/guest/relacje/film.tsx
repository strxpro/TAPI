/**
 * The film of a story. It lies over its own first picture and keeps its own time. Silent until somebody asks for the sound; the
 * answer holds for the stories that come after. When it cannot be played (no network, an old phone, low power) the picture
 * underneath is the whole story, with the usual time.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMedia } from '../../api';
import type { Film } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel } from '../../kit';
import { copy } from './filmCopy';
import './film.css';

/** Nothing has moved for so long: whoever is watching should not wait any longer. */
const STILL_MS = 5_000;

/** The sound, from one story to the next. */
let loud = false;

const SPEAKER = 'M3 6.8h2.9L9.6 3.6v10.8L5.9 11.2H3z';

export interface Playing {
  /** Over the picture. `null` when there is no film, or it does not play. */
  film: ReactNode;
  /** The button of the sound. */
  sound: ReactNode;
  /** For the clock: how much of it has been seen. `undefined`: no film. */
  part(): number | null | undefined;
  again(): void;
}

/** `play`: the story is on the screen and nobody holds it. */
export function useFilm(id: string | undefined, film: Film | null | undefined, text: string, play: boolean): Playing {
  const t = useT(copy);
  const media = useMedia(film?.ref);
  const video = useRef<HTMLVideoElement>(null);
  const [lost, setLost] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [on, setOn] = useState(loud);
  const moved = useRef({ at: 0, time: 0 });
  const here = Boolean(film && id && lost !== id && !media.error);
  const goes = here && play;

  useEffect(() => {
    moved.current = { at: performance.now(), time: 0 };
  }, [id, goes]);

  useEffect(() => {
    const it = video.current;
    if (!it || !id || !media.url) return;
    it.muted = !on;
    if (!goes) return it.pause();
    let now = true;
    const start = () => {
      it.play().catch((error: unknown) => {
        if (!now || (error as Error).name === 'AbortError') return;
        // A browser that lets only silent films start by themselves.
        if (!it.muted) {
          loud = false;
          setOn(false);
        } else setLost(id);
      });
    };
    const seen = () => (document.hidden ? it.pause() : start());
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', seen);
    return () => {
      now = false;
      document.removeEventListener('visibilitychange', seen);
    };
  }, [id, goes, on, media.url]);

  // The phone gives back the decoder at once, not when it cleans up: it has only a few of them.
  useEffect(() => {
    const it = video.current;
    return () => {
      if (!it) return;
      it.pause();
      it.removeAttribute('src');
      it.load();
    };
  }, [id, media.url, here]);

  if (!here || !film || !id) return { film: null, sound: null, part: () => undefined, again: () => {} };
  return {
    film: media.url ? (
      <video
        key={media.url} ref={video} className="s-film" data-on={shown === id || undefined} src={media.url} aria-label={t('film', { text })} muted={!on} playsInline preload="auto" disablePictureInPicture
        onTimeUpdate={() => { if (shown !== id) setShown(id); }} onError={() => setLost(id)}
      />
    ) : null,
    sound: film.sound ? (
      <button type="button" className="s-close s-sound k-pop" data-press="" aria-pressed={on} aria-label={t(on ? 'soundOff' : 'soundOn')} onClick={() => {
        feel(on ? 'cofnij' : 'zatrzask');
        loud = !on;
        // At once and in the hand of the person: a phone lets a film speak only then.
        if (video.current) video.current.muted = on;
        setOn(!on);
      }}>
        <svg width="20" height="20" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={SPEAKER} fill="currentColor" />
          <g className="s-waves"><path d="M12 6.6a3.4 3.4 0 010 4.8" /><path d="M14 4.4a6.5 6.5 0 010 9.2" /></g>
          <path className="s-mute" d="M12.2 6.9l4 4.2M16.2 6.9l-4 4.2" />
        </svg>
      </button>
    ) : null,
    part() {
      const it = video.current;
      const now = performance.now();
      if (it && it.currentTime !== moved.current.time) moved.current = { at: now, time: it.currentTime };
      else if (!it?.ended && now - moved.current.at > STILL_MS) setLost(id);
      if (!it) return null;
      return it.ended ? 1 : Math.min(0.999, it.currentTime / (it.duration || film.seconds));
    },
    again() {
      if (video.current) video.current.currentTime = 0;
    },
  };
}
