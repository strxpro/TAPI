/** The film that went out, over its first picture. It goes round until the person touches it. Without a network the picture stays. */
import { useEffect, useRef, useState } from 'react';
import { useMedia } from '../../api';
import type { Film } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel } from '../../kit';
import { calm } from '../../motion';
import { copy } from './copy';

export function FilmAgain({ film }: { film: Film }) {
  const t = useT(copy);
  const { url } = useMedia(film.ref);
  const video = useRef<HTMLVideoElement>(null);
  const [stopped, setStopped] = useState(calm);
  const [on, setOn] = useState(false);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (stopped) video.current?.pause();
    else void video.current?.play().catch(() => {});
  }, [stopped, url]);
  if (!url || lost) return null;
  return (
    <button type="button" className="r-again" aria-pressed={stopped} aria-label={t(stopped ? 'playFilm' : 'stopFilm')} onClick={() => { feel('dotyk'); setStopped(!stopped); }}>
      <video ref={video} src={url} muted loop playsInline preload="auto" disablePictureInPicture data-on={on || undefined} onTimeUpdate={() => setOn(true)} onError={() => setLost(true)} />
      {stopped ? <svg className="k-pop" width="54" height="54" viewBox="0 0 18 18" aria-hidden="true"><path d="M6 3.6v10.8L14.4 9z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg> : null}
    </button>
  );
}
