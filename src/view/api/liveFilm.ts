/** The way of a film to the storage: with progress, a way to stop it and one more try. */
import { FILM } from '../config/business';
import { ApiError, type Film, type InvalidReason, type MediaClient } from './contract';

interface Storage {
  url: string;
  key: string;
  name: string;
  token(): Promise<string | null>;
}
type More = NonNullable<Parameters<MediaClient['uploadFilm']>[2]>;
interface Whole extends More {
  headers: Record<string, string>;
}

const AGAIN_MS = 900;
/** Nothing has moved for this long: the lift doors have closed. A slow street is still moving. */
const SILENT_MS = 30_000;

/**
 * Sends one file and says how much of it is gone. `fetch` cannot say that, so films do not go through the storage client.
 * Resolves with the status, `0` when the connection broke, and rejects only when it was stopped.
 */
function sendWhole(url: string, file: Blob, { headers, onProgress, signal }: Whole): Promise<number> {
  return new Promise((resolve, reject) => {
    const stopped = () => new DOMException('stopped', 'AbortError');
    if (signal?.aborted) return reject(stopped());
    const request = new XMLHttpRequest();
    let silence: ReturnType<typeof setTimeout>;
    const listen = () => {
      clearTimeout(silence);
      silence = setTimeout(() => request.abort(), SILENT_MS);
    };
    const stop = () => request.abort();
    request.open('POST', url);
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = ({ loaded, total }) => {
      listen();
      if (total) onProgress?.(loaded / total);
    };
    request.onloadend = () => {
      clearTimeout(silence);
      signal?.removeEventListener('abort', stop);
      if (signal?.aborted) return reject(stopped());
      // The storage answers 400 and says the real number inside.
      let said = 0;
      try {
        said = Number((JSON.parse(request.responseText) as { statusCode?: unknown }).statusCode) || 0;
      } catch {
        // Not its words: a proxy, or nothing at all.
      }
      resolve(request.status === 200 ? 200 : request.status ? said || request.status : 0);
    };
    signal?.addEventListener('abort', stop);
    listen();
    request.send(file);
  });
}

export async function uploadFilm({ url, key, name, token }: Storage, file: Blob, { seconds, width, height, sound }: Omit<Film, 'ref'>, more: More = {}): Promise<Film> {
  const wrong = (reason: InvalidReason) => new ApiError('invalid', { fields: { video: reason } });
  if (!(seconds > 0 && seconds <= FILM.seconds + 0.5)) throw wrong(seconds > 0 ? 'too_long' : 'format');
  if (file.size > FILM.bytes) throw wrong('too_big');
  for (let attempt = 0; ; attempt++) {
    const mine = await token();
    if (!mine) throw new ApiError('not_signed_in', {});
    const status = await sendWhole(`${url}/storage/v1/object/film/${name}`, file, {
      ...more, headers: { authorization: `Bearer ${mine}`, apikey: key, 'content-type': 'video/mp4', 'cache-control': 'max-age=31536000' },
    });
    if (status === 200 || (attempt > 0 && status === 409)) return { ref: `film/${name}`, seconds, width, height, sound };
    if (status === 413) throw wrong('too_big');
    if (status === 415) throw wrong('format');
    if (status === 403) throw new ApiError('limit', { what: 'films', max: FILM.perDay, retryAt: null });
    if (status) throw new ApiError('server', { ref: null });
    if (attempt > 0) throw new ApiError('offline', {});
    await new Promise((go) => setTimeout(go, AGAIN_MS));
  }
}
