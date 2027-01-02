/**
 * Every number the business runs on, in one place. Change it here and nowhere else.
 *
 * `APP_CONFIG` at the bottom is the part the database must know as well: each of its keys is one row
 * of the table `app_config (key text primary key, value jsonb)`. The view may show these numbers,
 * the database decides by them. The rest of this file is for the view only.
 *
 * Money in grosze, VAT is not added (TAPI is VAT-exempt).
 */

import type {
  AgeBand,
  Allergen,
  AppLink,
  BookingSettings,
  CityId,
  CountryCode,
  Currency,
  DecisionReason,
  EventKind,
  GroupTopic,
  GoesWith,
  HeardFrom,
  InterestId,
  L10n,
  LatLng,
  Level,
  Locale,
  Mood,
  NotificationKind,
  NotifyTopic,
  Pace,
  PlanId,
  PlanLimits,
  PlanWho,
  QueueKind,
  ReactionKey,
  ReportReason,
  SpotKind,
  StickerKey,
  TalkEffect,
  TalkKind,
  TalkPollTopic,
  TalkSign,
  TalkTheme,
  UsageAct,
  UsageScreen,
  UsageStep,
  VenueKind,
  VenueRankKey,
  VenueTrait,
} from '../api/contract';

/* ═════════════════════════════════════════════════════════════════ prices ═══ */

export const PRICES = {
  pro: { month: 9_900, year: 99_000 },
  /** The first 30 paying venues: 79 zł a month for 12 months, then the usual price. */
  founder: { month: 7_900, months: 12, places: 30 },
  /** No yearly price yet. Sponsored places are always marked „Reklama”. */
  vip: { month: 19_900, year: null },
  stand: { one: 9_900, three: 24_900, courier: 1_900, handover: 0 },
  /**
   * TO BE CONFIRMED BY THE OWNER OF TAPI before the first order: the numbers of stickers and what a plan takes off
   * are copied from the first version of the app, nobody has compared them with a printing house yet.
   * Counted by `orderBill()` (config/orders.ts) and by the database, only for a paid plan: a trial is not a discount.
   */
  standOffPercent: { base: 0, pro: 50, vip: 70 } satisfies Record<PlanId, number>,
  stickers: {
    /** Ten more stickers. */
    ten: { base: 2_500, pro: 1_500, vip: 800 } satisfies Record<PlanId, number>,
    /** The first ten of an order for 0 zł. */
    firstTenFree: { base: true, pro: false, vip: true } satisfies Record<PlanId, boolean>,
    courier: { base: 3_000, pro: 0, vip: 0 } satisfies Record<PlanId, number>,
    handover: 0,
  },
  /** TAPI takes nothing from bookings. */
  bookingFeePercent: 0,
} as const;

/** 30 days of PRO, no card, once per venue. Afterwards the venue is on BASE by itself. */
export const TRIAL = { days: 30, plan: 'pro', remindDaysBefore: 5 } as const;

/**
 * What a plan includes. When a venue drops to a smaller plan nothing is deleted:
 * the newest things up to the limit stay, the rest is paused and hidden.
 */
export const PLANS: Record<PlanId, PlanLimits> = {
  base: { activeOffers: 1, liveStories: 0, upcomingEvents: 0, photos: 6, team: 2, bookings: false, resultsDays: 7, sponsored: false },
  pro: { activeOffers: 10, liveStories: 5, upcomingEvents: 20, photos: 20, team: 10, bookings: true, resultsDays: 90, sponsored: false },
  vip: { activeOffers: 20, liveStories: 10, upcomingEvents: 40, photos: 30, team: 20, bookings: true, resultsDays: 365, sponsored: true },
};

/**
 * A paid period is renewed with the next invoice. A new period starts where the old one ends.
 * The venue hears about the end this many days before, the admin sees it in „Biznes” earlier.
 */
export const RENEWAL = { remindDaysBefore: 5, adminDaysBefore: 10 } as const;

/** Break-even without a founder's salary is 22–25 paying venues, with one 78–87. */
export const GOAL = { mrrGrosze: 245_000, payingVenues: 25 } as const;

/* ═════════════════════════════════════════════════════ taps, points, levels ═══ */

export const TAP = {
  /** One tap with points per venue and guest. */
  againAfterHours: 20,
  /** Venues with points per guest in 20 hours. */
  maxPerDay: 8,
  /** The same tap sent again within this time returns the first result. */
  repeatMinutes: 2,
  /** When the guest gives the location: farther than this plus its accuracy (at most 200 m) is refused. */
  maxDistanceM: 300,
  maxAccuracyM: 200,
  /** Outside opening hours a tap works this long before and after. A venue without hours is not checked. */
  closedMarginMinutes: 60,
} as const;

/** Points come from taps and from the surprise of the day (`DAILY`), never from a review, here or in Google. They do not expire. */
export const POINTS = {
  visit: 50,
  /** On top of `visit`, once per venue. */
  firstVisit: 50,
  /** On top, for the first tap of a week from the second week in a row: 20 in the 2nd, 30 in the 3rd, 50 from the 5th on. */
  streakPerWeek: 10,
  streakMax: 50,
} as const;

/**
 * A day at work („Dziś”, „Zamknięte dziś”, the days in the results) starts at this hour, not at midnight:
 * at one in the morning a club still counts last night. An evening of friends ends at the same hour.
 * SQL: (at_utc at time zone tz - interval '5 hours')::date
 */
export const DAY_STARTS = '05:00';

/** By points ever earned from taps. Levels give a badge, never something venues pay for. */
export const LEVELS: readonly { level: Level; from: number; name: L10n }[] = [
  { level: 1, from: 0, name: { pl: 'Przechodzień', en: 'Passer-by', it: 'Passante' } },
  { level: 2, from: 300, name: { pl: 'Bywalec', en: 'Regular', it: 'Habitué' } },
  { level: 3, from: 1_000, name: { pl: 'Odkrywca', en: 'Explorer', it: 'Esploratore' } },
  { level: 4, from: 2_500, name: { pl: 'Przewodnik', en: 'Guide', it: 'Guida' } },
  { level: 5, from: 6_000, name: { pl: 'Legenda miasta', en: 'City legend', it: 'Leggenda della città' } },
];

/** Cells of about 278 × 287 m in Kraków, counted in whole millionths of a degree so both engines agree. */
export const FOG = { latStep: 2_500, lngStep: 4_000, clearRadiusM: 350 } as const;

/** SQL: floor(round(lat::numeric * 1000000) / 2500) || '_' || floor(round(lng::numeric * 1000000) / 4000) */
export const fogCell = (lat: number, lng: number): string =>
  `${Math.floor(Math.round(lat * 1e6) / FOG.latStep)}_${Math.floor(Math.round(lng * 1e6) / FOG.lngStep)}`;

/* ══════════════════════════════════════════════════════════ offers, coupons ═══ */

export const OFFER = {
  minCost: 0,
  maxCost: 2_000,
  costStep: 10,
  maxPercent: 50,
  maxStock: 1_000,
  /** Suggested price of a small reward: three first visits. */
  suggestedCost: 300,
  /** „Od której wizyty” and „grupa od ilu osób”: [least, most], and what stands there first. */
  visitsFrom: [2, 20],
  suggestedVisits: 3,
  crew: [2, 20],
  suggestedCrew: 4,
} as const;

/**
 * „Niespodzianka dnia”. Everybody gets something every day and never pays or risks anything for it.
 * A whole week without a break is worth about one first visit, so that walking into a place stays the way to points.
 */
export const DAILY = {
  /** One of these, each as likely. Without an account always one of these. */
  points: [5, 10, 10, 15],
  /** The seventh day in a row. */
  seventh: 40,
  days: 7,
  /** Of a hundred days: with a coupon of a venue (when one has put any in), and with a visit that counts twice. */
  offerShare: 25,
  doubleShare: 15,
  /** Pieces a day one offer may give: [least, most], and what stands there first. */
  perDay: [1, 50],
  suggestedPerDay: 5,
} as const;

export const COUPON = {
  /** `keep: 'short'`, and the least a coupon „do końca dnia” gets when the venue is about to close. */
  minutes: 15,
  /** `keep: 'week'`. */
  weekDays: 7,
  codeLength: 6,
  /** Coupons one guest can take in 24 hours. One `short` active at a time; longer ones wait beside it, one per offer. */
  perDay: 5,
  /** After TAK the coupon lives at least this much longer, once: time to hold the button. */
  confirmSeconds: 60,
  /** Wrong codes one staff member can try in 10 minutes. */
  wrongCodes: 30,
} as const;

/* ═════════════════════════════════════════════════════════════════ bookings ═══ */

export const BOOKING = {
  daysAhead: 60,
  /** Waiting or confirmed bookings one guest can have in the future. */
  perGuest: 3,
  /** An unanswered request runs out after this time, and at the start at the latest. */
  answerHours: 24,
  remindHours: 3,
  /** „Przyszli” can be marked this long before the start, and corrected until this hour the next day. */
  arriveEarlyMin: 60,
  correctUntil: '12:00',
  /** A request declined by mistake can still be confirmed for this long. */
  undoDeclineMin: 10,
  /** The guest's phone and the notes are erased this long after the booking. */
  keepContactDays: 30,
  /** `few` when at most this many seats are left after the party sits down. */
  fewSeats: 4,
  /** The last slot starts this long before closing. */
  lastSlotBeforeCloseMin: 60,
  /** What a venue starts with. */
  settings: {
    enabled: false, slotMin: 30, seats: 20, stayMin: 90, maxParty: 8, leadMin: 60, autoConfirmUpTo: 4, hours: null,
  } satisfies BookingSettings,
  bounds: { seats: [1, 500], stayMin: [30, 360], maxParty: [1, 30], leadMin: [0, 2_880] },
} as const;

/* ════════════════════════════════════════════════════════════════ day plans ═══ */

