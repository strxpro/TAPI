/**
 * Bundles src/view into one self-contained document: assets/app.html.
 *
 *   node tools/build-view.mjs                 build once
 *     --watch      rebuild on every change
 *     --check      also type-check, and fail on any type error
 *     --if-stale   do nothing when assets/app.html is newer than its sources
 *     --dev        readable, unminified output
 *     --out=FILE   write somewhere else (default: assets/app.html)
 *
 * A failed build never touches the previous document.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import esbuild from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VIEW = join(ROOT, 'src/view');
const BUDGET = 3.5 * 1024 * 1024;
const TARGET = ['safari16.4', 'chrome100'];

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const OUT = resolve(ROOT, args.find((a) => a.startsWith('--out='))?.slice(6) ?? 'assets/app.html');
const DEV = has('--dev');

/** Same precedence as Expo: real environment, then .env.local, then .env. */
function publicEnv() {
  const env = { EXPO_PUBLIC_SUPABASE_URL: '', EXPO_PUBLIC_SUPABASE_KEY: '' };
  const files = ['.env', '.env.local'].map((f) => join(ROOT, f)).filter(existsSync);
  const layers = [...files.map((f) => parseEnv(readFileSync(f, 'utf8'))), process.env];
  for (const layer of layers) {
    for (const [key, value] of Object.entries(layer)) {
      if (key.startsWith('EXPO_PUBLIC_') && value) env[key] = value;
    }
  }
  return env;
}

/** `import source from 'worker:pkg/file.mjs'` gives a bundled module worker as text. */
const workerPlugin = {
  name: 'worker-source',
  setup(build) {
    build.onResolve({ filter: /^worker:/ }, async ({ path, resolveDir }) => {
      const found = await build.resolve(path.slice('worker:'.length), {
        resolveDir,
        kind: 'import-statement',
      });
      return found.errors.length ? { errors: found.errors } : { path: found.path, namespace: 'worker' };
    });
    build.onLoad({ filter: /.*/, namespace: 'worker' }, async ({ path }) => {
      const { outputFiles, metafile } = await esbuild.build({
        entryPoints: [path],
        bundle: true,
        write: false,
        metafile: true,
        format: 'esm',
        minify: true,
        legalComments: 'none',
        target: TARGET,
        logLevel: 'silent',
      });
      return {
        contents: outputFiles[0].text,
        loader: 'text',
        watchFiles: Object.keys(metafile.inputs).map((f) => resolve(f)),
      };
    });
  },
};

function options(env) {
  return {
    absWorkingDir: ROOT,
    entryPoints: ['src/view/main.tsx'],
    outdir: 'out',
    bundle: true,
    write: false,
    metafile: true,
    // One script: esbuild wraps every dynamically imported module in a function
    // that runs on the first import(), so heavy parts cost nothing at start.
    format: 'iife',
    platform: 'browser',
    target: TARGET,
    jsx: 'automatic',
    minify: !DEV,
    charset: 'utf8',
    legalComments: 'none',
    logLevel: 'silent',
    loader: {
      '.woff2': 'dataurl',
      '.png': 'dataurl',
      '.jpg': 'dataurl',
      '.webp': 'dataurl',
      '.avif': 'dataurl',
      '.svg': 'dataurl',
      '.wav': 'dataurl',
      '.mp3': 'dataurl',
      '.glb': 'binary',
    },
    define: {
      'process.env': '{}',
      'process.env.NODE_ENV': DEV ? '"development"' : '"production"',
      'import.meta.url': '""',
      ...Object.fromEntries(
        Object.entries(env).map(([k, v]) => [`process.env.${k}`, JSON.stringify(v)]),
      ),
    },
    plugins: [workerPlugin],
  };
}

const sha256 = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

