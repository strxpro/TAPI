/** The way of a file through the panel: from the text to the card a guest sees, with its pictures and whose they are. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ListedInput, ListedPicture } from '../../api/contract';
import { isApiError } from '../../api/contract';
import { bench } from '../../api/demo/testing';
import { placesIn } from './listed';

const file = async (): Promise<ListedInput[]> => {
  const towns = await Promise.all([import('../../assets/lokale/cieszyn.json'), import('../../assets/lokale/pszczyna.json'), import('../../assets/lokale/santa-teresa-gallura.json'),
    import('../../assets/lokale/krakow.json'), import('../../assets/lokale/skoczow.json')]);
  return towns.flatMap(({ default: places }) => {
    const found = placesIn(JSON.stringify(places));
    assert.ok(found);
    return found;
  });
};
const admin = async () => {
  const b = await bench('2027-03-05', '13:00');
  await b.enter('Ania');
  return b;
};
/** What the panel prints after „popraw w pliku:”. */
const fields = async (work: Promise<unknown>): Promise<string[]> => {
  try {
    await work;
    return [];
  } catch (error) {
    assert.ok(isApiError(error, 'invalid'), String(error));
    return Object.keys(error.details.fields);
  }
};

test('a file brings its photographs, the pictures of dishes and the logo, each with its author and licence', async () => {
  const b = await admin();
  let dishes = 0;
  let logos = 0;
  for (const place of await file()) {
    const { venue } = await b.api.call('admin.venues.saveListed', { place: { ...place, key: `${place.key}-z-pliku`, name: `${place.name} z pliku`, lat: place.lat + 0.004 } });
    assert.deepEqual(venue.photos.map(({ ref }) => ref), place.photos?.map(({ ref }) => ref), place.key);
    for (const [i, { source }] of venue.photos.entries()) {
      const told = place.photos?.[i];
      assert.deepEqual([source?.kind, source?.author, source?.license, source?.url], [told?.kind, told?.author, told?.license ?? undefined, told?.url], told?.id);
      if (source?.kind === 'mood') assert.equal(source.label.pl, 'zdjęcie poglądowe');
    }
    assert.equal(venue.logo?.ref, place.logo?.ref, place.key);
    logos += venue.logo ? 1 : 0;
    const told = (place.menu ?? []).flatMap(({ items }) => items.map(({ photo }) => photo ?? null));
    const menu = (await b.api.call('venues.menu', { venueId: venue.id })).flatMap(({ items }) => items.map(({ photo }) => photo));
    assert.deepEqual(menu.map((photo) => photo?.id ?? null), told.map((id) => id && `photo-${id}`), place.key);
    // A drawing of the place itself has a label instead of an author.
    assert.ok(menu.every((photo) => !photo || (photo.source?.kind === 'render' ? photo.source.label.pl : photo.source?.author)), place.key);
    dishes += menu.filter(Boolean).length;
  }
  assert.ok(dishes > 5 && logos > 0, `${dishes} ${logos}`);
});

test('what is wrong with a picture is said by the name of its field, and nothing is saved', async () => {
  const b = await admin();
  const places = await file();
  const place = places.find(({ dishPhotos }) => dishPhotos?.length) as ListedInput;
  const [photo] = place.photos as [ListedPicture];
  const save = (more: Partial<ListedInput>) => fields(b.api.call('admin.venues.saveListed', { place: { ...place, key: 'proba', name: 'Próba', lat: place.lat + 0.004, ...more } }));
  assert.deepEqual(await save({ photos: [{ ...photo, author: null }], menu: [] }), ['photos']);
  assert.deepEqual(await save({ photos: [{ ...photo, kind: 'place', license: null }], menu: [] }), ['photos']);
  assert.deepEqual(await save({ photos: [{ ...photo, ref: 'https://example.com/zdjecie.jpg' }], menu: [] }), ['photos']);
  // A dish that points at a picture that is not in the file: refused, never saved without it and without a word.
  assert.deepEqual(await save({ dishPhotos: [] }), ['menu']);
  assert.deepEqual(await save({}), []);
});
