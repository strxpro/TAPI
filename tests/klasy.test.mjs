/** Two folders that know nothing of each other may not describe one class (tools/klasy.mjs). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classesOf, sharedNames } from '../tools/klasy.mjs';

/** A pretended view: file → what it imports (`lazy:` for import()), and the text of its styles. */
function names(files, css) {
  const inputs = Object.fromEntries(Object.entries(files).map(([file, list]) => [
    file, { imports: list.map((path) => ({ path: path.replace('lazy:', ''), kind: path.startsWith('lazy:') ? 'dynamic-import' : 'import-statement' })) },
  ]));
  for (const file of Object.keys(css)) inputs[file] = { imports: [] };
  return sharedNames({ inputs }, (file) => css[file]).map(({ name }) => name);
}
const GUEST = 'src/view/guest/start';
const ADMIN = 'src/view/admin/send';
const apart = { 'src/view/main.tsx': [`lazy:${GUEST}/S.tsx`, `lazy:${ADMIN}/S.tsx`], [`${GUEST}/S.tsx`]: [`${GUEST}/s.css`], [`${ADMIN}/S.tsx`]: [`${ADMIN}/s.css`] };
const with2 = (one, two) => ({ [`${GUEST}/s.css`]: one, [`${ADMIN}/s.css`]: two });

test('the accident that squeezed the preview of a notification is caught', () => {
  assert.deepEqual(names(apart, with2('.ws-phone { width: 104px; }', '.ws-phone > .k-skin { color: red; }')), ['ws-phone']);
  assert.deepEqual(names(apart, with2('.a, .b:active { top: 0; }', '@media (max-width: 9px) { .b[data-x] { top: 1px; } }')), ['b']);
});

test('a class of a stylesheet that the screen loads too is meant', () => {
  const together = { ...apart, [`${ADMIN}/S.tsx`]: [`${ADMIN}/s.css`, `${GUEST}/s.css`] };
  assert.deepEqual(names(together, with2('.t-bubble { top: 0; }', '.t-bubble { top: 1px; }')), []);
});

test('two folders may add to a class of a third one that both load', () => {
  const sun = 'src/view/biz/sun.css';
  const three = { ...apart, [`${GUEST}/S.tsx`]: [`${GUEST}/s.css`, sun], [`${ADMIN}/S.tsx`]: [`${ADMIN}/s.css`, sun] };
  const both = with2('.su-top > b { top: 0; }', '.su-top > i { top: 1px; }');
  assert.deepEqual(names(three, { ...both, [sun]: '.su-top { top: 0; }' }), []);
  assert.deepEqual(names(three, { ...both, [sun]: '.su { top: 0; }' }), ['su-top']);
});

test('speaking of a class only inside your own is meant', () => {
  assert.deepEqual(names(apart, with2('.dots { top: 0; }', '.mine > .dots { top: 1px; } .mine :is(.x, .dots) { top: 2px; } .dots.mine { top: 3px; }')), []);
});

test('classes of the kit may be extended, not described again', () => {
  const kit = { 'src/view/main.tsx': ['src/view/kit/kit.css', `lazy:${GUEST}/S.tsx`], [`${GUEST}/S.tsx`]: [`${GUEST}/s.css`] };
  assert.deepEqual(names(kit, { 'src/view/kit/kit.css': '.k-chip { top: 0; } .k-row { top: 0; }', [`${GUEST}/s.css`]: '.k-chip > b { top: 1px; } .k-row { top: 1px; }' }), ['k-row']);
});

test('comments, addresses and texts are not classes', () => {
  assert.deepEqual([...classesOf('/* .no { } */ .yes { background: url(a.png); content: ".nor"; } @media print { .also { top: 0; } }').keys()], ['yes', 'also']);
});
