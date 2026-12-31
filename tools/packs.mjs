/**
 * Cuts the bundle into packs, so a phone reads only what it is about to show.
 *
 *   1. esbuild splits the view into small chunks (tools/build-view.mjs, `splitting`)
 *   2. here the chunks are put together into packs: `start` and one for every feature, with what several
 *      features share in packs of their own; each pack is bundled again, so inside it nothing is lost
 *   3. every pack except `start` lies in the document compressed, and tools/packs-loader.js opens it on import().
 *      One asked for with `__tapi.now(import(…))` lies there as it is and is opened on the spot, without a promise:
 *      only for what is needed in the middle of drawing and may stand on nothing but the start (a language of the glossary)
 *
 * Nobody chooses packs by hand: `import('./Screen')` in a feature is enough. What `start` weighs is decided by
 * what main.tsx reaches without import(): keep heavy things out of kit, shell and the index.tsx of a feature.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import esbuild from 'esbuild';

const LOADER = join(dirname(fileURLToPath(import.meta.url)), 'packs-loader.js');
export const START = 'start';
/** A module this small, standing on nothing new, is not worth opening a pack for. */
const TINY = 2048;
/** Code shared by a few features and larger than this gets a pack of its own instead of weighing on everybody. */
const LONELY = 5 * 1024;
const FEW = 4;

/* ──────────────────────────────────────────────────────────────── styles ─── */

/** Every stylesheet in the order the whole app has them. The order decides which rule wins, so it never changes. */
export function sheetOrder(metafile, entry) {
  const seen = new Set();
  const order = [];
  const walk = (input) => {
    if (seen.has(input)) return;
    seen.add(input);
    for (const { path, external } of metafile.inputs[input]?.imports ?? []) if (!external) walk(path);
    if (input.endsWith('.css')) order.push(input);
  };
  walk(entry);
  return order;
}

/* ───────────────────────────────────────────────────── which chunk where ─── */

const world = (home) => /^(guest|biz|admin)-/.exec(home)?.[1] ?? null;
const slug = (text) => text.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();

