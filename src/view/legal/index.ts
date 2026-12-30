/**
 * Legal texts. Drafts for a lawyer until `APPROVED` in operator.ts says otherwise.
 *
 *   const doc = getLegalDoc('terms', locale);           // title, validFrom, short, sections
 *   for (const part of legalParts(paragraph)) …          // plain text, links, visible empty fields
 */

import type { L10n, Locale } from '../api/contract';
import { TERMS } from '../config/business';
import { longDate } from './format';
import { APPROVED, FIELD_NAMES, OPERATOR, OPTIONAL, type Operator } from './operator';
import { privacyEn } from './privacy.en';
import { privacyIt } from './privacy.it';
import { privacyPl } from './privacy.pl';
import { termsEn } from './terms.en';
import { termsIt } from './terms.it';
import { termsPl } from './terms.pl';
import type { Block, Content, DocId, Filled, LegalDoc, Table } from './types';
import { venuesPl } from './venues.pl';

export { CONSENTS, DOC_NAMES, LIST_NOTES, type Consent, type ConsentId } from './consents';
export { APPROVED, OPERATOR, type Operator } from './operator';
export type { Block, DocId, LegalDoc, Section, Table } from './types';

/** Raise a date when the document changes. Terms: in `TERMS` (the app asks again), privacy: here. */
export const LEGAL_VERSIONS: Record<DocId, string> = { terms: TERMS.guest, privacy: '2027-01-01', biz: TERMS.biz };

const TEXTS: Record<DocId, Partial<Record<Locale, (o: Filled) => Content>> & { pl: (o: Filled) => Content }> = {
  terms: { pl: termsPl, en: termsEn, it: termsIt },
  privacy: { pl: privacyPl, en: privacyEn, it: privacyIt },
  biz: { pl: venuesPl },
};

const VALID_FROM: L10n = { pl: 'Obowiązuje od {date}', en: 'Valid from {date}', it: 'In vigore dal {date}' };
const EMPTY_FIELD: L10n = { pl: 'do uzupełnienia', en: 'to be filled in', it: 'da completare' };

const FIELDS = Object.keys(FIELD_NAMES) as (keyof Operator)[];
const valueOf = (operator: Operator, key: keyof Operator, locale: Locale): string => {
  const value = operator[key];
  return (typeof value === 'string' ? value : value[locale]).trim();
};

function fill(operator: Operator, locale: Locale): Filled {
  const filled = Object.fromEntries(
    FIELDS.map((key) => [key, valueOf(operator, key, locale) || `[${EMPTY_FIELD[locale]}: ${FIELD_NAMES[key][locale]}]`]),
  ) as Record<keyof Operator, string>;
  return { ...filled, scansMenus: operator.menuScanProvider.trim() !== '' };
}

/** The day it starts to apply, in the language of the person who reads, also above a text that exists only in Polish. */
export const validFrom = (id: DocId, locale: Locale): string => VALID_FROM[locale].replace('{date}', longDate(LEGAL_VERSIONS[id], locale));

/** `operator` is for tests only, screens leave it out. */
export function getLegalDoc(id: DocId, locale: Locale, operator: Operator = OPERATOR): LegalDoc {
  const own = TEXTS[id][locale];
  const spoken: Locale = own ? locale : 'pl';
  const version = LEGAL_VERSIONS[id];
  return {
    id,
    locale: spoken,
    version,
    validFrom: validFrom(id, spoken),
    ...(own ?? TEXTS[id].pl)(fill(operator, spoken)),
  };
}

/** Fields still empty, in the order of operator.ts. A text in three languages counts until all three are there. */
export function missingFields(operator: Operator = OPERATOR): { key: keyof Operator; name: string; optional: boolean }[] {
  return FIELDS.filter((key) => (['pl', 'en', 'it'] as const).some((locale) => !valueOf(operator, key, locale))).map((key) => ({
    key,
    name: FIELD_NAMES[key].pl,
    optional: OPTIONAL.includes(key),
  }));
}

export type LegalPart = { kind: 'text' | 'missing'; text: string } | { kind: 'link'; text: string; href: string };

const SPECIAL = /(\[(?:do uzupełnienia|to be filled in|da completare): [^\]]+\]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\buodo\.gov\.pl\b)/u;

/** Splits a paragraph: e-mail addresses become links, an empty field stays visible as `missing`. */
export function legalParts(text: string): LegalPart[] {
  return text
    .split(SPECIAL)
    .filter(Boolean)
    .map((part): LegalPart => {
      if (part.startsWith('[') && SPECIAL.test(part)) return { kind: 'missing', text: part };
      if (part.includes('@') && SPECIAL.test(part)) return { kind: 'link', text: part, href: `mailto:${part}` };
      if (part === 'uodo.gov.pl') return { kind: 'link', text: part, href: 'https://uodo.gov.pl' };
      return { kind: 'text', text: part };
    });
}

export const isTable = (block: Block): block is Table => typeof block === 'object' && 'head' in block;

const plainBlock = (block: Block): string => {
  if (typeof block === 'string') return block;
  if (!isTable(block)) return block.map((item) => `- ${item}`).join('\n');
  return block.rows.map((cells) => cells.map((cell, i) => `${block.head[i]}: ${cell}`).join('\n')).join('\n\n');
};

/** The whole document as plain text, for „Kopiuj” and „Wyślij”: the law wants terms that can be kept. */
export function legalPlainText(doc: LegalDoc): string {
  return [
    `TAPI. ${doc.title}`,
    doc.validFrom,
    ...doc.sections.map((section, i) => [`${i + 1}. ${section.title}`, ...section.body.map(plainBlock)].join('\n\n')),
  ].join('\n\n');
}

/** Changes with any word or number of any language, but not when the owner fills in the company. */
export function legalFingerprint(id: DocId): string {
  const blank = Object.fromEntries(FIELDS.map((key) => [key, typeof OPERATOR[key] === 'string' ? '' : { pl: '', en: '', it: '' }])) as unknown as Operator;
  const text = (['pl', 'en', 'it'] as const)
    .filter((locale) => TEXTS[id][locale])
    .map((locale) => {
      const doc = getLegalDoc(id, locale, { ...blank, menuScanProvider: OPERATOR.menuScanProvider && 'x' });
      return doc.short.join('\n') + legalPlainText(doc);
    })
    .join('\n');
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return hash.toString(16).padStart(16, '0');
}

/** Approved by a lawyer, in exactly this wording. */
export const isApproved = (id: DocId): boolean => {
  const approval = APPROVED[id];
  return approval !== undefined && approval.version === LEGAL_VERSIONS[id] && approval.fingerprint === legalFingerprint(id);
};