export const PLANNER = {
  stops: { slow: 3, normal: 4, fast: 5 } satisfies Record<Pace, number>,
  /**
   * Longer than `overMin` is a whole day: spread from morning till evening, with free time in between. The same goes for every
   * day of a trip. One day alone also gets one more stop for every `everyMin` above that.
   */
  longDay: { overMin: 480, everyMin: 120 },
  /** The longest day that is accepted, and the most days in one plan. */
  maxStops: 8,
  maxDays: 60,
  /** Lengths to pick with one tap. */
  quickDays: [1, 2, 3, 5, 7, 10, 14, 21, 30],
  /** Minutes at one place. */
  stay: { slow: 100, normal: 75, fast: 50 } satisfies Record<Pace, number>,
  /** The shortest and the longest stay a guest may choose by hand. */
  stayMin: 15,
  stayMax: 720,
  /** Presets for the question "when". */
  parts: {
    morning: { from: '09:00', to: '13:00' },
    afternoon: { from: '13:00', to: '18:00' },
    evening: { from: '18:00', to: '23:00' },
    day: { from: '10:00', to: '20:00' },
  },
  /** Estimated spending of one person by price level, used for the budget and always shown with „ok.”. */
  spendGrosze: { 1: 2_500, 2: 5_000, 3: 10_000 },
  /** The same where one pays in another currency, in its smallest coin. Not converted: what people there spend. */
  spendIn: { PLN: { 1: 2_500, 2: 5_000, 3: 10_000 }, EUR: { 1: 1_000, 2: 2_000, 3: 4_000 } } satisfies Record<Currency, Record<1 | 2 | 3, number>>,
  /**
   * What the sum on the knob changes, for one person and one day: „skromnie”, „wygodnie”, „na bogato”. Up to the first one,
   * free and cheap places go first and a price nobody knows waits at the end. At the second, and without a limit, money changes
   * nothing. From the third, a better dinner and a ticket go first. In between little by little. Nothing ever fills the sum up.
   */
  purse: { PLN: [5_000, 10_000, 25_000], EUR: [1_500, 3_500, 8_000] } satisfies Record<Currency, readonly [number, number, number]>,
  /**
   * The steps of the knob, for one person. A plan is laid for each step up to the asked sum (on a trip also for each of them every day,
   * up to `rich`) and the dearest stays: more money never gives a cheaper plan, and no limit is the highest step.
   */
  rungs: {
    PLN: [0, 2_000, 3_000, 4_000, 5_000, 6_000, 8_000, 10_000, 12_000, 15_000, 20_000, 30_000, 50_000, 100_000],
    EUR: [0, 500, 1_000, 1_500, 2_000, 3_000, 4_000, 5_000, 7_000, 10_000, 15_000, 20_000, 30_000],
  } satisfies Record<Currency, readonly number[]>,
  /** One of the steps: a day for this is worth more than one for a small sum, whenever something dearer is open and fits. Above it little changes. */
  rich: { PLN: 30_000, EUR: 10_000 } satisfies Record<Currency, number>,
  /** Each step is a whole plan to lay, so a trip longer than this takes every second step, twice as long every third. */
  stepDays: 21,
  /** Nobody leaves these without paying: with nothing left they are out, also when the price is not known. */
  sells: ['restaurant', 'cafe', 'sweets', 'bar', 'club'],
  /** Looking around is free: no money is kept back for these when their prices are not known. */
  browse: ['shop'],
  /** Something for the evening one remembers, also when the ticket is cheap. */
  tickets: ['event', 'culture', 'museum'],
  /** The best table is kept for the evening, when the day has one, and a café is not a dinner. */
  dinner: { kinds: ['restaurant'], from: '17:30' },
  /** Metres per minute on foot, after a straight line is stretched by 1.3 for streets. */
  walkMPerMin: 75,
  streetFactor: 1.3,
  /** Nobody is sent farther than this on foot. */
  maxHopM: 2_500,
  /**
   * By tram, bus or car, only in a plan of more than one day (or when the guest adds such a place): so many metres a minute
   * on the way stretched for streets, and minutes of waiting. `farM` from the centre is out of town: a plan of a few hours
   * goes there only when it starts there.
   */
  ride: { mPerMin: 300, waitMin: 10, maxM: 14_000, perDay: 3, farM: 3_500 },
  /** An hour on a bench before a concert is not a plan. */
  wait: { maxMin: 60 },
  /** Always open, but nobody walks around the Planty at four. */
  outdoors: { from: '06:00', to: '23:00' },
  /** Hours nobody has confirmed (`check: hours`): planned only when nearly every museum is open, never on a Monday. */
  unsure: { from: '10:00', to: '16:00', notOn: [1] },
  /**
   * What the company changes. `people` when nobody said how many, `moods` and `kinds` go up, `avoid` is out. A place with
   * booking switched on that does not take so many people is out for everybody.
   */
  who: {
    solo: { people: 1, moods: ['calm'], kinds: ['cafe', 'museum'], avoid: [], maxHopM: 2_500 },
    pair: { people: 2, moods: ['romantic'], kinds: ['view'], avoid: [], maxHopM: 2_500 },
    crew: { people: 4, moods: ['party', 'foodie'], kinds: [], avoid: [], maxHopM: 2_500 },
    kids: { people: 3, moods: ['outdoors'], kinds: ['park', 'fun', 'sweets'], avoid: ['bar', 'club', 'party'], maxHopM: 1_500 },
  } satisfies Record<PlanWho, { people: number; moods: readonly Mood[]; kinds: readonly string[]; avoid: readonly string[]; maxHopM: number }>,
  maxPeople: 30,
  /** When a kind is at its best, by the hour of arrival. A kind that is not here is fine at any hour. */
  goodHours: {
    cafe: [['07:00', '18:00']], sweets: [['08:00', '18:00']], restaurant: [['12:00', '15:30'], ['18:00', '22:00']], bar: [['18:00', '03:00']], club: [['21:00', '05:00']],
    shop: [['10:00', '19:00']], museum: [['09:00', '17:00']], church: [['09:00', '18:00']], park: [['08:00', '20:00']], fun: [['09:00', '17:00']],
    market: [['08:00', '15:00']], view: [['08:00', '21:00']], walk: [['08:00', '22:00']], landmark: [['08:00', '21:00']],
  } as Record<string, readonly (readonly [string, string])[]>,
  /** Something to eat, when it is time and the last such stop ended long enough ago. */
  meals: { kinds: ['restaurant', 'cafe', 'sweets'], hours: [['08:00', '10:30'], ['12:00', '15:00'], ['18:00', '21:00']], afterMin: 150 },
  /**
   * score = mood + interest + offer + event + who + good hours + meal (or − `full`, when the last one was just now) − the same
   * kind again today − distance × km − a ride + luck of the seed − thrift × price (small sums) + treat × price (big ones).
   * Closed or too expensive places are out.
   */
  weights: { mood: 3, interest: 2, offer: 1, event: 2, rating: 0.5, perKm: 1.5, who: 1.5, hours: 2, meal: 3, full: 2.5, again: 1.5, ride: 2.5, luck: 2, thrift: 6, treat: 6 },
  /** Proposals when a stop is being added. */
  options: 12,
  /** For every day only so many places are weighed: the best of those open that day. */
  pool: 250,
  savedPerPerson: 50,
} as const;

/* ═════════════════════════════════════════════════════════════════ the city ═══ */

/** How long something carries the word „Nowe”. */
export const FRESH = { venueDays: 30, eventHours: 48 } as const;

/** What a venue may say it is known for. */
export const TRAIT = { max: 5 } as const;

/**
 * „Najpopularniejsze” counts different guests who tapped, never visits: one regular cannot lift a place. Below `minGuests`
 * a venue is not compared at all, so the order says something and no small number leaks out.
 */
export const POPULAR = { days: 90, minGuests: 10 } as const;

/** Venues beside a venue: recommended by it, then the nearest up to `nearM` metres. `max`: how many one venue recommends. */
export const RECOMMEND = { max: 5, nearM: 700, beside: 8 } as const;

/** The deck of visiting cards (`venues.cards`): how many by itself, and at most. */
export const CARDS = { shown: 12, max: 30 } as const;

/**
 * News of followed venues, only for those with the bell on. A venue is heard at most once in `perVenueHours`, all of them
 * together `perDay` times. Never in the quiet hours of `LIMITS`. What appeared waits `settleMinutes` for corrections, and
 * after `newsHours` it is no news any more: longer than `perVenueHours`, so the second thing of a day comes on the next one. The list of followed venues shows the last `listDays` days.
 */
export const FOLLOW = { max: 200, perVenueHours: 24, perDay: 3, settleMinutes: 10, newsHours: 36, listDays: 30 } as const;

/** „Nowe miejsca i wydarzenia z tego, co lubię”: only after a yes, and rarely. */
export const DISCOVER = { perDay: 1, perWeek: 3, settleMinutes: 30, venueHours: 72, eventHours: 48, eventDaysAhead: 21 } as const;

/** A saved event is recalled the day before, 24 hours ahead when that is between these hours, otherwise at the nearer one. */
export const REMIND = { from: '10:00', to: '20:00' } as const;

/** „Powiadom, gdy będę blisko”. Counted in the phone while the app is open; the place never leaves the phone. */
export const NEARBY = {
  radiusM: 200,
  /** A worse reading says nothing. */
  accuracyM: 100,
  /** The same venue is not repeated within this time. */
  againHours: 24,
  /** iOS watches at most 20 regions of one app: the same number, so that the built app can do it in the background later. */
  max: 20,
  /** „Jesteś w dzielnicy …” is only said with venues of that district this close. */
  districtM: 500,
  /** Fewer venues around than this do not tell a district. */
  districtVenues: 2,
  /** How often an open app looks where the phone is, as long as there is a venue to wait for. */
  everyMin: 2,
  /** A quiet ride through a city, about 15 km/h. */
  bikeMPerMin: 250,
} as const;

/* ═════════════════════════════════════════════════════════ friends and rooms ═══ */

export const FRIENDS = {
  inviteDays: 7,
  inviteUses: 20,
  max: 200,
  /** A friend request nobody answered runs out. A refused one does too, on the same day: nobody learns of a refusal. */
  askDays: 30,
  /** My requests that wait at the same time. */
  asks: 20,
  /** Nicks looked up by one person in an hour. */
  findsPerHour: 30,
  /** `friends.invited` shows the newest. */
  invitedShown: 50,
} as const;

/** The nick: „@nazwa”. Small letters, digits, a dot and a dash below, a letter first and no two signs side by side. */
export const HANDLE = {
  min: 3,
  max: 20,
  /** A new one at most this often. Giving it up is always possible. */
  changeDays: 14,
  /** After a change nobody else gets the old one for this long, so nobody can pretend to be its last owner. */
  holdDays: 90,
  /** Nobody can take these, alone or with digits after them. */
  reserved: ['tapi', 'admin', 'administrator', 'moderator', 'support', 'pomoc', 'kontakt', 'help', 'info', 'official', 'oficjalny', 'system', 'root', 'null', 'undefined', 'krakow', 'policja', 'bot'],
} as const;
/** "@Ola.K " → "ola.k". Both sides clean a typed nick this way before anything else. */
export const cleanHandle = (typed: string): string => typed.trim().replace(/^@/, '').toLowerCase();
/** The shape alone. Whether it is free, only the server knows (`profile.checkHandle`). */
export const isHandle = (handle: string): boolean =>
  handle.length >= HANDLE.min && handle.length <= HANDLE.max && /^[a-z][a-z0-9]*(?:[._][a-z0-9]+)*$/.test(handle);

export const COLLECTION = { perPerson: 50, venues: 100 } as const;

/** Languages to ask for, by their own name. The three we have are not here. */
export const WISH_LANGUAGES = {
  uk: 'Українська', de: 'Deutsch', es: 'Español', fr: 'Français', cs: 'Čeština', sk: 'Slovenčina', pt: 'Português', nl: 'Nederlands',
  sv: 'Svenska', no: 'Norsk', da: 'Dansk', fi: 'Suomi', hu: 'Magyar', ro: 'Română', lt: 'Lietuvių', lv: 'Latviešu', et: 'Eesti', el: 'Ελληνικά',
  hr: 'Hrvatski', bg: 'Български', ru: 'Русский', be: 'Беларуская', tr: 'Türkçe', ka: 'ქართული', he: 'עברית', ar: 'العربية', hi: 'हिन्दी',
  vi: 'Tiếng Việt', zh: '中文', ja: '日本語', ko: '한국어',
} as const satisfies Record<string, string>;
export const WISH = { cities: 5, languages: 5, venues: 40, cityName: 40 } as const;

/**
 * Is somebody born in `birthYear` already `age`? The year alone settles it except in one year of life, when the birthday
 * may be still ahead: then `ask` („Masz już skończone 16 lat?”). At events for adults read `ask` as "not yet".
 */
export const oldEnough = (birthYear: number, thisYear: number, age: number): 'yes' | 'ask' | 'no' =>
  thisYear - birthYear > age ? 'yes' : thisYear - birthYear === age ? 'ask' : 'no';

export const ROOM = {
  members: 20,
  /** Rooms one person can be in at the same time. */
  perPerson: 10,
  /** How far ahead an evening can be planned. */
  daysAhead: 60,
  /** Photos unlock the next day at this hour. A room for 00:30 belongs to the day before (`DAY_STARTS`). */
  revealAt: '10:00',
  photosPerPerson: 10,
  messagesPerMinute: 20,
  /** Deleted this long after the photos unlock. */
  keepDays: 30,
} as const;

/**
 * Conversations: `talks.*` in the contract. An evening keeps the numbers of `ROOM` for people, rooms and sealed photos.
 * `friends` off closes pairs, `rooms` off closes crews and evenings, `room_photos` off refuses new photos and recordings.
 */
