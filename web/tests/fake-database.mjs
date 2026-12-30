/**
 * Stands in for Supabase, only for tests: the same addresses, answers of the shape the contract promises,
 * and a memory of what was written. Nothing here is ever shipped.
 */
import { createServer } from 'node:http';

const l = (pl, en = pl, it = pl) => ({ pl, en, it });
const range = [{ open: '00:00', close: '00:00' }];
const ref = { id: '11111111-1111-4111-8111-111111111111', slug: 'testowa', name: 'Kawiarnia "Pod </script> Dachem" & Syn', kind: 'cafe', cover: null };
const offer = {
  id: '22222222-2222-4222-8222-222222222222', venue: ref, title: l('Ciastko tańsze', 'Cheaper cake', 'Torta scontata'), terms: l('', '', ''),
  reward: { type: 'price', regularGrosze: 1800, priceGrosze: 1250, lowest30Grosze: 1500 }, photo: null, cost: 0, validTo: null,
  window: { days: [1, 2, 3, 4, 5], from: '12:00', to: '16:00' }, left: 3, my: { canClaim: false, why: 'sign_in' },
};
const card = {
  ...ref, tagline: l('Kawa i dach', 'Coffee and a roof', 'Caffè e un tetto'), address: 'ul. Długa 1, 31-146 Kraków', district: 'Kleparz', lat: 50.06, lng: 19.94, priceLevel: 2,
  moods: [], open: { open: true, closesAt: null, opensAt: null, why: 'hours' }, rating: { average: 4.5, count: 2 }, distanceM: null,
  offer: { id: offer.id, title: offer.title, cost: 0 }, stories: 'none', takesBookings: true, sponsored: true, saved: false, visits: 0,
};
const event = {
  id: '33333333-3333-4333-8333-333333333333', title: l('Koncert', 'Concert', 'Concerto'), kind: 'music', startsAt: '2027-03-05T18:00:00.000Z', endsAt: null, priceGrosze: 3000,
  venue: ref, place: { name: ref.name, address: card.address, lat: 50.06, lng: 19.94 }, distanceM: null, cover: null, cancelled: false, saved: false,
};
const venue = {
  ...card, about: l('Pierwszy akapit.\n\nDrugi akapit.'), phone: '+48 600 100 200', links: { website: 'https://example.com', instagram: null, facebook: null, googleReview: null },
  photos: [], timezone: 'Europe/Warsaw', week: { 1: [], 2: range, 3: range, 4: range, 5: range, 6: [{ open: '17:00', close: '03:00' }], 7: range },
  exceptions: [{ date: '2027-01-06', ranges: [], note: l('Trzech Króli') }], offers: [offer], events: [event], hasMenu: true,
  booking: { maxParty: 8, lastDate: '2027-02-28' }, preview: false, my: { lastVisitAt: null, nextTapAt: null, canReview: false, review: null },
};
const menu = [{ id: 'm', name: l('Kawa', 'Coffee', 'Caffè'), items: [
  { id: 'a', name: l('Flat white'), note: l('', '', ''), priceGrosze: 1400, discount: { regularGrosze: 1600, lowest30Grosze: 1500 }, allergens: ['milk'], diet: ['vegetarian'], photo: null, available: true, alcohol: false },
  { id: 'b', name: l('Ciasto dnia', 'Cake of the day', 'Torta del giorno'), note: l(''), priceGrosze: null, discount: null, allergens: null, diet: [], photo: null, available: false, alcohol: false },
] }];
const review = { id: '44444444-4444-4444-8444-444444444444', stars: 5, text: 'Dobra kawa.', author: 'Ola', visitedOn: '2026-12-12', at: '2026-12-13T10:00:00.000Z', mine: false, reply: { text: 'Dzięki.', at: '2026-12-14T10:00:00.000Z' } };

const fail = (message, details = {}) => ({ status: 400, body: { code: 'P0001', message, details: JSON.stringify(details), hint: null } });
const ok = (body) => ({ status: 200, body });

