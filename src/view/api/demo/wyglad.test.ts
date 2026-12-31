/** How a venue looks and how to reach it: the thing in front of its window, its colour, its visiting card. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { isApiError, type PhotoCut, type VenueDetail } from '../contract';
import { bench, refusal, type Bench } from './testing';

const PICTURE = new Blob(['x'], { type: 'image/png' });
const VENUE = 'v-zorzyk';
async function owner(): Promise<Bench> {
  const b = await bench();
  await b.enter('Ania');
  return b;
}
const fieldsOf = async (work: Promise<unknown>): Promise<string[]> => {
  try {
    await work;
  } catch (error) {
    if (isApiError(error, 'invalid')) return Object.keys(error.details.fields);
    throw error;
  }
  return [];
};

test('a thing without its background stands in front of the window and goes away again', async () => {
  const b = await owner();
  const { photos } = await b.api.call('biz.venue.get', { venueId: VENUE });
  const photoId = photos[1]!.id;
  const file = await b.api.media.upload(PICTURE, 'cut');
  assert.match(file.ref, /^public\/cut\/[\w-]+\.(png|webp)$/, 'it keeps its transparency');
  const cut: PhotoCut = { ref: file.ref, width: 9, height: 9, at: { x: 0.123456, y: 0.2, w: 0.5 }, behind: 0.7 };
  const changed = await b.api.call('biz.photos.setLook', { venueId: VENUE, photoId, focal: { x: 0.4, y: 0.6 }, zoom: 1.5, cut });
  // The sizes come from the file, never from the caller.
  assert.deepEqual(changed[1]?.cut, { ref: file.ref, width: file.width, height: file.height, at: { x: 0.1235, y: 0.2, w: 0.5 }, behind: 0.7 });
  assert.deepEqual([changed[1]?.focal, changed[1]?.zoom], [{ x: 0.4, y: 0.6 }, 1.5]);
  assert.deepEqual(changed[0], photos[0], 'the other photo is as it was');

  // The same file may be moved; what is left out stays.
  const pose = { pin: [0.5, 0.8, 1], full: [0.5, 0.6, 1.1] } as const;
  const moved = await b.api.call('biz.photos.setLook', { venueId: VENUE, photoId, cut: { ref: file.ref, width: 1, height: 1, pose } });
  assert.deepEqual([moved[1]?.cut?.pose, moved[1]?.cut?.at, moved[1]?.zoom, moved[1]?.cut?.width], [pose, undefined, 1.5, file.width]);
  const bare = await b.api.call('biz.photos.setLook', { venueId: VENUE, photoId, cut: null });
  assert.equal(bare[1]?.cut, null);
  // Guests see the same.
  const card: VenueDetail = await b.api.call('venues.get', { venueId: VENUE });
  assert.deepEqual(card.photos, bare);
});

test('what does not fit a window is refused by name', async () => {
  const b = await owner();
  const { photos } = await b.api.call('biz.venue.get', { venueId: VENUE });
  const look = { venueId: VENUE, photoId: photos[0]!.id };
  const file = await b.api.media.upload(PICTURE, 'cut');
  const photo = await b.api.media.upload(PICTURE, 'venue');
  const size = { width: 1, height: 1 };
  assert.deepEqual(await fieldsOf(b.api.call('biz.photos.setLook', { ...look, focal: { x: 2, y: 0 }, zoom: 9 })), ['focal', 'zoom']);
  assert.deepEqual(await fieldsOf(b.api.call('biz.photos.setLook', { ...look, cut: { ref: file.ref, ...size, at: { x: 0, y: 0, w: 0 }, behind: 3, pose: { pin: [0, 0, 0], full: [0, 0, 1] } } })), ['cut.at', 'cut.behind', 'cut.pose']);
  // A photograph is not a thing without its background, and a file of nobody is not a file.
  for (const ref of [photo.ref, 'public/cut/none.png']) assert.deepEqual(await fieldsOf(b.api.call('biz.photos.setLook', { ...look, cut: { ref, ...size } })), ['cut.ref']);
  await refusal(b.api.call('biz.photos.setLook', { ...look, photoId: 'none', zoom: 1 }), 'not_found');
});

test('the colour is that of the first photo until the owner chooses one', async () => {
  const b = await owner();
  const hue = async () => (await b.api.call('venues.get', { venueId: VENUE })).hue;
  const mine = async () => (await b.api.call('biz.venue.get', { venueId: VENUE })).hueChosen;
  await b.api.call('biz.venue.update', { venueId: VENUE, patch: { hue: null } });
  const { photos } = await b.api.call('venues.get', { venueId: VENUE });
  assert.ok(typeof photos[0]?.hue === 'number' && (await hue()) === photos[0].hue && !(await mine()));
  await b.api.call('biz.venue.update', { venueId: VENUE, patch: { hue: 300 } });
  assert.deepEqual([await hue(), await mine()], [300, true]);
  for (const wrong of [-1, 360, 1.5]) assert.deepEqual(await fieldsOf(b.api.call('biz.venue.update', { venueId: VENUE, patch: { hue: wrong } })), ['hue']);
});

test('visiting cards: only what the venue wrote, open first, drawn anew every day', async () => {
  const b = await owner();
  const { date, cards } = await b.api.call('venues.cards', { limit: 30 });
  assert.equal(date, '2027-03-05');
  assert.ok(cards.length >= 12 && cards.every(({ phone, email, links }) => phone || email || links.website));
  const closed = cards.findIndex(({ open }) => !open.open);
  assert.ok(closed < 0 || cards.slice(closed).every(({ open }) => !open.open), 'nobody open after somebody closed');
  // The same for a guest without an account, whatever the plan of a venue; and another order on another day.
  const ids = cards.map(({ id }) => id);
  await b.api.auth.signOut();
  assert.deepEqual((await b.api.call('venues.cards', { limit: 30 })).cards.map(({ id }) => id), ids);
  const first = new Map<string, number>();
  for (let day = 1; day <= 28; day++) {
    b.set(`2027-04-${String(day).padStart(2, '0')}`, '14:00');
    const top = (await b.api.call('venues.cards', { limit: 1 })).cards[0]!.id;
    first.set(top, (first.get(top) ?? 0) + 1);
  }
  assert.ok(first.size >= 7 && Math.max(...first.values()) <= 8, `one venue is first too often: ${JSON.stringify([...first])}`);
  assert.equal((await b.api.call('venues.cards')).cards.length, 12);
  assert.deepEqual(await fieldsOf(b.api.call('venues.cards', { limit: 31 })), ['limit']);
});

test('an e-mail is on the card only when the owner wants it, and a venue with no contact has no card', async () => {
  const b = await owner();
  const card = async () => (await b.api.call('venues.cards', { limit: 30 })).cards.find(({ id }) => id === VENUE);
  await b.api.call('biz.venue.update', { venueId: VENUE, patch: { email: 'stolik@example.com', emailPublic: false } });
  assert.equal((await card())?.email, null);
  const google = 'https://maps.app.goo.gl/abcd1234';
  await b.api.call('biz.venue.update', { venueId: VENUE, patch: { emailPublic: true, links: { googleProfile: google } } });
  const now = await card();
  assert.deepEqual([now?.email, now?.links.googleProfile, now?.updatedAt], ['stolik@example.com', google, new Date(b.now()).toISOString()]);
  assert.deepEqual(await fieldsOf(b.api.call('biz.venue.update', { venueId: VENUE, patch: { links: { googleProfile: 'https://example.com/me' } } })), ['links.googleProfile']);
  await b.api.call('biz.venue.update', { venueId: VENUE, patch: { phone: null, emailPublic: false, links: { website: null, googleProfile: null } } });
  assert.equal(await card(), undefined);
});