export const TALK = {
  crewMembers: 30,
  /** Crews one person can be in. Above: `limit: talks`. */
  crewsPerPerson: 20,
  /** Conversations one person can pin to the top. Above: `limit: talks`. */
  pinnedPerPerson: 5,
  /** Per person in one conversation, all kinds together. */
  messagesPerMinute: 30,
  /** Per person, in all conversations together. Above: `limit: photos`, for recordings `limit: messages`. */
  photosPerDay: 60,
  voicesPerDay: 100,
  /** What `talks.sync` gives without `since`. */
  page: 30,
  /** More changes than this and `talks.sync` starts anew. */
  syncMax: 100,
  /** How long `doing` is believed after the call that said it. A call comes every 2 s. */
  doingSeconds: 6,
  /** Whoever asked this recently has the conversation on the screen: no notification. Longer than `TALK_PACE.calmMs`. */
  presentSeconds: 10,
  editMin: 15,
  mentions: 10,
  voiceSeconds: 60,
  /** A minute of AAC at 64 kb/s is half a megabyte. */
  voiceBytes: 1_500_000,
  waveBars: 48,
  pollOptions: [2, 8],
  drawEntries: [2, 12],
  /** `arriveAt` is at most this far ahead. */
  etaMaxMin: 180,
  hereAfterTapMin: 180,
  /** The point on the map is erased after this, the message stays. */
  hereKeepHours: 24,
  /** `friends.here`: a place said this long ago is no longer where somebody „is”. */
  hereShownHours: 3,
  /** `talks.search`: words of at least this many characters. */
  searchMin: 2,
  /** `talks.around`: this many on each side. */
  around: 15,
  /** `talks.forward`: conversations at once. */
  forwardTo: 5,
  stickerVenues: 100,
  /** „Do rana” ends at this hour (Europe/Warsaw). */
  morning: '08:00',
  /** Until the person sets their own. During it messages arrive without a sound. */
  night: { on: true, from: '23:00', to: '08:00' },
  /** Messages, photos and recordings of pairs and crews are deleted after this. The screen says so. Evenings: `ROOM.keepDays`. */
  keepDays: 365,
  /** The colour a new conversation starts with. */
  firstTheme: { pair: 'mint', crew: 'peach', evening: 'lilac' } satisfies Record<TalkKind, TalkTheme>,
} as const;

/**
 * A film in a story. The phone of the venue draws it anew before it goes (`src/view/biz/relacje/film`): light enough for a street
 * with one bar of signal, H.264 that every phone plays, and without the place and the date the original remembers.
 */
export const FILM = {
  seconds: 15,
  /** Shorter than this nobody sees what it was about. */
  minSeconds: 1,
  /**
   * What may be picked before it is cut. The film goes from the phone to the view in pieces of 1 MB: measured on
   * 31.12.2026, 20 MB take 0.8 s on a fast processor and 2.3 s on one six times slower, 60 MB three times as long.
   */
  sourceSeconds: 90,
  sourceBytes: 60_000_000,
  /** The longer side, px, and bits a second of the picture: fifteen seconds are about 6 MB. */
  edge: 1_280,
  bitRate: 3_000_000,
  /** What the server takes. A phone that cannot draw films anew sends the cut original, which is heavier. */
  bytes: 24_000_000,
  /** Per person. Above: `limit: films`. */
  perDay: 20,
} as const;

/** Only the phone needs these: how often an open conversation asks. The usual pace is `pollMs` of `talks.sync`. */
export const TALK_PACE = {
  /** Nothing happened for this long: ask less often until something does. */
  calmAfterMs: 120_000,
  calmMs: 5_000,
  /** Messages of one person closer than this make one block. */
  togetherMs: 300_000,
} as const;

/** Stories of friends (`moments.*`). `stories` off closes them together with those of venues. */
export const MOMENT = {
  hours: 24,
  /** Counted over 24 hours, also those removed since. Above: `limit: moments`. */
  perDay: 20,
} as const;

/** The time capsule (`capsules.*`). Numbers for one person: nobody learns how many things somebody else has put in. */
export const CAPSULE = {
  /** The furthest day. With „gdy wrócimy” it opens by itself after this long. */
  years: 5,
  /** Closes by itself this long after it was started, and always before its day. */
  fillDays: 7,
  /** Capsules one person is in that are not open yet. */
  perPerson: 20,
  photos: 10,
  voices: 3,
  texts: 5,
  /** The people hear of it on its day, at this hour. It can be opened from midnight. */
  ringAt: '09:00',
} as const;

/** Open groups (`groups.*`): crews of `TALK` that a town can see. */
export const GROUP = {
  /** A younger account cannot open a group yet. */
  accountDays: 7,
  /** Open groups one person leads. */
  perPerson: 3,
  /** My requests that wait at the same time. */
  asks: 10,
  /** A request runs out after this, refused or not: nobody learns of a refusal. */
  askDays: 30,
} as const;

/* ═══════════════════════════════════════════════════════════════════ limits ═══ */

export const LIMITS = {
  /** Wrong stand, friend, room or team codes per person and hour. */
  wrongCodesPerHour: 10,
  venuesPerPerson: 5,
  menuItems: 300,
  reportsPerDay: 10,
  exportsPerDay: 3,
  /** Pages of the menu read in 24 hours. A PDF counts as one. */
  menuScansPerDay: 20,
  teamInviteDays: 7,
  storyHours: [6, 24, 48],
  eventDaysAhead: 365,
  /** Open orders of one kind: one of stands and one of stickers. */
  openStandOrders: 1,
  standCodeChangesPerDay: 3,
  revealsPerDay: 30,
  /** An account that owns a venue is deleted by this time at the latest. */
  deletionDays: 30,
  /** How long the result of a `once` method is kept for a repeated key. */
  onceHours: 24,
  /** Seconds to undo a decision from the admin queue. Messages about it wait that long. */
  undoSeconds: 8,
  /** Marketing: no more than this in 7 days altogether (cancelled ones do not count), never in quiet hours (Europe/Warsaw). */
  broadcastsPerWeek: 2,
  quietFrom: '21:00',
  quietTo: '09:00',
  /** Taps of the last minutes come as one message to whoever asked for them, no more often than this. */
  tapsDigestMin: 15,
  /** What an owner may call an average bill: [least, most]. */
  averageBillGrosze: [100, 1_000_000],
  /** A paying venue without a tap for this long shows up for a call. */
  quietVenueDays: 10,
  photoBytes: 6_000_000,
  minAge: 16,
  /** „Nowości w TAPI”: one in this many days. */
  newsEveryDays: 28,
} as const;

/** Stickers with the code of a venue: how many in one order, and how many go with every parcel with a stand, for 0 zł. */
export const STICKER_ORDER = { min: 10, max: 100, step: 10, withStand: 10 } as const;

/** Badges of a venue, from all its taps since the beginning. No better place on the map and no discount behind them. */
export const VENUE_RANKS: readonly { key: VenueRankKey; from: number; name: L10n }[] = [
  { key: 'bronze', from: 1, name: { pl: 'Brąz', en: 'Bronze', it: 'Bronzo' } },
  { key: 'silver', from: 300, name: { pl: 'Srebro', en: 'Silver', it: 'Argento' } },
  { key: 'gold', from: 900, name: { pl: 'Złoto', en: 'Gold', it: 'Oro' } },
  { key: 'platinum', from: 1_800, name: { pl: 'Platyna', en: 'Platinum', it: 'Platino' } },
];

/** The menu read from photos: pages joined in one go, and how big a PDF may be. */
export const MENU_SCAN = { pages: 10, pdfBytes: 10_000_000, pdfPages: 10 } as const;

/** When a matter in the admin's queue is due, in hours. `null` = no promise. Shown to the venue as „do 2 dni”. */
export const QUEUE_DUE_HOURS: Record<QueueKind, number | null> = {
  venue: 48,
  venue_claim: 48,
  venue_change: 48,
  report: 24,
  stand_order: null,
  billing: null,
  account_deletion: 720,
};

/** Links are `https://` only and must point here (or to a subdomain). `website` and tickets: any host. */
export const LINK_HOSTS = {
  instagram: ['instagram.com'],
  facebook: ['facebook.com', 'fb.com'],
  googleReview: ['g.page', 'google.com', 'google.pl', 'maps.app.goo.gl'],
  googleProfile: ['g.page', 'google.com', 'google.pl', 'maps.app.goo.gl'],
} as const;

/** „Oceny i zdjęcia w Google”: the card that Google itself draws in the app. Why these numbers: docs/GOOGLE.md. */
export const GOOGLE_CARD = {
  /** Of everybody together in 24 hours. Google gives 10 000 a month for nothing, so 31 days of this never cost anything. */
  perDay: 320,
  /** Of one person, or of one connection without an account. */
  perPerson: 20,
  /** A place id is looked for again after so many days (Google asks for once a year), a place Google did not know after so many. */
  keepDays: 330,
  missDays: 30,
  /** Only this close to our pin: the same name two streets away is another place. */
  nearM: 200,
} as const;

/** „Zostaw wiadomość”: private words between a guest and a venue. */
export const LETTERS = {
  /** Of one guest in 24 hours: to one venue and to all of them. */
  perVenue: 10,
  perDay: 40,
  /** So many of the last ones are sent to the phone; older ones stay for the export. */
  shown: 50,
  /** Then a letter goes away by itself, on both sides. */
  keepDays: 365,
} as const;

/** The longest text that is accepted, in characters. Each language counts on its own. */
export const TEXT = {
  personName: 40,
  venueName: 60,
  tagline: 80,
  about: 1_000,
  address: 160,
  menuSection: 40,
  menuItem: 80,
  menuNote: 200,
  offerTitle: 60,
  offerTerms: 300,
  story: 160,
  eventTitle: 80,
  eventAbout: 2_000,
  bookingName: 40,
  bookingNote: 300,
  reason: 300,
  review: 1_000,
  reviewMin: 10,
  reply: 600,
  /** A private message to a venue. Its answer has the length of a `reply`. */
  letter: 500,
  planName: 60,
  /** Also the name of a crew. */
  roomName: 40,
  message: 1_000,
  caption: 300,
  pollQuestion: 120,
  pollOption: 60,
  /** On a story of a friend: words on a colour, or the caption of a photo. */
  moment: 160,
  capsuleName: 40,
  capsuleText: 1_000,
  groupAbout: 160,
  groupAsk: 160,
  report: 1_000,
  standCaption: 24,
  broadcastTitle: 40,
  broadcastBody: 160,
} as const;

/* ══════════════════════════════════════════════════════════════════ alcohol ═══ */

/**
 * Alcohol cannot be a reward, a coupon, a story, an event, a notification or the caption of a stand.
 *
 * How a text is checked (the database does exactly the same, `ALCOHOL_EXAMPLES` prove it):
 *  1. Split into words of letters and digits; compare them in small letters without accents (ł → l).
 *  2. Words inside an `allowed` phrase are skipped („bez alkoholu”, „ginger beer”).
 *  3. A word is blocked when it is in `words`, starts with one of `stems`, or belongs to one of `phrases`.
 * „Piwo bezalkoholowe” stays blocked: from 1.06.2027 the ban covers it too.
 * This is a net, not a judge: it lets a rare word through, and reports catch the rest.
 */
