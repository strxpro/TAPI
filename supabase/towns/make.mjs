/**
 * Makes our list of towns from GeoNames (CC BY 4.0), as packed by the npm package all-the-cities 3.1.0:
 *
 *   node supabase/towns/make.mjs <folder of the package>/cities.pbf
 *
 * It writes `src/view/api/towns/list.ts` (for the phone) and `supabase/migrations/0031_miejscowosci_lista.sql`. Both hold the
 * same towns: a venue must never land in a town that nobody can choose.
 * The package is only read as data, none of its code runs.
 *
 * Run it again only for a new country, with a new file of the list and a new migration: an id of a town lives in accounts and
 * at venues, so what is written once stays.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { idsOf, openName, unpack } from '../../src/view/api/towns/code.ts';
import { OWN_NAMES, REGIONS } from '../../src/view/api/towns/names.ts';
import { pack, packName, sizeOf } from './write.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const COUNTRIES = ['PL', 'IT'];
const PEOPLE = 1_000;
/** A place that is not the seat of a commune is on the list from this size. */
const VILLAGE = 1_500;

/* ─── what is wrong or useless in the source, by its own number ─── */

/** English or shortened names, typing mistakes, two languages in one. */
const NAMES = new Map(Object.entries({
  756135: 'Warszawa', 3103402: 'Bielsko-Biała', 3169070: 'Roma', 3173435: 'Milano', 3172394: 'Napoli', 3165524: 'Torino', 3176219: 'Genova', 3176959: 'Firenze',
}).map(([id, name]) => [Number(id), name]));
/** The same by name, where the source has it once. */
const RENAMED = { Venice: 'Venezia', "Reggio nell'Emilia": 'Reggio Emilia', 'Jelcz Laskowice': 'Jelcz-Laskowice', Goniadz: 'Goniądz', Bozkow: 'Bożków', 'Fiumicino-Isola Sacra': 'Fiumicino', 'San Lazzaro': 'San Lazzaro di Savena', 'Vigliatore 2': 'Vigliatore', 'Troina / Draginai': 'Troina', "Borgoricco-San Michele delle Badesse-Sant'Eufemia": 'Borgoricco', 'Fossato Ionico-Fossatello-San Luca Marcelluzzo': 'Fossato Ionico', Mantua: 'Mantova', Padua: 'Padova', Syracuse: 'Siracusa' };
/** Quarters of a city and entries that are no place at all. */
const NOT_TOWNS = new Set(['Weather Station', 'Country Park', 'Zona 179', 'Zona Industriale', 'Progetto Case Coppito 3', 'Acilia-Castel Fusano-Ostia Antica', 'Fordon', 'Wielki Kack', 'Wesoła', 'Murcki', 'Niedobczyce', 'Koźle', 'Sławięcice', 'Guidonia', 'Montesilvano Marina', 'Sidzina', 'Osiedle-Nowiny']);
/** Villages and towns at the edge of a bigger one: they have an office of their own, or a name everybody uses. */
const REAL = new Set(['Zielonka', 'Raszyn', 'Zielonki', 'Rząska', 'Modlniczka', 'Chełmiec', 'Żerniki Wrocławskie', 'Radwanice', 'Milano Marittima', 'Ischia Porto', 'Casa Santa', 'Villa Raspa', 'Setteville', 'Colle Verde', 'Nicastro', 'Sambiase', 'Miasteczko Śląskie']);

/* ─── reading ─── */

function read(file) {
  const bytes = readFileSync(file);
  let at = 0;
  let lat = 0;
  let lng = 0;
  const number = () => {
    for (let value = 0, unit = 1; ; unit *= 128) {
      const byte = bytes[at++];
      value += (byte & 127) * unit;
      if (byte < 128) return value;
    }
  };
  const signed = () => {
    const value = number();
    return value % 2 ? (value + 1) / -2 : value / 2;
  };
  const all = [];
  while (at < bytes.length) {
    const end = number() + at;
    const town = { people: 0 };
    while (at < end) {
      const head = number();
      const field = head >> 3;
      if ((head & 7) === 2) {
        const size = number();
        const text = bytes.toString('utf8', at, at + size);
        at += size;
        const key = { 2: 'name', 3: 'country', 7: 'code', 8: 'region' }[field];
        if (key) town[key] = text;
      } else if (field === 1) town.source = signed();
      else if (field === 9) town.people = number();
      else if (field === 10) town.lng = (lng += signed()) / 1e5;
      else if (field === 11) town.lat = (lat += signed()) / 1e5;
      else throw new Error(`cities.pbf: an unknown field ${field}`);
    }
    all.push(town);
  }
  return all;
}

const km = (a, b) => {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
};
/** The seat of a commune, a county or a region. */
const isSeat = ({ code }) => /^PPL(A\d?|C|G)$/.test(code);

const source = process.argv[2];
if (!source) throw new Error('give the path of cities.pbf');
const all = read(source).filter(({ country, people }) => COUNTRIES.includes(country) && people >= PEOPLE);
const towns = all
  .filter((town) => {
    if (NOT_TOWNS.has(town.name) || !(isSeat(town) || town.people >= VILLAGE)) return false;
    if (isSeat(town) || REAL.has(town.name)) return true;
    // Quarters: a part of Wrocław, or anything that lies inside a much bigger town.
    if (town.code === 'PPLX' && town.region === '72') return false;
    return !all.some((other) => other.people > town.people && km(town, other) < 0.01 * Math.sqrt(other.people));
  })
  .map((town) => {
    const name = NAMES.get(town.source) ?? RENAMED[town.name] ?? town.name.split(' - ')[0];
    if (openName(packName(name)) !== name) throw new Error(`${name} comes back as ${openName(packName(name))}: teach code.ts or correct the name here`);
    return { ...town, name, region: `${town.country}${town.region}` };
  })
  // The source has some places twice: the commune and its main village.
  .filter((town, _, list) => !list.some((other) => other !== town && other.name === town.name && other.region === town.region && km(town, other) < 4 && (other.people > town.people || (other.people === town.people && other.source < town.source))));
