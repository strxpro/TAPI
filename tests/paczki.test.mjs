/**
 * The packs of the document (tools/packs.mjs) open in every web view, also in one that lacks the newer parts of
 * the browser: DecompressionStream (iOS 16.4), Uint8Array.fromBase64 (iOS 18.2), fetch() of a data: address.
 */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { packed } from '../tools/packs.mjs';

const LOADER = readFileSync('tools/packs-loader.js', 'utf8');

/** The loader in a pretended document with one text pack. */
function open(text, { base64 = false, stream = true, data = true }) {
  const holder = { textContent: text, dataset: { kind: 'text' }, remove() {} };
  class Bytes extends Uint8Array {
    static get [Symbol.species]() {
      return Uint8Array;
    }
  }
  if (base64) Bytes.fromBase64 = (from) => new Uint8Array(Buffer.from(from, 'base64'));
  else Bytes.fromBase64 = undefined;
  const world = { DecompressionStream: stream ? DecompressionStream : undefined };
  const refuse = () => Promise.reject(new TypeError('Load failed'));
  new Function('globalThis', 'document', 'Uint8Array', 'DecompressionStream', 'fetch', LOADER.replace('__NEEDS__', '{"a":[]}'))(
    world, { getElementById: () => holder }, Bytes, world.DecompressionStream, data ? fetch : refuse,
  );
  return world.__tapi.load('a', 'default');
}

const VIEWS = {
  'iOS 18.2 and newer': { base64: true },
  'iOS 16.4': {},
  'no DecompressionStream': { stream: false },
  'no fetch of data: either': { stream: false, data: false },
  'fetch of data: refused, the rest works': { data: false },
};

const TEXTS = {
  short: 'tapi',
  'nothing at all': '',
  'one letter many times': 'a'.repeat(70_000),
  'words of three languages and other scripts': 'Zażółć gęślą jaźń. Perché no? “TAPI” 🏰 渋谷 '.repeat(300),
  'nothing to shorten': randomBytes(90_000).toString('latin1'),
  'a whole library': readFileSync('node_modules/three/build/three.core.js', 'utf8'),
};

for (const [name, view] of Object.entries(VIEWS)) {
  test(`packs open: ${name}`, async () => {
    for (const [what, text] of Object.entries(TEXTS)) {
      const read = await open(packed(text), view);
      assert.ok(read === text, `${what}: ${read.length} znaków zamiast ${text.length}`);
    }
  });
}

test('a broken pack says so instead of hanging or giving rubbish', async () => {
  const good = packed(TEXTS['a whole library']);
  for (const view of Object.values(VIEWS)) {
    await assert.rejects(open(good.slice(0, good.length / 8), view));
    await assert.rejects(open(Buffer.alloc(900, 0xff).toString('base64'), view));
  }
});
