import assert from 'node:assert/strict';
import { test } from 'node:test';
import { judge } from './judge';

const many = (count: number, ms: number) => Array.from({ length: count }, () => ms);

test('lżejszy tryb: nadąża, nie nadąża, oszczędza baterię', () => {
  assert.equal(judge(many(200, 16.7)), 'keeps');
  assert.equal(judge([...many(180, 16.7), ...many(20, 50)]), 'keeps', 'a stumble now and then');
  assert.equal(judge([...many(120, 16.7), ...many(50, 50)]), 'late');
  assert.equal(judge([...many(60, 34), ...many(30, 60)]), 'late');
  assert.equal(judge(many(105, 33.4)), 'saves');
  assert.equal(judge([]), 'keeps');
});
