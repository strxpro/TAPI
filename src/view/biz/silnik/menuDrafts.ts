/** Pages of a menu read one by one (`biz.menu.scan`) made into one draft to check and to send to `biz.menu.import`. */
import type { L10n, Locale, MenuDraft } from '../../api/contract';
import { LIMITS, MENU_SCAN } from '../../config/business';

type Section = MenuDraft['sections'][number];
type Item = Section['items'][number];

const plain = (text: string): string => text.trim().toLowerCase().replace(/\s+/g, ' ');
const named = ({ pl, en, it }: L10n): string => plain(pl || en || it);
const both = (a: L10n, b: L10n): L10n => ({ pl: a.pl || b.pl, en: a.en || b.en, it: a.it || b.it });

/** A section that goes on on the next page is one section; a dish photographed twice, with the same price, is one dish. */
export function joinDrafts(drafts: readonly MenuDraft[]): MenuDraft {
  const sections = new Map<string, Section>();
  let last = '';
  for (const { sections: page } of drafts) {
    for (const { name, items } of page) {
      // A page that begins in the middle of a section has no heading for it.
      const key = named(name) || last;
      last = key;
      const known = sections.get(key);
      const section: Section = known ?? { name, items: [] };
      if (known) known.name = both(known.name, name);
      else sections.set(key, section);
      for (const item of items) {
        const at = section.items.findIndex((one) => same(one, item));
        const twin = section.items[at];
        if (twin) section.items[at] = { ...twin, name: both(twin.name, item.name), note: both(twin.note, item.note), priceGrosze: twin.priceGrosze ?? item.priceGrosze, alcohol: twin.alcohol || item.alcohol };
        else section.items.push({ ...item });
      }
    }
  }
  return { sections: [...sections.values()].filter(({ items }) => items.length) };
}
const same = (a: Item, b: Item): boolean => named(a.name) !== '' && named(a.name) === named(b.name) && (a.priceGrosze === b.priceGrosze || a.priceGrosze === null || b.priceGrosze === null);

/** „Odczytane: 24”. */
export const countDraft = ({ sections }: MenuDraft): number => sections.reduce((sum, { items }) => sum + items.length, 0);
/** Prices the reader was not sure of: show them first, they are the reason to look. */
export const withoutPrice = ({ sections }: MenuDraft): number => sections.reduce((sum, { items }) => sum + items.filter(({ priceGrosze }) => priceGrosze === null).length, 0);

export interface Readiness {
  filled: number;
  all: number;
  /** „gotowe”: every name of a section and a dish, and every note that exists in Polish. */
  ready: boolean;
}
export function languagesOf({ sections }: MenuDraft): Record<Locale, Readiness> {
  const texts = sections.flatMap(({ name, items }) => [name, ...items.flatMap((item) => (item.note.pl || item.note.en || item.note.it ? [item.name, item.note] : [item.name]))]);
  const of = (locale: Locale): Readiness => {
    const filled = texts.filter((text) => text[locale].trim()).length;
    return { filled, all: texts.length, ready: texts.length > 0 && filled === texts.length };
  };
  return { pl: of('pl'), en: of('en'), it: of('it') };
}

export type MenuFile = 'ok' | 'type' | 'size' | 'pages';
/** Before a file is sent: `already` pages are read, this is one more. A PDF is one file with up to `MENU_SCAN.pdfPages` pages. */
export function checkMenuFile({ type, size }: Pick<File, 'type' | 'size'>, already: number): MenuFile {
  if (already >= Math.min(MENU_SCAN.pages, LIMITS.menuScansPerDay)) return 'pages';
  if (type === 'application/pdf') return size > MENU_SCAN.pdfBytes ? 'size' : 'ok';
  // A photo is made smaller on the way.
  return type.startsWith('image/') ? 'ok' : 'type';
}
