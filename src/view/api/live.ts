/**
 * The live engine: one method = one database function, called over supabase-js. Everything that can go
 * wrong on the way becomes an `ApiError` here, so the rest of the app never sees a status code.
 */
import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import {
  ApiError,
  methodInfo,
  rpcName,
  type Api,
  type ArgsOf,
  type CallArgs,
  type ErrorCode,
  type ErrorDetails,
  type InvalidReason,
  type MediaClient,
  type MediaRef,
  type MethodName,
  type NewPhoto,
  type ResultOf,
  type UploadPurpose,
} from './contract';
import { VOICE_ENDINGS, voiceMime } from '../../bridge/voice';
import { FILM, TALK } from '../config/business';
import { fotoUrl } from '../config/foto';
import { BUILDING, underConstruction } from './building';
import { leave } from './goodbye';
import { sendWhole } from './sendWhole';
import { endingOf, menuPdf, redraw } from './picture';
import { broken, offline, requestRef, signedOut, uuid, type LiveAuth, type Project } from './session';

const CALL_MS = 12_000;
/** Reading a menu card takes up to a minute. */
const EDGE_MS = 70_000;
const UPLOAD_MS = 60_000;
/** Before the one repeat after a broken connection: a lift door, a change of the mast. */
const REPEAT_MS = 500;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/* ═══════════════════════════════════════════════════════ errors from the wire ═══ */

/** Filled in when the server left something out, so `details` always has the shape its type promises. */
const DETAILS: { [C in ErrorCode]: ErrorDetails[C] } = {
  not_signed_in: {},
  not_allowed: { reason: 'state' },
  not_found: {},
  invalid: { fields: {} },
  limit: { what: 'requests', max: 0, retryAt: null },
  too_soon: { nextAt: '' },
  expired: { at: null },
  already_used: { at: null },
  no_points: { need: 0, have: 0 },
  alcohol: { field: '', words: [] },
  closed: { opensAt: null },
  full: { left: 0 },
  conflict: { reason: 'changed', id: null },
  offline: {},
  server: { ref: null },
};

/** `null` = not one of our codes. */
export function errorFrom(code: unknown, details: unknown): ApiError | null {
  if (typeof code !== 'string' || !(code in DETAILS)) return null;
  const known = code as ErrorCode;
  const given = isRecord(details) ? details : {};
  if (known === 'too_soon' && typeof given.nextAt !== 'string') return null;
  return new ApiError(known, { ...DETAILS[known], ...given } as ErrorDetails[ErrorCode]);
}

