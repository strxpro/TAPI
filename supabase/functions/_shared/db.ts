/** The database and the storage, over HTTP. No library: four requests do not need one. */
import { ERROR_CODES, type ErrorCode, type OwnFailures } from './contract.ts';

/** Becomes `{ error: { code, details } }`, the `WireFailure` of the contract. */
export class Failure extends Error {
  constructor(readonly code: ErrorCode, readonly details: unknown) {
    super(code);
    this.name = 'Failure';
  }
}
export const failure = <C extends keyof OwnFailures>(code: C, details: OwnFailures[C]): Failure =>
  new Failure(code, details);

/** Says what broke in the log and only a number to the phone. */
export function broken(what: string, detail?: unknown): Failure {
  const ref = crypto.randomUUID().slice(0, 8);
  console.error(ref, what, detail instanceof Error ? detail.message : detail ?? '');
  return failure('server', { ref });
}

function needed(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw broken(`${name} is missing`);
  return value;
}

/** Projects made since the new API keys get them as JSON: `{"default":"sb_secret_…"}`. */
function key(legacy: string, modern: string): string {
  const old = Deno.env.get(legacy);
  if (old) return old;
  try {
    const keys: unknown = JSON.parse(Deno.env.get(modern) ?? '');
    const value = isRecord(keys) ? keys.default ?? Object.values(keys)[0] : null;
    if (typeof value === 'string' && value) return value;
  } catch { /* reported below */ }
  throw broken(`${legacy} is missing`);
}
const publicKey = () => key('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEYS');
const serviceKey = () => key('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A new key (`sb_…`) is not a JWT: as a Bearer token it would be refused. */
const headersFor = (apikey: string, token: string | null = apikey.startsWith('sb_') ? null : apikey): HeadersInit => ({
  apikey,
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

const TIMEOUT_MS = 15_000;

async function call(path: string, init: RequestInit): Promise<Response> {
  const url = `${needed('SUPABASE_URL')}${path}`;
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (error) {
    throw broken(`no answer from ${path}`, error);
  }
}

/** The two ways the database says no (see `WireFailure` in the contract). */
function databaseFailure(name: string, status: number, body: unknown): Failure {
  if (isRecord(body)) {
    const code = ERROR_CODES.find((known) => known === body.message);
    if (body.code === 'P0001' && code) {
      let details: unknown = {};
      try {
        if (typeof body.details === 'string') details = JSON.parse(body.details);
      } catch { /* a code without details is still an answer */ }
      return new Failure(code, details);
    }
    if (status === 401 || body.code === '42501') return failure('not_signed_in', {});
  }
  if (status === 401) return failure('not_signed_in', {});
  return broken(`${name} answered ${status}`, JSON.stringify(body)?.slice(0, 500));
}

async function rpc(name: string, args: Record<string, unknown>, headers: HeadersInit): Promise<unknown> {
  const response = await call(`/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(args),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw databaseFailure(name, response.status, body);
  if (isRecord(body) && isRecord(body.error)) {
    const code = ERROR_CODES.find((known) => isRecord(body.error) && known === body.error.code);
    if (code) throw new Failure(code, body.error.details ?? {});
  }
  return body;
}

export const asService = (name: string, args: Record<string, unknown>): Promise<unknown> =>
  rpc(name, args, headersFor(serviceKey()));

/** As the person who called us (`null` = nobody signed in): the database decides what they may do. */
export const asCaller = (name: string, args: Record<string, unknown>, token: string | null): Promise<unknown> => {
  const apikey = publicKey();
  return rpc(name, args, token ? headersFor(apikey, token) : headersFor(apikey));
};

/**
 * For somebody without an account, with their address: otherwise the database would see only ours and all guests
 * would share one limit. It believes the header only from the service key (`private.caller`).
 */
export const asGuest = (name: string, args: Record<string, unknown>, request: Request): Promise<unknown> => {
  const from = request.headers;
  const address = from.get('cf-connecting-ip') ?? from.get('x-real-ip') ?? from.get('x-forwarded-for')?.split(',')[0]?.trim();
  return rpc(name, args, { ...headersFor(serviceKey()), ...(address ? { 'x-guest-address': address } : {}) });
};

/** The token of a signed-in person. A public key sent in its place counts as nobody. */
export function tokenOf(request: Request): string | null {
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  return token && !token.startsWith('sb_') && token !== Deno.env.get('SUPABASE_ANON_KEY') ? token : null;
}

/** Asks the auth server, so a signed-out or made-up token does not count. */
export async function personOf(token: string): Promise<string | null> {
  const response = await call('/auth/v1/user', { headers: headersFor(publicKey(), token) });
  const body: unknown = await response.json().catch(() => null);
  return response.ok && isRecord(body) && typeof body.id === 'string' ? body.id : null;
}

const encodePath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

/** `null` = there is no such file. Stops reading as soon as the file turns out to be too big. */
export async function download(bucket: string, path: string, maxBytes: number): Promise<Uint8Array | 'too_big' | null> {
  const response = await call(`/storage/v1/object/${encodeURIComponent(bucket)}/${encodePath(path)}`, {
    headers: headersFor(serviceKey()),
  });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 404 || response.status === 400) return null;
    throw broken(`storage answered ${response.status}`);
  }
  return await readUpTo(response.body, maxBytes) ?? 'too_big';
}

export async function removeFiles(bucket: string, paths: string[]): Promise<void> {
  const response = await call(`/storage/v1/object/${encodeURIComponent(bucket)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', ...headersFor(serviceKey()) },
    body: JSON.stringify({ prefixes: paths }),
  });
  const text = await response.text();
  if (!response.ok) throw broken(`storage refused to delete (${response.status})`, text.slice(0, 300));
}

/** `null` = longer than allowed. Never trusts the `Content-Length` header. */
export async function readUpTo(body: ReadableStream<Uint8Array> | null, max: number): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = [];
  let size = 0;
  if (body) {
    for await (const part of body) {
      size += part.byteLength;
      if (size > max) return null;
      parts.push(part);
    }
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.byteLength;
  }
  return whole;
}
