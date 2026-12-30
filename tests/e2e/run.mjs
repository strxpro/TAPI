/**
 * Runs every tests/e2e/*.spec.mjs, one process per file.
 *
 *   npm run e2e                       everything, after building the view
 *   npm run e2e -- mapa rezerwacja    only files with these words in the name
 *   npm run e2e -- --view=FILE        test another document, without building
 *   npm run e2e -- --workers=8
 *   npm run e2e -- --name="kupon"     only tests whose name matches
 */
import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const words = args.filter((a) => !a.startsWith('--'));

const files = globSync('*.spec.mjs', { cwd: HERE })
  .filter((file) => !words.length || words.some((w) => file.includes(w)))
  .sort();
if (!files.length) {
  console.error('  Nie ma pasujących testów e2e.');
  process.exit(1);
}

const node = (argv, env = {}) =>
  spawnSync(process.execPath, argv, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, ...env } }).status ?? 1;

const view = option('view');
if (!view && node(['tools/build-view.mjs', '--if-stale'])) process.exit(1);

const workers = Number(option('workers') ?? Math.max(1, Math.floor(availableParallelism() / 2)));
const name = option('name');
process.exit(
  node(
    [
      '--test',
      '--test-reporter=spec',
      `--test-concurrency=${workers}`,
      ...(name ? [`--test-name-pattern=${name}`] : []),
      ...files.map((f) => join(HERE, f)),
    ],
    view ? { TAPI_VIEW: resolve(view) } : {},
  ),
);