export const ALCOHOL = {
  stems: [
    'alkohol', 'alcohol', 'alcol', 'winiar', 'wodk', 'wodecz', 'vodk', 'whisk', 'bourbon', 'koniak', 'cognac', 'brandy',
    'tequil', 'mezcal', 'likier', 'liqueur', 'nalewk', 'bimber', 'bimbr', 'champagne', 'prosecc', 'frizzant', 'cydr',
    'wermut', 'vermut', 'vermouth', 'aperol', 'campari', 'spritz', 'negroni', 'mojito', 'daiquiri', 'jagermeister', 'grappa',
    'limoncell', 'amaretto', 'sangri', 'birr', 'piwosz',
  ],
  words: [
    'wino', 'wina', 'winu', 'winem', 'winie', 'winko', 'winka', 'winami', 'winach', 'wine', 'wines', 'vino', 'vini',
    'piwo', 'piwa', 'piwu', 'piwem', 'piwie', 'piwami', 'piwko', 'piwka', 'piwny', 'piwna', 'piwne', 'piwnej', 'piwnego',
    'beer', 'beers', 'lager', 'ipa', 'cider', 'sidro', 'gin', 'ginu', 'ginem', 'rum', 'rumu', 'rumem', 'absynt', 'absinthe',
    'liquor', 'liquors', 'liquore', 'liquori', 'szampan', 'szampana', 'szampanem', 'szampany', 'grzaniec', 'grzanca', 'grzancem',
    'shot', 'shota', 'shoty', 'shotow', 'shots', 'drink', 'drinka', 'drinki', 'drinkow', 'drinkiem', 'drinks', 'cocktail', 'cocktails',
  ],
  phrases: ['degustacja win', 'degustacje win', 'degustacji win', 'karta win', 'selekcja win', 'miod pitny', 'miodu pitnego'],
  allowed: [
    'bez alkoholu', 'nie obejmuje alkoholu', 'nie dotyczy alkoholu', 'z wylaczeniem alkoholu', 'oprocz alkoholu', 'poza alkoholem',
    'alcohol free', 'non alcoholic', 'excluding alcohol', 'except alcohol', 'alcohol excluded', 'alcohol not included',
    'senza alcol', 'escluso alcol', 'alcol escluso', 'esclusi alcolici', 'alcolici esclusi', 'bevande alcoliche escluse',
    'shot imbirowy', 'shota imbirowego', 'shoty imbirowe', 'shot espresso', 'espresso shot', 'ginger shot', 'ginger shots',
    'ginger beer', 'root beer', 'soft drink', 'soft drinks', 'hot drink', 'hot drinks', 'cold drink', 'cold drinks',
    'energy drink', 'energy drinks', 'food and drink', 'food drink', 'fruit cocktail',
  ],
} as const;

export const ALCOHOL_EXAMPLES = {
  blocked: [
    'Kieliszek bianco frizzante do pierwszego zamówienia', 'Wino gratis', 'Drugie PIWO za 1 zł', 'Wódka i śledź', 'Aperol Spritz −20%',
    'Degustacja win', 'Piwo bezalkoholowe', '2 shoty w cenie 1', 'Darmowy drink', 'Free glass of wine', 'Birra artigianale', 'Grzaniec na rynku',
    'Whisky-sour', 'Miód pitny', 'Gin z tonikiem', 'Lemoniada bez alkoholu albo wino',
  ],
  allowed: [
    'Lemoniada za stuknięcie', 'Bezalkoholowa lemoniada', 'Rabat nie obejmuje alkoholu', 'Kawa, ale z mlekiem owsianym', 'Koncert w piwnicy',
    'Grzanka z serem', 'Pizza Margarita', '20 procent taniej', 'Shot imbirowy', 'Free soft drink', 'Win a free coffee', 'Imbir i cytryna (ginger)',
    'Koktajl truskawkowy', 'Bukiet piwonii', 'Winogrona i sery', 'Winylowy czwartek', 'Alcohol-free lemonade', 'Dolce senza alcol', 'Rumianek z miodem',
  ],
} as const;

const bare = (word: string): string =>
  word.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/\p{Mn}/gu, '');

/** Positions of the words that belong to one of the phrases. */
function covered(words: readonly string[], phrases: readonly string[]): Set<number> {
  const hits = new Set<number>();
  for (const phrase of phrases) {
    const parts = phrase.split(' ');
    words.forEach((_, start) => {
      if (parts.every((part, i) => words[start + i] === part)) parts.forEach((_part, i) => hits.add(start + i));
    });
  }
  return hits;
}

/** The blocked words as they were typed, `[]` = the text is fine. */
export function findAlcohol(text: string): string[] {
  const typed = text.normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? [];
  const words = typed.map(bare);
  const fine = covered(words, ALCOHOL.allowed);
  const named = covered(words, ALCOHOL.phrases);
  const known: ReadonlySet<string> = new Set(ALCOHOL.words);
  return typed.filter((_, i) => {
    const word = words[i] ?? '';
    return !fine.has(i) && (named.has(i) || known.has(word) || ALCOHOL.stems.some((stem) => word.startsWith(stem)));
  });
}

/* ═════════════════════════════════════════════════════════ names of things ═══ */

export const VENUE_KINDS: Record<VenueKind, L10n> = {
  cafe: { pl: 'Kawiarnia', en: 'Café', it: 'Caffetteria' },
  sweets: { pl: 'Słodkie i piekarnia', en: 'Bakery & sweets', it: 'Dolci e forno' },
  restaurant: { pl: 'Restauracja', en: 'Restaurant', it: 'Ristorante' },
  bar: { pl: 'Bar', en: 'Bar', it: 'Pub e bar' },
  club: { pl: 'Klub', en: 'Club', it: 'Club' },
  culture: { pl: 'Kultura', en: 'Culture', it: 'Cultura' },
  shop: { pl: 'Sklep i pracownia', en: 'Shop & studio', it: 'Negozio e bottega' },
  beauty: { pl: 'Uroda', en: 'Beauty', it: 'Bellezza' },
  stay: { pl: 'Nocleg', en: 'Stay', it: 'Alloggio' },
  other: { pl: 'Inne', en: 'Other', it: 'Altro' },
};

export const MOODS: Record<Mood, L10n> = {
  calm: { pl: 'Spokojnie', en: 'Laid-back', it: 'Con calma' },
  foodie: { pl: 'Dobrze zjeść', en: 'Eat well', it: 'Mangiare bene' },
  culture: { pl: 'Kulturalnie', en: 'Culture', it: 'Cultura' },
  party: { pl: 'Impreza', en: 'Night out', it: 'Festa' },
  romantic: { pl: 'We dwoje', en: 'For two', it: 'A due' },
  outdoors: { pl: 'Na powietrzu', en: 'Outdoors', it: 'All’aperto' },
};

/**
 * What a place is known for: a closed list, so that the same word is a filter, a suggestion and a line on the card.
 * They name the kind of place, they do not praise drinking. `kinds`: whom the panel offers it, `null` = everybody.
 */
export const TRAITS: Record<VenueTrait, { name: L10n; kinds: readonly VenueKind[] | null }> = {
  specialty_coffee: { name: { pl: 'Kawa speciality', en: 'Specialty coffee', it: 'Caffè specialty' }, kinds: ['cafe', 'sweets', 'restaurant'] },
  all_day_breakfast: { name: { pl: 'Śniadania cały dzień', en: 'All-day breakfast', it: 'Colazione tutto il giorno' }, kinds: ['cafe', 'sweets', 'restaurant', 'bar'] },
  own_bakery: { name: { pl: 'Własne wypieki', en: 'Baked in house', it: 'Forno proprio' }, kinds: ['cafe', 'sweets', 'restaurant'] },
  plant_based: { name: { pl: 'Kuchnia roślinna', en: 'Plant-based', it: 'Cucina vegetale' }, kinds: ['cafe', 'sweets', 'restaurant', 'bar'] },
  gluten_free: { name: { pl: 'Coś bez glutenu', en: 'Gluten-free options', it: 'Opzioni senza glutine' }, kinds: ['cafe', 'sweets', 'restaurant', 'bar'] },
  late_kitchen: { name: { pl: 'Kuchnia do późna', en: 'Late kitchen', it: 'Cucina fino a tardi' }, kinds: ['restaurant', 'bar', 'club'] },
  natural_wine: { name: { pl: 'Naturalne wina', en: 'Natural wine', it: 'Vini naturali' }, kinds: ['restaurant', 'bar', 'shop'] },
  cocktails: { name: { pl: 'Koktajle', en: 'Cocktails', it: 'Cocktail' }, kinds: ['restaurant', 'bar', 'club'] },
  alcohol_free: { name: { pl: 'Dobre bez alkoholu', en: 'Good without alcohol', it: 'Buono anche analcolico' }, kinds: ['cafe', 'restaurant', 'bar', 'club'] },
  live_music: { name: { pl: 'Muzyka na żywo', en: 'Live music', it: 'Musica dal vivo' }, kinds: ['cafe', 'restaurant', 'bar', 'club', 'culture'] },
  vinyl: { name: { pl: 'Winyle', en: 'Vinyl', it: 'Vinili' }, kinds: ['cafe', 'bar', 'club', 'culture', 'shop'] },
  board_games: { name: { pl: 'Planszówki', en: 'Board games', it: 'Giochi da tavolo' }, kinds: ['cafe', 'bar', 'culture', 'shop'] },
  handmade: { name: { pl: 'Rękodzieło', en: 'Handmade', it: 'Fatto a mano' }, kinds: ['shop', 'culture', 'beauty'] },
  second_hand: { name: { pl: 'Z drugiej ręki', en: 'Second hand', it: 'Seconda mano' }, kinds: ['shop'] },
  garden: { name: { pl: 'Ogródek', en: 'Outdoor seating', it: 'Tavoli all’aperto' }, kinds: null },
  view: { name: { pl: 'Z widokiem', en: 'With a view', it: 'Con vista' }, kinds: null },
  dogs: { name: { pl: 'Z psem', en: 'Dogs welcome', it: 'Cani benvenuti' }, kinds: null },
  kids: { name: { pl: 'Z dziećmi', en: 'Good with kids', it: 'Bene con i bambini' }, kinds: null },
  laptops: { name: { pl: 'Z laptopem', en: 'Laptop friendly', it: 'Con il portatile' }, kinds: ['cafe', 'sweets', 'restaurant', 'bar', 'culture', 'stay'] },
  step_free: { name: { pl: 'Bez schodów', en: 'Step-free', it: 'Senza gradini' }, kinds: null },
};

/** `kinds` and `events` say what an interest matches, for the order of lists and for the planner. */
export const INTERESTS: Record<InterestId, { name: L10n; kinds: readonly VenueKind[]; events: readonly EventKind[] }> = {
  coffee: { name: { pl: 'Kawa', en: 'Coffee', it: 'Caffè' }, kinds: ['cafe'], events: [] },
  breakfast: { name: { pl: 'Śniadania', en: 'Breakfast', it: 'Colazione' }, kinds: ['cafe', 'sweets'], events: ['food'] },
  dinner: { name: { pl: 'Kolacja', en: 'Dinner', it: 'Cena' }, kinds: ['restaurant'], events: ['food'] },
  street_food: { name: { pl: 'Street food', en: 'Street food', it: 'Street food' }, kinds: ['restaurant'], events: ['food', 'market'] },
  sweets: { name: { pl: 'Słodkie', en: 'Sweets', it: 'Dolci' }, kinds: ['sweets', 'cafe'], events: [] },
  live_music: { name: { pl: 'Koncerty', en: 'Live music', it: 'Concerti' }, kinds: ['bar', 'club', 'culture'], events: ['music'] },
  clubs: { name: { pl: 'Kluby', en: 'Clubs', it: 'Locali notturni' }, kinds: ['club'], events: ['party'] },
  art: { name: { pl: 'Sztuka', en: 'Art', it: 'Arte' }, kinds: ['culture'], events: ['art', 'workshop'] },
  cinema: { name: { pl: 'Kino', en: 'Cinema', it: 'Cinema' }, kinds: ['culture'], events: ['film'] },
  markets: { name: { pl: 'Targi', en: 'Markets', it: 'Mercatini' }, kinds: ['shop'], events: ['market'] },
  books: { name: { pl: 'Książki', en: 'Books', it: 'Libri' }, kinds: ['shop', 'cafe'], events: ['workshop'] },
  vinyl: { name: { pl: 'Winyle', en: 'Vinyl', it: 'Vinili' }, kinds: ['shop', 'bar'], events: ['music'] },
  pizza: { name: { pl: 'Pizza', en: 'Pizza', it: 'Pizza' }, kinds: ['restaurant'], events: ['food'] },
  ice_cream: { name: { pl: 'Lody', en: 'Ice cream', it: 'Gelato' }, kinds: ['sweets'], events: ['food'] },
  drinks: { name: { pl: 'Drinki', en: 'Drinks', it: 'Drink' }, kinds: ['bar', 'club'], events: ['party'] },
  dates: { name: { pl: 'Randki', en: 'Dates', it: 'Serate a due' }, kinds: ['restaurant', 'bar'], events: ['music'] },
  beauty: { name: { pl: 'Uroda', en: 'Beauty', it: 'Bellezza' }, kinds: ['beauty'], events: [] },
  trips: { name: { pl: 'Wypady', en: 'Getaways', it: 'Gite' }, kinds: ['stay'], events: ['other'] },
  sights: { name: { pl: 'Zabytki', en: 'Sights', it: 'Monumenti' }, kinds: ['culture'], events: ['art'] },
};

