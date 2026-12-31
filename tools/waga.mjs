/**
 * What the app weighs and why, and whether it is not too much.
 *
 *   node tools/waga.mjs            builds the view aside and prints every folder and every pack
 *   node tools/waga.mjs --check    the same, only the totals
 *
 * Both end with an error when a limit is passed, and so does `build-view --check`, which makes a release.
 * An ordinary `npm run view` only warns, so nobody is stopped in the middle of work.
 *
 * The limits are a promise to a person with an old phone, not a description of today. When one is passed,
 * make something lighter; raising a limit is a decision of the lead, written down with the reason.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KB = 1024;
const MB = 1024 * KB;

export const LIMITS = {
  /**
   * The whole document: it goes from the phone to the web view as one text at every start. Raised from 5 MB when
   * real venues of three towns came with their own photographs, and recorded sounds; from 6 MB for the model of the town,
   * leading along the streets and films in stories. What the start reads did not grow either time.
   */
  all: 6.5 * MB,
  /** What is read before the first screen can be touched, unpacked: the styles and the script of the start, the first screen, the demo. */
  start: 1.4 * MB,
  /** The same with the demo, which carries the venues of three towns. Nobody with a real account loads it. */
  startDemo: 1.6 * MB,
  /** The part of it that is one script: one task that nothing can interrupt. */
  script: 800 * KB,
  /** One screen with what only it needs: opened on a slow phone it may not hold the finger up. */
  pack: 200 * KB,
  /**
   * Photographs and drawings of the demo, all together. Raised from 1.5 MB when the look „Okno” brought photographs
   * the height of a phone and things cut out of them. They are only text until one is shown, so the start does not feel them.
   */
  photos: 3 * MB,
};
/**
 * Packs that are opened once, away from the first screen, and cannot be cut: a library or a whole engine.
 * The demo is the exception: it opens with the first screen and counts into `startDemo`, so mind it when a method is added.
 */
const LARGE = { map: 1100 * KB, stand: 860 * KB, 'api-live': 240 * KB, demo: 520 * KB };

/** How many of the heaviest files of the start are named. */
const HEAVY = 30;

/** The pack of the first screen a person sees. */
export const FIRST = 'guest-miasto';

const bytes = (text) => Buffer.byteLength(text);
const kb = (size) => `${Math.round(size / KB).toLocaleString('pl-PL')} kB`.padStart(9);
const sum = (list) => list.reduce((total, one) => total + one, 0);

function folderOf(input) {
  const path = input.replace(/^[\w-]+:/, '');
  const pkg = path.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];
  if (pkg) return pkg === 'react-dom' || pkg === 'scheduler' || pkg === 'react' ? 'react' : pkg.startsWith('@supabase/') ? '@supabase' : pkg;
  const parts = path.split('/');
  if (parts[0] !== 'src' || parts[1] !== 'view') return parts.slice(0, 2).join('/');
  const depth = ['guest', 'biz', 'admin'].includes(parts[2]) || (parts[2] === 'api' && parts[3] === 'demo') ? 4 : 3;
  return parts.slice(0, Math.min(depth, parts.length - 1)).join('/') || 'src/view';
}

