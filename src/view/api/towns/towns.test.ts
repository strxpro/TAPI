import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import { COUNTRIES, TOWN } from '../../config/business';
import { openAtlas, townName } from './atlas';
import { unpack } from './code';
import { FIRST_TOWN } from './first';
import { LIST } from './list';
import { LISTED } from '../../assets/lokale/spis';
import { OWN_NAMES, REGIONS, WITH_PLACES } from './names';

const atlas = openAtlas();
const found = (typed: string, limit?: number) => atlas.search(typed, limit).map(({ id }) => id);

test('a town with real places of ours is offered at once and comes first while typing', () => {
  assert.deepEqual([...WITH_PLACES].sort(), Object.keys(LISTED).sort());
  assert.deepEqual(atlas.withPlaces().map(({ id }) => id), [...WITH_PLACES]);
  assert.equal(found('santa')[0], 'it-santa-teresa-gallura');
  // Another town is called exactly that, but there is nothing in it yet.
  assert.equal(found('Santa Teresa')[0], 'it-santa-teresa-gallura');
  assert.equal(found('sko')[0], 'pl-skoczow');
  assert.equal(found('cie')[0], 'pl-cieszyn');
});
const at = (lat: number, lng: number) => atlas.nearest({ lat, lng })?.town.id;

test('the list: both countries, every id once, every region with a name, light enough', () => {
  const { count, regions } = unpack(LIST);
  assert.ok(count > 7_000, `${count} towns`);
  for (const country of Object.keys(COUNTRIES)) assert.ok(regions.some((region) => region.startsWith(country)), country);
  assert.deepEqual([...new Set(regions)].filter((region) => !REGIONS[region]), []);
  assert.ok(deflateSync(JSON.stringify({ LIST, OWN_NAMES, REGIONS }), { level: 9 }).length < 59 * 1024);
});

test('the first town is the one from the list', () => {
  assert.equal(TOWN.first, FIRST_TOWN.id);
  assert.deepEqual(atlas.get(TOWN.first), FIRST_TOWN);
});

test('own names of towns: three languages, and none points at nothing', () => {
  for (const [id, name] of Object.entries(OWN_NAMES)) assert.deepEqual(atlas.get(id)?.name, name, id);
  const bologna = atlas.get('it-bologna');
  assert.ok(bologna);
  assert.deepEqual(['pl', 'en', 'it'].map((locale) => townName(bologna, locale as 'pl')), ['Bolonia', 'Bologna', 'Bologna']);
  assert.equal(bologna.timezone, 'Europe/Rome');
  assert.equal(atlas.get('it-atlantide'), null);
  assert.equal(atlas.get(undefined), null);
});

test('search: any of the languages, with signs and without, the biggest first', () => {
  for (const [typed, id] of [
    ['Kraków', 'pl-krakow'], ['krakow', 'pl-krakow'], ['Cracovia', 'pl-krakow'], ['lodz', 'pl-lodz'], ['ŁÓDŹ', 'pl-lodz'], ['Rzym', 'it-roma'], ['rome', 'it-roma'], ['Roma', 'it-roma'],
    ['bolon', 'it-bologna'], ['Varsavia', 'pl-warszawa'], ['Forli', 'it-forli'], ['forlì', 'it-forli'], ["l'aquila", 'it-l-aquila'], ['laquila', 'it-l-aquila'], ['Bielsko Biała', 'pl-bielsko-biala'],
    ['bielskobiala', 'pl-bielsko-biala'], ['  San   Lazzaro ', 'it-san-lazzaro-di-savena'], ['Hel', 'pl-hel'],
  ] as const) assert.equal(found(typed)[0], id, typed);
  assert.deepEqual(found('w', 2), ['pl-warszawa', 'pl-wroclaw']);
  // A later word is enough, after those that begin with it.
  assert.ok(found('wielkopolski').includes('pl-gorzow-wielkopolski'));
  const san = atlas.search('san').filter(({ id }) => !WITH_PLACES.includes(id));
  assert.equal(san.length, TOWN.found - 1);
  assert.deepEqual(san.map(({ people }) => people), [...san.map(({ people }) => people)].sort((a, b) => b - a));
});