/** „Skąd o nas wiesz?”, in this order on the screen. The database keeps the same six words in a check of its own. */
export const HEARD_FROM = ['friend', 'instagram', 'tiktok', 'sticker', 'venue', 'other'] as const satisfies readonly HeardFrom[];
/** „Z kim najczęściej wychodzisz?”, in this order. The same words in 0080. */
export const GOES_WITH = ['friends', 'partner', 'family', 'alone', 'work'] as const satisfies readonly GoesWith[];

/** „Kto i co” in the panel (`admin.crowd.get`) and the counters of use (`usage.add`). Same numbers and words in 0080. */
export const CROWD = {
  /** A group smaller than this is never counted out loud. */
  min: 5,
  days: 30,
  towns: 12,
  ages: [[16, '16-17'], [18, '18-24'], [25, '25-34'], [35, '35-44'], [45, '45+']],
} as const satisfies { min: number; days: number; towns: number; ages: readonly (readonly [from: number, band: AgeBand])[] };
export const USAGE = {
  screens: ['city', 'map', 'venue', 'event', 'tap', 'friends', 'talk', 'plan', 'rewards', 'surprise', 'search', 'stories', 'bookings', 'me', 'settings', 'business', 'other'],
  steps: ['hi', 'guide1', 'guide2', 'guide3', 'guide4', 'mail', 'code', 'name', 'born', 'consents', 'likes', 'heard', 'with', 'home', 'ready'],
  acts: ['open', 'done', 'left'],
  /** One parcel. More in one is a mistake or a script. */
  lines: 60,
  most: 200,
  /** Days a line is kept. */
  keepDays: 400,
} as const satisfies { screens: readonly UsageScreen[]; steps: readonly UsageStep[]; acts: readonly UsageAct[]; lines: number; most: number; keepDays: number };

/** Sights and walks of the planner. */
export const SPOT_KINDS: Record<SpotKind, L10n> = {
  landmark: { pl: 'Zabytek', en: 'Landmark', it: 'Monumento' },
  museum: { pl: 'Muzeum', en: 'Museum', it: 'Museo' },
  church: { pl: 'Świątynia', en: 'Church or synagogue', it: 'Chiesa o sinagoga' },
  park: { pl: 'Park', en: 'Park', it: 'Parco' },
  view: { pl: 'Widok', en: 'Viewpoint', it: 'Panorama' },
  walk: { pl: 'Spacer', en: 'Walk', it: 'Passeggiata' },
  market: { pl: 'Targ', en: 'Market', it: 'Mercato' },
  fun: { pl: 'Frajda', en: 'Fun', it: 'Divertimento' },
};

/** Who goes, in the planner. */
export const PLAN_WHO: Record<PlanWho, L10n> = {
  solo: { pl: 'Solo', en: 'Just me', it: 'Da solo' },
  pair: { pl: 'We dwoje', en: 'Two of us', it: 'In due' },
  crew: { pl: 'Grupa', en: 'A group', it: 'In gruppo' },
  kids: { pl: 'Z dziećmi', en: 'With kids', it: 'Con bambini' },
};

export const EVENT_KINDS: Record<EventKind, L10n> = {
  music: { pl: 'Muzyka', en: 'Music', it: 'Musica' },
  party: { pl: 'Impreza', en: 'Party', it: 'Festa' },
  food: { pl: 'Jedzenie', en: 'Food', it: 'Cibo' },
  art: { pl: 'Sztuka', en: 'Art', it: 'Arte' },
  market: { pl: 'Targ', en: 'Market', it: 'Mercatino' },
  film: { pl: 'Film', en: 'Film', it: 'Film' },
  workshop: { pl: 'Warsztaty', en: 'Workshop', it: 'Laboratorio' },
  other: { pl: 'Inne', en: 'Other', it: 'Altro' },
};

export const ALLERGENS: Record<Allergen, L10n> = {
  gluten: { pl: 'gluten', en: 'gluten', it: 'glutine' },
  crustaceans: { pl: 'skorupiaki', en: 'crustaceans', it: 'crostacei' },
  eggs: { pl: 'jaja', en: 'eggs', it: 'uova' },
  fish: { pl: 'ryby', en: 'fish', it: 'pesce' },
  peanuts: { pl: 'orzeszki ziemne', en: 'peanuts', it: 'arachidi' },
  soy: { pl: 'soja', en: 'soy', it: 'soia' },
  milk: { pl: 'mleko', en: 'milk', it: 'latte' },
  nuts: { pl: 'orzechy', en: 'tree nuts', it: 'frutta a guscio' },
  celery: { pl: 'seler', en: 'celery', it: 'sedano' },
  mustard: { pl: 'gorczyca', en: 'mustard', it: 'senape' },
  sesame: { pl: 'sezam', en: 'sesame', it: 'sesamo' },
  sulphites: { pl: 'siarczyny', en: 'sulphites', it: 'solfiti' },
  lupin: { pl: 'łubin', en: 'lupin', it: 'lupini' },
  molluscs: { pl: 'mięczaki', en: 'molluscs', it: 'molluschi' },
};

export const REPORT_REASONS: Record<ReportReason, L10n> = {
  wrong_info: { pl: 'Błędne dane', en: 'Wrong information', it: 'Dati sbagliati' },
  closed_for_good: { pl: 'Tego miejsca już nie ma', en: 'Closed for good', it: 'Chiuso definitivamente' },
  take_down: { pl: 'Lokal nie chce być na liście', en: 'The venue does not want to be listed', it: 'Il locale non vuole essere in elenco' },
  offensive: { pl: 'Obraża kogoś', en: 'Offensive', it: 'Offensivo' },
  spam: { pl: 'Spam', en: 'Spam', it: 'Spam' },
  fake: { pl: 'Zmyślone albo oszustwo', en: 'Fake or a scam', it: 'Falso o truffa' },
  alcohol: { pl: 'Promuje alkohol', en: 'Promotes alcohol', it: 'Promuove alcolici' },
  privacy: { pl: 'Pokazuje mnie lub moje dane', en: 'Shows me or my data', it: 'Mostra me o i miei dati' },
  illegal: { pl: 'Łamie prawo', en: 'Against the law', it: 'Contro la legge' },
  coupon_refused: { pl: 'Kupon nie został uznany', en: 'They did not honour my coupon', it: 'Coupon non accettato' },
  wrong_photos: { pl: 'Zdjęcia nie pokazują tego miejsca', en: 'The photos show another place', it: 'Le foto mostrano un altro posto' },
  other: { pl: 'Coś innego', en: 'Something else', it: 'Altro' },
};

/* ─── conversations: for the screen reader, for notifications and where there is no drawing ─── */

export const REACTIONS: Record<ReactionKey, L10n> = {
  heart: { pl: 'Serce', en: 'Heart', it: 'Cuore' },
  haha: { pl: 'Śmiech', en: 'Laugh', it: 'Risata' },
  wow: { pl: 'Zaskoczenie', en: 'Wow', it: 'Stupore' },
  sad: { pl: 'Smutek', en: 'Sad', it: 'Tristezza' },
  clap: { pl: 'Brawa', en: 'Applause', it: 'Applausi' },
  fire: { pl: 'Ogień', en: 'Fire', it: 'Fuoco' },
  yes: { pl: 'Jestem za', en: 'I’m in', it: 'Ci sto' },
  no: { pl: 'Odpadam', en: 'Not for me', it: 'Passo' },
};
export const TALK_EFFECTS: Record<TalkEffect, L10n> = {
  loud: { pl: 'Głośno', en: 'Loud', it: 'Forte' },
  whisper: { pl: 'Szeptem', en: 'Whisper', it: 'Sottovoce' },
  confetti: { pl: 'Konfetti', en: 'Confetti', it: 'Coriandoli' },
  hearts: { pl: 'Serca', en: 'Hearts', it: 'Cuori' },
  rain: { pl: 'Deszcz', en: 'Rain', it: 'Pioggia' },
};
export const TALK_THEMES: Record<TalkTheme, L10n> = {
  mint: { pl: 'Laguna', en: 'Lagoon', it: 'Laguna' },
  sky: { pl: 'Niebo', en: 'Sky', it: 'Cielo' },
  lilac: { pl: 'Bez', en: 'Lilac', it: 'Lillà' },
  rose: { pl: 'Róża', en: 'Rose', it: 'Rosa' },
  peach: { pl: 'Brzoskwinia', en: 'Peach', it: 'Pesca' },
  lemon: { pl: 'Cytryna', en: 'Lemon', it: 'Limone' },
  sand: { pl: 'Piasek', en: 'Sand', it: 'Sabbia' },
  coral: { pl: 'Koral', en: 'Coral', it: 'Corallo' },
};
export const TALK_SIGNS: Record<TalkSign, L10n> = {
  cup: { pl: 'Kubek', en: 'Cup', it: 'Tazza' },
  pizza: { pl: 'Pizza', en: 'Pizza', it: 'Pizza' },
  note: { pl: 'Nuta', en: 'Music note', it: 'Nota' },
  star: { pl: 'Gwiazda', en: 'Star', it: 'Stella' },
  moon: { pl: 'Księżyc', en: 'Moon', it: 'Luna' },
  sun: { pl: 'Słońce', en: 'Sun', it: 'Sole' },
  bike: { pl: 'Rower', en: 'Bike', it: 'Bici' },
  dice: { pl: 'Kostka', en: 'Dice', it: 'Dado' },
  plant: { pl: 'Roślina', en: 'Plant', it: 'Pianta' },
  cat: { pl: 'Kot', en: 'Cat', it: 'Gatto' },
  key: { pl: 'Klucz', en: 'Key', it: 'Chiave' },
  flag: { pl: 'Flaga', en: 'Flag', it: 'Bandiera' },
};
/** What an open group is about. The order of the filter. */
export const GROUP_TOPICS: Record<GroupTopic, L10n> = {
  food: { pl: 'Jedzenie', en: 'Food', it: 'Cibo' },
  coffee: { pl: 'Kawa', en: 'Coffee', it: 'Caffè' },
  music: { pl: 'Muzyka', en: 'Music', it: 'Musica' },
  culture: { pl: 'Kultura', en: 'Culture', it: 'Cultura' },
  games: { pl: 'Gry', en: 'Games', it: 'Giochi' },
  sport: { pl: 'Ruch', en: 'Sport', it: 'Sport' },
  walks: { pl: 'Spacery', en: 'Walks', it: 'Passeggiate' },
  books: { pl: 'Książki', en: 'Books', it: 'Libri' },
  languages: { pl: 'Języki', en: 'Languages', it: 'Lingue' },
  parents: { pl: 'Rodzice', en: 'Parents', it: 'Genitori' },
  other: { pl: 'Inne', en: 'Other', it: 'Altro' },
};
/** The starter set. The words stand on the stickers too. */
export const STICKERS: Record<StickerKey, L10n> = {
  hello: { pl: 'Cześć', en: 'Hello', it: 'Ciao' },
  coming: { pl: 'Już idę', en: 'On my way', it: 'Arrivo' },
  hungry: { pl: 'Głodno mi', en: 'So hungry', it: 'Che fame' },
  coffee: { pl: 'Kawa?', en: 'Coffee?', it: 'Caffè?' },
  dance: { pl: 'Tańczymy', en: 'Let’s dance', it: 'Si balla' },
  goodnight: { pl: 'Dobranoc', en: 'Good night', it: 'Buonanotte' },
  thanks: { pl: 'Dzięki', en: 'Thanks', it: 'Grazie' },
  where: { pl: 'Gdzie jesteś?', en: 'Where are you?', it: 'Dove sei?' },
};
/** The questions of the two ready polls. */
export const POLL_QUESTIONS: Record<Exclude<TalkPollTopic, 'own'>, L10n> = {
  where: { pl: 'Dokąd idziemy?', en: 'Where to?', it: 'Dove andiamo?' },
  when: { pl: 'Kiedy?', en: 'When?', it: 'Quando?' },
};
/**
 * A message that is not a text, as one line: in a notification, in a quote and in the old `rooms.messages`. Filled in
 * like NOTIFICATIONS, in the reader's language. A caption of a photo is said instead of the word „Zdjęcie”.
 * {length} „0:12”, {time} „19:20”; the result of a draw is not given away.
 */
