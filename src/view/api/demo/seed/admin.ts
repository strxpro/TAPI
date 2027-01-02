/** What waits for the admin: every matter has its own trouble, so the first day shows what the stack is for. */
import type { AuditEntry, Id, L10n, QueueKind, WeekHours } from '../../contract';
import { BOOKING, POINTS, PRICES, QUEUE_DUE_HOURS, TRIAL, fogCell } from '../../../config/business';
import type { AuditRow, BillingRow, PlanSpanRow, QueueRow, VenueRow } from '../schema';
import type { BaseRows } from '../store';
import { DAY, HOUR, addDays, instant, iso, weekdayOf } from '../time';
import { sampleMember, samplePerson } from './biz';
import { CHANGE, venueId, type Calendar } from './city';
import { usageSeed } from './told';
import { VENUES } from './venues';

const NOTHING: L10n = { pl: '', en: '', it: '' };
/** Nobody can have a number that starts with 000. */
const phoneOf = (n: number): string => `+48 000 000 ${n}`;

const OWNERS: Record<string, [key: string, name: string]> = {
  kromus: ['balbina', 'Balbina Rogalik'], knotek: ['remigiusz', 'Remigiusz Świeczka'], siorb: ['celina', 'Celina Chochla'], zarko: ['donat', 'Donat Wałek'],
  wieloryb: ['jonasz', 'Jonasz Zakładka'], mlask: ['fabian', 'Fabian Serwetka'], hortensja: ['hortensja', 'Hortensja Leżak'], lomot: ['bazyli', 'Bazyli Głośnik'], trzask: ['teodor', 'Teodor Walizka'],
};

/** What the venues had and paid until today; one of them did not stay. */
function spans({ now, today }: Calendar): PlanSpanRow[] {
  const paid = VENUES.flatMap((venue, n): PlanSpanRow[] => {
    if (venue.plan === 'base' || venue.key === 'zorzyk') return [];
    const from = instant(addDays(today, -150 + n * 9), '10:00');
    const span = { demo: true as const, venueId: venueId(venue.key), endedAt: null };
    return [
      { ...span, id: `ps-${venue.key}-trial`, plan: 'pro', by: 'trial', monthGrosze: 0, from: iso(from), until: iso(from + TRIAL.days * DAY) },
      {
        ...span, id: `ps-${venue.key}`, plan: venue.plan, by: 'paid', monthGrosze: venue.plan === 'vip' ? PRICES.vip.month : PRICES.founder.month,
        from: iso(from + TRIAL.days * DAY), until: iso(instant(addDays(today, 20 + n * 3), '12:00')),
      },
    ];
  });
  return [...paid, { id: 'ps-galgan', demo: true, venueId: venueId('galgan'), plan: 'pro', by: 'paid', monthGrosze: PRICES.pro.month, from: iso(now - 101 * DAY), until: iso(now - 70 * DAY), endedAt: null }];
}

interface Applicant { key: string; person: [string, string]; name: string; kind: VenueRow['kind']; address: string; lat: number; lng: number; phone: string | null; message: string; hours: number; week: WeekHours; code: string }
const daily = (open: string, close: string): WeekHours => {
  const day = [{ open, close }];
  return { 1: day, 2: day, 3: day, 4: day, 5: day, 6: day, 7: [] };
};
/** No proof, a copy of a venue that is here already, and something that is not a place for guests. */
const APPLICANTS: Applicant[] = [
  { key: 'ogorek', person: ['marian', 'Marian Ogórek'], name: 'Pod Ogórkiem', kind: 'restaurant', address: 'ul. Miodowa 191, Kraków', lat: 50.05302, lng: 19.94481, phone: null, message: 'Proszę dodać, to moje.', hours: 41, week: daily('12:00', '22:00'), code: 'GRKPDA22' },
  { key: 'cafe-zorzyk', person: ['iga', 'Iga Podmianka'], name: 'Cafe Zorzyk', kind: 'cafe', address: 'ul. Józefa 98, Kraków', lat: 50.05095, lng: 19.94657, phone: phoneOf(771), message: 'Tamto konto założył ktoś przede mną. Teraz ja tu rządzę.', hours: 26, week: daily('07:30', '19:00'), code: 'CAFEZRZ3' },
  { key: 'garaz', person: ['zdzislaw', 'Zdzisław Opona'], name: 'Garaż Zdzisława', kind: 'shop', address: 'ul. Zabłocie 199, garaż 14, Kraków', lat: 50.04871, lng: 19.96102, phone: phoneOf(772), message: 'Wymieniam opony po 18. Najpierw telefon, bo mogę być na rybach.', hours: 7, week: daily('18:00', '21:00'), code: 'GARAZ444' },
];