function policy(script, env) {
  // A local Supabase runs on plain http; https projects are covered by https:.
  const local = env.EXPO_PUBLIC_SUPABASE_URL.startsWith('http://')
    ? ` ${new URL(env.EXPO_PUBLIC_SUPABASE_URL).origin}`
    : '';
  return [
    "default-src 'none'",
    `script-src ${sha256(script)}`,
    'worker-src blob:',
    "style-src 'unsafe-inline'",
    'font-src data:',
    'img-src data: blob: https:',
    'media-src data: blob: https:',
    `connect-src data: blob: https: wss:${local}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

function page(js, css, env) {
  // The only sequences that can end or confuse an inline <script>/<style>. In
  // minified output they survive solely inside string literals.
  const script = js.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '\\x3c!--');
  const style = css.replace(/<\/(style)/gi, '<\\/$1');
  // The parser rewrites these characters, which would break the CSP hash.
  if (/[\r\0]/.test(script)) throw new Error('skrypt zawiera znak CR albo NUL');
  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy(script, env)}">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="color-scheme" content="light dark">
<title>TAPI</title>
<style>${style}</style>
</head>
<body>
<div id="root"></div>
<script>${script}</script>
</body>
</html>
`;
}

const MEDIA = /\.(woff2|png|jpg|webp|avif|svg|wav|mp3|glb)$/;

function partOf(input) {
  if (input.startsWith('worker:')) return 'maplibre-gl (worker)';
  const pkg = input.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];
  if (pkg) {
    if (pkg === 'react-dom' || pkg === 'scheduler' || pkg === 'react') return 'react';
    if (pkg.startsWith('@supabase/')) return 'supabase';
    if (pkg.startsWith('motion') || pkg === 'framer-motion') return 'motion';
    return pkg;
  }
  if (input.endsWith('.woff2')) return 'czcionki';
  if (MEDIA.test(input)) return 'obrazy, dźwięki, modele';
  if (input.endsWith('.css')) return 'style';
  return input.match(/^src\/view\/([^/]+)\//)?.[0].slice(0, -1) ?? 'src/view';
}

const kb = (bytes) => `${Math.round(bytes / 1024).toLocaleString('pl-PL')} kB`.padStart(9);

function report(metafile, total) {
  const parts = new Map();
  for (const output of Object.values(metafile.outputs)) {
    for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) {
      const part = partOf(input);
      parts.set(part, (parts.get(part) ?? 0) + bytesInOutput);
    }
  }
  for (const [part, bytes] of [...parts].sort((a, b) => b[1] - a[1])) {
    if (bytes >= 1024) console.log(`  ${kb(bytes)}  ${part}`);
  }
  console.log(`  ${kb(total)}  razem → ${relative(ROOT, OUT)}`);
  if (total > BUDGET) {
    console.warn(`\n  UWAGA: widok waży więcej niż budżet ${kb(BUDGET).trim()}. Start na telefonie zwalnia.`);
  }
}

async function finish(result, env) {
  const file = (ext) => result.outputFiles.find((f) => f.path.endsWith(ext))?.text ?? '';
  const html = page(file('.js'), file('.css'), env);
  // Written aside and renamed, so nobody reads half a document while teams build in parallel.
  const temporary = `${OUT}.${process.pid}.tmp`;
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(temporary, html);
  await rename(temporary, OUT);
  report(result.metafile, Buffer.byteLength(html));
}

async function explain(error) {
  if (!error.errors) return console.error(`\n  ${error.stack ?? error}\n`);
  const lines = await esbuild.formatMessages(error.errors, { kind: 'error', color: process.stderr.isTTY });
  console.error(`\n${lines.join('\n')}\n  Widok nie został złożony. Poprzedni assets/app.html zostaje bez zmian.\n`);
}

function typesAreFine() {
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
  return spawnSync(process.execPath, [tsc, '--noEmit', '-p', ROOT], { stdio: 'inherit' }).status === 0;
}

function isStale() {
  if (!existsSync(OUT)) return true;
  const built = statSync(OUT).mtimeMs;
  const outside = ['package-lock.json', 'tools/build-view.mjs', '.env', '.env.local', 'assets/sounds', 'assets/stojak.glb'];
  const sources = [
    ...readdirSync(VIEW, { recursive: true }).map((f) => join(VIEW, f)),
    ...outside.map((f) => join(ROOT, f)).filter(existsSync),
  ];
  return sources.some((f) => statSync(f).mtimeMs > built);
}

async function watch(env) {
  const announce = {
    name: 'announce',
    setup(build) {
      build.onEnd(async (result) => {
        console.log(`\n  [${new Date().toLocaleTimeString('pl-PL')}]`);
        await (result.errors.length ? explain(result) : finish(result, env)).catch(explain);
      });
    },
  };
  const base = options(env);
  const context = await esbuild.context({ ...base, plugins: [...base.plugins, announce] });
  await context.watch();
  console.log('\n  Pilnuję src/view. Zatrzymanie: Ctrl+C');
}

if (has('--if-stale') && !isStale()) process.exit(0);
if (has('--check') && !typesAreFine()) {
  console.error('\n  Są błędy typów. Widok nie został złożony.\n');
  process.exit(1);
}

const env = publicEnv();
if (has('--watch')) {
  await watch(env);
} else {
  try {
    const result = await esbuild.build(options(env));
    for (const line of await esbuild.formatMessages(result.warnings, { kind: 'warning' })) console.warn(line);
    await finish(result, env);
  } catch (error) {
    await explain(error);
    process.exit(1);
  }
}