export const TALK_LINES = {
  photo: { pl: 'Zdjęcie', en: 'Photo', it: 'Foto' },
  voice: { pl: 'Głosówka, {length}', en: 'Voice message, {length}', it: 'Messaggio vocale, {length}' },
  venue: { pl: 'Miejsce: {venue}', en: 'Place: {venue}', it: 'Posto: {venue}' },
  plan: { pl: 'Plan: {plan}', en: 'Plan: {plan}', it: 'Piano: {plan}' },
  poll: { pl: 'Ankieta: {question}', en: 'Poll: {question}', it: 'Sondaggio: {question}' },
  eta: { pl: 'Będzie o {time}', en: 'Will be there at {time}', it: 'Arriva alle {time}' },
  arrived: { pl: 'Już na miejscu', en: 'Has arrived', it: 'È sul posto' },
  here: { pl: 'Teraz tutaj: {venue}', en: 'Here right now: {venue}', it: 'Ora è qui: {venue}' },
  point: { pl: 'Punkt na mapie', en: 'A point on the map', it: 'Un punto sulla mappa' },
  sticker: { pl: 'Naklejka: {sticker}', en: 'Sticker: {sticker}', it: 'Adesivo: {sticker}' },
  event: { pl: 'Wydarzenie: {event}', en: 'Event: {event}', it: 'Evento: {event}' },
  offer: { pl: 'Oferta: {offer}', en: 'Offer: {offer}', it: 'Offerta: {offer}' },
  booking: { pl: 'Stolik: {venue}, {date} o {time}', en: 'A table: {venue}, {date} at {time}', it: 'Un tavolo: {venue}, {date} alle {time}' },
  /** One reaction to a story. An answer in words is said as it is. */
  moment: { pl: 'Reakcja na relację', en: 'Reacted to a story', it: 'Reazione a una storia' },
  draw: { pl: 'Losowanie. Zobacz, co wypadło', en: 'A draw. See who or what won', it: 'Sorteggio. Guarda cosa è uscito' },
} as const satisfies Record<string, L10n>;

/** The admin picks one and adds a sentence. The person concerned reads both. */
export const DECISION_REASONS: Record<DecisionReason, L10n> = {
  wrong_data: { pl: 'Dane się nie zgadzają', en: 'The details do not match', it: 'I dati non corrispondono' },
  no_proof: { pl: 'Nie wiemy, czy to Twój lokal', en: 'We could not confirm it is your venue', it: 'Non abbiamo potuto verificare che il locale sia tuo' },
  duplicate: { pl: 'Taki lokal już jest w TAPI', en: 'This venue is already on TAPI', it: 'Questo locale è già su TAPI' },
  not_a_venue: { pl: 'To nie jest miejsce dla gości', en: 'Not a place for guests', it: 'Non è un luogo aperto agli ospiti' },
  alcohol: { pl: 'Promuje alkohol', en: 'Promotes alcohol', it: 'Promuove alcolici' },
  offensive: { pl: 'Obraża innych', en: 'Offensive', it: 'Offensivo' },
  spam: { pl: 'Spam', en: 'Spam', it: 'Spam' },
  fake: { pl: 'Nieprawdziwe', en: 'Not genuine', it: 'Non autentico' },
  privacy: { pl: 'Narusza czyjąś prywatność', en: 'Violates someone’s privacy', it: 'Viola la privacy di qualcuno' },
  illegal: { pl: 'Łamie prawo', en: 'Against the law', it: 'Contro la legge' },
  terms: { pl: 'Łamie regulamin', en: 'Breaks the terms', it: 'Viola il regolamento' },
  other: { pl: 'Inny powód', en: 'Another reason', it: 'Altro motivo' },
};

/** The names of the admin's matters, also the text of `admin_queue_new`. */
export const QUEUE_KINDS: Record<QueueKind, L10n> = {
  venue: { pl: 'Lokal do sprawdzenia', en: 'Venue to check', it: 'Locale da verificare' },
  venue_claim: { pl: 'Ktoś prosi o swój lokal', en: 'Someone claims a venue', it: 'Qualcuno rivendica un locale' },
  venue_change: { pl: 'Zmiana danych lokalu', en: 'Venue details changed', it: 'Dati del locale modificati' },
  report: { pl: 'Zgłoszenie treści', en: 'Content report', it: 'Segnalazione' },
  stand_order: { pl: 'Zamówienie stojaka albo naklejek', en: 'Order of a stand or stickers', it: 'Ordine di espositore o adesivi' },
  billing: { pl: 'Prośba o plan', en: 'Plan request', it: 'Richiesta di un piano' },
  account_deletion: { pl: 'Usunięcie konta', en: 'Account deletion', it: 'Eliminazione account' },
};

/* ════════════════════════════════════════════════════════════ notifications ═══ */

/** Short names for {date} in notifications: „5 sty”. */
export const MONTHS: Record<Locale, readonly string[]> = {
  pl: ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  it: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
};

/**
 * The server fills `{…}` and stores the text in the recipient's language.
 * `topic`: which switch of the recipient silences the push; the inbox gets it anyway.
 *   a guest's switch (NotifyTopic) · 'biz.…' a switch of the team member for this venue
 *   'offers' only with the consent to offers, inbox included · 'always' cannot be switched off
 *   'follows' only for venues with the bell on, 'discover' only after a yes: without it nothing is written, not even to the inbox
 * `push: false`: inbox only. An empty `{text}` leaves no double space or loose full stop behind.
 * `to`: where it leads (`AppLink`), `own` = the link the admin chose.
 * A title has at most 40 characters, filled in: a locked phone shows no more. Names of venues and events go to the body.
 *
 * What stands in the braces: {date} „5 sty” (day and `MONTHS`), {time} „18:30”, both in the venue's time zone;
 * {points} of `points_adjusted` with its sign, „+50”; {name} the first name; {plan} „PRO”; {reason} from
 * DECISION_REASONS; {what} from ORDER_NAMES; {text} what a person wrote, cut to 120 characters, for `admin_queue_new` from QUEUE_KINDS.
 *
 * `room_message`: one inbox entry per room, moved up and rewritten; one push until the person opens the room.
 *
 * Conversations (`room_message`, `pair_message`, `crew_message`, `talk_mention`): one entry per conversation, whatever
 * the kind. A newer message rewrites it and it keeps its id, so on the lock screen the new one takes the place of the
 * old. The sound comes once until the person looks in; later ones and those at night (`TalkNight`) come silently.
 * A muted conversation sends no push; only `talk_mention` gets through, and only with `mentionsRing`.
 * A mention in an evening is `talk_mention` too. An answer to my message counts as a mention.
 */
export type NotificationTopic = NotifyTopic | 'biz.bookings' | 'biz.reviews' | 'biz.weeklyReport' | 'biz.taps' | 'biz.orders' | 'offers' | 'always';

export const NOTIFICATIONS: Record<
  NotificationKind,
  { topic: NotificationTopic; push: boolean; to: AppLink['to'] | 'own'; title: L10n; body: L10n }
