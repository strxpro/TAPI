import assert from 'node:assert/strict';
import test from 'node:test';
import { linkOf } from './links';
import { readMoney, writeMoney } from './money';

test('[B-OFERTY-06, B-MENU-04] dziesięć zapisów kwoty daje dokładne grosze', () => {
  const cases: [string, number | null | undefined][] = [
    ['12,5', 1250], ['12.50', 1250], ['12,50 zł', 1250], ['12', 1200], ['0', 0], ['', null], ['1 200', 120_000], ['99999', 9_999_900],
    ['19,99', 1999], ['dwa', undefined], ['12,505', undefined], ['-3', undefined], ['0,1', 10],
  ];
  for (const [text, grosze] of cases) assert.equal(readMoney(text), grosze, text);
  for (const grosze of [0, 5, 1250, 1999, 9_999_900]) assert.equal(readMoney(writeMoney(grosze, ',')), grosze);
});

test('[B-LOKAL-08] „@lokal” staje się linkiem, obcy adres zostaje do poprawy', () => {
  assert.equal(linkOf('instagram', '@zorzyk.kawa'), 'https://instagram.com/zorzyk.kawa');
  assert.equal(linkOf('instagram', 'instagram.com/zorzyk'), 'https://instagram.com/zorzyk');
  assert.equal(linkOf('facebook', 'zorzyk'), 'https://facebook.com/zorzyk');
  assert.equal(linkOf('website', 'zorzyk.pl'), 'https://zorzyk.pl');
  assert.equal(linkOf('website', 'http://zorzyk.pl/menu'), 'https://zorzyk.pl/menu');
  assert.equal(linkOf('website', '  '), null);
  assert.equal(linkOf('instagram', 'https://instagram.com.zlo.pl/x'), undefined);
  assert.equal(linkOf('googleReview', 'https://evil.pl/g.page'), undefined);
  assert.equal(linkOf('googleReview', 'g.page/zorzyk/review'), 'https://g.page/zorzyk/review');
  assert.equal(linkOf('website', 'coś tam'), undefined);
  assert.equal(linkOf('website', 'javascript:alert(1)'), undefined);
  assert.equal(linkOf('facebook', 'https://m.facebook.com/zorzyk'), 'https://m.facebook.com/zorzyk');
});
