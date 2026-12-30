import assert from 'node:assert/strict';
import test from 'node:test';
import { TALK } from '../config/business';
import { ApiError, type ErrorDetails } from './contract';
import { createLive } from './live';
import type { LiveAuth } from './session';

const M4A = Uint8Array.from([0, 0, 0, 28, ...new TextEncoder().encode('ftypM4A '), 0, 0, 0, 0]);
const WEBM = Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3]);
const wave = Array.from({ length: TALK.waveBars }, (_, i) => i * 2);
const about = { seconds: 7, wave };

/** A storage that answers in this order; `null` = the connection broke. */
function storage(...answers: (number | null)[]) {
  const sent: { path: string; type: string; size: number }[] = [];
  const auth = { token: async () => 'token', onChange: () => () => {}, rejected: async () => {} } as unknown as LiveAuth;
  const { media } = createLive({
    url: 'https://baza.test',
    key: 'klucz',
    auth,
    async fetch(input, init) {
      const file = [...(init?.body as FormData).values()].find((value) => value instanceof Blob);
      sent.push({ path: new URL(String(input)).pathname, type: file?.type ?? '', size: file?.size ?? 0 });
      const status = answers.shift() ?? null;
      if (status === null) throw new TypeError('Failed to fetch');
      return Response.json(status === 200 ? { Key: 'x', Id: 'y' } : { statusCode: String(status), error: 'x', message: 'x' }, { status: status === 200 ? 200 : 400 });
    },
  });
  return { media, sent };
}
const refusal = <C extends keyof ErrorDetails>(code: C, details: ErrorDetails[C]) => (error: unknown) => {
  assert.ok(error instanceof ApiError, String(error));
  assert.deepEqual([error.code, error.details], [code, details]);
  return true;
};

test('a recording goes to the private bucket under a random name, with a plain type', async () => {
  const { media, sent } = storage(200, 200);
  const first = await media.uploadVoice(new Blob([M4A], { type: 'audio/mp4;codecs=mp4a.40.2' }), about);
  const second = await media.uploadVoice(new Blob([WEBM]), about);
  assert.match(first.ref, /^private\/talk\/[0-9a-f-]{36}\.m4a$/);
  assert.match(second.ref, /^private\/talk\/[0-9a-f-]{36}\.webm$/);
  assert.deepEqual([first.seconds, first.wave], [7, wave]);
  assert.deepEqual(sent, [
    { path: `/storage/v1/object/${first.ref}`, type: 'audio/mp4', size: M4A.length },
    { path: `/storage/v1/object/${second.ref}`, type: 'audio/webm', size: WEBM.length },
  ]);
});

test('what is not a recording never leaves the phone', async () => {
  const { media, sent } = storage();
  const good = new Blob([M4A]);
  const cases: [Blob, { seconds: number; wave: number[] }, 'format' | 'too_big'][] = [
    [new Blob(['<svg onload=alert(1)>'], { type: 'audio/mp4' }), about, 'format'],
    [new Blob([M4A, new Uint8Array(TALK.voiceBytes)]), about, 'too_big'],
    [good, { seconds: 0, wave }, 'format'],
    [good, { seconds: 61, wave }, 'format'],
    [good, { seconds: 3.5, wave }, 'format'],
    [good, { seconds: 3, wave: wave.slice(1) }, 'format'],
    [good, { seconds: 3, wave: [...wave.slice(1), 101] }, 'format'],
  ];
  for (const [file, shape, reason] of cases) await assert.rejects(media.uploadVoice(file, shape), refusal('invalid', { fields: { voice: reason } }));
  assert.deepEqual(sent, []);
});

test('a lost answer is asked again under the same name, and "already there" means it got through', async () => {
  const { media, sent } = storage(null, 409);
  const { ref } = await media.uploadVoice(new Blob([M4A]), about);
  assert.equal(sent.length, 2);
  assert.ok(sent.every(({ path }) => path.endsWith(ref)));
});

test('refusals of the storage in our words', async () => {
  const send = (...answers: (number | null)[]) => storage(...answers).media.uploadVoice(new Blob([M4A]), about);
  await assert.rejects(send(413), refusal('invalid', { fields: { voice: 'too_big' } }));
  await assert.rejects(send(415), refusal('invalid', { fields: { voice: 'format' } }));
  await assert.rejects(send(403), refusal('limit', { what: 'messages', max: TALK.voicesPerDay, retryAt: null }));
  await assert.rejects(send(500), (error) => error instanceof ApiError && error.code === 'server');
  await assert.rejects(send(null, null), refusal('offline', {}));
});