> = {
  claim_refunded: {
    topic: 'points', push: false, to: 'points',
    title: { pl: 'Kupon wygasł, punkty wróciły', en: 'Coupon expired, points are back', it: 'Coupon scaduto, punti restituiti' },
    body: { pl: '{points} pkt za „{offer}” masz znowu na koncie.', en: '{points} pts for “{offer}” are back in your balance.', it: '{points} punti per “{offer}” sono di nuovo sul tuo saldo.' },
  },
  points_adjusted: {
    topic: 'points', push: true, to: 'points',
    title: { pl: 'Punkty: {points}', en: 'Points: {points}', it: 'Punti: {points}' },
    body: { pl: '{text}', en: '{text}', it: '{text}' },
  },
  booking_confirmed: {
    topic: 'bookings', push: true, to: 'booking',
    title: { pl: 'Rezerwacja przyjęta', en: 'Booking confirmed', it: 'Prenotazione confermata' },
    body: { pl: '{venue}, {date} o {time}. Do zobaczenia.', en: '{venue}, {date} at {time}. See you there.', it: '{venue}, {date} alle {time}. A presto.' },
  },
  booking_declined: {
    topic: 'bookings', push: true, to: 'booking',
    title: { pl: 'Tym razem brak miejsca', en: 'No room this time', it: 'Stavolta non c’è posto' },
    body: { pl: '{venue}, {date} o {time}. {text}', en: '{venue}, {date} at {time}. {text}', it: '{venue}, {date} alle {time}. {text}' },
  },
  booking_cancelled: {
    topic: 'bookings', push: true, to: 'booking',
    title: { pl: 'Lokal odwołał rezerwację', en: 'The venue cancelled your booking', it: 'Il locale ha annullato la prenotazione' },
    body: { pl: '{venue}, {date} o {time}. {text}', en: '{venue}, {date} at {time}. {text}', it: '{venue}, {date} alle {time}. {text}' },
  },
  booking_expired: {
    topic: 'bookings', push: true, to: 'booking',
    title: { pl: 'Lokal nie odpowiedział', en: 'No answer from the venue', it: 'Nessuna risposta dal locale' },
    body: { pl: '{venue}, {date} o {time}. Zadzwoń albo wybierz inny termin.', en: '{venue}, {date} at {time}. Call them or pick another time.', it: '{venue}, {date} alle {time}. Chiama o scegli un altro orario.' },
  },
  booking_reminder: {
    topic: 'bookings', push: true, to: 'booking',
    title: { pl: 'Dziś o {time} masz stolik', en: 'Your table is today at {time}', it: 'Oggi alle {time} hai un tavolo' },
    body: { pl: '{venue}. Coś Ci wypadło? Odwołaj, żeby zwolnić miejsce.', en: '{venue}. Change of plans? Cancel so someone else can sit down.', it: '{venue}. Cambio di programma? Annulla e libera il posto.' },
  },
  event_cancelled: {
    topic: 'bookings', push: true, to: 'event',
    title: { pl: 'Wydarzenie odwołane', en: 'Event cancelled', it: 'Evento annullato' },
    body: { pl: '„{event}”, {place}, {date}. Nie odbędzie się.', en: '“{event}”, {place}, {date}. It will not take place.', it: '“{event}”, {place}, {date}. Non si terrà.' },
  },
  event_reminder: {
    topic: 'bookings', push: true, to: 'event',
    title: { pl: 'Jutro, {date} o {time}', en: 'Tomorrow, {date} at {time}', it: 'Domani, {date} alle {time}' },
    body: { pl: '„{event}”, {place}. Masz to w zapisanych.', en: '“{event}”, {place}. It is on your saved list.', it: '“{event}”, {place}. È tra i tuoi salvati.' },
  },
  follow_offer: {
    topic: 'follows', push: true, to: 'venue',
    title: { pl: 'Nowa oferta w obserwowanych', en: 'New offer at a place you follow', it: 'Nuova offerta da un locale che segui' },
    body: { pl: '{venue}: {offer}', en: '{venue}: {offer}', it: '{venue}: {offer}' },
  },
  follow_event: {
    topic: 'follows', push: true, to: 'event',
    title: { pl: 'Nowe wydarzenie w obserwowanych', en: 'New event at a place you follow', it: 'Nuovo evento in un locale che segui' },
    body: { pl: '{venue}: „{event}”, {date} o {time}', en: '{venue}: “{event}”, {date} at {time}', it: '{venue}: “{event}”, {date} alle {time}' },
  },
  follow_story: {
    topic: 'follows', push: true, to: 'venue',
    title: { pl: 'Nowa relacja w obserwowanych', en: 'New story from a place you follow', it: 'Nuova storia da un locale che segui' },
    body: { pl: '{venue}. {text}', en: '{venue}. {text}', it: '{venue}. {text}' },
  },
  discover_venue: {
    topic: 'discover', push: true, to: 'venue',
    title: { pl: 'Nowe miejsce w Twoim guście', en: 'A new place you might like', it: 'Un posto nuovo che fa per te' },
    body: { pl: '{venue}. {kind}, {place}', en: '{venue}. {kind}, {place}', it: '{venue}. {kind}, {place}' },
  },
  discover_event: {
    topic: 'discover', push: true, to: 'event',
    title: { pl: 'Wydarzenie w Twoim guście', en: 'An event you might like', it: 'Un evento che fa per te' },
    body: { pl: '„{event}”, {place}, {date} o {time}', en: '“{event}”, {place}, {date} at {time}', it: '“{event}”, {place}, {date} alle {time}' },
  },
  town_open: {
    // Asked for by hand, comes once: taking the wish back is the switch.
    topic: 'always', push: true, to: 'venue',
    title: { pl: 'Jesteśmy już na miejscu', en: 'TAPI has arrived', it: 'TAPI è arrivata' },
    body: { pl: '{town}: pierwszy lokal to {venue}. Zajrzyj.', en: '{town}: the first place there is {venue}. Have a look.', it: '{town}: il primo locale è {venue}. Dai un’occhiata.' },
  },
  friend_joined: {
    topic: 'social', push: true, to: 'friends',
    title: { pl: '{name} jest już wśród znajomych', en: '{name} is now your friend', it: '{name} è tra i tuoi amici' },
    body: { pl: 'Załóżcie wspólny wieczór.', en: 'Plan a night out together.', it: 'Organizzate una serata insieme.' },
  },
  friend_ask: {
    topic: 'social', push: true, to: 'friends',
    title: { pl: '{name} chce być w znajomych', en: '{name} wants to be friends', it: '{name} vuole fare amicizia' },
    body: { pl: 'Zna Twój nick. Przyjmij albo odmów, o odmowie nikt się nie dowie.', en: 'They know your nickname. Say yes or no: nobody is told about a no.', it: 'Conosce il tuo nick. Accetta o rifiuta: di un no nessuno saprà nulla.' },
  },
  capsule_started: {
    topic: 'social', push: true, to: 'friends',
    title: { pl: '{name} zakłada z Tobą kapsułę', en: '{name} started a capsule with you', it: '{name} prepara una capsula con te' },
    body: { pl: '{capsule}. Dorzuć coś, zanim się zamknie.', en: '{capsule}. Put something in before it closes.', it: '{capsule}. Metti dentro qualcosa prima che si chiuda.' },
  },
  capsule_ready: {
    topic: 'social', push: true, to: 'friends',
    title: { pl: 'Kapsuła czeka na otwarcie', en: 'A capsule is ready to open', it: 'Una capsula si può aprire' },
    body: { pl: '{capsule}. Zobacz, co się w niej schowało.', en: '{capsule}. See what was hidden inside.', it: '{capsule}. Guarda cosa c’è dentro.' },
  },
  capsule_opened: {
    topic: 'social', push: true, to: 'friends',
    title: { pl: '{name} otwiera kapsułę', en: '{name} opened a capsule', it: '{name} ha aperto una capsula' },
    body: { pl: '{capsule}. Zajrzyj do środka.', en: '{capsule}. Take a look inside.', it: '{capsule}. Dai un’occhiata dentro.' },
  },
  group_ask: {
    topic: 'social', push: true, to: 'friends',
    title: { pl: '{name} chce dołączyć', en: '{name} wants to join', it: '{name} vuole unirsi' },
    body: { pl: '{room}. {text}', en: '{room}. {text}', it: '{room}. {text}' },
  },
  group_accepted: {
    topic: 'social', push: true, to: 'talk',
    title: { pl: 'Jesteś w grupie', en: 'You are in the group', it: 'Sei nel gruppo' },
    body: { pl: '{room}. Przywitaj się.', en: '{room}. Say hello.', it: '{room}. Saluta tutti.' },
  },
  room_message: {
    topic: 'social', push: true, to: 'room',
    title: { pl: '{room}', en: '{room}', it: '{room}' },
    body: { pl: '{name}: {text}', en: '{name}: {text}', it: '{name}: {text}' },
  },
  pair_message: {
    topic: 'social', push: true, to: 'talk',
    title: { pl: '{name}', en: '{name}', it: '{name}' },
    body: { pl: '{text}', en: '{text}', it: '{text}' },
  },
  crew_message: {
    topic: 'social', push: true, to: 'talk',
    title: { pl: '{room}', en: '{room}', it: '{room}' },
    body: { pl: '{name}: {text}', en: '{name}: {text}', it: '{name}: {text}' },
  },
  talk_mention: {
    topic: 'social', push: true, to: 'talk',
    title: { pl: '{room}', en: '{room}', it: '{room}' },
    body: { pl: '{name} do Ciebie: {text}', en: '{name} to you: {text}', it: '{name} a te: {text}' },
  },
  talk_added: {
    topic: 'social', push: true, to: 'talk',
    title: { pl: '{name} dodaje Cię do rozmowy', en: '{name} added you to a chat', it: '{name} ti aggiunge a una chat' },
    body: { pl: '{room}', en: '{room}', it: '{room}' },
  },
  room_photos: {
    topic: 'social', push: true, to: 'room',
    title: { pl: 'Zdjęcia odsłonięte', en: 'Photos unlocked', it: 'Foto sbloccate' },
    body: { pl: '{room}. Zobacz, jak było wczoraj.', en: '{room}. See what last night looked like.', it: '{room}. Guarda com’è andata ieri.' },
  },
  review_reply: {
    topic: 'social', push: true, to: 'venue',
    title: { pl: 'Odpowiedź na Twoją opinię', en: 'A reply to your review', it: 'Risposta alla tua recensione' },
    body: { pl: '{venue}: {text}', en: '{venue}: {text}', it: '{venue}: {text}' },
  },
  letter_reply: {
    topic: 'always', push: true, to: 'letters',
    title: { pl: 'Odpowiedź na Twoją wiadomość', en: 'A reply to your message', it: 'Risposta al tuo messaggio' },
    body: { pl: '{venue}: {text}', en: '{venue}: {text}', it: '{venue}: {text}' },
  },
  report_accepted: {
    topic: 'always', push: false, to: 'inbox',
    title: { pl: 'Twoje zgłoszenie było słuszne', en: 'Your report was right', it: 'La tua segnalazione era corretta' },
    body: { pl: 'Zajęliśmy się tym. Dzięki.', en: 'We have dealt with it. Thank you.', it: 'Ce ne siamo occupati. Grazie.' },
  },
  report_rejected: {
    topic: 'always', push: false, to: 'inbox',
    title: { pl: 'Sprawdziliśmy Twoje zgłoszenie', en: 'We checked your report', it: 'Abbiamo controllato la tua segnalazione' },
    body: { pl: 'Zostawiamy tę treść. {text}', en: 'We are keeping this content. {text}', it: 'Il contenuto resta online. {text}' },
  },
  content_removed: {
    topic: 'always', push: true, to: 'inbox',
    title: { pl: 'Usunęliśmy Twoją treść', en: 'We removed your content', it: 'Abbiamo rimosso un tuo contenuto' },
    body: { pl: '{reason}. {text}', en: '{reason}. {text}', it: '{reason}. {text}' },
  },
  broadcast: {
    topic: 'offers', push: true, to: 'own',
    title: { pl: '{title}', en: '{title}', it: '{title}' },
    body: { pl: '{body}', en: '{body}', it: '{body}' },
  },
  news: {
    topic: 'news', push: true, to: 'own',
    title: { pl: '{title}', en: '{title}', it: '{title}' },
    body: { pl: '{body}', en: '{body}', it: '{body}' },
  },
  email_changed: {
    topic: 'always', push: true, to: 'inbox',
    title: { pl: 'Masz nowy adres do logowania', en: 'You have a new sign-in address', it: 'Hai un nuovo indirizzo di accesso' },
    body: { pl: 'Teraz logujesz się przez {text}. To nie Ty? Napisz do nas od razu.', en: 'You now sign in with {text}. Not you? Write to us right away.', it: 'Ora accedi con {text}. Non sei stato tu? Scrivici subito.' },
  },
  quarter_uncovered: {
    topic: 'points', push: false, to: 'points',
    title: { pl: 'Nowy kawałek miasta', en: 'A new part of the city', it: 'Un nuovo pezzo di città' },
    body: { pl: '{venue}: mapa dookoła się odsłoniła. Odkryte części miasta: {text}.', en: '{venue}: the map around it is open now. Parts of the city uncovered: {text}.', it: '{venue}: la mappa intorno si è scoperta. Zone scoperte: {text}.' },
  },
  biz_booking_new: {
    topic: 'biz.bookings', push: true, to: 'biz_bookings',
    title: { pl: 'Rezerwacja: {date}, {time}', en: 'Booking: {date}, {time}', it: 'Prenotazione: {date}, {time}' },
    body: { pl: '{name}, liczba osób: {party}', en: '{name}, party of {party}', it: '{name}, persone: {party}' },
  },
  biz_booking_cancelled: {
    topic: 'biz.bookings', push: true, to: 'biz_bookings',
    title: { pl: 'Gość odwołał: {date}, {time}', en: 'Guest cancelled: {date}, {time}', it: 'Annullata dal cliente: {date}, {time}' },
    body: { pl: '{name}. Miejsca są znowu wolne: {party}', en: '{name}. Seats free again: {party}', it: '{name}. Posti di nuovo liberi: {party}' },
  },
  biz_review_new: {
    topic: 'biz.reviews', push: true, to: 'biz_reviews',
    title: { pl: 'Nowa opinia: {stars}/5', en: 'New review: {stars}/5', it: 'Nuova recensione: {stars}/5' },
    body: { pl: '{text}', en: '{text}', it: '{text}' },
  },
  biz_letter_new: {
    topic: 'biz.reviews', push: true, to: 'biz_letters',
    title: { pl: 'Wiadomość od: {name}', en: 'Message from {name}', it: 'Messaggio da {name}' },
    body: { pl: '{text}', en: '{text}', it: '{text}' },
  },
  biz_team_joined: {
    topic: 'always', push: false, to: 'biz_team',
    title: { pl: '{name} dołącza do zespołu', en: '{name} joined the team', it: '{name} è nel team' },
    body: { pl: '{venue}', en: '{venue}', it: '{venue}' },
  },
  biz_recommended: {
    topic: 'always', push: false, to: 'biz_venue',
    title: { pl: 'Inny lokal Was poleca', en: 'Another venue recommends you', it: 'Un altro locale vi consiglia' },
    body: { pl: '{other} ma {venue} na swojej wizytówce, wśród polecanych.', en: '{other} has {venue} on its page, among the places it recommends.', it: '{other} ha {venue} sulla sua scheda, tra i consigliati.' },
  },
  biz_venue_verified: {
    topic: 'always', push: true, to: 'biz_today',
    title: { pl: 'Jesteście na mapie', en: 'You are on the map', it: 'Siete sulla mappa' },
    body: { pl: '{venue}. Goście już Was widzą. Dodaj pierwszą ofertę.', en: '{venue}. Guests can see you now. Add your first offer.', it: '{venue}. Gli ospiti ora vi vedono. Aggiungi la prima offerta.' },
  },
  biz_venue_rejected: {
    topic: 'always', push: true, to: 'biz_venue',
    title: { pl: 'Popraw zgłoszenie lokalu', en: 'Your venue needs a correction', it: 'Correggi la richiesta del locale' },
    body: { pl: '{venue}. {reason}. {text}', en: '{venue}. {reason}. {text}', it: '{venue}. {reason}. {text}' },
  },
  biz_venue_suspended: {
    topic: 'always', push: true, to: 'biz_venue',
    title: { pl: 'Wizytówka zawieszona', en: 'Venue page suspended', it: 'Scheda del locale sospesa' },
    body: { pl: '{venue}. {reason}. {text}', en: '{venue}. {reason}. {text}', it: '{venue}. {reason}. {text}' },
  },
  biz_venue_restored: {
    topic: 'always', push: true, to: 'biz_today',
    title: { pl: 'Znowu na mapie', en: 'Back on the map', it: 'Di nuovo sulla mappa' },
    body: { pl: '{venue}. Wizytówka działa jak wcześniej.', en: '{venue}. Your page works as before.', it: '{venue}. La scheda funziona come prima.' },
  },
  biz_change_accepted: {
    topic: 'always', push: false, to: 'biz_venue',
    title: { pl: 'Nowe dane już widać', en: 'Your changes are live', it: 'I nuovi dati sono online' },
    body: { pl: '{venue}. Sprawdziliśmy nazwę i adres.', en: '{venue}. We checked the name and the address.', it: '{venue}. Abbiamo verificato nome e indirizzo.' },
  },
  biz_change_rejected: {
    topic: 'always', push: true, to: 'biz_venue',
    title: { pl: 'Zostają poprzednie dane', en: 'The previous details stay', it: 'Restano i dati precedenti' },
    body: { pl: '{venue}. {reason}. {text}', en: '{venue}. {reason}. {text}', it: '{venue}. {reason}. {text}' },
  },
  biz_trial_ending: {
    topic: 'biz.orders', push: true, to: 'biz_plan',
    title: { pl: 'Próba PRO trwa do {date}', en: 'Your PRO trial ends on {date}', it: 'La prova PRO finisce il {date}' },
    body: { pl: '{venue} przejdzie potem na BASE za 0 zł. Niczego nie pobierzemy.', en: '{venue} then moves to BASE for 0 zł. We will not charge anything.', it: '{venue} passerà poi a BASE, 0 zł. Non addebiteremo nulla.' },
  },
  biz_trial_ended: {
    topic: 'biz.orders', push: true, to: 'biz_plan',
    title: { pl: 'Koniec próby PRO', en: 'Your PRO trial is over', it: 'La prova PRO è finita' },
    body: { pl: '{venue} działa dalej na BASE. Nadmiarowe oferty czekają wstrzymane.', en: '{venue} keeps running on BASE. Extra offers are paused.', it: '{venue} continua con BASE. Le offerte in più sono in pausa.' },
  },
  biz_plan_ending: {
    topic: 'biz.orders', push: true, to: 'biz_plan',
    title: { pl: '{plan} działa jeszcze do {date}', en: '{plan} runs until {date}', it: '{plan} attivo ancora fino al {date}' },
    body: { pl: '{venue}. Chcesz dalej? Poproś o fakturę.', en: '{venue}. Want to keep it? Ask for an invoice.', it: '{venue}. Vuoi continuare? Chiedi la fattura.' },
  },
  biz_plan_ended: {
    topic: 'biz.orders', push: true, to: 'biz_plan',
    title: { pl: 'Koniec planu {plan}', en: 'Your {plan} plan is over', it: 'Il piano {plan} è finito' },
    body: { pl: '{venue} działa dalej na BASE. Nadmiarowe oferty czekają wstrzymane.', en: '{venue} keeps running on BASE. Extra offers are paused.', it: '{venue} continua con BASE. Le offerte in più sono in pausa.' },
  },
  biz_plan_active: {
    topic: 'biz.orders', push: true, to: 'biz_plan',
    title: { pl: '{plan} działa do {date}', en: '{plan} is active until {date}', it: '{plan} attivo fino al {date}' },
    body: { pl: '{venue}', en: '{venue}', it: '{venue}' },
  },
  biz_plan_rejected: {
    topic: 'biz.orders', push: true, to: 'biz_plan',
    title: { pl: 'Nie włączyliśmy planu {plan}', en: 'We did not activate {plan}', it: 'Non abbiamo attivato {plan}' },
    body: { pl: '{venue}. {text}', en: '{venue}. {text}', it: '{venue}. {text}' },
  },
  biz_stand_accepted: {
    topic: 'biz.orders', push: true, to: 'biz_stands',
    title: { pl: '{what}: mamy zamówienie', en: '{what}: we have your order', it: '{what}: ordine ricevuto' },
    body: { pl: 'Odezwiemy się z fakturą.', en: 'We will send you the invoice.', it: 'Ti invieremo la fattura.' },
  },
  biz_stand_shipped: {
    topic: 'biz.orders', push: true, to: 'biz_stands',
    title: { pl: '{what} w drodze', en: '{what} on the way', it: '{what} in viaggio' },
    body: { pl: '{venue}. {text}', en: '{venue}. {text}', it: '{venue}. {text}' },
  },
  biz_stand_cancelled: {
    topic: 'biz.orders', push: true, to: 'biz_stands',
    title: { pl: '{what}: zamówienie odwołane', en: '{what}: order cancelled', it: '{what}: ordine annullato' },
    body: { pl: '{venue}. {text}', en: '{venue}. {text}', it: '{venue}. {text}' },
  },
  biz_weekly_report: {
    topic: 'biz.weeklyReport', push: true, to: 'biz_results',
    title: { pl: 'Tydzień: wizyty {taps}, kupony {coupons}', en: 'This week: visits {taps}, coupons {coupons}', it: 'Settimana: visite {taps}, coupon {coupons}' },
    body: { pl: '{venue}. Nowi goście: {newGuests}', en: '{venue}. New guests: {newGuests}', it: '{venue}. Nuovi ospiti: {newGuests}' },
  },
  biz_month_report: {
    topic: 'biz.weeklyReport', push: true, to: 'biz_results',
    title: { pl: 'Raport miesiąca jest gotowy', en: 'Your monthly report is ready', it: 'Il report del mese è pronto' },
    body: { pl: '{venue}. Wizyty: {taps}, kupony: {coupons}, nowi goście: {newGuests}', en: '{venue}. Visits: {taps}, coupons: {coupons}, new guests: {newGuests}', it: '{venue}. Visite: {taps}, coupon: {coupons}, nuovi ospiti: {newGuests}' },
  },
  biz_taps: {
    topic: 'biz.taps', push: true, to: 'biz_today',
    title: { pl: 'Nowe wizyty: {taps}', en: 'New visits: {taps}', it: 'Nuove visite: {taps}' },
    body: { pl: '{venue}. Pierwszy raz: {newGuests}. Wzięte kupony: {coupons}.', en: '{venue}. First time here: {newGuests}. Coupons taken: {coupons}.', it: '{venue}. Prima volta: {newGuests}. Coupon presi: {coupons}.' },
  },
  admin_queue_new: {
    topic: 'always', push: true, to: 'admin_queue',
    title: { pl: 'Nowa sprawa w kolejce', en: 'New item in the queue', it: 'Nuovo caso in coda' },
    body: { pl: '{text}', en: '{text}', it: '{text}' },
  },
};

