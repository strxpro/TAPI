import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import { BOOT_ID, emitScript, parseCall, replyScript, withBoot, type Boot } from './protocol';

test('only well-formed calls are read', () => {
  assert.deepEqual(parseCall('{"type":"tapi/call","id":3,"method":"app.ready"}'), { id: 3, method: 'app.ready', params: {} });
  assert.deepEqual(parseCall('{"type":"tapi/call","method":"feel.stop","params":{"id":"x"}}'), { id: null, method: 'feel.stop', params: { id: 'x' } });
  for (const raw of [
    '',
    'null',
    '[]',
    '"tapi/call"',
    '{"type":"other","method":"app.ready"}',
    '{"type":"tapi/call"}',
    '{"type":"tapi/call","method":1}',
    '{"type":"tapi/call","method":"x","id":"1);alert(1"}',
    '{"type":"tapi/call","method":"x","id":1.5}',
    '{"type":"tapi/call","method":"x","params":[]}',
    '{"type":"tapi/call","method":"x","params":null}',
  ]) {
    assert.equal(parseCall(raw), null, raw);
  }
});

test('saved texts cannot break out of the start data', () => {
  const storage = { note: '</script><img src=x onerror=alert(1)><!--', line: 'a\u2028b' };
  const html = withBoot('<body>\n<div id="root"></div></body>', { storage } as unknown as Boot);
  const json = new RegExp(`id="${BOOT_ID}">(.*?)</script>`, 's').exec(html)?.[1] ?? '';
  assert.deepEqual((JSON.parse(json) as Boot).storage, storage);
  assert.equal(html.match(/<\/script>/g)?.length, 1);
  assert.ok(!html.includes('<img'));
  assert.throws(() => withBoot('<body></body>', {} as Boot));
});

test('answers and events arrive as they were sent, also strange characters', () => {
  const got: unknown[] = [];
  const page = { window: {}, __tapiReply: (...args: unknown[]) => got.push(args), __tapiEmit: (...args: unknown[]) => got.push(args) };
  Object.assign(page.window, page);
  const text = `"');\u2028</script>\\`;
  runInNewContext(replyScript(7, true, { text }), page);
  runInNewContext(emitScript('opened', { from: 'link', url: text }), page);
  runInNewContext(replyScript(8, true, undefined), page);
  assert.equal(JSON.stringify(got), JSON.stringify([[7, true, { text }], ['opened', { from: 'link', url: text }], [8, true, null]]));
});

test('the camera over the view and a shaken phone are told the view in one line each', () => {
  const got: unknown[] = [];
  const page = { window: {}, __tapiEmit: (...args: unknown[]) => got.push(args) };
  Object.assign(page.window, page);
  runInNewContext(emitScript('covered', { covered: true }), page);
  runInNewContext(emitScript('shake', { force: 0.5 }), page);
  assert.equal(JSON.stringify(got), JSON.stringify([['covered', { covered: true }], ['shake', { force: 0.5 }]]));
});
