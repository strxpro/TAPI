import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pdfPage } from './paper';

test('the page is A5, the picture lies in the middle and the table points at every object', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
  const bytes = pdfPage(jpeg, { width: 1000, height: 1000 }, 'A5');
  const text = new TextDecoder('latin1').decode(bytes);
  assert.match(text, /\/MediaBox \[0 0 419\.528 595\.276\]/);
  assert.match(text, /q 419\.528 0 0 419\.528 0\.000 87\.874 cm \/P Do Q/);
  const table = Number(/startxref\n(\d+)/.exec(text)?.[1]);
  assert.ok(text.startsWith('xref', table));
  const rows = [...text.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map(([, at]) => Number(at));
  assert.equal(rows.length, 5);
  rows.forEach((at, i) => assert.ok(text.startsWith(`${i + 1} 0 obj`, at), `object ${i + 1}`));
  const start = text.indexOf('stream\n') + 7;
  assert.deepEqual([...bytes.slice(start, start + jpeg.length)], [...jpeg]);
});
