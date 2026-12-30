/**
 * Vector tiles for tests: an invented quarter around Kazimierz in the OpenMapTiles schema.
 * The streets are made up on purpose; only the river follows the real one.
 *
 *   node tests/fixtures/tiles/server.mjs [port]     serve http://localhost:8123/planet
 *   import { answer } from './server.mjs'           answer(url) → Playwright `fulfill` object
 */
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { GeoJSONVT } from '@maplibre/geojson-vt';
import { fromGeojsonVt } from '@maplibre/vt-pbf';

const CENTRE = [19.945, 50.051];
const M_LAT = 1 / 111_200;
const M_LNG = M_LAT / Math.cos((50.05 * Math.PI) / 180);
/** Metres east and north of the centre, on a grid turned by a few degrees like the real quarter. */
const TURN = (-14 * Math.PI) / 180;
const at = (e, n) => {
  const x = e * Math.cos(TURN) - n * Math.sin(TURN);
  const y = e * Math.sin(TURN) + n * Math.cos(TURN);
  return [CENTRE[0] + x * M_LNG, CENTRE[1] + y * M_LAT];
};
let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

const feature = (type, coordinates, properties) => ({ type: 'Feature', properties, geometry: { type, coordinates } });
const collection = (features) => ({ type: 'FeatureCollection', features });

const RIVER = [
  [19.84, 50.0385], [19.8593, 50.0434], [19.8697, 50.044], [19.8786, 50.039], [19.8893, 50.0381], [19.8985, 50.0393],
  [19.9035, 50.0448], [19.9061, 50.0492], [19.9158, 50.0512], [19.9278, 50.054], [19.9319, 50.0537], [19.9349, 50.0492],
  [19.9382, 50.0455], [19.9451, 50.0455], [19.9515, 50.0483], [19.9573, 50.0516], [19.9665, 50.0529], [19.9758, 50.0531],
  [19.9822, 50.0574], [19.9885, 50.0599], [19.9926, 50.0589], [19.9995, 50.0507], [20.0092, 50.0455], [20.0166, 50.046], [20.0231, 50.0517], [20.05, 50.051],
];
function ribbon(line, width) {
  const side = (sign) =>
    line.map((p, i) => {
      const a = line[Math.max(0, i - 1)];
      const b = line[Math.min(line.length - 1, i + 1)];
      const dx = (b[0] - a[0]) / M_LNG;
      const dy = (b[1] - a[1]) / M_LAT;
      const l = Math.hypot(dx, dy);
      return [p[0] - ((sign * dy) / l) * (width / 2) * M_LNG, p[1] + ((sign * dx) / l) * (width / 2) * M_LAT];
    });
  const left = side(1);
  return [...left, ...side(-1).reverse(), left[0]];
}

