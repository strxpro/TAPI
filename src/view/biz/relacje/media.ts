/**
 * What stands behind the sentence of a story: a photo, or a film. A photo goes to the server at once, like everywhere. A film waits:
 * first it is cut here, and only what is left of it goes, when the person says so.
 *
 * All of it, with the sentence and the choices, lies on the desk of the venue and not in the screen: whichever way somebody leaves,
 * the unfinished story is there when they come back, as long as the app is open. The sentence outlives even that.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { data, isApiError, type ApiError } from '../../api';
import type { BizStory, Film, Id, NewPhoto, StoryInput } from '../../api/contract';
import { FILM } from '../../config/business';
import { getPhoto, storage } from '../../feel/bridge';
import { feel } from '../../kit';
import type { Goal } from '../../guest/relacje/Look';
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
interface Media {
  file: Blob | null;
  preview: string | null;
  /** What the method takes, once the file has arrived. */
  photo: NewPhoto | null;
  busy: boolean;
  failed: ApiError | null;
  /** The phone will not ask again. */
  denied: 'camera' | 'library' | null;
  film: HeldFilm | null;
  /** 0–1: a film is coming out of the phone. */
  coming: number | null;
  /** 0–1: it is being made light and sent. */
  sending: number | null;
  wrong: Refusal | null;
}
interface Words {
  text: string;
  hours: StoryInput['hours'];
  /** `null`: nobody has chosen yet. */
  goal: Goal | null;
  target: Id | null;
}
export type Draft = Media & Words;

const STRIP = 8;
/** The part of the way that is spent in the phone. */
const MADE = 0.5;
const NOTHING: Media = { file: null, preview: null, photo: null, busy: false, failed: null, denied: null, film: null, coming: null, sending: null, wrong: null };

const isRefusal = (error: unknown): error is { why: Refusal } => error instanceof Error && error.name === 'FilmError';
/** A photo cannot be called back on its way, but nobody has to wait for it. */
const stopped = (signal: AbortSignal) => new Promise<never>((_, no) => signal.addEventListener('abort', () => no(signal.reason as Error), { once: true }));
const isStop = (error: unknown) => error instanceof Error && error.name === 'AbortError';

class Desk {
  #key: string;
  #state: Draft;
  #told = new Set<() => void>();
  #work = new AbortController();
  /** What is already done: a second try does not begin from the beginning. */
  #made: { key: string; ready: Ready; first?: string; photo?: NewPhoto; video?: Film } | null = null;
  #urls: string[] = [];
  #waits: AbortController | null = null;

  constructor(venueId: Id) {
    this.#key = `biz.story.${venueId}`;
    this.#state = { ...NOTHING, text: storage.get(this.#key) ?? '', hours: 24, goal: null, target: null };
  }
  now = (): Draft => this.#state;
  watch = (listener: () => void): (() => void) => {
    this.#told.add(listener);
    return () => void this.#told.delete(listener);
  };
  change(more: Partial<Draft>): void {
    if (more.text !== undefined) storage.set(this.#key, more.text || null);
    this.#state = { ...this.#state, ...more };
    for (const listener of this.#told) listener();
  }
  #changeFilm(more: Partial<HeldFilm>): void {
    if (this.#state.film) this.change({ film: { ...this.#state.film, ...more } });
  }
  #keep(blob: Blob): string {
    const url = URL.createObjectURL(blob);
    this.#urls.push(url);
    return url;
  }
  #fresh(): AbortSignal {
    this.#work.abort();
    this.#work = new AbortController();
    this.#made = null;
    for (const url of this.#urls.splice(0)) URL.revokeObjectURL(url);
    return this.#work.signal;
  }

  async #upload(file: Blob, signal: AbortSignal): Promise<void> {
    this.change({ busy: true, failed: null });
    try {
      const photo = await data.engine.media.upload(file, 'story');
      if (signal.aborted) return;
      this.change({ photo, busy: false });
      feel('klocek');
    } catch (error) {
      if (signal.aborted) return;
      feel('odmowa');
      this.change({ busy: false, failed: error as ApiError });
    }
  }
  #show(file: Blob): Promise<void> {
    const signal = this.#fresh();
    this.change({ ...NOTHING, file, preview: this.#keep(file), busy: true });
    return this.#upload(file, signal);
  }
  async #open(file: Blob, waiting: AbortSignal): Promise<void> {
    const [{ openFilm }, { stillsOf }] = await Promise.all([import('./film/shrink'), import('./film/still')]);
    const movie = await openFilm(file);
    if (waiting.aborted) return;
    // Only now: a film that cannot be opened leaves the one before where it was.
    const signal = this.#fresh();
    const url = this.#keep(file);
    this.change({ ...NOTHING, film: { movie, url, from: 0, to: Math.min(FILM.seconds, movie.seconds), sound: movie.sound !== null, strip: [] } });
    feel('klocek');
    // A phone that cannot show it here may still be able to make it over, so this is no refusal.
    const stills = await stillsOf(url).catch(() => null);
    try {
      for (let i = 0; stills && i < STRIP && !signal.aborted; i++) {
        const small = await stills.at((movie.seconds * (i + 0.5)) / STRIP, 160, 0.6);
        if (!signal.aborted) this.#changeFilm({ strip: [...(this.#state.film?.strip ?? []), this.#keep(small)] });
      }
    } catch {
      // The strip stays shorter, the handles work the same.
    } finally {
      stills?.close();
    }
  }

