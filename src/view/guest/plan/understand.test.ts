import assert from 'node:assert/strict';
import test from 'node:test';
import { pieces, understand } from './understand';

/** A Friday. */
const TODAY = '2027-01-08';
const read = (text: string) => understand(text, TODAY);

test('kolacja we dwoje do 150 zł, bez mięsa', () => {
  const wish = read('Kolacja we dwoje do 150 zł, bez mięsa');
  assert.equal(wish.sum, 150);
  assert.equal(wish.who, 'pair');
  assert.equal(wish.part, 'evening');
  assert.deepEqual(wish.moods, ['foodie', 'romantic']);
  assert.deepEqual(wish.interests, ['dinner']);
  assert.deepEqual(wish.traits, ['plant_based']);
  assert.deepEqual(pieces('Kolacja we dwoje', read('Kolacja we dwoje').marks).map(({ text, hit }) => [text, hit]), [['Kolacja', true], [' ', false], ['we dwoje', true]]);
});
test('na osobę i razem, stówka, bez limitu, tanio', () => {
  assert.deepEqual([read('50 zł na osobę').sum, read('50 zł na osobę').each], [50, true]);
  assert.deepEqual([read('200 zł razem').sum, read('200 zł razem').each], [200, false]);
  assert.equal(read('mam stówkę').sum, 100);
  assert.equal(read('bez limitu').sum, null);
  assert.equal(read('tanio i wesoło').sum, -1);
  assert.equal(read('coś do 80').sum, 80);
  assert.equal(read('spacer do 20').sum, undefined);
});
test('kiedy i na ile', () => {
  assert.equal(read('w sobotę z dziećmi').date, '2027-01-09');
  assert.equal(read('w sobotę z dziećmi').who, 'kids');
  assert.equal(read('w piątek').date, TODAY);
  assert.deepEqual([read('weekend w górach').date, read('weekend').days], ['2027-01-09', 2]);
  assert.equal(read('jutro od 14:30 na 3 godziny').from, 870);
  assert.equal(read('jutro od 14:30 na 3 godziny').hours, 3);
  assert.equal(read('na trzy dni').days, 3);
  assert.equal(read('dinner at 7 pm').from, 19 * 60);
  assert.equal(read('po południu kawa').part, 'afternoon');
  assert.deepEqual([read('kolacja o 8').from, read('o 7 wieczorem').from, read('jutro o 4 rano').from], [20 * 60, 19 * 60, 4 * 60]);
  assert.equal(read('najtaniej jak się da').sum, -1);
  assert.deepEqual([read('do 60 euro').coin, read('za 80 złotych').coin, read('€50').coin, read('do 150').coin], ['EUR', 'PLN', 'EUR', undefined]);
});
test('ludzie', () => {
  assert.deepEqual([read('dla 5 osób').people, read('dla 5 osób').who], [5, 'crew']);
  assert.equal(read('w czwórkę na pizzę').people, 4);
  assert.equal(read('sama po książki').who, 'solo');
  assert.equal(read('z ekipą na koncert').who, 'crew');
});
test('english and italian', () => {
  const en = read('Dinner for two under €60, vegan');
  assert.deepEqual([en.sum, en.who, en.traits], [60, 'pair', ['plant_based']]);
  const it = read('Stasera una cena in due, massimo 50 euro');
  assert.deepEqual([it.sum, it.who, it.part, it.date], [50, 'pair', 'evening', TODAY]);
});
test('nic nie udaje, że rozumie', () => {
  const none = read('coś fajnego dla mojej mamy Wandy');
  assert.deepEqual([none.sum, none.who, none.date, none.moods, none.marks], [undefined, undefined, undefined, [], []]);
  assert.deepEqual(read('samochodem po winnicach').marks, []);
});
