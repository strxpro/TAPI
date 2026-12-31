/**
 * Atrakcje planera z src/view/api/demo/seed/spots.ts jako polecenia dla bazy: te same miejsca i te same id co w pokazie.
 *
 *   node --no-warnings supabase/tests/atrakcje.mjs           wypisuje polecenia; tak powstała końcówka 0028_plan.sql
 *   node --no-warnings supabase/tests/atrakcje.mjs <baza>    sprawdza, czy świeża baza ma to samo co pokaz
 *
 * Potem miejscami rządzi panel: migracja nie nadpisuje tego, co już jest.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { startShim } from '../../tests/backend/shim.mjs';
import { SPOTS } from '../../src/view/api/demo/seed/spots.ts';

const text = (value) => (value === null ? 'null' : `'${String(value).replaceAll("'", "''")}'`);
const json = (value) => `${text(JSON.stringify(value))}`;
const list = (values) => `'{${values.join(',')}}'`;

export function spotsSql(spots = SPOTS) {
  const rows = spots.map(({ id, kind, name, note, lat, lng, address, district, stayMin, moods, interests, check, link }) =>
    `  (${[text(id), text(kind), json(name), json(note), lat, lng, text(address), text(district), stayMin, list(moods), list(interests), list(check), text(link)].join(', ')})`);
  return `insert into public.spots (id, kind, name, note, lat, lng, address, district, stay_min, moods, interests, checks, link, pl, en, it, slot, dur)
select v.id, v.kind, v.name::jsonb, v.note::jsonb, v.lat, v.lng, v.address, v.district, v.stay, v.moods::text[], v.interests::text[], v.checks::text[], v.link,
       v.name::jsonb ->> 'pl', v.name::jsonb ->> 'en', v.name::jsonb ->> 'it', 'am', v.stay
  from (values
${rows.join(',\n')}
  ) v(id, kind, name, note, lat, lng, address, district, stay, moods, interests, checks, link)
on conflict (id) do nothing;
`;
}

async function check(database) {
  const shim = await startShim({ database });
  try {
    const [{ v }] = await shim.sql(`select jsonb_object_agg(id, jsonb_build_object('kind', kind, 'name', name, 'note', note, 'lat', lat, 'lng', lng, 'address', address, 'district', district,
      'stayMin', stay_min, 'moods', moods, 'interests', interests, 'check', checks, 'link', link, 'week', week, 'priceGrosze', price_grosze, 'active', active)) as v from public.spots`);
    const rows = typeof v === 'string' ? JSON.parse(v) : v;
    for (const spot of SPOTS) {
      const { id, kind, name, note, lat, lng, address, district, stayMin, moods, interests, check: ask, link } = spot;
      // Bez godzin i bez ceny: „0” przy miejscu z „sprawdź cenę” znaczy tylko, że jej nie znamy.
      assert.deepEqual(rows[id], { kind, name, note, lat, lng, address, district, stayMin, moods, interests, check: ask, link, week: null, priceGrosze: 0, active: true }, id);
    }
    // Nic więcej: stare przykładowe miejsca nie wracają tylnymi drzwiami.
    assert.deepEqual(Object.keys(rows).sort(), SPOTS.map(({ id }) => id).sort());
  } finally {
    await shim.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv[2]) await check(process.argv[2]);
  else process.stdout.write(spotsSql());
}
