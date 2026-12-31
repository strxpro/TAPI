/** Legal documents as data. The screen decides how they look, this folder only what they say. */

import type { Locale } from '../api/contract';
import type { Operator } from './operator';

export type DocId = 'terms' | 'privacy' | 'biz';

export interface Table {
  head: readonly string[];
  /** Every row has as many cells as `head`. On a phone show a row as a small card: head = label, cell = value. */
  rows: readonly (readonly string[])[];
  /** Names of the rows, the same in every language. Only where something points at a row. */
  ids?: readonly string[];
}
/** A string is a paragraph, an array is a bulleted list. */
export type Block = string | readonly string[] | Table;

export interface Section {
  /** The same in every language, for links: `openLegal('terms', 'opinie')`. */
  id: string;
  title: string;
  body: readonly Block[];
}

/** What one language file returns. */
export interface Content {
  title: string;
  /** The most important things in a few sentences, shown first. A summary, the sections are binding. */
  short: readonly string[];
  sections: readonly Section[];
}

export interface LegalDoc extends Content {
  id: DocId;
  /** The language of this text. The terms for venues exist in Polish only, whatever was asked for. */
  locale: Locale;
  /** `YYYY-MM-DD`, the day it starts to apply. For `terms` and `biz` the same as `TERMS` in config/business.ts. */
  version: string;
  /** „Obowiązuje od 1 stycznia 2027”, ready to print. */
  validFrom: string;
}

/** The operator's data as text, with a visible placeholder for everything that is still empty. */
export type Filled = Record<keyof Operator, string> & {
  /** `false` = the sentence about reading menus from photos is left out. */
  scansMenus: boolean;
  /** The owner has turned on „Karta Google”: only then Google's terms bind a guest, and only then the documents speak of them. */
  showsGoogle: boolean;
};
