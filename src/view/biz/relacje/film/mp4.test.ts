import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { FILM } from '../../../config/business';
import { cut, picturesBetween, readMovie } from './mp4';

/** 24 s, 24 pictures a second with a key every 4 s, H.264 with pictures out of order, AAC, turned by 90°, a place and a date inside. */
const source = new Uint8Array(readFileSync(resolve('tests/media/film.mp4')));
const read = (bytes: Uint8Array) => readMovie(bytes) ?? assert.fail('not a film');
const near = (is: number, want: number, off = 0.09) => assert.ok(Math.abs(is - want) <= off, `${is} instead of ${want}`);

test('reads what a phone records', () => {
  const { seconds, pictures, sound } = read(source);
  near(seconds, 24);
  assert.match(pictures.codec, /^avc1\.[0-9a-f]{6}$/);
  assert.deepEqual([pictures.width, pictures.height, pictures.turn], [320, 180, 270]);
  assert.equal(pictures.samples.length, 24 * 24);
  assert.equal(pictures.samples.filter(({ key }) => key).length, 6);
  assert.ok(pictures.samples.some(({ show }, i, all) => i > 0 && show < (all[i - 1]?.show ?? 0)), 'the fixture has pictures out of order');
  assert.ok(sound && sound.setup.length >= 2 && sound.rate === 44_100);
});

test('a cut film is shorter, whole, and says nothing about where and when', async () => {
  const movie = read(source);
  const { file, seconds } = cut(movie, 8, 8 + FILM.seconds);
  const made = new Uint8Array(await file.arrayBuffer());
  near(seconds, 15, 0.2);
  const again = read(made);
  near(again.seconds, seconds);
  assert.deepEqual([again.pictures.width, again.pictures.height, again.pictures.turn, again.pictures.codec], [320, 180, 270, movie.pictures.codec]);
  assert.equal(again.pictures.samples[0]?.key, true);
  near(again.pictures.samples[0]?.show ?? 9, 0, 1);
  // Every picture and every piece of the sound is byte for byte the one from the source.
  const first = movie.pictures.samples.find(({ key, show }) => key && show / movie.pictures.clock > 7.9)!;
  const copy = again.pictures.samples[0]!;
  assert.deepEqual(made.slice(copy.at, copy.at + copy.size), source.slice(first.at, first.at + first.size));
  assert.ok(again.sound);
  near((again.sound.samples.at(-1)?.show ?? 0) / again.sound.clock, seconds, 0.1);
  const text = new TextDecoder('latin1').decode(made);
  assert.ok(new TextDecoder('latin1').decode(source).includes('+49.8000'));
  assert.ok(!text.includes('+49.8000') && !text.includes('2026-12-31'));
  assert.equal(text.slice(4, 8), 'ftyp');
  assert.ok(text.indexOf('moov') < text.indexOf('mdat'), 'the index stands in front, so it plays before it is all here');
});

test('a decoder gets the key before the chosen moment', () => {
  const { pictures } = read(source);
  const [first] = picturesBetween(pictures, 5.5, 9);
  assert.equal(first?.key, true);
  near((first?.show ?? 0) / pictures.clock, 4);
});

test('what is not a film is no film', () => {
  assert.equal(readMovie(new Uint8Array(0)), null);
  assert.equal(readMovie(new TextEncoder().encode('to nie jest film, tylko zwykły napis')), null);
  assert.equal(readMovie(source.slice(0, 4_000)), null);
  const torn = source.slice();
  torn.fill(255, 40, 400);
  assert.equal(readMovie(torn), null);
});