// „Daj znać, gdy tu będziecie” sends the name, and `WISH.cityName` letters is what it takes.
for (const { name } of towns) if (name.length > 40) throw new Error(`${name}: too long`);
for (const { region, name } of towns) if (!REGIONS[region]) throw new Error(`${name}: no region ${region}`);

/* ─── the phone ─── */

const packed = pack(towns);
const opened = unpack(packed);
const phoneIds = idsOf(opened);
const phone = opened.packed.map((name, i) => ({ name: openName(name), region: opened.regions[i], lat: opened.lat[i], lng: opened.lng[i] }));
for (const id of Object.keys(OWN_NAMES)) if (!phoneIds.includes(id)) throw new Error(`names.ts: there is no town ${id}`);

const quoted = (text) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
const list = `/** Made by supabase/towns/make.mjs from GeoNames (https://www.geonames.org, CC BY 4.0). Never edited by hand. ${phone.length} towns. */
import type { Packed } from './code';

export const LIST: Packed = {
  regions: [
${packed.regions.map((row) => `    ['${row[0]}', ${row.slice(1).join(', ')}],`).join('\n')}
  ],
  names: ${quoted(packed.names)},
  far: ${quoted(packed.far)},
  sizes: ${quoted(packed.sizes)},
};
`;
writeFileSync(join(ROOT, 'src/view/api/towns/list.ts'), list);

/* ─── the database ─── */

const key = ({ region, name, lat, lng }) => `${region}|${name}|${lat.toFixed(2)}|${lng.toFixed(2)}`;
const idOf = new Map(phone.map((town, i) => [key(town), phoneIds[i]]));
const round = (value) => Math.round(value * 100) / 100;
const rows = towns
  .sort((a, b) => b.people - a.people || a.source - b.source)
  .map((town) => {
    const id = idOf.get(key({ ...town, lat: round(town.lat), lng: round(town.lng) }));
    if (!id) throw new Error(`${town.name}: no id`);
    const own = OWN_NAMES[id];
    return [id, town.region, own ? [own.pl, own.en, own.it].join(';') : town.name, round(town.lat), round(town.lng), sizeOf(town.people), town.people, town.source].join('|');
  });
if (new Set(rows.map((row) => row.split('|')[0])).size !== rows.length) throw new Error('two towns with one id');

const sql = (text) => `'${text.replace(/'/g, "''")}'`;
writeFileSync(join(ROOT, 'supabase/migrations/0031_miejscowosci_lista.sql'), `-- Miejscowości Polski i Włoch od ${PEOPLE} mieszkańców (wsie, które nie są siedzibą gminy, od ${VILLAGE}). Zrobione przez supabase/towns/make.mjs, nie poprawiaj ręcznie.
-- Dane: GeoNames (https://www.geonames.org), licencja CC BY 4.0. Położenie zaokrąglone do około kilometra.
-- Identyfikator raz nadany zostaje na zawsze: stoi przy kontach i lokalach. Nowy kraj = nowa migracja z jego listą.

create table public.town_regions (
  code text primary key,
  country text not null check (country in (${COUNTRIES.map(sql).join(', ')})),
  name jsonb not null
);
create table public.towns (
  id text primary key check (id ~ '^[a-z]{2}-[a-z0-9-]+$'),
  country text not null,
  region text not null references public.town_regions (code),
  name jsonb not null,
  lat double precision not null,
  lng double precision not null,
  -- Ile razy √√2 więcej niż 1000 osób: tyle wie telefon, więc obie strony liczą to samo.
  size smallint not null,
  people integer not null,
  timezone text not null,
  -- Numer w GeoNames.
  source integer not null unique
);
create index towns_place on public.towns (lat, lng);

alter table public.town_regions enable row level security;
alter table public.towns enable row level security;
revoke all on public.town_regions, public.towns from anon, authenticated;

insert into public.town_regions (code, country, name) values
${Object.entries(REGIONS).map(([code, { pl, en, it }]) => `  (${sql(code)}, ${sql(code.slice(0, 2))}, jsonb_build_object('pl', ${sql(pl)}, 'en', ${sql(en)}, 'it', ${sql(it)}))`).join(',\n')};

insert into public.towns (id, country, region, name, lat, lng, size, people, timezone, source)
select part[1], left(part[2], 2), part[2],
  case when position(';' in part[3]) > 0
    then jsonb_build_object('pl', split_part(part[3], ';', 1), 'en', split_part(part[3], ';', 2), 'it', split_part(part[3], ';', 3))
    else jsonb_build_object('pl', part[3], 'en', '', 'it', '') end,
  part[4]::double precision, part[5]::double precision, part[6]::smallint, part[7]::integer,
  case left(part[2], 2) when 'IT' then 'Europe/Rome' else 'Europe/Warsaw' end, part[8]::integer
from (select string_to_array(line, '|') as part from regexp_split_to_table($towns$${rows.join('\n')}$towns$, E'\\n') as line) as lines;

analyze public.towns;
`);

const kb = (text) => `${(deflateSync(text, { level: 9 }).length / 1024).toFixed(1)} kB`;
console.log(`${rows.length} towns, the list packed ${kb(list)}`);
