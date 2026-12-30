/** A small outside world: every request of a function lands here and nothing leaves the computer. */
import { isRecord } from '../_shared/db.ts';
import type { Handler } from '../_shared/http.ts';
import { forgetSecrets } from '../_shared/secret.ts';

export const SECRET = 'c'.repeat(40);

export interface Call {
  url: URL;
  method: string;
  headers: Headers;
  body: unknown;
}
type Answer = Response | unknown;
export interface World {
  calls: Call[];
  /** Calls whose address contains this. */
  to(part: string): Call[];
}

export const pgError = (code: string, details: unknown, status = 400): Response =>
  Response.json({ code: 'P0001', message: code, details: JSON.stringify(details), hint: null }, { status });

async function bodyOf(request: Request): Promise<unknown> {
  const stream = request.headers.get('content-encoding') === 'gzip'
    ? request.body?.pipeThrough(new DecompressionStream('gzip'))
    : request.body;
  const text = await new Response(stream ?? null).text();
  return text ? JSON.parse(text) : null;
}

/** `answers`: a part of the address → what comes back. An address nobody expects fails the test. */
export async function inWorld(
  answers: Record<string, (call: Call) => Answer | Promise<Answer>>,
  work: (world: World) => Promise<void>,
  env: Record<string, string> = {},
): Promise<void> {
  const all: Record<string, string> = {
    SUPABASE_URL: 'http://db.test',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-key',
    CRON_SECRET: SECRET,
    ...env,
  };
  const before = new Map(Object.keys(all).map((name) => [name, Deno.env.get(name)]));
  for (const [name, value] of Object.entries(all)) value ? Deno.env.set(name, value) : Deno.env.delete(name);
  forgetSecrets();

  const real = globalThis.fetch;
  const realError = console.error;
  console.error = () => {};
  const calls: Call[] = [];
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const call: Call = {
      url: new URL(request.url),
      method: request.method,
      headers: request.headers,
      body: await bodyOf(request),
    };
    calls.push(call);
    const key = Object.keys(answers).find((part) => request.url.includes(part));
    if (!key) {
      if (request.url.endsWith('/rpc/get_secret')) return Response.json(null);
      throw new Error(`unexpected request: ${request.url}`);
    }
    const answer = await answers[key]?.(call);
    return answer instanceof Response ? answer : Response.json(answer ?? null);
  };
  try {
    await work({ calls, to: (part) => calls.filter(({ url }) => url.href.includes(part)) });
  } finally {
    globalThis.fetch = real;
    console.error = realError;
    for (const [name, value] of before) value === undefined ? Deno.env.delete(name) : Deno.env.set(name, value);
  }
}

export async function post(handler: Handler, body: unknown, headers: Record<string, string> = {}) {
  const response = await handler(
    new Request('http://edge.test/', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }),
  );
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) as unknown : null };
}
export const tick = (handler: Handler) => post(handler, {}, { 'x-cron-secret': SECRET });

/** The `p` of a database call. */
export function argsOf(call: Call | undefined): Record<string, unknown> {
  const p = isRecord(call?.body) ? call.body.p : null;
  if (!isRecord(p)) throw new Error('no arguments');
  return p;
}

export const gemini = (value: unknown, finishReason = 'STOP') => ({
  candidates: [{ finishReason, content: { parts: [{ text: typeof value === 'string' ? value : JSON.stringify(value) }] } }],
});
