/**
 * The film for a story: only the chosen part, standing the way it is watched, no bigger than a phone shows. The phone itself does
 * the work, with the same chip that records films, so nothing heavy has to be sent. A phone without that chip in its web view
 * still sends a film that is light enough: then it is only cut.
 */
import { FILM } from '../../../config/business';
import { avcEntry, cut, picturesBetween, readMovie, soundBetween, writeMovie, type Movie, type Piece } from './mp4';

export interface Ready {
  file: Blob;
  seconds: number;
  width: number;
  height: number;
  sound: boolean;
}
export type Refusal = 'format' | 'too_big' | 'too_long' | 'too_short';
export class FilmError extends Error {
  constructor(readonly why: Refusal) {
    super(why);
    this.name = 'FilmError';
  }
}

const FPS = 30;
/** Waiting pictures: enough to keep the chip busy, few enough not to fill the memory. */
const WAITING = 6;
const SECOND = 1_000_000;
/** From the richest profile to the plainest, all of them play on every iPhone and Android. */
const PROFILES = ['avc1.64001f', 'avc1.4d001f', 'avc1.42001f', 'avc1.640028', 'avc1.42e01f'];

export async function openFilm(file: Blob): Promise<Movie> {
  if (file.size > FILM.sourceBytes) throw new FilmError('too_big');
  const movie = readMovie(new Uint8Array(await file.arrayBuffer()));
  if (!movie) throw new FilmError('format');
  if (movie.seconds > FILM.sourceSeconds + 1) throw new FilmError('too_long');
  if (movie.seconds < FILM.minSeconds) throw new FilmError('too_short');
  return movie;
}

/** Standing the way it is watched, both sides even, as the encoder wants. */
export function sizeOf({ pictures: { width, height, turn } }: Movie, edge: number = FILM.edge): { width: number; height: number } {
  const [w, h] = turn % 180 ? [height, width] : [width, height];
  const scale = Math.min(1, edge / Math.max(w, h));
  const even = (n: number) => Math.max(2, 2 * Math.round((n * scale) / 2));
  return { width: even(w), height: even(h) };
}

/** Good as it is: made here already, or by a phone that records small. */
const light = ({ pictures, seconds, bytes }: Movie, from: number) =>
  pictures.codec.startsWith('avc') && Math.max(pictures.width, pictures.height) <= FILM.edge && (bytes.length * 8) / seconds <= FILM.bitRate * 1.4
  && pictures.samples.some(({ key, show }) => key && Math.abs(show / pictures.clock - from) < 0.05);

async function encoderFor(width: number, height: number): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoDecoder === 'undefined') return null;
  // A small picture needs less.
  const bitrate = Math.round(Math.min(FILM.bitRate, width * height * FPS * 0.11));
  for (const codec of PROFILES) {
    const config: VideoEncoderConfig = { codec, width, height, bitrate, framerate: FPS, avc: { format: 'avc' } };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
  }
  return null;
}

function draw(on: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D, frame: VideoFrame, turn: number, width: number, height: number) {
  on.setTransform(1, 0, 0, 1, width / 2, height / 2);
  on.rotate((turn * Math.PI) / 180);
  const [w, h] = turn % 180 ? [height, width] : [width, height];
  on.drawImage(frame, -w / 2, -h / 2, w, h);
}

interface Work {
  onProgress?(part: number): void;
  signal?: AbortSignal;
}

