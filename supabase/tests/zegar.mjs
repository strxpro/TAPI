/**
 * supabase/cron.sql na bazie, która udaje pg_cron, pg_net i Vault: czego brakuje, co zostaje zaplanowane,
 * czy zaplanowane polecenia naprawdę dają się wykonać. Przy okazji: czy każda funkcja bazy, o którą pyta kod
 * w supabase/functions, istnieje, i kto może ją zawołać. I czy zdwojone adresy lokali nie zatrzymają migracji.
 *
 *   npm run test:db -- zegar
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';

const database = process.argv[2];
const { TAPI_PG_HOST: host = '127.0.0.1', TAPI_PG_PORT: port = '55432', TAPI_PG_USER: user = 'postgres' } = process.env;
const psql = (input) => spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-h', host, '-p', port, '-U', user, '-d', database, '-1'], { input, encoding: 'utf8' });
function sql(input) {
  const { status, stdout, stderr } = psql(input);
  assert.equal(status, 0, stderr);
  return stdout.trim();
}
const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

sql(`
create schema cron; create schema net;
create table cron.job (jobid bigserial primary key, jobname text unique, schedule text, command text, active boolean default true);
create table cron.job_run_details (end_time timestamptz);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$
  insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command returning jobid $$;
create table net._http_response (id bigint, status_code integer, content text, created timestamptz default now());
create table net.sent (id bigserial primary key, url text, headers jsonb, body jsonb, ms integer);
create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint
language sql as $$ insert into net.sent (url, headers, body, ms) values (url, headers, body, timeout_milliseconds) returning id $$;`);

const health = () => Object.fromEntries(JSON.parse(sql('select json_agg(json_build_array(co, ok)) from private.health()')));
const { 'Kubły na zdjęcia': buckets, 'Reguły magazynu': rules, 'Tabele zamknięte dla telefonów': closed, ...later } = health();
assert.deepEqual([buckets, rules, closed], [true, true, true]);
assert.deepEqual([...new Set(Object.values(later))], [false], 'przed cron.sql reszta jeszcze nie działa');

/* cron.sql */
const cron = read('cron.sql').replace(/^create extension .*$/gm, '');
const refused = psql(cron);
assert.notEqual(refused.status, 0);
assert.match(refused.stderr, /PROJECT_URL/);
sql(`select vault.create_secret('https://abc.supabase.co/', 'PROJECT_URL')`);
sql(cron);
const secret = sql(`select decrypted_secret from vault.decrypted_secrets where name = 'CRON_SECRET'`);
assert.match(secret, /^[0-9a-f]{64}$/, 'hasło powstaje samo');
sql(cron);
assert.equal(sql(`select decrypted_secret from vault.decrypted_secrets where name = 'CRON_SECRET'`), secret, 'drugi raz niczego nie zmienia');
assert.deepEqual(sql('select jobname from cron.job order by 1').split('\n'), ['tapi-clean-files', 'tapi-cron-log', 'tapi-push', 'tapi-tick']);
for (const command of JSON.parse(sql('select json_agg(command) from cron.job'))) sql(command);
assert.deepEqual(JSON.parse(sql('select json_agg(url order by url) from net.sent')), ['https://abc.supabase.co/functions/v1/clean-files', 'https://abc.supabase.co/functions/v1/push']);
assert.equal(sql(`select distinct headers ->> 'x-cron-secret' from net.sent`), secret);
assert.equal(sql(`select value -> 'errors' from public.app_state where key = 'clock'`), '{}', 'zegar przeszedł bez błędu');
assert.equal(sql(`select has_function_privilege('authenticated', 'private.wake_edge(text)', 'execute')`), 'f');
sql(`insert into net._http_response (id, status_code) values (1, 200);
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000aa', 'szef@t.pl');
  insert into public.app_admins (user_id) select id from auth.users where email = 'szef@t.pl';`);
assert.deepEqual(Object.entries(health()).filter(([, ok]) => !ok), [], 'po wszystkich krokach każdy wiersz ma ok');
for (const name of ['push', 'clean-files']) read(`functions/${name}/index.ts`);

/* funkcje brzegowe → baza */
const calls = new Set();
for (const file of globSync('functions/{_shared,biz-menu-scan,clean-files,plan-day,push,venues-google}/*.ts', { cwd: root })) {
  for (const [, who, name] of read(file).matchAll(/as(Service|Caller)\(\s*'(\w+)'/g)) calls.add(`${name} ${who === 'Service' ? 'service_role' : 'authenticated'}`);
}
assert.ok(calls.size >= 9, [...calls].join());
for (const call of calls) {
  const [name, role] = call.split(' ');
  const argument = name === 'get_secret' ? 'secret_name text' : `p jsonb DEFAULT '{}'::jsonb`;
  assert.equal(
    sql(`select pg_get_function_arguments(p.oid) || ' ' || has_function_privilege('${role}', p.oid, 'execute') || ' ' || p.prosecdef || ' ' || has_function_privilege('anon', p.oid, 'execute')
      from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = '${name}'`),
    `${argument} true true ${name.startsWith('api_plans')}`, call);
}

/* zdwojone adresy lokali */
sql(`drop index public.venues_slug_key;
  insert into public.venues (id, slug, name, cat, cat_label, address, lat, lng, created_at)
  select 'dw-' || i, case when i = 4 then 'dwor-2' else 'dwor' end, 'Dwór', 'gastro', '', '', 50, 20, now() - i * interval '1 day' from generate_series(1, 4) i;`);
const fix = /-- Gdyby dwa lokale[\s\S]+?create unique index[^;]+;/.exec(read('migrations/0015_admin.sql'))?.[0];
sql(fix);
assert.equal(sql(`select string_agg(id || '=' || slug, ' ' order by id) from public.venues where id like 'dw-%'`), 'dw-1=dwor-4 dw-2=dwor-3 dw-3=dwor dw-4=dwor-2');
