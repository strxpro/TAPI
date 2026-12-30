import 'server-only';
import { ApiError, methodInfo, rpcName, type ArgsOf, type ErrorCode, type ErrorDetails, type MethodName, type ResultOf } from '@tapi/api/contract';
import { database } from '@/lib/env';

const CODES: Record<ErrorCode, true> = {
  not_signed_in: true, not_allowed: true, not_found: true, invalid: true, limit: true, too_soon: true, expired: true,
  already_used: true, no_points: true, alcohol: true, closed: true, full: true, conflict: true, offline: true, server: true,
};
const isCode = (value: unknown): value is ErrorCode => typeof value === 'string' && value in CODES;
const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const broken = (ref: string | null = null): ApiError => new ApiError('server', { ref });
const failure = (code: ErrorCode, details: unknown): ApiError => new ApiError(code, (record(details) ?? {}) as unknown as ErrorDetails[ErrorCode]);

/** What PostgREST sends for `raise exception … detail = '<JSON>'`. */
function raised(body: unknown): ApiError {
  const error = record(body);
  if (!error || !isCode(error.message)) return broken();
  try {
    return failure(error.message, typeof error.details === 'string' ? JSON.parse(error.details) : {});
  } catch {
    return failure(error.message, {});
  }
}

interface RpcOptions {
  /** Seconds a good answer may be reused. Left out = always fresh. */
  keep?: number;
  onceKey?: string;
  /** Only for deleting an account: the session of that one request. */
  token?: string;
}

export async function rpc<M extends MethodName>(method: M, args: ArgsOf<M>, { keep, onceKey, token }: RpcOptions = {}): Promise<ResultOf<M>> {
  if (!database) throw broken('no-database');
  const info = methodInfo(method);
  const key = info.kind === 'write' && info.once ? (onceKey ?? crypto.randomUUID()) : null;
  let response: Response;
  try {
    response = await fetch(`${database.url}/rest/v1/rpc/${rpcName(method)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: database.key,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ p: key ? { ...args, onceKey: key } : args }),
      signal: AbortSignal.timeout(8_000),
      ...(keep ? { next: { revalidate: keep, tags: [method] } } : { cache: 'no-store' }),
    });
  } catch {
    throw new ApiError('offline', {});
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw raised(body);
  // A `counted` method answers with the failure instead of raising it.
  const wire = record(record(body)?.error);
  if (wire && isCode(wire.code)) throw failure(wire.code, wire.details);
  return body as ResultOf<M>;
}