const NAMES = ['Kowalska', 'Kapelusznicza', 'Zegarowa', 'Piekarska', 'Mostowa Górna', 'Świetlna', 'Łąkowa', 'Żeglarska', 'Garncarska Boczna', 'Dzwonnicza', 'Krucza', 'Solna'];
const roads = [];
const names = [];
const buildings = [];
const BLOCK_E = 95;
const BLOCK_N = 80;
const REACH = 17;
const street = (points, cls, name) => {
  roads.push(feature('LineString', points, { class: cls }));
  if (name) names.push(feature('LineString', points, { class: cls, name }));
};
for (let i = -REACH; i <= REACH; i++) {
  const cls = i % 8 === 0 ? 'primary' : i % 4 === 0 ? 'secondary' : i % 2 ? 'minor' : 'tertiary';
  const name = `ul. ${NAMES[(i + 60) % NAMES.length]}`;
  street([at(i * BLOCK_E, -REACH * BLOCK_N), at(i * BLOCK_E + 30, 0), at(i * BLOCK_E, REACH * BLOCK_N)], cls, name);
  street([at(-REACH * BLOCK_E, i * BLOCK_N), at(0, i * BLOCK_N - 25), at(REACH * BLOCK_E, i * BLOCK_N)], cls, `ul. ${NAMES[(i + 65) % NAMES.length]}`);
}
street([at(-6000, 1700), at(-1500, 1500), at(1800, 1650), at(6000, 900)], 'motorway');
street([at(-1700, -2400), at(200, -1800), at(2600, 600), at(2900, 3500)], 'rail');
for (let i = -REACH; i < REACH; i++) {
  for (let j = -REACH; j < REACH; j++) {
    if (random() < 0.12) continue;
    for (let k = 0; k < 3; k++) {
      const e = i * BLOCK_E + 14 + k * 24 + 15;
      const n = j * BLOCK_N + 12;
      const d = 20 + random() * 32;
      const ring = [at(e, n), at(e + 21, n), at(e + 21, n + d), at(e, n + d)];
      buildings.push(feature('Polygon', [[...ring, ring[0]]], { render_height: 12 }));
    }
  }
}
const oval = (e, n, a, b) => {
  const ring = Array.from({ length: 24 }, (_, i) => at(e + a * Math.cos((i / 12) * Math.PI), n + b * Math.sin((i / 12) * Math.PI)));
  return [[...ring, ring[0]]];
};
const place = (name, cls, e, n, rank) => feature('Point', at(e, n), { name, class: cls, rank });

const LAYERS = {
  landcover: collection([feature('Polygon', oval(-1500, 900, 420, 260), { class: 'grass' }), feature('Polygon', oval(900, -1100, 300, 380), { class: 'wood' })]),
  park: collection([feature('Polygon', oval(300, 480, 130, 90), { class: 'park' })]),
  water: collection([feature('Polygon', [ribbon(RIVER, 95)], { class: 'river' })]),
  waterway: collection([feature('LineString', RIVER, { class: 'river', name: 'Wisła' })]),
  building: collection(buildings),
  transportation: collection(roads),
  transportation_name: collection(names),
  place: collection([
    place('Kraków', 'city', -400, 1200, 1), place('Kazimierz', 'suburb', 60, 60, 1), place('Stradom', 'neighbourhood', -480, 350, 2),
    place('Podgórze', 'suburb', 500, -1000, 1), place('Zabłocie', 'neighbourhood', 1300, -200, 2), place('Stare Miasto', 'suburb', -500, 1050, 1),
  ]),
};

const MAX_ZOOM = 14;
let index;
/** One tile as bytes, `null` where there is nothing. */
export function tile(z, x, y) {
  index ??= Object.entries(LAYERS).map(([name, data]) => [name, new GeoJSONVT(data, { maxZoom: MAX_ZOOM, indexMaxZoom: 11, buffer: 64 })]);
  const layers = {};
  for (const [name, tiles] of index) {
    if (name === 'building' && z < 13) continue;
    const found = tiles.getTile(z, x, y);
    if (found?.features.length) layers[name] = found;
  }
  return Object.keys(layers).length ? Buffer.from(fromGeojsonVt(layers, { version: 2 })) : null;
}

export function answer(url) {
  const { origin, pathname } = new URL(url);
  const headers = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  if (pathname === '/planet') {
    const body = JSON.stringify({ tilejson: '3.0.0', tiles: [`${origin}/planet/test/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: MAX_ZOOM });
    return { status: 200, headers: { ...headers, 'content-type': 'application/json' }, body };
  }
  const at = /^\/planet\/test\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(pathname);
  if (!at) return { status: 404, headers, body: '' };
  const bytes = tile(...at.slice(1).map(Number));
  return bytes ? { status: 200, headers: { ...headers, 'content-type': 'application/x-protobuf' }, body: bytes } : { status: 204, headers, body: '' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2] ?? 8123);
  createServer((request, response) => {
    const { status, headers, body } = answer(`http://localhost:${port}${request.url}`);
    response.writeHead(status, headers).end(body);
  }).listen(port, () => console.log(`  http://localhost:${port}/planet`));
}
