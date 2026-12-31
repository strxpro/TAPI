import assert from 'node:assert/strict';
import test from 'node:test';
import { MENU_SCAN } from '../config/business';
import { ApiError } from './contract';
import { bench } from './demo/testing';
import { createLive } from './live';
import type { LiveAuth } from './session';

const pdf = (size = 200) => new Blob(['%PDF-1.7\n'.padEnd(size, ' ')], { type: 'application/octet-stream' });
const tooBig = (error: unknown) => error instanceof ApiError && error.code === 'invalid' && JSON.stringify(error.details) === '{"fields":{"photo":"too_big"}}';

test('a menu card as a PDF is sent as it is, to the private bucket', async () => {
  const sent: { path: string; type: string; size: number }[] = [];
  const auth = { token: async () => 'token', onChange: () => () => {}, rejected: async () => {} } as unknown as LiveAuth;
  const { media } = createLive({
    url: 'https://baza.test', key: 'klucz', auth,
    async fetch(input, init) {
      const file = [...(init?.body as FormData).values()].find((value) => value instanceof Blob);
      sent.push({ path: new URL(String(input)).pathname, type: file?.type ?? '', size: file?.size ?? 0 });
      return Response.json({ Key: 'x', Id: 'y' });
    },
  });
  const { ref } = await media.upload(pdf(), 'menu_scan');
  assert.match(ref, /^private\/menu_scan\/[0-9a-f-]{36}\.pdf$/);
  assert.deepEqual(sent, [{ path: `/storage/v1/object/${ref}`, type: 'application/pdf', size: 200 }]);
  await assert.rejects(media.upload(pdf(MENU_SCAN.pdfBytes + 1), 'menu_scan'), tooBig);
  assert.equal(sent.length, 1);
});

test('the demo checks a PDF the same way and keeps nothing of it', async () => {
  const b = await bench();
  await b.enter('Ania');
  const before = b.storage.size;
  assert.match((await b.api.media.upload(pdf(), 'menu_scan')).ref, /^private\/menu_scan\/.+\.pdf$/);
  await assert.rejects(b.api.media.upload(pdf(MENU_SCAN.pdfBytes + 1), 'menu_scan'), tooBig);
  // Anywhere else it is not a picture.
  await assert.rejects(b.api.media.upload(new Blob(['%PDF-1.7'], { type: 'application/pdf' }), 'menu'), (error) => error instanceof ApiError && error.code === 'invalid');
  assert.equal([...b.storage.keys()].filter((key) => key.startsWith('demo.file.')).length, 0);
  assert.equal(b.storage.size, before);
});
