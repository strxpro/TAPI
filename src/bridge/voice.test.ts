import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TALK } from '../view/config/business';
import type { Permission } from './protocol';
import { Booth, levelOf, secondsOf, Take, VOICE, voiceMime, waveOf, type Microphone } from './voice';

test('the bridge records exactly what the rules of a conversation allow', () => {
  assert.deepEqual([VOICE.maxSeconds, VOICE.maxBytes, VOICE.bars], [TALK.voiceSeconds, TALK.voiceBytes, TALK.waveBars]);
  const minute = (VOICE.bitRate / 8) * VOICE.maxSeconds;
  assert.ok(minute * 1.2 < VOICE.maxBytes, `a full minute fits with room to spare: ${minute}`);
});

test('silence is 0, a shout is 100, louder is never lower', () => {
  assert.deepEqual([-160, -Infinity, NaN, -52, 0, 6].map(levelOf), [0, 0, 0, 0, 100, 100]);
  const speech = [-45, -35, -25, -15].map(levelOf);
  assert.deepEqual([...speech].sort((a, b) => a - b), speech);
  assert.ok((speech[0] ?? 0) > 5 && (speech[3] ?? 0) < 95, String(speech));
});

test('the wave has always the same number of whole bars, however long the recording', () => {
  for (const count of [0, 1, 2, 12, 47, 48, 49, 97, 750, 800]) {
    const wave = waveOf(Array.from({ length: count }, (_, i) => (i * 37) % 90));
    assert.equal(wave.length, VOICE.bars, `${count} samples`);
    assert.ok(wave.every((bar) => Number.isInteger(bar) && bar >= 0 && bar <= 100), `${count} samples: ${wave}`);
  }
});

test('the wave keeps the shape: loud where it was loud, and a whisper fills the height too', () => {
  const rising = waveOf(Array.from({ length: 480 }, (_, i) => i / 480 * 40));
  assert.equal(rising.at(-1), 100);
  assert.ok(rising.every((bar, i) => i === 0 || bar >= (rising[i - 1] ?? 0)));
  assert.ok((rising[0] ?? 100) < 5);
  const one = waveOf([0, 0, 0, 80, 0, 0]);
  assert.equal(one.indexOf(Math.max(...one)), 27, 'between the third and the fourth sixth');
});

test('nobody spoke: a hum is not stretched into a voice', () => {
  assert.deepEqual(new Set(waveOf(Array<number>(300).fill(4))), new Set([4]));
  assert.deepEqual(new Set(waveOf([])), new Set([0]));
});

test('the length is whole seconds from 1 to 60', () => {
  assert.deepEqual([0, 400, 1400, 1600, 59_700, 61_000].map(secondsOf), [1, 1, 1, 2, 60, 60]);
});

test('a file is what its first bytes say', () => {
  const bytes = (...list: (number | string)[]) => Uint8Array.from(list.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v])));
  assert.equal(voiceMime(bytes(0, 0, 0, 28, 'ftypM4A ')), 'audio/mp4');
  assert.equal(voiceMime(bytes(0x1a, 0x45, 0xdf, 0xa3, 0x9f)), 'audio/webm');
  assert.equal(voiceMime(bytes(0xff, 0xd8, 0xff, 0xe0)), null);
  assert.equal(voiceMime(bytes('<svg')), null);
  assert.equal(voiceMime(new Uint8Array()), null);
});

/** A microphone and a clock that move only when the test says so. */
function booth() {
  let ms = 0;
  let running = true;
  let tick: (() => void) | null = null;
  const log: string[] = [];
  const moments: { level: number; seconds: number }[] = [];
  const take = new Take(
    {
      read: () => ({ running, ms: running ? ms : 0, db: -30 }),
      finish: () => (log.push('finish'), Promise.resolve({ base64: 'AAAA', mime: 'audio/mp4' as const })),
      discard: () => (log.push('discard'), Promise.resolve()),
    },
    (moment) => moments.push(moment),
    (_, then) => {
      tick = then;
      return () => (tick = null);
    },
  );
  return {
    take, log, moments,
    clock: () => tick !== null,
    pass(length: number) {
      const end = ms + length;
      while (tick && running && ms < end) {
        ms += VOICE.everyMs;
        tick();
      }
    },
    /** The system takes the microphone. */
    ring() {
      running = false;
    },
    look: () => tick?.(),
  };
}

test('a recording tells its level at once and until the end', async () => {
  const b = booth();
  assert.deepEqual(b.moments, [{ level: 0, seconds: 0 }]);
  b.pass(1600);
  b.take.stop();
  assert.deepEqual(await b.take.result, { status: 'recorded', base64: 'AAAA', mime: 'audio/mp4', ms: 1600, ending: 'stopped' });
  assert.equal(b.moments.length, 21);
  assert.deepEqual(b.moments.at(-1), { level: levelOf(-30), seconds: 1.6 });
  assert.equal(b.clock(), false, 'the clock rests');
});

