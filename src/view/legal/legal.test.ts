import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findAlcohol, LIMITS, PLANS, PRICES, TERMS } from '../config/business';
import {
  CONSENTS, getLegalDoc, isTable, LEGAL_VERSIONS, legalFingerprint, legalParts, legalPlainText, LIST_NOTES, missingFields,
  type DocId, type Operator,
} from './index';

const LOCALES = ['pl', 'en', 'it'] as const;
const DOCS: DocId[] = ['terms', 'privacy', 'biz'];

/** Obviously not a company. Only shows that every field reaches the text. */
const same = (text: string) => ({ pl: text, en: text, it: text });
const FULL: Operator = {
  name: 'NAME', register: 'REGISTER', nip: 'NIP0', address: 'ADDRESS', email: 'mail@example.invalid', phone: 'PHONE',
  reportsEmail: 'reports@example.invalid', databaseRegion: 'REGION', emailProvider: 'SENDER', mapProvider: 'MAP', menuScanProvider: 'SCAN',
  keepBackups: same('BACKUPS'), keepLogs: same('LOGS'), keepCases: same('CASES'), keepVenueProof: same('PROOF'),
};

/**
 * One line per version. When this test fails, a document changed: raise its version (TERMS in config/business.ts,
 * or LEGAL_VERSIONS.privacy) and write the new line here. Before the first release it is enough to update the line.
 */
const FINGERPRINTS: Record<DocId, Record<string, string>> = {
  terms: { '2027-01-01': '3a54e6ecb938e8f0' },
  privacy: { '2027-01-01': 'add43db3115eb619', '2027-01-02': 'a6abe360d943c24d' },
  biz: { '2027-01-01': '250cdb2dc521705d' },
};

test('a text cannot change without its version', () => {
  for (const id of DOCS) assert.equal(legalFingerprint(id), FINGERPRINTS[id][LEGAL_VERSIONS[id]], `${id}: treść się zmieniła`);
});

test('versions are the ones the server asks about', () => {
  assert.equal(getLegalDoc('terms', 'pl').version, TERMS.guest);
  assert.equal(getLegalDoc('biz', 'pl').version, TERMS.biz);
});

test('guest documents say the same in every language: sections, blocks, rows', () => {
  for (const id of ['terms', 'privacy'] as const) {
    const shape = LOCALES.map((locale) =>
      JSON.stringify({
        short: getLegalDoc(id, locale, FULL).short.length,
        sections: getLegalDoc(id, locale, FULL).sections.map((s) => [
          s.id,
          s.body.map((b) => (typeof b === 'string' ? 'p' : isTable(b) ? [b.head.length, b.rows.length, b.ids ?? null] : b.length)),
        ]),
      }),
    );
    assert.equal(shape[1], shape[0], `${id}: en`);
    assert.equal(shape[2], shape[0], `${id}: it`);
  }
});

test('the same numbers in every language', () => {
  const numbers = (id: DocId, locale: (typeof LOCALES)[number]) =>
    getLegalDoc(id, locale, FULL).sections.map((s) => (legalPlainText({ ...getLegalDoc(id, locale, FULL), sections: [s] }).match(/\d+/g) ?? []).sort());
  for (const id of ['terms', 'privacy'] as const) {
    for (const locale of ['en', 'it'] as const) assert.deepEqual(numbers(id, locale), numbers(id, 'pl'), `${id} ${locale}`);
  }
});

test('every row of a table has all its cells, section ids do not repeat', () => {
  for (const id of DOCS) for (const locale of LOCALES) {
    const doc = getLegalDoc(id, locale, FULL);
    assert.equal(new Set(doc.sections.map((s) => s.id)).size, doc.sections.length);
    for (const table of doc.sections.flatMap((s) => s.body).filter(isTable)) {
      for (const row of table.rows) assert.equal(row.length, table.head.length, row[0]);
      if (table.ids) assert.equal(table.ids.length, table.rows.length);
    }
  }
});

