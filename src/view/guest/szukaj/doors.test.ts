import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { copy } from './copy';
import { here } from './here-copy';
import { doorsFor, plain, says } from './letters';

type Words = Record<string, unknown>;
const names = (words: Words): string[] => Object.keys(words).filter((key) => key.startsWith('say_')).map((key) => key.slice(4));
/** What the magnifier of the town answers to these letters: the same rule as on the screen. */
const inTown = (words: Words, q: string): string[] => doorsFor(names(words), q, (id) => String(words[`door_${id}`]), (id) => String(words[`say_${id}`]));
const inPanel = (words: Words, q: string): string[] => doorsFor(names(words), q, (id) => String(words[id] ?? ''), (id) => String(words[`say_${id}`]));

describe('what people type', () => {
  test('accents, capitals and the beginnings of words', () => {
    assert.equal(plain('Łódź Żółć'), 'lodz zolc');
    assert.ok(says('Kapsuły czasu', 'KAPSUL'));
    assert.ok(says('Sklep z nagrodami', 'nagr skl'));
    assert.ok(!says('Kapsuły czasu', 'psuly'));
    assert.ok(!says('Kapsuły czasu', '  '));
  });
  test('a door called like that comes before one that is only meant by it', () => {
    const doors = [{ name: 'Kupony', words: 'ranking' }, { name: 'Ranking', words: '' }];
    assert.deepEqual(doorsFor(doors, 'rank', ({ name }) => name, ({ words }) => words).map(({ name }) => name), ['Ranking', 'Kupony']);
  });
});

/** The first answer has to be the right one. */
const TOWN: Record<'pl' | 'en' | 'it', Record<string, string>> = {
  pl: { kapsuła: 'capsules', kapsuly: 'capsules', relacje: 'stories', relacja: 'stories', wydarzenia: 'events', koncert: 'events', ranking: 'ranking', powitanie: 'welcome', przewodnik: 'welcome', firma: 'business', biznes: 'business', sklep: 'rewards', nagrody: 'rewards', punkty: 'points', mapa: 'map', kupony: 'coupons', awatar: 'avatar', zdrapka: 'scratch', zdrap: 'scratch', niespodzianka: 'scratch', twarz: 'avatar', profil: 'face', imię: 'face', 'plan na dziś': 'day', budżet: 'day', plany: 'plans', otwarte: 'hours', godziny: 'hours', wizytówki: 'cards' },
  en: { capsule: 'capsules', stories: 'stories', events: 'events', ranking: 'ranking', leaderboard: 'ranking', welcome: 'welcome', guide: 'welcome', business: 'business', shop: 'rewards', rewards: 'rewards', points: 'points', scratch: 'scratch', surprise: 'scratch', avatar: 'avatar', profile: 'face', today: 'day', budget: 'day', plans: 'plans', open: 'hours', cards: 'cards' },
  it: { capsula: 'capsules', storie: 'stories', storia: 'stories', eventi: 'events', classifica: 'ranking', benvenuto: 'welcome', guida: 'welcome', azienda: 'business', negozio: 'rewards', premi: 'rewards', punti: 'points', gratta: 'scratch', sorpresa: 'scratch', avatar: 'avatar', profilo: 'face', oggi: 'day', budget: 'day', piani: 'plans', aperto: 'hours', orari: 'hours', biglietti: 'cards' },
};
describe('the magnifier of the town knows the parts of the app', () => {
  for (const locale of ['pl', 'en', 'it'] as const) {
    test(locale, () => {
      for (const [q, id] of Object.entries(TOWN[locale])) assert.equal(inTown(copy[locale], q)[0], id, q);
      for (const id of names(copy[locale])) assert.ok(typeof (copy[locale] as Words)[`door_${id}`] === 'string', id);
    });
  }
});

const PANEL: Record<'pl' | 'en' | 'it', Record<string, string>> = {
  pl: { godziny: 'hours', urlop: 'hours', menu: 'menu', opinie: 'reviews', stojak: 'stands', relacja: 'story', zespół: 'team', kelner: 'team', faktury: 'invoices', dziennik: 'log', statystyki: 'results', koncert: 'eventNew' },
  en: { hours: 'hours', holidays: 'hours', menu: 'menu', reviews: 'reviews', stand: 'stands', story: 'story', staff: 'team', invoices: 'invoices', log: 'log', statistics: 'results' },
  it: { orari: 'hours', ferie: 'hours', menu: 'menu', recensioni: 'reviews', espositore: 'stands', storia: 'story', team: 'team', fatture: 'invoices', registro: 'log', statistiche: 'results' },
};
describe('the magnifier of the panels knows their sections', () => {
  for (const locale of ['pl', 'en', 'it'] as const) test(locale, () => { for (const [q, id] of Object.entries(PANEL[locale])) assert.ok(inPanel(here[locale], q).slice(0, 4).includes(id), `${q}: ${inPanel(here[locale], q).join(', ')}`); });
});
