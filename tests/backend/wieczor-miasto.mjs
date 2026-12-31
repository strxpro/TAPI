/** A chapter of the evening (`wieczor.mjs`) for the city: the venue next door, the bell of a venue, the search box, the numbers of the map. */
import { ALWAYS, APPLY } from './swiaty.mjs';

/** Ola opens a second venue beside the first one and closes it at the end; Bartek and Celina are guests. */
export async function cityEvening({ ask, no, world }, { v }) {
  const { id: other } = await ask('Ola', 'biz.venues.create', { name: 'Sąsiad Zgodność', kind: 'bar', address: 'ul. Próbna 3', lat: 50.0605, lng: 19.9405, phone: '+48 600 100 200' });
  await ask('Ola', 'biz.hours.save', { venueId: other, week: ALWAYS, exceptions: [] });
  await ask('Ola', 'biz.photos.add', { venueId: other, photo: await world.photo('Ola', 'venue') });
  await ask('Ola', 'biz.logo.set', { venueId: other, logo: await world.photo('Ola', 'logo') });
  await no('Bartek', 'biz.logo.set', { venueId: other, logo: null });
  await ask('Ola', 'biz.venue.update', { venueId: other, patch: { traits: ['natural_wine'] } });
  await ask('Ola', 'biz.venues.submit', { venueId: other, ...APPLY, document: (await world.photo('Ola', 'document')).ref });
  const { items: waiting } = await ask('Ania', 'admin.queue.list', { kinds: ['venue'] });
  await ask('Ania', 'admin.queue.decide', { itemId: waiting.find(({ venue }) => venue.id === other).id, approve: true });

  await ask('Ola', 'biz.recommend.set', { venueId: v, otherId: other, on: true });
  await no('Ola', 'biz.recommend.set', { venueId: v, otherId: v, on: true });
  await ask('Ola', 'biz.recommend.arrange', { venueId: v, otherIds: [other] });
  await no('Ola', 'biz.recommend.arrange', { venueId: v, otherIds: [] });
  await ask('Ola', 'biz.recommend.list', { venueId: other });
  await no('Bartek', 'biz.recommend.list', { venueId: v });
  await ask(null, 'venues.nearby', { venueId: v });
  await ask('Ola', 'biz.recommend.refuse', { venueId: other, otherId: v, refused: true });
  await no('Ola', 'biz.recommend.refuse', { venueId: other, otherId: other, refused: true });
  await ask(null, 'venues.nearby', { venueId: v });
  await no(null, 'venues.nearby', { venueId: 'nie-ma' });

  await ask('Celina', 'follows.set', { venueId: v, following: true, notify: true });
  await no('Celina', 'follows.set', { venueId: 'nie-ma', following: true });
  await ask('Celina', 'follows.list', {});
  await no(null, 'follows.list', {});
  await ask('Celina', 'follows.seen', {});
  await no(null, 'follows.seen', {});
  await ask('Celina', 'venues.list', { followed: true });
  await ask('Celina', 'follows.set', { venueId: v, following: false });

  await ask('Bartek', 'search.suggest', { q: 'zgod' });
  await ask('Bartek', 'map.stats', {});
  await ask('Bartek', 'towns.get', { town: 'pl-krakow' });
  await no('Bartek', 'towns.get', { town: 'pl-nigdzie' });
  await ask('Ola', 'biz.venues.remove', { venueId: other, confirmName: 'Sąsiad Zgodność' });
}