/** Somebody asks for a venue that stands on the map without an owner. */
const CLAIM = { venue: 'galgan', person: ['ludwika', 'Ludwika Wafel'], hours: 13, phone: phoneOf(773), message: 'Lody kręcę ja, babcia tylko pilnuje kolejki. Mogę oddzwonić z numeru z szyldu.' } as const;

function applicants({ now }: Calendar): VenueRow[] {
  return APPLICANTS.map((one) => ({
    id: venueId(one.key), demo: true, slug: one.key, name: one.name, kind: one.kind, tagline: NOTHING, about: NOTHING, address: one.address, district: null, lat: one.lat, lng: one.lng, timezone: 'Europe/Warsaw',
    phone: one.phone, links: { website: null, instagram: null, facebook: null, googleReview: null }, priceLevel: null, moods: [], photos: [], week: one.week, exceptions: [], closedOn: null, hidden: false,
    status: 'pending', inReview: true, statement: null, application: { phone: one.phone ?? phoneOf(770), message: one.message, document: null }, pendingChange: null, booking: { ...BOOKING.settings },
    plan: 'base', planBy: null, planUntil: null, monthGrosze: 0, trialUsedAt: null, remindedOf: null, founderUntil: null, createdAt: iso(now - (one.hours + 1) * HOUR), publicSince: null, removedAt: null,
  }));
}

