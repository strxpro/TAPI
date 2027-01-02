/**
 * Files, the way the phone sends and opens them: supabase-js and the live engine against the policies of
 * 0017_magazyn.sql. The rules themselves are tested line by line in supabase/tests/magazyn.sql.
 */
import assert from 'node:assert/strict';
import { globSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { createLive } from '../../src/view/api/live.ts';
import { LiveAuth } from '../../src/view/api/session.ts';
import { memoryNotes, memoryVault } from '../../src/view/api/storage.ts';
import { LIMITS, TERMS } from '../../src/view/config/business.ts';
import { databaseFor, hasPostgres, prepareDatabase, startShim } from './shim.mjs';

const DATABASE = databaseFor('magazyn');
const ready = await hasPostgres();

describe('files', { skip: ready ? false : 'no PostgreSQL to test on' }, () => {
  let shim;
  const people = {};
  const jpeg = (size = 3) => new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
  const name = (purpose) => `${purpose}/${crypto.randomUUID()}.jpg`;
  const send = (who, bucket, path, file = jpeg(), options = {}) =>
    people[who].storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: '31536000', ...options });

  before(async () => {
    await prepareDatabase(DATABASE, ['supabase/tests/supabase.sql', ...globSync('supabase/migrations/*.sql').sort()]);
    shim = await startShim({ database: DATABASE });
    for (const who of ['ola', 'jan']) {
      const auth = new LiveAuth({ url: shim.url, key: shim.key, vault: memoryVault(), notes: memoryNotes() });
      await auth.sendCode(`${who}@test.pl`, 'pl');
      const { personId } = await auth.verifyCode(`${who}@test.pl`, shim.codes.get(`${who}@test.pl`));
      const { storage } = createClient(shim.url, shim.key, { accessToken: () => auth.token(), auth: { persistSession: false } });
      people[who] = { id: personId, storage, media: createLive({ url: shim.url, key: shim.key, auth }).media };
    }
    await shim.sql('update public.profiles set terms_version = $1', [TERMS.guest]);
  });
  after(() => shim?.close());

  test('a public picture opens by its address, a second one under the same name is refused', async () => {
    const path = name('avatar');
    assert.equal((await send('ola', 'public', path)).error, null);
    assert.equal((await fetch(await people.jan.media.url(`public/${path}`))).status, 200);
    assert.equal((await send('ola', 'public', path)).error.statusCode, '409');
    assert.equal((await send('ola', 'public', path, jpeg(), { upsert: true })).error.statusCode, '403');
    assert.equal((await send('jan', 'public', path, jpeg(), { upsert: true })).error.statusCode, '403');
  });

  test('too big, not a picture, not my place', async () => {
    assert.equal((await send('ola', 'public', name('avatar'), jpeg(LIMITS.photoBytes + 1))).error.statusCode, '413');
    assert.equal((await send('ola', 'public', name('avatar'), new Blob(['<svg/>'], { type: 'image/svg+xml' }))).error.statusCode, '415');
    assert.equal((await send('ola', 'public', name('venue'))).error.statusCode, '403');
    assert.equal((await send('ola', 'public', name('document'))).error.statusCode, '403');
  });

  test('a document opens for its sender only, and lists show nobody else’s files', async () => {
    const path = name('document');
    assert.equal((await send('ola', 'private', path)).error, null);
    assert.equal((await fetch(await people.ola.media.url(`private/${path}`))).status, 200);
    await assert.rejects(people.jan.media.url(`private/${path}`), { code: 'not_found' });
    assert.deepEqual((await people.jan.storage.from('private').list('document')).data, []);
    assert.equal((await people.ola.storage.from('private').list('document')).data.length, 1);
    assert.deepEqual((await people.jan.storage.from('public').list('avatar')).data, []);
    assert.deepEqual((await people.ola.storage.from('private').remove([path])).data, []);
    assert.equal((await fetch(await people.ola.media.url(`private/${path}`))).status, 200, 'still there');
  });

  test('a photo from the evening stays sealed until the morning, also for its author', async () => {
    const [{ id: room }] = await shim.sql("insert into public.rooms (name, code, starts_at, reveal_at) values ('Wieczór', 'PLIKI222', now(), now() + interval '8 hours') returning id");
    await shim.sql('insert into public.room_members (room_id, user_id, owner) values ($1, $2, true), ($1, $3, false)', [room, people.ola.id, people.jan.id]);
    const path = name('room');
    assert.equal((await send('ola', 'private', path)).error, null);
    await shim.sql("insert into public.room_photos (room_id, user_id, photo) values ($1, $2, jsonb_build_object('id', gen_random_uuid(), 'ref', 'private/' || $3::text, 'width', 8, 'height', 8, 'color', '#000000', 'focal', '{\"x\":0.5,\"y\":0.5}'::jsonb))", [room, people.ola.id, path]);
    for (const who of ['ola', 'jan']) await assert.rejects(people[who].media.url(`private/${path}`), { code: 'not_found' }, who);
    assert.deepEqual((await people.ola.storage.from('private').list('room')).data, []);
    await shim.sql("update public.rooms set reveal_at = now() - interval '1 second' where id = $1", [room]);
    for (const who of ['ola', 'jan']) assert.equal((await fetch(await people[who].media.url(`private/${path}`))).status, 200, who);
  });

  test('the address of a private photo dies soon after it was asked for', async () => {
    const path = name('document');
    assert.equal((await send('ola', 'private', path)).error, null);
    await people.ola.media.url(`private/${path}`);
    const { body } = shim.log.findLast((one) => one.path.includes('/object/sign/'));
    assert.ok(JSON.parse(body).expiresIn <= 600, body);
  });

  test('too many photos in one day: the person hears that, not that something broke', async () => {
    // What a phone does before sending: no pictures in Node, so the drawing is played by a stand-in.
    const before = { createImageBitmap: globalThis.createImageBitmap, document: globalThis.document };
    const paint = { fillRect() {}, drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(256) }) };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8, close() {} });
    globalThis.document = { createElement: () => ({ getContext: () => paint, toBlob: (done) => done(jpeg()) }) };
    try {
      assert.match((await people.jan.media.upload(jpeg(), 'avatar')).ref, /^public\/avatar\//);
      let refused = null;
      for (let i = 0; i < 80 && !refused; i++) refused = (await send('jan', 'public', name('avatar'))).error;
      assert.equal(refused?.statusCode, '403');
      await assert.rejects(people.jan.media.upload(jpeg(), 'avatar'), (error) => error.code === 'limit' && error.details.what === 'photos');
    } finally {
      Object.assign(globalThis, before);
    }
  });
});
