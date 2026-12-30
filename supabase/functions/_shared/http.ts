/** What every function does the same way: who may ask, how much they may send, how we say no. */
import type { ErrorCode } from './contract.ts';
import { broken, Failure, failure, isRecord, readUpTo } from './db.ts';
import { secret } from './secret.ts';

/** The view inside the app has this address (`ORIGIN` in src/bridge/protocol.ts), the others are the website. */
const ORIGINS = ['https://tapi.local', 'https://tapi.app', 'https://www.tapi.app'];

/** A browser on any other page gets no permission. Requests without `Origin` do not come from a browser. */
function cors(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  const extra = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((one) => one.trim()).filter(Boolean);
  const allowed = origin !== null && [...ORIGINS, ...extra].includes(origin);
  return {
    Vary: 'Origin',
    ...(allowed
      ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Max-Age': '86400',
      }
      : {}),
  };
}

const STATUS: Partial<Record<ErrorCode, number>> = {
  not_signed_in: 401,
  not_allowed: 403,
  not_found: 404,
  conflict: 409,
  invalid: 422,
  limit: 429,
  server: 500,
};

type Body = Record<string, unknown>;
const MAX_BODY = 32_000;

async function bodyOf(request: Request): Promise<Body> {
  const bytes = await readUpTo(request.body, MAX_BODY);
  if (!bytes) throw failure('invalid', { fields: { body: 'too_big' } });
  if (!bytes.length) return {};
  try {
    const body: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (isRecord(body)) return body;
  } catch { /* answered below */ }
  throw failure('invalid', { fields: { body: 'format' } });
}

export type Handler = (request: Request) => Promise<Response>;

function endpoint(work: (body: Body, request: Request) => Promise<unknown>, guard?: Handler | null): Handler {
  return async (request) => {
    const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(request) };
    const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(request) });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    try {
      const refused = await guard?.(request);
      if (refused && !refused.ok) return refused;
      return answer(200, await work(await bodyOf(request), request));
    } catch (error) {
      const known = error instanceof Failure ? error : broken('unexpected', error);
      return answer(STATUS[known.code] ?? 400, { error: { code: known.code, details: known.details } });
    }
  };
}

/** For the app. The function itself asks the database who the caller is. */
export const forApp = (work: (body: Body, request: Request) => Promise<unknown>): Handler => endpoint(work);

const digest = async (text: string): Promise<Uint8Array> =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));

/** Compares hashes of equal length to the end, so the time of the answer tells nothing. */
async function same(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([digest(a), digest(b)]);
  return left.reduce((difference, byte, i) => difference | (byte ^ (right[i] ?? 0)), 0) === 0;
}

export const CRON_HEADER = 'x-cron-secret';
const MIN_SECRET = 32;

/** Only for the clock (supabase/cron.sql). Without a long enough secret nobody gets in. */
export const forClock = (work: () => Promise<unknown>): Handler =>
  endpoint(work, async (request) => {
    const expected = await secret('CRON_SECRET');
    if (!expected || expected.length < MIN_SECRET) {
      throw broken(`CRON_SECRET is missing or shorter than ${MIN_SECRET} characters`);
    }
    const allowed = await same(request.headers.get(CRON_HEADER) ?? '', expected);
    return new Response(null, { status: allowed ? 204 : 401 });
  });
