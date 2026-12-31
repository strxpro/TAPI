/**
 * Bundles src/view into one self-contained document: assets/app.html.
 * The first screen is an ordinary script; every other screen waits in a compressed pack (tools/packs.mjs).
 *
 *   node tools/build-view.mjs                 build once
 *     --watch      rebuild on every change
 *     --check      also type-check, and fail on any type error, on too much weight (tools/waga.mjs)
 *                  or on one class described in two folders (tools/klasy.mjs)
 *     --budget     fail on too much weight, without checking the types
 *     --waga       the same, and print the weight of every folder and pack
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
import { readFrom, sharedNames } from './klasy.mjs';
import { makePacks, packed, START } from './packs.mjs';
import { FIRST, weigh } from './waga.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VIEW = join(ROOT, 'src/view');
const TARGET = ['safari16.4', 'chrome100'];
const LOADERS = {
  '.woff2': 'dataurl',
  '.png': 'dataurl',
  '.jpg': 'dataurl',
  '.webp': 'dataurl',
  '.avif': 'dataurl',
  '.svg': 'dataurl',
  '.wav': 'dataurl',
  '.mp3': 'dataurl',
  '.glb': 'binary',
  '.bin': 'binary',
};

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
/** Settings of everything that is written into the document. */
const SECOND = { minify: !DEV, target: TARGET, charset: 'utf8', legalComments: 'none' };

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

/** Files that only pass on what lies beside them: a folder's front door. */
const DOORS = ['kit/index.ts', 'legal/index.ts', 'stand/index.ts'].map((file) => join(VIEW, file)).filter(existsSync);
const doors = new Map();

/** What a door gives (name → file) and what it brings by itself (styles). Read again when the file changes. */
function doorAt(file) {
  const changed = statSync(file).mtimeMs;
  const known = doors.get(file);
  if (known?.changed === changed) return known;
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = new Map();
  for (const [, list, from] of text.matchAll(/^export \{([^}]*)\} from '([^']+)';/gm)) {
    for (const one of namesIn(list)) names.set(one.as, { name: one.name, file: resolve(dirname(file), from) });
  }
  const brings = [...text.matchAll(/^import '([^']+)';/gm)].map(([, from]) => resolve(dirname(file), from));
  const door = { changed, names, brings };
  doors.set(file, door);
  return door;
}

/** `A, type B, C as D` → what is left when types are gone. */
const namesIn = (list) =>
  list.split(',').map((one) => one.trim()).filter((one) => one && !one.startsWith('type ')).map((one) => {
    const [name, as = name] = one.split(/\s+as\s+/);
    return { name, as };
  });

function straight(text, path) {
  return text.replace(/^import \{([^}]*)\} from '(\.[^']*)';/gm, (whole, list, from) => {
    const to = resolve(dirname(path), from);
    const file = DOORS.find((door) => door === to || door === join(to, 'index.ts'));
    if (!file) return whole;
    const door = doorAt(file);
    const wanted = namesIn(list);
    // A name the door does not list by itself (`export *`, its own constant): this import stays as it is.
    if (wanted.some(({ name }) => !door.names.has(name))) return whole;
    const lines = [
      ...(wanted.length ? door.brings : []).map((one) => `import ${JSON.stringify(one)};`),
      ...wanted.map(({ name, as }) => {
        const real = door.names.get(name);
        return `import { ${real.name} as ${as} } from ${JSON.stringify(real.file)};`;
      }),
    ];
    // The lines below keep their numbers, for the messages of the bundler.
    return lines.join(' ') + '\n'.repeat(whole.split('\n').length - 1);
  });
}

/** Things that lie in the document beside the packs, as they are: photographs. */
const parts = new Map();
/** Texts imported as `worker:pkg/file.mjs`: whole scripts that another thread will run. */
const texts = new Map();

/** One language of the glossary: a phone reads the one it speaks, in the moment somebody asks for the first word of it. */
const LANGUAGE = /[\\/]i18n[\\/]words[\\/](?:pl|en|it)\.ts$/;
const WHOLE = '?whole';

const partsPlugin = {
  name: 'parts',
  setup(build) {
    build.onResolve({ filter: /\?whole$/ }, ({ path }) => ({ path: path.slice(0, -WHOLE.length), suffix: WHOLE }));
    // A screen that takes two things from kit/index.ts does not need the other thirty. The bundler cuts by files,
    // so the import is written out: straight from the files the two things live in, and the rest stays apart.
    build.onLoad({ filter: /\.tsx?$/, namespace: 'file' }, async ({ path, suffix }) => {
      if (!path.startsWith(VIEW)) return null;
      if (LANGUAGE.test(path) && !suffix) return { contents: `export default () => __tapi.now(import(${JSON.stringify(path + WHOLE)})).default();`, watchFiles: [path] };
      const contents = straight(await readFile(path, 'utf8'), path);
      return { contents, loader: path.endsWith('x') ? 'tsx' : 'ts', watchFiles: [path] };
    });

    // Only its place in the order is needed here: the text goes into the document, see `sheet()`.
    build.onLoad({ filter: /\.css$/, namespace: 'file' }, ({ path }) => ({ contents: '', loader: 'js', watchFiles: [path] }));

    // Photographs lie beside the script, so starting the app does not parse a megabyte of them.
    build.onLoad({ filter: /\.(webp|avif)$/, namespace: 'file' }, async ({ path }) => {
      const id = `photo-${relative(VIEW, path).replace(/[^a-z0-9]+/gi, '-')}`;
      parts.set(id, { isScript: false, code: (await readFile(path)).toString('base64') });
      return { contents: `export default 'data:image/${path.slice(-4)};base64,' + document.getElementById('${id}').textContent;`, watchFiles: [path] };
    });

    // `import source from 'worker:pkg/file.mjs'` gives a bundled module worker as text, in a pack of its own.
    build.onResolve({ filter: /^worker:/ }, async ({ path }) => {
      const id = `text:${path.slice('worker:'.length)}`;
      if (!texts.has(id)) texts.set(id, await bundleText(path.slice('worker:'.length)));
      return { path: id, external: true };
    });
  },
};

