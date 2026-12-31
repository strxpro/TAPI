/**
 * What stands behind the sentence of a story: a photo, or a film. A photo goes to the server at once, like everywhere. A film waits:
 * first it is cut here, and only what is left of it goes, when the person says so.
 */
import { useEffect, useRef, useState } from 'react';
import { data, isApiError, type ApiError } from '../../api';
import type { Film, NewPhoto } from '../../api/contract';
import { FILM } from '../../config/business';
import { getPhoto } from '../../feel/bridge';
import { feel } from '../../kit';
import type { Picked } from '../lokal/common';
import type { Movie } from './film/mp4';
import type { Ready, Refusal } from './film/shrink';

export interface HeldFilm {
  movie: Movie;
  url: string;
  from: number;
  to: number;
  /** The guest may turn the sound on. */
  sound: boolean;
  /** Small pictures, evenly over the whole length. They come one after another. */
  strip: readonly string[];
}
export interface StoryMedia extends Omit<Picked, 'pick' | 'again'> {
  film: HeldFilm | null;
  /** 0–1: a film is coming out of the phone. */
  coming: number | null;
  /** 0–1: it is being made light and sent. */
  sending: number | null;
  wrong: Refusal | null;
  take(from: 'camera' | 'library' | 'film'): Promise<void>;
  again(): Promise<unknown>;
  cut(from: number, to: number): void;
  hush(sound: boolean): void;
  /** What the method takes. `null`: stopped, or it did not go, and then `failed` or `wrong` says why. */
  prepare(): Promise<{ photo: NewPhoto; video: Film } | null>;
  stop(): void;
}

const STRIP = 8;
/** The part of the way that is spent in the phone. */
const MADE = 0.5;

interface State {
  file: Blob | null;
  preview: string | null;
  photo: NewPhoto | null;
  busy: boolean;
  failed: ApiError | null;
  denied: 'camera' | 'library' | null;
  film: HeldFilm | null;
  coming: number | null;
  sending: number | null;
  wrong: Refusal | null;
}
const NOTHING: State = { file: null, preview: null, photo: null, busy: false, failed: null, denied: null, film: null, coming: null, sending: null, wrong: null };

const isRefusal = (error: unknown): error is { why: Refusal } => error instanceof Error && error.name === 'FilmError';
/** A photo cannot be called back on its way, but nobody has to wait for it. */
const stopped = (signal: AbortSignal) => new Promise<never>((_, no) => signal.addEventListener('abort', () => no(signal.reason as Error), { once: true }));
const isStop = (error: unknown) => error instanceof Error && error.name === 'AbortError';

