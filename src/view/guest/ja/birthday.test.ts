import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isBirthday } from './birthday';

test('urodziny są raz w roku, a kto urodził się 29 lutego, ma je także w zwykłym roku', () => {
  assert.equal(isBirthday('1998-01-05', '2027-01-05'), true);
  assert.equal(isBirthday('1998-01-05', '2027-01-06'), false);
  assert.equal(isBirthday(null, '2027-01-05'), false);
  assert.equal(isBirthday('1996-02-29', '2027-02-28'), true);
  assert.equal(isBirthday('1996-02-29', '2028-02-28'), false);
  assert.equal(isBirthday('1996-02-29', '2028-02-29'), true);
});
