/**
 * Runs unit tests: every *.test.ts(x) and *.test.mjs in tests/ and src/, on node:test.
 * TypeScript is bundled first, so tests import the app's modules the way the app does.
 *
 *   npm test                    everything
 *   npm test -- api/demo        only paths containing "api/demo"
 */
import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const filters = process.argv.slice(2);
const files = globSync('{src,tests}/**/*.test.{ts,tsx,mjs}', { cwd: ROOT }).filter(
  (file) => !filters.length || filters.some((f) => file.replaceAll('\\', '/').includes(f)),
);
if (!files.length) {
  console.error(`  Nie ma testów${filters.length ? ` pasujących do: ${filters.join(', ')}` : ''}.`);
  process.exit(filters.length ? 1 : 0);
}

// Inside the project, so packages left external still resolve from node_modules.
const out = await mkdtemp(join(ROOT, 'node_modules/.tapi-tests-'));
let status = 1;
try {
  await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: files,
    outdir: out,
    outbase: ROOT,
    outExtension: { '.js': '.mjs' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    jsx: 'automatic',
    sourcemap: 'inline',
    logLevel: 'error',
    loader: { '.css': 'empty', '.woff2': 'empty', '.webp': 'file', '.avif': 'file', '.png': 'empty', '.svg': 'empty', '.jpg': 'empty', '.glb': 'empty' },
  });
  const built = globSync('**/*.test.mjs', { cwd: out }).map((f) => join(out, f));
  status = spawnSync(process.execPath, ['--enable-source-maps', '--test', '--test-reporter=spec', ...built], { cwd: ROOT, stdio: 'inherit' }).status ?? 1;
} catch {
  status = 1;
} finally {
  await rm(out, { recursive: true, force: true });
}
process.exit(status);
