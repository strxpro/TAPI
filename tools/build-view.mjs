/**
 * Bundles src/view into one self-contained document: assets/app.html.
 *
 *   node tools/build-view.mjs                 build once
 *     --watch      rebuild on every change
 *     --check      also type-check, and fail on any type error
 *     --if-stale   do nothing when assets/app.html is newer than its sources
 *     --dev        readable, unminified output
 *     --out=FILE   write somewhere else (default: assets/app.html)
 *     --entry=FILE start from another module (default: src/view/main.tsx)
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
/** `start` is parsed before the first picture; the rest of the document waits as inert text. */
const BUDGET = { start: 2.2 * 1024 * 1024, all: 6 * 1024 * 1024 };
const TARGET = ['safari16.4', 'chrome100'];

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const valueOf = (flag) => args.find((a) => a.startsWith(`${flag}=`))?.slice(flag.length + 1);
if (valueOf('--out') === '') {
  // An unset variable in a script: writing over assets/app.html is not what was meant.
  console.error('\n  --out= nie ma nazwy pliku.\n');
  process.exit(1);
}
const OUT = resolve(ROOT, valueOf('--out') ?? 'assets/app.html');
const ENTRY = resolve(ROOT, valueOf('--entry') ?? 'src/view/main.tsx');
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

/**
 * Heavy packages are kept out of the main script: their code lies in the document as inert
 * text and becomes a script when the first module that imports them runs. Import them only
 * from modules reached through import(), and the start of the app never pays for them.
 */
const PARTS = ['maplibre-gl', 'three', '@supabase/supabase-js'];
const partId = (name) => `part-${name.replace(/[^a-z0-9]+/gi, '-')}`;
const parts = new Map();

async function bundlePart(settings) {
  const { outputFiles } = await esbuild.build({
    absWorkingDir: ROOT,
    bundle: true,
    write: false,
    minify: !DEV,
    legalComments: 'none',
    target: TARGET,
    define: { 'import.meta.url': '""' },
    logLevel: 'silent',
    ...settings,
  });
  return outputFiles[0].text;
}

/** Adds a part once and returns the module that reads it. */
async function usePart(id, isScript, settings) {
  if (!parts.has(id)) parts.set(id, { isScript, code: await bundlePart(settings) });
  return isScript
    ? `const script = document.createElement('script');
       script.textContent = document.getElementById('${id}').textContent;
       document.head.append(script);
       script.remove();
       module.exports = globalThis['${id}'];`
    : `export default document.getElementById('${id}').textContent;`;
}

const partsPlugin = {
  name: 'parts',
  setup(build) {
    build.onResolve({ filter: new RegExp(`^(${PARTS.join('|')})$`) }, ({ path }) => ({ path, namespace: 'part' }));
    build.onLoad({ filter: /.*/, namespace: 'part' }, async ({ path }) => {
      const id = partId(path);
      const contents = `import * as all from '${path}'; globalThis['${id}'] = { __esModule: true, ...all };`;
      return { contents: await usePart(id, true, { format: 'iife', stdin: { contents, resolveDir: ROOT } }) };
    });

    // So does the 3D stand, which only the few who open it need.
    build.onLoad({ filter: /\.glb$/, namespace: 'file' }, async ({ path }) => {
      const id = `part-${relative(ROOT, path).replace(/[^a-z0-9]+/gi, '-')}`;
      parts.set(id, { isScript: false, code: (await readFile(path)).toString('base64') });
      return { contents: `export default Uint8Array.from(atob(document.getElementById('${id}').textContent), (c) => c.charCodeAt(0));`, watchFiles: [path] };
    });

    // Photographs lie beside the script, so starting the app does not parse a megabyte of them.
    build.onLoad({ filter: /\.webp$/, namespace: 'file' }, async ({ path }) => {
      const id = `photo-${relative(VIEW, path).replace(/[^a-z0-9]+/gi, '-')}`;
      parts.set(id, { isScript: false, code: (await readFile(path)).toString('base64') });
      return { contents: `export default 'data:image/webp;base64,' + document.getElementById('${id}').textContent;`, watchFiles: [path] };
    });

    // `import source from 'worker:pkg/file.mjs'` gives a bundled module worker as text.
    build.onResolve({ filter: /^worker:/ }, ({ path }) => ({ path: path.slice('worker:'.length), namespace: 'worker' }));
    build.onLoad({ filter: /.*/, namespace: 'worker' }, async ({ path }) => ({
      contents: await usePart(partId(path), false, { format: 'esm', entryPoints: [path] }),
    }));
  },
};

/**
 * `import features from 'tapi:screens'` = the default exports of every src/view/<world>/<feature>/index.tsx.
 * A team adds a folder and its screens are in the app; there is no list to edit.
 */
