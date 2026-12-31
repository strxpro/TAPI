/**
 * What still has to be filled in before the documents may be shown to people.
 *
 *   node src/view/legal/check.mjs            lists it, always ends well
 *   node src/view/legal/check.mjs --strict   ends with an error while anything is missing (production builds)
 *   node src/view/legal/check.mjs --export   also writes the drafts for the lawyer into docs/prawo/
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const DOCS = join(ROOT, 'docs/prawo');
const args = process.argv.slice(2);

const FILES = {
  terms: 'REGULAMIN-GOSCIE',
  privacy: 'POLITYKA-PRYWATNOSCI',
  biz: 'REGULAMIN-LOKALE',
};
const LANGUAGES = { terms: ['pl', 'en', 'it'], privacy: ['pl', 'en', 'it'], biz: ['pl'] };

const out = join(ROOT, `node_modules/.tapi-legal-${process.pid}.mjs`);
let legal;
try {
  await esbuild.build({ entryPoints: [join(HERE, 'index.ts')], outfile: out, bundle: true, platform: 'node', format: 'esm', logLevel: 'error' });
  legal = await import(pathToFileURL(out).href);
} finally {
  await rm(out, { force: true });
}

const cell = (text) => text.replaceAll('|', '\\|');
const markdown = (block) => {
  if (typeof block === 'string') return block;
  if (Array.isArray(block)) return block.map((item) => `- ${item}`).join('\n');
  const line = (cells) => `| ${cells.map(cell).join(' | ')} |`;
  return [line(block.head), line(block.head.map(() => '---')), ...block.rows.map(line)].join('\n');
};

if (args.includes('--export')) {
  await mkdir(DOCS, { recursive: true });
  for (const [id, name] of Object.entries(FILES)) {
    for (const locale of LANGUAGES[id]) {
      // The lawyer reads everything that can ever be on the screen, also what comes with „Karta Google”.
      const doc = legal.getLegalDoc(id, locale, undefined, { google: true });
      const always = new Set(legal.getLegalDoc(id, locale).sections.flatMap(({ body }) => body).map((block) => JSON.stringify(block)));
      const marked = (block) => (always.has(JSON.stringify(block)) ? markdown(block) : `${markdown(block)} *(Tylko gdy w panelu jest włączona „Karta Google”.)*`);
      const status = legal.isApproved(id)
        ? `> Zatwierdzone: ${legal.APPROVED[id].by}, ${legal.APPROVED[id].on}.`
        : '> **PROJEKT do sprawdzenia przez prawnika.** To nie jest porada prawna ani gotowy dokument.';
      const text = [
        `# ${doc.title}`,
        `${status}\n>\n> Plik powstaje z \`src/view/legal/\` poleceniem \`node src/view/legal/check.mjs --export\`. Uwagi nanoś tu, poprawki wchodzą tam.\n> Odcisk treści: \`${legal.legalFingerprint(id)}\` (wspólny dla wszystkich języków).`,
        `${doc.validFrom}.`,
        doc.short.map((line) => `- ${line}`).join('\n'),
        ...doc.sections.map((section, i) => [`## ${i + 1}. ${section.title}`, ...section.body.map(marked)].join('\n\n')),
      ].join('\n\n');
      await writeFile(join(DOCS, `${name}${locale === 'pl' ? '' : `.${locale}`}.md`), `${text}\n`);
    }
  }
  console.log('  Projekty zapisane w docs/prawo/.');
}

const missing = legal.missingFields();
const needed = missing.filter((field) => !field.optional);
const unapproved = Object.keys(FILES).filter((id) => !legal.isApproved(id));

if (missing.length) {
  console.log('  Dokumenty prawne: puste pola w src/view/legal/operator.ts');
  for (const field of missing) console.log(`    ${field.key.padEnd(17)} ${field.name}${field.optional ? ' (tylko gdy działa odczyt menu)' : ''}`);
}
for (const id of unapproved) {
  const changed = legal.APPROVED[id] ? 'zmienił się po zatwierdzeniu' : 'prawnik jeszcze go nie zatwierdził';
  console.log(`  ${FILES[id]}: ${changed} (odcisk ${legal.legalFingerprint(id)})`);
}
if (!needed.length && !unapproved.length) console.log('  Dokumenty prawne: komplet.');
else console.log('  Co wpisać i skąd to wziąć: docs/prawo/DO-UZUPELNIENIA.md');

process.exitCode = args.includes('--strict') && (needed.length || unapproved.length) ? 1 : 0;
