/**
 * The texts themselves, about 100 kB: everything that needs them imports it through `./index`, and the build
 * keeps this file out of every screen that only asks for a name or a version (`LISTS` in tools/build-view.mjs).
 */

import type { L10n, Locale } from '../api/contract';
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
import { LEGAL_VERSIONS } from './versions';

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

/** What is on in this TAPI. A sentence about a thing that is off would promise something nobody can see. */
export interface LegalOptions {
  /** `session.flags.google`: „Karta Google” in the panel, „Funkcje”. */
  google?: boolean;
}

function fill(operator: Operator, locale: Locale, { google = false }: LegalOptions): Filled {
  const filled = Object.fromEntries(
    FIELDS.map((key) => [key, valueOf(operator, key, locale) || `[${EMPTY_FIELD[locale]}: ${FIELD_NAMES[key][locale]}]`]),
  ) as Record<keyof Operator, string>;
  return { ...filled, scansMenus: operator.menuScanProvider.trim() !== '', showsGoogle: google };
}

/** The day it starts to apply, in the language of the person who reads, also above a text that exists only in Polish. */
export const validFrom = (id: DocId, locale: Locale): string => VALID_FROM[locale].replace('{date}', longDate(LEGAL_VERSIONS[id], locale));

/** `operator` is for tests only, screens pass `undefined`. */
export function getLegalDoc(id: DocId, locale: Locale, operator: Operator = OPERATOR, options: LegalOptions = {}): LegalDoc {
  const own = TEXTS[id][locale];
  const spoken: Locale = own ? locale : 'pl';
  const version = LEGAL_VERSIONS[id];
  return {
    id,
    locale: spoken,
    version,
    validFrom: validFrom(id, spoken),
    ...(own ?? TEXTS[id].pl)(fill(operator, spoken, options)),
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

const SPECIAL = /(\[(?:do uzupełnienia|to be filled in|da completare): [^\]]+\]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\b(?:uodo\.gov\.pl|maps\.google\.com\/help\/terms_maps|policies\.google\.com\/privacy)\b)/u;

/** Splits a paragraph: e-mail addresses and the few pages we name become links, an empty field stays visible as `missing`. */
export function legalParts(text: string): LegalPart[] {
  return text
    .split(SPECIAL)
    .filter(Boolean)
    .map((part): LegalPart => {
      if (part.startsWith('[') && SPECIAL.test(part)) return { kind: 'missing', text: part };
      if (part.includes('@') && SPECIAL.test(part)) return { kind: 'link', text: part, href: `mailto:${part}` };
      if (SPECIAL.test(part)) return { kind: 'link', text: part, href: `https://${part}` };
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

/** Changes with any word or number of any language, also of what is shown only with „Karta Google”, but not when the owner fills in the company. */
export function legalFingerprint(id: DocId): string {
  const blank = Object.fromEntries(FIELDS.map((key) => [key, typeof OPERATOR[key] === 'string' ? '' : { pl: '', en: '', it: '' }])) as unknown as Operator;
  const text = (['pl', 'en', 'it'] as const)
    .filter((locale) => TEXTS[id][locale])
    .flatMap((locale) => [...new Set([false, true].map((google) => {
      const doc = getLegalDoc(id, locale, { ...blank, menuScanProvider: OPERATOR.menuScanProvider && 'x' }, { google });
      return doc.short.join('\n') + legalPlainText(doc);
    }))])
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
