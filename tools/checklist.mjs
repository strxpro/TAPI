/**
 * Prints the acceptance checks of one folder from tests/checklist.json.
 *
 *   node tools/checklist.mjs                       folders and how many checks each has
 *   node tools/checklist.mjs guest/mapa            its checks in full, then the shared ones by title
 *   node tools/checklist.mjs guest/mapa --wszystko the shared ones in full as well
 *   node tools/checklist.mjs guest/mapa db P0      only what a database test must cover, only P0
 *   node tools/checklist.mjs G-MAPA-02             one check
 *   node tools/checklist.mjs --sprawdz             is the list itself in order (exit code 1 when not)
 *   node tools/checklist.mjs --dok                 writes the lists of docs/KONTROLA.md again
 */
import { readFileSync, writeFileSync } from 'node:fs';

const file = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(file(path), 'utf8');
const all = JSON.parse(read('tests/checklist.json'));

const GROUPS = {
  guest: 'wejscie miasto szukaj mapa lokal rezerwacja stuknij nagrody plan ekipa pokoj ja ustawienia powiadomienia',
  biz: 'start dzis rezerwacje odbierz oferty relacje lokal menu opinie zespol stojak wyniki plan ustawienia',
  admin: 'kolejka lokale wyslij ludzie biznes tresci dziennik',
};
const SCREENS = Object.entries(GROUPS).flatMap(([world, names]) => names.split(' ').map((name) => `${world}/${name}`));
const FOLDERS = ['*', 'guest/*', 'biz/*', 'admin/*', ...SCREENS, 'shell', 'api', 'supabase', 'native', 'web', 'tools'];
const KINDS = ['e2e', 'unit', 'db', 'telefon'];
const LEVELS = ['P0', 'P1', 'P2', 'P3'];
const byLevel = (a, b) => LEVELS.indexOf(a.severity) - LEVELS.indexOf(b.severity);
const kinds = (check) => check.test.map((t) => t.kind).filter((kind, i, list) => list.indexOf(kind) === i).join(', ');
const line = (check) => `  ${check.id.padEnd(18)} ${check.severity}  ${check.title}`;

const full = (check) => [
  `${check.id}  ${check.severity}  ${check.title}`,
  ...check.steps.map((step, i) => `  ${i + 1}. ${step}`),
  ...check.expect.map((text) => `  [ ] ${text}`),
  ...check.test.map(({ kind, how }) => `  ${kind}: ${how}`),
  '',
].join('\n');

function problems() {
  const found = [];
  const ids = new Set();
  // A method written in a check must exist in the contract or on the bridge.
  const names = [read('src/view/api/contract.ts'), read('src/bridge/protocol.ts')]
    .flatMap((source) => [...source.matchAll(/^ {2}'([a-z]+(?:\.[a-zA-Z]+)+)':/gm)].map((m) => m[1]));
  const areas = new Set(names.map((name) => name.split('.')[0]));
  for (const check of all) {
    const say = (text) => found.push(`${check.id}: ${text}`);
    if (ids.has(check.id)) say('ten numer jest dwa razy');
    ids.add(check.id);
    if (!FOLDERS.includes(check.folder)) say(`nie ma folderu ${check.folder}`);
    if (!LEVELS.includes(check.severity)) say(`nieznana waga ${check.severity}`);
    if (!check.title || !check.steps.length || !check.expect.length || !check.test.length) say('brakuje tytułu, kroków, wyniku albo testu');
    for (const { kind, how } of check.test) {
      if (!KINDS.includes(kind) || !how) say(`nieznany rodzaj testu ${kind}`);
      for (const [word] of how.matchAll(/(?<![\w.'/])[a-z]+(?:\.[a-zA-Z]+)+/g)) {
        const known = names.some((name) => word === name || word.startsWith(`${name}.`) || name.startsWith(`${word}.`));
        if (areas.has(word.split('.')[0]) && !known) say(`nie ma metody ${word}`);
      }
    }
  }
  for (const folder of FOLDERS) if (!all.some((check) => check.folder === folder)) found.push(`${folder}: brak punktów`);
  return found;
}

function writeDoc() {
  const table = (folder) => {
    const own = all.filter((check) => check.folder === folder).sort(byLevel);
    const rows = own.map((check) => `| ${check.id} | ${check.severity} | ${check.title} | ${kinds(check)} |`);
    return [`### \`${folder}\``, '', '| Numer | Waga | Co ma być prawdą | Sprawdza |', '|---|---|---|---|', ...rows, ''].join('\n');
  };
  const [start, end] = ['<!-- lista:start -->', '<!-- lista:koniec -->'];
  const doc = read('docs/KONTROLA.md');
  if (!doc.includes(start) || !doc.includes(end)) throw new Error('docs/KONTROLA.md: brakuje znaczników listy');
  const [before, after] = [doc.slice(0, doc.indexOf(start)), doc.slice(doc.indexOf(end))];
  writeFileSync(file('docs/KONTROLA.md'), `${before}${start}\n\n${FOLDERS.map(table).join('\n')}\n${after}`);
}

const args = process.argv.slice(2);
const kind = args.find((arg) => KINDS.includes(arg));
const level = args.find((arg) => LEVELS.includes(arg));
const target = args.find((arg) => !arg.startsWith('--') && arg !== kind && arg !== level)?.replace(/^src\/view\//, '').replace(/\/$/, '');
const list = all
  .filter((check) => (!kind || check.test.some((t) => t.kind === kind)) && (!level || check.severity === level))
  .sort(byLevel);

if (args.includes('--sprawdz')) {
  const found = problems();
  console.log(found.length ? found.join('\n') : `W porządku: ${all.length} punktów, ${FOLDERS.length} folderów.`);
  process.exitCode = found.length ? 1 : 0;
} else if (args.includes('--dok')) {
  writeDoc();
} else if (!target) {
  for (const folder of FOLDERS) {
    const own = list.filter((check) => check.folder === folder);
    console.log(`${folder.padEnd(24)}${String(own.length).padStart(4)}   P0: ${own.filter((check) => check.severity === 'P0').length}`);
  }
  console.log(`${'razem'.padEnd(24)}${String(list.length).padStart(4)}`);
} else if (all.some((check) => check.id === target)) {
  console.log(full(all.find((check) => check.id === target)));
} else if (!FOLDERS.some((folder) => folder === target || folder.startsWith(`${target}/`))) {
  console.error(`Nie znam „${target}”. Foldery: node tools/checklist.mjs`);
  process.exitCode = 1;
} else {
  const own = list.filter((check) => check.folder === target || (check.folder.startsWith(`${target}/`) && !check.folder.endsWith('*')));
  const shared = list.filter(({ folder }) => SCREENS.some((s) => s.startsWith(target)) && folder !== target && (folder === '*' || folder === `${target.split('/')[0]}/*`));
  console.log(own.map(full).join('\n'));
  if (shared.length) console.log(`Do tego wspólne dla każdego ekranu (${shared.length}):\n`);
  console.log(args.includes('--wszystko') ? shared.map(full).join('\n') : shared.map(line).join('\n'));
}
