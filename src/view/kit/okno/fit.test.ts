import assert from 'node:assert/strict';
import test from 'node:test';
import { fit, LEADING, tie, type Measure } from './fit';

/** Letters of one width, close to the real ones. */
const measure: Measure = (text) => text.length * 0.55;
const name = (text: string, width: number, max = 60, more = {}) => fit(text, width, { max, ...more }, measure);
const NAMES = ['Ulep', 'Zorzyk', 'Podwórko u Ciotki Hortensji', 'Konstantynopolitańczykowianeczka', 'Księgarnia pod Globusem i Kawiarnia', 'A'];

test('every line fits its place, no letter is bigger than asked for', () => {
  for (const text of NAMES) {
    for (const width of [72, 150, 280, 350, 390]) {
      const lines = name(text, width);
      assert.equal(lines.map((l) => l.text).join(' ').replaceAll('\u00a0', ' '), text);
      for (const { text: line, size } of lines) {
        assert.ok(measure(line) * size <= width + 0.01, `${line} at ${width}`);
        assert.ok(size <= 60);
      }
    }
  }
});

test('all lines of one name have one size', () => {
  for (const text of NAMES) for (const width of [72, 150, 280, 390]) assert.equal(new Set(name(text, width).map(({ size }) => size)).size, 1, `${text} at ${width}`);
});

test('a short name keeps its size, a long one takes more lines before it gets small', () => {
  assert.deepEqual(name('Ulep', 350), [{ text: 'Ulep', size: 60 }]);
  assert.ok(name('Podwórko u Ciotki Hortensji', 350).length >= 2);
  assert.ok(name('Podwórko u Ciotki Hortensji', 350)[0]!.size > 45);
});

test('"u" is never left at the end of a line, a line of the owner stays', () => {
  for (const width of [150, 250, 350]) for (const { text } of name('Podwórko u Ciotki Hortensji', width)) assert.doesNotMatch(text, /(^|\s)u$/);
  assert.deepEqual(name('Podwórko\nu Ciotki Hortensji', 350).map((l) => l.text), ['Podwórko', 'u Ciotki Hortensji']);
});

test('all lines fit in the height, nothing is written in no room', () => {
  const lines = name('Podwórko u Ciotki Hortensji', 200, 60, { height: 70 });
  assert.ok(lines.reduce((sum, { size }) => sum + size * LEADING, 0) <= 70.01);
  assert.deepEqual(name('Ulep', 0), []);
  assert.deepEqual(name('  ', 300), []);
});

test('a unit stays with its number', () => {
  assert.equal(tie('Lemoniada za 0 zł'), 'Lemoniada za\u00a00\u00a0zł');
  assert.equal(tie('5 miejsc, 6 min pieszo'), '5 miejsc, 6\u00a0min pieszo');
});