/** The pack a dynamically imported module belongs to, from the place of its file. */
function homeOf(entry) {
  const feature = /^src\/view\/(guest|biz|admin)\/([^/]+)\//.exec(entry);
  if (feature) return `${feature[1]}-${slug(feature[2])}`;
  // Of the demo only its front door is „demo”: what it reads later, like the sample places of another town, stays apart.
  const area = /^src\/view\/(?:api\/(demo)\/index\.|(map|stand)\/)/.exec(entry);
  if (area) return area[1] ?? area[2];
  return slug(entry.replace(/^.*?src\/view\//, '').replace(/\.[^.]+$/, ''));
}

/**
 * @param {string} first   the feature of the first screen; what it shares with others comes with the start anyway
 * @returns {Map<string, string>} output file → pack
 */
function assign(metafile, app, first) {
  const outputs = Object.fromEntries(Object.entries(metafile.outputs).filter(([file]) => file.endsWith('.js')));
  const standsOn = (file) => outputs[file].imports.filter(({ kind, external }) => !external && kind === 'import-statement').map(({ path }) => path);
  const below = (file, found = new Set()) => {
    if (found.has(file)) return found;
    found.add(file);
    for (const next of standsOn(file)) below(next, found);
    return found;
  };
  const start = below(app);
  const pack = new Map([...start].map((file) => [file, START]));

  const importers = new Map();
  for (const [file, { imports }] of Object.entries(outputs)) {
    for (const { path, kind } of imports) if (kind === 'dynamic-import') importers.set(path, [...(importers.get(path) ?? []), file]);
  }

  // Which features reach a chunk. What a chunk stands on is reached by at least the same ones.
  const homes = new Map();
  const tiny = [];
  for (const file of Object.keys(outputs)) {
    if (!outputs[file].entryPoint || start.has(file)) continue;
    const all = [...below(file)];
    if (importers.has(file) && all.reduce((sum, one) => sum + (start.has(one) ? 0 : outputs[one].bytes), 0) < TINY) {
      tiny.push(file);
      continue;
    }
    for (const other of all) homes.set(other, (homes.get(other) ?? new Set()).add(homeOf(outputs[file].entryPoint)));
  }

  // A tiny module goes wherever it is asked for, with the little it stands on.
  for (const file of tiny) {
    const from = importers.get(file);
    const all = [...below(file)];
    if (from.some((one) => start.has(one))) all.forEach((one) => (start.add(one), pack.set(one, START)));
    else {
      const asked = from.flatMap((one) => [...(homes.get(one) ?? [])]);
      if (!asked.length) asked.push(homeOf(outputs[file].entryPoint));
      for (const one of all) homes.set(one, new Set([...(homes.get(one) ?? []), ...asked]));
    }
  }

  // A pack asked for only from inside another one finds it open, so what the two share lies in that other one:
  // every name read from a neighbour costs bytes, and a pack of its own would be opened together with it anyway.
  const inside = new Map();
  for (const [file, from] of importers) {
    if (!homes.has(file)) continue;
    const home = homeOf(outputs[file].entryPoint);
    const askers = from.flatMap((one) => (start.has(one) ? [START] : [...(homes.get(one) ?? [START])]));
    inside.set(home, new Set([...(inside.get(home) ?? []), ...askers.filter((one) => one !== home)]));
  }
  const outerOf = (home) => (inside.get(home)?.size === 1 ? [...inside.get(home)][0] : START);
  for (const [file, list] of homes) homes.set(file, new Set([...list].filter((home) => !list.has(outerOf(home)))));

  // Read before the first screen whatever happens: its own things, and those of both engines.
  const early = (list) => list.includes(first) || (list.includes('demo') && list.includes('api-live'));
  const nameOf = (list) => {
    if (list.length === 1) return list[0];
    if (early(list)) return 'wspolne';
    if (list.includes('demo')) return 'wspolne-demo';
    const worlds = new Set(list.map(world));
    return worlds.size === 1 && !worlds.has(null) ? `wspolne-${[...worlds][0]}` : 'wspolne-reszta';
  };
  // Chunks reached by the same few features and heavy together: they get a pack of their own.
  const heavy = new Map();
  const listOf = (file) => [...homes.get(file)].sort();
  for (const file of homes.keys()) {
    const list = listOf(file);
    if (!start.has(file) && list.length > 1 && list.length <= FEW && !early(list)) heavy.set(list.join('-'), (heavy.get(list.join('-')) ?? 0) + outputs[file].bytes);
  }
  for (const file of homes.keys()) {
    if (start.has(file)) continue;
    const list = listOf(file);
    pack.set(file, heavy.get(list.join('-')) > LONELY ? `wspolne-${list.join('-')}` : nameOf(list));
  }
  // Packs may not stand on each other in a ring. A heavy pack in between goes back to the common one.
  for (;;) {
    const edges = new Map();
    for (const [file, id] of pack) for (const next of standsOn(file)) if (pack.get(next) !== id) edges.set(id, (edges.get(id) ?? new Set()).add(pack.get(next)));
    const ring = findRing(edges);
    if (!ring) return pack;
    const keep = ring.find((id) => /^wspolne(-(guest|biz|admin|reszta|demo))?$/.test(id)) ?? ring[0];
    for (const [file, id] of pack) if (ring.includes(id)) pack.set(file, ring.includes(START) ? START : keep);
  }
}

function findRing(edges) {
  const done = new Set();
  const walk = (id, path) => {
    if (path.includes(id)) return path.slice(path.indexOf(id));
    if (done.has(id)) return null;
    for (const next of edges.get(id) ?? []) {
      const ring = walk(next, [...path, id]);
      if (ring) return ring;
    }
    done.add(id);
    return null;
  };
  for (const id of edges.keys()) {
    const ring = walk(id, []);
    if (ring) return ring;
  }
  return null;
}

/* ─────────────────────────────────────────────────────────── one pack ─── */

const short = (index) => index.toString(36);
/** A, B … Z, A0, B0 …: what a pack gives to others starts with a big letter, so it is never `default`, `then` or `n5`. */
const given = (index) => String.fromCharCode(65 + (index % 26)) + (index < 26 ? '' : short(Math.floor(index / 26) - 1));

/** Bundles the chunks of one pack again. Names from other packs are read through `require("pack:…")`. */
async function bundlePack(id, all, settings) {
  const { chunks, pack, numbers, names, texts, maps } = all;
  const mine = [...pack].filter(([, of]) => of === id).map(([file]) => file);
  const wanted = mine.filter((file) => all.reached.has(file));
  const contents = [
    ...(id === START ? [`import ${JSON.stringify(all.app)};`] : []),
    ...mine.filter((file) => chunks[file].entryPoint && file !== all.app).map((file) => `export * as n${short(numbers.get(file))} from ${JSON.stringify(file)};`),
    ...wanted.filter((file) => chunks[file].exports.length).map((file) => `export { ${chunks[file].exports.map((name, i) => `${name} as ${names.get(file)[i]}`).join(', ')} } from ${JSON.stringify(file)};`),
  ].join('\n');

  const { outputFiles, metafile } = await esbuild.build({
    ...settings,
    entryPoints: undefined,
    stdin: { contents, resolveDir: '/' },
    outfile: 'pack.js',
    bundle: true,
    write: false,
    metafile: true,
    sourcemap: maps ? 'external' : false,
    sourcesContent: false,
    format: 'cjs',
    platform: 'neutral',
    logLevel: 'silent',
    plugins: [
      {
        name: 'packs',
        setup(build) {
          build.onResolve({ filter: /.*/ }, ({ path, kind, importer }) => {
            if (path.startsWith('text:')) return { path: `pack:${slug(path)}`, external: true };
            const file = path.startsWith('./') ? join('out', path) : path;
            if (path.startsWith('pack:')) return { path, external: true };
            if (!chunks[file]) throw new Error(`${importer}: nieznany kawałek ${path}`);
            const where = pack.get(file);
            if (kind === 'dynamic-import') return { path: `pack:${where}#n${short(numbers.get(file))}`, external: true };
            return { path: file, namespace: where === id ? 'chunk' : 'other' };
          });
          build.onLoad({ filter: /.*/, namespace: 'chunk' }, ({ path }) => ({ contents: texts.get(path) + (maps ? `\n//# sourceMappingURL=data:application/json;base64,${Buffer.from(maps.get(path)).toString('base64')}` : ''), loader: 'js' }));
          build.onLoad({ filter: /.*/, namespace: 'other' }, ({ path }) => {
            const passed = chunks[path].exports.map((name, i) => `${names.get(path)[i]} as ${name}`);
            return { contents: passed.length ? `export { ${passed.join(', ')} } from "pack:${pack.get(path)}";` : `import "pack:${pack.get(path)}";`, loader: 'js' };
          });
        },
      },
    ],
  });
  let code = outputFiles.find(({ path }) => path.endsWith('.js')).text;
  const inputs = maps ? weightOf(code, JSON.parse(outputFiles.find(({ path }) => path.endsWith('.map')).text)) : {};
  const loads = /\bimport\(\s*"pack:([\w-]+)#(\w+)"\s*\)/g;
  const plain = new Set();
  code = code.replace(/\b__tapi\.now\(\s*import\(\s*"pack:([\w-]+)#(\w+)"\s*\)\s*\)/g, (_, to, key) => (plain.add(to), `__tapi.now("${to}","${key}")`));
  code = code.replace(loads, '__tapi.load("$1","$2")');
  if (/\bimport\(\s*"pack:/.test(code)) throw new Error(`Paczka ${id}: import() nie dał się zamienić`);
  const output = Object.entries(metafile.outputs).find(([file]) => file.endsWith('.js'))[1];
  const needs = [...new Set(output.imports.filter((i) => i.external && i.kind !== 'dynamic-import').map((i) => i.path.slice('pack:'.length)))];
  return { id, code, needs, chunks: mine, inputs, plain };
}

/* ────────────────────────────────────────────────────────────── all ─── */

/**
 * @param {object} result    esbuild's result of the split build (metafile, outputFiles; outdir `out`)
 * @param {object} options
 * @param {string} options.entry      the first module, as in the metafile
 * @param {string} options.first      the pack of the first screen, `guest-…`
 * @param {object} options.settings   esbuild settings of the second pass (minify, target)
 * @param {(file: string) => Promise<string>} options.sheet   a stylesheet ready to be put in the document
 * @param {Map<string, string>} options.text   texts imported as `text:…` (the worker of the map)
 */
export async function makePacks(result, { entry, first, settings, sheet, text }) {
  const { metafile } = result;
  const chunks = Object.fromEntries(Object.entries(metafile.outputs).filter(([file]) => file.endsWith('.js')));
  const app = Object.keys(chunks).find((file) => chunks[file].entryPoint === entry);
  const pack = assign(metafile, app, first);
  const files = Object.keys(chunks).filter((file) => pack.has(file)).sort();
  const texts = new Map(result.outputFiles.filter((f) => f.path.endsWith('.js')).map((f) => [`out/${f.path.split(/[\\/]out[\\/]/).pop()}`, f.text]));
  // Only when the weight is asked for: `node tools/waga.mjs`.
  const written = result.outputFiles.filter((f) => f.path.endsWith('.js.map'));
  const maps = written.length ? new Map(written.map((f) => [`out/${f.path.split(/[\\/]out[\\/]/).pop().slice(0, -4)}`, f.text])) : null;
  const reached = new Set();
  for (const file of files) {
    for (const { path, kind, external } of chunks[file].imports) if (!external && kind === 'import-statement' && pack.get(path) !== pack.get(file)) reached.add(path);
  }
  // The shortest names for the start, which everybody takes from.
  const names = new Map();
  let count = 0;
  for (const file of [...reached].sort((a, b) => (pack.get(b) === START) - (pack.get(a) === START))) names.set(file, chunks[file].exports.map(() => given(count++)));
  const all = { app, chunks, pack, texts, maps, names, reached, numbers: new Map(files.map((file, i) => [file, i])) };

  const order = sheetOrder(metafile, entry);
  const ids = [...new Set(pack.values())];
  const made = await Promise.all(ids.map((id) => bundlePack(id, all, settings)));

  const direct = new Map(made.map(({ id, needs }) => [id, new Set(needs)]));
  for (const id of text.keys()) direct.set(slug(id), new Set());
  const deep = (id, found = new Set()) => {
    for (const next of direct.get(id) ?? []) {
      if (next === START || found.has(next)) continue;
      found.add(next);
      deep(next, found);
    }
    return found;
  };

  // A stylesheet goes with the pack of the module that imports it, or whose classes it writes without importing
  // it. With the start when the start has it too; wanted by several packs, it becomes a small pack they all open.
  const sheets = await Promise.all(order.map(async (file, i) => ({ file, order: i, text: await sheet(file), packs: new Set() })));
  for (const { id, chunks: mine } of made) {
    const imported = new Set(mine.flatMap((file) => Object.keys(chunks[file].inputs)).flatMap((input) => (metafile.inputs[input]?.imports ?? []).map(({ path }) => path)));
    for (const one of sheets) if (imported.has(one.file)) one.packs.add(id);
  }
  for (const one of sheets) if (one.packs.has(START)) one.packs = new Set([START]);
  const lost = sheets.filter(({ packs }) => !packs.size);
  if (lost.length) throw new Error(`Style bez paczki: ${lost.map(({ file }) => file).join(', ')}`);
  const defines = new Map(sheets.map((one) => [one, classesOf(one.text)]));
  for (const { id, code } of made) {
    const open = new Set([START, id, ...deep(id)]);
    for (const name of classesIn(code)) {
      const from = sheets.filter((one) => defines.get(one).has(name));
      if (!from.some((one) => [...one.packs].some((pack) => open.has(pack)))) for (const one of from) one.packs.add(id);
    }
  }
  const apart = sheets.filter(({ packs }) => packs.size > 1);
  for (const one of apart) {
    const id = `styl-${slug(one.file.replace(/^.*?src\/view\//, '').replace(/\.css$/, ''))}`;
    for (const user of one.packs) direct.get(user).add(id);
    direct.set(id, new Set());
    made.push({ id, code: '', chunks: [] });
    one.packs = new Set([id]);
  }
  const needs = Object.fromEntries([...direct.keys()].filter((id) => id !== START).map((id) => [id, [...deep(id)].reverse()]));

  const plain = new Set(made.flatMap((one) => [...(one.plain ?? [])]));
  for (const id of plain) if (needs[id].length) throw new Error(`Paczka ${id} ma się otwierać od ręki, a potrzebuje: ${needs[id].join(', ')}`);

  const packs = made.map(({ id, code, inputs = {} }) => {
    const own = sheets.filter((one) => one.packs.has(id));
    const styles = id === START ? '[]' : JSON.stringify(own.map((one) => [one.order, one.text]));
    const script = `__tapi.define(${JSON.stringify(id)},${styles},(function(module,exports,require){${code.trimEnd()}\n}));`;
    return {
      id,
      kind: plain.has(id) ? 'plain' : 'script',
      script: id === START ? script : `${script}\n//# sourceURL=tapi-${id}.js\n`,
      needs: needs[id] ?? [],
      sheets: own,
      inputs,
    };
  });
  for (const [id, value] of text) packs.push({ id: slug(id), kind: 'text', script: value, needs: [], sheets: [], inputs: { [id.replace(/^text:/, 'node_modules/')]: Buffer.byteLength(value) } });

  const place = new Map(Object.keys(needs).map((id, i) => [id, i]));
  const table = Object.fromEntries(Object.entries(needs).map(([id, all]) => [id, all.map((one) => place.get(one))]));
  const loader = await esbuild.transform(readFileSync(LOADER, 'utf8').replace('__NEEDS__', JSON.stringify(table)), { minify: settings.minify, target: settings.target, legalComments: 'none' });
  return { loader: loader.code, packs };
}

/** Classes a stylesheet speaks about. */
const classesOf = (css) => new Set([...css.replace(/url\([^)]*\)/g, '').matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)].map(([, name]) => name));
/** Classes a script puts into the page. A name without a hyphen could be any word, and every folder has its prefix. */
const classesIn = (code) =>
  new Set([...code.matchAll(/className:\s*(?:"([^"]*)"|`([^`]*)`)/g)].flatMap(([, plain, template]) => (plain ?? template).split(/[^\w-]+/)).filter((name) => /^[a-z]+-/.test(name)));

/**
 * How many bytes of a finished pack each source file really takes. Read from the map of the finished text back to
 * the sources (both passes write one when the weight is asked for), so nothing here is an estimate: every letter
 * belongs to the file of the last mark before it, and what no file wrote is called SEAMS.
 */
const SEAMS = 'szwy między plikami';
const DIGITS = new Map([...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].map((letter, value) => [letter, value]));
function weightOf(code, { sources, mappings }) {
  const sizes = {};
  const give = (source, text) => {
    // What the packs are put together with (`chunk:`, `other:`, `pack:`) is nobody's file.
    const name = sources[source]?.match(/(?:node_modules|src|assets)\/.*$/)?.[0] ?? SEAMS;
    if (text) sizes[name] = (sizes[name] ?? 0) + Buffer.byteLength(text);
  };
  const lines = code.split('\n');
  let source = 0;
  let owner = -1;
  mappings.split(';').forEach((marks, index) => {
    const line = `${lines[index]}${index < lines.length - 1 ? '\n' : ''}`;
    let column = 0;
    let from = 0;
    for (const mark of marks ? marks.split(',') : []) {
      const numbers = [];
      let value = 0;
      let shift = 0;
      for (const letter of mark) {
        const digit = DIGITS.get(letter);
        value += (digit & 31) << shift;
        shift += 5;
        if (digit & 32) continue;
        numbers.push(value & 1 ? -(value >> 1) : value >> 1);
        value = shift = 0;
      }
      column += numbers[0];
      give(owner, line.slice(from, column));
      from = column;
      if (numbers.length > 1) source += numbers[1];
      owner = numbers.length > 1 ? source : -1;
    }
    give(owner, line.slice(from));
  });
  return sizes;
}

/** One line of the document for a pack that waits. Base64, because HTML cannot carry raw bytes. */
export const packed = (text) => deflateSync(Buffer.from(text, 'utf8'), { level: 9 }).toString('base64');
