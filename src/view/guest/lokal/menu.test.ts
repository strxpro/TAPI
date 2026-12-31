import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { L10n, VenueKind } from '../../api/contract';
import { findAll, findIn, plain } from './menu-find';
import { thingOf } from './menu-kind';

const l = (pl: string, en = '', it = ''): L10n => ({ pl, en, it });
const thing = (name: string | L10n, section = 'Dania', kind: VenueKind = 'restaurant', note = '') => thingOf({ name: typeof name === 'string' ? l(name) : name, note: l(note), diet: [] }, l(section), kind);

test('a dish is known by its name', () => {
  const known: Record<string, string> = {
    'Rosół z trzech mięs': 'soup', 'Zupa pomidorowa': 'soup', 'Żurek śląski z jajkiem': 'soup', 'Barszcz z pasztecikiem': 'soup', 'Krem z dyni z jajkiem w koszulce': 'soup',
    'Kotlet schabowy, frytki i surówki': 'meat', 'Nuggetsy z frytkami': 'chicken', 'Frytki': 'fries', 'Po prostu cheeseburger, z frytkami': 'burger', 'Vege burger': 'burger',
    'Pierogi ruskie': 'dumplings', 'Placki ziemniaczane z gulaszem i serem': 'pancakes', 'Spaghetti Carbonara': 'pasta', 'Tagliolini z małżami vongole': 'pasta', 'Lasagne': 'pasta',
    'Sałatka grecka': 'salad', 'Łosoś z kuskusem perłowym i szpinakiem': 'fish', 'Kuskus z łososiem': 'pasta', 'Pstrąg z masłem koperkowym': 'fish', 'Krewetki': 'shrimp', 'Ostrygi': 'shrimp', 'Mule duszone': 'shrimp',
    'Tarta słony karmel, mała': 'cake', 'Szarlotka z lodami': 'cake', 'Tiramisù': 'cake', 'Tiramisù z solonego dorsza': 'fish', 'Krem kataloński': 'cake', 'Makaronik migdałowy': 'macaron', 'Lody i desery lodowe': 'ice',
    'Francuski croissant': 'croissant', 'Bruschetta zapiekana z szynką i serem': 'toast', 'Jajecznica na maśle': 'egg', 'Hummus à la Abu Gosh': 'dip', 'Deska serów i wędlin': 'cheese',
    'Cappuccino': 'coffee', 'Dzbanek herbaty': 'tea', 'Wino z nalewaka': 'wine', 'Piwo kraftowe': 'beer', 'Mojito w słoiku': 'cocktail', 'Smoothie z truskawek, ananasa i soku pomarańczowego': 'juice', 'Woda z dzbanka': 'lemonade',
    'Bilet ulgowy': 'ticket', 'Książki': 'book', 'Oliwa': 'jar',
  };
  for (const [name, is] of Object.entries(known)) assert.equal(thing(name), is, name);
});
test('its section speaks when the name does not, and louder than what is inside', () => {
  assert.match(String(thing('Zamkowa II', 'Pizza')), /pizza|funghi|marinara/);
  assert.notEqual(thingOf({ name: l('Verde'), note: l(''), diet: ['vegetarian'] }, l('Pizza'), 'restaurant'), 'pizza');
  assert.equal(thing('Pikantne salami i miód', 'Pizza'), 'pizza');
  assert.equal(thing('Klasyk z cheddarem', 'Burgery'), 'burger');
  assert.equal(thing('Słony karmel', 'Gałki', 'sweets'), 'ice');
  assert.equal(thing('Sernik z palonym masłem', 'Do kawy', 'cafe'), 'cake');
});
test('the other languages, and nothing known at all', () => {
  assert.equal(thing(l('', 'Grilled salmon')), 'fish');
  assert.equal(thing(l('', '', 'Zuppa del giorno')), 'soup');
  assert.equal(thing('Verde'), 'plate');
  assert.equal(thing('Coś dobrego', 'Karta', 'cafe'), 'coffee');
  assert.equal(thing('Kubek szkliwiony', 'Z półki', 'shop'), null);
});

const dish = (name: string, rest = '') => ({ name, rest });
test('it finds without Polish letters, in the middle of writing, in any order', () => {
  assert.equal(plain('Żółć ø 30'), 'zolc ø 30');
  assert.deepEqual(findIn('zur', dish('Żurek na zakwasie'))?.marks, [[0, 3]]);
  assert.deepEqual(findIn('zakwas zurek', dish('Żurek na zakwasie'))?.marks, [[0, 5], [9, 15]]);
  assert.equal(findIn('sushi', dish('Żurek na zakwasie')), null);
  assert.deepEqual(findIn('pizza', dish('Verde', 'rukola Pizza')), { slip: false, marks: [] });
});
test('a slip of the finger is forgiven, when nothing fits better', () => {
  assert.deepEqual(findIn('pirogi', dish('Pierogi ruskie')), { slip: true, marks: [[0, 7]] });
  assert.equal(findIn('kaczak', dish('Kaczka z wiśnią'))?.slip, true);
  assert.equal(findIn('ser', dish('Sos')), null);
  const all = [dish('Pierogi ruskie'), dish('Pirogi babci')];
  assert.deepEqual([...findAll('pirogi', all, (one) => one).keys()], [all[1]]);
});
