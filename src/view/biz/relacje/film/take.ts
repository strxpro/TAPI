/** A film or a photo out of the phone. A film comes in pieces, so the screen never stops for it. */
import { BridgeError, FILM_PART, type Permission } from '../../../../bridge/protocol';
import { FILM } from '../../../config/business';
import { call } from '../../../feel/bridge';

export type Taken =
  | { status: 'film'; file: Blob }
  | { status: 'photo'; file: Blob }
  | { status: 'cancelled' | 'too_long' | 'too_big' }
  | { status: 'denied'; permission: Permission };

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** `onPart` when the person has chosen and the film is coming: how much of it is here, 0–1. */
export async function takeFilm(from: 'camera' | 'library', onPart: (part: number) => void, signal: AbortSignal): Promise<Taken> {
  const got = await call('film.get', { from, seconds: FILM.seconds, sourceSeconds: FILM.sourceSeconds, sourceBytes: FILM.sourceBytes });
  if (got.status === 'photo') return { status: 'photo', file: new Blob([bytesOf(got.base64)], { type: got.mime }) };
  if (got.status !== 'film') return got;
  const parts: Uint8Array[] = [];
  try {
    for (let at = 0; at < got.bytes; at += FILM_PART) {
      if (signal.aborted) return { status: 'cancelled' };
      onPart(at / got.bytes);
      const piece = bytesOf((await call('film.part', { id: got.id, at, length: Math.min(FILM_PART, got.bytes - at) })).base64);
      if (!piece.length) throw new BridgeError('failed', 'the film ended early');
      parts.push(piece);
    }
  } finally {
    void call('film.drop', { id: got.id }).catch(() => {});
  }
  onPart(1);
  return { status: 'film', file: new Blob(parts as BlobPart[], { type: got.mime }) };
}