test('nothing broken in the texts, no emoji', () => {
  const texts = [
    ...DOCS.flatMap((id) => LOCALES.map((locale) => { const d = getLegalDoc(id, locale, FULL); return d.short.join('\n') + legalPlainText(d); })),
    ...Object.values(CONSENTS).flatMap((c) => LOCALES.flatMap((l) => [c.label[l], c.detail?.[l] ?? 'x'])),
    ...Object.values(LIST_NOTES).flatMap((n) => LOCALES.map((l) => n.text[l])),
  ];
  for (const text of texts) {
    assert.ok(text.trim());
    assert.doesNotMatch(text, /undefined|NaN|\[object|\$\{|\p{Extended_Pictographic}|\[(do uzupełnienia|to be filled in|da completare)/u);
  }
});

test('empty fields are visible in the text and listed, full ones reach it', () => {
  const blank = Object.fromEntries(Object.entries(FULL).map(([k, v]) => [k, typeof v === 'string' ? '' : same('')])) as unknown as Operator;
  assert.equal(missingFields(blank).length, Object.keys(FULL).length);
  assert.deepEqual(missingFields(FULL), []);
  assert.match(legalPlainText(getLegalDoc('terms', 'pl', blank)), /\[do uzupełnienia: nazwa firmy\]/);
  const all = DOCS.map((id) => legalPlainText(getLegalDoc(id, 'pl', FULL))).join('\n');
  for (const value of Object.values(FULL)) assert.ok(all.includes(typeof value === 'string' ? value : value.pl), JSON.stringify(value));
  assert.ok(!legalPlainText(getLegalDoc('privacy', 'pl', { ...FULL, menuScanProvider: '' })).includes('Odczytuje menu'));
});

test('one missing language keeps a field on the list', () => {
  assert.deepEqual(missingFields({ ...FULL, keepCases: { pl: 'CASES', en: '', it: '' } }).map((f) => f.key), ['keepCases']);
});

test('parts: links and empty fields', () => {
  assert.deepEqual(legalParts('Napisz: a.b@c.pl. Firma [do uzupełnienia: NIP], uodo.gov.pl.').map((p) => p.kind), ['text', 'link', 'text', 'missing', 'text', 'link', 'text']);
  assert.equal(legalParts('Bez niczego')[0]?.text, 'Bez niczego');
});

/** Google asks for these two addresses (docs/GOOGLE.md). They bind nobody while its card is off. */
test('the words about Google Maps stand only when its card is on, in every language, with both links', () => {
  const PAGES = ['https://maps.google.com/help/terms_maps', 'https://policies.google.com/privacy'];
  for (const [id, section] of [['terms', 'plan'], ['privacy', 'odbiorcy']] as const) for (const locale of LOCALES) {
    const off = getLegalDoc(id, locale, FULL);
    const on = getLegalDoc(id, locale, FULL, { google: true });
    assert.deepEqual(getLegalDoc(id, locale, FULL, { google: false }), off);
    assert.doesNotMatch(legalPlainText(off), /Google Maps|maps\.google|policies\.google/);
    const said = on.sections.flatMap((one) => one.body.filter((block) => !off.sections.some((other) => other.body.some((was) => JSON.stringify(was) === JSON.stringify(block)))).map((block) => [one.id, block] as const));
    assert.deepEqual(said.map(([where]) => where), [section], `${id} ${locale}`);
    const text = said[0]?.[1];
    assert.ok(typeof text === 'string' && text.includes('Google Maps'));
    assert.deepEqual(legalParts(text).flatMap((part) => (part.kind === 'link' ? [part.href] : [])).sort(), PAGES, `${id} ${locale}`);
  }
  for (const locale of LOCALES) assert.deepEqual(getLegalDoc('biz', locale, FULL, { google: true }), getLegalDoc('biz', locale, FULL));
});

test('prices and limits of the plans come from business.ts', () => {
  const doc = getLegalDoc('biz', 'it');
  assert.equal(doc.locale, 'pl');
  const table = doc.sections.find((s) => s.id === 'plany')?.body.find(isTable);
  assert.deepEqual(table?.rows[0]?.slice(1), ['0 zł', `${PRICES.pro.month / 100} zł`, `${PRICES.vip.month / 100} zł`]);
  assert.deepEqual(table?.rows[2]?.slice(1), [PLANS.base, PLANS.pro, PLANS.vip].map((p) => String(p.activeOffers)));
});

test('consents: only offers are optional, the age is the one in business.ts', () => {
  assert.deepEqual(Object.values(CONSENTS).filter((c) => c.kind === 'optional').map((c) => c.id), ['offers']);
  assert.ok(CONSENTS.age.label.pl.includes(String(LIMITS.minAge)));
  for (const consent of Object.values(CONSENTS)) {
    assert.equal(LOCALES.every((l) => consent.label[l].includes('{doc}')), ['terms', 'biz_terms'].includes(consent.id));
    assert.deepEqual(findAlcohol(consent.label.pl), []);
  }
});

test('sections that other screens link to exist', () => {
  for (const note of Object.values(LIST_NOTES)) assert.ok(getLegalDoc(note.doc, 'pl').sections.some((s) => s.id === note.section));
});
