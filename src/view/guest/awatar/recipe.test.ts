import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { FACE_PATTERN, isFace } from '../../config/face';
import { CLOTHS, GROUNDS, HAIRS, LAYERS, layersOf, SKINS, svgOf } from './draw';
import { faceFor, PART_NAMES, PARTS, read, write, type Part, type Recipe } from './recipe';

const plain = Object.fromEntries(PART_NAMES.map((part) => [part, 0])) as Recipe;

describe('a face as a word', () => {
  test('there and back, and within the pattern of the database', () => {
    for (let i = 0; i < 300; i++) {
      const face = faceFor(`osoba-${i}`);
      const word = write(face);
      assert.ok(isFace(word), word);
      assert.deepEqual(read(word), face);
      for (const part of PART_NAMES) assert.ok(face[part] >= 0 && face[part] < PARTS[part], part);
    }
    const sql = readFileSync('supabase/migrations/0075_awatar.sql', 'utf8');
    assert.equal(sql.split(`'${FACE_PATTERN.source}'`).length - 1, 2, 'the pattern in the database is another one');
  });
  test('the same person always gets the same one to start from, two people rarely do', () => {
    assert.equal(write(faceFor('p-1')), write(faceFor('p-1')));
    assert.equal(new Set(Array.from({ length: 300 }, (_, i) => write(faceFor(`osoba-${i}`)))).size, 300);
  });
  test('a word from a newer app, a shorter and a longer one, still make a face', () => {
    for (const word of ['face:zzzzzzzzzzzzzzzzz', 'face:00000000000000000zz', 'face:1']) assert.ok(svgOf(word).startsWith('<svg'), word);
  });
});

describe('the drawing', () => {
  test('every kind of every part has one, and each is different', () => {
    assert.deepEqual([SKINS.length, HAIRS.length, CLOTHS.length, CLOTHS.length, GROUNDS.length], [PARTS.skin, PARTS.hairColour, PARTS.hatColour, PARTS.wearColour, PARTS.ground]);
    for (const part of PART_NAMES) {
      const base: Recipe = { ...plain, hair: 2, hat: part === 'hatColour' ? 1 : 0 };
      const drawn = Array.from({ length: PARTS[part] }, (_, kind) => svgOf(write({ ...base, [part]: kind })));
      assert.equal(new Set(drawn).size, drawn.length, `two kinds of ${part} look the same`);
      for (const svg of drawn) assert.ok(!/undefined|NaN/.test(svg), `${part}: ${/.{30}(undefined|NaN)/.exec(svg)?.[0]}`);
    }
  });
  test('one picture stays small', () => {
    const sizes = Array.from({ length: 300 }, (_, i) => svgOf(write(faceFor(`osoba-${i}`))).length);
    assert.ok(Math.max(...sizes) < 8_000, `${Math.max(...sizes)} signs`);
  });
  test('under a hat there is a head, and a scarf covers the ears', () => {
    const at = (change: Partial<Record<Part, number>>) => layersOf({ ...plain, ...change });
    assert.ok(at({ hair: 6, hat: 1 }).hair.startsWith('<svg'), 'the curls are cut at the brim');
    assert.equal(at({ hair: 22, earrings: 2 }).earrings, '');
    assert.deepEqual(Object.keys(at({})), [...LAYERS]);
  });
});