/** {what} in the messages about an order. */
export const ORDER_NAMES: Record<'stand' | 'stickers', L10n> = {
  stand: { pl: 'Stojak', en: 'Stand', it: 'Espositore' },
  stickers: { pl: 'Naklejki', en: 'Stickers', it: 'Adesivi' },
};

/* ═════════════════════════════════════════════════════════ what the DB knows ═══ */

/** Cities to choose in the profile. A city comes here on the day TAPI starts there. */
export const CITIES: Record<CityId, { name: L10n; center: LatLng }> = {
  krakow: { name: { pl: 'Kraków', en: 'Kraków', it: 'Cracovia' }, center: { lat: 50.0547, lng: 19.9452 } },
};

export const CITY = {
  name: 'Kraków',
  timezone: 'Europe/Warsaw',
  center: { lat: 50.0547, lng: 19.9452 },
  /** A pin outside is refused: [south, west, north, east]. */
  bounds: [49.96, 19.78, 50.13, 20.23],
} as const;

/**
 * Where TAPI can have venues. `bounds` ([south, west, north, east]) only catch a slip of the finger; whether a pin really belongs
 * here is decided by the nearest of our towns. `language` is offered to a guest who picks a town there.
 */
export const COUNTRIES: Record<CountryCode, { name: L10n; language: Locale; currency: Currency; timezone: string; bounds: readonly [number, number, number, number] }> = {
  PL: { name: { pl: 'Polska', en: 'Poland', it: 'Polonia' }, language: 'pl', currency: 'PLN', timezone: 'Europe/Warsaw', bounds: [48.9, 14.0, 55.0, 24.3] },
  IT: { name: { pl: 'Włochy', en: 'Italy', it: 'Italia' }, language: 'it', currency: 'EUR', timezone: 'Europe/Rome', bounds: [35.3, 6.5, 47.2, 18.7] },
};
export const TOWN = {
  /** Where everybody starts, and what a method without `town` plans. */
  first: 'pl-krakow',
  /**
   * The town of a point is the one with the smallest `distance − pull × √people` (kilometres): a big town reaches farther, but in the
   * middle of a suburb the suburb still wins. 0.007 gives Warsaw 9 km, Kraków 6 km, a town of 20 000 one kilometre.
   */
  pullKm: 0.007,
  /** A venue farther than this from every town of ours is abroad, or at sea. */
  reachKm: 25,
  /** Closest venues shown for a town that has none. */
  nearest: 6,
  /** Remembered on the phone. */
  recent: 5,
  /** Rows while typing a name. */
  found: 8,
} as const;

/** The sign of a venue: a square, shown from 24 px (a pin) to 160 px (the head of the card). */
export const LOGO = { px: 512, maxBytes: 512 * 1024 } as const;

/** Raise one when its document changes. `guest`: everyone is asked again. `biz`: asked with the next request of a venue. */
export const TERMS = { guest: '2027-01-01', biz: '2027-01-01' } as const;

/**
 * One key = one row of `app_config`. The database reads these rows, never numbers written into
 * functions. The migration that fills the table is generated from this object, never typed by hand.
 */
export const APP_CONFIG = {
  terms: TERMS,
  city: CITY,
  countries: COUNTRIES,
  town: TOWN,
  logo: LOGO,
  prices: PRICES,
  trial: TRIAL,
  renewal: RENEWAL,
  plans: PLANS,
  goal: GOAL,
  tap: TAP,
  points: POINTS,
  day_starts: DAY_STARTS,
  levels: LEVELS.map(({ level, from }) => ({ level, from })),
  fog: FOG,
  offer: OFFER,
  coupon: COUPON,
  daily: DAILY,
  booking: BOOKING,
  planner: PLANNER,
  fresh: FRESH,
  trait: TRAIT,
  traits: TRAITS,
  popular: POPULAR,
  recommend: RECOMMEND,
  cards: CARDS,
  follow: FOLLOW,
  discover: DISCOVER,
  remind: REMIND,
  friends: FRIENDS,
  handle: HANDLE,
  collection: COLLECTION,
  wish: { ...WISH, languageCodes: Object.keys(WISH_LANGUAGES) },
  cities: Object.keys(CITIES),
  room: ROOM,
  talk: TALK,
  film: FILM,
  moment: MOMENT,
  capsule: CAPSULE,
  group: GROUP,
  limits: LIMITS,
  queue_due_hours: QUEUE_DUE_HOURS,
  link_hosts: LINK_HOSTS,
  text: TEXT,
  letters: LETTERS,
  alcohol: ALCOHOL,
  interests: INTERESTS,
  decision_reasons: DECISION_REASONS,
  queue_kinds: QUEUE_KINDS,
  order_names: ORDER_NAMES,
  sticker_order: STICKER_ORDER,
  venue_ranks: VENUE_RANKS.map(({ key, from }) => ({ key, from })),
  menu_scan: MENU_SCAN,
  google: GOOGLE_CARD,
  months: MONTHS,
  stickers: STICKERS,
  poll_questions: POLL_QUESTIONS,
  talk_lines: TALK_LINES,
  notifications: NOTIFICATIONS,
} as const;
