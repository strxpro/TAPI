import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Opened } from './protocol';
import { DEFAULT_PREFS, FEEL_EVERY, isFromTalk, Mailbox, Pacer, placeRefusal, readPrefs } from './rules';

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

test('touch and sound cross the bridge at most once in 60 ms, and what matters more is not lost', () => {
  let now = 0;
  const timers: { at: number; then: () => void }[] = [];
  const sent: [number, string][] = [];
  const pacer = new Pacer<string>(FEEL_EVERY, {
    send: (what) => sent.push([now, what]),
    now: () => now,
    wait: (ms, then) => timers.push({ at: now + ms, then }),
    outranks: (newer, older) => newer.length >= older.length,
  });
  const until = (ms: number) => {
    for (;;) {
      const next = timers.filter(({ at }) => at <= ms).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers.splice(timers.indexOf(next), 1);
      now = next.at;
      next.then();
    }
    now = ms;
  };
  const say = (at: number, what: string) => (until(at), pacer.offer(what));

  say(0, 'tap');
  assert.deepEqual(sent, [[0, 'tap']], 'the first one does not wait');
  say(10, 'stamp');
  say(30, 'tooth');
  say(50, 'tic');
  until(200);
  assert.deepEqual(sent.splice(0), [[0, 'tap'], [60, 'tooth']], 'the newest of the equal');
  say(300, 'tap');
  say(310, 'celebration');
  say(320, 'tic');
  until(500);
  assert.deepEqual(sent.splice(0), [[300, 'tap'], [360, 'celebration']], 'a tooth does not push it out');

  // A wheel that spins: a tooth every 16 ms.
  for (let t = 600; t <= 1600; t += 16) say(t, 'tic');
  until(1700);
  assert.ok(sent.length >= 15 && sent.length <= 18, String(sent.length));
  for (let i = 1; i < sent.length; i++) assert.ok(sent[i]![0] - sent[i - 1]![0] >= FEEL_EVERY);

  sent.length = 0;
  say(2000, 'tap');
  say(2010, 'tap');
  pacer.forget();
  until(2200);
  assert.deepEqual(sent, [[2000, 'tap']], 'what was stopped does not come later');
});