test('search: strange things find nothing and break nothing', () => {
  for (const typed of ['', '   ', '%', '_', '\\', "'; drop table towns; --", '🍕', '\u0000', '(((', '__proto__', 'constructor', '中文', 'ﷺ']) assert.deepEqual(found(typed), [], JSON.stringify(typed));
  const since = performance.now();
  for (let i = 0; i < 50; i++) atlas.search('san '.repeat(20_000) + i);
  assert.ok(performance.now() - since < 1_000);
});

test('a slip of the finger still finds the town, and only where nothing is called that', () => {
  const guess = (typed: string) => atlas.guess(typed).map(({ id }) => id);
  for (const id of ['pl-pszczyna', 'pl-cieszyn', 'pl-skoczow']) {
    const name = atlas.get(id)!.name.pl;
    for (const typed of [name, name.toUpperCase(), ` ${name} `, name.slice(0, 5), name.replace('ó', 'o')]) assert.equal(found(typed)[0], id, typed);
  }
  for (const [typed, id] of [
    ['Pszcyna', 'pl-pszczyna'], ['przczyna', 'pl-pszczyna'], ['pszczna', 'pl-pszczyna'], ['pszcyn', 'pl-pszczyna'], ['ciszyn', 'pl-cieszyn'], ['cieszny', 'pl-cieszyn'], ['czieszyn', 'pl-cieszyn'],
    ['skoczuw', 'pl-skoczow'], ['krakuw', 'pl-krakow'], ['bolona', 'it-bologna'],
  ] as const) {
    assert.deepEqual(found(typed), [], typed);
    assert.equal(guess(typed)[0], id, typed);
  }
  assert.ok(guess('santa tereza').includes('it-santa-teresa-gallura'));
  for (const typed of ['', 'psz', 'xqzw', '中文', "'; drop table towns; --", 'constructor']) assert.deepEqual(guess(typed), [], typed);
  const since = performance.now();
  for (let i = 0; i < 20; i++) atlas.guess('san '.repeat(20_000) + i);
  assert.ok(performance.now() - since < 1_000);
});

test('Skoczów, Cieszyn and Pszczyna: close to each other, and each keeps what is its own', () => {
  for (const [id, points] of Object.entries({
    'pl-skoczow': [[49.8009, 18.7893], [49.7866, 18.8083], [49.783, 18.77]],
    // The market, the castle, the station, Mnisztwo, and the other bank: Český Těšín is not in our list.
    'pl-cieszyn': [[49.7488, 18.6333], [49.751, 18.6265], [49.7507, 18.6384], [49.742, 18.67], [49.7461, 18.6236]],
    'pl-pszczyna': [[49.9778, 18.9424], [49.9779, 18.9307], [49.9788, 18.9502]],
    'pl-goczalkowice-zdroj': [[49.933, 18.968]], 'pl-ustron': [[49.72, 18.808]], 'pl-hazlach': [[49.805, 18.645]],
  })) for (const [lat, lng] of points) assert.equal(at(lat!, lng!), id, `${lat} ${lng}`);
});

test('the nearest: a city takes its quarters, a town beside it keeps its own middle', () => {
  assert.equal(at(50.0614, 19.9366), 'pl-krakow');
  // Nowa Huta, Podgórze, Ursynów, the navigli, Borgo Panigale.
  assert.equal(at(50.072, 20.037), 'pl-krakow');
  assert.equal(at(50.03, 19.95), 'pl-krakow');
  assert.equal(at(52.1505, 21.0504), 'pl-warszawa');
  assert.equal(at(45.45, 9.17), 'it-milano');
  assert.equal(at(44.52, 11.26), 'it-bologna');
  assert.equal(at(49.9871, 20.0647), 'pl-wieliczka');
  assert.equal(at(54.4418, 18.5601), 'pl-sopot');
  assert.equal(at(45.533, 9.226), 'it-sesto-san-giovanni');
  // Far away it still answers, and says how far that is.
  assert.ok((atlas.nearest({ lat: 48.8566, lng: 2.3522 })?.km ?? 0) > 100);
  assert.equal(atlas.nearest({ lat: Number.NaN, lng: 1 }), null);
});
