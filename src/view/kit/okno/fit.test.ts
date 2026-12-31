import assert from 'node:assert/strict';
import test from 'node:test';
import { fit, LEADING, type Measure } from './fit';

/** Letters of one width, close to the real ones. */
const measure: Measure = (text) => [text.length * 0.44, text.length * 0.56, text.length * 0.7];
const name = (text: string, width: number, max = 60, more = {}) => fit(text, width, { max, ...more }, measure);
const wide = (text: string, size: number, stretch: number) => {
  const [a, b, c] = measure(text);
  return size * (stretch < 100 ? a + ((b - a) * (stretch - 75)) / 25 : b + ((c - b) * (stretch - 100)) / 25);
};

test('every line is as wide as its place and never wider', () => {
  for (const text of ['Ulep', 'Zorzyk', 'Podwórko u Ciotki Hortensji', 'Konstantynopolitańczykowianeczka', 'Księgarnia pod Globusem i Kawiarnia', 'A']) {
    for (const width of [72, 150, 280, 350, 390]) {
      const lines = name(text, width);
      assert.equal(lines.map((l) => l.text).join(' ').replaceAll('\u00a0', ' '), text);
      for (const { text: line, size, stretch } of lines) {
        assert.ok(wide(line, size, stretch) <= width + 0.01, `${line} at ${width}`);
        assert.ok(stretch >= 75 && stretch <= 125);
        assert.ok(size <= 60 * 1.12 + 0.01);
      }
    }
  }
});

test('a short name is wide, a long one narrow or on more lines', () => {
  assert.equal(name('Ulep', 350)[0]?.stretch, 125);
  assert.equal(name('Ulep', 350).length, 1);
  assert.ok(name('Podwórko u Ciotki Hortensji', 350).length >= 2);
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
