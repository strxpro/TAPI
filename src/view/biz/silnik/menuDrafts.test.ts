import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MenuDraft } from '../../api/contract';
import { MENU_SCAN } from '../../config/business';
import { checkMenuFile, countDraft, joinDrafts, languagesOf, withoutPrice } from './menuDrafts';

const l = (pl: string, en = '', it = '') => ({ pl, en, it });
const dish = (name: ReturnType<typeof l>, priceGrosze: number | null, note = l('')) => ({ name, note, priceGrosze, alcohol: false });

test('pages of a menu become one draft', () => {
  const first: MenuDraft = { sections: [{ name: l('Kawy', 'Coffee', 'Caffè'), items: [dish(l('Espresso', 'Espresso', 'Espresso'), 900), dish(l('Latte'), null)] }] };
  const second: MenuDraft = {
    sections: [
      { name: l(''), items: [dish(l('Flat white', 'Flat white', 'Flat white'), 1_500)] },
      { name: l('KAWY '), items: [dish(l('latte', 'Latte', 'Latte'), 1_400), dish(l('Espresso'), 1_200)] },
      { name: l('Ciasta'), items: [dish(l('Sernik'), 1_800, l('z malinami'))] },
      { name: l('Puste'), items: [] },
    ],
  };
  const whole = joinDrafts([first, second]);
  assert.deepEqual(whole.sections.map(({ name, items }) => [name.pl, items.map((item) => [item.name.pl, item.priceGrosze])]), [
    // The same coffee in another size has another price, so it stays.
    ['Kawy', [['Espresso', 900], ['Latte', 1_400], ['Flat white', 1_500], ['Espresso', 1_200]]],
    ['Ciasta', [['Sernik', 1_800]]],
  ]);
  assert.equal(whole.sections[0]?.items[1]?.name.it, 'Latte');
  assert.deepEqual([countDraft(whole), withoutPrice(whole)], [5, 0]);
  assert.deepEqual(languagesOf(whole), { pl: { filled: 8, all: 8, ready: true }, en: { filled: 4, all: 8, ready: false }, it: { filled: 4, all: 8, ready: false } });
  assert.equal(first.sections[0]?.items.length, 2, 'the pages themselves stay as they were');
  assert.deepEqual([countDraft(joinDrafts([])), languagesOf(joinDrafts([])).pl.ready], [0, false]);
});

test('a file is checked before it is sent', () => {
  assert.equal(checkMenuFile({ type: 'image/heic', size: 40_000_000 }, 0), 'ok');
  assert.equal(checkMenuFile({ type: 'application/pdf', size: MENU_SCAN.pdfBytes + 1 }, 0), 'size');
  assert.equal(checkMenuFile({ type: 'text/plain', size: 10 }, 0), 'type');
  assert.equal(checkMenuFile({ type: 'image/jpeg', size: 10 }, MENU_SCAN.pages), 'pages');
});
