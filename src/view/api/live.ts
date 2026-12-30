/**
 * The live engine: one method = one database function, called over supabase-js. Everything that can go
 * wrong on the way becomes an `ApiError` here, so the rest of the app never sees a status code.
 */
import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import { LIMITS } from '../config/business';
import {
  ApiError,
  methodInfo,
  rpcName,
  type Api,
  type ArgsOf,
  type CallArgs,
  type ErrorCode,
  type ErrorDetails,
  type MediaClient,
  type MediaRef,
  type MethodName,
  type NewPhoto,
  type ResultOf,
  type UploadPurpose,
} from './contract';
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
    const p: Record<string, unknown> = { ...(args as ArgsOf<M> | undefined) };
    if (info.kind === 'write' && info.once) p.onceKey = options?.onceKey ?? uuid();

    let token = await auth.token();
    if (!token && info.auth !== 'public') throw signedOut();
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
    if (method === 'account.delete' && (answer.data as ResultOf<'account.delete'>).status === 'deleted') await auth.rejected();
    return answer.data as ResultOf<M>;
  }

  return { mode: 'live', demo: null, call, auth, media: createMedia() };

  /* ─── files ─── */

  /** "public/venue/6f…e1.jpg" = the bucket "public" and the path inside it. */
  function place(ref: MediaRef): { bucket: 'public' | 'private'; path: string } | null {
    const match = /^(public|private)\/([\w./-]+)$/.exec(ref);
    return match?.[2] && !match[2].includes('..') ? { bucket: match[1] as 'public' | 'private', path: match[2] } : null;
  }

  function createMedia(): MediaClient {
    const signed = new Map<MediaRef, { url: string; until: number }>();
    auth.onChange(() => signed.clear());
    return {
      async upload(file, purpose) {
        const { blob, width, height, color } = await redraw(file);
        if (!(await auth.token())) throw signedOut();
        const bucket = PRIVATE.has(purpose) ? 'private' : 'public';
        // Random and without the person: the server knows who sent it from the token.
        const path = `${purpose}/${uuid()}.jpg`;
        for (let attempt = 0; ; attempt++) {
          const { error } = await within(UPLOAD_MS, supabase.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
          const status = error && Number(error.statusCode ?? error.status ?? 0);
          // "Already exists" the second time means the first one got through.
          if (!error || (attempt > 0 && status === 409)) return { ref: `${bucket}/${path}`, width, height, color, focal: { x: 0.5, y: 0.5 } } satisfies NewPhoto;
          if (status === 413) throw new ApiError('invalid', { fields: { photo: 'too_big' } });
          if (status) throw broken();
          if (attempt > 0) throw offline();
          await wait(REPEAT_MS);
        }
      },
      async url(ref) {
        const file = place(ref);
        if (!file) throw new ApiError('not_found', {});
        const { bucket, path } = file;
        if (bucket === 'public') return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
        const known = signed.get(ref);
        if (known && known.until > Date.now()) return known.url;
        if (!(await auth.token())) throw signedOut();
        const { data, error } = await within(CALL_MS, supabase.storage.from(bucket).createSignedUrl(path, SIGNED_S));
        if (data) {
          signed.set(ref, { url: data.signedUrl, until: Date.now() + (SIGNED_S - 300) * 1000 });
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

const PRIVATE: ReadonlySet<UploadPurpose> = new Set<UploadPurpose>(['room', 'document', 'menu_scan']);
const SIGNED_S = 3_600;

/* ══════════════════════════════════════════════════════════════ a clean picture ═══ */

const MAX_EDGE = 2_000;

/**
 * Draws the picture again as a JPEG of at most 2000 px. What the camera hid in the file (place, date, phone)
 * is not drawn, so it never leaves the phone.
 */
export async function redraw(file: Blob): Promise<{ blob: Blob; width: number; height: number; color: string }> {
  const image = await createImageBitmap(file).catch(() => {
    throw new ApiError('invalid', { fields: { photo: 'format' } });
  });
  const scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const paint = canvas.getContext('2d');
  if (!paint) throw broken();
  paint.imageSmoothingQuality = 'high';
  // A transparent PNG would turn black.
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  let blob: Blob | null = null;
  for (const quality of [0.82, 0.68, 0.5]) {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= LIMITS.photoBytes) break;
  }
  if (!blob) throw broken();
  if (blob.size > LIMITS.photoBytes) throw new ApiError('invalid', { fields: { photo: 'too_big' } });
  return { blob, width: canvas.width, height: canvas.height, color: averageColor(canvas) };
}

/** Shown in the frame until the file arrives. */
function averageColor(source: HTMLCanvasElement): string {
  const small = document.createElement('canvas');
  small.width = small.height = 8;
  const paint = small.getContext('2d', { willReadFrequently: true });
  if (!paint) return '#808080';
  paint.drawImage(source, 0, 0, 8, 8);
  const { data } = paint.getImageData(0, 0, 8, 8);
  const channel = (offset: number) => {
    let sum = 0;
    for (let i = offset; i < data.length; i += 4) sum += data[i] ?? 0;
    return Math.round(sum / (data.length / 4)).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}