async function bundleText(entry) {
  const { outputFiles } = await esbuild.build({ ...SECOND, absWorkingDir: ROOT, entryPoints: [entry], bundle: true, write: false, format: 'esm', define: { 'import.meta.url': '""' }, logLevel: 'silent' });
  return outputFiles[0].text;
}

/** One stylesheet with its fonts inside. */
async function sheet(file) {
  const { outputFiles } = await esbuild.build({ ...SECOND, absWorkingDir: ROOT, entryPoints: [file], outdir: 'out', bundle: true, write: false, loader: LOADERS, logLevel: 'silent' });
  return outputFiles[0].text.trim();
}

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
    // Which file wrote what, for the weight of folders. The document itself never has it.
    sourcemap: has('--waga') ? 'external' : false,
    sourcesContent: false,
    // Small chunks first; tools/packs.mjs puts them together and shortens the names.
    format: 'esm',
    splitting: true,
    chunkNames: '[name]-[hash]',
    minifySyntax: !DEV,
    platform: 'browser',
    target: TARGET,
    jsx: 'automatic',
    charset: 'utf8',
    legalComments: 'none',
    logLevel: 'silent',
    loader: LOADERS,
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

const FRAME = `${/GOOGLE_HOST = '([^']+)'/.exec(readFileSync(join(ROOT, 'src/view/config/google.ts'), 'utf8'))[1]}/google/`;

function policy(scripts, env) {
  // A local Supabase runs on plain http; https projects are covered by https:.
  const local = env.EXPO_PUBLIC_SUPABASE_URL.startsWith('http://')
    ? ` ${new URL(env.EXPO_PUBLIC_SUPABASE_URL).origin}`
    : '';
  return [
    "default-src 'none'",
    `script-src ${scripts.map(sha256).join(' ')}`,
    // data: is how MapLibre starts its worker where the page has no origin of its own (a file, a sandboxed preview).
    'worker-src blob: data:',
    "style-src 'unsafe-inline'",
    'font-src data:',
    `img-src data: blob: https:${local}`,
    `media-src data: blob: https:${local}`,
    `connect-src data: blob: https: wss:${local}`,
    // Only the page where Google draws its card (src/view/config/google.ts).
    `frame-src ${FRAME}`,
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

const inlineStyle = (css) => css.replace(/<\/(style)/gi, '<\\/$1');

function page({ loader, packs }, env) {
  const start = packs.find(({ id }) => id === START);
  const waiting = packs.filter(({ id }) => id !== START);
  // What lies in the document as it is has to be escaped before it is signed.
  const plain = new Map(waiting.filter(({ kind }) => kind === 'plain').map((pack) => [pack, inlineScript(pack.script)]));
  const script = inlineScript(`${loader}${start.script}__tapi.run(${JSON.stringify(START)});`);
  // Neighbours in the order of the whole app share one element; a later pack puts its own between them.
  const styles = [];
  for (const { order, text } of start.sheets) {
    const last = styles.at(-1);
    if (last && last.next === order) Object.assign(last, { next: order + 1, text: `${last.text}\n${text}` });
    else styles.push({ order, next: order + 1, text });
  }
  const scripts = [script, ...plain.values(), ...waiting.filter(({ kind }) => kind === 'script').map((pack) => pack.script)];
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
${styles.map(({ order, text }) => `<style data-css="${order}">${inlineStyle(text)}</style>`).join('\n')}
</head>
<body>
<div id="root"></div>
${waiting.map((pack) => `<script type="text/plain" id="pack-${pack.id}" data-kind="${pack.kind}">${plain.get(pack) ?? packed(pack.script)}</script>`).join('\n')}
${[...parts].map(([id, { code }]) => `<script type="text/plain" id="${id}">${inlineScript(code)}</script>`).join('\n')}
<script>${script}</script>
</body>
</html>
`;
}

async function finish(result, env) {
  const made = await makePacks(result, { entry: relative(ROOT, ENTRY).replaceAll('\\', '/'), first: FIRST, settings: SECOND, sheet, text: texts });
  const html = page(made, env);
  // Written aside and renamed, so nobody reads half a document while teams build in parallel.
  const temporary = `${OUT}.${process.pid}.tmp`;
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(temporary, html);
  await rename(temporary, OUT);
  const app = ENTRY === join(VIEW, 'main.tsx');
  const tooMuch = weigh({ ...made, parts, html, out: relative(ROOT, OUT), full: has('--waga'), budget: app && !DEV });
  if (tooMuch && ['--check', '--waga', '--budget'].some(has)) process.exitCode = 1;
  const shared = sharedNames(result.metafile, readFrom(ROOT));
  for (const { name, files } of shared) console.warn(`  Uwaga: klasę .${name} opisują dwa foldery, które o sobie nie wiedzą: ${files.join(' i ')}. Zmień nazwę w jednym.`);
  if (shared.length && has('--check')) process.exitCode = 1;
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
  const outside = ['package-lock.json', 'tools/build-view.mjs', 'tools/packs.mjs', 'tools/klasy.mjs', 'tools/packs-loader.js', '.env', '.env.local', 'assets/sounds', 'assets/stojak.glb'];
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
