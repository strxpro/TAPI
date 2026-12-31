import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAR, LEAST, THROWN, verdict } from './verdict';

/** The card on phones of 320, 360, 390 and 430 px. */
const WIDTHS = [288, 320, 350, 390];

test('muśnięcie nie odpowiada na prośbę, nawet szybkie: ćwierć karty z dowolnym rozpędem wraca', () => {
  for (const w of WIDTHS) for (const side of [-1, 1]) for (const v of [0, 400, 900, 2500, 6000]) {
    assert.equal(verdict(side * w * 0.25, side * v, w), 0, `${w} px, ${v} px/s`);
    assert.equal(verdict(side * 40, side * v, w), 0);
  }
});

test('zdecydowany ruch odpowiada zawsze: połowa karty bez rozpędu i ponad jedna trzecia z rzutem', () => {
  for (const w of WIDTHS) for (const side of [-1, 1] as const) {
    assert.equal(verdict(side * w * 0.5, 0, w), side);
    assert.equal(verdict(side * w * 0.38, side * 900, w), side);
    assert.equal(verdict(side * w * 0.9, side * 3000, w), side);
  }
});

test('granice: o piksel przed progiem wraca, na progu idzie', () => {
  const w = 350;
  assert.equal(verdict(w * FAR - 1, 0, w), 0);
  assert.equal(verdict(w * FAR, 0, w), 1);
  assert.equal(verdict(-w * FAR, 0, w), -1);
  assert.equal(verdict(w * THROWN - 1, 5000, w), 0);
  assert.equal(verdict(w * THROWN, 520, w), 1);
  assert.equal(verdict(w * THROWN, 519, w), 0);
  assert.equal(verdict(LEAST - 1, 5000, 200), 0, 'na wąskiej karcie liczą się też piksele');
});

test('kto cofa palec, ten się rozmyślił, choćby karta była prawie za brzegiem', () => {
  for (const w of WIDTHS) {
    assert.equal(verdict(w * 0.8, -400, w), 0);
    assert.equal(verdict(-w * 0.8, 400, w), 0);
    assert.equal(verdict(w * 0.8, -60, w), 1, 'drżenie palca to jeszcze nie odwrót');
  }
});

test('karta bez szerokości i w spoczynku niczego nie postanawia', () => {
  assert.equal(verdict(0, 0, 350), 0);
  assert.equal(verdict(200, 900, 0), 0);
});
