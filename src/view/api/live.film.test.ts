import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { FILM } from '../config/business';
import { ApiError, type ErrorDetails } from './contract';
import { createLive } from './live';
import type { LiveAuth } from './session';

type Answer = number | null | 'waits';
const about = { seconds: 7.4, width: 720, height: 1280, sound: true };
const film = new Blob([new Uint8Array(3_000)], { type: 'video/mp4' });

/** A storage that answers in this order; `null` = the connection broke. */
function storage(...answers: Answer[]) {
  const sent: { path: string; headers: Record<string, string>; size: number }[] = [];
  class Request {
    upload: { onprogress?(event: { loaded: number; total: number }): void } = {};
    onloadend?(): void;
    status = 0;
    responseText = '';
    #headers: Record<string, string> = {};
    #path = '';
    open(_: string, url: string) { this.#path = new URL(url).pathname; }
    setRequestHeader(name: string, value: string) { this.#headers[name] = value; }
    send(file: Blob) {
      sent.push({ path: this.#path, headers: this.#headers, size: file.size });
      const answer = answers.shift() ?? null;
      queueMicrotask(() => {
        this.upload.onprogress?.({ loaded: file.size / 2, total: file.size });
        if (answer === 'waits') return;
        if (answer !== null) {
          this.upload.onprogress?.({ loaded: file.size, total: file.size });
          this.status = answer === 200 ? 200 : 400;
          this.responseText = JSON.stringify(answer === 200 ? { Key: 'x' } : { statusCode: String(answer) });
        }
        this.onloadend?.();
      });
    }
    abort() { queueMicrotask(() => this.onloadend?.()); }
  }
  globalThis.XMLHttpRequest = Request as unknown as typeof XMLHttpRequest;
  const auth = { token: async () => 'token', onChange: () => () => {}, rejected: async () => {} } as unknown as LiveAuth;
  return { media: createLive({ url: 'https://baza.test', key: 'klucz', auth }).media, sent };
}
afterEach(() => { delete (globalThis as { XMLHttpRequest?: unknown }).XMLHttpRequest; });
const refusal = <C extends keyof ErrorDetails>(code: C, details: ErrorDetails[C]) => (error: unknown) => {
  assert.ok(error instanceof ApiError, String(error));
  assert.deepEqual([error.code, error.details], [code, details]);
  return true;
};

test('a film goes to its own bucket under a random name, and says how much of it is gone', async () => {
  const { media, sent } = storage(200);
  const parts: number[] = [];
  const done = await media.uploadFilm(film, about, { onProgress: (part) => parts.push(part) });
  assert.match(done.ref, /^film\/story\/[0-9a-f-]{36}\.mp4$/);
  assert.deepEqual({ ...done, ref: '' }, { ref: '', ...about });
  assert.deepEqual(parts, [0.5, 1]);
  assert.equal(sent[0]?.path, `/storage/v1/object/${done.ref}`);
  assert.deepEqual([sent[0]?.headers['content-type'], sent[0]?.headers.authorization, sent[0]?.size], ['video/mp4', 'Bearer token', 3_000]);
  assert.equal(await media.url(done.ref), `https://baza.test/storage/v1/object/public/${done.ref}`);
});

test('a broken connection is tried once more, under the same name; what has already arrived is a success', async () => {
  const { media, sent } = storage(null, 409);
  const done = await media.uploadFilm(film, about);
  assert.equal(sent.length, 2);
  assert.equal(sent[0]?.path, sent[1]?.path);
  assert.match(done.ref, /^film\//);
  await assert.rejects(storage(null, null).media.uploadFilm(film, about), (error: unknown) => error instanceof ApiError && error.code === 'offline');
});

test('refusals say what is wrong, and too much never leaves the phone', async () => {
  await assert.rejects(storage(413).media.uploadFilm(film, about), refusal('invalid', { fields: { video: 'too_big' } }));
  await assert.rejects(storage(415).media.uploadFilm(film, about), refusal('invalid', { fields: { video: 'format' } }));
  await assert.rejects(storage(403).media.uploadFilm(film, about), refusal('limit', { what: 'films', max: FILM.perDay, retryAt: null }));
  const { media, sent } = storage(200);
  await assert.rejects(media.uploadFilm(film, { ...about, seconds: 16 }), refusal('invalid', { fields: { video: 'too_long' } }));
  await assert.rejects(media.uploadFilm({ size: FILM.bytes + 1 } as Blob, about), refusal('invalid', { fields: { video: 'too_big' } }));
  assert.equal(sent.length, 0);
});

test('stopped half-way it stops, and is not tried again', async () => {
  const { media, sent } = storage('waits');
  const stop = new AbortController();
  const going = media.uploadFilm(film, about, { signal: stop.signal, onProgress: () => stop.abort() });
  await assert.rejects(going, { name: 'AbortError' });
  assert.equal(sent.length, 1);
});