function parse(text: unknown): unknown {
  if (typeof text !== 'string') return text;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** `{ error: { code, details } }`, returned by `counted` methods and by the edge functions. */
export function failureIn(value: unknown): ApiError | null {
  return isRecord(value) && isRecord(value.error) ? errorFrom(value.error.code, value.error.details) : null;
}

type Refusal = { code?: string; message?: string; details?: unknown };

/** What the database answered, `token`: did we say who we are. */
function refused(error: Refusal, status: number, ref: string | null, token: boolean): ApiError {
  if (error.code === 'P0001') {
    const ours = errorFrom(error.message, parse(error.details));
    if (ours) return ours;
  }
  // PGRST301–303: the token ran out or cannot be read. 42501 without a token: the method is not for strangers.
  if (error.code === 'PGRST301' || error.code === 'PGRST302' || error.code === 'PGRST303') return signedOut();
  if (error.code === '42501' && !token) return signedOut();
  return broken(ref);
}

/* ══════════════════════════════════════════════════════════════════ the engine ═══ */

export interface LiveOptions extends Project {
  auth: LiveAuth;
  fetch?: typeof fetch;
}

type Answer = { data: unknown } | { error: ApiError; /** The connection broke, the server may have done it. */ lost?: true };

export function createLive({ url, key, auth, fetch: ask = (input, init) => fetch(input, init) }: LiveOptions): Api {
  /** One request = one signal: the only thing that reaches `fetch` through every layer of supabase-js. */
  const refs = new WeakMap<AbortSignal, string>();
  const supabase = createClient(url, key, {
    accessToken: () => auth.token().catch(() => null),
    db: { retry: false },
    global: {
      fetch: async (input, init) => {
        const response = await ask(input, init);
        const ref = response.ok ? null : requestRef(response.headers);
        if (ref && init?.signal) refs.set(init.signal, ref);
        return response;
      },
    },
  });

  async function send(method: MethodName, p: Record<string, unknown>, token: string | null): Promise<Answer> {
    const edge = methodInfo(method).edge === true;
    const controller = new AbortController();
    const { signal } = controller;
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      controller.abort();
    }, edge ? EDGE_MS : CALL_MS);
    const lost = (): Answer => (late ? { error: offline() } : { error: offline(), lost: true });
    try {
      if (edge) {
        const name = rpcName(method).slice('api_'.length).replace(/_/g, '-');
        const { data, error } = await supabase.functions.invoke<unknown>(name, { body: p, signal, ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}) });
        if (!error) return { data };
        if (!(error instanceof FunctionsHttpError)) return lost();
        const response = error.context as Response;
        if (response.status === 401) return { error: signedOut() };
        return { error: failureIn(parse(await response.text())) ?? broken(refs.get(signal)) };
      }
      const query = supabase.rpc(rpcName(method), { p }).abortSignal(signal);
      const { data, error, status } = await (token ? query.setHeader('Authorization', `Bearer ${token}`) : query);
      if (!error) return { data: data as unknown };
      return status === 0 ? lost() : { error: refused(error, status, refs.get(signal) ?? null, token !== null) };
    } finally {
      clearTimeout(timer);
    }
  }

  async function call<M extends MethodName>(method: M, ...[args, options]: CallArgs<M>): Promise<ResultOf<M>> {
    const info = methodInfo(method);
    if (BUILDING.has(method)) throw underConstruction();
    const p: Record<string, unknown> = { ...(args as ArgsOf<M> | undefined) };
    if (info.kind === 'write' && info.once) p.onceKey = options?.onceKey ?? uuid();

    let token = await auth.token();
    if (!token && info.auth !== 'public') throw signedOut();
    if (method === 'account.delete') await auth.forgetApple();
    let answer = await send(method, p, token);

    let repeated = false;
    if ('lost' in answer && !info.edge) {
      // Either it never arrived, or it did and the answer got lost. The same key makes both harmless.
      await wait(REPEAT_MS);
      repeated = true;
      answer = await send(method, p, token);
    }
    if ('error' in answer && answer.error.code === 'not_signed_in' && token) {
      // The first delete worked and only its answer was lost: there is nobody to answer to any more.
      if (method === 'account.delete' && repeated) {
        leave();
        await auth.rejected();
        return { status: 'deleted' } as ResultOf<M>;
      }
      token = await auth.token(true);
      if (token || info.auth === 'public') answer = await send(method, p, token);
      if (token && 'error' in answer && answer.error.code === 'not_signed_in') await auth.rejected();
    }
    if ('error' in answer) throw answer.error;
    const failure = info.counted ? failureIn(answer.data) : null;
    if (failure) throw failure;
    if (method === 'account.delete' && (answer.data as ResultOf<'account.delete'>).status === 'deleted') {
      leave();
      await auth.rejected();
    }
    return answer.data as ResultOf<M>;
  }

  return { mode: 'live', demo: null, call, auth, media: createMedia() };

  /* ─── files ─── */

  type Bucket = 'public' | 'private' | 'film';
  /** "public/venue/6f…e1.jpg" = the bucket "public" and the path inside it. */
  function place(ref: MediaRef): { bucket: Bucket; path: string } | null {
    const match = /^(public|private|film)\/([\w./-]+)$/.exec(ref);
    return match?.[2] && !match[2].includes('..') ? { bucket: match[1] as Bucket, path: match[2] } : null;
  }

  function createMedia(): MediaClient {
    const signed = new Map<MediaRef, { url: string; until: number }>();
    auth.onChange(() => signed.clear());
    return {
      async upload(file, purpose) {
        const { blob, ...photo } = (purpose === 'menu_scan' && (await menuPdf(file))) || (await redraw(file, { cut: purpose === 'cut', logo: purpose === 'logo' }));
        if (!(await auth.token())) throw signedOut();
        const bucket = PRIVATE.has(purpose) ? 'private' : 'public';
        // Random and without the person: the server knows who sent it from the token.
        const path = `${purpose}/${uuid()}.${endingOf(blob.type)}`;
        for (let attempt = 0; ; attempt++) {
          const { error } = await within(UPLOAD_MS, supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type, cacheControl: '31536000' }));
          const status = error && Number(error.statusCode ?? error.status ?? 0);
          // "Already exists" the second time means the first one got through.
          if (!error || (attempt > 0 && status === 409)) return { ref: `${bucket}/${path}`, ...photo } satisfies NewPhoto;
          if (status === 413) throw new ApiError('invalid', { fields: { photo: 'too_big' } });
          if (status === 415) throw new ApiError('invalid', { fields: { photo: 'format' } });
          // The storage does not say why. A person who gets this far has the right to send: it is the number of files a day.
          if (status === 403) throw new ApiError('limit', { what: 'photos', max: 0, retryAt: null });
          if (status) throw broken();
          if (attempt > 0) throw offline();
          await wait(REPEAT_MS);
        }
      },
      async uploadVoice(file, { seconds, wave }) {
        const wrong = (reason: InvalidReason) => new ApiError('invalid', { fields: { voice: reason } });
        const upTo = (max: number) => (value: number) => Number.isInteger(value) && value >= 0 && value <= max;
        if (!upTo(TALK.voiceSeconds)(seconds) || seconds < 1 || wave.length !== TALK.waveBars || !wave.every(upTo(100))) throw wrong('format');
        if (file.size > TALK.voiceBytes) throw wrong('too_big');
        const type = voiceMime(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
        if (!type) throw wrong('format');
        if (!(await auth.token())) throw signedOut();
        const path = `talk/${uuid()}.${VOICE_ENDINGS[type]}`;
        // The storage reads the type from the file itself, and the recorder adds the codec to it.
        const body = new Blob([file], { type });
        for (let attempt = 0; ; attempt++) {
          const { error } = await within(UPLOAD_MS, supabase.storage.from('private').upload(path, body, { contentType: type, cacheControl: '31536000' }));
          const status = error && Number(error.statusCode ?? error.status ?? 0);
          if (!error || (attempt > 0 && status === 409)) return { ref: `private/${path}`, seconds, wave };
          if (status === 413) throw wrong('too_big');
          if (status === 415) throw wrong('format');
          // As with photos: whoever gets this far may send, so it is the number of recordings a day.
          if (status === 403) throw new ApiError('limit', { what: 'messages', max: TALK.voicesPerDay, retryAt: null });
          if (status) throw broken();
          if (attempt > 0) throw offline();
          await wait(REPEAT_MS);
        }
      },
      async uploadFilm(file, { seconds, width, height, sound }, { onProgress, signal } = {}) {
        const wrong = (reason: InvalidReason) => new ApiError('invalid', { fields: { video: reason } });
        if (!(seconds > 0 && seconds <= FILM.seconds + 0.5)) throw wrong(seconds > 0 ? 'too_long' : 'format');
        if (file.size > FILM.bytes) throw wrong('too_big');
        const name = `story/${uuid()}.mp4`;
        for (let attempt = 0; ; attempt++) {
          const token = await auth.token();
          if (!token) throw signedOut();
          const status = await sendWhole(`${project.url}/storage/v1/object/film/${name}`, file, {
            headers: { authorization: `Bearer ${token}`, apikey: project.key, 'content-type': 'video/mp4', 'cache-control': 'max-age=31536000' },
            ...(onProgress && { onProgress }), ...(signal && { signal }),
          });
          if (status === 200 || (attempt > 0 && status === 409)) return { ref: `film/${name}`, seconds, width, height, sound };
          if (status === 413) throw wrong('too_big');
          if (status === 415) throw wrong('format');
          if (status === 403) throw new ApiError('limit', { what: 'films', max: FILM.perDay, retryAt: null });
          if (status) throw broken();
          if (attempt > 0) throw offline();
          await wait(REPEAT_MS);
        }
      },
      async url(ref) {
        const foto = fotoUrl(ref);
        if (foto) return foto;
        const file = place(ref);
        if (!file) throw new ApiError('not_found', {});
        const { bucket, path } = file;
        if (bucket !== 'private') return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
        const known = signed.get(ref);
        if (known && known.until > Date.now()) return known.url;
        if (!(await auth.token())) throw signedOut();
        const { data, error } = await within(CALL_MS, supabase.storage.from(bucket).createSignedUrl(path, SIGNED_S));
        if (data) {
          signed.set(ref, { url: data.signedUrl, until: Date.now() + (SIGNED_S - 60) * 1000 });
          return data.signedUrl;
        }
        const status = Number(error.statusCode ?? error.status ?? 0);
        throw status === 0 ? offline() : status < 500 ? new ApiError('not_found', {}) : broken();
      },
    };
  }
}

/** Storage calls take no signal, so the waiting is what gets cut. */
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(offline()), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

const PRIVATE: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>(['room', 'document', 'menu_scan', 'talk', 'talk_picture', 'moment', 'capsule']);
/** Short: whoever left the room must not keep opening its photos. A fresh address is refused by the server. */
const SIGNED_S = 600;