export function startFakeDatabase(port) {
  const log = [];
  const rpc = {
    api_venues_get: (p) => (p.slug === ref.slug || p.venueId === ref.id ? ok(venue) : p.slug === 'awaria' ? { status: 500, body: null } : fail('not_found')),
    api_venues_list: () => ok({ items: [card], cursor: null }),
    api_venues_menu: () => ok(menu),
    api_events_list: () => ok({ items: [event], cursor: null }),
    api_events_get: (p) => (p.eventId === event.id ? ok({ ...event, about: l('Opis'), ticketUrl: 'https://example.com/bilety' }) : fail('not_found')),
    api_reviews_list: () => ok({ items: [review], cursor: null }),
    api_tap_preview: (p) => (p.code === 'BR7K2XQM' ? ok({ venue: card, offer, points: 100, nextTapAt: null }) : p.code === 'WYLACZNY' ? fail('not_allowed', { reason: 'off' }) : p.code === 'LIMITLIM' ? fail('limit', { what: 'code_attempts', max: 10, retryAt: null }) : fail('not_found')),
    api_invites_preview: (p) =>
      p.code === 'EKPA2345'
        ? ok(p.kind === 'friend' ? { kind: 'friend', name: 'Ola', avatar: null } : p.kind === 'team' ? { kind: 'team', venue: ref, role: 'staff' } : { kind: 'room', host: 'Ola', room: 'Piątek', startsAt: event.startsAt, members: 3 })
        : fail(p.code === 'STARE234' ? 'expired' : 'not_found', { at: null }),
    api_talks_preview: (p) => (p.code === 'EKPA2345' ? ok({ host: 'Ola', name: 'Czwartkowi', sign: null, theme: 'peach', members: 4 }) : fail('not_found')),
    api_plans_get: (p) =>
      p.shareCode === 'plan-Jeden_1'
        ? ok({ id: 'p', name: 'Sobota', date: '2027-01-09', stops: 1, cover: null, shareCode: 'plan-Jeden_1', mine: false, author: 'Ola', draft: { request: {}, costGrosze: 5000, walkM: 1240, stops: [{ place: { type: 'venue', id: ref.id, name: l('Kawiarnia'), note: l(''), lat: 50, lng: 19, address: 'ul. Długa 1', cover: null }, arrive: '10:00', leave: '11:15', costGrosze: 5000, fromPreviousM: null }] } })
        : fail('not_found'),
    api_reports_create: (p) => (p.email === 'limit@example.com' ? fail('limit', { what: 'reports', max: 10, retryAt: null }) : ok({ ok: true })),
    api_account_delete: (_, token) => (token === 'token-owner' ? ok({ status: 'scheduled', dueAt: '2027-01-29T12:00:00.000Z' }) : token === 'token-guest' ? ok({ status: 'deleted' }) : fail('not_signed_in')),
  };
  const server = createServer(async (request, response) => {
    let text = '';
    for await (const part of request) text += part;
    const body = text ? JSON.parse(text) : {};
    const path = new URL(request.url, 'http://x').pathname;
    log.push({ path, body, key: request.headers.apikey });
    let answer = { status: 404, body: { message: 'no such function' } };
    const token = request.headers.authorization?.replace('Bearer ', '');
    if (path.startsWith('/rest/v1/rpc/')) answer = rpc[path.slice(13)]?.(body.p, token) ?? answer;
    if (path === '/auth/v1/otp') answer = body.email.startsWith('nikt') ? { status: 422, body: { code: 'otp_disabled' } } : body.email.startsWith('limit') ? { status: 429, body: {} } : ok({});
    if (path === '/auth/v1/verify') answer = body.token === '123456' ? ok({ access_token: body.email.startsWith('owner') ? 'token-owner' : 'token-guest' }) : { status: 403, body: { code: 'otp_expired' } };
    if (path === '/auth/v1/logout') answer = { status: 204, body: undefined };
    response.writeHead(answer.status, { 'Content-Type': 'application/json' });
    response.end(answer.body === undefined ? undefined : JSON.stringify(answer.body));
  });
  return new Promise((done) => server.listen(port, '127.0.0.1', () => done({ log, close: () => server.close() })));
}
