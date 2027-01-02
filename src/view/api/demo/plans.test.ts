import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { LISTED } from '../../assets/lokale/spis';
import { PLANNER, SPOT_KINDS } from '../../config/business';
import type { PlanDraft, PlanPlaceRef, PlanRequest, PlanStop } from '../contract';
import { SPOTS } from './seed/spots';
import { TOWN_SPOTS } from './seed/spots-towns';
import { bench, refusal } from './testing';
import { addDays, weekdayOf } from './time';
import { loadTowns, townAt } from './towns';

/** A Saturday, far enough from the first day of the bench. */
const base: PlanRequest = { date: '2027-03-06', from: '10:00', to: '20:00', moods: ['culture', 'foodie'], pace: 'normal', budgetGrosze: null, start: null, seed: 1 };
const refs = (draft: PlanDraft): PlanPlaceRef[] => draft.stops.map(({ place: { type, id, day } }) => ({ type, id, day: day ?? 0 }));
const key = ({ place }: PlanStop): string => `${place.type}:${place.id}`;
const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const dayOf = ({ place }: PlanStop): number => place.day ?? 0;

test('the sights are real enough to be shown: a kind, a district, a position in or near the city, words in three languages', () => {
  assert.ok(SPOTS.length >= 40);
  assert.equal(new Set(SPOTS.map(({ id }) => id)).size, SPOTS.length);
  for (const spot of SPOTS) {
    assert.ok(spot.kind in SPOT_KINDS && spot.district && spot.address.includes(','), spot.id);
    assert.ok(spot.lat > 49.95 && spot.lat < 50.12 && spot.lng > 19.79 && spot.lng < 20.1, spot.id);
    for (const text of [spot.name, spot.note]) assert.ok(text.pl && text.en && text.it, spot.id);
    assert.ok(spot.stayMin >= PLANNER.stayMin && spot.stayMin <= 480, spot.id);
    if (spot.link) assert.match(spot.link, /^https:\/\//);
    // Whoever sells a ticket also opens and closes.
    if (spot.check.includes('price')) assert.ok(spot.check.includes('hours'), spot.id);
    if (spot.kind === 'museum') assert.deepEqual(spot.check, ['hours', 'price'], spot.id);
  }
});

test('the towns of our list have free places too, each in its own town, with words in three languages and nothing to pay', async () => {
  await loadTowns();
  assert.equal(new Set([...SPOTS, ...TOWN_SPOTS].map(({ id }) => id)).size, SPOTS.length + TOWN_SPOTS.length);
  for (const town of new Set(TOWN_SPOTS.map((spot) => spot.town!.id))) {
    const all = TOWN_SPOTS.filter((spot) => spot.town!.id === town);
    assert.ok(all.length >= 3 && all.length <= 5 && all.filter(({ check }) => !check.includes('price')).length >= 3, town);
    for (const spot of all) {
      assert.equal(spot.town!.name.pl, LISTED[town as keyof typeof LISTED].name);
      assert.ok(spot.kind in SPOT_KINDS && spot.address.includes(','), spot.id);
      // The pin alone tells the database which town it is.
      assert.equal(townAt(spot)?.id, town, spot.id);
      for (const text of [spot.name, spot.note]) assert.ok(text.pl && text.en && text.it, spot.id);
    }
  }
});

describe('a plan for several days', () => {
  test('goes day by day, never repeats a place and adds up', async () => {
    const { api } = await bench();
    for (const days of [2, 3, 7, 14]) {
      const draft = await api.call('plans.generate', { ...base, days });
      assert.equal(draft.days?.length, days);
      assert.deepEqual(draft.days?.map(({ day, date }) => [day, date]), Array.from({ length: days }, (_, day) => [day, addDays(base.date, day)]));
      assert.equal(new Set(draft.stops.map(key)).size, draft.stops.length);
      assert.deepEqual(draft.stops.map(dayOf), draft.stops.map(dayOf).sort((a, b) => a - b));
      assert.equal(draft.days?.reduce((sum, one) => sum + one.costGrosze, 0), draft.costGrosze);
      assert.equal(draft.days?.reduce((sum, one) => sum + one.stops, 0), draft.stops.length);
      for (const day of draft.days ?? []) {
        const stops = draft.stops.filter((stop) => dayOf(stop) === day.day);
        stops.slice(1).forEach((stop, i) => assert.ok(stop.arrive >= (stops[i]?.leave ?? ''), 'one after another'));
        if (days <= 7) assert.ok(day.short === null && stops.length >= PLANNER.stops.normal, `day ${day.day} of ${days}`);
      }
    }
  });

  test('a whole day lasts till the evening, a few hours go one after another', async () => {
    const { api } = await bench();
    const whole = await api.call('plans.generate', { ...base, days: 3, to: '22:00' });
    for (const day of [0, 1, 2]) {
      const hours = whole.stops.filter((stop) => dayOf(stop) === day).map(({ arrive }) => arrive);
      assert.ok((hours.at(-1) ?? '') >= '17:00' && hours.length === PLANNER.stops.normal, hours.join(' '));
    }
    const few = await api.call('plans.generate', { ...base, from: '12:00', to: '18:00' });
    few.stops.slice(1).forEach((stop, i) => assert.ok(minutes(stop.arrive) - minutes(few.stops[i]?.leave ?? '') - (stop.travelMin ?? 0) <= PLANNER.wait.maxMin));
    // Asked again with the same stops, the hours stay.
    assert.deepEqual(await api.call('plans.fit', { request: whole.request, stops: refs(whole) }), whole);
  });

  test('sixty days: what is missing stays empty and says so', async () => {
    const { api } = await bench();
    const draft = await api.call('plans.generate', { ...base, days: 60 });
    assert.equal(new Set(draft.stops.map(key)).size, draft.stops.length);
    const last = draft.days?.at(-1);
    assert.deepEqual([last?.stops, last?.short], [0, 'places']);
    assert.ok((draft.days?.findIndex(({ stops }) => stops === 0) ?? 0) >= 14, 'two weeks are full');
    assert.deepEqual(await refusal(api.call('plans.generate', { ...base, days: 61 }), 'invalid'), { fields: { days: 'too_big' } });
    assert.deepEqual(await refusal(api.call('plans.generate', { ...base, days: 0 }), 'invalid'), { fields: { days: 'too_small' } });
  });

  test('hours nobody has confirmed: only in the middle of the day and never on a Monday', async () => {
    const { api } = await bench();
    const draft = await api.call('plans.generate', { ...base, days: 21, from: '08:00', to: '22:00' });
    const unsure = draft.stops.filter(({ place }) => place.check?.includes('hours'));
    assert.ok(unsure.length > 10);
    for (const stop of unsure) {
      assert.ok(stop.arrive >= '10:00' && stop.leave <= '16:00', key(stop));
      assert.notEqual(weekdayOf(addDays(base.date, dayOf(stop))), 1, key(stop));
      assert.equal(stop.warning, null);
    }
    for (const { place, costGrosze } of draft.stops) if (place.check?.includes('price')) assert.equal(costGrosze, null);
  });

  test('the first day may start later and the last one end earlier', async () => {
    const { api } = await bench();
    const draft = await api.call('plans.generate', { ...base, days: 3, firstFrom: '15:00', lastTo: '13:00' });
    assert.deepEqual(draft.days?.map(({ from, to }) => [from, to]), [['15:00', '20:00'], ['10:00', '20:00'], ['10:00', '13:00']]);
    for (const stop of draft.stops) {
      if (dayOf(stop) === 0) assert.ok(stop.arrive >= '15:00');
      if (dayOf(stop) === 2) assert.ok(stop.leave <= '13:00');
    }
    assert.deepEqual(await refusal(api.call('plans.generate', { ...base, days: 3, to: '02:00', firstFrom: '01:30' }), 'invalid'), { fields: { firstFrom: 'format' } });
  });

  test('the money lasts until the last day', async () => {
    const { api } = await bench();
    const budgetGrosze = 20_000;
    const draft = await api.call('plans.generate', { ...base, days: 5, budgetGrosze });
    assert.ok(draft.costGrosze <= budgetGrosze);
    assert.ok((draft.days?.filter(({ costGrosze }) => costGrosze > 0).length ?? 0) >= 3, 'not all of it on the first day');
  });

  test('out of town by tram or car, close by on foot, and a plan of one day stays in town', async () => {
    const { api } = await bench();
    const long = await api.call('plans.generate', { ...base, days: 14 });
    assert.ok(long.stops.some(({ by }) => by === 'ride'));
    for (const stop of long.stops) {
      if (stop.fromPreviousM === null) assert.equal(stop.travelMin, null);
      else assert.equal(stop.by, stop.fromPreviousM > PLANNER.maxHopM ? 'ride' : 'walk');
    }
    assert.equal(long.walkM, long.stops.reduce((sum, { by, fromPreviousM }) => sum + (by === 'walk' ? (fromPreviousM ?? 0) : 0), 0));
    for (let seed = 1; seed <= 10; seed++) assert.ok((await api.call('plans.generate', { ...base, seed })).stops.every(({ by }) => by === 'walk'), String(seed));
  });

  test('an event stands only on its own day', async () => {
    const { api } = await bench();
    const events = (await Promise.all([1, 2, 3, 4, 5, 6].map((seed) => api.call('plans.generate', { ...base, date: '2027-03-01', days: 14, moods: ['party', 'culture'], to: '23:00', seed })))).flatMap(({ request, stops }) => stops.filter(({ place }) => place.type === 'event').map((stop) => ({ request, stop })));
    assert.ok(events.length > 0);
    for (const { request, stop } of events) {
      const { startsAt } = await api.call('events.get', { eventId: stop.place.id });
      assert.equal(new Date(startsAt).toLocaleDateString('sv', { timeZone: 'Europe/Warsaw' }), addDays(request.date, dayOf(stop)));
      assert.equal(stop.warning, null);
    }
  });
});

describe('the sum on the knob', () => {
  /** A Wednesday afternoon until midnight, for real places in a real town. */
  const day: PlanRequest = { date: '2027-03-03', from: '14:15', to: '00:15', moods: [], pace: 'normal', budgetGrosze: null, start: null, seed: 1, who: 'pair', people: 2, town: 'pl-krakow' };
  const SEEDS = Array.from({ length: 12 }, (_, i) => (i + 1) * 7919);
  const ask = async (sum: number | null, more: Partial<PlanRequest> = {}) => {
    const { api } = await phone;
    return api.call('plans.generate', { ...day, ...more, budgetGrosze: sum === null ? null : sum * 100 });
  };
  const phone = bench('2027-03-03', '14:10');
  const isTicket = ({ place, costGrosze }: PlanStop) => costGrosze !== 0 && (place.type === 'event' || ['museum', 'culture'].includes(place.kind ?? ''));
  const isDinner = ({ place, arrive }: PlanStop) => place.kind === 'restaurant' && arrive >= PLANNER.dinner.from;

  test('nothing to spend: only what is free, and nobody is sent to a café whose prices we do not know', async () => {
    for (const seed of SEEDS) {
      const { stops } = await ask(0, { seed });
      assert.ok(stops.length >= PLANNER.stops.normal && stops.every(({ costGrosze }) => costGrosze === 0), stops.map(key).join());
    }
    for (const town of ['pl-skoczow', 'pl-cieszyn', 'pl-pszczyna', 'it-santa-teresa-gallura']) {
      const { stops } = await ask(0, { town });
      // Squares, parks and walks: an evening for nothing is not an empty page.
      assert.ok(stops.length >= 3 && stops.every(({ costGrosze }) => costGrosze === 0), `${town}: ${stops.map(key).join()}`);
    }
  });

  test('a small sum: cheap places we know first, a price nobody knows after them, and money kept back for it', async () => {
    for (const seed of SEEDS) {
      const { stops, costGrosze } = await ask(30, { seed, town: 'pl-skoczow' });
      assert.ok(costGrosze <= 3_000 && stops[0]?.costGrosze !== null, 'the first one has a price');
      assert.ok(stops.filter((stop) => stop.costGrosze === 0).length >= 2, 'what is free fills the day');
      const careful = await ask(80, { seed, town: 'pl-skoczow' });
      const unknown = careful.stops.filter((stop) => stop.costGrosze === null).length;
      assert.ok(careful.costGrosze + unknown * PLANNER.spendIn.PLN[1] <= 8_000, 'the café without a price has its share');
      const tight = await ask(50, { seed });
      assert.ok(tight.stops.filter((stop) => stop.costGrosze === 0).length >= 3 && !tight.stops.some((stop) => stop.costGrosze === null), 'in Kraków a small sum is mostly free');
    }
  });

  test('a big sum: a dinner, a ticket more often, the same real places, and no filling up to the sum', async () => {
    let [few, many] = [0, 0];
    for (const seed of SEEDS) {
      const [small, big, enormous] = [await ask(50, { seed }), await ask(500, { seed }), await ask(5_000, { seed })];
      assert.notDeepEqual(refs(big), refs(small), `seed ${seed}: from 50 to 500 the plan has to move`);
      assert.deepEqual(big.stops, enormous.stops, 'more than enough is enough');
      assert.ok(big.stops.filter(isDinner).length <= 1, 'at most one dinner');
      assert.ok(!big.stops.some(({ place }) => place.sample), 'an invented place never comes before a real one, however dear');
      few += small.stops.filter(isTicket).length;
      many += big.stops.filter(isTicket).length;
    }
    assert.ok(many >= 5 && many > few * 3, `${few} tickets for a small sum, ${many} for a big one`);
  });

  test('more money never gives a cheaper plan, and somewhere one eats, in the afternoon and late in the evening', async () => {
    const late = bench('2027-03-03', '20:05');
    const sums = PLANNER.rungs.PLN.map((grosze) => grosze / 100);
    for (const seed of SEEDS.slice(0, 5)) for (const [from, to, people] of [['14:15', '23:00', 2], ['20:15', '23:15', 3]] as const) {
      const { api } = await (from === '20:15' ? late : phone);
      let before = 0;
      for (const sum of [...sums, 130, 170, 999, null].sort((a, b) => (a ?? Infinity) - (b ?? Infinity))) {
        const { stops, costGrosze, request } = await api.call('plans.generate', { ...day, pace: 'slow', from, to, seed, people, who: people > 2 ? 'crew' : 'pair', budgetGrosze: sum === null ? null : sum * 100 });
        assert.ok(costGrosze >= before, `${from}, seed ${seed}: ${sum} gives ${costGrosze} after ${before}`);
        assert.equal(request.budgetGrosze, sum === null ? null : sum * 100);
        if (sum === null || sum >= 30) assert.ok(stops.some(({ place }) => (PLANNER.meals.kinds as readonly string[]).includes(place.kind ?? '')), `${from}, seed ${seed}, ${sum}: ${stops.map(key).join()}`);
        before = costGrosze;
      }
    }
  });

  test('the same for a few days and for one of them anew, also between the steps of the knob', async () => {
    const { api } = await phone;
    for (const [town, days, seed] of [['pl-krakow', 2, 7919], ['pl-krakow', 3, 5], ['pl-skoczow', 3, 11], ['it-santa-teresa-gallura', 5, 3], ['pl-krakow', 30, 2]] as const) {
      const ask = (sum: number | null): PlanRequest => ({ ...day, date: '2027-03-06', from: '10:00', to: '21:00', town, days, seed, budgetGrosze: sum });
      const { stops } = await api.call('plans.generate', ask(20_000 * days));
      const kept = stops.map(({ place: { type, id, day: on } }) => ({ type, id, ...(on && { day: on }) }));
      const before = { all: 0, one: 0 };
      for (const sum of [0, 2_500, 4_900, 5_000, 11_100, 19_900, 30_000, 47_000, 60_000, 88_000, 100_000, 150_000, 500_000, null]) {
        const all = await api.call('plans.generate', ask(sum));
        const one = await api.call('plans.refill', { request: ask(sum), stops: kept, day: 1 });
        assert.ok(all.costGrosze >= before.all && all.costGrosze <= (sum ?? Infinity), `${town}, ${days} days: ${sum} gives ${all.costGrosze} after ${before.all}`);
        assert.ok(one.costGrosze >= before.one, `${town}, day 2 of ${days}: ${sum} gives ${one.costGrosze} after ${before.one}`);
        Object.assign(before, { all: all.costGrosze, one: one.costGrosze });
      }
      assert.ok(before.all > 0);
    }
  });

  test('from 50 to 5000 the plan always moves, and costs more whenever something dearer is open and fits', async () => {
    const { api } = await phone;
    const eats = ({ place }: PlanStop): boolean => (PLANNER.meals.kinds as readonly string[]).includes(place.kind ?? '');
    for (let seed = 1; seed <= 40; seed++) {
      const ask = { ...day, date: '2027-03-04', seed: seed * 15_485_863 % 1_000_000, budgetGrosze: 500_000 };
      const [small, big] = [await api.call('plans.generate', { ...ask, budgetGrosze: 5_000 }), await api.call('plans.generate', ask)];
      assert.notDeepEqual(refs(big), refs(small), `seed ${ask.seed}: ${big.stops.map(key).join()}`);
      if (big.costGrosze > small.costGrosze) continue;
      // The same money: then something without a price took a place, and nothing with a price we know and a higher one may fit there.
      const unknown = (draft: PlanDraft): number => draft.stops.filter(({ costGrosze }) => costGrosze === null).length;
      if (unknown(big) > unknown(small)) continue;
      for (const [index, stop] of big.stops.entries()) {
        const rest = big.stops.filter((_, i) => i !== index).map(({ place: { type, id } }) => ({ type, id }));
        const others = await api.call('plans.options', { request: ask, stops: rest, day: 0, index });
        assert.ok(!others.some((other) => !other.place.sample && eats(other) === eats(stop) && (other.costGrosze ?? 0) > (stop.costGrosze ?? 0)), `seed ${ask.seed}: ${key(stop)} could be dearer`);
      }
    }
  });

  test('in a small town there is the best table, and nearly always it waits for the evening', async () => {
    let evening = 0;
    for (const seed of SEEDS) {
      const { stops } = await ask(400, { seed, town: 'pl-skoczow' });
      const best = stops.find(({ place, costGrosze }) => place.kind === 'restaurant' && costGrosze === 5_000);
      assert.ok(best, stops.map(key).join());
      evening += Number(best.arrive >= PLANNER.dinner.from);
    }
    // The luck of a seed may turn lunch and dinner around now and then.
    assert.ok(evening >= SEEDS.length - 2, `${evening} of ${SEEDS.length}`);
  });

  test('a little turn changes nothing where the plan is good already, and no limit is as good as the biggest sum', async () => {
    for (const seed of SEEDS) {
      assert.deepEqual((await ask(300, { seed })).stops, (await ask(350, { seed })).stops);
      assert.ok((await ask(null, { seed })).costGrosze >= (await ask(1_000, { seed })).costGrosze);
    }
  });

  test('a museum without a price level costs what its own list begins with', async () => {
    const { api } = await phone;
    const draft = await ask(300, { town: 'pl-skoczow', moods: ['culture'] });
    const museum = draft.stops.find(({ place }) => place.kind === 'culture');
    assert.ok(museum);
    const menu = await api.call('venues.menu', { venueId: museum.place.id });
    assert.equal(museum.costGrosze, menu.flatMap(({ items }) => items).find((item) => item.available && item.priceGrosze !== null)?.priceGrosze);
  });

  test('a trip: what the other days do not need goes to the one that ran out, and one place stands there once', async () => {
    const trip = { from: '10:00', to: '21:00', firstFrom: '14:15', days: 3 };
    const { stops, days, costGrosze } = await ask(100, { ...trip, town: 'it-santa-teresa-gallura' });
    assert.ok(stops.some(isDinner) && days?.every(({ short }) => short !== 'budget'), stops.map(key).join());
    assert.equal(days?.reduce((sum, one) => sum + one.costGrosze, 0), costGrosze);
    for (const seed of SEEDS) {
      const names = (await ask(5_000, { ...trip, seed })).stops.map(({ place }) => place.name.pl);
      assert.equal(names.filter((name) => name === 'MOCAK').length <= 1, true, names.join());
    }
  });

  test('by hand it is the same money: with nothing left nothing that costs is offered', async () => {
    const { api } = await phone;
    const request = { ...day, town: 'pl-skoczow', budgetGrosze: 5_000 };
    const { stops } = await api.call('plans.generate', request);
    const left = await api.call('plans.options', { request, stops: stops.map(({ place: { type, id } }) => ({ type, id })), day: 0 });
    assert.ok(left.every(({ costGrosze, place }) => costGrosze === 0 || (costGrosze === null && !(PLANNER.sells as readonly string[]).includes(place.kind ?? ''))), left.map(key).join());
  });
});

describe('with whom and what they like', () => {
  test('with children: no bars, no clubs, short ways', async () => {
    const { api } = await bench();
    for (let seed = 1; seed <= 8; seed++) {
      const { stops } = await api.call('plans.generate', { ...base, days: 3, who: 'kids', moods: ['party'], to: '23:00', seed });
      for (const { place, by, fromPreviousM } of stops) {
        assert.ok(!['bar', 'club', 'party'].includes(place.kind ?? ''), place.id);
        if (by === 'walk') assert.ok((fromPreviousM ?? 0) <= PLANNER.who.kids.maxHopM);
      }
    }
  });

  test('a big group goes only where it can sit down', async () => {
    const { api } = await bench();
    const small = await api.call('plans.options', { request: base, stops: [], day: 0, types: ['venue'] });
    const big = await api.call('plans.options', { request: { ...base, who: 'crew', people: 30 }, stops: [], day: 0, types: ['venue'] });
    const limits = await Promise.all(small.map(async ({ place }) => ({ id: place.id, venue: await api.call('venues.get', { venueId: place.id }) })));
    const shut = limits.filter(({ venue }) => venue.takesBookings);
    assert.ok(shut.length > 0);
    for (const { id } of shut) assert.ok(!big.some(({ place }) => place.id === id), id);
  });

  test('interests of this trip instead of those in the profile', async () => {
    const { api, enter } = await bench();
    await enter('Ania');
    const art = await api.call('plans.options', { request: { ...base, moods: [], interests: ['art'] }, stops: [], day: 0 });
    const none = await api.call('plans.options', { request: { ...base, moods: [], interests: [] }, stops: [], day: 0 });
    assert.ok(art.some(({ why }) => why.includes('interest')));
    assert.ok(none.every(({ why }) => !why.includes('interest')));
    assert.deepEqual(await refusal(api.call('plans.generate', { ...base, interests: ['golf' as never] }), 'invalid'), { fields: { interests: 'unknown' } });
  });
});

describe('changes by hand', () => {
  test('one day again leaves the others alone', async () => {
    const { api } = await bench();
    const draft = await api.call('plans.generate', { ...base, days: 3 });
    const again = await api.call('plans.refill', { request: { ...base, days: 3, seed: 2 }, stops: refs(draft), day: 1 });
    const on = (one: PlanDraft, day: number) => one.stops.filter((stop) => dayOf(stop) === day).map(key);
    assert.deepEqual([on(again, 0), on(again, 2)], [on(draft, 0), on(draft, 2)]);
    assert.notDeepEqual(on(again, 1), on(draft, 1));
    assert.equal(new Set(again.stops.map(key)).size, again.stops.length);
    assert.deepEqual(await refusal(api.call('plans.refill', { request: { ...base, days: 3 }, stops: [], day: 3 }), 'invalid'), { fields: { day: 'too_big' } });
  });

  test('what can be added is not in the plan yet, and a search finds what is shut and says so', async () => {
    const { api } = await bench();
    const request = { ...base, days: 2 };
    const draft = await api.call('plans.generate', request);
    const stops = refs(draft);
    const free = await api.call('plans.options', { request, stops, day: 1 });
    assert.ok(free.length > 0 && free.length <= PLANNER.options);
    for (const stop of free) {
      assert.ok(!draft.stops.some((one) => key(one) === key(stop)));
      assert.deepEqual([stop.warning, stop.place.day], [null, 1]);
    }
    const [wawel] = await api.call('plans.options', { request, stops: [], day: 0, q: 'wawel katedra' });
    assert.equal(wawel?.place.id, 'spot-katedra');
    const museums = await api.call('plans.options', { request, stops: [], day: 0, q: 'muzeum', types: ['spot'] });
    assert.ok(museums.length > 3 && museums.every(({ place }) => place.type === 'spot'));
    const kazimierz = await api.call('plans.options', { request, stops: [], day: 0, q: 'kazimierz' });
    assert.ok(kazimierz.length > 0);
    // Łomot is a club: at noon it is closed, but the guest asked for it by name.
    const [club] = await api.call('plans.options', { request, stops: [], day: 0, q: 'lomot' });
    assert.deepEqual([club?.place.kind, club?.warning], ['club', 'closed']);
    const placed = await api.call('plans.fit', { request, stops: [{ type: 'spot', id: 'spot-katedra', day: 1 }] });
    assert.deepEqual(placed.days?.map(({ stops: count, short }) => [count, short]), [[0, null], [1, null]]);
  });

  test('a list that is not in order, too long for a day or for another trip is refused', async () => {
    const { api } = await bench();
    const spot = (n: number, day: number): PlanPlaceRef => ({ type: 'spot', id: SPOTS[n]?.id ?? '', day });
    const send = (stops: PlanPlaceRef[]) => api.call('plans.fit', { request: { ...base, days: 2 }, stops });
    assert.deepEqual(await refusal(send([spot(0, 1), spot(1, 0)]), 'invalid'), { fields: { stops: 'format' } });
    assert.deepEqual(await refusal(send([spot(0, 2)]), 'invalid'), { fields: { stops: 'format' } });
    assert.deepEqual(await refusal(send([spot(0, 0), spot(0, 1)]), 'invalid'), { fields: { stops: 'format' } });
    const nine = Array.from({ length: PLANNER.maxStops + 1 }, (_, n) => spot(n, 0));
    assert.deepEqual(await refusal(send(nine), 'invalid'), { fields: { stops: 'too_big' } });
    assert.equal((await send([...nine.slice(0, -1), spot(20, 1)])).stops.length, PLANNER.maxStops + 1);
  });
});

describe('a saved plan', () => {
  test('keeps its days, has a name to change and is there on its day', async () => {
    const { api, enter } = await bench('2027-03-01', '09:00');
    await enter('Ania');
    const request: PlanRequest = { ...base, date: '2027-03-01', days: 3, who: 'pair', people: 2, interests: ['art'], budgetGrosze: 40_000, start: { lat: 50.05, lng: 19.94 } };
    const draft = await api.call('plans.generate', request);
    const plan = await api.call('plans.save', { name: 'Weekend', request, stops: refs(draft) });
    assert.deepEqual([plan.days, plan.draft.request.start, plan.draft.request.who], [3, null, 'pair']);
    const today = await api.call('plans.today');
    assert.equal(today?.id, plan.id);
    assert.equal((await api.call('plans.rename', { planId: plan.id, name: '  Trzy dni  ' })).name, 'Trzy dni');
    assert.deepEqual(await refusal(api.call('plans.rename', { planId: plan.id, name: ' ' }), 'invalid'), { fields: { name: 'required' } });
    const { shareCode } = await api.call('plans.share', { planId: plan.id, on: true });

    await enter('Bartek');
    await refusal(api.call('plans.rename', { planId: plan.id, name: 'Moje' }), 'not_found');
    const theirs = await api.call('plans.get', { shareCode: shareCode ?? '' });
    assert.deepEqual([theirs.mine, theirs.draft.stops.length], [false, plan.draft.stops.length]);
    assert.deepEqual(theirs.draft.request, { date: request.date, days: 3, from: '10:00', to: '20:00', moods: request.moods, pace: 'normal', budgetGrosze: null, start: null, seed: 1 });
    assert.notEqual((await api.call('plans.today'))?.id, plan.id);
  });
});
