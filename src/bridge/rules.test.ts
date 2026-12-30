import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Opened } from './protocol';
import { DEFAULT_PREFS, isFromTalk, Mailbox, placeRefusal, readPrefs } from './rules';

test('damaged settings of the shell do not stop the app from starting', () => {
  for (const saved of ['', '{', 'null', '7', '[]', '{"feel":null}', '{"theme":"pink","locale":"de"}']) assert.deepEqual(readPrefs(saved), DEFAULT_PREFS, saved);
  assert.deepEqual(readPrefs('{"locale":"it","theme":"dark","feel":{"haptics":true,"sounds":false}}'), { locale: 'it', theme: 'dark', feel: { haptics: true, sounds: false } });
});

test('location switched off in the phone is not a refusal for the app', () => {
  assert.deepEqual(placeRefusal(false, 'blocked'), { status: 'off' });
  assert.deepEqual(placeRefusal(true, 'blocked'), { status: 'denied', permission: 'blocked' });
  assert.equal(placeRefusal(true, 'granted'), null);
});

test('a notification tapped on a phone that had killed the page still opens its place', () => {
  const tapped: Opened = { from: 'notification', link: { to: 'inbox' } };
  const link: Opened = { from: 'link', url: 'tapi://v/zorzyk' };
  const box = new Mailbox();
  box.keep(link);
  assert.deepEqual(box.take(), [link]);
  assert.deepEqual(box.take(), []);

  box.handedOver(tapped, 10_000);
  box.keep(link);
  box.viewLost(10_400);
  assert.deepEqual(box.take(), [tapped, link]);
  box.viewLost(10_500);
  assert.deepEqual(box.take(), []);

  // Read long ago: a page that dies now must not jump there again.
  box.handedOver(tapped, 20_000);
  box.viewLost(30_000);
  assert.deepEqual(box.take(), []);
});

test('opening a conversation clears its own notifications and nobody else’s', () => {
  assert.equal(isFromTalk({ to: 'talk', talkId: 't1' }, 't1'), true);
  assert.equal(isFromTalk({ to: 'room', roomId: 't1' }, 't1'), true, 'an evening is a conversation too');
  for (const link of [{ to: 'talk', talkId: 't2' }, { to: 'booking', bookingId: 't1' }, { to: 'home' }, null, 't1', undefined]) {
    assert.equal(isFromTalk(link, 't1'), false, JSON.stringify(link));
  }
});

test('the function that sends and the phone that shows call the quiet channel the same', () => {
  // On Android a channel nobody has named falls into the system's common one, and that one rings.
  const name = (file: string) => /QUIET(?:_CHANNEL)? = '(\w+)'/.exec(readFileSync(file, 'utf8'))?.[1];
  assert.ok(name('src/native/notifications.ts'));
  assert.equal(name('supabase/functions/push/handler.ts'), name('src/native/notifications.ts'));
});