/** Prints the weight and returns `true` when a limit is passed. */
export function weigh({ packs, parts, html, loader, out, full, budget }) {
  const byId = new Map(packs.map((pack) => [pack.id, pack]));
  const start = byId.get('start');
  const styleOf = (pack) => sum(pack.sheets.map(({ text }) => bytes(text)));
  // `script` of a waiting pack already holds its styles.
  const unpacked = (pack) => bytes(pack.script) + (pack.id === 'start' ? styleOf(pack) : 0);
  const withNeeds = (id) => [id, ...(byId.get(id)?.needs ?? [])].filter((name) => byId.has(name));

  const first = withNeeds(FIRST);
  // Of the languages of the glossary a phone reads one: the heaviest counts.
  const [language] = packs.filter(({ kind }) => kind === 'plain').sort((a, b) => unpacked(b) - unpacked(a));
  const own = unpacked(start) + bytes(loader) + (language ? unpacked(language) : 0);
  const seen = own + sum(first.map((id) => unpacked(byId.get(id))));
  const demo = sum(withNeeds('demo').filter((id) => !first.includes(id)).map((id) => unpacked(byId.get(id))));
  const live = sum(withNeeds('api-live').filter((id) => !first.includes(id)).map((id) => unpacked(byId.get(id))));
  const photos = sum([...parts].filter(([id]) => id.startsWith('photo-')).map(([, { code }]) => bytes(code)));
  const total = bytes(html);
  const waiting = packs.filter(({ id }) => id !== 'start');

  if (full) {
    // Three columns: everything, what is read before the first screen with the demo, and the first script alone.
    const early = new Set(['start', language?.id, ...first, ...withNeeds('demo')]);
    const files = new Map();
    const folders = new Map();
    const add = (map, name, size, id) => {
      const [all, seenAt, now] = map.get(name) ?? [0, 0, 0];
      map.set(name, [all + size, seenAt + (early.has(id) ? size : 0), now + (id === 'start' ? size : 0)]);
    };
    for (const pack of packs) {
      for (const [file, size] of [...Object.entries(pack.inputs), ...pack.sheets.map(({ file, text }) => [file, bytes(text)])]) {
        add(files, file, size, pack.id);
        add(folders, folderOf(file), size, pack.id);
      }
    }
    const cell = (size) => (size >= 512 ? kb(size) : ''.padStart(9));
    console.log('\n  FOLDERY, po zmniejszeniu, przed spakowaniem        razem   do pierwszego ekranu   pierwszy skrypt');
    for (const [folder, [size, seenAt, now]] of [...folders].sort((a, b) => b[1][0] - a[1][0])) {
      if (size >= 512) console.log(`    ${folder.padEnd(42)} ${kb(size)}   ${cell(seenAt)}              ${cell(now)}`.trimEnd());
    }
    console.log('\n  NAJCIĘŻSZE PLIKI do pierwszego ekranu z pokazem                       pierwszy skrypt');
    for (const [file, [, seenAt, now]] of [...files].sort((a, b) => b[1][1] - a[1][1]).slice(0, HEAVY)) console.log(`    ${file.padEnd(60)} ${kb(seenAt)}   ${cell(now)}`.trimEnd());
    console.log('\n  PACZKI                                    rozpakowana  w dokumencie   potrzebuje');
    for (const pack of [...waiting].sort((a, b) => unpacked(b) - unpacked(a))) {
      const inside = pack.kind === 'plain' ? unpacked(pack) : bytes(html.match(new RegExp(`id="pack-${pack.id}"[^>]*>([^<]*)<`))?.[1] ?? '');
      console.log(`    ${pack.id.padEnd(38)} ${kb(unpacked(pack))}    ${kb(inside)}   ${pack.needs.join(', ')}`);
    }
    console.log('');
  }

  const checks = [
    ['cały plik', total, LIMITS.all],
    ['start z pokazem, do pierwszego ekranu', seen + demo, LIMITS.startDemo],
    ['start z prawdziwym serwerem', seen + live, LIMITS.start],
    ['  w tym pierwszy skrypt', bytes(start.script) + bytes(loader), LIMITS.script],
    ['zdjęcia', photos, LIMITS.photos],
  ];
  for (const [name, size, limit] of checks) console.log(`  ${kb(size)}  ${name}${budget ? `  (limit ${kb(limit).trim()})` : ''}`);
  console.log(`  ${String(waiting.length).padStart(6)} paczek czeka → ${out}`);
  if (!budget) return false;

  const heavy = waiting.filter((pack) => pack.kind !== 'text').map((pack) => [`paczka ${pack.id}`, unpacked(pack), LARGE[pack.id] ?? LIMITS.pack]);
  const over = [...checks, ...heavy].filter(([, size, limit]) => size > limit);
  for (const [name, size, limit] of over) console.warn(`\n  ZA DUŻO: ${name.trim()} waży ${kb(size).trim()}, a może ${kb(limit).trim()}. Co ile waży: node tools/waga.mjs`);
  return over.length > 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = mkdtempSync(join(tmpdir(), 'tapi-waga-'));
  const brief = process.argv.includes('--check');
  const { status } = spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'build-view.mjs'), brief ? '--budget' : '--waga', `--out=${join(folder, 'app.html')}`], { stdio: 'inherit' });
  rmSync(folder, { recursive: true, force: true });
  process.exit(status ?? 1);
}