export function adminSeed(calendar: Calendar): BaseRows {
  const { now, today } = calendar;
  const ago = (hours: number) => iso(now - hours * HOUR);
  const at = (daysAgo: number, time: string) => iso(instant(addDays(today, -daysAgo), time));
  const nameOf = (key: string) => VENUES.find((venue) => venue.key === key)?.name ?? '';
  const matter = (id: string, kind: QueueKind, refId: Id, hours: number, about: string | null = null): QueueRow => {
    const due = QUEUE_DUE_HOURS[kind];
    return { id: `q-${id}`, demo: true, kind, at: ago(hours), dueAt: due === null ? null : iso(now + (due - hours) * HOUR), refId, about, open: true, closedAt: null };
  };
  const bill = (key: string, plan: 'pro' | 'vip', period: 'month' | 'year', priceGrosze: number, hours: number): BillingRow => ({
    id: `bl-${key}`, demo: true, venueId: venueId(key), plan, period, priceGrosze, status: 'open', createdAt: ago(hours), reason: null,
    // Zeros pass the check of the last digit and belong to nobody.
    invoice: { company: `${nameOf(key)}, firma pokazowa`, nip: '0000000000', address: 'ul. Przykładowa 1, 00-000 Kraków', email: `${key}@example.com` },
  });
  const log = (id: number, when: string, actor: string, action: string, target: AuditEntry['target'], note: string | null = null): AuditRow => ({ id: `a-${id}`, demo: true, at: when, actor, action, target, note });
  const venueTarget = (key: string): AuditEntry['target'] => ({ type: 'venue', id: venueId(key), label: nameOf(key) });
  const mlask = VENUES.find(({ key }) => key === 'mlask');
  // On a Monday the sample venue may be closed, on the days before it is open.
  const gossip = [6, 7, 8].find((days) => weekdayOf(addDays(today, -days)) !== 1) ?? 6;

  return {
    usage: usageSeed(today),
    people: [
      ...Object.entries(OWNERS).map(([venue, [key, name]], n) => samplePerson(key, name, at(100 - n, '09:00'), venue === 'trzask' ? { deletion: { requestedAt: ago(52), dueAt: iso(now - 52 * HOUR + 30 * DAY) } } : {})),
      ...APPLICANTS.map(({ person: [key, name], hours }) => samplePerson(key, name, ago(hours + 2))),
      samplePerson(CLAIM.person[0], CLAIM.person[1], ago(CLAIM.hours + 2)),
      samplePerson('maurycy', 'Maurycy Pogłoska', at(31, '18:00')),
    ],
    members: [
      ...Object.entries(OWNERS).map(([venue, [key]], n) => sampleMember(venue, venueId(venue), `p-${key}`, 'owner', at(100 - n, '09:30'))),
      ...APPLICANTS.map(({ key, person: [who], hours }) => sampleMember(key, venueId(key), `p-${who}`, 'owner', ago(hours + 1), { decidedAt: null })),
      sampleMember('claim', venueId(CLAIM.venue), `p-${CLAIM.person[0]}`, 'owner', ago(CLAIM.hours), { access: 'waiting', decidedAt: null, application: { phone: CLAIM.phone, message: CLAIM.message, document: null } }),
    ],
    venues: applicants(calendar),
    menus: APPLICANTS.map(({ key }) => ({ id: venueId(key), demo: true, sections: [] })),
    stands: [
      ...APPLICANTS.map(({ key, code }) => ({ id: `stand-${key}`, demo: true as const, venueId: venueId(key), type: 'qr' as const, code, active: true, lastTapAt: null, orderId: null })),
      ...['HTNSJA22', 'HTNSJA33', 'HTNSJA44'].map((code, n) => ({ id: `stand-hortensja-${n + 2}`, demo: true as const, venueId: venueId('hortensja'), type: 'stand' as const, code, active: false, lastTapAt: null, orderId: 'so-hortensja' })),
    ],
    standOrders: [
      {
        id: 'so-hortensja', demo: true, venueId: venueId('hortensja'), status: 'accepted', quantity: 3, design: { color: 'black', caption: 'U Ciotki' }, delivery: 'handover',
        address: { name: nameOf('hortensja'), street: 'ul. Józefińska 91', postCode: '30-529', city: 'Kraków', phone: phoneOf(781) }, itemsGrosze: PRICES.stand.three, shippingGrosze: PRICES.stand.handover,
        paid: true, tracking: null, reason: null, createdAt: at(5, '12:00'), updatedAt: at(1, '14:20'),
      },
      {
        id: 'so-lomot', demo: true, venueId: venueId('lomot'), status: 'delivered', quantity: 1, design: { color: 'black', caption: nameOf('lomot') }, delivery: 'courier',
        address: { name: nameOf('lomot'), street: 'ul. Floriańska 97', postCode: '31-019', city: 'Kraków', phone: phoneOf(782) }, itemsGrosze: PRICES.stand.one, shippingGrosze: PRICES.stand.courier,
        paid: true, tracking: 'POKAZ-0001', reason: null, createdAt: at(40, '12:00'), updatedAt: at(33, '15:00'),
      },
      {
        id: 'so-siorb', demo: true, venueId: venueId('siorb'), kind: 'stickers', status: 'requested', quantity: 30, design: { color: 'white', caption: nameOf('siorb') }, delivery: 'handover',
        address: { name: nameOf('siorb'), street: 'ul. Starowiślna 199', postCode: '31-038', city: 'Kraków', phone: phoneOf(783) }, itemsGrosze: 3 * PRICES.stickers.ten.pro, shippingGrosze: 0,
        paid: false, tracking: null, reason: null, createdAt: ago(3), updatedAt: ago(3),
      },
    ],
    taps: mlask ? [{
      id: 't-p-maurycy-0', demo: true, personId: 'p-maurycy', venueId: venueId('mlask'), at: at(gossip, '19:05'), test: false, earned: POINTS.visit + POINTS.firstVisit,
      parts: [{ reason: 'visit', points: POINTS.visit }, { reason: 'first_visit', points: POINTS.firstVisit }], visitNo: 1, cell: fogCell(mlask.lat, mlask.lng), cellIsNew: true, levelUp: false,
    }] : [],
    reviews: [{
      id: 'rv-plotka', demo: true, venueId: venueId('mlask'), personId: 'p-maurycy', stars: 1, text: 'Nie jadłem, ale szwagier znajomego mówił, że tu podają gołębie.', visitedOn: addDays(today, -gossip),
      at: at(gossip - 2, '11:30'), reply: null,
    }],
    reports: [
      { id: 'rp-plotka-1', demo: true, target: 'review', targetId: 'rv-plotka', reason: 'fake', message: 'Tego pana nikt u nas nie obsługiwał, a gołębie mają się dobrze.', personId: 'p-fabian', email: null, at: ago(20) },
      { id: 'rp-plotka-2', demo: true, target: 'review', targetId: 'rv-plotka', reason: 'fake', message: 'Brzmi jak plotka z tramwaju.', personId: 'p-eulalia', email: null, at: ago(11) },
      { id: 'rp-proba', demo: true, target: 'story', targetId: 's-lomot-4', reason: 'privacy', message: 'To ja stoję tyłem przy scenie. Nikt mnie nie pytał o zgodę.', personId: 'p-hortek', email: 'hortek@example.com', at: iso(now - 25 * 60_000) },
      { id: 'rp-glos', demo: true, target: 'room_message', targetId: 't-zosia-1', reason: 'privacy', message: 'To ja gram za ścianą. Ćwiczę, a nie występuję.', personId: 'p-eulalia', email: null, at: ago(6) },
      { id: 'rp-grupa', demo: true, target: 'group', targetId: 'gr-wloski', reason: 'spam', message: 'Miał być włoski, a jest sama pizza.', personId: 'p-fabian', email: null, at: ago(9) },
    ],
    billing: [bill('ulep', 'pro', 'month', PRICES.founder.month, 18), bill('kromus', 'pro', 'year', PRICES.pro.year, 30), bill('lomot', 'vip', 'month', PRICES.vip.month, 4)],
    planSpans: spans(calendar),
    queue: [
      ...APPLICANTS.map(({ key, hours }) => matter(key, 'venue', venueId(key), hours)),
      matter('plotka', 'report', 'rp-plotka-1', 20, 'review:rv-plotka'), matter('proba', 'report', 'rp-proba', 25 / 60, 'story:s-lomot-4'),
      matter('glos', 'report', 'rp-glos', 6, 'room_message:t-zosia-1'), matter('grupa', 'report', 'rp-grupa', 9, 'group:gr-wloski'), matter('naklejki', 'stand_order', 'so-siorb', 3),
      matter('stojak-zorzyk', 'stand_order', 'so-zorzyk', 19), matter('stojak-hortensja', 'stand_order', 'so-hortensja', 22),
      matter('plan-ulep', 'billing', 'bl-ulep', 18), matter('plan-kromus', 'billing', 'bl-kromus', 30), matter('plan-lomot', 'billing', 'bl-lomot', 4),
      matter('prosba', 'venue_claim', 'mb-claim', CLAIM.hours), matter('zmiana', 'venue_change', venueId(CHANGE.venue), CHANGE.hours),
      matter('konto', 'account_deletion', 'p-teodor', 52),
    ],
    wishes: ([['city', 'Wisła', 3], ['city', 'Zakopane', 2], ['language', 'uk', 3], ['language', 'de', 1]] as const).flatMap(([kind, value, people]) =>
      ['p-fabian', 'p-eulalia', 'p-hortek'].slice(0, people).map((personId, n) => ({ id: `ws-${value}-${n}`, demo: true as const, personId, kind, value, at: at(n + 2, '18:20') }))),
    audit: [
      log(1, at(52, '10:04'), 'Zespół TAPI', 'admin.queue.decide', venueTarget('ulep')),
      log(2, at(40, '12:40'), 'Zespół TAPI', 'admin.stands.update', { type: 'stand_order', id: 'so-lomot', label: nameOf('lomot') }, 'accepted'),
      log(3, at(38, '09:15'), 'Zespół TAPI', 'admin.stands.update', { type: 'stand_order', id: 'so-lomot', label: nameOf('lomot') }, 'shipped'),
      log(4, at(30, '10:00'), 'Zespół TAPI', 'admin.venues.setPlan', venueTarget('lomot'), 'VIP. Opłacona faktura.'),
      log(5, at(12, '13:20'), 'Zespół TAPI', 'admin.events.save', { type: 'event', id: 'e-targ', label: 'Targ sąsiedzki' }),
      log(6, at(5, '12:30'), 'Zespół TAPI', 'admin.queue.decide', { type: 'stand_order', id: 'so-hortensja', label: nameOf('hortensja') }),
      log(7, at(1, '14:20'), 'Zespół TAPI', 'admin.stands.update', { type: 'stand_order', id: 'so-hortensja', label: nameOf('hortensja') }, 'Przelew dotarł.'),
    ],
  };
}