/** Cuts `from`–`to` and makes it light. Rejects with a `FilmError`, or with an `AbortError` when it was stopped. */
export async function shrink(movie: Movie, from: number, to: number, { onProgress, signal }: Work = {}): Promise<Ready> {
  const end = Math.min(to, movie.seconds, from + FILM.seconds);
  const size = sizeOf(movie);
  const asItIs = (): Ready => {
    const { file, seconds } = cut(movie, from, end);
    if (file.size > FILM.bytes) throw new FilmError('too_big');
    const { width, height, turn } = movie.pictures;
    onProgress?.(1);
    return { file, seconds, ...(turn % 180 ? { width: height, height: width } : { width, height }), sound: movie.sound !== null };
  };
  signal?.throwIfAborted();
  if (light(movie, from)) return asItIs();
  const { pictures, sound, bytes } = movie;
  const source: VideoDecoderConfig = { codec: pictures.codec, description: pictures.setup, codedWidth: pictures.width, codedHeight: pictures.height };
  const config = await encoderFor(size.width, size.height);
  const canRead = config && (await VideoDecoder.isConfigSupported(source).catch(() => null))?.supported;
  if (!config || !canRead) {
    if (pictures.codec.startsWith('avc')) return asItIs();
    throw new FilmError('format');
  }

  const canvas = new OffscreenCanvas(size.width, size.height);
  const on = canvas.getContext('2d', { alpha: false });
  if (!on) throw new FilmError('format');
  const pieces: Piece[] = [];
  let entry: Uint8Array | null = null;
  let broken: unknown = null;
  let next = 0;
  let sent = 0;
  const encoder = new VideoEncoder({
    output(chunk, meta) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const setup = meta?.decoderConfig?.description;
      if (setup && !entry) entry = avcEntry(ArrayBuffer.isView(setup) ? new Uint8Array(setup.buffer, setup.byteOffset, setup.byteLength).slice() : new Uint8Array(setup).slice(), size.width, size.height);
      pieces.push({ data, start: 0, length: 0, show: chunk.timestamp, key: chunk.type === 'key' });
    },
    error: (error) => (broken ??= error),
  });
  const decoder = new VideoDecoder({
    output(frame) {
      const at = frame.timestamp - from * SECOND;
      // A film of sixty pictures a second is watched just as well in thirty.
      if (at >= -SECOND / FPS / 2 && at < (end - from) * SECOND && at >= next - SECOND / FPS / 3 && encoder.state === 'configured') {
        draw(on, frame, pictures.turn, size.width, size.height);
        const made = new VideoFrame(canvas, { timestamp: Math.max(0, Math.round(at)) });
        encoder.encode(made, { keyFrame: sent % FPS === 0 });
        made.close();
        sent += 1;
        next = Math.max(0, at) + SECOND / FPS;
        onProgress?.(Math.min(0.99, at / SECOND / (end - from)));
      }
      frame.close();
    },
    error: (error) => (broken ??= error),
  });
  try {
    encoder.configure(config);
    decoder.configure(source);
    for (const { at, size: length, show, key } of picturesBetween(pictures, from, end)) {
      while (!broken && !signal?.aborted && (decoder.decodeQueueSize > WAITING || encoder.encodeQueueSize > WAITING)) await new Promise((go) => setTimeout(go, 4));
      if (broken || signal?.aborted) break;
      decoder.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: Math.round((show / pictures.clock) * SECOND), data: bytes.subarray(at, at + length) }));
    }
    signal?.throwIfAborted();
    if (!broken) await decoder.flush();
    if (!broken) await encoder.flush();
  } catch (error) {
    broken ??= error;
  } finally {
    if (decoder.state !== 'closed') decoder.close();
    if (encoder.state !== 'closed') encoder.close();
  }
  signal?.throwIfAborted();
  if (broken || !entry || !pieces.length) {
    if (pictures.codec.startsWith('avc')) return asItIs();
    throw new FilmError('format');
  }

  // They came out in the order of decoding, so the moments of decoding are the moments of showing, put in order.
  const order = pieces.map(({ show }) => show).sort((a, b) => a - b);
  const last = Math.round((end - from) * SECOND);
  pieces.forEach((piece, i) => {
    piece.start = order[i] ?? 0;
    piece.length = Math.max(1, (order[i + 1] ?? Math.max(last, piece.start + SECOND / FPS)) - piece.start);
  });
  const heard = sound && { ...sound, pieces: soundBetween(sound, bytes, from, end) };
  const file = writeMovie({ entry, clock: SECOND, pieces, ...size, turn: 0 }, heard?.pieces.length ? heard : null);
  if (file.size > FILM.bytes) throw new FilmError('too_big');
  onProgress?.(1);
  return { file, seconds: end - from, ...size, sound: Boolean(heard?.pieces.length) };
}
