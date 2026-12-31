import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BizToday } from '../../api/contract';
import { TABS } from '../../shell/routes';
import { guideCopy } from './guideCopy';
import { helpKeys, stepsFor } from './guideSteps';
import { feelOf, newsOf, newsWords } from './signals';

test('the tour is short and shows only tabs that exist', () => {
  for (const [steps, count] of [[stepsFor('owner', true), 5], [stepsFor('owner', false), 4], [stepsFor('staff', true), 4], [stepsFor('staff', false), 3]] as const) {
    assert.equal(steps.length, count);
    assert.ok(steps.every(({ tab }) => (TABS.biz as readonly string[]).includes(tab)));
  }
});

test('help says two to five short things, the same number in every language', () => {
  for (const key of new Set(Object.values(helpKeys))) {
    const counts = (['pl', 'en', 'it'] as const).map((locale) => guideCopy[locale][key].split('\n').length);
    assert.ok(counts.every((count) => count === counts[0] && count >= 2 && count <= 5), key);
  }
});

const at = (hour: string) => `2027-03-05T${hour}:00.000Z`;
const day = (feed: BizToday['feed'], today: number, date = '2027-03-05') => ({ date, feed, taps: { today } }) as BizToday;
const claim = (hour: string): BizToday['feed'][number] => ({ kind: 'claim', at: at(hour), title: { pl: 'Kawa gratis', en: 'Free coffee', it: 'Caffè gratis' } });
const scan = (hour: string): BizToday['feed'][number] => ({ kind: 'tap', at: at(hour) });

test('a new coupon is heard once, a scan more quietly', () => {
  const before = day([scan('18:00')], 1);
  assert.equal(newsOf(undefined, before), null);
  assert.equal(newsOf(before, before), null);
  const scans = newsOf(before, day([scan('18:05'), scan('18:00')], 4));
  assert.deepEqual([scans?.scans, scans && feelOf(scans), scans && newsWords(scans, 'pl')], [3, 'zatrzask', 'Nowe skany: 3']);
  const coupon = newsOf(before, day([claim('18:06'), scan('18:05'), scan('18:00')], 2));
  assert.deepEqual([coupon && feelOf(coupon), coupon && newsWords(coupon, 'en')], ['punkty', 'New coupon: Free coffee']);
  // Five in the morning: the counter starts again, and that is not minus thirty scans.
  assert.equal(newsOf(day([scan('02:00')], 30), day([], 0, '2027-03-06')), null);
});