test('it ends by itself after a minute', async () => {
  const b = booth();
  b.pass(90_000);
  const result = await b.take.result;
  assert.ok(result.status === 'recorded' && result.ending === 'limit' && secondsOf(result.ms) === 60, JSON.stringify(result));
  assert.ok(Math.max(...b.moments.map(({ seconds }) => seconds)) <= VOICE.maxSeconds);
});

test('a call in the middle keeps what was said, also when the recorder has forgotten how long it ran', async () => {
  const b = booth();
  b.pass(4000);
  b.ring();
  b.look();
  assert.deepEqual(await b.take.result, { status: 'recorded', base64: 'AAAA', mime: 'audio/mp4', ms: 4000, ending: 'interrupted' });
});

test('a slip of the finger and a cancel leave nothing behind', async () => {
  const slip = booth();
  slip.pass(400);
  slip.take.stop();
  assert.deepEqual([await slip.take.result, slip.log], [{ status: 'short' }, ['discard']]);
  const thrown = booth();
  thrown.pass(5000);
  thrown.take.cancel();
  assert.deepEqual([await thrown.take.result, thrown.log], [{ status: 'cancelled' }, ['discard']]);
});

test('it ends once: the first ending counts', async () => {
  const b = booth();
  b.pass(2000);
  b.take.stop();
  b.take.cancel();
  b.take.interrupt();
  assert.equal((await b.take.result).status, 'recorded');
  assert.deepEqual(b.log, ['finish']);
});

test('a file that cannot be read is an error, not an empty message', async () => {
  const take = new Take(
    { read: () => ({ running: true, ms: 3000, db: -20 }), finish: () => Promise.reject(new Error('disk')), discard: () => Promise.resolve() },
    () => {},
    () => () => {},
  );
  take.stop();
  await assert.rejects(take.result, /disk/);
});

/** Microphones that note what happens to them; `wait` holds the door until `let()`. */
function studio(answer: Permission | 'mic' = 'mic') {
  const log: string[] = [];
  let let_: () => void = () => {};
  let count = 0;
  let wait = false;
  let interrupt: () => void = () => {};
  const booth = new Booth(async (interrupted) => {
    interrupt = interrupted;
    if (wait) await new Promise<void>((resolve) => (let_ = resolve));
    if (answer !== 'mic') return answer;
    const name = ++count;
    const mic: Microphone = {
      read: () => ({ running: true, ms: wait ? 40 : 5000, db: -20 }),
      finish: () => (log.push(`finish ${name}`), Promise.resolve({ base64: '', mime: 'audio/webm' as const })),
      discard: () => (log.push(`discard ${name}`), Promise.resolve()),
    };
    log.push(`open ${name}`);
    return mic;
  });
  return { booth, log, hold: () => (wait = true), speak: () => (wait = false), let: () => let_(), interrupt: () => interrupt() };
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

test('a refusal says what the permission is, and there is nothing to wait for', async () => {
  const s = studio('blocked');
  assert.deepEqual(await s.booth.start(() => {}), { status: 'denied', permission: 'blocked' });
  await assert.rejects(s.booth.result(), { code: 'invalid' });
});

test('a second recording waits until the first one has given the microphone back', async () => {
  const s = studio();
  await s.booth.start(() => {});
  const first = s.booth.result();
  await s.booth.start(() => {});
  assert.deepEqual(await first, { status: 'cancelled' });
  assert.deepEqual(s.log, ['open 1', 'discard 1', 'open 2']);
  s.booth.stop();
  assert.equal((await s.booth.result()).status, 'recorded');
});

test('a finger lifted before the microphone was ready: too short, and it says so', async () => {
  const s = studio();
  s.hold();
  const started = s.booth.start(() => {});
  await settled();
  await assert.rejects(s.booth.start(() => {}), { code: 'failed' }, 'two at once');
  s.booth.stop();
  s.let();
  assert.deepEqual(await started, { status: 'recording' });
  assert.deepEqual(await s.booth.result(), { status: 'short' });
  assert.deepEqual(s.log, ['open 1', 'discard 1']);
});

test('thrown away before the microphone was ready', async () => {
  const s = studio();
  s.hold();
  const started = s.booth.start(() => {});
  await settled();
  s.booth.stop();
  s.booth.cancel();
  s.let();
  await started;
  assert.deepEqual(await s.booth.result(), { status: 'cancelled' });
});

test('the system question puts the app aside, and the recording starts all the same', async () => {
  const s = studio();
  s.hold();
  const started = s.booth.start(() => {});
  await settled();
  s.booth.interrupt();
  s.let();
  await started;
  s.speak();
  s.interrupt();
  const result = await s.booth.result();
  assert.ok(result.status === 'recorded' && result.ending === 'interrupted');
});