  async take(from: 'camera' | 'library' | 'film'): Promise<void> {
    if (from === 'camera') {
      const got = await getPhoto({ from }).catch(() => null);
      if (got?.status === 'denied') this.change({ denied: 'camera' });
      if (got?.status === 'photo') await this.#show(got.file);
      return;
    }
    const { takeFilm } = await import('./film/take');
    // The one that is here stays until there is another one.
    this.#waits?.abort();
    const waiting = this.#waits = new AbortController();
    try {
      const got = await takeFilm(from === 'film' ? 'camera' : 'library', (coming) => this.change({ coming, wrong: null, failed: null }), waiting.signal);
      if (got.status === 'denied') this.change({ denied: from === 'film' ? 'camera' : 'library' });
      else if (got.status === 'photo') await this.#show(got.file);
      else if (got.status === 'film') await this.#open(got.file, waiting.signal);
      else if (got.status !== 'cancelled') {
        feel('odmowa');
        this.change({ wrong: got.status });
      }
    } catch (error) {
      if (waiting.signal.aborted) return;
      feel('odmowa');
      this.change({ wrong: isRefusal(error) ? error.why : 'format' });
    } finally {
      this.change({ coming: null });
    }
  }
  async again(): Promise<void> {
    if (this.#state.file) await this.#upload(this.#state.file, this.#work.signal);
  }
  cut(from: number, to: number): void {
    this.#changeFilm({ from, to });
  }
  hush(sound: boolean): void {
    this.#changeFilm({ sound });
  }

  /** What the method takes. `null`: stopped, or it did not go, and then `failed` or `wrong` says why. */
  async prepare(): Promise<{ photo: NewPhoto; video: Film } | null> {
    const { film } = this.#state;
    if (!film) return null;
    if (this.#work.signal.aborted) this.#work = new AbortController();
    const { signal } = this.#work;
    const key = [film.url, film.from, film.to, film.sound].join();
    this.change({ sending: 0, failed: null, wrong: null });
    try {
      const [{ FilmError, shrink }, { stillsOf }] = await Promise.all([import('./film/shrink'), import('./film/still')]);
      if (this.#made?.key !== key) {
        const movie = film.sound ? film.movie : { ...film.movie, sound: null };
        this.#made = { key, ready: await shrink(movie, film.from, film.to, { signal, onProgress: (part) => this.change({ sending: part * MADE }) }) };
      }
      const mine = this.#made;
      const { file, ...about } = mine.ready;
      if (!mine.photo) {
        const url = URL.createObjectURL(file);
        try {
          const stills = await stillsOf(url).catch(() => { throw new FilmError('format'); });
          const first = await stills.at(0, FILM.edge, 0.82);
          stills.close();
          mine.first = this.#keep(first);
          mine.photo = await Promise.race([data.engine.media.upload(first, 'story'), stopped(signal)]);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      signal.throwIfAborted();
      mine.video ??= await data.engine.media.uploadFilm(file, about, { signal, onProgress: (part) => this.change({ sending: MADE + part * (1 - MADE) }) });
      this.change({ sending: null });
      return { photo: mine.photo, video: mine.video };
    } catch (error) {
      if (isStop(error)) {
        this.change({ sending: null });
        return null;
      }
      feel('odmowa');
      const refused = isApiError(error, 'invalid') ? (error.details.fields.video as Refusal | undefined) : undefined;
      this.change({ sending: null, ...(isRefusal(error) ? { wrong: error.why } : refused ? { wrong: refused } : { failed: error as ApiError }) });
      return null;
    }
  }
  stop(): void {
    feel('cofnij');
    this.#work.abort();
  }
  /** Nobody looks at it any more. What is on its way out of the phone or to the guests stops, what is here stays. */
  leave(): void {
    this.#waits?.abort();
    if (this.#state.sending !== null) this.#work.abort();
  }
  /** Without the picture. The sentence stays. */
  clear(): void {
    this.#fresh();
    this.change(NOTHING);
  }
  /** It went out: its picture goes on to the sheet that shows it, the desk is empty. */
  done(story: BizStory): void {
    const url = this.#made?.first ?? this.#state.preview;
    if (url) this.#urls = this.#urls.filter((one) => one !== url);
    if (out?.url && out.url !== url) URL.revokeObjectURL(out.url);
    out = { story, url };
    this.forget();
  }
  forget(): void {
    this.#fresh();
    this.change({ ...NOTHING, text: '', hours: 24, goal: null, target: null });
  }
}

/** The story that has just gone out from here, with the picture that is already on this phone. */
let out: { story: BizStory; url: string | null } | null = null;
export const justOut = (storyId: Id) => (out?.story.id === storyId ? out : null);

const desks = new Map<Id, Desk>();
export type { Desk };
export function useDesk(venueId: Id): { desk: Desk; draft: Draft } {
  let desk = desks.get(venueId);
  if (!desk) desks.set(venueId, (desk = new Desk(venueId)));
  const draft = useSyncExternalStore(desk.watch, desk.now);
  useEffect(() => () => desk.leave(), [desk]);
  return { desk, draft };
}
