/**
 * Every database test at once, each on a fresh database with every migration.
 *
 *   npm run test:db                    everything
 *   npm run test:db -- magazyn miasto  only files whose name contains one of the words
 *
 * Needs an empty PostgreSQL 15 or newer without a password: TAPI_PG_HOST, TAPI_PG_PORT, TAPI_PG_USER
 * (127.0.0.1, 55432, postgres). Never point it at a real project. Its databases are called tapi_test_…
 * and disappear at the end. The runs in tests/backend make their own.
 */
import { spawn } from 'node:child_process';
import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configSql, loadConfig } from '../supabase/tests/app-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { TAPI_PG_HOST: host = '127.0.0.1', TAPI_PG_PORT: port = '55432', TAPI_PG_USER: user = 'postgres' } = process.env;
const words = process.argv.slice(2);
const AT_ONCE = 4;
const TIMEOUT_MS = 180_000;
const TAG = `tapi_test_${process.pid}`;
const TEMPLATE = `${TAG}_base`;

function run(command, args, env = {}) {
  return new Promise((done) => {
    const started = Date.now();
    let text = '';
    const child = spawn(command, args, { cwd: ROOT, env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning', ...env }, timeout: TIMEOUT_MS });
    child.stdout.on('data', (chunk) => (text += chunk));
    child.stderr.on('data', (chunk) => (text += chunk));
    child.on('error', (error) => done({ ok: false, text: String(error), ms: 0 }));
    child.on('close', (code) => done({ ok: code === 0, text, ms: Date.now() - started }));
  });
}
const psql = (database, ...args) => run('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', host, '-p', port, '-U', user, '-d', database, ...args]);
async function must(result) {
  const { ok, text } = await result;
  // node:test repeats what failed at the end, psql stops at the first error.
  if (!ok) throw new Error(text.slice(Math.max(0, text.lastIndexOf('failing tests:'))).trim().split('\n').slice(0, 40).join('\n'));
}

const databases = new Set();
async function create(name, template) {
  await must(psql('postgres', '-c', `create database ${name}${template ? ` template ${template}` : ''}`));
  databases.add(name);
}
const drop = (name) => psql('postgres', '-c', `drop database if exists ${name} with (force)`).then(() => databases.delete(name));

const migrations = globSync('supabase/migrations/*.sql', { cwd: ROOT }).sort();
async function migrate(database) {
  for (const file of migrations) await must(psql(database, '-1', '-f', file)).catch((error) => { throw new Error(`${file}\n${error.message}`); });
}

const checks = [
  ['migracje bez magazynu plików i bez zegara', async () => {
    const name = `${TAG}_bare`;
    await create(name);
    await must(psql(name, '-f', 'supabase/tests/supabase.sql', '-c', 'drop schema storage cascade; create schema storage'));
    await migrate(name);
    await drop(name);
  }],
  ['liczby w bazie = business.ts', async () => {
    const files = migrations.filter((file) => file.endsWith('_liczby.sql'));
    if (readFileSync(join(ROOT, files.at(-1)), 'utf8') !== configSql(await loadConfig())) {
      throw new Error('Baza i business.ts mówią co innego.\nnode supabase/tests/app-config.mjs > supabase/migrations/00NN_liczby.sql (nowy numer)');
    }
  }],
  ...globSync('supabase/tests/*.{sql,mjs}', { cwd: ROOT }).sort()
    .filter((file) => !['supabase.sql', 'app-config.mjs'].includes(basename(file)))
    .map((file) => [file, async () => {
      const name = `${TAG}_${basename(file).replace(/\W/g, '_')}`;
      await create(name, TEMPLATE);
      await must(file.endsWith('.sql') ? psql(name, '-f', file) : run(process.execPath, ['--no-warnings', file, name]));
      await drop(name);
    }]),
  // One by one: each has a database and a time limit of its own.
  ...globSync('tests/backend/*.test.mjs', { cwd: ROOT }).sort().map((file) => [file, () => must(run(process.execPath, ['tools/run-tests.mjs', file.replaceAll('\\', '/')]))]),
].filter(([name]) => !words.length || words.some((word) => name.includes(word)));

let failed = 0;
const started = Date.now();
try {
  await create(TEMPLATE);
  await must(psql(TEMPLATE, '-f', 'supabase/tests/supabase.sql'));
  await migrate(TEMPLATE);
  console.log(`  ${migrations.length} migracji na pustej bazie: ok, ${Date.now() - started} ms\n`);
  const waiting = [...checks];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [name, work] = next;
      const since = Date.now();
      try {
        await work();
        console.log(`  ✔ ${name} (${Date.now() - since} ms)`);
      } catch (error) {
        failed++;
        console.log(`  ✖ ${name}\n${error.message.split('\n').map((line) => `      ${line}`).join('\n')}`);
      }
    }
  }));
} catch (error) {
  failed++;
  console.error(`  ✖ ${error.message}`);
} finally {
  for (const name of [...databases]) await drop(name);
}
console.log(failed ? `\n  Nie przeszło: ${failed}` : `\n  Wszystko przeszło (${Math.round((Date.now() - started) / 1000)} s)`);
process.exit(failed ? 1 : 0);
