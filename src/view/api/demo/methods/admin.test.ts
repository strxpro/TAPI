/** The admin side: every matter of the stack, the seconds to undo, and what the other side hears. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { GOAL, LIMITS, POINTS, PRICES, TERMS } from '../../../config/business';
import { METHODS, type Audience, type MethodName, type QueueItem, type QueueKind } from '../../contract';
import { bench, refusal, type Bench } from '../testing';
import { DAY, HOUR, addDays, instant, iso } from '../time';
import { maskEmail, maskName } from './admin.shared';
import { outOfQuiet } from './admin.city';

const l10n = (pl: string) => ({ pl, en: pl, it: pl });
const matters = async (b: Bench, kind?: QueueKind): Promise<QueueItem[]> => (await b.api.call('admin.queue.list', { ...(kind ? { kinds: [kind] } : {}), limit: 50 })).items;
const matter = async (b: Bench, id: string): Promise<QueueItem | undefined> => (await matters(b)).find((item) => item.id === id);
const inbox = async (b: Bench): Promise<string[]> => (await b.api.call('inbox.list')).items.map(({ kind }) => kind);
const isPublic = async (b: Bench, venueId: string): Promise<boolean> => (await b.api.call('venues.list', { limit: 50 })).items.some(({ id }) => id === venueId);
const UNDO = LIMITS.undoSeconds * 1_000;

test('masks show enough to recognise and too little to misuse', () => {
  assert.deepEqual([maskName('Kasia Zając'), maskName('Łukasz'), maskName('')], ['K••••• Z.', 'Ł•••••', '']);
  assert.equal(maskEmail('kasia@gmail.com'), 'k•••@g•••.com');
});

test('the stack holds every kind of trouble, the most urgent first', async () => {
  const b = await bench();
  await b.enter('Ania');
  const { items, counts } = await b.api.call('admin.queue.list', { limit: 50 });
  assert.deepEqual(counts, { venue: 3, venue_claim: 1, venue_change: 1, report: 4, stand_order: 3, billing: 3, account_deletion: 1 });
  const due = items.map(({ dueAt }) => dueAt ?? '9999');
  assert.deepEqual(due, [...due].sort());
  const gossip = items.find((item) => item.id === 'q-plotka');
  assert.ok(gossip?.kind === 'report' && gossip.report.count === 2 && gossip.report.venue?.id === 'v-mlask');
  assert.equal(JSON.stringify(items.find(({ kind }) => kind === 'account_deletion')).includes('Teodor'), false);
});

describe('a new venue', () => {
  async function apply(b: Bench): Promise<string> {
    await b.enter('Ania');
    await b.enter('Bartek');
    const venue = await b.api.call('biz.venues.create', { name: 'Kubek i Spodek', kind: 'cafe', address: 'ul. Próbna 1, Kraków', lat: 50.07, lng: 19.92, phone: '+48 600 100 200' });
    const day = [{ open: '08:00', close: '22:00' }];
    await b.api.call('biz.hours.save', { venueId: venue.id, week: { 1: day, 2: day, 3: day, 4: day, 5: day, 6: day, 7: day }, exceptions: [] });
    await b.api.call('biz.venues.submit', { termsVersion: TERMS.biz, venueId: venue.id, phone: '+48 600 100 200', message: 'To mój lokal, jestem na miejscu codziennie.' });
    assert.equal(await isPublic(b, venue.id), false);
    return venue.id;
  }
  const waiting = async (b: Bench, id: string): Promise<QueueItem> => {
    const item = (await matters(b, 'venue')).find((one) => one.kind === 'venue' && one.venue.id === id);
    assert.ok(item);
    return item;
  };

  test('is checked, public at once, and the owner hears about it after the seconds to undo', async () => {
    const b = await bench();
    const id = await apply(b);
    await b.enter('Ania');
    assert.ok((await inbox(b)).includes('admin_queue_new'));
    await b.api.call('admin.queue.decide', { itemId: (await waiting(b, id)).id, approve: true });
    assert.equal(await isPublic(b, id), true);
    await b.enter('Bartek');
    assert.equal((await inbox(b)).includes('biz_venue_verified'), false);
    b.pass(UNDO);
    assert.ok((await inbox(b)).includes('biz_venue_verified'));
    b.pass(DAY);
    assert.equal((await inbox(b)).filter((kind) => kind === 'biz_venue_verified').length, 1);
  });

  test('a slip of the finger is taken back without a trace for the owner', async () => {
    const b = await bench();
    const id = await apply(b);
    await b.enter('Ania');
    const item = await waiting(b, id);
    const { decisionId } = await b.api.call('admin.queue.decide', { itemId: item.id, approve: true });
    assert.deepEqual(await refusal(b.api.call('admin.queue.decide', { itemId: item.id, approve: true }), 'conflict').then(({ reason }) => reason), 'changed');
    b.pass(UNDO - 1);
    await b.api.call('admin.queue.undo', { decisionId });
    assert.equal(await isPublic(b, id), false);
    assert.deepEqual(await waiting(b, id), item);
    b.pass(DAY);
    await b.enter('Bartek');
    assert.equal((await inbox(b)).includes('biz_venue_verified'), false);
    await b.enter('Ania');
    const second = await b.api.call('admin.queue.decide', { itemId: item.id, approve: true });
    b.pass(UNDO);
    assert.equal((await refusal(b.api.call('admin.queue.undo', { decisionId: second.decisionId }), 'conflict')).reason, 'too_late');
  });

  test('a refusal needs a reason in words, and the owner reads both', async () => {
    const b = await bench();
    const id = await apply(b);
    await b.enter('Ania');
    const item = await waiting(b, id);
    assert.deepEqual(Object.keys((await refusal(b.api.call('admin.queue.decide', { itemId: item.id, approve: false }), 'invalid')).fields).sort(), ['reason', 'text']);
    await b.api.call('admin.queue.decide', { itemId: item.id, approve: false, reason: 'no_proof', text: 'Dodaj zdjęcie szyldu.' });
    b.pass(UNDO);
    await b.enter('Bartek');
    const venue = await b.api.call('biz.venue.get', { venueId: id });
    assert.deepEqual([venue.status, venue.statement?.reason, venue.statement?.text], ['rejected', 'no_proof', 'Dodaj zdjęcie szyldu.']);
    assert.ok((await inbox(b)).includes('biz_venue_rejected'));
    await b.api.call('biz.venues.submit', { termsVersion: TERMS.biz, venueId: id, phone: '+48 600 100 200', message: 'Szyld już jest.' });
  });
});

test('a reported review disappears, comes back with undo, and stays when the report is wrong', async () => {
  const b = await bench();
  await b.enter('Ania');
  const seen = async () => (await b.api.call('reviews.list', { venueId: 'v-mlask' })).items.some(({ id }) => id === 'rv-plotka');
  assert.equal(await seen(), true);
  const { decisionId } = await b.api.call('admin.queue.decide', { itemId: 'q-plotka', approve: true, reason: 'fake', text: 'Opinia bez wizyty.' });
  assert.equal(await seen(), false);
  await b.api.call('admin.queue.undo', { decisionId });
  assert.equal(await seen(), true);
  await b.api.call('admin.queue.decide', { itemId: 'q-plotka', approve: false, reason: 'other', text: 'Zostaje.' });
  assert.equal(await seen(), true);
});

test('a reported recording can be played by the one who decides, and only as long as the matter is open', async () => {
  const b = await bench();
  await b.enter('Ania');
  const [voice, group] = ['q-glos', 'q-grupa'].map((id) => matters(b, 'report').then((all) => all.find((item) => item.id === id)));
  const heard = await voice;
  assert.ok(heard?.kind === 'report' && heard.report.voice && heard.report.voice.seconds > 0 && heard.report.voice.wave.length > 0);
  const crew = await group;
  assert.ok(crew?.kind === 'report' && crew.report.social === 'group' && crew.report.voice === null);
});

test('the plan of every place on the list, and only those that end within a week', async () => {
  const b = await bench();
  await b.enter('Ania');
  const { items } = await b.api.call('admin.venues.list', { limit: 100 });
  assert.ok(items.every(({ plan, planBy, planUntil, planRenew }) => (plan === 'base' ? planBy === 'free' && planUntil === null : typeof planUntil === 'string') && typeof planRenew === 'boolean'));
  const paid = items.find(({ plan, planBy }) => plan === 'pro' && planBy === 'paid');
  assert.ok(paid);
  const soon = new Date(b.now() + 5 * 86_400_000).toISOString();
  const ending = async () => (await b.api.call('admin.venues.list', { ending: true, limit: 100 })).items;
  assert.ok(!(await ending()).some(({ id }) => id === paid.id));
  await b.api.call('admin.venues.setPlan', { venueId: paid.id, plan: 'vip', until: soon, monthGrosze: 19_900, note: '' });
  const now = await ending();
  assert.equal(now.find(({ id }) => id === paid.id)?.plan, 'vip');
  assert.deepEqual(now.map(({ planUntil }) => planUntil), now.map(({ planUntil }) => planUntil).sort());
  const { since, until } = (await b.api.call('admin.venues.get', { venueId: paid.id })).plan;
  assert.ok(since && until && since < until);
});

test('the list of real places: the longest unchecked first, and one tap says that it was checked today', async () => {
  const b = await bench();
  await b.enter('Ania');
  const list = async () => (await b.api.call('admin.venues.list', { listed: true, limit: 100 })).items;
  const all = await list();
  assert.ok(all.length > 5 && all.every(({ listed, checkedOn, town }) => listed && checkedOn && town));
  const days = all.map(({ checkedOn }) => checkedOn ?? '');
  assert.deepEqual(days, [...days].sort());
  const [first] = all;
  await b.api.call('admin.venues.checked', { venueId: first?.id ?? '' });
  const after = (await list()).find(({ id }) => id === first?.id);
  assert.ok((after?.checkedOn ?? '') > (first?.checkedOn ?? ''));
  await refusal(b.api.call('admin.venues.checked', { venueId: 'v-mlask' }), 'not_found');
});

test('a stand goes one step at a time and starts working when it is sent', async () => {
  const b = await bench();
  await b.enter('Ania');
  const orders = async () => (await b.api.call('biz.stands.list', { venueId: 'v-zorzyk' }));
  await b.api.call('admin.queue.decide', { itemId: 'q-stojak-zorzyk', approve: true });
  const order = (await b.api.call('admin.stands.list', { status: 'accepted' })).items.find(({ id }) => id === 'so-zorzyk');
  assert.equal(order?.codes.length, 1);
  const made = async () => (await orders()).stands.find(({ code }) => code === order?.codes[0]);
  assert.equal((await made())?.active, false);
  assert.deepEqual(await refusal(b.api.call('admin.stands.update', { orderId: 'so-zorzyk', status: 'delivered' }), 'not_allowed'), { reason: 'state' });
  b.pass(UNDO);
  assert.equal(await matter(b, 'q-stojak-zorzyk'), undefined);
  await b.api.call('admin.stands.update', { orderId: 'so-zorzyk', paid: true });
  assert.ok((await matters(b, 'stand_order')).some((item) => item.kind === 'stand_order' && item.order.id === 'so-zorzyk'));
  await b.api.call('admin.stands.update', { orderId: 'so-zorzyk', status: 'shipped', tracking: 'X1' });
  assert.equal((await made())?.active, true);
  assert.equal((await matters(b, 'stand_order')).some((item) => item.kind === 'stand_order' && item.order.id === 'so-zorzyk'), false);
  assert.ok((await inbox(b)).includes('biz_stand_shipped'));
});

test('the way to reach a person is masked in the stack; showing it is written down', async () => {
  const b = await bench();
  await b.enter('Ania');
  const list = JSON.stringify((await b.api.call('admin.queue.list', { limit: 50 })).items);
  for (const clear of ['hortek@example.com', 'ulep@example.com', '000 000 781', '000 000 773']) assert.equal(list.includes(clear), false, clear);
  const show = (itemId: string) => b.api.call('admin.queue.reveal', { itemId });
  assert.deepEqual(await show('q-proba'), { name: null, phone: null, emails: ['hortek@example.com'] });
  assert.deepEqual(await show('q-prosba'), { name: null, phone: '+48 000 000 773', emails: [] });
  assert.deepEqual(await show('q-stojak-hortensja'), { name: 'Podwórko u Ciotki Hortensji', phone: '+48 000 000 781', emails: [] });
  assert.deepEqual((await show('q-plan-ulep')).emails, ['ulep@example.com']);
  const seen = (await b.api.call('admin.audit.list', {})).items.slice(0, 4);
  assert.ok(seen.every(({ action }) => action === 'admin.queue.reveal'));
  assert.equal(JSON.stringify(seen).includes('hortek'), false);
  await refusal(show('q-nie-ma'), 'not_found');
  await b.enter('Bartek');
  await refusal(show('q-proba'), 'not_allowed');
});

test('the sample claim and the sample change of details can be decided', async () => {
  const b = await bench();
  await b.enter('Ania');
  await b.api.call('admin.queue.decide', { itemId: 'q-prosba', approve: true });
  assert.equal((await b.api.call('admin.venues.get', { venueId: 'v-galgan' })).owners.length, 1);
  assert.equal((await b.api.call('venues.get', { venueId: 'v-trzask' })).name, 'Trzask');
  await b.api.call('admin.queue.decide', { itemId: 'q-zmiana', approve: true });
  assert.equal((await b.api.call('venues.get', { venueId: 'v-trzask' })).name, 'Trzask i Szum');
});

test('trials, free venues and phones of quiet venues come with the business', async () => {
  const b = await bench();
  await b.enter('Ania');
  const { venues, trials, quietVenues } = await b.api.call('admin.business.get');
  assert.equal(venues.free, venues.public - venues.paying - venues.trial);
  assert.equal(trials.length, venues.trial);
  for (const { id, until, phone } of trials) {
    const { plan, venue } = await b.api.call('admin.venues.get', { venueId: id });
    assert.deepEqual([until, phone], [plan.until, venue.phone]);
  }
  assert.ok(quietVenues.length > 0 && quietVenues.every(({ phone }) => phone?.startsWith('+48')));
});

test('a plan request turns into a paid month, and the income counts it', async () => {
  const b = await bench();
  await b.enter('Ania');
  const before = await b.api.call('admin.business.get');
  assert.deepEqual(before.goal, GOAL);
  assert.equal(before.months.length, 12);
  assert.equal(before.months.at(-1)?.mrrGrosze, before.mrrGrosze);
  assert.equal(before.months.at(-1)?.paying, before.venues.paying);
  assert.ok(before.months.some(({ left }) => left === 1));
  await b.api.call('admin.queue.decide', { itemId: 'q-plan-ulep', approve: true });
  const after = await b.api.call('admin.business.get');
  assert.equal(after.mrrGrosze, before.mrrGrosze + PRICES.founder.month);
  assert.equal(after.venues.founderPlaces, before.venues.founderPlaces - 1);
  assert.equal(after.months.at(-1)?.mrrGrosze, after.mrrGrosze);
  assert.equal((await b.api.call('admin.venues.get', { venueId: 'v-ulep' })).venue.plan, 'pro');
});

test('an accepted deletion waits for the undo and then erases the person', async () => {
  const b = await bench();
  await b.enter('Ania');
  assert.deepEqual(await refusal(b.api.call('admin.queue.decide', { itemId: 'q-konto', approve: false, reason: 'other', text: 'Nie.' }), 'not_allowed'), { reason: 'state' });
  await b.api.call('admin.queue.decide', { itemId: 'q-konto', approve: true });
  await b.api.call('admin.people.get', { personId: 'p-teodor' });
  b.pass(UNDO);
  await refusal(b.api.call('admin.people.get', { personId: 'p-teodor' }), 'not_found');
  assert.equal([...b.storage.values()].join('').includes('teodor@example.com'), false);
});

describe('venues and people', () => {
  test('a suspended venue vanishes, appeals and returns', async () => {
    const b = await bench();
    await b.enter('Ania');
    await b.api.call('admin.venues.suspend', { venueId: 'v-zorzyk', reason: 'wrong_data', text: 'Zły adres.' });
    assert.equal(await isPublic(b, 'v-zorzyk'), false);
    await b.api.call('biz.venues.submit', { termsVersion: TERMS.biz, venueId: 'v-zorzyk', phone: '+48 600 100 200', message: 'Adres poprawiony.' });
    await b.api.call('admin.venues.restore', { venueId: 'v-zorzyk' });
    assert.equal(await isPublic(b, 'v-zorzyk'), true);
    assert.equal((await matters(b, 'venue')).length, 3);
    const kinds = await inbox(b);
    assert.ok(kinds.includes('biz_venue_suspended') && kinds.includes('biz_venue_restored'));
    assert.ok((await b.api.call('admin.audit.list', { targetId: 'v-zorzyk' })).items.length >= 3);
  });

  test('a person: masked, revealed with a reason, blocked, never the last admin', async () => {
    const b = await bench();
    const me = await b.enter('Ania');
    const guest = await b.enter('Bartek');
    await b.enter('Ania');
    const person = await b.api.call('admin.people.get', { personId: guest });
    assert.equal(JSON.stringify(person).includes('bartek@'), false);
    await refusal(b.api.call('admin.people.reveal', { personId: guest, reason: '' }), 'invalid');
    assert.equal((await b.api.call('admin.people.reveal', { personId: guest, reason: 'Pytał o konto' })).email, 'bartek@example.com');
    assert.equal((await b.api.call('admin.audit.list', { targetId: guest })).items[0]?.action, 'admin.people.reveal');
    const have = person.balance;
    assert.deepEqual(await refusal(b.api.call('admin.people.adjustPoints', { personId: guest, points: -have - POINTS.visit, reason: 'Za dużo' }), 'no_points'), { need: have + POINTS.visit, have });
    assert.equal((await refusal(b.api.call('admin.people.setAdmin', { personId: me, isAdmin: false }), 'conflict')).reason, 'last_one');
    assert.deepEqual(await refusal(b.api.call('admin.people.block', { personId: me, reason: 'spam', text: 'x' }), 'not_allowed'), { reason: 'role' });
    await b.api.call('admin.people.block', { personId: guest, reason: 'spam', text: 'Wysyła to samo.' });
    await b.enter('Bartek');
    assert.deepEqual(await refusal(b.api.call('points.get'), 'not_allowed'), { reason: 'blocked' });
  });
});

describe('messages to guests', () => {
  test('never at night', () => {
    const at = (time: string) => iso(outOfQuiet(instant('2027-03-05', time)));
    assert.deepEqual([at('08:59'), at('09:00'), at('20:59'), at('21:00')], [iso(instant('2027-03-05', '09:00')), iso(instant('2027-03-05', '09:00')), iso(instant('2027-03-05', '20:59')), iso(instant('2027-03-06', '09:00'))]);
  });

  test('only with consent, twice a week, without alcohol, opened when read', async () => {
    const b = await bench('2027-03-05', '12:00');
    await b.enter('Ania');
    const send = (title: string, more = {}) => b.api.call('admin.broadcast.send', { title: l10n(title), body: l10n('Zajrzyj dziś do miasta.'), link: { to: 'city' }, audience: {}, ...more });
    // Seven people of the sample said yes, each with their own language and likes: the filters have something to count.
    const count = async (audience: Audience) => (await b.api.call('admin.broadcast.estimate', { audience })).people;
    assert.deepEqual([await count({}), await count({ locales: ['it'] }), await count({ interests: ['coffee'] }), await count({ visitedVenueId: 'v-zarko' })], [7, 1, 3, 2]);
    await b.enter('Bartek');
    await b.api.call('profile.setOffersConsent', { granted: true });
    await b.enter('Ania');
    assert.equal(await count({}), 8);
    await refusal(send('Piwo za złotówkę'), 'alcohol');
    const sent = await send('Weekend blisko');
    assert.deepEqual([sent.status, sent.people, sent.opened], ['sent', 8, 0]);
    const later = await send('Za dwa dni', { sendAt: iso(b.now() + 2 * DAY + 11 * HOUR) });
    assert.deepEqual([later.status, later.sendAt], ['scheduled', iso(instant('2027-03-08', '09:00'))]);
    assert.equal((await refusal(send('Trzecia'), 'limit')).what, 'broadcasts');
    await b.api.call('admin.broadcast.cancel', { broadcastId: later.id });
    await b.enter('Bartek');
    const mail = (await b.api.call('inbox.list')).items.find(({ kind }) => kind === 'broadcast');
    assert.ok(mail);
    await b.api.call('inbox.markRead', { ids: [mail.id] });
    await b.enter('Ania');
    assert.equal((await b.api.call('admin.broadcast.list')).items.find(({ id }) => id === sent.id)?.opened, 1);
  });
});

test('nobody but the admin gets in, and the admin does not stand at somebody else’s counter', async () => {
  const b = await bench();
  await b.enter('Ania');
  assert.deepEqual(await refusal(b.api.call('biz.redeem.preview', { venueId: 'v-siorb', code: 'AAAAAA' }), 'not_allowed'), { reason: 'role' });
  await b.api.call('biz.venue.update', { venueId: 'v-siorb', patch: { phone: '+48 600 100 200' } });
  assert.equal((await b.api.call('admin.audit.list', { targetId: 'v-siorb' })).items[0]?.action, 'biz.venue.update');
  await b.enter('Bartek');
  for (const method of Object.keys(METHODS) as MethodName[]) {
    if (METHODS[method].auth !== 'admin') continue;
    assert.deepEqual(await refusal(b.api.call(method, {} as never), 'not_allowed'), { reason: 'role' }, method);
  }
});

test('events and places of the city, switches, the goal', async () => {
  const b = await bench();
  await b.enter('Ania');
  const event = await b.api.call('admin.events.save', {
    event: {
      title: l10n('Puszczanie latawców'), about: l10n(''), kind: 'other', startsAt: iso(instant(addDays('2027-03-05', 2), '12:00')), endsAt: iso(instant(addDays('2027-03-05', 2), '15:00')), priceGrosze: 0, ticketUrl: null,
      place: { name: 'Błonia', address: 'Błonia, Kraków', lat: 50.06, lng: 19.91 },
    },
  });
  await b.api.auth.signOut();
  assert.ok((await b.api.call('events.list', { limit: 50 })).items.some(({ id }) => id === event.id));
  await b.enter('Ania');
  await b.api.call('admin.events.cancel', { eventId: event.id });
  const [spot] = await b.api.call('admin.spots.list');
  assert.ok(spot);
  const { id, cover: _cover, ...rest } = spot;
  assert.equal((await b.api.call('admin.spots.save', { spotId: id, spot: { ...rest, stayMin: 25 } })).stayMin, 25);
  await b.api.call('admin.spots.remove', { spotId: id });
  assert.equal((await b.api.call('admin.spots.list')).some((one) => one.id === id), false);
  assert.equal((await b.api.call('admin.business.setGoal', { mrrGrosze: 300_000, payingVenues: 30 })).goal.payingVenues, 30);
  const flags = await b.api.call('admin.flags.set', { key: 'biz_signup', on: false });
  assert.equal(flags.find(({ key }) => key === 'biz_signup')?.on, false);
  await b.enter('Bartek');
  assert.deepEqual(await refusal(b.api.call('biz.venues.create', { name: 'Nowy', kind: 'cafe', address: 'ul. Próbna 2', lat: 50.07, lng: 19.92 } as never), 'not_allowed'), { reason: 'off' });
});

test('two people ask for one venue: one gets it, the other hears no, and a new address waits for a check', async () => {
  const b = await bench();
  await b.enter('Ania');
  const ask = async (name: string) => {
    await b.enter(name);
    await b.api.call('biz.venues.claim', { venueId: 'v-galgan', termsVersion: TERMS.biz, phone: '+48 600 100 200', message: 'Jestem właścicielem.' });
  };
  await ask('Bartek');
  b.pass(HOUR);
  await ask('Celina');
  await b.enter('Ania');
  const about = async (kind: 'venue_claim' | 'venue_change') => (await matters(b, kind)).filter((one) => 'venue' in one && one.venue.id === 'v-galgan' && one.id !== 'q-prosba');
  const [first, second] = await about('venue_claim');
  assert.ok(first && second);
  await b.api.call('admin.queue.decide', { itemId: first.id, approve: true });
  assert.equal(await matter(b, second.id), undefined);
  assert.equal(await matter(b, 'q-prosba'), undefined);
  b.pass(UNDO);
  await b.enter('Celina');
  assert.ok((await inbox(b)).includes('biz_venue_rejected'));
  await b.enter('Bartek');
  assert.ok((await inbox(b)).includes('biz_venue_verified'));
  const venue = await b.api.call('biz.venue.update', { venueId: 'v-galgan', patch: { address: 'ul. Nowa 5, Kraków' } });
  assert.notEqual(venue.address, 'ul. Nowa 5, Kraków');
  await b.enter('Ania');
  const [change] = await about('venue_change');
  assert.ok(change);
  await b.api.call('admin.queue.decide', { itemId: change.id, approve: true });
  assert.equal((await b.api.call('venues.get', { venueId: 'v-galgan' })).address, 'ul. Nowa 5, Kraków');
  const until = iso(b.now() + 40 * DAY);
  const { plan } = await b.api.call('admin.venues.setPlan', { venueId: 'v-galgan', plan: 'vip', until, monthGrosze: PRICES.vip.month, note: 'Przelew' });
  assert.deepEqual([plan.plan, plan.until], ['vip', until]);
});