export function useStoryMedia(): StoryMedia {
  const [state, setState] = useState<State>(NOTHING);
  const change = (more: Partial<State>) => setState((was) => ({ ...was, ...more }));
  const work = useRef(new AbortController());
  /** What is already done: a second try does not begin from the beginning. */
  const made = useRef<{ key: string; ready: Ready; photo?: NewPhoto; video?: Film } | null>(null);
  const urls = useRef<string[]>([]);
  const keep = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    urls.current.push(url);
    return url;
  };
  const fresh = () => {
    work.current.abort();
    work.current = new AbortController();
    made.current = null;
    for (const url of urls.current.splice(0)) URL.revokeObjectURL(url);
    return work.current.signal;
  };
  const waits = useRef<AbortController | null>(null);
  useEffect(() => () => {
    waits.current?.abort();
    fresh();
  }, []);

  const upload = async (file: Blob, signal: AbortSignal) => {
    change({ busy: true, failed: null });
    try {
      const photo = await data.engine.media.upload(file, 'story');
      if (signal.aborted) return;
      change({ photo, busy: false });
      feel('klocek');
    } catch (error) {
      if (signal.aborted) return;
      feel('odmowa');
      change({ busy: false, failed: error as ApiError });
    }
  };
  const show = (file: Blob, signal: AbortSignal) => {
    setState({ ...NOTHING, file, preview: keep(file), busy: true });
    return upload(file, signal);
  };

  const open = async (file: Blob, waiting: AbortSignal) => {
    const [{ openFilm }, { stillsOf }] = await Promise.all([import('./film/shrink'), import('./film/still')]);
    const movie = await openFilm(file);
    if (waiting.aborted) return;
    // Only now: a film that cannot be opened leaves the one before where it was.
    const signal = fresh();
    const url = keep(file);
    const film: HeldFilm = { movie, url, from: 0, to: Math.min(FILM.seconds, movie.seconds), sound: movie.sound !== null, strip: [] };
    setState({ ...NOTHING, film });
    feel('klocek');
    // A phone that cannot show it here may still be able to make it over, so this is no refusal.
    const stills = await stillsOf(url).catch(() => null);
    try {
      for (let i = 0; stills && i < STRIP && !signal.aborted; i++) {
        const small = keep(await stills.at((movie.seconds * (i + 0.5)) / STRIP, 160, 0.6));
        setState((was) => (was.film?.url === url ? { ...was, film: { ...was.film, strip: [...was.film.strip, small] } } : was));
      }
    } catch {
      // The strip stays shorter, the handles work the same.
    } finally {
      stills?.close();
    }
  };

  const take: StoryMedia['take'] = async (from) => {
    if (from === 'camera') {
      const got = await getPhoto({ from }).catch(() => null);
      if (got?.status === 'denied') change({ denied: 'camera' });
      if (got?.status === 'photo') await show(got.file, fresh());
      return;
    }
    const { takeFilm } = await import('./film/take');
    // The one that is here stays until there is another one.
    waits.current?.abort();
    const waiting = waits.current = new AbortController();
    try {
      const got = await takeFilm(from === 'film' ? 'camera' : 'library', (coming) => change({ coming, wrong: null, failed: null }), waiting.signal);
      if (got.status === 'denied') change({ denied: from === 'film' ? 'camera' : 'library' });
      else if (got.status === 'photo') await show(got.file, fresh());
      else if (got.status === 'film') await open(got.file, waiting.signal);
      else if (got.status !== 'cancelled') {
        feel('odmowa');
        change({ wrong: got.status });
      }
    } catch (error) {
      feel('odmowa');
      change({ wrong: isRefusal(error) ? error.why : 'format' });
    } finally {
      change({ coming: null });
    }
  };

  const prepare: StoryMedia['prepare'] = async () => {
    const { film } = state;
    if (!film) return null;
    if (work.current.signal.aborted) work.current = new AbortController();
    const { signal } = work.current;
    const key = [film.url, film.from, film.to, film.sound].join();
    change({ sending: 0, failed: null, wrong: null });
    try {
      const [{ FilmError, shrink }, { stillsOf }] = await Promise.all([import('./film/shrink'), import('./film/still')]);
      if (made.current?.key !== key) {
        const movie = film.sound ? film.movie : { ...film.movie, sound: null };
        made.current = { key, ready: await shrink(movie, film.from, film.to, { signal, onProgress: (part) => change({ sending: part * MADE }) }) };
      }
      const mine = made.current;
      const { file, ...about } = mine.ready;
      if (!mine.photo) {
        const url = URL.createObjectURL(file);
        try {
          const stills = await stillsOf(url).catch(() => { throw new FilmError('format'); });
          const first = await stills.at(0, FILM.edge, 0.82);
          stills.close();
          mine.photo = await Promise.race([data.engine.media.upload(first, 'story'), stopped(signal)]);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      signal.throwIfAborted();
      mine.video ??= await data.engine.media.uploadFilm(file, about, { signal, onProgress: (part) => change({ sending: MADE + part * (1 - MADE) }) });
      change({ sending: null });
      return { photo: mine.photo, video: mine.video };
    } catch (error) {
      if (isStop(error)) {
        change({ sending: null });
        return null;
      }
      feel('odmowa');
      const refused = isApiError(error, 'invalid') ? (error.details.fields.video as Refusal | undefined) : undefined;
      change({ sending: null, ...(isRefusal(error) ? { wrong: error.why } : refused ? { wrong: refused } : { failed: error as ApiError }) });
      return null;
    }
  };

  return {
    ...state, take, prepare,
    async again() {
      if (state.file) await upload(state.file, work.current.signal);
    },
    cut: (from, to) => setState((was) => (was.film ? { ...was, film: { ...was.film, from, to } } : was)),
    hush: (sound) => setState((was) => (was.film ? { ...was, film: { ...was.film, sound } } : was)),
    stop() {
      feel('cofnij');
      work.current.abort();
    },
    clear() {
      fresh();
      setState(NOTHING);
    },
  };
}
