import assert from 'node:assert/strict';
import test from 'node:test';
import { TOWN } from '../../config/business';
import { openAtlas } from './atlas';
import { TownChoice, type Reading } from './choice';
import { FIRST_TOWN } from './first';

function phone(saved: Record<string, string> = {}) {
  const written = new Map(Object.entries(saved));
  const make = (atlas = () => Promise.resolve(openAtlas())) =>
    new TownChoice({ get: (key) => written.get(key) ?? null, set: async (key, value) => void (value === null ? written.delete(key) : written.set(key, value)) }, 'town', atlas);
  return { written, make };
}
const reads = (lat: number, lng: number) => async (): Promise<Reading> => ({ status: 'ok', lat, lng });

test('starts in the first town, remembers what was picked and the last few before it', async () => {
  const { make } = phone();
  const choice = make();
  assert.deepEqual(choice.state(), { town: FIRST_TOWN, source: 'default', recent: [] });
  assert.equal(await choice.set('it-bologna'), true);
  // Nobody chose Kraków, so it is not a town „ostatnio”.
  assert.deepEqual(choice.state().recent, []);
  for (const id of ['pl-gdansk', 'it-roma', 'it-bologna', 'pl-skoczow', 'pl-lodz', 'pl-hel', 'it-pisa']) await choice.set(id);
  const again = make().state();
  assert.equal(again.town.id, 'it-pisa');
  assert.deepEqual(again.recent.map(({ id }) => id), ['pl-hel', 'pl-lodz', 'pl-skoczow', 'it-bologna', 'it-roma']);
  assert.equal(again.recent.length, TOWN.recent);
  assert.equal(await choice.set('it-atlantide'), false);
  assert.equal(choice.state().town.id, 'it-pisa');
});

test('from the location: only the town is written down, never the place', async () => {
  const { make, written } = phone();
  const choice = make();
  assert.equal(await choice.find(reads(44.493811, 11.343033)), 'ok');
  assert.equal(choice.state().town.id, 'it-bologna');
  assert.equal(choice.state().source, 'gps');
  assert.doesNotMatch([...written.values()].join(), /44\.4938|11\.3430/);
});

test('from the location: every way it can fail leaves the town as it was', async () => {
  const { make } = phone();
  const choice = make();
  assert.equal(await choice.find(async () => ({ status: 'denied' })), 'denied');
  assert.equal(await choice.find(async () => ({ status: 'off' })), 'disabled');
  assert.equal(await choice.find(async () => ({ status: 'timeout' })), 'failed');
  assert.equal(await choice.find(() => Promise.reject(new Error('bridge'))), 'failed');
  assert.equal(await choice.find(reads(48.8566, 2.3522)), 'abroad');
  assert.equal(await make(() => Promise.reject(new Error('pack'))).find(reads(50.06, 19.94)), 'failed');
  assert.equal(choice.state().source, 'default');
});

test('the town of the account comes only to a phone where nobody has chosen', async () => {
  const bologna = openAtlas().get('it-bologna');
  assert.ok(bologna);
  const fresh = phone().make();
  fresh.adopt(bologna);
  assert.equal(fresh.state().town.id, 'it-bologna');
  const used = phone().make();
  await used.set('pl-lodz');
  used.adopt(bologna);
  assert.equal(used.state().town.id, 'pl-lodz');
});

test('a broken note is as good as none', () => {
  for (const town of ['{', 'null', '[]', '{"town":{"id":"pl-lodz"},"source":"typed"}', '{"town":7,"source":"gps","recent":3}']) assert.equal(phone({ town }).make().state().source, 'default', town);
});