const screensPlugin = {
  name: 'screens',
  setup(build) {
    // A screen a team has listed but not written yet must not stop everyone else's build.
    // The app says honestly that it is not there. `--check` (releases) still fails.
    if (!has('--check')) {
      build.onResolve({ filter: /^\.{1,2}\// }, ({ path, kind, importer, resolveDir }) => {
        if (kind !== 'dynamic-import' || !/src[\\/]view[\\/](guest|biz|admin)[\\/][^\\/]+[\\/]index\.tsx$/.test(importer)) return null;
        const file = resolve(resolveDir, path);
        if ([file, `${file}.tsx`, `${file}.ts`, join(file, 'index.tsx')].some(existsSync)) return null;
        console.warn(`  Uwaga: brakuje pliku ${relative(ROOT, file)}, w aplikacji będzie „Jeszcze nie ma”.`);
        return { path: 'missing', namespace: 'missing-screen' };
      });
      build.onLoad({ filter: /.*/, namespace: 'missing-screen' }, () => ({
        contents: `export { NotReady as default } from './shell/Placeholder';`,
        resolveDir: VIEW,
      }));
    }
    build.onResolve({ filter: /^tapi:screens$/ }, () => ({ path: 'screens', namespace: 'screens' }));
    build.onLoad({ filter: /.*/, namespace: 'screens' }, () => {
      const worlds = ['guest', 'biz', 'admin'].map((world) => join(VIEW, world)).filter(existsSync);
      const folders = worlds.flatMap((world) =>
        readdirSync(world, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => join(world, entry.name))
          .sort(),
      );
      const files = folders.map((folder) => join(folder, 'index.tsx')).filter(existsSync);
      const imports = files.map((file, i) => `import f${i} from ${JSON.stringify(`./${relative(VIEW, file).replaceAll('\\', '/')}`)};`);
      return {
        contents: `${imports.join('\n')}\nexport default [${files.map((_, i) => `f${i}`).join(', ')}];`,
        resolveDir: VIEW,
        // A new folder or a new index.tsx counts as a change.
        watchDirs: [VIEW, ...worlds, ...folders],
      };
    });
  },
};

function options(env) {
  return {
    absWorkingDir: ROOT,
    entryPoints: { app: ENTRY },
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
    plugins: [partsPlugin, screensPlugin],
  };
}

const sha256 = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

function policy(scripts, env) {
  // A local Supabase runs on plain http; https projects are covered by https:.
  const local = env.EXPO_PUBLIC_SUPABASE_URL.startsWith('http://')
    ? ` ${new URL(env.EXPO_PUBLIC_SUPABASE_URL).origin}`
    : '';
  return [
    "default-src 'none'",
    `script-src ${scripts.map(sha256).join(' ')}`,
    'worker-src blob:',
    "style-src 'unsafe-inline'",
    'font-src data:',
    `img-src data: blob: https:${local}`,
    `media-src data: blob: https:${local}`,
    `connect-src data: blob: https: wss:${local}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

/**
 * The only sequences that can end or confuse an inline script. In esbuild's output they
 * survive solely inside string literals, where these escapes mean the same.
 */
function inlineScript(code) {
  const safe = code.replace(/<\/(script)/gi, '<\\/$1').replaceAll('<!--', '\\x3c!--');
  // The parser rewrites these characters, which would break the CSP hash.
  if (/[\r\0]/.test(safe)) throw new Error('skrypt zawiera znak CR albo NUL');
  return safe;
}

function page(js, css, env) {
  const script = inlineScript(js);
  const style = css.replace(/<\/(style)/gi, '<\\/$1');
  const lazy = [...parts].map(([id, { isScript, code }]) => ({ id, isScript, code: inlineScript(code) }));
  const scripts = [script, ...lazy.filter((p) => p.isScript).map((p) => p.code)];
  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy(scripts, env)}">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta name="color-scheme" content="light dark">
<title>TAPI</title>
<style>${style}</style>
</head>
<body>
<div id="root"></div>
${lazy.map((p) => `<script type="text/plain" id="${p.id}">${p.code}</script>`).join('\n')}
<script>${script}</script>
</body>
</html>
`;
}

const MEDIA = /\.(woff2|png|jpg|webp|avif|svg|wav|mp3|glb)$/;

function partOf(input) {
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
  const sizes = new Map();
  for (const [id, { code }] of parts) {
    const name = id.startsWith('photo-') ? 'zdjęcia (obok skryptu)' : `${id.slice(5)} (na żądanie)`;
    sizes.set(name, (sizes.get(name) ?? 0) + Buffer.byteLength(code));
  }
  for (const output of Object.values(metafile.outputs)) {
    for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) {
      const part = partOf(input);
      sizes.set(part, (sizes.get(part) ?? 0) + bytesInOutput);
    }
  }
  for (const [part, bytes] of [...sizes].sort((a, b) => b[1] - a[1])) {
    if (bytes >= 1024) console.log(`  ${kb(bytes)}  ${part}`);
  }
  console.log(`  ${kb(total)}  razem → ${relative(ROOT, OUT)}`);
  const start = total - [...parts.values()].reduce((sum, { code }) => sum + Buffer.byteLength(code), 0);
  console.log(`  ${kb(start)}  w tym na start`);
  for (const [name, bytes, limit] of [['start', start, BUDGET.start], ['całość', total, BUDGET.all]]) {
    if (bytes > limit) console.warn(`\n  UWAGA: ${name} waży ${kb(bytes).trim()}, budżet to ${kb(limit).trim()}. Aplikacja wolniej się otwiera.`);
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
  console.error(`\n${lines.join('\n')}\n  Widok nie został złożony. Poprzedni plik zostaje bez zmian.\n`);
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
    // The view speaks the bridge's language, so its protocol is a source too.
    ...[VIEW, join(ROOT, 'src/bridge')].flatMap((dir) => [dir, ...readdirSync(dir, { recursive: true }).map((f) => join(dir, f))]),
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
