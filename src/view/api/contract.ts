/**
 * TAPI data contract. The only truth about what the view can ask for and what it gets back.
 *
 * One method = one database function `public.api_<area>_<name>(p jsonb) returns jsonb`
 * (see `rpcName`) and one function in the demo engine. This file has no imports.
 *
 * VERSION 1, frozen. Only the lead changes it, with a line in the changelog of docs/KONTRAKT.md.
 *
 * Rules that hold everywhere:
 *  - Every key of a result is always present. "Nothing" is `null` or `[]`, never a missing key.
 *  - An optional argument may be left out. In a patch: left out = unchanged, `null` = clear.
 *  - The server reads only the arguments listed here and ignores every other key.
 *  - Prices, points, limits and expiry are decided by the server (numbers: config/business.ts).
 *  - Points balances and coupons are settled before they are returned: a coupon that ran out
 *    has already been refunded in the answer you are reading.
 *  - A write may arrive twice (double tap, lost answer). Methods marked `once` in METHODS remember
 *    the key of the call; all others are safe to repeat: setting what is already set changes nothing
 *    and sends no second message, cancelling a cancelled thing returns it, removing what is not
 *    there succeeds.
 *  - What a person did keeps its `VenueRef` after the venue is gone (visits, coupons, bookings,
 *    points, messages): the server keeps the name, `venues.get` answers `not_found`.
 *  - Links given by an owner or the admin are `https://` only, hosts as in LINK_HOSTS (config/business.ts).
 */

export const CONTRACT_VERSION = 1;

/* ═══════════════════════════════════════════════════════════════ primitives ═══ */

/** Opaque. Never parse it, never show it. */
export type Id = string;
/** A moment, always UTC with `Z`: "2026-12-30T18:05:00.000Z". */
export type Iso = string;
/** A calendar day in the venue's time zone: "2026-12-30". */
export type DateKey = string;
/** A wall-clock time in the venue's time zone: "18:30", from "00:00" to "23:59". */
export type HHmm = string;
/**
 * Money: a whole number of the smallest coin of a currency: grosze, or cents where the venue is in Italy. Which one is said by
 * `VenueRef.currency` (events, plans: their own `currency`), and `useFormat().money(price, { currency })` writes it.
 * What TAPI itself sells (plans, stands) is always in złoty.
 */
export type Grosze = number;
export type Currency = 'PLN' | 'EUR';
export type Points = number;

export type Locale = 'pl' | 'en' | 'it';

/**
 * Text written by an owner or the admin. All three keys are always present, "" = not translated.
 * Where a text is required, `pl` is required: `invalid` with the field "title.pl".
 */
export interface L10n {
  pl: string;
  en: string;
  it: string;
}

/** The one fallback rule: the reader's language, otherwise Polish. */
export function pickText(text: L10n, locale: Locale): string {
  return text[locale].trim() || text.pl;
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** Where TAPI can have venues. A new country = a row in `COUNTRIES` (config/business.ts) and its towns (supabase/towns). */
export type CountryCode = 'PL' | 'IT';
/** From our own list of towns, for example "it-bologna". Never build it by hand and never show it. */
export type TownId = string;
export interface TownRef {
  id: TownId;
  /** The name of the town itself in `pl` when a language has no name of its own: `useFormat().pick(town.name)`. */
  name: L10n;
  country: CountryCode;
}
/** A town with at least 1000 people. From GeoNames (CC BY 4.0). */
export interface Town extends TownRef {
  region: L10n;
  /** The middle of the town, to about a kilometre. */
  lat: number;
  lng: number;
  timezone: string;
  /** About how many people live there: good for the order of a list, not to be printed as a fact. */
  people: number;
}
/** What there is in a town now. One question for the head of the city screen. */
export interface TownNow {
  town: Town;
  venues: number;
  /** Events still to come. */
  events: number;
  /**
   * Only when `venues` is 0: the closest public venues, at most `TOWN.nearest`. `fromM` is a straight line from the middle of the
   * town (not from the guest), `venue.town` says where that is: „Kraków · 14 km stąd”.
   */
  nearest: { venue: VenueCard; fromM: number }[];
  /** I have asked to be told when TAPI comes here (`profile.wish` with `town`). Then `town_open` comes. Without an account: false. */
  wished: boolean;
}

/** Lists that grow. Order is fixed per method; `cursor: null` = that was the last page. */
export interface Page<T> {
  items: T[];
  cursor: string | null;
}
export interface Paged {
  cursor?: string;
  /** Default 20, at most 50. */
  limit?: number;
}

/**
 * Where a file lives. Turn it into an address only with `api.media.url(ref)`.
 *   "public/…"  storage, anyone may see it
 *   "private/…" storage, needs a signed address (room photos, verification documents)
 *   "film/…"    storage, a film anyone may see
 *   "asset/…"   bundled with the view (sample data)
 * The path is random and never contains the id of a person.
 */
export type MediaRef = string;

export interface Photo {
  id: Id;
  ref: MediaRef;
  width: number;
  height: number;
  /** Dominant colour "#rrggbb", shown until the file arrives. */
  color: string;
  /** The point that must stay in view when cropped, 0–1. */
  focal: { x: number; y: number };
  /** How much closer a window looks, 1–3. Left out = 1. Counted while sending, the owner can change it. */
  zoom?: number;
  /** The colour of the picture itself, 0–359. `null` = only greys, skin and wood; left out = an older photo, not counted. */
  hue?: number | null;
  /** What was cut out of it, for the front of the window. */
  cut?: PhotoCut | null;
  /** Left out or `null`: a photograph sent by the venue. Otherwise its `label` and author stand under it wherever it is shown large. */
  source?: PhotoSource | null;
  /** What is in it, for those who do not see it. */
  about?: L10n | null;
}
/** What a picture is and where it comes from, when the venue has not put it here itself. */
export interface PhotoSource {
  /** `mood`: another place, chosen by us. `render`: this place or its dish, drawn by a computer. `place`: a photograph of this place or its street, on a free licence or given by the venue. */
  kind: 'mood' | 'render' | 'place';
  /** „zdjęcie poglądowe”, „wizualizacja wnętrza”. */
  label: L10n;
  author: string | null;
  /** „CC BY-SA 4.0”: stands next to the author. */
  license?: string | null;
  /** The page it comes from. */
  url: string | null;
}
/** Middle (in parts of the window, 0–1) and width (in widths of the window) of a thing in front of it. */
export type CutPose = readonly [x: number, y: number, width: number];
/** A thing without its background: a transparent PNG or WebP, sent with the purpose `cut`. */
export interface PhotoCut {
  ref: MediaRef;
  width: number;
  height: number;
  /** Where it lies in its own photograph: left, top and width in parts of it. It then covers itself exactly. */
  at?: { x: number; y: number; w: number };
  /** From this height of the window down (0–1) it stays behind the frame, as if it grew out of it. */
  behind?: number;
  /** For a thing from another picture: where it stands in the pin and in the open window. */
  pose?: { pin: CutPose; full: CutPose };
}
/** A file already sent with `api.media.upload`, described for the method that attaches it. */
export type NewPhoto = Omit<Photo, 'id'>;

/**
 * A film in a story, at most `FILM.seconds` long: H.264 in an mp4, sent with `api.media.uploadFilm`. Its first picture is
 * the `photo` of the same story, so whoever does not play films shows that one and loses nothing.
 */
export interface Film {
  ref: MediaRef;
  seconds: number;
  /** As it is watched, standing or lying. */
  width: number;
  height: number;
  /** There is something to hear: draw the button of the sound. */
  sound: boolean;
}

/* ═══════════════════════════════════════════════════════════════════ errors ═══ */

export interface ErrorDetails {
  /** No session. The view opens the sign-in sheet and repeats the call afterwards. */
  not_signed_in: Record<string, never>;
  not_allowed: {
    reason:
      /** Signed in, but the current terms are not accepted yet. */
      | 'terms'
      /** The account is blocked. */
      | 'blocked'
      /** Not a member of this venue, not its owner, or not an admin. */
      | 'role'
      /** The phone is too far from the venue. */
      | 'too_far'
      /** A review needs a tap in that venue first. */
      | 'needs_tap'
      /** Nobody reviews a venue they work in. */
      | 'own_venue'
      /** The plan of the venue does not include this at all (its limit is 0). Above a limit it is `limit`. */
      | 'plan'
      /** Switched off by a feature flag or by the venue. */
      | 'off'
      /** This change is not possible from the current state. */
      | 'state'
      /** The offer is for somebody else: for a first visit, or from a later one (`Offer.audience`). */
      | 'audience'
      /** Younger than `LIMITS.minAge`. */
      | 'age';
  };
  not_found: Record<string, never>;
  /** Keyed by the argument, nested ones with a dot: "discount.lowest30Grosze". */
  invalid: { fields: Record<string, InvalidReason> };
  limit: { what: LimitName; max: number; retryAt: Iso | null };
  too_soon: { nextAt: Iso };
  expired: { at: Iso | null };
  already_used: { at: Iso | null };
  no_points: { need: Points; have: Points };
  /** `words` are the matched words as they were typed. */
  alcohol: { field: string; words: string[] };
  closed: { opensAt: Iso | null };
  full: { left: number };
  conflict: {
    reason:
      /** A venue with this name already stands here; `id` is that venue. */
      | 'duplicate_venue'
      /** Someone already runs this venue. */
      | 'already_claimed'
      /** An open request of this kind exists; `id` is that request. */
      | 'already_open'
      /** The last owner of a venue, or the last admin, cannot leave. */
      | 'last_one'
      /** The trial was used before. */
      | 'trial_used'
      /** The person already belongs here. */
      | 'already_member'
      /** The undo window is over. */
      | 'too_late'
      /** Somebody changed it in the meantime: read it again. */
      | 'changed'
      /** Somebody else has this nick or this e-mail. */
      | 'taken';
    id: Id | null;
  };
  /** Never sent by the server: the client found no connection. */
  offline: Record<string, never>;
  /** Anything unexpected. `ref` lets us find it in the logs. */
  server: { ref: string | null };
}

export type InvalidReason =
  | 'required'
  | 'too_short'
  | 'too_long'
  | 'too_small'
  | 'too_big'
  | 'format'
  | 'in_past'
  | 'too_far_ahead'
  | 'unknown';

export type LimitName =
  | 'taps'
  | 'claims'
  | 'offer_per_guest'
  | 'bookings'
  | 'code_attempts'
  | 'messages'
  | 'photos'
  | 'films'
  | 'offers'
  | 'events'
  | 'stories'
  | 'team'
  | 'venues'
  | 'menu_items'
  | 'rooms'
  | 'members'
  | 'friends'
  | 'plans'
  | 'reports'
  | 'exports'
  | 'broadcasts'
  | 'menu_scans'
  | 'requests'
  /** Crews one person is in, or conversations pinned to the top. */
  | 'talks'
  /** Venues one person follows. */
  | 'follows'
  /** Other venues one venue recommends. */
  | 'recommended'
  /** Questions about a nick, and friend requests that wait for an answer. */
  | 'lookups'
  | 'friend_asks'
  | 'collections'
  | 'wishes'
  /** Stories of mine in one day, capsules that are not open yet, what one person puts into one of them. */
  | 'moments'
  | 'capsules'
  | 'capsule_things'
  /** Open groups one person leads, and requests to join that wait for an answer. */
  | 'groups'
  | 'group_asks';

export type ErrorCode = keyof ErrorDetails;

/** The only thing `api.call`, `api.auth` and `api.media` ever reject with. */
export class ApiError<C extends ErrorCode = ErrorCode> extends Error {
  readonly code: C;
  readonly details: ErrorDetails[C];
  constructor(code: C, details: ErrorDetails[C]) {
    super(code);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
  }
}

/** `if (isApiError(e, 'too_soon')) e.details.nextAt` */
export function isApiError<C extends ErrorCode = ErrorCode>(
  error: unknown,
  code?: C,
): error is ApiError<C> {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

/**
 * How a database function reports a failure. The client turns both forms into `ApiError`.
 *
 * 1. The usual way, everything the function wrote is rolled back:
 *    `raise exception using errcode = 'P0001', message = '<ErrorCode>', detail = '<details as JSON>'`
 * 2. Only for the wrong code in methods marked `counted` in METHODS, because a failed attempt has to
 *    be remembered: return this object instead of raising. Their other failures are raised as usual.
 */
export interface WireFailure {
  error: { [C in ErrorCode]: { code: C; details: ErrorDetails[C] } }[ErrorCode];
}

/* ═════════════════════════════════════════════════════════ people and session ═══ */

export type InterestId =
  | 'coffee'
  | 'breakfast'
  | 'dinner'
  | 'street_food'
  | 'sweets'
  | 'live_music'
  | 'clubs'
  | 'art'
  | 'cinema'
  | 'markets'
  | 'books'
  | 'vinyl'
  | 'pizza'
  | 'ice_cream'
  | 'drinks'
  | 'dates'
  | 'beauty'
  | 'trips'
  | 'sights';

/** Where somebody heard of TAPI. `sticker` = a stand or a sticker in a venue, `venue` = the people who work there. */
export type HeardFrom = 'friend' | 'instagram' | 'tiktok' | 'sticker' | 'venue' | 'other';
/** „Z kim najczęściej wychodzisz?” */
export type GoesWith = 'friends' | 'partner' | 'family' | 'alone' | 'work';

/** What another person may see of you. Nothing more ever leaves the server. */
export interface Person {
  id: Id;
  /** As the person wrote it. Strangers (reviews, coupons, shared plans) get only its first word. */
  name: string;
  /** A photograph, or a face drawn in the app: `isFace()` in config/face.ts. `useMedia` and `<Person>` show both. */
  avatar: MediaRef | null;
}

/** `name` is "" only until the terms are accepted for the first time. */
export interface Me extends Person {
  email: string;
  locale: Locale;
  interests: InterestId[];
  createdAt: Iso;
  /** Until true, only methods marked `always` work for this account. */
  termsAccepted: boolean;
  /** Voluntary consent to offers sent to the phone. Never required for anything. */
  offersConsent: boolean;
  privacy: Privacy;
  isAdmin: boolean;
  /** Blocked: the person can still read why, export and delete the account. */
  blocked: Statement | null;
  /**
   * The account is waiting to be deleted. `chosen`: the person took the 30 days to change their mind (`account.delete`
   * with `when: 'later'`); `venue`: the only owner of a venue, the admin closes that first.
   */
  deletion: { requestedAt: Iso; dueAt: Iso; why?: 'chosen' | 'venue' } | null;
  /** The nick, without "@", in small letters. `null` = nobody finds me by it. */
  handle?: string | null;
  /** Private: only I see it. The booking form starts with it, the venue gets it only with a booking. */
  phone?: string | null;
  /** Where the app starts, one of `CITIES` in config/business.ts. The older way to say it: `krakow` when `town` is Kraków, otherwise `null`. */
  city?: CityId | null;
  /** The town I chose last, on any phone. `null` = never chosen. Private. */
  town?: Town | null;
  /** Private. The year alone: it answers „16?” when the account starts and „18?” at events for adults, and nothing else. */
  birthYear?: number | null;
  /** Private: only I see it, no venue and no friend. `null` = not given. */
  surname?: string | null;
  /** Private. The panel gets only how many people said the same (`AdminCrowd.heardFrom`). `null` = not said. */
  heardFrom?: HeardFrom | null;
  /** The face I drew last, also while a photograph is shown: the next drawing starts from it. */
  look?: string | null;
  /** One or two sentences that my friends see on my page (`FriendPage.about`). */
  about?: string | null;
  /** Private. Its year is always `birthYear`. */
  birthday?: DateKey | null;
  /** Private, counted like `heardFrom`. The day planner starts with that many people. `null` = not said. */
  goesWith?: GoesWith | null;
  /** „Gdzie mieszkasz?”. Private, counted like `heardFrom`. Not the town on the screen, that is `town`. `null` = not said. */
  home?: Town | null;
}

/** Cities where TAPI works. */
export type CityId = 'krakow';

export interface Privacy {
  /** Default false: friends do not see where you were. */
  friendsSeeVisits: boolean;
  /** Default true. */
  inFriendsRanking: boolean;
  /** Default true, but it means something only with a nick: whoever types exactly `Me.handle` may ask to be my friend. */
  findableByHandle?: boolean;
  /** Default true: how many places I have been to, on my page and in the ranking. A number, never the names. */
  friendsSeePlaces?: boolean;
}

/** What is waiting behind the tab Znajomi. The number on it: `talks + asks`. */
export interface FriendsBadge {
  /** Conversations with something unread, as `TalkList.unread`. */
  talks: number;
  /** In one of them somebody mentions me or answers me. */
  called: boolean;
  /** Friend requests waiting for my answer. */
  asks: number;
  /** People who want to join a group I lead. */
  groupAsks?: number;
  /** Capsules I can open now. */
  capsules?: number;
}
/** The small numbers of the profile, so that no list has to be read for them. */
export interface ProfileCounts {
  savedVenues: number;
  savedEvents: number;
  collections: number;
  /** Active now. */
  coupons: number;
  plans: number;
  /** Bookings still ahead. */
  bookings: number;
  /** Different places with my tap, as `PointsSummary.places`. */
  places: number;
  friends: number;
}
/** A place kept in a list of my own. Only I see it. */
export interface Collection {
  id: Id;
  name: string;
  /** Places that are gone are left out. In the order they were put in, the newest last. */
  venues: VenueRef[];
  updatedAt: Iso;
}
export interface CollectionDetail extends Omit<Collection, 'venues'> {
  venues: VenueCard[];
}
/** „Brakuje mojego miasta / języka”, „Zaproś ten lokal”. One person counts once for one thing. */
export type WishKind = 'city' | 'language' | 'venue';
export interface Wish {
  kind: WishKind;
  /** city: the name as typed. language: a code from `WISH_LANGUAGES` in config/business.ts. venue: its name. */
  value: string;
  /** Only of a venue. */
  venueId?: Id;
  at: Iso;
}
export interface WishCount {
  kind: WishKind;
  value: string;
  people: number;
  lastAt: Iso;
}
/** One phone or browser where the account is signed in. Neither an address nor a place is kept or shown. */
export interface Device {
  id: Id;
  type: 'iphone' | 'ipad' | 'android' | 'computer' | 'other';
  /** The app itself, or a browser. */
  app: boolean;
  /** The one asking. */
  current: boolean;
  signedInAt: Iso;
  /** To the hour. */
  lastSeenAt: Iso;
}

/** A decision with its reason, as shown to the person it concerns. */
export interface Statement {
  reason: DecisionReason;
  text: string;
  at: Iso;
}

export type DecisionReason =
  | 'wrong_data'
  | 'no_proof'
  | 'duplicate'
  | 'not_a_venue'
  | 'alcohol'
  | 'offensive'
  | 'spam'
  | 'fake'
  | 'privacy'
  | 'illegal'
  | 'terms'
  | 'other';

export type FlagKey =
  | 'bookings'
  | 'planner'
  | 'stories'
  | 'friends'
  | 'rooms'
  | 'room_photos'
  | 'reviews'
  | 'menu_scan'
  | 'vip'
  | 'biz_signup'
  /** Google's own card inside the app. Off = the same button opens Google Maps. */
  | 'google';
export type Flags = Record<FlagKey, boolean>;

export interface Session {
  me: Me | null;
  /** Runs at least one venue, or waits for a decision about one. */
  hasVenues: boolean;
  /** Unread notifications. */
  unread: number;
  flags: Flags;
  /** Versions that must be accepted now: by everyone, and by whoever runs a venue. */
  terms: { guest: string; biz: string };
  /** Server time: count down against it, not against the phone's clock. */
  now: Iso;
}

/* ─── notifications ─── */

/** What the person can switch on and off. Offers are the separate consent, account matters always arrive. */
export type NotifyTopic = 'bookings' | 'points' | 'social' | 'follows' | 'discover' | 'news';
/** Both engines always answer all the keys. */
export type NotifyPrefs = Record<'bookings' | 'points' | 'social', boolean> & {
  /** News of the venues I follow with the bell on. Starts on: it does nothing until the first bell. */
  follows?: boolean;
  /** „Nowe miejsca i wydarzenia z tego, co lubię”. Starts off: switching it on is the consent. */
  discover?: boolean;
  /** „Nowości w TAPI”, at most once a month. Starts off: switching it on is the consent. */
  news?: boolean;
};

export type NotificationKind =
  // guest
  | 'claim_refunded'
  | 'points_adjusted'
  | 'booking_confirmed'
  | 'booking_declined'
  | 'booking_cancelled'
  | 'booking_expired'
  | 'booking_reminder'
  | 'event_cancelled'
  | 'event_reminder'
  | 'follow_offer'
  | 'follow_event'
  | 'follow_story'
  | 'discover_venue'
  | 'discover_event'
  /** The first venue in a town I asked for („Daj znać, gdy tu będziecie”). Once, and the wish is done. */
  | 'town_open'
  | 'friend_joined'
  /** Somebody who knows my nick asks to be my friend. */
  | 'friend_ask'
  /** Somebody started a capsule with me: there is time to put something in. */
  | 'capsule_started'
  | 'capsule_ready'
  | 'capsule_opened'
  | 'group_ask'
  | 'group_accepted'
  | 'room_message'
  | 'room_photos'
  | 'pair_message'
  | 'crew_message'
  | 'talk_mention'
  | 'talk_added'
  | 'review_reply'
  /** A venue answered my private message. */
  | 'letter_reply'
  | 'report_accepted'
  | 'report_rejected'
  | 'content_removed'
  | 'broadcast'
  /** „Nowości w TAPI”. */
  | 'news'
  /** To the phones that are signed in: the address of the account is a different one now. */
  | 'email_changed'
  /** A first visit uncovered a new quarter of the map. In the inbox only, it never rings. */
  | 'quarter_uncovered'
  // business
  | 'biz_booking_new'
  | 'biz_booking_cancelled'
  | 'biz_review_new'
  /** A guest wrote to the venue, only to the venue. */
  | 'biz_letter_new'
  | 'biz_team_joined'
  | 'biz_recommended'
  | 'biz_venue_verified'
  | 'biz_venue_rejected'
  | 'biz_venue_suspended'
  | 'biz_venue_restored'
  | 'biz_change_accepted'
  | 'biz_change_rejected'
  | 'biz_trial_ending'
  | 'biz_trial_ended'
  | 'biz_plan_ending'
  | 'biz_plan_ended'
  | 'biz_plan_active'
  | 'biz_plan_rejected'
  | 'biz_stand_accepted'
  | 'biz_stand_shipped'
  | 'biz_stand_cancelled'
  | 'biz_weekly_report'
  | 'biz_month_report'
  | 'biz_taps'
  // admin
  | 'admin_queue_new';

/** Where the admin's message to guests can lead. */
export type BroadcastLink = { to: 'venue'; venueId: Id } | { to: 'event'; eventId: Id } | { to: 'points' | 'coupons' | 'city' };
/** Where a tap on a notification (or on a push) leads. Which kind leads where: `to` in NOTIFICATIONS. */
export type AppLink =
  | BroadcastLink
  | { to: 'booking'; bookingId: Id }
  | { to: 'claim'; claimId: Id }
  | { to: 'room'; roomId: Id }
  /** Any conversation; for an evening `talkId` is its `roomId`. */
  | { to: 'talk'; talkId: Id }
  /** The tab Znajomi. When it says more: on this capsule, on the people who want to join this group. */
  | { to: 'friends'; capsuleId?: Id; groupId?: Id }
  /** My private conversation with a venue, on its page. */
  | { to: 'letters'; venueId: Id }
  | { to: 'inbox' }
  /** Opens the day and lights up this booking. */
  | { to: 'biz_bookings'; venueId: Id; date: DateKey; bookingId: Id }
  | { to: 'biz_today' | 'biz_reviews' | 'biz_letters' | 'biz_team' | 'biz_plan' | 'biz_stands' | 'biz_results' | 'biz_venue' | 'biz_settings'; venueId: Id }
  | { to: 'admin_queue' };

/** A push carries `{ id, link }` of its notification: open the link, then `inbox.markRead`. */
export interface Notification {
  id: Id;
  kind: NotificationKind;
  /** Already in the recipient's language (templates: NOTIFICATIONS in config/business.ts). */
  title: string;
  body: string;
  at: Iso;
  read: boolean;
  link: AppLink;
}

/* ═══════════════════════════════════════════════════════════════════ venues ═══ */

export type VenueKind =
  | 'cafe'
  | 'sweets'
  | 'restaurant'
  | 'bar'
  | 'club'
  | 'culture'
  | 'shop'
  | 'beauty'
  | 'stay'
  | 'other';

export type Mood = 'calm' | 'foodie' | 'culture' | 'party' | 'romantic' | 'outdoors';

/** What a place is known for. A closed list the owner picks from (`TRAITS` in config/business.ts), so it can be a filter. */
export type VenueTrait =
  | 'specialty_coffee'
  | 'all_day_breakfast'
  | 'own_bakery'
  | 'plant_based'
  | 'gluten_free'
  | 'late_kitchen'
  | 'natural_wine'
  | 'cocktails'
  | 'alcohol_free'
  | 'live_music'
  | 'vinyl'
  | 'board_games'
  | 'handmade'
  | 'second_hand'
  | 'garden'
  | 'view'
  | 'dogs'
  | 'kids'
  | 'laptops'
  | 'step_free';

/** 1 = Monday … 7 = Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/**
 * Belongs to the day it opens on. `close` ≤ `open` means it ends the next day:
 * 17:00–03:00 on Friday runs until Saturday 03:00. `close` = `open` is a full 24 hours.
 */
export interface HoursRange {
  open: HHmm;
  close: HHmm;
}
/** At most 3 ranges a day, `[]` = closed that day. */
export type WeekHours = Record<Weekday, HoursRange[]>;
/** Replaces the weekday's ranges on that one date. */
export interface HoursException {
  date: DateKey;
  ranges: HoursRange[];
  note: L10n | null;
}
export interface OpenState {
  open: boolean;
  /** When it closes, if open. `null` while open = open around the clock. */
  closesAt: Iso | null;
  /** The next opening within 7 days, if closed. */
  opensAt: Iso | null;
  /**
   * `no_hours`: the owner gave no hours. Say "godziny nieznane", never "zamknięte".
   * `holiday`: a public holiday, and this place from our list has told only its usual week. `eve`: it is shut now, and tomorrow is
   * such a day. Say "zadzwoń", never an hour. Both come with `open: false` and without hours.
   */
  why: 'hours' | 'exception' | 'closed_today' | 'no_hours' | 'holiday' | 'eve';
}

export interface VenueRef {
  id: Id;
  /** For addresses: `makeLink('venue', slug)`. Never changes, not even with the name. */
  slug: string;
  name: string;
  kind: VenueKind;
  cover: Photo | null;
  /** The hue it is painted in, 0–359: chosen by the owner, otherwise that of the cover. `null` = that of its kind. */
  hue?: number | null;
  /* Added on 31.12.2026, always sent. */
  /** A square picture, `color` is that of its corners. `null` = none: draw the first letter in the hue of the venue, the same shape and size. */
  logo?: Photo | null;
  /** Of every price this venue gives. */
  currency?: Currency;
  /**
   * From our list: a real place, described from what it says about itself in public, and nobody of it is in TAPI yet. It has no
   * stand, points, rewards, bookings, stories and opinions: show none of them, not even as an empty field. See `VenueDetail.listing`.
   */
  listed?: boolean;
  /** Invented for the demo: „Przykład” stands beside its name. */
  sample?: boolean;
  /** What it calls itself, „Restauracja i pizzeria”, instead of the name of the kind. `null` = the name of the kind. */
  kindName?: L10n | null;
}

/** Enough to call and to walk there. */
export interface VenueContact extends VenueRef {
  address: string;
  lat: number;
  lng: number;
  phone: string | null;
}

/** A visiting card: every way to reach a venue at once. All of it was written by the venue itself, none comes from Google. */
export interface ContactCard extends VenueContact {
  tagline: L10n;
  district: string | null;
  open: OpenState;
  distanceM: number | null;
  /** Only when the owner wants guests to see it. */
  email: string | null;
  links: VenueLinks;
  saved: boolean;
  /** „Dane podaje lokal, zmienione 5 sty”. `null` = never since it was added. */
  updatedAt: Iso | null;
  /** Only when `listed`: the day somebody last compared the data with the source. */
  checkedOn?: string | null;
  town?: TownRef | null;
}

export interface VenueCard extends VenueRef {
  tagline: L10n;
  address: string;
  district: string | null;
  lat: number;
  lng: number;
  priceLevel: 1 | 2 | 3 | null;
  moods: Mood[];
  open: OpenState;
  /** `null` until the first review. */
  rating: { average: number; count: number } | null;
  /** In a straight line. `null` when the guest gave no location: then show no distance at all. */
  distanceM: number | null;
  /** The offer to show first: live and usable today, the cheapest, then the newest. */
  offer: { id: Id; title: L10n; cost: Points } | null;
  stories: 'none' | 'seen' | 'new';
  takesBookings: boolean;
  /** Paid highlight: always shown with the word „Reklama”. */
  sponsored: boolean;
  /** The reader's own. Without an account: false, 0. */
  saved: boolean;
  visits: number;
  /* Added on 31.12.2026. Optional only so that older code still compiles: both engines always send them. */
  /** In the order of the closed list, at most `TRAIT.max`. */
  traits?: VenueTrait[];
  /** I follow it. The bell stands in `VenueDetail.my.followNotify`. */
  followed?: boolean;
  /** I work there: „Twój lokal”. */
  mine?: boolean;
  /** On the map for at most `FRESH.venueDays` days: „Nowe”. */
  isNew?: boolean;
  /** Enough different guests lately to be compared with others (`POPULAR`). Never a number. */
  popular?: boolean;
  /** Counted from the pin: a venue in a suburb belongs to the suburb. */
  town?: TownRef | null;
  /** It lives from selling alcohol: only in lists, on the map and in the search. Never picked, drawn, planned or advertised. */
  alcohol?: boolean;
}

/** What we know about a place from our list (`VenueRef.listed`), and from where. Gone on the day somebody of it takes the card over. */
export interface VenueListing {
  /** „Dane ze strony lokalu, sprawdzone 31 grudnia”. */
  checkedOn: DateKey;
  /** Its own pages first. */
  sources: { name: string; url: string }[];
  /** The whole name, when the card carries a shorter one. */
  fullName: string | null;
  /** Stands beside the hours, and instead of them when `open.why` is `no_hours`. */
  hoursNote: L10n | null;
  /** Which part of the year it is open, as far as it says. `null` = the whole year, or nothing to say. */
  seasonNote?: L10n | null;
  /** Where the prices come from, or why there are none. Stands under the menu. */
  menuNote: L10n | null;
  /** All of the menu is here. Left out = only a part of it, and the page says so. */
  menuWhole?: boolean;
  /** How the place itself takes bookings or sells tickets. */
  booking: { url: string | null; note: L10n | null } | null;
  phone2: string | null;
  /** The pin may be a hundred metres off: say „mniej więcej tutaj”. */
  approx: boolean;
}

/** A part of the year with hours of its own, in a file. The first that fits a day counts; without one the usual `week` holds. */
export interface ListedSeason {
  /** „03-01”: month and day, both ends belong to it. `from` after `to` = over New Year. */
  from: string;
  to: string;
  /** As `ListedInput.week`: a day left out or `[]` = shut. `null`, for the whole or for one day = nobody has told us: „zapytaj w lokalu”. */
  week: Partial<Record<Weekday, [open: string, close: string][] | null>> | null;
}
/** A picture of such a place, in a file. Nothing is fetched: the file brings what the app has to say about it. */
export interface ListedPicture {
  id: string;
  /** Under our own address (`config/foto.ts`): „foto/cieszyn/wieza-1-a1b2c3.avif”. Never a picture on somebody else’s page. */
  ref: string;
  w: number;
  h: number;
  /** „#rrggbb”, until the picture arrives. */
  color: string;
  focal?: { x: number; y: number } | null;
  /** Left out = `mood`. A `mood` always says „zdjęcie poglądowe”, whatever `label` says. */
  kind?: PhotoSource['kind'];
  label?: L10n | null;
  about?: L10n | null;
  /** With `kind: 'place'` it has to come with the author, the licence and the page; `mood` with the author and the page. */
  author?: string | null;
  license?: string | null;
  url?: string | null;
}
/** One place of our list as it stands in a file. Everything that the place does not say is left out or `null`, never guessed. */
export interface ListedInput {
  /** Also its address in a link: „zamkowa”. */
  key: string;
  name: string;
  fullName?: string | null;
  kind: VenueKind;
  kindName?: L10n | null;
  address: string;
  district?: string | null;
  lat: number;
  lng: number;
  /** For a place at the edge, nearer to the middle of the next village than to its own town. Left out = the pin decides. */
  town?: TownId | null;
  approx?: boolean;
  phone?: string | null;
  phone2?: string | null;
  website?: string | null;
  instagram?: string | null;
  facebook?: string | null;
  /** `null` = the place does not say. A day left out or `[]` = closed. */
  week?: Partial<Record<Weekday, [open: string, close: string][]>> | null;
  hoursNote?: L10n | null;
  season?: L10n | null;
  months?: number[] | null;
  /** Other hours in other months. `week` is then the usual one, for the days no season speaks of. */
  seasons?: ListedSeason[] | null;
  /** The gallery, the main one first. Left out or empty = the pictures it has stay. */
  photos?: ListedPicture[] | null;
  /** Only of dishes: a dish takes its own by `photo`. */
  dishPhotos?: ListedPicture[] | null;
  /** A square. Left out or `null` = the one it has stays. */
  logo?: Pick<ListedPicture, 'id' | 'ref' | 'w' | 'h' | 'color'> | null;
  /** Prices in złoty or euro, not in grosze: a person writes the file. `photo` = the `id` of one of the pictures above. */
  menu?: { section: L10n; items: { name: L10n; price: number | null; note?: L10n | null; diet?: DietTag[]; alcohol?: boolean; photo?: string | null }[] }[];
  menuNote?: L10n | null;
  menuWhole?: boolean;
  traits?: VenueTrait[];
  booking?: { url: string | null; note: L10n | null } | null;
  tagline?: L10n;
  about?: L10n;
  hue?: number | null;
  alcohol?: boolean;
  checkedOn: DateKey;
  sources: { name: string; url: string }[];
}

export interface VenuePin {
  id: Id;
  name: string;
  kind: VenueKind;
  lat: number;
  lng: number;
  open: boolean;
  /** As in `OpenState`: shut, or nobody knows. */
  why?: OpenState['why'];
  offer: boolean;
  sponsored: boolean;
  visited: boolean;
  /* Added on 31.12.2026, always sent. With them the map needs no second question. */
  district?: string | null;
  traits?: VenueTrait[];
  rating?: number | null;
  /** The first photo. */
  cover?: Photo | null;
  followed?: boolean;
  saved?: boolean;
  isNew?: boolean;
  /** As in `VenueRef`. */
  hue?: number | null;
  logo?: Photo | null;
  listed?: boolean;
  sample?: boolean;
}

export interface VenueLinks {
  website: string | null;
  instagram: string | null;
  facebook: string | null;
  /** Opens Google. Never rewarded with points. */
  googleReview: string | null;
  /** The profile of the venue in Google Maps, as the owner pasted it. We only open it and never read anything from it. */
  googleProfile?: string | null;
}

export interface VenueDetail extends VenueCard {
  about: L10n;
  phone: string | null;
  /** Only when the owner wants guests to see it. */
  email?: string | null;
  links: VenueLinks;
  photos: Photo[];
  timezone: string;
  week: WeekHours;
  /** From today, the next 30 days. */
  exceptions: HoursException[];
  offers: Offer[];
  /** The next 5. */
  events: EventCard[];
  hasMenu: boolean;
  /** `null` = no booking in the app. */
  booking: { maxParty: number; lastDate: DateKey } | null;
  /** Not public yet: only the team and the admin can see this card. */
  preview: boolean;
  my: {
    lastVisitAt: Iso | null;
    /** `null` = can tap now. */
    nextTapAt: Iso | null;
    canReview: boolean;
    review: Review | null;
    /** The bell beside „Obserwujesz”. `null` = I do not follow it. */
    followNotify?: boolean | null;
  };
  /** When the venue last changed its own data: „Dane podaje lokal, zmienione 5 sty”. `null` = never since it was added. */
  updatedAt?: Iso | null;
  /** Only when `listed`. */
  listing?: VenueListing | null;
}

/** For the page that lets Google draw its card (config/google.ts). The key works only there. */
export interface GoogleCard {
  placeId: string;
  key: string;
}

/** The latest true thing a venue has to say: an offer that works, an event to come, a story that is still there. */
export interface VenueNews {
  kind: 'offer' | 'event' | 'story';
  id: Id;
  /** Of a story its text, which may be empty: then say „Nowa relacja”. */
  title: L10n;
  /** When it appeared. */
  at: Iso;
  /** Appeared after I last looked at the list (`follows.seen`). */
  isNew: boolean;
}
export interface FollowedVenue {
  venue: VenueCard;
  since: Iso;
  /** The bell: news go to the inbox and to the phone. */
  notify: boolean;
  news: VenueNews | null;
}

/** A venue beside another one, always with the reason why it is shown. */
export interface NearbyVenue {
  venue: VenueCard;
  /** `recommends`: „Poleca {lokal}”. `mutual`: „Polecacie się” on the venue's side, „Polecają się” for a guest. `near`: only close. */
  why: 'recommends' | 'mutual' | 'near';
  /** From the venue on the screen, not from the guest. In a straight line. */
  fromM: number;
}

/** One row under the search box. What is found is said by `type`, so the row can carry its name: „Lokal”, „Dzielnica”. */
export type Suggestion =
  | { type: 'venue'; venue: VenueRef; district: string | null }
  | { type: 'event'; id: Id; title: L10n; startsAt: Iso; place: string }
  /** `count`: venues on the map now. A tap filters the list instead of opening something. */
  | { type: 'kind'; kind: VenueKind; count: number }
  | { type: 'trait'; trait: VenueTrait; count: number }
  | { type: 'district'; district: string; count: number };

/** The numbers over the map. */
export interface MapStats {
  city: {
    venues: number;
    openNow: number;
    /** Different guests who tapped today anywhere in the city. `null` below `POPULAR.minGuests`: too few to say. */
    guestsToday: number | null;
  };
  /** `null` without an account. */
  my: {
    /** The squares of the fog, as in `tap.fog`. */
    quarters: { seen: number; all: number };
    /** Different venues, visits, saved and followed venues. */
    venues: number;
    visits: number;
    saved: number;
    followed: number;
    /** Everything I got for being somewhere for the first time. */
    discoveryPoints: Points;
  } | null;
}

/** The 14 allergens of EU regulation 1169/2011. */
export type Allergen =
  | 'gluten'
  | 'crustaceans'
  | 'eggs'
  | 'fish'
  | 'peanuts'
  | 'soy'
  | 'milk'
  | 'nuts'
  | 'celery'
  | 'mustard'
  | 'sesame'
  | 'sulphites'
  | 'lupin'
  | 'molluscs';
export type DietTag = 'vegetarian' | 'vegan' | 'gluten_free' | 'spicy';

export interface MenuItem {
  id: Id;
  name: L10n;
  note: L10n;
  /** `null` = no price given. */
  priceGrosze: Grosze | null;
  /** `priceGrosze` is the lower price. Both numbers must be shown beside it (Omnibus). */
  discount: { regularGrosze: Grosze; lowest30Grosze: Grosze } | null;
  /** `null` = the owner said nothing: show "zapytaj obsługę", never "bez alergenów". */
  allergens: Allergen[] | null;
  diet: DietTag[];
  photo: Photo | null;
  available: boolean;
  /** May stand in the menu, may never be discounted or promoted. */
  alcohol: boolean;
}
export interface MenuSection {
  id: Id;
  name: L10n;
  items: MenuItem[];
}

/* ═══════════════════════════════════════════════════════ events and stories ═══ */

export type EventKind = 'music' | 'party' | 'food' | 'art' | 'market' | 'film' | 'workshop' | 'other';

export interface EventCard {
  id: Id;
  title: L10n;
  kind: EventKind;
  startsAt: Iso;
  endsAt: Iso | null;
  /** 0 = free entry, `null` = price not given. */
  priceGrosze: Grosze | null;
  /** `null` = a city event outside our venues. */
  venue: VenueRef | null;
  place: { name: string; address: string; lat: number; lng: number };
  distanceM: number | null;
  cover: Photo | null;
  cancelled: boolean;
  saved: boolean;
  /* Added on 31.12.2026, always sent. */
  /** Of the venue, `null` for a city event. */
  district?: string | null;
  /** Announced at most `FRESH.eventHours` hours ago: „Nowe”. */
  isNew?: boolean;
  /** When TAPI reminds me: the day before. `null` = not saved, switched off, or too late for that. */
  remindAt?: Iso | null;
  /** Of `priceGrosze`, also for a city event, which has no venue. */
  currency?: Currency;
  town?: TownRef | null;
  /** The zone of `startsAt` on the poster: `useFormat().moment(startsAt, { timeZone })`. */
  timezone?: string;
  /* Added on 2.01.2027, always sent. */
  /** „Idę”: I said I am going. My friends see it, nobody else sees who. */
  going?: boolean;
  /** How many people said so, me too. */
  goingCount?: number;
  /** My friends who are going, the first to say so first, at most three. Without an account: none. */
  friendsGoing?: Person[];
}
export interface EventDetail extends EventCard {
  about: L10n;
  ticketUrl: string | null;
}

/**
 * „Dziś dla Ciebie”: at most five cards for the day, each with one reason. What there is not today has no card, so a small
 * town has fewer of them. The order and the draw change every day and are the same for everybody; nobody can buy a place.
 */
export type TodayCard =
  /** A free table this evening, or the first one left today. */
  | { why: 'table'; venue: VenueCard; date: DateKey; time: HHmm; party: number }
  /** One of the next days: today's events stand in `events.list`. */
  | { why: 'event'; event: EventCard }
  /** A friend says where they are now, or is going somewhere. `others`: how many more friends are there. Exactly one of `venue`, `event`. */
  | { why: 'friends'; person: Person; others: number; venue: VenueCard | null; event: EventCard | null }
  /** In TAPI for at most `FRESH.venueDays` days. */
  | { why: 'new'; venue: VenueCard }
  /** Only when a card of the day is missing: what I like (`interest`), or what guests rate best. */
  | { why: 'liked'; venue: VenueCard; interest: InterestId | null }
  /** A good address: open now if anything is. A quiet town gets more of them, each of another kind, until there are three cards. */
  | { why: 'address'; venue: VenueCard };

/** Where the button under a story leads. `menu`: the menu of the venue itself. */
export type StoryAction = { to: 'offer' | 'event'; id: Id } | { to: 'menu' };
export interface Story {
  id: Id;
  photo: Photo | null;
  /** Left out or `null`: no film. Otherwise `photo` is its first picture and is always there. Gone once the story is over. */
  video?: Film | null;
  text: L10n;
  /** What the button under the story opens, `null` (the venue) also when that offer, event or menu is gone. */
  action: StoryAction | null;
  publishedAt: Iso;
  expiresAt: Iso;
  seen: boolean;
}
export interface StoryRing {
  venue: VenueRef;
  /** Oldest first, only live ones. */
  stories: Story[];
  allSeen: boolean;
}

/* ═══════════════════════════════════════════════ taps, points, offers, coupons ═══ */

export interface TapPreview {
  venue: VenueCard;
  /** Chosen like `VenueCard.offer`. */
  offer: Offer | null;
  /** What a tap would give right now. Without an account: as for a first visit. For the team: 0. */
  points: Points;
  /** `null` = can tap now. */
  nextTapAt: Iso | null;
}

export interface TapResult {
  id: Id;
  at: Iso;
  venue: VenueCard;
  /** Adds up to `earned`. */
  parts: { reason: 'visit' | 'first_visit' | 'streak' | 'daily'; points: Points }[];
  earned: Points;
  balance: Points;
  level: LevelProgress;
  levelUp: boolean;
  streak: Streak;
  /** Tap number in this venue, for the stamp. */
  visitNo: number;
  /** `isNew`: the fog has just cleared here. */
  fog: { cell: string; isNew: boolean };
  /** Today's offer, chosen like `VenueCard.offer`. */
  offer: Offer | null;
  /**
   * Somebody from the team tried their own stand: it works, but gives no points (`parts: []`) and
   * stays out of the results. Works also before the venue is verified.
   */
  test: boolean;
  /** The same tap sent again after a lost answer. Celebrate as usual, nothing was added twice. */
  repeated: boolean;
}

export interface Visit {
  id: Id;
  at: Iso;
  venue: VenueRef;
  earned: Points;
  visitNo: number;
}

export interface Fog {
  /** Uncovered cells, ids from `fogCell()` in config/business.ts. */
  cells: string[];
  places: { venueId: Id; lat: number; lng: number; visits: number; lastAt: Iso }[];
  /** Cells that contain at least one public venue. Progress = cells.length / total, never above 100%. */
  total: number;
}

export type Level = 1 | 2 | 3 | 4 | 5;
export interface LevelProgress {
  level: Level;
  /** Points from taps alone, ever. Spending does not lower the level. */
  earned: Points;
  /** Points still missing, `null` on the last level. */
  toNext: Points | null;
}
export interface Streak {
  /** Weeks in a row with at least one tap (Monday–Sunday, Europe/Warsaw). */
  weeks: number;
  /** This week already counts. */
  thisWeek: boolean;
  best: number;
  /** When the streak breaks if nothing happens, `null` when there is none. */
  endsAt: Iso | null;
}
export interface PointsSummary {
  balance: Points;
  level: LevelProgress;
  streak: Streak;
  visits: number;
  places: number;
}
/** `daily`: the surprise of the day. Like `adjust` it raises the balance, never the level or the ranking. */
export type LedgerReason = 'visit' | 'first_visit' | 'streak' | 'claim' | 'refund' | 'adjust' | 'daily';
export interface LedgerEntry {
  id: Id;
  at: Iso;
  /** Negative when spent. */
  points: Points;
  reason: LedgerReason;
  venue: VenueRef | null;
  /** The admin's words, only for `adjust`. */
  note: string | null;
}

export type OfferReward =
  /** Something free of charge: a dessert, a coffee, a starter. */
  | { type: 'gift' }
  /** One product cheaper. All three prices must be shown (Omnibus). */
  | { type: 'price'; regularGrosze: Grosze; priceGrosze: Grosze; lowest30Grosze: Grosze }
  /** Off the bill, alcohol excluded. */
  | { type: 'percent'; percent: number };

/** „Dla kogo”. All but `points` cost 0 points and need a tap in this venue within the last 20 hours, one coupon per tap. */
export type OfferAudience =
  /** For points: `cost` > 0, no tap needed. */
  | { type: 'points' }
  | { type: 'every_tap' }
  /** The very first tap of this guest in this venue. */
  | { type: 'first_tap' }
  /** From this visit on: `from: 3` = the third and every later one. */
  | { type: 'visits'; from: number }
  /** One coupon for a table of at least `people`. The staff counts them and says so in `biz.redeem.confirm`. */
  | { type: 'crew'; people: number };
/** How long a taken coupon lives: `COUPON.minutes`, until the venue closes today, `COUPON.weekDays` days. Never past `validTo`. */
export type OfferKeep = 'short' | 'today' | 'week';

export type OfferStatus = 'draft' | 'scheduled' | 'live' | 'paused' | 'sold_out' | 'ended';

/** What an owner publishes, seen by a guest. */
export interface Offer {
  id: Id;
  venue: VenueRef;
  title: L10n;
  terms: L10n;
  reward: OfferReward;
  photo: Photo | null;
  /** 0 = free, but needs a tap in this venue within the last 20 hours. */
  cost: Points;
  validTo: Iso | null;
  /** Usable only on these days and hours, `null` = always when the venue is open. */
  window: OfferWindow | null;
  /** `null` = no limit. */
  left: number | null;
  audience?: OfferAudience;
  keep?: OfferKeep;
  my: {
    /** Hold to claim now. When false, `why` says what is missing. */
    canClaim: boolean;
    /** `first_only`: I have been here before. `visits`: not enough visits yet, compare `my.visits` with `audience.from`. */
    why: null | 'sign_in' | 'points' | 'tap' | 'used' | 'window' | 'closed' | 'sold_out' | 'other_active' | 'day_limit' | 'first_only' | 'visits';
    /** My taps in this venue so far. */
    visits?: number;
  };
}
export interface OfferWindow {
  days: Weekday[];
  from: HHmm;
  /** `to` ≤ `from` ends the next day, as in `HoursRange`. */
  to: HHmm;
}

export type ClaimStatus = 'active' | 'used' | 'expired' | 'cancelled';
/** A guest's coupon: one use, for as long as `keep` says. Title, terms, reward and cost stay as they were when it was taken. */
export interface Claim {
  id: Id;
  status: ClaimStatus;
  offerId: Id;
  title: L10n;
  terms: L10n;
  reward: OfferReward;
  venue: VenueRef;
  cost: Points;
  /** For the QR: `makeLink('claim', token)`, at least 128 random bits. `null` unless active. */
  token: string | null;
  /** The same coupon to read aloud: 6 characters. `null` unless active. */
  code: string | null;
  createdAt: Iso;
  /** May move once by a minute, when the staff has just seen TAK: count down to the latest answer. */
  expiresAt: Iso;
  keep?: OfferKeep;
  /** The days and hours when the staff can accept it, as they were when it was taken. */
  window?: OfferWindow | null;
  /** At least this many people at the table, `null` = no such rule. */
  crew?: number | null;
  usedAt: Iso | null;
  /** The points came back. */
  refunded: boolean;
}

/**
 * „Niespodzianka dnia”: everybody gets something every day, free of charge. The server decides it once per person and day,
 * at the first touch of the scratch card; scratching only shows it, so nothing is staked and nothing can be lost.
 */
export type DailyPrize =
  | { kind: 'points'; points: Points }
  /** The next visit of today gives `points` more. `usedAt`: that visit has happened. */
  | { kind: 'double'; points: Points; usedAt: Iso | null }
  /** A coupon of a venue that put this offer into the scratch card itself. It costs no points. */
  | { kind: 'offer'; claim: Claim };
export interface Daily {
  /** The day in our one clock, also for who travels: nobody gets two by crossing a border. */
  date: DateKey;
  /** `null` = not opened yet. Nobody learns here what is inside. */
  prize: DailyPrize | null;
  /** Without an account nothing is written down: the prize waits for one until `nextAt`. */
  waits: boolean;
  /** How many of the seven days in a row are open, today's included once it is. The seventh is bigger. */
  done: number;
  /** When the next one comes: midnight. */
  nextAt: Iso;
}

/* ═════════════════════════════════════════════════════════════════ bookings ═══ */

/**
 * pending → confirmed · declined · cancelled · expired
 * confirmed → arrived · no_show · cancelled        arrived ⇄ no_show (until noon the next day)
 * declined → confirmed (a wrong swipe: 10 minutes, before the start, if there is still room)
 */
export type BookingStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'expired' | 'arrived' | 'no_show';

export interface Slot {
  time: HHmm;
  startsAt: Iso;
  /** For the asked party size. */
  state: 'free' | 'few' | 'full';
}

interface BookingBase {
  id: Id;
  status: BookingStatus;
  date: DateKey;
  time: HHmm;
  startsAt: Iso;
  endsAt: Iso;
  party: number;
  name: string;
  /** Phone and notes are erased 30 days after the booking. */
  phone: string | null;
  /** Written by the guest. */
  note: string | null;
  /** The venue's words when it declined or cancelled. */
  reason: string | null;
  cancelledBy: 'guest' | 'venue' | null;
  createdAt: Iso;
}
export interface Booking extends BookingBase {
  venue: VenueContact;
  canCancel: boolean;
}
export interface BizBooking extends BookingBase {
  source: 'app' | 'manual';
  /** Only the team sees it. */
  staffNote: string | null;
  /** Statuses `biz.bookings.setStatus` accepts right now. */
  next: BookingStatus[];
  /** The face of the guest who booked in the app, as long as the phone and the notes are kept. */
  avatar?: MediaRef | null;
}

export interface BookingSettings {
  enabled: boolean;
  slotMin: 15 | 30 | 60;
  /** How many guests with a booking fit at the same time. */
  seats: number;
  stayMin: number;
  maxParty: number;
  /** The latest a guest can book before the start. */
  leadMin: number;
  /** Parties up to this size are confirmed at once, 0 = ask every time. */
  autoConfirmUpTo: number;
  /** `null` = the opening hours. */
  hours: WeekHours | null;
}

/* ════════════════════════════════════════════════════════════════ day plans ═══ */

export type Pace = 'slow' | 'normal' | 'fast';
/** Who goes. It changes what is picked, `PLANNER.who` says how. */
export type PlanWho = 'solo' | 'pair' | 'crew' | 'kids';

export interface PlanRequest {
  /** The first day. */
  date: DateKey;
  /** Days in a row, 1–60. Missing = one. `from` and `to` are the hours of every day. */
  days?: number;
  /**
   * With more than one day: when the first one starts (the train comes at 15:00) and when the last one ends. When the days run
   * into the night (`to` not later than `from`), `firstFrom` has to be later than `to`.
   */
  firstFrom?: HHmm;
  lastTo?: HHmm;
  who?: PlanWho;
  /** How many people, 1–30. Missing = as many as `PLANNER.who` says. Every cost stays for one person. */
  people?: number;
  /** Missing = the ones from the profile, `[]` = none. */
  interests?: InterestId[];
  from: HHmm;
  /** `to` ≤ `from` ends the next day. */
  to: HHmm;
  moods: Mood[];
  pace: Pace;
  /** For one person and for all the days together, `null` = no limit. */
  budgetGrosze: Grosze | null;
  /** Where the first day starts. Used for the answer only: a saved plan always has `null` here. */
  start: LatLng | null;
  /** The same request with the same seed gives the same plan. */
  seed: number;
  /** Which town is planned. Missing = Kraków. Its middle is the centre, its country gives the currency of `budgetGrosze`. */
  town?: TownId;
}

export interface PlanPlaceRef {
  type: 'venue' | 'spot' | 'event';
  id: Id;
  /** Minutes chosen by hand, 15–720. Missing = as long as the pace of the plan says. An event keeps its own hours. */
  stayMin?: number;
  /** Which day of the plan, 0 = the first. Missing = 0. A list of stops goes day by day. */
  day?: number;
}
/** What nobody has confirmed yet: say „sprawdź godziny”, „sprawdź cenę” instead of a number. */
export type SpotCheck = 'hours' | 'price';
export interface PlanStop {
  place: PlanPlaceRef & {
    name: L10n;
    note: L10n;
    lat: number;
    lng: number;
    address: string | null;
    cover: Photo | null;
    /** By `type`: the kind of the venue, of the event or of the sight. */
    kind?: VenueKind | EventKind | SpotKind;
    district?: string | null;
    check?: SpotCheck[];
    /** The page of the place itself, where its hours and prices are. */
    link?: string | null;
    /** Invented for the demo: say „Przykład”. */
    sample?: boolean;
    /** That day is a public holiday and the place has told only its usual week: say „Święto, zadzwoń”. */
    holiday?: boolean;
  };
  arrive: HHmm;
  leave: HHmm;
  /** An estimate for one person, `null` = unknown. Show it with „ok.”. */
  costGrosze: Grosze | null;
  /** From the previous stop of the day in a straight line, `null` for the first one without a start. */
  fromPreviousM: number | null;
  /** Too far to walk is a `ride`. */
  by?: 'walk' | 'ride';
  /** Minutes of that way, counted from the straight line: always „ok.”. `null` as above. */
  travelMin?: number | null;
  why: ('mood' | 'interest' | 'near' | 'budget' | 'offer' | 'event')[];
  /** After the guest moved things around: closed at that hour, or past the end of the day. */
  warning: null | 'closed' | 'late';
}
export interface PlanDay {
  /** 0 = the first. */
  day: number;
  date: DateKey;
  from: HHmm;
  to: HHmm;
  /** How many of `PlanDraft.stops`. */
  stops: number;
  costGrosze: Grosze;
  walkM: number;
  /**
   * Why `plans.generate` gave this day fewer stops than the pace asks for. `places`: nothing else is open, near enough
   * and not in the plan yet. Say so: a place is never repeated to fill a day. `null` after the guest's own changes.
   */
  short: null | 'places' | 'budget' | 'time';
}
export interface PlanDraft {
  request: PlanRequest;
  /** Day by day. */
  stops: PlanStop[];
  /** Sum of the known costs, for one person. */
  costGrosze: Grosze;
  /** Sum of `fromPreviousM` on foot, so a straight line as well: „ok. … w linii prostej”. */
  walkM: number;
  /** Every day of the request, the empty ones too. */
  days?: PlanDay[];
  /** Of the budget and of every cost. */
  currency?: Currency;
}
export interface PlanCard {
  id: Id;
  name: string;
  date: DateKey;
  /** Missing = one. */
  days?: number;
  stops: number;
  cover: Photo | null;
  /** For `makeLink('plan', shareCode)`, at least 128 random bits. `null` = not shared. */
  shareCode: string | null;
}
export interface Plan extends PlanCard {
  mine: boolean;
  /** First name only. */
  author: string;
  /**
   * Counted again on every read. Places that are gone are left out. Somebody else's plan does not say who went, what they
   * like or how much they could spend.
   */
  draft: PlanDraft;
}

/* ═════════════════════════════════════════════════════════ friends and rooms ═══ */

export interface Friend extends Person {
  since: Iso;
  level: Level;
  /** Only when this friend allows it. The day, never the hour. */
  lastVisit: { venue: VenueRef; date: DateKey } | null;
  handle?: string | null;
}
/** Somebody who came by my invitation. */
export interface InvitedFriend {
  person: Person;
  since: Iso;
  /** Has been in any place yet. Never which one or when. */
  visited: boolean;
}
/** The answer to an exact nick. Until we are friends `person.name` is the first name only. */
export interface FoundPerson {
  person: Person;
  handle: string;
  /** asked: I asked and wait. asks: they asked me, answer with `friends.answer`. */
  state: 'stranger' | 'friend' | 'asked' | 'asks' | 'me';
}
export interface FriendAsk {
  id: Id;
  /** First name only. */
  person: Person;
  handle: string | null;
  at: Iso;
}
/** An active „Jestem tu”, the newest of each person. Said on purpose, in a conversation I can read. */
export interface HereNow {
  talkId: Id;
  messageId: Id;
  /** `null` = a point on the map. */
  venue: VenueRef | null;
  /** For the pin: the place, or the point as it was chosen. */
  lat: number;
  lng: number;
  since: Iso;
  until: Iso;
}
export interface FriendHere extends HereNow {
  person: Person;
}
export interface Invite {
  /** For the link and the QR: `makeLink('friend' | 'team', code)`. */
  code: string;
  expiresAt: Iso;
  /** friend: how many more people it lets in. */
  left?: number;
}
/** What an opened link says before anybody joins anything. Only as much as the invitation itself tells. */
export type InvitePreview =
  | { kind: 'friend'; name: string; avatar: MediaRef | null }
  | { kind: 'room'; host: string; room: string; startsAt: Iso; members: number }
  | { kind: 'team'; venue: VenueRef; role: VenueRole };
export interface FriendsRanking {
  /** Only friends who agreed, and me. Best first. */
  rows: {
    person: Person;
    points: Points;
    me: boolean;
    /** Different places, ever, whatever the period. A number and never the names. `null` = this person keeps it to themselves. */
    places?: number | null;
    /** The title: `LEVELS` in config/business.ts. */
    level?: Level;
  }[];
}

export interface RoomCard {
  id: Id;
  name: string;
  startsAt: Iso;
  members: number;
  unread: number;
  /** The leading place of the vote. */
  leading: VenueRef | null;
  /** When the photos unlock: the next day, set when the room is created, never moved. */
  revealAt: Iso;
}
export interface Room extends RoomCard {
  /** Joining works until `revealAt`. `null` = joining is over. */
  code: string | null;
  mine: boolean;
  people: (Person & { owner: boolean; me: boolean })[];
  votes: { venue: VenueCard; count: number; voters: Id[]; mine: boolean }[];
  photos: { total: number; mine: number };
}
export interface RoomMessage {
  id: Id;
  at: Iso;
  author: Person;
  me: boolean;
  /** Only in my own: the key it was sent with, so the bubble drawn at once is not drawn twice. */
  key: string | null;
  content:
    | { type: 'text'; text: string }
    | { type: 'venue'; venue: VenueRef }
    /** Opens with `plan.shareCode`, `null` = the author took the link back. */
    | { type: 'plan'; plan: PlanCard }
    /** Someone joined, left, voted… */
    | { type: 'info'; info: 'created' | 'joined' | 'left' | 'voted' | 'photo'; venue: VenueRef | null }
    | { type: 'removed' };
}
export interface RoomPhoto {
  id: Id;
  at: Iso;
  author: Person;
  mine: boolean;
  /** `null` = still locked. Neither the method nor the storage gives the file before `revealAt`. */
  photo: Photo | null;
}

/* ═══════════════════════════════════════════════════════════ conversations ═══ */

/**
 * One engine for every conversation (`talks.*`). How a screen uses it: docs/CZAT.md.
 *   pair     two friends, one conversation for the pair for ever
 *   crew     a group with a name and no end date
 *   evening  a `Room` seen as a conversation: the same id, the same messages, the same people. Its vote and its
 *            sealed photos stay in `rooms.*`. The old `rooms.messages` keeps working and shows every newer kind
 *            of message as a line of text (TALK_LINES in config/business.ts).
 */
export type TalkKind = 'pair' | 'crew' | 'evening';

/** Keys only: how they look is the view's business, names for the screen reader are in config/business.ts. */
export type TalkTheme = 'mint' | 'sky' | 'lilac' | 'rose' | 'peach' | 'lemon' | 'sand' | 'coral';
/** The drawn sign of a crew without a photo. */
export type TalkSign = 'cup' | 'pizza' | 'note' | 'star' | 'moon' | 'sun' | 'bike' | 'dice' | 'plant' | 'cat' | 'key' | 'flag';
export type ReactionKey = 'heart' | 'haha' | 'wow' | 'sad' | 'clap' | 'fire' | 'yes' | 'no';
/** How a message comes in, once per phone. */
export type TalkEffect = 'loud' | 'whisper' | 'confetti' | 'hearts' | 'rain';
/** The starter stickers of TAPI. All others are places where the person has been. */
export type StickerKey = 'hello' | 'coming' | 'hungry' | 'coffee' | 'dance' | 'goodnight' | 'thanks' | 'where';

export interface TalkCard {
  id: Id;
  kind: TalkKind;
  /** pair: the other person. */
  name: string;
  /** crew and evening, `null` = none. Private: `api.media.url`. */
  picture: Photo | null;
  /** crew without a picture. */
  sign: TalkSign | null;
  /** The same for everybody inside. */
  theme: TalkTheme;
  /** At most 4 others, whoever wrote last first. For a pair exactly the other person. */
  faces: Person[];
  members: number;
  /** `null` for the other kinds. */
  evening: { startsAt: Iso; revealAt: Iso; leading: VenueRef | null } | null;
  /** `null` = nobody has written yet. */
  last: TalkLast | null;
  /** The list is sorted by it: the last message, otherwise the beginning. */
  at: Iso;
  unread: number;
  /** Among the unread somebody mentions me or answers me. */
  called: boolean;
  /** `null` = it rings. `until: null` = silent until I switch it back on. */
  muted: { until: Iso | null } | null;
  pinned: boolean;
}
export interface TalkLast {
  at: Iso;
  author: Person;
  me: boolean;
  type: TalkContent['type'];
  info: TalkInfo | null;
  /** The words in it (a text, a caption, a question, the name of a place or a plan), at most 120 characters. */
  text: string | null;
}
export interface TalkList extends Page<TalkCard> {
  /** Conversations with something unread, all pages together. Muted ones count only when `called`. */
  unread: number;
}
export interface Talk extends TalkCard {
  people: (Person & { owner: boolean; me: boolean })[];
  /** Joining by a link: crew `makeLink('crew', code)`, evening `makeLink('room', code)`. `null` = not possible (any more). */
  code: string | null;
  /** What I may do here now. */
  can: { write: boolean; add: boolean; edit: boolean; removePeople: boolean };
  /** Why `can.write` is false. A pair that is no longer friends keeps what it wrote. */
  closed: 'not_friends' | null;
  /** The message pinned for everybody. */
  pin: TalkMessage | null;
  /** My own switches in this conversation. Off: nobody here sees how far I read, and I do not see how far they did. */
  receipts: boolean;
  /** A mention rings although the conversation is muted. */
  mentionsRing: boolean;
}
/** What an opened crew link says before anybody joins. */
export interface TalkPreview {
  /** First name of the owner. */
  host: string;
  name: string;
  sign: TalkSign | null;
  theme: TalkTheme;
  members: number;
}

export interface TalkMessage {
  id: Id;
  /** The order inside the conversation. It grows, but numbers may be missing: compare, never count. Never changes. */
  no: number;
  at: Iso;
  author: Person;
  me: boolean;
  /** Only in my own: the `onceKey` it was sent with, so the bubble drawn at once is not drawn twice. */
  key: string | null;
  content: TalkContent;
  /** The message it answers, as that one stands now. */
  reply: TalkQuote | null;
  /** One per person, in the order they came. */
  reactions: TalkReaction[];
  effect: TalkEffect | null;
  /** Whose "@name" in the text is a mention. */
  mentions: TalkMention[];
  editedAt: Iso | null;
  /** „Przekazana”: it came from another conversation. Nobody is told which one or whose words they were. */
  forwarded?: boolean;
}
/** One photo of a conversation, for the grid with all of them. */
export interface TalkPhoto {
  messageId: Id;
  no: number;
  at: Iso;
  author: Person;
  me: boolean;
  photo: Photo;
  text: string | null;
}
export interface TalkQuote {
  id: Id;
  author: Person;
  type: TalkContent['type'];
  /** As in `TalkLast`. `null` also when the original was removed. */
  text: string | null;
  /** Of a photo message. */
  photo: Photo | null;
}
export interface TalkReaction {
  personId: Id;
  /** First name. Stays when the person leaves. */
  name: string;
  me: boolean;
  key: ReactionKey;
}
/** `name` exactly as it stands in the text after "@": the whole name of the person or its first word. */
export interface TalkMention {
  personId: Id;
  name: string;
}

/** A newer server may send a type this app does not know: draw a neutral line, never crash. */
export type TalkContent =
  | { type: 'text'; text: string }
  /** Visible at once. The sealed photos of an evening are `rooms.photos`. */
  | { type: 'photo'; photo: Photo; text: string | null }
  | { type: 'voice'; voice: Voice }
  | { type: 'venue'; venue: VenueRef }
  /** Opens with `plan.shareCode`, `null` = the author took the link back. */
  | { type: 'plan'; plan: PlanCard }
  | { type: 'poll'; poll: TalkPoll }
  | { type: 'eta'; eta: TalkEta }
  | { type: 'here'; here: TalkHere }
  | { type: 'sticker'; sticker: TalkSticker }
  | { type: 'draw'; draw: TalkDraw }
  | { type: 'event'; event: EventRef }
  | { type: 'offer'; offer: OfferRef }
  | { type: 'booking'; booking: BookingRef }
  /** An answer to a story of one of us (`moments.reply`, `moments.react`): words, or one reaction. */
  | { type: 'moment'; moment: TalkMoment; text: string | null; reaction: ReactionKey | null }
  | { type: 'info'; info: TalkInfo; /** Whom it is about, when not the author. */ person: Person | null; venue: VenueRef | null; /** The new name. */ text: string | null }
  /** `tapi` = after a report. */
  | { type: 'removed'; by: 'author' | 'tapi' };

/** Cards from the city: only what everybody may see anyway, as it stands at the moment of reading. */
export interface EventRef {
  id: Id;
  title: L10n;
  startsAt: Iso;
  endsAt: Iso | null;
  /** The name of the place, also of one outside our venues. */
  place: string;
  venue: VenueRef | null;
  cover: Photo | null;
  cancelled: boolean;
  /** Taken down: `events.get` answers `not_found`, so the card does not open. */
  gone: boolean;
}
export interface OfferRef {
  id: Id;
  title: L10n;
  venue: VenueRef;
  photo: Photo | null;
  reward: OfferReward;
  cost: Points;
  validTo: Iso | null;
  /** Can be claimed at all now; whether by me says `coupons.list`. */
  live: boolean;
}
/** „Mamy stolik”. Sent by whoever booked it. No name, no phone, no note. */
export interface BookingRef {
  /** Only in my own, for `bookings.get`. */
  id: Id | null;
  venue: VenueRef;
  startsAt: Iso;
  date: DateKey;
  time: HHmm;
  party: number;
  /** waiting: the venue has not answered. off: there is no table, never why. past: it is over. */
  state: 'waiting' | 'on' | 'off' | 'past';
}

export interface Voice {
  /** Private, m4a or webm. */
  ref: MediaRef;
  /** 1 to 60. */
  seconds: number;
  /** Loudness from 0 to 100, always `TALK.waveBars` numbers. */
  wave: number[];
}
export type NewVoice = Voice;

/** where: „Dokąd idziemy?”, when: „Kiedy?”, own: the question of the author. */
export type TalkPollTopic = 'where' | 'when' | 'own';
export interface TalkPoll {
  topic: TalkPollTopic;
  /** Only for `own`. */
  question: string | null;
  /** Several answers from one person. */
  many: boolean;
  options: TalkPollOption[];
  /** People, not votes. */
  voters: number;
  closedAt: Iso | null;
  /** The author and the owner of the conversation. */
  canClose: boolean;
}
/** Exactly one of `text`, `venue`, `at` is there. */
export interface TalkPollOption {
  id: Id;
  text: string | null;
  venue: VenueRef | null;
  at: Iso | null;
  /** Everybody sees who chose what. */
  votes: { personId: Id; /** First name. */ name: string }[];
  mine: boolean;
}
/** „Będę za 15 min”. The person says it; the app never follows anybody. */
export interface TalkEta {
  arriveAt: Iso;
  /** Moved since it was sent. */
  moved: boolean;
  /** „Jestem”. */
  arrivedAt: Iso | null;
  venue: VenueRef | null;
}
/** „Jestem tu”, said once. A place with a stand just tapped, or a point chosen by hand on the map. */
export interface TalkHere {
  venue: VenueRef | null;
  /** The server forgets the point at `until`: then `null`. */
  point: LatLng | null;
  until: Iso;
}
/** Exactly one of the two. */
export interface TalkSticker {
  key: StickerKey | null;
  venue: VenueRef | null;
}
/** Drawn once by the server. Everybody sees the same, however often it is played. */
export interface TalkDraw {
  what: 'venues' | 'people';
  pool: { id: Id; name: string; venue: VenueRef | null; person: Person | null }[];
  /** The `id` of the entry. `null` only in a bubble that has not been sent yet. */
  winner: Id | null;
}
export type TalkInfo =
  | 'created'
  /** By the link. */
  | 'joined'
  /** `person` was added by the author. */
  | 'added'
  | 'left'
  /** `person` was taken out by the author. */
  | 'removed'
  | 'renamed'
  | 'picture'
  | 'theme'
  | 'pinned'
  /** An evening only: the vote and the sealed photos. */
  | 'voted'
  | 'photo';

/** What `talks.send` takes. */
export type TalkDraft =
  | { type: 'text'; text: string }
  | { type: 'photo'; photo: NewPhoto; text?: string }
  | { type: 'voice'; voice: NewVoice }
  | { type: 'venue'; venueId: Id }
  /** Also switches the link of the plan on, so the others can open it. */
  | { type: 'plan'; planId: Id }
  | { type: 'poll'; topic: TalkPollTopic; question?: string; many: boolean; options: TalkPollDraft[] }
  /** A moment and not a number of minutes: the message may wait for a connection. */
  | { type: 'eta'; arriveAt: Iso; venueId?: Id }
  /** The place needs my tap there within `TALK.hereAfterTapMin`: `not_allowed: needs_tap`. */
  | { type: 'here'; venueId: Id }
  | { type: 'here'; point: LatLng }
  | { type: 'sticker'; key: StickerKey }
  /** One of `talks.stickers`. */
  | { type: 'sticker'; venueId: Id }
  | { type: 'draw'; venueIds: Id[] }
  /** People of this conversation. */
  | { type: 'draw'; personIds: Id[] }
  | { type: 'event'; eventId: Id }
  /** An offer, never a coupon with its code. */
  | { type: 'offer'; offerId: Id }
  /** Only my own booking that is still ahead. */
  | { type: 'booking'; bookingId: Id };
/** `venueId` only for `where`, `at` only for `when`, `text` everywhere. */
export type TalkPollDraft = { text: string } | { venueId: Id } | { at: Iso };

/** What changed since the last question. */
export interface TalkSync {
  /** Give it back as `since`. Opaque. */
  cursor: string;
  /**
   * `true`: this is the newest page and not a difference, throw away what you have. Always without `since`; also when
   * more than `TALK.syncMax` messages changed and after I blocked or unblocked somebody who is here.
   */
  fresh: boolean;
  /** New ones and those that changed in any way (a reaction, an edit, a vote, a removal), whole. Newest first. */
  messages: TalkMessage[];
  /** With `fresh`: the cursor for `talks.messages`, `null` = nothing older. Otherwise `null` and without meaning. */
  older: string | null;
  /** The conversation, when anything in it changed since `since` (people, name, colour, pin, my switches), otherwise `null`. */
  talk: Talk | null;
  /** How far the others have read: always everybody who shows it. Empty when I switched my receipts off. */
  reads: { personId: Id; no: number }[];
  /** How far I have read, on any phone, before this call. */
  readTo: number;
  /** Who is writing or recording right now, without me. */
  doing: { personId: Id; what: TalkDoing }[];
}
export type TalkDoing = 'typing' | 'recording';

/** When a conversation may not make a sound. Messages still arrive, quietly. */
export interface TalkNight {
  on: boolean;
  from: HHmm;
  to: HHmm;
}

/* ══════════════════════════════════════ stories of friends, capsules, groups ═══ */

/**
 * „Relacja znajomego”: a photo, or a few words on a colour. It lives `MOMENT.hours`, only friends see it and never those
 * the author hides it from. In the code a moment, because `Story` is the story of a venue.
 */
export interface Moment {
  id: Id;
  /** Either a photo (then `text` is its caption) or a colour (then there is always a `text`). */
  photo: Photo | null;
  theme: TalkTheme | null;
  text: string | null;
  /** The author says so. Then friends see it also on the card of this venue (`moments.at`). */
  venue: VenueRef | null;
  at: Iso;
  until: Iso;
  /** My own: always `true`. */
  seen: boolean;
  /** What I answered it with. */
  reaction: ReactionKey | null;
  /** How many people have seen it. Only in my own, `null` in all others. Who they are: `moments.seenBy`. */
  views: number | null;
}
export interface MomentRing {
  person: Person;
  me: boolean;
  /** Oldest first, only live ones, at least one. */
  moments: Moment[];
  allSeen: boolean;
}
/** The row of circles. A friend and a venue are never mixed up: `of` says whose it is, and the screen has to show it. */
export type Circle = { of: 'friend'; ring: MomentRing } | { of: 'venue'; ring: StoryRing };
export interface Circles {
  /** `null` = nothing of mine is live. */
  mine: MomentRing | null;
  /** How many more I may add today. */
  left: number;
  /** Friends and the venues I follow. What I have not seen comes first, then the newest. */
  circles: Circle[];
}
export interface MomentViews {
  /** The newest first. */
  people: { person: Person; at: Iso; reaction: ReactionKey | null }[];
  /** Whom this one is hidden from. Nobody but me ever learns it. */
  hiddenFrom: Person[];
}
/** A story quoted in the conversation of two. It goes away from here when it ends: then `gone` and nothing of it is left. */
export interface TalkMoment {
  id: Id;
  /** Whose it is: mine or of the other person. */
  mine: boolean;
  gone: boolean;
  photo: Photo | null;
  theme: TalkTheme | null;
  text: string | null;
  venue: VenueRef | null;
}

/**
 * filling: everybody inside may put things in. sealed: closed, and nobody looks inside. ready: `capsules.open` works for me
 * now (its day has come, or I came back to its place). opened: for good and for everybody in it.
 */
export type CapsuleState = 'filling' | 'sealed' | 'ready' | 'opened';
/** `return`: whoever of us taps in that venue on a later day may open it. */
export type CapsuleOpening = { on: 'date'; date: DateKey } | { on: 'return'; venue: VenueRef };
export interface CapsuleCard {
  id: Id;
  kind: 'solo' | 'pair' | 'crew';
  name: string;
  theme: TalkTheme;
  /** The place it is about. With `return` the same as there. */
  venue: VenueRef | null;
  /** pair and crew: our conversation, `null` when there is none (any more). */
  talkId: Id | null;
  state: CapsuleState;
  opens: CapsuleOpening;
  /** The countdown: the beginning of its day. For `return` the last day, on which it opens by itself (`CAPSULE.years`). */
  opensAt: Iso;
  /** filling: then it closes by itself. Otherwise `null`. An empty one is gone at that moment. */
  closesAt: Iso | null;
  sealedAt: Iso | null;
  openedAt: Iso | null;
  /** `added`: has put something in. Never what and never how much. */
  people: { person: Person; me: boolean; added: boolean }[];
  /** I look after it: only this person closes it (`capsules.seal`). */
  mine: boolean;
  createdAt: Iso;
}
export interface Capsule extends CapsuleCard {
  /** Oldest first. `null` until it is opened, for everybody, also for whoever put them in: the server does not give them away. */
  things: CapsuleThing[] | null;
}
export type CapsuleThing = { id: Id; by: Person; me: boolean; at: Iso } & (
  | { type: 'photo'; photo: Photo; text: string | null }
  | { type: 'voice'; voice: Voice }
  | { type: 'text'; text: string }
);
export type NewCapsuleThing =
  /** The photo sent with the purpose `capsule`, the recording as for a conversation (`uploadVoice`). */
  | { type: 'photo'; photo: NewPhoto; text?: string }
  | { type: 'voice'; voice: NewVoice }
  | { type: 'text'; text: string };

/** What a friend lets me see, on one page. `null` = switched off by that person, or there is none. */
export interface FriendPage {
  person: Person;
  /** It is my own page, as my friends see it. */
  me: boolean;
  since: Iso;
  handle: string | null;
  /** What the person wrote about themselves (`Me.about`). */
  about?: string | null;
  level: Level;
  /** Different places, ever (`Privacy.friendsSeePlaces`). A number and never the names. */
  places: number | null;
  /** This month among my friends and me (`Privacy.inFriendsRanking`). */
  ranking: { place: number; of: number; points: Points } | null;
  /** „Jestem tu”, only in a venue and only when I can read the conversation it was said in. */
  here: HereNow | null;
  /** The day, never the hour (`Privacy.friendsSeeVisits`). */
  lastVisit: { venue: VenueRef; date: DateKey } | null;
  moments: Moment[];
  /** We are both in them. */
  crews: { id: Id; name: string; sign: TalkSign | null; theme: TalkTheme; picture: Photo | null; members: number }[];
  /** Both of us are in them. The order of `capsules.list`. */
  capsules: CapsuleCard[];
  /** Our conversation, `null` = not started: `talks.openPair`. */
  talkId: Id | null;
}
/** One pin: a venue and my friends who said „Jestem tu” there. Whoever pointed at a spot on the map instead is never here. */
export interface VenueWithFriends {
  venue: VenueRef;
  lat: number;
  lng: number;
  /** Who came last stands first. */
  people: { person: Person; since: Iso; until: Iso; talkId: Id; messageId: Id }[];
}

export type GroupTopic = 'food' | 'coffee' | 'music' | 'culture' | 'games' | 'sport' | 'walks' | 'books' | 'languages' | 'parents' | 'other';
/** A crew that anybody in the town may ask to join. How many people are in it is said, who they are is not. */
export interface OpenGroup {
  /** For whoever is inside: the `talkId` of the crew. */
  id: Id;
  name: string;
  sign: TalkSign | null;
  theme: TalkTheme;
  topic: GroupTopic;
  about: string | null;
  town: TownRef;
  members: number;
  full: boolean;
  /** asked: I wait for an answer. lead: I decide who comes in. */
  my: 'none' | 'asked' | 'in' | 'lead';
  /** How many people wait. Only for `lead`, `null` for all others. */
  asks: number | null;
}
export interface GroupList extends Page<OpenGroup> {
  /** My own crews that match the words, open or not: only on the first page. */
  mine: (TalkCard & { open: OpenGroup | null })[];
}
export interface GroupAsk {
  id: Id;
  group: { id: Id; name: string };
  /** First name only, unless we are friends. */
  person: Person;
  handle: string | null;
  /** What the person wrote to whoever leads the group. */
  text: string | null;
  at: Iso;
}

/* ══════════════════════════════════════════════════════ reviews and reports ═══ */

export interface Review {
  id: Id;
  stars: 1 | 2 | 3 | 4 | 5;
  text: string;
  /** First name only. */
  author: string;
  /** The day of the author's last tap before writing: „był tu 12 grudnia”. */
  visitedOn: DateKey;
  at: Iso;
  mine: boolean;
  reply: { text: string; at: Iso } | null;
}

export type ReportTarget = 'venue' | 'offer' | 'event' | 'story' | 'review' | 'room_message' | 'room_photo' | 'person';
/** moment: a story of a friend. capsule_thing: something in an opened capsule. group: an open group, its `id`. venue_letter: words of the other side in `letters`. */
export type SocialTarget = 'moment' | 'capsule_thing' | 'group' | 'venue_letter';
export type ReportReason =
  | 'wrong_info'
  | 'closed_for_good'
  /** „Usuń ten lokal”: somebody of a place from our list does not want it here. Only for a venue. */
  | 'take_down'
  | 'offensive'
  | 'spam'
  | 'fake'
  | 'alcohol'
  | 'privacy'
  | 'illegal'
  /** For a venue: the staff did not honour a coupon. `reports.create` may carry which one. */
  | 'coupon_refused'
  /** For a venue: the photos show something else. */
  | 'wrong_photos'
  | 'other';

/* ─── a word with a venue ─── */

export interface VenueLetter {
  id: Id;
  from: 'guest' | 'venue';
  text: string;
  at: Iso;
}
/** My private conversation with one venue. Nobody sees it but me and the people who work there. */
export interface VenueLetters {
  /** Somebody of the venue reads here. `false`: a place from our list, or one that nobody runs in TAPI now. Say so, and show the phone instead. */
  reads: boolean;
  /** The venue closed this conversation: what was said stays, nothing new can be sent. */
  closed: boolean;
  /** Oldest first, at most the last 50. */
  letters: VenueLetter[];
  /** Answers I have not seen yet. */
  unread: number;
}
/** The same conversation from the other side of the counter. */
export interface GuestLetters {
  /** Of the conversation. */
  id: Id;
  /** First name only. */
  guest: string;
  letters: VenueLetter[];
  /** The last word is the guest’s, and nobody has said that it needs no answer. */
  waiting: boolean;
  /** Words nobody of the venue has opened yet. */
  unread: number;
  closed: boolean;
  /** Of the last letter. */
  at: Iso;
}

/* ═════════════════════════════════════════════════════════════════ business ═══ */

/**
 * staff: today, bookings, redeeming coupons, "closed today", stories, reading results.
 * owner: also everything that costs money or changes what guests are promised (`owner` in METHODS).
 */
export type VenueRole = 'owner' | 'staff';

/** draft → pending → verified · rejected;   verified ⇄ suspended;   rejected → pending */
export type VenueStatus = 'draft' | 'pending' | 'verified' | 'rejected' | 'suspended';

export interface BizVenueRef extends VenueRef {
  /** For the admin in somebody else's venue: `owner`. */
  role: VenueRole;
  /** `waiting` / `refused`: a claim for a venue that is already on the list. A refusal is listed for 30 days. */
  access: 'active' | 'waiting' | 'refused';
  status: VenueStatus;
  plan: PlanId;
}

/** The whole card as the owner edits it. */
export interface BizVenue extends BizVenueRef {
  tagline: L10n;
  about: L10n;
  address: string;
  district: string | null;
  lat: number;
  lng: number;
  timezone: string;
  phone: string | null;
  email?: string | null;
  /** Do guests see the e-mail. */
  emailPublic?: boolean;
  links: VenueLinks;
  priceLevel: 1 | 2 | 3 | null;
  moods: Mood[];
  photos: Photo[];
  week: WeekHours;
  /** From today on. */
  exceptions: HoursException[];
  closedToday: boolean;
  open: OpenState;
  /** The owner hid the card for a while. */
  hidden: boolean;
  /** TAPI is checking it now: the first check, or an appeal against a suspension. */
  inReview: boolean;
  /** Why it was rejected or suspended. */
  statement: Statement | null;
  /** A new name, address or pin of a verified venue waits for the admin; guests see the old one. */
  pendingChange: { name: string | null; address: string | null; lat: number | null; lng: number | null } | null;
  /** What makes the card complete. */
  done: { photo: boolean; hours: boolean; menu: boolean; offer: boolean; about: boolean };
  /* Added on 31.12.2026, always sent. */
  traits?: VenueTrait[];
  /** People who follow the venue. A number, never who. */
  followers?: number;
  /** `hue` was chosen by the owner. `false` = it follows the first photo. */
  hueChosen?: boolean;
  /** When the card last changed: guests read it under the contact. */
  updatedAt?: Iso | null;
  /** Counted from the pin, with it the zone and the currency. */
  town?: TownRef | null;
}

/** One line of „Kogo polecasz” or of „Kto poleca Ciebie”. */
export interface Recommendation {
  venue: VenueRef;
  district: string | null;
  since: Iso;
  /** Both recommend each other: „Polecacie się”. */
  mutual: boolean;
  /** The one who is recommended does not want it: guests do not see it. */
  refused: boolean;
  /** Guests see it now: not refused, and both venues are on the map. */
  shown: boolean;
}
export interface Recommendations {
  /** At most so many in `mine`. */
  max: number;
  /** In the order guests see them. */
  mine: Recommendation[];
  /** Newest first. */
  theirs: Recommendation[];
}

export interface VenuePatch {
  name?: string;
  kind?: VenueKind;
  tagline?: L10n;
  about?: L10n;
  address?: string;
  district?: string | null;
  lat?: number;
  lng?: number;
  phone?: string | null;
  email?: string | null;
  emailPublic?: boolean;
  links?: Partial<VenueLinks>;
  priceLevel?: 1 | 2 | 3 | null;
  moods?: Mood[];
  hidden?: boolean;
  /** At most `TRAIT.max`, each once. */
  traits?: VenueTrait[];
  /** 0–359; `null` = take it from the first photo again. */
  hue?: number | null;
}

export type MenuItemInput = Omit<MenuItem, 'id' | 'photo'> & { photo: NewPhoto | null };
/** Read from a photo of the menu. Nothing is saved until the owner accepts it. */
export interface MenuDraft {
  sections: { name: L10n; items: { name: L10n; note: L10n; priceGrosze: Grosze | null; alcohol: boolean }[] }[];
}

export interface OfferInput {
  title: L10n;
  terms: L10n;
  reward: OfferReward;
  photo: NewPhoto | null;
  cost: Points;
  /** Pieces in total, `null` = no limit. */
  stock: number | null;
  /** Times one guest can use it, `null` = no limit. */
  perGuest: number | null;
  validFrom: Iso | null;
  validTo: Iso | null;
  window: OfferWindow | null;
  /** Left out: `points` when it costs any, `every_tap` when it is free. */
  audience?: OfferAudience;
  /** Left out: `short`. */
  keep?: OfferKeep;
  /**
   * „Dorzuć do zdrapki”: at most this many pieces a day go out as surprises of the day, free of points and out of the same
   * `stock`. Only for offers `points` and `every_tap`. `null` or left out = none.
   */
  daily?: number | null;
}
export interface BizOffer extends Omit<OfferInput, 'photo'> {
  id: Id;
  status: OfferStatus;
  photo: Photo | null;
  left: number | null;
  /** Coupons handed out / confirmed by the staff. */
  claimed: number;
  used: number;
  /** Coupons in guests' hands now: they stay valid also when the offer is paused or removed. `null` = none. */
  out?: { count: number; lastUntil: Iso } | null;
  /** From the scratch card: today, altogether, and how many of those the staff confirmed. */
  dailyOut?: { today: number; given: number; used: number };
  createdAt: Iso;
}

export interface StoryInput {
  photo: NewPhoto | null;
  /** What `media.uploadFilm` answered. Then `photo` is its first picture and is required. */
  video?: Film | null;
  text: L10n;
  action: StoryAction | null;
  hours: 6 | 24 | 48;
}
export interface BizStory extends Omit<Story, 'seen'> {
  live: boolean;
  /** Signed-in people, not openings. Never who. */
  views: number;
}

export interface EventInput {
  title: L10n;
  about: L10n;
  kind: EventKind;
  startsAt: Iso;
  endsAt: Iso | null;
  priceGrosze: Grosze | null;
  ticketUrl: string | null;
  cover: NewPhoto | null;
}

export interface BizToday {
  /** A day at work starts at 05:00 (`DAY_STARTS`): at one in the morning it is still yesterday. */
  date: DateKey;
  open: OpenState;
  closedToday: boolean;
  taps: { today: number; /** The same weekday a week ago, up to this hour. */ weekAgo: number; newGuests: number };
  bookings: { pending: number; confirmed: number; guests: number; next: BizBooking | null };
  /** `used` and `claimed` today, `active` = waiting in guests' hands now. */
  coupons: { used: number; active: number; claimed?: number };
  /** Points guests got for today's taps. */
  points?: Points;
  /** Private messages of guests that wait for an answer (`biz.letters.list`). */
  letters?: number;
  /** One thing worth doing now, `null` = all done. Without `BizNotifyPrefs.hints` only what cannot wait. */
  hint: BizHint | null;
  /** Latest first, at most 20. Never who. `claim` = a guest has just taken a coupon, `coupon` = the staff accepted one. */
  feed: {
    at: Iso;
    kind: 'tap' | 'first_tap' | 'claim' | 'coupon' | 'booking' | 'review' | 'story';
    /** What it was, for `claim` and `coupon`. */
    title?: L10n | null;
  }[];
}
export type BizHint =
  | { key: 'finish_card' | 'add_hours' | 'add_photo' | 'add_menu' | 'add_offer' | 'order_stand' | 'waiting_for_tapi' }
  | { key: 'answer_bookings' | 'answer_reviews'; count: number }
  | { key: 'offer_ending'; offerId: Id; at: Iso }
  | { key: 'trial_ending' | 'plan_ending'; at: Iso }
  | { key: 'quiet'; days: number };

/** A badge from real taps (`VENUE_RANKS`). It gives no better place and no discount. */
export type VenueRankKey = 'bronze' | 'silver' | 'gold' | 'platinum';
export interface VenueRank {
  taps: number;
  /** `null` = no tap yet. */
  key: VenueRankKey | null;
  next: { key: VenueRankKey; from: number } | null;
}
export interface BizResults {
  from: DateKey;
  to: DateKey;
  taps: number;
  guests: { unique: number; new: number; returning: number };
  coupons: { claimed: number; used: number };
  bookings: { count: number; guests: number; noShows: number };
  reviews: { count: number; average: number | null };
  /** Every day of the range, zeros included. Days as in `BizToday.date`, so both screens agree. */
  days: { date: DateKey; taps: number; coupons: number; bookings: number }[];
  /** Only hours with taps. */
  hours: { weekday: Weekday; hour: number; taps: number }[];
  offers: { id: Id; title: L10n; used: number }[];
  /** How many times the card was opened, once a day per phone. Never who. */
  views?: number;
  /** What a bill is here on average, in the owner's own words. `null` = not said, so there is no estimate. */
  averageBillGrosze?: Grosze | null;
  /** From all taps since the beginning, not from the range. */
  rank?: VenueRank;
  /** The range of the same length before, `null` when the venue is younger. */
  before: {
    taps: number;
    guests: number;
    coupons: number;
    bookings: number;
    views?: number;
    newGuests?: number;
    returning?: number;
    claimed?: number;
    bookedGuests?: number;
    noShows?: number;
    reviews?: number;
    average?: number | null;
  } | null;
  /** People who follow the venue now, and how many of them began in this range. Always sent. */
  followers?: { now: number; new: number };
}

/** The big TAK or NIE. A NIE is an answer, not an error. */
export type RedeemCheck =
  | {
      ok: true;
      claimId: Id;
      title: L10n;
      terms: L10n;
      reward: OfferReward;
      /** First name only. */
      guest: string;
      /** Which visit this is, by the guest's taps in this venue only: 1 = the first, 0 = has not tapped here yet. */
      visits?: number;
      /** Count the people before you confirm: `biz.redeem.confirm` then needs `crewHere`. */
      crew?: number | null;
      expiresAt: Iso;
    }
  | {
      ok: false;
      /** `not_now`: a good coupon, but not on this day or at this hour. */
      why: 'unknown' | 'expired' | 'used' | 'cancelled' | 'other_venue' | 'not_now';
      /** When it was used or ran out; for `not_now` when it starts to work. */
      at: Iso | null;
    };
/** One accepted coupon. Never whose. */
export interface Redeemed {
  id: Id;
  at: Iso;
  offerId: Id;
  title: L10n;
  /** Who of the team accepted it, first name. `null` = no longer here. */
  by: string | null;
}

export interface TeamMember {
  id: Id;
  person: Person;
  role: VenueRole;
  me: boolean;
  since: Iso;
}
export interface TeamInvite extends Invite {
  id: Id;
  role: VenueRole;
}

export interface Stand {
  id: Id;
  /** `qr` = printed by the venue, `stand` = ours, with NFC, `sticker` = one code for all stickers of one order. */
  type: 'qr' | 'stand' | 'sticker';
  /** For the QR and the NFC chip: `makeLink('stand', code)`. */
  code: string;
  /** Ours works from the moment it is shipped. */
  active: boolean;
  lastTapAt: Iso | null;
}
/** requested → accepted → shipped → delivered;   requested · accepted → cancelled */
export type StandOrderStatus = 'requested' | 'accepted' | 'shipped' | 'delivered' | 'cancelled';
export interface StandDesign {
  color: 'black' | 'white';
  /** Printed under the logo. */
  caption: string;
}
export interface Address {
  name: string;
  street: string;
  postCode: string;
  city: string;
  phone: string;
}
/** How many stickers can be ordered: `STICKER_ORDER` in config/business.ts, 10 to 100 in tens. */
export interface StandOrder {
  id: Id;
  /** Left out = `stand`. */
  kind?: 'stand' | 'stickers';
  status: StandOrderStatus;
  /** Stands: 1 or 3. Stickers: 10 to 100. */
  quantity: number;
  /** Stickers in this parcel: with a stand they come for 0 zł. */
  stickers?: number;
  design: StandDesign;
  /** `handover` = we bring it in person. */
  delivery: 'courier' | 'handover';
  address: Address;
  /** To pay: `itemsGrosze + shippingGrosze`. The discount is already taken off. */
  itemsGrosze: Grosze;
  shippingGrosze: Grosze;
  /** How much less than without the plan, the delivery included. 0 = nothing. */
  discountGrosze?: Grosze;
  /** The plan the price was counted for. */
  plan?: PlanId;
  /** We received the transfer. */
  paid: boolean;
  tracking: string | null;
  /** Why it was cancelled. */
  reason: string | null;
  createdAt: Iso;
  updatedAt: Iso;
}

export type PlanId = 'base' | 'pro' | 'vip';
export type Period = 'month' | 'year';
export interface PlanLimits {
  activeOffers: number;
  liveStories: number;
  upcomingEvents: number;
  photos: number;
  team: number;
  bookings: boolean;
  resultsDays: number;
  sponsored: boolean;
}
export interface InvoiceData {
  company: string;
  nip: string;
  address: string;
  email: string;
}
export interface BillingRequest {
  id: Id;
  plan: 'pro' | 'vip';
  period: Period;
  priceGrosze: Grosze;
  invoice: InvoiceData;
  status: 'open' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: Iso;
  reason: string | null;
}
/** One line of the history of invoices: a plan, a stand or stickers we were asked for. */
export interface InvoiceRow {
  id: Id;
  what: { type: 'plan'; plan: 'pro' | 'vip'; period: Period } | { type: 'stand' | 'stickers'; quantity: number };
  totalGrosze: Grosze;
  /** `open` = waiting for us, `accepted` = the invoice is on its way or paid, see `paid`. */
  status: 'open' | 'accepted' | 'rejected' | 'cancelled';
  /** We have the transfer. A plan starts only with the money, so for a plan it means `accepted`. */
  paid: boolean;
  /** The data the invoice goes to, `null` for orders: there it is agreed by e-mail. */
  invoice: InvoiceData | null;
  createdAt: Iso;
  /** Why not. */
  reason: string | null;
}
export interface PlanState {
  /** What works now. */
  plan: PlanId;
  by: 'free' | 'trial' | 'paid';
  /** End of the trial or of the paid period. */
  until: Iso | null;
  /** Start of the period that runs now, with `until` it says how much of it is left. `null` on BASE. */
  since?: Iso | null;
  /** Paid plan only: `false` = the owner said „nie przedłużaj”. Nothing renews by itself, it only stops the reminders. */
  renew?: boolean;
  /** Can be started now: never used, and the venue is verified. */
  trialAvailable: boolean;
  /** What this venue would pay for a month of PRO today. */
  proMonthGrosze: Grosze;
  /** Places left at the founders' price. */
  founderPlaces: number;
  limits: PlanLimits;
  /** `team` counts open invitations too. */
  used: { activeOffers: number; liveStories: number; upcomingEvents: number; photos: number; team: number };
  request: BillingRequest | null;
}

export interface BizNotifyPrefs {
  bookings: boolean;
  reviews: boolean;
  /** Also the report of the month. */
  weeklyReport: boolean;
  /** Taps and taken coupons, together every `LIMITS.tapsDigestMin` minutes. Off until the person turns it on. */
  taps?: boolean;
  /** Hints on „Dziś”. On; what cannot wait (bookings to answer) is shown anyway. */
  hints?: boolean;
  /** Trial, plan, stand and stickers. Off = no sound, they still stand in the inbox. */
  orders?: boolean;
}

/* ════════════════════════════════════════════════════════════════════ admin ═══ */

/** "K••••• Z.", "k•••@g•••.com", "••• ••• 770": the clear text comes only from `admin.people.reveal` and `admin.queue.reveal`. */
export type Masked = string;

export type QueueKind = 'venue' | 'venue_claim' | 'venue_change' | 'report' | 'stand_order' | 'billing' | 'account_deletion';

/**
 * What the two directions mean for each kind stands in docs/KONTRAKT.md. How to reach a person is masked here:
 * the phone of an application, the e-mails of a report, the name and the phone on a stand order, the e-mail on an invoice.
 */
export type QueueItem = {
  id: Id;
  at: Iso;
  /** Legal or promised deadline, `null` = none. */
  dueAt: Iso | null;
} & (
  | { kind: 'venue'; venue: BizVenue; contact: VenueApplication }
  | { kind: 'venue_claim'; venue: BizVenue; contact: VenueApplication }
  | { kind: 'venue_change'; venue: BizVenue }
  | { kind: 'report'; report: ReportCase }
  | { kind: 'stand_order'; order: AdminStandOrder }
  | { kind: 'billing'; venue: VenueRef; request: BillingRequest }
  | { kind: 'account_deletion'; person: { id: Id; name: Masked; email: Masked }; venues: VenueRef[] }
);
export interface VenueApplication {
  /** A business contact the applicant gave for this purpose. */
  phone: Masked;
  message: string;
  document: MediaRef | null;
  /** Checked digits, not checked in a register. */
  nip?: string | null;
  proofBy?: VenueProof | null;
}
/** „Jak mamy cię sprawdzić?”: a photo of a document, our call to the number of the venue, or in person. */
export type VenueProof = 'document' | 'phone' | 'visit';
export interface ReportCase {
  /** Something between friends has the closest of these here and its own name in `social`. */
  target: ReportTarget;
  /** What exactly it is, always sent, `null` = just `target`. A photo or words from a capsule, a story, an open group (approving hides it from the town). */
  social?: SocialTarget | null;
  targetId: Id;
  reason: ReportReason;
  message: string;
  /** The reported content as it stands now. */
  text: string | null;
  photo: Photo | null;
  /** The reported recording from a conversation or an opened capsule: the admin may play it for as long as the matter is open. */
  voice?: Voice | null;
  /** The film of a reported story, over its `photo`: the admin watches it for as long as the matter is open. */
  video?: Film | null;
  venue: VenueRef | null;
  /** How many people reported the same thing. */
  count: number;
  /** E-mails left by people without an account. The app cannot write to them, the admin does it by hand. */
  contacts: Masked[];
  /** `coupon_refused`: the coupon the guest pointed at. The code is not here: nobody needs it to judge. */
  claim?: { title: L10n; status: ClaimStatus; at: Iso } | null;
}
/** The clear contact behind one matter. `null` and `[]` = this kind has none. */
export interface QueueContact {
  name: string | null;
  phone: string | null;
  emails: string[];
}

export interface AdminVenueRow extends VenueRef {
  status: VenueStatus;
  hidden: boolean;
  plan: PlanId;
  planBy: PlanState['by'];
  /** End of the trial or of the paid period, `null` on BASE. */
  planUntil?: Iso | null;
  /** `false` = the owner said „nie przedłużaj”. */
  planRenew?: boolean;
  hasOwner: boolean;
  taps30: number;
  lastTapAt: Iso | null;
  town?: TownRef | null;
  /** Only when `listed`: the day its data were last compared with the source. */
  checkedOn?: DateKey | null;
}
export interface AdminVenue {
  venue: BizVenue;
  plan: PlanState;
  owners: { id: Id; name: Masked; email: Masked }[];
  stands: Stand[];
  history: AuditEntry[];
}

export interface AdminPersonRow {
  id: Id;
  name: Masked;
  email: Masked;
  createdAt: Iso;
  lastSeenAt: Iso | null;
  isAdmin: boolean;
  blocked: boolean;
  balance: Points;
  visits: number;
  venues: number;
}
export interface AdminPerson extends AdminPersonRow {
  statement: Statement | null;
  level: Level;
  /** The last 20. `venue` is always `null` here: where a person was is not the admin's business. */
  ledger: LedgerEntry[];
  venueList: BizVenueRef[];
  reportsMade: number;
  reportsAgainst: number;
  history: AuditEntry[];
}

/** Fields are combined with AND. People without the consent to offers are never counted or reached. */
export interface Audience {
  locales?: Locale[];
  interests?: InterestId[];
  visitedVenueId?: Id;
  /** No tap for at least this many days. */
  quietDays?: number;
}
export interface Broadcast {
  id: Id;
  title: L10n;
  body: L10n;
  link: BroadcastLink;
  audience: Audience;
  status: 'scheduled' | 'sending' | 'sent' | 'cancelled';
  sendAt: Iso;
  /** 0 until it goes out. */
  people: number;
  pushes: number;
  /** People who read it (`inbox.markRead`). */
  opened: number;
  topic?: BroadcastTopic;
}
/**
 * offers: to people with the consent to offers. news: „Nowości w TAPI”, to people who switched the topic on, one in
 * `LIMITS.newsEveryDays` days; it does not count into `broadcastsPerWeek`.
 */
export type BroadcastTopic = 'offers' | 'news';

export interface AdminBusiness {
  mrrGrosze: Grosze;
  goal: { mrrGrosze: Grosze; payingVenues: number };
  /** `free`: public venues on BASE. */
  venues: { public: number; paying: number; trial: number; free: number; pro: number; vip: number; founderPlaces: number };
  /** Every venue on a trial, the one that ends first at the top. */
  trials: (VenueRef & { until: Iso; taps30: number; phone: string | null })[];
  /** Paying or trial venues without a tap for 10 days, the longest silence first: call them. The phone is the public one. */
  quietVenues: (VenueRef & { lastTapAt: Iso | null; phone: string | null })[];
  /** Paid periods that end within 10 days: time for the next invoice. */
  renewals: { venue: VenueRef; plan: PlanId; until: Iso; /** `false` = the owner said „nie przedłużaj”. */ renew?: boolean }[];
  /** The last 12 months, oldest first. */
  months: { month: string; mrrGrosze: Grosze; paying: number; joined: number; left: number }[];
  guests: { total: number; active30: number; twoPlaces30: number; offersConsent: number };
  taps: { today: number; week: number };
  coupons30: { claimed: number; used: number };
  stands: { requested: number; accepted: number; shipped: number; delivered: number };
}

/** In years, by the year of birth alone. */
export type AgeBand = '16-17' | '18-24' | '25-34' | '35-44' | '45+';
/** `people: null`: fewer than `CROWD.min` said so, and how many exactly nobody is told. The most first, those at the end. */
export interface CrowdGroup<K extends string> {
  key: K;
  people: number | null;
}
export interface CrowdPart<K extends string> {
  /** Who answered. `likes`: everybody who chose anything; elsewhere the groups on the list added up, so nothing can be subtracted. */
  people: number | null;
  groups: CrowdGroup<K>[];
}
/**
 * „Kto i co” for the admin: what people chose to say about themselves and what is used. Numbers only, never a person. The
 * counters of use know no people, so there the same `CROWD.min` is the smallest number of openings worth saying.
 */
export interface AdminCrowd {
  heardFrom: CrowdPart<HeardFrom>;
  ages: CrowdPart<AgeBand>;
  likes: CrowdPart<InterestId>;
  goesWith: CrowdPart<GoesWith>;
  /** Towns with enough people, at most `CROWD.towns`. `few`: how many more towns have somebody. */
  homes: { people: number | null; groups: { town: TownRef; people: number }[]; few: number };
  /** The last `CROWD.days` days. */
  use: {
    /** The most opened first. `done`: the main thing of that screen was done. `left`: it was the last one before TAPI was closed. */
    screens: { screen: UsageScreen; opened: number | null; done: number | null; left: number | null }[];
    /** The way in, in its own order, only steps somebody has seen. */
    steps: { step: UsageStep; opened: number | null }[];
  };
}

/** Parts of the app, as the counters of use name them. Coarse on purpose: what is used, never which venue and whose page. */
export type UsageScreen = 'city' | 'map' | 'venue' | 'event' | 'tap' | 'friends' | 'talk' | 'plan' | 'rewards' | 'surprise' | 'search' | 'stories' | 'bookings' | 'me' | 'settings' | 'business' | 'other';
/** Steps of the greeting, the guide and the account. */
export type UsageStep =
  | 'hi' | 'guide1' | 'guide2' | 'guide3' | 'guide4'
  | 'mail' | 'code' | 'name' | 'born' | 'consents' | 'likes' | 'heard' | 'with' | 'home' | 'ready';
export type UsageAct = 'open' | 'done' | 'left';
/** One line of a counter: that many times. */
export interface UsageLine {
  at: UsageScreen | UsageStep;
  act: UsageAct;
  n: number;
}

export interface AdminStandOrder extends StandOrder {
  venue: VenueRef;
  /** To print and to write into the chips. One per stand, made when the order is accepted. */
  codes: string[];
  /** One code for all stickers of the order, `null` until it is accepted. */
  stickerCode?: string | null;
}

export type SpotKind = 'landmark' | 'museum' | 'church' | 'park' | 'view' | 'walk' | 'market' | 'fun';
/** A sight or a walk the day planner can use. Not a venue. */
export interface Spot {
  id: Id;
  /** Missing = 'landmark'. */
  kind?: SpotKind;
  district?: string | null;
  /** Without 'hours' a `week: null` means always open, with it: nobody has checked. The same for 'price' and 0 zł. */
  check?: SpotCheck[];
  link?: string | null;
  name: L10n;
  note: L10n;
  lat: number;
  lng: number;
  address: string | null;
  priceGrosze: Grosze;
  stayMin: number;
  moods: Mood[];
  interests: InterestId[];
  /** `null` = always open, see `check`. */
  week: WeekHours | null;
  cover: Photo | null;
  active: boolean;
  /** Counted from the pin, always sent. */
  town?: TownRef | null;
}
export type SpotInput = Omit<Spot, 'id' | 'cover' | 'town'> & { cover: NewPhoto | null };
/** A city event has its own place instead of a venue. */
export type CityEventInput = EventInput & { place: EventCard['place'] };

export interface FlagRow {
  key: FlagKey;
  on: boolean;
  updatedAt: Iso | null;
}

export interface AuditEntry {
  id: Id;
  at: Iso;
  /** The admin's or the owner's name, "TAPI" for the clock. */
  actor: string;
  /** The method that did it, for example "admin.venues.suspend". */
  action: string;
  target: { type: 'venue' | 'person' | 'report' | 'stand_order' | 'billing' | 'broadcast' | 'event' | 'spot' | 'flag' | 'other'; id: Id | null; label: string };
  note: string | null;
}

/* ══════════════════════════════════════════════════════════════════ methods ═══ */

/**
 * Who may call:
 *   public  anyone; a signed-in person additionally gets what is theirs
 *   user    signed in, terms accepted, not blocked
 *   biz     a `user` who is an active member of `args.venueId` (or the admin); the server checks that
 *           first, and then that every other id in the arguments belongs to that same venue. A venue
 *           that does not exist answers like a foreign one: `not_allowed: role`
 *   admin   a `user` with isAdmin
 */
export type Auth = 'public' | 'user' | 'biz' | 'admin';

type R<A extends Auth, Args, Result> = { kind: 'read'; auth: A; args: Args; result: Result };
type W<A extends Auth, Args, Result> = { kind: 'write'; auth: A; args: Args; result: Result };
type None = Record<string, never>;
type Ok = { ok: true };
type V = { venueId: Id };

export interface Methods {
  /* ─── session, profile, notifications ─── */
  'session.get': R<'public', None, Session>;
  /**
   * `name` is required the first time. A version that is no longer current: `conflict: changed`.
   * The age: `birthYear`, required the first time (`oldEnough` in config/business.ts says what to ask). Too young:
   * `not_allowed: age`. In the one year that does not settle it `age16` is needed as well: `invalid: { age16 }`.
   * `age16: true` alone still works for an app from before the year of birth.
   */
  'profile.acceptTerms': W<'user', { version: string; name?: string; age16?: true; birthYear?: number; offersConsent: boolean; locale: Locale }, Session>;
  /**
   * `handle`: `HANDLE` in config/business.ts, a new one once in `HANDLE.changeDays` days (`too_soon`), `null` gives it
   * up at once. Taken: `conflict: taken`. `phone`, `city`, `birthYear`, `surname`, `heardFrom`, `goesWith`, `home`, `about`, `birthday`: `null` erases them.
   * `look` is a drawn face and is worn at once, as `avatar`; a photograph sent as `avatar` leaves it for later. `birthday` sets
   * `birthYear` too, and a different `birthYear` erases it.
   */
  'profile.update': W<
    'user',
    {
      name?: string; avatar?: MediaRef | null; locale?: Locale; interests?: InterestId[]; privacy?: Partial<Privacy>;
      handle?: string | null; phone?: string | null; city?: CityId | null; birthYear?: number | null;
      surname?: string | null; heardFrom?: HeardFrom | null; goesWith?: GoesWith | null; home?: TownId | null; look?: string | null; about?: string | null; birthday?: DateKey | null;
      /** `useTown` does it. Only the town: where exactly the phone is never leaves it. */
      town?: TownId | null;
    },
    Me
  >;
  /** While typing a new nick, also before the terms are accepted. `taken` also for reserved words. */
  'profile.checkHandle': R<'user', { handle: string }, { state: 'free' | 'mine' | 'taken' | 'format' }>;
  'profile.counts': R<'user', None, ProfileCounts>;
  'profile.wishes': R<'user', None, Wish[]>;
  /** `wanted: false` takes it back. */
  'profile.wish': W<'user', { kind: WishKind; value: string; wanted: boolean; /** Chosen from our list: then only that one counts, not another of the same name. */ town?: TownId; /** `kind: 'venue'` needs it, and `value` is then what the person sees as its name. */ venueId?: Id }, Wish[]>;
  'profile.setOffersConsent': W<'user', { granted: boolean }, Me>;
  /** A phone belongs to one account: registering takes the token away from any other. */
  'push.register': W<'user', { token: string; platform: 'ios' | 'android' }, Ok>;
  'push.unregister': W<'user', { token: string }, Ok>;
  'inbox.list': R<'user', Paged, Page<Notification>>;
  'inbox.markRead': W<'user', { ids: Id[] | 'all' }, { unread: number }>;
  'inbox.prefs': R<'user', None, NotifyPrefs>;
  'inbox.setPrefs': W<'user', Partial<NotifyPrefs>, NotifyPrefs>;

  /* ─── city ─── */
  /**
   * Whatever takes `town` answers about that town alone. Without it: everything we have, as before there were towns.
   * An unknown town: `invalid: { town: 'unknown' }`.
   */
  'towns.get': R<'public', { town: TownId }, TownNow>;
  /** Only verified, not hidden venues. `smart` = sponsored (max 1 per page), open now, matching interests, near. */
  'venues.list': R<
    'public',
    Paged & {
      /** Name, kind, district, dishes. Without accents and capitals. */
      q?: string;
      /** Used for distances and never stored. */
      near?: LatLng;
      town?: TownId;
      withinM?: number;
      kinds?: VenueKind[];
      moods?: Mood[];
      openNow?: boolean;
      hasOffer?: boolean;
      takesBookings?: boolean;
      maxPriceLevel?: 1 | 2 | 3;
      /** At least this average, from 1 to 5. Venues without a review drop out: say it beside the filter. */
      minRating?: number;
      /** As it is written on the card. */
      district?: string;
      /** Any of them. */
      traits?: VenueTrait[];
      /** Only those I follow. Without an account: `not_signed_in`. */
      followed?: boolean;
      /** Only those with an event still to come. */
      hasEvent?: boolean;
      /**
       * `near` needs `near`. `cheap`: by price level, venues that gave none last. `popular`: by different guests in the
       * last `POPULAR.days` days; those with too few to compare (`popular: false`) come after, the best rated first.
       */
      sort?: 'smart' | 'near' | 'rating' | 'new' | 'cheap' | 'popular';
    },
    /** `total`: how many there are altogether, for „Pokaż 12 miejsc”. Always sent. */
    Page<VenueCard> & { total?: number }
  >;
  /** All public venues at once for the map, at most 1000. */
  'venues.pins': R<'public', { town?: TownId }, VenuePin[]>;
  /** By id or by slug. A venue that is not public answers its team and the admin, `not_found` to others. */
  'venues.get': R<'public', ({ venueId: Id } | { slug: string }) & { near?: LatLng }, VenueDetail>;
  'venues.menu': R<'public', V, MenuSection[]>;
  /**
   * The deck of visiting cards at the end of Odkrywaj: public venues with any way to reach them. The order is the same for
   * everybody and cannot be bought: open now first, then drawn anew every day (`date`), each venue with the same chance.
   * Say so beside the deck. `limit`: 1–30, by itself 12.
   */
  'venues.cards': R<'public', { near?: LatLng; town?: TownId; limit?: number }, { date: DateKey; cards: ContactCard[] }>;
  'today.cards': R<'public', { near?: LatLng; town?: TownId }, { date: DateKey; cards: TodayCard[] }>;
  /** „Nie wiem”: one open place at random, `null` when nothing is open. */
  'venues.surprise': R<'public', { near?: LatLng; town?: TownId; kinds?: VenueKind[]; notIds?: Id[] }, VenueCard | null>;
  /** Not finished, by start. Without dates: from today on. */
  'events.list': R<
    'public',
    Paged & {
      from?: DateKey;
      to?: DateKey;
      q?: string;
      kinds?: EventKind[];
      free?: boolean;
      near?: LatLng;
      /** City events count to the town nearest to their pin. */
      town?: TownId;
      /** Of the venue. City events have none and drop out. */
      district?: string;
      /** Only of venues I follow. Without an account: `not_signed_in`. */
      followed?: boolean;
    },
    Page<EventCard> & { total?: number }
  >;
  'events.get': R<'public', { eventId: Id; near?: LatLng }, EventDetail>;
  /**
   * Beside a venue: first those it recommends, in its order, then the nearest ones up to `RECOMMEND.nearM`, together at
   * most `RECOMMEND.beside`. Nobody pays for a place here. `near` only fills `distanceM`.
   */
  'venues.nearby': R<'public', V & { near?: LatLng }, NearbyVenue[]>;
  /** While typing, from 2 letters on, at most 6 rows. The best match first, whatever its kind. */
  'search.suggest': R<'public', { q: string; town?: TownId }, Suggestion[]>;
  'map.stats': R<'public', { town?: TownId }, MapStats>;
  /** Unseen first, at most 30 venues. */
  'stories.list': R<'public', { venueId?: Id; near?: LatLng; town?: TownId }, StoryRing[]>;
  /** Without an account nothing is stored: the view remembers it on the phone. */
  'stories.seen': W<'public', { storyIds: Id[] }, Ok>;
  'saves.list': R<'user', { near?: LatLng }, { venues: VenueCard[]; events: EventCard[] }>;
  /**
   * A saved event is also remembered for the person: one message the day before (`remind: false` switches it off).
   * `remindAt` says when it comes, `null` = it will not: promise nothing then.
   * `going` („Idę”) is only for an event, and whoever goes keeps it saved: `saved: false` takes back both. Left out = as it
   * was. An event that is over or called off answers `expired`. The answer about an event always says `going`.
   */
  'saves.set': W<'user', { type: 'venue' | 'event'; id: Id; saved: boolean; remind?: boolean; going?: boolean }, { saved: boolean; remindAt?: Iso | null; going?: boolean }>;
  /** Those with the newest news first. `fresh`: how many have news I have not seen. */
  'follows.list': R<'user', { near?: LatLng }, { items: FollowedVenue[]; fresh: number }>;
  /**
   * `notify` is the consent to messages about new offers, events and stories of this one venue, so the screen has to say
   * so beside the button. Left out = unchanged, and off when the person has just begun to follow.
   */
  'follows.set': W<'user', V & { following: boolean; notify?: boolean }, { following: boolean; notify: boolean }>;
  /** I have looked at the list: nothing in it is new any more. */
  'follows.seen': W<'user', None, Ok>;
  /** The last changed first. */
  'collections.list': R<'user', None, Collection[]>;
  'collections.get': R<'user', { collectionId: Id; near?: LatLng }, CollectionDetail>;
  /** Without `collectionId`: a new one, with `venueIds` also the undo of a removal. `venueIds` replaces the whole list. */
  'collections.save': W<'user', { collectionId?: Id; name?: string; venueIds?: Id[] }, Collection>;
  /** One place in or out. Repeating it changes nothing. */
  'collections.put': W<'user', { collectionId: Id; venueId: Id; inside: boolean }, Collection>;
  'collections.remove': W<'user', { collectionId: Id }, Ok>;
  /**
   * The lists kept so far on the phone. One with the same name gets the missing places, places that are gone are left
   * out, and nothing already here is removed. Called through `moveCollections` from src/view/api after signing in.
   */
  'collections.import': W<'user', { collections: { name: string; venueIds: Id[] }[] }, Collection[]>;

  /* ─── taps, points, coupons ─── */
  /**
   * What is behind a stand code (from `parseLink(scanned)` or typed), before signing in and before the
   * tap. A venue that takes no taps now: `not_allowed: off`.
   */
  'tap.preview': R<'public', { code: string }, TapPreview>;
  /** `at` only when the guest gave the location: checked, not stored. */
  'tap.checkIn': W<'user', { code: string; at?: LatLng & { accuracyM: number } }, TapResult>;
  'tap.history': R<'user', Paged & { venueId?: Id }, Page<Visit>>;
  'tap.fog': R<'user', { town?: TownId }, Fog>;
  'points.get': R<'user', None, PointsSummary>;
  'points.ledger': R<'user', Paged, Page<LedgerEntry>>;
  /** Live offers in the city, those within reach first. */
  'coupons.list': R<'public', Paged & { venueId?: Id; near?: LatLng; town?: TownId; claimable?: boolean }, Page<Offer>>;
  /**
   * Takes the points and gives a ten-minute coupon. The same offer claimed again returns the active coupon.
   * `offer_per_guest` counts active and used coupons, the daily `claims` limit every coupon taken.
   * `full`: no pieces left. `closed`: the venue is shut or outside the offer's hours. `expired`: the offer
   * ended. `conflict: already_open`: another coupon is active, `id` is that coupon.
   */
  'coupons.claim': W<'user', { offerId: Id }, Claim>;
  /** Asked every 2 s while the coupon is on screen: `used` starts the celebration. */
  'coupons.status': R<'user', { claimId: Id }, Claim>;
  /** Gives the points back at once. Only an active coupon. */
  'coupons.cancel': W<'user', { claimId: Id }, Claim>;
  'coupons.mine': R<'user', Paged & { status?: ClaimStatus }, Page<Claim>>;
  /** The scratch card of today. Without `town` the town of the account. */
  'daily.get': R<'public', { town?: TownId }, Daily>;
  /**
   * Opens it: call it at the first touch, show the prize when the paint is off. Asked again, also from another phone, it
   * answers the same. Without an account it gives the small prize everybody without an account has today and remembers
   * nothing; `guest: true` after signing in the same day hands over exactly that one, unless today's is open already.
   */
  'daily.open': W<'public', { town?: TownId; guest?: boolean }, Daily>;

  /* ─── bookings ─── */
  /**
   * Every start that falls on this calendar day, so 00:30 after a Friday night is listed on Saturday.
   * `slots: []` = no booking that day.
   */
  'bookings.slots': R<'public', V & { date: DateKey; party: number }, { slots: Slot[]; open: boolean }>;
  /** My other booking here overlaps with this time: `conflict: already_open`, `id` is that booking. */
  'bookings.create': W<'user', V & { date: DateKey; time: HHmm; party: number; name: string; phone?: string; note?: string }, Booking>;
  /** `upcoming` soonest first, `past` newest first. */
  'bookings.mine': R<'user', Paged & { when: 'upcoming' | 'past' }, Page<Booking>>;
  'bookings.get': R<'user', { bookingId: Id }, Booking>;
  'bookings.cancel': W<'user', { bookingId: Id }, Booking>;

  /* ─── day plan ─── */
  /**
   * Nothing is saved. Fewer stops than usual, or none, when not enough is open: `days[n].short` says why. A whole day (a trip, or
   * more than 8 hours) is spread from morning till evening: what is left between `leave`, the way and the next `arrive` is free time.
   */
  'plans.generate': R<'public', PlanRequest, PlanDraft>;
  /** One day again from nothing, the other days stay as they are. Fills an empty day too. */
  'plans.refill': R<'public', { request: PlanRequest; stops: PlanPlaceRef[]; day: number }, PlanDraft>;
  /** At most `PLANNER.maxStops` stops a day, here and below. Other places for one stop, at most 5, the best first. */
  'plans.swaps': R<'public', { request: PlanRequest; stops: PlanPlaceRef[]; index: number }, PlanStop[]>;
  /**
   * What can be added to a day: at most `PLANNER.options`, the best first, none that is in the plan already. `index` = before
   * which one of `stops`, missing = as the last one of that day. With `q` (a name, a kind, a district) also what is closed
   * then or too late, with its `warning`.
   */
  'plans.options': R<'public', { request: PlanRequest; stops: PlanPlaceRef[]; day: number; index?: number; q?: string; types?: PlanPlaceRef['type'][] }, PlanStop[]>;
  /** Counts the times again after the guest moved, removed or swapped stops. */
  'plans.fit': R<'public', { request: PlanRequest; stops: PlanPlaceRef[] }, PlanDraft>;
  'plans.save': W<'user', { planId?: Id; name: string; request: PlanRequest; stops: PlanPlaceRef[] }, Plan>;
  'plans.rename': W<'user', { planId: Id; name: string }, PlanCard>;
  'plans.mine': R<'user', Paged, Page<PlanCard>>;
  /** My plan that has a day today, the latest saved one. For „następny punkt” outside the planner. */
  'plans.today': R<'user', None, Plan | null>;
  /** Mine by id, anyone's by the share code. */
  'plans.get': R<'public', { planId: Id } | { shareCode: string }, Plan>;
  /** `on: false` makes the old link dead for good. */
  'plans.share': W<'user', { planId: Id; on: boolean }, PlanCard>;
  'plans.remove': W<'user', { planId: Id }, Ok>;

  /* ─── friends and rooms ─── */
  /** What an opened link is, before joining: a friend, a room or a venue's team. */
  'invites.preview': R<'public', { kind: InvitePreview['kind']; code: string }, InvitePreview>;
  'friends.list': R<'user', None, Friend[]>;
  /** My current invite, a new one when the old ran out. */
  'friends.invite': W<'user', { renew?: boolean }, Invite>;
  /** Both become friends at once. Already friends: returns the friend. My own code: `conflict: already_member`. */
  'friends.accept': W<'user', { code: string }, Friend>;
  'friends.remove': W<'user', { personId: Id }, Ok>;
  /**
   * A friend, somebody from a shared room, or somebody whose request I have (also one I refused).
   * Ends the friendship, hides their messages from me and closes my invites and rooms to them. They are not told.
   */
  'friends.block': W<'user', { personId: Id }, Ok>;
  'friends.unblock': W<'user', { personId: Id }, Ok>;
  'friends.blocked': R<'user', None, Person[]>;
  /** Points from taps alone. With `town`: points and places from there, the level stays the whole one. */
  'friends.ranking': R<'user', { period: 'month' | 'all'; town?: TownId }, FriendsRanking>;
  /** Friends who came by my link and still are my friends, the newest first, at most 50. */
  'friends.invited': R<'user', None, InvitedFriend[]>;
  /** Only the whole nick, "@" and capitals do not matter. `null`: nobody, or somebody who does not want to be found. */
  'friends.find': R<'user', { handle: string }, FoundPerson | null>;
  /**
   * Friendship needs both. They asked first: we are friends at once (`state: 'friend'`). A refusal is never told: the
   * request looks as if it still waited, and runs out after `FRIENDS.askDays`.
   */
  'friends.ask': W<'user', { handle: string }, FoundPerson>;
  /** `mine`: waiting for others. */
  'friends.asks': R<'user', None, { toMe: FriendAsk[]; mine: FriendAsk[] }>;
  'friends.answer': W<'user', { askId: Id; accept: boolean }, { friend: Friend | null }>;
  /** Takes my own request back. */
  'friends.cancelAsk': W<'user', { askId: Id }, Ok>;
  'friends.badge': R<'user', None, FriendsBadge>;
  /** Which friends say „Jestem tu” right now, and where I do. For the list and for the map. */
  'friends.here': R<'user', None, { mine: HereNow | null; friends: FriendHere[] }>;
  /** „Już mnie tu nie ma”: ends mine in every conversation at once. */
  'friends.endHere': W<'user', None, Ok>;
  /**
   * „Idę do Ciebie”, to a friend from `friends.here`: opens our conversation and sends „Będę o …” with the place.
   * They are no longer there: `expired`.
   */
  'friends.comeOver': W<'user', { personId: Id; arriveAt: Iso }, { talkId: Id; message: TalkMessage }>;

  /** One friend, everything at once. My own `personId`: my page as my friends see it. Anybody else: `not_found`. */
  'friends.page': R<'user', { personId: Id }, FriendPage>;
  /** Everybody who said „Jestem tu” in a venue, one pin for one venue. `town`: only from there. */
  'friends.map': R<'user', { town?: TownId }, VenueWithFriends[]>;

  /** The row of circles above Znajomi: my own stories, my friends' and those of the venues I follow. */
  'moments.circles': R<'user', None, Circles>;
  /** For the card of a venue: its own stories beside those my friends (and I) made there. */
  'moments.at': R<'user', { venueId: Id }, { venue: StoryRing | null; friends: MomentRing[] }>;
  /**
   * Either `photo` (purpose `moment`, with an optional `text`) or `theme` with a `text`. `hideFrom`: friends who will not see
   * this one; whoever is on `moments.hidden` never does. Above `MOMENT.perDay`: `limit: moments`.
   */
  'moments.add': W<'user', { photo?: NewPhoto; theme?: TalkTheme; text?: string; venueId?: Id; hideFrom?: Id[] }, Moment>;
  /** Mine, at once and everywhere, also where it was quoted. One that is not there any more is no error. */
  'moments.remove': W<'user', { momentId: Id }, Ok>;
  /** Unknown ones are left out silently. */
  'moments.seen': W<'user', { momentIds: Id[] }, Ok>;
  /** Only for the author, everybody else gets `not_found`. */
  'moments.seenBy': R<'user', { momentId: Id }, MomentViews>;
  /** Whom this one is hidden from, from now on: the whole list. Only for the author. */
  'moments.hideFrom': W<'user', { momentId: Id; personIds: Id[] }, MomentViews>;
  /** Friends who never see my stories. They are not told. */
  'moments.hidden': R<'user', None, Person[]>;
  'moments.setHidden': W<'user', { personId: Id; hidden: boolean }, Ok>;
  /** An answer is a message in our conversation (`talks.openPair` is done here): `TalkContent` `moment`. */
  'moments.reply': W<'user', { momentId: Id; text: string }, { talkId: Id; messageId: Id }>;
  /** The first one writes to the conversation, another changes that message, `null` takes it back. */
  'moments.react': W<'user', { momentId: Id; key: ReactionKey | null }, Moment>;

  /** ready, filling, sealed (the nearest first), opened (the newest first). */
  'capsules.list': R<'user', None, CapsuleCard[]>;
  'capsules.get': R<'user', { capsuleId: Id }, Capsule>;
  /**
   * Alone, with `personId` (a friend) or with `talkId` (a crew of mine: everybody who is in it now). Opens on `opensOn`, from
   * tomorrow to `CAPSULE.years` ahead, or with `onReturn` in `venueId`: exactly one of the two.
   */
  'capsules.create': W<
    'user',
    { name: string; theme?: TalkTheme; personId?: Id; talkId?: Id; venueId?: Id; opensOn?: DateKey; onReturn?: boolean },
    Capsule
  >;
  /** While it is `filling`, later `not_allowed: state`. Limits for one person: `CAPSULE`. */
  'capsules.put': W<'user', { capsuleId: Id; thing: NewCapsuleThing }, Capsule>;
  /** All my things out, while it is `filling`. One by one is not possible: nobody sees them. */
  'capsules.takeBack': W<'user', { capsuleId: Id }, Capsule>;
  /** For good. Only whoever looks after it; an empty one cannot be closed (`not_allowed: state`). */
  'capsules.seal': W<'user', { capsuleId: Id }, Capsule>;
  /** For everybody in it. Before its day `too_soon`; before I came back to its place `not_allowed: needs_tap`. */
  'capsules.open': W<'user', { capsuleId: Id }, Capsule>;
  /** One thing of mine, after the opening. */
  'capsules.removeThing': W<'user', { capsuleId: Id; thingId: Id }, Capsule>;
  /** I leave, at any time, and take everything of mine with me. Leaving the crew does the same. The last one takes the capsule. */
  'capsules.leave': W<'user', { capsuleId: Id }, Ok>;

  /** `text` searches the names (and what an open one says about itself). Open ones: `town` (missing = everywhere), the biggest first. */
  'groups.list': R<'user', Paged & { town?: TownId; topic?: GroupTopic; text?: string }, GroupList>;
  /**
   * Whoever leads the crew shows it to the town, or changes what stands there. The account has to be `GROUP.accountDays` old
   * (`too_soon`); one that TAPI took down stays down (`not_allowed: blocked`).
   */
  'groups.publish': W<'user', { talkId: Id; topic: GroupTopic; about?: string; town: TownId }, OpenGroup>;
  /** A closed crew again. Nobody leaves, requests are dropped. */
  'groups.unpublish': W<'user', { talkId: Id }, Ok>;
  'groups.ask': W<'user', { groupId: Id; text?: string }, OpenGroup>;
  /** One that is not there is no error. */
  'groups.cancelAsk': W<'user', { groupId: Id }, Ok>;
  /** What waits for my decision, in one group or in all I lead. */
  'groups.asks': R<'user', { groupId?: Id }, GroupAsk[]>;
  /** A refusal is silent: the other person keeps seeing `asked`. */
  'groups.answer': W<'user', { askId: Id; accept: boolean }, Ok>;

  'rooms.mine': R<'user', None, RoomCard[]>;
  /** At most `ROOM.daysAhead` ahead. */
  'rooms.create': W<'user', { name: string; startsAt: Iso }, Room>;
  /** Already inside: returns the room. */
  'rooms.join': W<'user', { code: string }, Room>;
  'rooms.get': R<'user', { roomId: Id }, Room>;
  /** The last owner's room passes to the longest member; the last one out closes it. */
  'rooms.leave': W<'user', { roomId: Id }, Ok>;
  /** Owner only. Also changes the code. */
  'rooms.removeMember': W<'user', { roomId: Id; personId: Id }, Room>;
  /** Newest first. Reading the first page also marks the room as read. */
  'rooms.messages': R<'user', Paged & { roomId: Id }, Page<RoomMessage>>;
  /** Sending a plan also switches its link on, so the others can open it. */
  'rooms.send': W<'user', { roomId: Id; content: { type: 'text'; text: string } | { type: 'venue'; venueId: Id } | { type: 'plan'; planId: Id } }, RoomMessage>;
  /** Only my own. */
  'rooms.removeMessage': W<'user', { roomId: Id; messageId: Id }, Ok>;
  /** One vote per person; a venue nobody proposed yet joins the list. `null` takes the vote back. */
  'rooms.vote': W<'user', { roomId: Id; venueId: Id | null }, Room>;
  'rooms.photos': R<'user', { roomId: Id }, RoomPhoto[]>;
  'rooms.addPhoto': W<'user', { roomId: Id; photo: NewPhoto }, RoomPhoto>;
  /** Only my own, also after they unlock. */
  'rooms.removePhoto': W<'user', { roomId: Id; photoId: Id }, Ok>;

  /* ─── conversations ─── */
  /** Pinned first, then by `at`, newest first. An empty pair is not here yet. */
  'talks.list': R<'user', Paged, TalkList>;
  'talks.get': R<'user', { talkId: Id }, Talk>;
  /** Older messages, newest first. Marks nothing as read. A person who joined a crew sees what was written since. */
  'talks.messages': R<'user', Paged & { talkId: Id }, Page<TalkMessage>>;
  /**
   * The only question an open conversation repeats, every `pollMs`; a closed one asks nothing. It also says two things
   * about me, so that they need no calls of their own: `readTo`, the `no` of the last message I have seen (it never
   * goes back), and `doing`, true for `TALK.doingSeconds` after the last call that said it.
   */
  'talks.sync': R<'user', { talkId: Id; since?: string; readTo?: number; doing?: TalkDoing }, TalkSync>;
  /** Words in texts, captions, questions and names of cards, without accents and capitals, 2 characters or more. Newest first. */
  'talks.search': R<'user', Paged & { talkId: Id; text: string }, Page<TalkMessage>>;
  /** The message with up to `TALK.around` older and as many newer ones, oldest first: a result of the search read in its place. */
  'talks.around': R<'user', { talkId: Id; messageId: Id }, TalkMessage[]>;
  /** All photos sent here, newest first. The sealed ones of an evening are `rooms.photos`. */
  'talks.photos': R<'user', Paged & { talkId: Id }, Page<TalkPhoto>>;
  /** A crew behind a link. */
  'talks.preview': R<'public', { code: string }, TalkPreview>;
  /** Places whose sticker I have: a real tap there, the place is public. The last visited first. */
  'talks.stickers': R<'user', None, VenueRef[]>;
  'talks.night': R<'user', None, TalkNight>;
  'talks.setNight': W<'user', { on?: boolean; from?: HHmm; to?: HHmm }, TalkNight>;

  /** „Napisz”. Only a friend, anybody else is `not_found`. Always the same conversation. The other person hears of it with the first message. */
  'talks.openPair': W<'user', { personId: Id }, Talk>;
  /** A crew. `personIds` are my friends, they may be none: then there is the link. */
  'talks.create': W<'user', { name: string; personIds: Id[]; picture?: NewPhoto; sign?: TalkSign; theme?: TalkTheme }, Talk>;
  /** By the code of a crew. Already inside: returns it. The code of an evening goes to `rooms.join`. */
  'talks.join': W<'user', { code: string }, Talk>;
  /** crew: anybody inside. evening: name and picture its owner. pair: the colour only. */
  'talks.update': W<'user', { talkId: Id; name?: string; picture?: NewPhoto | null; sign?: TalkSign; theme?: TalkTheme }, Talk>;
  /** Only mine, nobody sees it. `mute`: for an hour, until `TALK.morning`, until I switch it off; `null` = it rings again. */
  'talks.setPrefs': W<'user', { talkId: Id; mute?: 'hour' | 'morning' | 'always' | null; pinned?: boolean; receipts?: boolean; mentionsRing?: boolean }, Talk>;
  /**
   * My friends, by anybody inside; into an evening until `revealAt`. Who is already here changes nothing. Who left by
   * themselves comes back only by the link: missing in `people` of the answer, so offer to send it. Whom the owner took
   * out, only the owner adds again.
   */
  'talks.addPeople': W<'user', { talkId: Id; personIds: Id[] }, Talk>;
  /** Owner only. Also changes the code. */
  'talks.removePerson': W<'user', { talkId: Id; personId: Id }, Talk>;
  /** Owner only: the old link stops working. */
  'talks.renewCode': W<'user', { talkId: Id }, Talk>;
  /**
   * crew and evening: as `rooms.leave`. pair: empties it for me and takes it off my list; the other person keeps
   * theirs, and the next message brings the conversation back.
   */
  'talks.leave': W<'user', { talkId: Id }, Ok>;
  /** All of it, without opening: from the list, from a notification. */
  'talks.markRead': W<'user', { talkId: Id }, Ok>;

  'talks.send': W<'user', { talkId: Id; content: TalkDraft; replyTo?: Id; effect?: TalkEffect; mentions?: TalkMention[] }, TalkMessage>;
  /**
   * Passes a message on, to at most `TALK.forwardTo` of my conversations, all or none. A text, a place, a plan with a
   * live link, an event, an offer, a sticker everybody has. A photo and a recording only my own: the others get a copy
   * of their own. Everything else (whose photo, a poll, „Jestem tu”, a booking) is `not_allowed: state`; `canForward`
   * in the view says it before the button is drawn.
   */
  'talks.forward': W<'user', { talkId: Id; messageId: Id; to: Id[] }, { talkIds: Id[] }>;
  /** Only my own text or caption, for `TALK.editMin`: later `conflict: too_late`. */
  'talks.edit': W<'user', { talkId: Id; messageId: Id; text: string; mentions?: TalkMention[] }, TalkMessage>;
  /** Only my own, at any time. A trace stays, the content and its file do not, neither in quotes. */
  'talks.removeMessage': W<'user', { talkId: Id; messageId: Id }, Ok>;
  /** One per person: another key replaces it, `null` takes it back. */
  'talks.react': W<'user', { talkId: Id; messageId: Id; key: ReactionKey | null }, TalkMessage>;
  /** For everybody, by anybody inside. One at a time, `null` = none. */
  'talks.pin': W<'user', { talkId: Id; messageId: Id | null }, Talk>;
  /** My whole answer, `[]` takes it back. Closed: `not_allowed: state`. */
  'talks.votePoll': W<'user', { talkId: Id; messageId: Id; optionIds: Id[] }, TalkMessage>;
  /** The author or the owner of the conversation. For good. */
  'talks.closePoll': W<'user', { talkId: Id; messageId: Id }, TalkMessage>;
  /** Only my own. `null` = „jestem”, and that is for good. */
  'talks.setEta': W<'user', { talkId: Id; messageId: Id; arriveAt: Iso | null }, TalkMessage>;

  /* ─── reviews, reports, account ─── */
  /**
   * The card was really opened. Adds one to the counter of the day and keeps nothing about who. Call it through
   * `countView()` (api/views.ts): it asks once a day per venue. The team and a hidden venue are not counted.
   */
  'venues.viewed': W<'public', V, Ok>;
  /**
   * The counters of use: how many times a part of the app was opened, used or left, added to one line of the day and the town.
   * Nothing about who and nothing about the phone, not even for a limit. A town without places of ours counts as none. Call it
   * through `api/usage.ts`, which sends one small parcel now and then, and never when somebody switched it off.
   */
  'usage.add': W<'public', { town?: TownId | null; lines: UsageLine[] }, Ok>;
  /**
   * Which place of Google this is, so Google can draw its own card of it: rating, number of opinions, photographs with their
   * authors. Nothing of that comes through us or is kept. `null` = Google does not know the place. Every answer is counted
   * (`GOOGLE_CARD`), so ask only when somebody opens the card, and when it is refused open Google Maps instead.
   */
  'venues.google': W<'public', V, GoogleCard | null>;
  'reviews.list': R<'public', Paged & V, Page<Review>>;
  /** One per guest and venue: writing again replaces it. Not by the venue's own team. */
  'reviews.save': W<'user', V & { stars: 1 | 2 | 3 | 4 | 5; text: string }, Review>;
  'reviews.remove': W<'user', { reviewId: Id }, Ok>;
  /** My private conversation with a venue; an empty one when nobody has written yet. */
  'letters.get': R<'user', V, VenueLetters>;
  /** `not_allowed: off`: nobody reads there (`reads`) or the venue closed the conversation. `own_venue`: I work there. */
  'letters.send': W<'user', V & { text: string }, VenueLetters>;
  /** The answers were on the screen. */
  'letters.seen': W<'user', V, Ok>;
  /** The whole conversation goes away on both sides. A closed one stays closed. */
  'letters.remove': W<'user', V, Ok>;
  /**
   * `email` is required without an account. `claimId` only with `coupon_refused`: my own coupon from that venue
   * (`coupons.mine`), so that a person can check what happened.
   */
  'reports.create': W<'public', { target: ReportTarget | SocialTarget; targetId: Id; reason: ReportReason; message?: string; email?: string; claimId?: Id }, Ok>;
  /** Everything we hold about the person, ready to save as a file. */
  'account.export': R<'user', None, { generatedAt: Iso; data: Record<string, unknown> }>;
  /**
   * `deleted`: gone already, sign out. `scheduled`: the person is the only owner of a venue, so the
   * admin closes that first; it happens on `dueAt` at the latest, with or without the admin.
   * A repeated call that answers `not_signed_in` means the first one worked. The last admin: `conflict: last_one`.
   * `when: 'later'`: `scheduled` for everybody, on `dueAt` (`LIMITS.deletionDays`) it is gone for good. Until then the
   * account sleeps: friends do not see it, nothing arrives, and signing in shows `Me.deletion` with `account.keep`
   * beside `account.delete` for right now. Left out = now.
   */
  'account.delete': W<'user', { confirm: true; when?: 'now' | 'later' }, { status: 'deleted' } | { status: 'scheduled'; dueAt: Iso }>;
  'account.keep': W<'user', None, Me>;
  /** Where the account is signed in, this one first. */
  'account.devices': R<'user', None, Device[]>;
  /** Not this one: that is `api.auth.signOut`. Their next question is refused at once. */
  'account.signOutDevice': W<'user', { deviceId: Id }, Ok>;
  /** „Wyloguj inne urządzenia”. */
  'account.signOutOthers': W<'user', None, { signedOut: number }>;

  /* ─── business: getting a venue ─── */
  'biz.venues.mine': R<'user', None, BizVenueRef[]>;
  /** Public venues on the TAPI list. Drafts of other people never appear. Our own data only. */
  'biz.venues.search': R<'user', { q: string }, (VenueContact & { claimable: boolean })[]>;
  /**
   * A draft only the owner sees. The pin may stand in any country of `COUNTRIES`, at most `TOWN.reachKm` from one of our towns:
   * otherwise `invalid: { lat: 'unknown' }`. The town, the zone and the currency come from it. `duplicate_venue` compares with public venues only; `notDuplicate` = I know. */
  'biz.venues.create': W<
    'user',
    { name: string; kind: VenueKind; address: string; lat: number; lng: number; phone?: string; week?: WeekHours; notDuplicate?: boolean },
    BizVenue
  >;
  /** „To mój lokal”. Waits for the admin, gives no rights before that. `termsVersion` is `Session.terms.biz`. */
  'biz.venues.claim': W<'user', V & { termsVersion: string; phone: string; message: string; document?: MediaRef; nip?: string; proofBy?: VenueProof }, BizVenueRef>;
  /** From draft, rejected or suspended (an appeal). Needs opening hours. Starts the check. */
  'biz.venues.submit': W<'biz', V & { termsVersion: string; phone: string; message: string; document?: MediaRef; nip?: string; proofBy?: VenueProof }, BizVenue>;
  /** Gone for good, with offers, events and menu. Booked guests are told, points of active coupons go back. */
  'biz.venues.remove': W<'biz', V & { confirmName: string }, Ok>;

  /* ─── business: the card ─── */
  'biz.venue.get': R<'biz', V, BizVenue>;
  /** What the admin changes needs no second check. */
  'biz.venue.update': W<'biz', V & { patch: VenuePatch }, BizVenue>;
  'biz.hours.save': W<'biz', V & { week: WeekHours; exceptions: HoursException[] }, BizVenue>;
  /**
   * Closes what starts on today's working day (`DAY_STARTS`), also when it is running already. At one in
   * the morning that is last night, not this evening. The usual hours come back by themselves.
   */
  'biz.hours.setToday': W<'biz', V & { closed: boolean }, BizVenue>;
  /** Whom this venue recommends to its guests, and who recommends it. Free, and nobody can buy a place. */
  'biz.recommend.list': R<'biz', V, Recommendations>;
  /** The other team hears of it once. A venue that refused: `not_allowed: state`. */
  'biz.recommend.set': W<'biz', V & { otherId: Id; on: boolean }, Recommendations>;
  /** The full new order of `mine`, or `conflict: changed`. */
  'biz.recommend.arrange': W<'biz', V & { otherIds: Id[] }, Recommendations>;
  /** „Nie pokazuj mnie tam”: takes this venue off the card of the other one, and back again. They are not told. */
  'biz.recommend.refuse': W<'biz', V & { otherId: Id; refused: boolean }, Recommendations>;
  'biz.photos.add': W<'biz', V & { photo: NewPhoto }, Photo[]>;
  /** The full new order, the first is the cover. A photo left out is deleted. */
  'biz.photos.arrange': W<'biz', V & { photoIds: Id[] }, Photo[]>;
  /** The sign of the venue, sent with the purpose `logo`; `null` takes it away. The old file is deleted. */
  'biz.logo.set': W<'biz', V & { logo: NewPhoto | null }, BizVenue>;
  /** How a photo looks in the window. What is left out stays as it was; `cut: null` takes the thing away. */
  'biz.photos.setLook': W<'biz', V & { photoId: Id; focal?: { x: number; y: number }; zoom?: number; cut?: PhotoCut | null }, Photo[]>;
  'biz.menu.get': R<'biz', V, MenuSection[]>;
  'biz.menu.saveSection': W<'biz', V & { sectionId?: Id; name: L10n }, MenuSection[]>;
  'biz.menu.removeSection': W<'biz', V & { sectionId: Id }, MenuSection[]>;
  /** With `itemId` it replaces the item. `photo`: left out = unchanged. */
  'biz.menu.saveItem': W<'biz', V & { sectionId: Id; itemId?: Id; item: Omit<MenuItemInput, 'photo'> & { photo?: NewPhoto | null } }, MenuSection[]>;
  /** Sold out today, or back again. The whole team: who serves it knows it first. */
  'biz.menu.setAvailable': W<'biz', V & { itemId: Id; available: boolean }, MenuSection[]>;
  'biz.menu.removeItem': W<'biz', V & { itemId: Id }, MenuSection[]>;
  /** The full new order of sections and items. Must hold exactly the ids that exist, or `conflict: changed`. */
  'biz.menu.arrange': W<'biz', V & { sections: { id: Id; itemIds: Id[] }[] }, MenuSection[]>;
  /**
   * Reads one page: a photo, or a whole PDF (`media.upload` with `menu_scan`). Saves nothing. Several pages = several
   * calls, joined on the phone with `joinDrafts()` before `biz.menu.import`.
   */
  'biz.menu.scan': W<'biz', V & { photo: MediaRef }, MenuDraft>;
  /** Adds what the owner accepted from a scan. */
  'biz.menu.import': W<'biz', V & { draft: MenuDraft }, MenuSection[]>;

  /* ─── business: every day ─── */
  'biz.today.get': R<'biz', V, BizToday>;
  /** At most `limits.resultsDays` back, otherwise `not_allowed: plan`. */
  'biz.results.get': R<'biz', V & { from: DateKey; to: DateKey }, BizResults>;
  /** The owner's own average bill, `null` = forget it. Only for the estimate in results, nobody else sees it. */
  'biz.results.setBill': W<'biz', V & { averageBillGrosze: Grosze | null }, { averageBillGrosze: Grosze | null }>;
  /**
   * `code`: the token from `parseLink(scanned)`, or the 6 typed characters. TAK keeps the coupon alive for
   * at least `COUPON.confirmSeconds` more (once per coupon), so there is time to hold the button.
   */
  'biz.redeem.preview': R<'biz', V & { code: string }, RedeemCheck>;
  /** Uses the coupon up, once. Checked again: it may have run out in the meantime. */
  'biz.redeem.confirm': W<'biz', V & { claimId: Id; crewHere?: boolean }, RedeemCheck>;
  /** Accepted coupons, newest first. */
  'biz.redeem.recent': R<'biz', Paged & V, Page<Redeemed>>;

  'biz.bookings.list': R<'biz', V & { date: DateKey }, { date: DateKey; open: boolean; seats: number; bookings: BizBooking[] }>;
  /** Numbers for the strip of days, at most 62. */
  'biz.bookings.days': R<'biz', V & { from: DateKey; to: DateKey }, { date: DateKey; pending: number; confirmed: number; guests: number }[]>;
  /** By phone or at the door. Confirmed at once, opening hours are not checked. `overbook` skips the seat limit. */
  'biz.bookings.create': W<'biz', V & { date: DateKey; time: HHmm; party: number; name: string; phone?: string; staffNote?: string; overbook?: boolean }, BizBooking>;
  /** Only to a status listed in `next`. `reason` is sent to the guest. */
  'biz.bookings.setStatus': W<'biz', V & { bookingId: Id; status: BookingStatus; reason?: string }, BizBooking>;
  'biz.bookings.setNote': W<'biz', V & { bookingId: Id; staffNote: string }, BizBooking>;
  'biz.bookings.settings': R<'biz', V, BookingSettings>;
  'biz.bookings.saveSettings': W<'biz', V & { settings: BookingSettings }, BookingSettings>;

  'biz.offers.list': R<'biz', V, BizOffer[]>;
  /**
   * Text is checked for alcohol. `publish: false` keeps a draft; an offer already published stays published
   * (to stop it: `setPaused`). `stock` not below the pieces already taken, `lowest30Grosze` ≤ `regularGrosze`,
   * `priceGrosze` < `regularGrosze`.
   */
  'biz.offers.save': W<'biz', V & { offerId?: Id; offer: Omit<OfferInput, 'photo'> & { photo?: NewPhoto | null }; publish: boolean }, BizOffer>;
  'biz.offers.setPaused': W<'biz', V & { offerId: Id; paused: boolean }, BizOffer>;
  /** Coupons already in guests' hands stay valid until they run out. */
  'biz.offers.remove': W<'biz', V & { offerId: Id }, Ok>;
  /** The last 30 days, newest first. */
  'biz.stories.list': R<'biz', V, BizStory[]>;
  'biz.stories.publish': W<'biz', V & { story: StoryInput }, BizStory>;
  'biz.stories.remove': W<'biz', V & { storyId: Id }, Ok>;
  'biz.events.list': R<'biz', Paged & V & { when: 'upcoming' | 'past' }, Page<EventDetail>>;
  'biz.events.save': W<'biz', V & { eventId?: Id; event: Omit<EventInput, 'cover'> & { cover?: NewPhoto | null } }, EventDetail>;
  /** Stays on the list as cancelled; people who saved it are told. */
  'biz.events.cancel': W<'biz', V & { eventId: Id }, EventDetail>;
  'biz.reviews.list': R<'biz', Paged & V & { unanswered?: boolean }, Page<Review>>;
  /** `null` removes the reply. */
  'biz.reviews.reply': W<'biz', V & { reviewId: Id; text: string | null }, Review>;
  /** Private messages of guests, the newest conversation first. The whole team reads and answers. */
  'biz.letters.list': R<'biz', Paged & V & { waiting?: boolean }, Page<GuestLetters>>;
  'biz.letters.reply': W<'biz', V & { threadId: Id; text: string }, GuestLetters>;
  /** `done`: „Super, dzięki!” needs no answer, so it does not wait any more. The next letter of this guest waits again. */
  'biz.letters.seen': W<'biz', V & { threadId: Id; done?: boolean }, Ok>;
  /** This guest can write no more, or can again. The guest sees that the conversation is closed. */
  'biz.letters.close': W<'biz', V & { threadId: Id; closed: boolean }, GuestLetters>;

  /* ─── business: team, stand, plan ─── */
  'biz.team.list': R<'biz', V, { members: TeamMember[]; invites: TeamInvite[] }>;
  /** The code works for one person. */
  'biz.team.invite': W<'biz', V & { role: VenueRole }, TeamInvite>;
  'biz.team.cancelInvite': W<'biz', V & { inviteId: Id }, Ok>;
  'biz.team.join': W<'user', { code: string }, BizVenueRef>;
  'biz.team.setRole': W<'biz', V & { memberId: Id; role: VenueRole }, TeamMember>;
  /** An owner removes anyone, staff only themselves. */
  'biz.team.remove': W<'biz', V & { memberId: Id }, Ok>;
  'biz.stands.list': R<'biz', V, { stands: Stand[]; orders: StandOrder[] }>;
  /** A request, not a payment: we answer with an invoice. */
  'biz.stands.order': W<
    'biz',
    V & { quantity: 1 | 3; design: StandDesign; delivery: 'courier' | 'handover'; address: Address; /** What the screen showed: another sum is `conflict: changed`. */ expectGrosze?: Grosze },
    StandOrder
  >;
  /** 10 to 100 stickers in tens. As with a stand: a request, then an invoice and a transfer. Both kinds are in `biz.stands.list`. */
  'biz.stickers.order': W<'biz', V & { quantity: number; design: StandDesign; delivery: 'courier' | 'handover'; address: Address; expectGrosze?: Grosze }, StandOrder>;
  /** Until it is shipped. */
  'biz.stands.cancelOrder': W<'biz', V & { orderId: Id }, StandOrder>;
  /** Only for `type: 'qr'`, when its photo travels around: the old one stops working at once. */
  'biz.stands.replaceCode': W<'biz', V & { standId: Id }, Stand>;
  'biz.plan.get': R<'biz', V, PlanState>;
  /** 30 days of PRO, no card, once per venue, only when it is verified (waiting does not eat the days). */
  'biz.plan.startTrial': W<'biz', V, PlanState>;
  /** „Odezwiemy się z fakturą”. Nothing is charged. The plan it already has: a longer one, from `until` on. */
  'biz.plan.request': W<'biz', V & { plan: 'pro' | 'vip'; period: Period; invoice: InvoiceData }, PlanState>;
  'biz.plan.cancelRequest': W<'biz', V & { requestId: Id }, PlanState>;
  /** „Nie przedłużaj” and back. Only for a paid plan: it works until `until` either way. */
  'biz.plan.setRenewal': W<'biz', V & { renew: boolean }, PlanState>;
  /** Everything we were asked an invoice for, newest first. */
  'biz.invoices.list': R<'biz', Paged & V, Page<InvoiceRow>>;
  /** „Dane do faktury”, kept once for the plan, the stand and stickers. `nip` = given when the venue was sent for a check. */
  'biz.invoices.data': R<'biz', V, { invoice: InvoiceData | null; nip: string | null }>;
  /** `null` forgets them. `biz.plan.request` keeps what it was given, too. */
  'biz.invoices.saveData': W<'biz', V & { invoice: InvoiceData | null }, { invoice: InvoiceData | null; nip: string | null }>;
  /** Of the asking person, for this venue. */
  'biz.notify.get': R<'biz', V, BizNotifyPrefs>;
  'biz.notify.set': W<'biz', V & Partial<BizNotifyPrefs>, BizNotifyPrefs>;

  /* ─── admin ─── */
  /** By deadline, then oldest first. */
  'admin.queue.list': R<'admin', Paged & { kinds?: QueueKind[] }, Page<QueueItem> & { counts: Record<QueueKind, number> }>;
  /** `reason` and `text` are required to reject, and to approve a report. Somebody was faster: `conflict: changed`. */
  'admin.queue.decide': W<'admin', { itemId: Id; approve: boolean; reason?: DecisionReason; text?: string }, { decisionId: Id; undoUntil: Iso }>;
  'admin.queue.undo': W<'admin', { decisionId: Id }, Ok>;
  /** The contact of one open matter in clear text. It is written into the log and counts towards `LIMITS.revealsPerDay`. */
  'admin.queue.reveal': W<'admin', { itemId: Id }, QueueContact>;

  'admin.venues.list': R<'admin', Paged & { q?: string; status?: VenueStatus; plan?: PlanId; quiet?: boolean; /** Only places of our list, the longest unchecked first. */ listed?: boolean; /** Only trials and paid plans that end within 7 days, the first to end at the top. */ ending?: boolean }, Page<AdminVenueRow>>;
  'admin.venues.get': R<'admin', V, AdminVenue>;
  /** A venue without an owner, public at once. Everything else about it is edited with `biz.*`. */
  'admin.venues.create': W<'admin', { name: string; kind: VenueKind; address: string; lat: number; lng: number; notDuplicate?: boolean }, BizVenue>;
  /**
   * A real place on our list (`VenueRef.listed`), by hand or from a file. The same `key` again = the same place with a new date: the
   * whole card and menu are replaced. A place that has a team, or was never on the list, is refused with `duplicate_venue`.
   */
  'admin.venues.saveListed': W<'admin', { place: ListedInput; notDuplicate?: boolean }, AdminVenue>;
  /** Somebody has compared a place of our list with its sources and everything is right: `checkedOn` becomes today. */
  'admin.venues.checked': W<'admin', V, AdminVenue>;
  'admin.venues.suspend': W<'admin', V & { reason: DecisionReason; text: string }, AdminVenue>;
  'admin.venues.restore': W<'admin', V, AdminVenue>;
  /** After an invoice was paid, or as a gift. `until: null` only for `base`. */
  'admin.venues.setPlan': W<'admin', V & { plan: PlanId; until: Iso | null; monthGrosze: Grosze; note: string }, AdminVenue>;

  /** `q`: the whole e-mail, an id, or the start of a name. */
  'admin.people.list': R<'admin', Paged & { q?: string; only?: 'admins' | 'blocked' | 'owners' }, Page<AdminPersonRow>>;
  'admin.people.get': R<'admin', { personId: Id }, AdminPerson>;
  /** Clear personal data. Every use is written to the audit log with the reason. */
  'admin.people.reveal': W<'admin', { personId: Id; reason: string }, { name: string; email: string }>;
  'admin.people.adjustPoints': W<'admin', { personId: Id; points: Points; reason: string }, AdminPerson>;
  /** Every call checks it, so it works at once. Cancels future bookings. Not another admin: `not_allowed: role`. */
  'admin.people.block': W<'admin', { personId: Id; reason: DecisionReason; text: string }, AdminPerson>;
  'admin.people.unblock': W<'admin', { personId: Id }, AdminPerson>;
  'admin.people.setAdmin': W<'admin', { personId: Id; isAdmin: boolean }, AdminPerson>;

  /** How many people it would reach. */
  'admin.broadcast.estimate': R<'admin', { audience: Audience; topic?: BroadcastTopic }, { people: number; pushes: number }>;
  /** Text is checked for alcohol. `sendAt` left out = now. Quiet hours move it to the morning. */
  'admin.broadcast.send': W<'admin', { title: L10n; body: L10n; link: BroadcastLink; audience: Audience; sendAt?: Iso; topic?: BroadcastTopic }, Broadcast>;
  /** Only while scheduled. */
  'admin.broadcast.cancel': W<'admin', { broadcastId: Id }, Broadcast>;
  'admin.broadcast.list': R<'admin', Paged, Page<Broadcast>>;
  /** What people miss, the most wanted first. Numbers only, nobody's name. */
  'admin.wishes.list': R<'admin', None, WishCount[]>;

  'admin.business.get': R<'admin', None, AdminBusiness>;
  'admin.crowd.get': R<'admin', None, AdminCrowd>;
  'admin.business.setGoal': W<'admin', { mrrGrosze: Grosze; payingVenues: number }, AdminBusiness>;
  'admin.stands.list': R<'admin', Paged & { status?: StandOrderStatus }, Page<AdminStandOrder>>;
  /** Left out = unchanged. `accepted` makes the codes, `shipped` switches them on, `cancelled` kills them. */
  'admin.stands.update': W<'admin', { orderId: Id; status?: StandOrderStatus; paid?: boolean; tracking?: string | null; reason?: string }, AdminStandOrder>;

  'admin.events.list': R<'admin', Paged & { when: 'upcoming' | 'past' }, Page<EventDetail>>;
  /** City events. An event of a venue is edited with `biz.events.save`. */
  'admin.events.save': W<'admin', { eventId?: Id; event: Omit<CityEventInput, 'cover'> & { cover?: NewPhoto | null } }, EventDetail>;
  'admin.events.cancel': W<'admin', { eventId: Id }, EventDetail>;
  'admin.spots.list': R<'admin', None, Spot[]>;
  'admin.spots.save': W<'admin', { spotId?: Id; spot: Omit<SpotInput, 'cover'> & { cover?: NewPhoto | null } }, Spot>;
  'admin.spots.remove': W<'admin', { spotId: Id }, Ok>;

  'admin.flags.list': R<'admin', None, FlagRow[]>;
  'admin.flags.set': W<'admin', { key: FlagKey; on: boolean }, FlagRow[]>;
  'admin.audit.list': R<'admin', Paged & { targetId?: Id; q?: string }, Page<AuditEntry>>;
}

export type MethodName = keyof Methods;
export type ArgsOf<M extends MethodName> = Methods[M]['args'];
export type ResultOf<M extends MethodName> = Methods[M]['result'];
export type ReadName = { [M in MethodName]: Methods[M]['kind'] extends 'read' ? M : never }[MethodName];
export type WriteName = Exclude<MethodName, ReadName>;

/* ═════════════════════════════════════════════════════ the list at run time ═══ */

interface CommonInfo {
  /** Codes worth their own message. `not_signed_in`, `not_allowed`, `invalid`, `offline`, `server` can always happen. */
  errors: readonly ErrorCode[];
  /** Works before the terms are accepted and for a blocked account. */
  always?: true;
  /** Only the owner of the venue (and the admin), not the staff. */
  owner?: true;
  /** Only a member of the venue: the admin's right to act in every venue stops here. */
  staffOnly?: true;
  /** Wrong codes are counted and limited: return `WireFailure` for them instead of raising. */
  counted?: true;
  /** Not a database function: an edge function named like `rpcName` with dashes. */
  edge?: true;
}
export interface ReadInfo extends CommonInfo {
  kind: 'read';
  /** Ask again this often while the screen is visible. */
  pollMs?: number;
}
export interface WriteInfo extends CommonInfo {
  kind: 'write';
  /**
   * The call carries `onceKey`. The server keeps (person, method, key) → result for 24 hours and returns the
   * first result to a repeated key, before any other check except who is asking. Only success is kept: a
   * refusal, also `ok: false` from `biz.redeem.confirm`, may be tried again with the same key.
   */
  once?: true;
  /** Reads to fetch again after success, with any arguments. */
  invalidates: readonly ReadName[];
}
type InfoOf<M extends MethodName> = { auth: Methods[M]['auth'] } & (Methods[M]['kind'] extends 'read' ? ReadInfo : WriteInfo);

/** What the guest sees of a venue. */
const VENUE = ['towns.get', 'venues.list', 'venues.pins', 'venues.get', 'venues.cards', 'venues.nearby', 'today.cards', 'saves.list', 'follows.list', 'map.stats'] as const satisfies readonly ReadName[];
/** Everything that appears or disappears together with a venue. */
const PUBLIC = [...VENUE, 'coupons.list', 'events.list', 'events.get', 'stories.list'] as const satisfies readonly ReadName[];
/** What pauses or wakes up when the plan of a venue changes. */
const PLAN = ['biz.plan.get', 'biz.offers.list', 'biz.stories.list', 'biz.events.list'] as const satisfies readonly ReadName[];
/** What the owner sees of the venue. */
const CARD = ['biz.venue.get', 'biz.venues.mine', 'biz.today.get', 'admin.venues.get', 'admin.venues.list'] as const satisfies readonly ReadName[];
const POINTS = ['points.get', 'points.ledger', 'coupons.list'] as const satisfies readonly ReadName[];
const OFFERS = ['coupons.list', 'biz.offers.list', 'biz.today.get', 'biz.plan.get', 'biz.venue.get'] as const satisfies readonly ReadName[];
const BOOKINGS = [
  'bookings.mine', 'bookings.get', 'bookings.slots', 'today.cards',
  'biz.bookings.list', 'biz.bookings.days', 'biz.today.get', 'biz.results.get',
] as const satisfies readonly ReadName[];
/** A stand or stickers we were asked for. */
const ORDERS = ['biz.stands.list', 'biz.invoices.list', 'biz.today.get', 'admin.queue.list', 'admin.stands.list', 'admin.business.get'] as const satisfies readonly ReadName[];
const MENU = ['biz.menu.get', 'venues.menu', 'venues.get', 'biz.venue.get', 'biz.today.get'] as const satisfies readonly ReadName[];
const COLLECTIONS = ['collections.list', 'collections.get', 'profile.counts'] as const satisfies readonly ReadName[];
/** Who my friends are changed. */
const FRIENDS = ['friends.list', 'friends.ranking', 'friends.invited', 'friends.asks', 'friends.badge', 'friends.here', 'friends.find', 'friends.page', 'friends.map', 'moments.circles', 'moments.at'] as const satisfies readonly ReadName[];
/** Whatever a list of conversations or the head of one shows. */
const TALKS = ['talks.list', 'talks.get', 'friends.badge'] as const satisfies readonly ReadName[];
/** One message changed. The open conversation asks by itself (`talks.sync`), this is for whoever read it another way. */
const TALK_LINE = ['talks.messages', 'rooms.messages', 'talks.photos', 'talks.search'] as const satisfies readonly ReadName[];
/** Stories of friends, wherever they show. */
const MOMENTS = ['moments.circles', 'moments.at', 'moments.seenBy', 'friends.page'] as const satisfies readonly ReadName[];
const CAPSULES = ['capsules.list', 'capsules.get', 'friends.page', 'friends.badge'] as const satisfies readonly ReadName[];
const GROUPS = ['groups.list', 'groups.asks', 'friends.badge'] as const satisfies readonly ReadName[];
const QUEUE = ['admin.queue.list', 'admin.audit.list'] as const satisfies readonly ReadName[];
const PERSON = ['admin.people.get', 'admin.people.list', 'admin.audit.list'] as const satisfies readonly ReadName[];
/** A decision can touch almost everything a venue or a person has. */
const DECISION = [
  ...QUEUE, ...CARD, ...PUBLIC, ...PLAN, 'session.get', 'biz.stands.list', 'biz.reviews.list', 'reviews.list',
  'rooms.messages', 'rooms.photos', 'admin.stands.list', 'admin.business.get', 'admin.people.list', 'admin.people.get',
  ...TALKS, 'talks.messages', ...MOMENTS, 'capsules.get', 'groups.list',
] as const satisfies readonly ReadName[];

export const METHODS = {
  'session.get': { auth: 'public', kind: 'read', pollMs: 60_000, errors: [] },
  'profile.acceptTerms': { auth: 'user', kind: 'write', always: true, errors: ['conflict'], invalidates: ['session.get'] },
  'profile.update': { auth: 'user', kind: 'write', errors: ['conflict', 'too_soon'], invalidates: ['session.get', 'friends.ranking', 'friends.page', 'profile.checkHandle'] },
  'profile.checkHandle': { auth: 'user', kind: 'read', always: true, errors: [] },
  'profile.counts': { auth: 'user', kind: 'read', errors: [] },
  'profile.wishes': { auth: 'user', kind: 'read', errors: [] },
  'profile.wish': { auth: 'user', kind: 'write', errors: ['limit', 'not_found'], invalidates: ['profile.wishes', 'admin.wishes.list', 'towns.get'] },
  'profile.setOffersConsent': { auth: 'user', kind: 'write', always: true, errors: [], invalidates: ['session.get'] },
  'push.register': { auth: 'user', kind: 'write', errors: [], invalidates: [] },
  'push.unregister': { auth: 'user', kind: 'write', always: true, errors: [], invalidates: [] },
  'inbox.list': { auth: 'user', kind: 'read', always: true, pollMs: 60_000, errors: [] },
  'inbox.markRead': { auth: 'user', kind: 'write', always: true, errors: [], invalidates: ['inbox.list', 'session.get'] },
  'inbox.prefs': { auth: 'user', kind: 'read', errors: [] },
  'inbox.setPrefs': { auth: 'user', kind: 'write', errors: [], invalidates: ['inbox.prefs'] },

  'towns.get': { auth: 'public', kind: 'read', errors: [] },
  'venues.list': { auth: 'public', kind: 'read', errors: [] },
  'venues.pins': { auth: 'public', kind: 'read', errors: [] },
  'venues.get': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'venues.menu': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'venues.cards': { auth: 'public', kind: 'read', errors: [] },
  'today.cards': { auth: 'public', kind: 'read', errors: [] },
  'venues.surprise': { auth: 'public', kind: 'read', errors: [] },
  'events.list': { auth: 'public', kind: 'read', errors: [] },
  'events.get': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'stories.list': { auth: 'public', kind: 'read', errors: [] },
  'stories.seen': { auth: 'public', kind: 'write', errors: [], invalidates: ['stories.list'] },
  'saves.list': { auth: 'user', kind: 'read', errors: [] },
  'saves.set': { auth: 'user', kind: 'write', errors: ['not_found', 'expired'], invalidates: [...VENUE, 'events.list', 'events.get', 'profile.counts'] },
  'venues.nearby': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'search.suggest': { auth: 'public', kind: 'read', errors: [] },
  'map.stats': { auth: 'public', kind: 'read', errors: [] },
  'follows.list': { auth: 'user', kind: 'read', errors: [] },
  'follows.set': { auth: 'user', kind: 'write', errors: ['not_found', 'limit'], invalidates: [...VENUE, 'events.list', 'biz.venue.get', 'biz.results.get'] },
  'follows.seen': { auth: 'user', kind: 'write', errors: [], invalidates: ['follows.list'] },
  'collections.list': { auth: 'user', kind: 'read', errors: [] },
  'collections.get': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'collections.save': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: COLLECTIONS },
  'collections.put': { auth: 'user', kind: 'write', errors: ['not_found', 'limit'], invalidates: COLLECTIONS },
  'collections.remove': { auth: 'user', kind: 'write', errors: [], invalidates: COLLECTIONS },
  'collections.import': { auth: 'user', kind: 'write', errors: ['limit'], invalidates: COLLECTIONS },

  'tap.preview': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'tap.checkIn': {
    auth: 'user', kind: 'write', once: true, counted: true,
    errors: ['not_found', 'too_soon', 'closed', 'limit'],
    invalidates: [...POINTS, ...VENUE, 'tap.preview', 'tap.history', 'tap.fog', 'friends.ranking', 'biz.today.get', 'biz.results.get', 'biz.stands.list'],
  },
  'tap.history': { auth: 'user', kind: 'read', errors: [] },
  'tap.fog': { auth: 'user', kind: 'read', errors: [] },
  'points.get': { auth: 'user', kind: 'read', errors: [] },
  'points.ledger': { auth: 'user', kind: 'read', errors: [] },
  'coupons.list': { auth: 'public', kind: 'read', errors: [] },
  'coupons.claim': {
    auth: 'user', kind: 'write', once: true,
    errors: ['not_found', 'no_points', 'limit', 'closed', 'full', 'expired', 'conflict'],
    invalidates: [...POINTS, 'coupons.status', 'coupons.mine', 'venues.get', 'biz.offers.list', 'biz.today.get'],
  },
  'coupons.status': { auth: 'user', kind: 'read', pollMs: 2_000, errors: ['not_found'] },
  'coupons.cancel': {
    auth: 'user', kind: 'write',
    errors: ['not_found', 'expired', 'already_used'],
    invalidates: [...POINTS, 'coupons.status', 'coupons.mine', 'venues.get', 'biz.offers.list', 'biz.today.get'],
  },
  'coupons.mine': { auth: 'user', kind: 'read', errors: [] },
  'daily.get': { auth: 'public', kind: 'read', errors: [] },
  'daily.open': { auth: 'public', kind: 'write', errors: [], invalidates: [...POINTS, 'daily.get', 'coupons.mine', 'tap.preview', 'venues.get', 'biz.offers.list'] },

  'bookings.slots': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'bookings.create': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'full', 'closed', 'limit', 'conflict'], invalidates: BOOKINGS },
  'bookings.mine': { auth: 'user', kind: 'read', pollMs: 30_000, errors: [] },
  'bookings.get': { auth: 'user', kind: 'read', pollMs: 10_000, errors: ['not_found'] },
  'bookings.cancel': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: BOOKINGS },

  'plans.generate': { auth: 'public', kind: 'read', errors: [] },
  'plans.refill': { auth: 'public', kind: 'read', errors: [] },
  'plans.swaps': { auth: 'public', kind: 'read', errors: [] },
  'plans.options': { auth: 'public', kind: 'read', errors: [] },
  'plans.fit': { auth: 'public', kind: 'read', errors: [] },
  'plans.save': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: ['plans.mine', 'plans.get', 'plans.today'] },
  'plans.rename': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['plans.mine', 'plans.get', 'plans.today'] },
  'plans.mine': { auth: 'user', kind: 'read', errors: [] },
  'plans.today': { auth: 'user', kind: 'read', errors: [] },
  'plans.get': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'plans.share': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['plans.mine', 'plans.get', 'plans.today'] },
  'plans.remove': { auth: 'user', kind: 'write', errors: [], invalidates: ['plans.mine', 'plans.get', 'plans.today'] },

  'invites.preview': { auth: 'public', kind: 'read', errors: ['not_found', 'expired'] },
  'friends.list': { auth: 'user', kind: 'read', errors: [] },
  'friends.invite': { auth: 'user', kind: 'write', errors: [], invalidates: [] },
  'friends.accept': { auth: 'user', kind: 'write', once: true, counted: true, errors: ['not_found', 'expired', 'conflict', 'limit'], invalidates: [...FRIENDS, 'profile.counts', ...TALKS] },
  'friends.remove': { auth: 'user', kind: 'write', errors: [], invalidates: [...FRIENDS, 'profile.counts', ...TALKS] },
  'friends.block': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: [...FRIENDS, 'profile.counts', 'friends.blocked', ...TALK_LINE, ...TALKS] },
  'friends.unblock': { auth: 'user', kind: 'write', errors: [], invalidates: ['friends.blocked', ...TALK_LINE, ...TALKS] },
  'friends.blocked': { auth: 'user', kind: 'read', errors: [] },
  'friends.ranking': { auth: 'user', kind: 'read', errors: [] },
  'friends.invited': { auth: 'user', kind: 'read', errors: [] },
  'friends.find': { auth: 'user', kind: 'read', errors: ['limit'] },
  'friends.ask': { auth: 'user', kind: 'write', counted: true, errors: ['not_found', 'limit'], invalidates: [...FRIENDS, 'profile.counts', ...TALKS] },
  'friends.asks': { auth: 'user', kind: 'read', errors: [] },
  'friends.answer': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: [...FRIENDS, 'profile.counts', ...TALKS] },
  'friends.cancelAsk': { auth: 'user', kind: 'write', errors: [], invalidates: ['friends.asks', 'friends.find'] },
  'friends.badge': { auth: 'user', kind: 'read', pollMs: 20_000, errors: [] },
  'friends.here': { auth: 'user', kind: 'read', pollMs: 30_000, errors: [] },
  'friends.endHere': { auth: 'user', kind: 'write', errors: [], invalidates: ['friends.here', 'friends.map', 'friends.page', ...TALK_LINE] },
  'friends.comeOver': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'expired', 'limit'], invalidates: [...TALK_LINE, ...TALKS] },

  'friends.page': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'friends.map': { auth: 'user', kind: 'read', pollMs: 30_000, errors: [] },

  'moments.circles': { auth: 'user', kind: 'read', pollMs: 60_000, errors: [] },
  'moments.at': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'moments.add': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: MOMENTS },
  'moments.remove': { auth: 'user', kind: 'write', errors: [], invalidates: [...MOMENTS, ...TALK_LINE] },
  'moments.seen': { auth: 'user', kind: 'write', errors: [], invalidates: MOMENTS },
  'moments.seenBy': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'moments.hideFrom': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['moments.seenBy'] },
  'moments.hidden': { auth: 'user', kind: 'read', errors: [] },
  'moments.setHidden': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['moments.hidden', 'moments.seenBy'] },
  'moments.reply': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: [...TALK_LINE, ...TALKS] },
  'moments.react': { auth: 'user', kind: 'write', errors: ['not_found', 'limit'], invalidates: [...MOMENTS, ...TALK_LINE, ...TALKS] },

  'capsules.list': { auth: 'user', kind: 'read', errors: [] },
  'capsules.get': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'capsules.create': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: CAPSULES },
  'capsules.put': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: CAPSULES },
  'capsules.takeBack': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: CAPSULES },
  'capsules.seal': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: CAPSULES },
  'capsules.open': { auth: 'user', kind: 'write', errors: ['not_found', 'too_soon'], invalidates: CAPSULES },
  'capsules.removeThing': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: CAPSULES },
  'capsules.leave': { auth: 'user', kind: 'write', errors: [], invalidates: CAPSULES },

  'groups.list': { auth: 'user', kind: 'read', errors: [] },
  'groups.publish': { auth: 'user', kind: 'write', errors: ['not_found', 'too_soon', 'limit'], invalidates: GROUPS },
  'groups.unpublish': { auth: 'user', kind: 'write', errors: [], invalidates: GROUPS },
  'groups.ask': { auth: 'user', kind: 'write', errors: ['not_found', 'full', 'conflict', 'limit'], invalidates: GROUPS },
  'groups.cancelAsk': { auth: 'user', kind: 'write', errors: [], invalidates: GROUPS },
  'groups.asks': { auth: 'user', kind: 'read', errors: [] },
  'groups.answer': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'full', 'limit'], invalidates: [...GROUPS, ...TALKS] },

  'rooms.mine': { auth: 'user', kind: 'read', pollMs: 30_000, errors: [] },
  'rooms.create': { auth: 'user', kind: 'write', once: true, errors: ['limit'], invalidates: ['rooms.mine', 'talks.list'] },
  'rooms.join': { auth: 'user', kind: 'write', counted: true, errors: ['not_found', 'expired', 'full', 'limit'], invalidates: ['rooms.mine', 'talks.list'] },
  'rooms.get': { auth: 'user', kind: 'read', pollMs: 10_000, errors: ['not_found'] },
  'rooms.leave': { auth: 'user', kind: 'write', errors: [], invalidates: ['rooms.mine', 'rooms.get', ...TALKS] },
  'rooms.removeMember': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['rooms.get', 'rooms.mine', ...TALKS] },
  'rooms.messages': { auth: 'user', kind: 'read', pollMs: 3_000, errors: ['not_found'] },
  'rooms.send': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: [...TALK_LINE, 'rooms.mine', 'talks.list'] },
  'rooms.removeMessage': { auth: 'user', kind: 'write', errors: [], invalidates: [...TALK_LINE, 'talks.list'] },
  'rooms.vote': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['rooms.get', 'rooms.mine', ...TALK_LINE, 'talks.list'] },
  'rooms.photos': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'rooms.addPhoto': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: ['rooms.photos', 'rooms.get', 'rooms.messages'] },
  'rooms.removePhoto': { auth: 'user', kind: 'write', errors: [], invalidates: ['rooms.photos', 'rooms.get'] },

  'talks.list': { auth: 'user', kind: 'read', pollMs: 15_000, errors: [] },
  'talks.get': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'talks.messages': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'talks.sync': { auth: 'user', kind: 'read', pollMs: 2_000, errors: ['not_found'] },
  'talks.search': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'talks.around': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'talks.photos': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'talks.preview': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'talks.stickers': { auth: 'user', kind: 'read', errors: [] },
  'talks.night': { auth: 'user', kind: 'read', errors: [] },
  'talks.setNight': { auth: 'user', kind: 'write', errors: [], invalidates: ['talks.night'] },
  'talks.openPair': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: TALKS },
  'talks.create': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: TALKS },
  'talks.join': { auth: 'user', kind: 'write', counted: true, errors: ['not_found', 'full', 'limit'], invalidates: TALKS },
  'talks.update': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: [...TALKS, 'rooms.mine', 'rooms.get'] },
  'talks.setPrefs': { auth: 'user', kind: 'write', errors: ['not_found', 'limit'], invalidates: TALKS },
  'talks.addPeople': { auth: 'user', kind: 'write', errors: ['not_found', 'full', 'expired'], invalidates: [...TALKS, 'rooms.mine', 'rooms.get'] },
  'talks.removePerson': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: [...TALKS, 'rooms.mine', 'rooms.get'] },
  'talks.renewCode': { auth: 'user', kind: 'write', once: true, errors: ['not_found'], invalidates: [...TALKS, 'rooms.get'] },
  'talks.leave': { auth: 'user', kind: 'write', errors: [], invalidates: [...TALKS, 'rooms.mine', 'rooms.get'] },
  'talks.markRead': { auth: 'user', kind: 'write', errors: [], invalidates: [...TALKS, 'rooms.mine', 'inbox.list', 'session.get'] },
  'talks.send': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: [...TALK_LINE, 'talks.list', 'rooms.mine'] },
  'talks.forward': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: [...TALK_LINE, 'talks.list', 'rooms.mine'] },
  'talks.edit': { auth: 'user', kind: 'write', errors: ['not_found', 'conflict'], invalidates: [...TALK_LINE, 'talks.list'] },
  'talks.removeMessage': { auth: 'user', kind: 'write', errors: [], invalidates: [...TALK_LINE, ...TALKS] },
  'talks.react': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['talks.messages'] },
  'talks.pin': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['talks.get', 'talks.messages'] },
  'talks.votePoll': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['talks.messages'] },
  'talks.closePoll': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['talks.messages'] },
  'talks.setEta': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['talks.messages'] },

  'venues.viewed': { auth: 'public', kind: 'write', errors: ['not_found'], invalidates: [] },
  'usage.add': { auth: 'public', kind: 'write', errors: [], invalidates: [] },
  'venues.google': { auth: 'public', kind: 'write', edge: true, errors: ['not_found', 'limit'], invalidates: [] },
  'reviews.list': { auth: 'public', kind: 'read', errors: ['not_found'] },
  'reviews.save': { auth: 'user', kind: 'write', errors: ['not_found'], invalidates: ['reviews.list', 'venues.get', 'venues.list', 'biz.reviews.list', 'biz.today.get', 'biz.results.get'] },
  'reviews.remove': { auth: 'user', kind: 'write', errors: [], invalidates: ['reviews.list', 'venues.get', 'venues.list', 'biz.reviews.list', 'biz.today.get', 'biz.results.get'] },
  'letters.get': { auth: 'user', kind: 'read', errors: ['not_found'] },
  'letters.send': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: ['letters.get', 'biz.letters.list', 'biz.today.get'] },
  'letters.seen': { auth: 'user', kind: 'write', errors: [], invalidates: ['letters.get', 'inbox.list'] },
  'letters.remove': { auth: 'user', kind: 'write', errors: [], invalidates: ['letters.get', 'biz.letters.list', 'biz.today.get', 'inbox.list'] },
  'reports.create': { auth: 'public', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: ['admin.queue.list'] },
  'account.export': { auth: 'user', kind: 'read', always: true, errors: ['limit'] },
  'account.delete': { auth: 'user', kind: 'write', always: true, errors: ['conflict'], invalidates: ['session.get', 'admin.queue.list'] },
  'account.keep': { auth: 'user', kind: 'write', always: true, errors: ['conflict'], invalidates: ['session.get', 'admin.queue.list'] },
  'account.devices': { auth: 'user', kind: 'read', always: true, errors: [] },
  'account.signOutDevice': { auth: 'user', kind: 'write', always: true, once: true, errors: ['not_found'], invalidates: ['account.devices'] },
  'account.signOutOthers': { auth: 'user', kind: 'write', always: true, errors: [], invalidates: ['account.devices'] },

  'biz.venues.mine': { auth: 'user', kind: 'read', errors: [] },
  'biz.venues.search': { auth: 'user', kind: 'read', errors: [] },
  'biz.venues.create': { auth: 'user', kind: 'write', once: true, errors: ['conflict', 'limit'], invalidates: ['session.get', 'biz.venues.mine', 'biz.venues.search'] },
  'biz.venues.claim': { auth: 'user', kind: 'write', once: true, errors: ['not_found', 'conflict'], invalidates: ['session.get', 'biz.venues.mine', 'biz.venues.search', 'admin.queue.list'] },
  'biz.venues.submit': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['conflict'], invalidates: [...CARD, 'admin.queue.list'] },
  'biz.venues.remove': { auth: 'biz', kind: 'write', once: true, owner: true, errors: [], invalidates: [...CARD, ...PUBLIC, 'biz.venues.search', 'session.get', 'bookings.mine', 'bookings.get', 'coupons.mine', 'coupons.status', 'points.get', 'points.ledger'] },

  'biz.venue.get': { auth: 'biz', kind: 'read', errors: [] },
  'biz.venue.update': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: [...CARD, ...PUBLIC, 'admin.queue.list'] },
  'biz.hours.save': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: [...CARD, ...PUBLIC, 'bookings.slots', 'biz.bookings.list'] },
  'biz.hours.setToday': { auth: 'biz', kind: 'write', errors: [], invalidates: [...CARD, ...PUBLIC, 'bookings.slots', 'biz.bookings.list'] },
  'biz.recommend.list': { auth: 'biz', kind: 'read', errors: [] },
  'biz.recommend.set': { auth: 'biz', kind: 'write', owner: true, errors: ['not_found', 'limit'], invalidates: ['biz.recommend.list', 'venues.nearby'] },
  'biz.recommend.arrange': { auth: 'biz', kind: 'write', owner: true, errors: ['conflict'], invalidates: ['biz.recommend.list', 'venues.nearby'] },
  'biz.recommend.refuse': { auth: 'biz', kind: 'write', owner: true, errors: ['not_found'], invalidates: ['biz.recommend.list', 'venues.nearby'] },
  'biz.photos.add': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['limit'], invalidates: [...CARD, ...VENUE, 'biz.plan.get'] },
  'biz.photos.arrange': { auth: 'biz', kind: 'write', owner: true, errors: ['conflict'], invalidates: [...CARD, ...VENUE, 'biz.plan.get'] },
  'biz.logo.set': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: [...CARD, ...PUBLIC, 'bookings.mine', 'bookings.get'] },
  'biz.photos.setLook': { auth: 'biz', kind: 'write', owner: true, errors: ['not_found'], invalidates: [...CARD, ...VENUE] },
  'biz.menu.get': { auth: 'biz', kind: 'read', errors: [] },
  'biz.menu.saveSection': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['not_found'], invalidates: MENU },
  'biz.menu.removeSection': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: MENU },
  'biz.menu.saveItem': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['not_found', 'alcohol', 'limit'], invalidates: MENU },
  'biz.menu.setAvailable': { auth: 'biz', kind: 'write', errors: ['not_found'], invalidates: MENU },
  'biz.menu.removeItem': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: MENU },
  'biz.menu.arrange': { auth: 'biz', kind: 'write', owner: true, errors: ['conflict'], invalidates: MENU },
  'biz.menu.scan': { auth: 'biz', kind: 'write', owner: true, edge: true, errors: ['limit'], invalidates: [] },
  'biz.menu.import': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['limit'], invalidates: MENU },

  'biz.today.get': { auth: 'biz', kind: 'read', pollMs: 15_000, errors: [] },
  'biz.results.get': { auth: 'biz', kind: 'read', errors: [] },
  'biz.results.setBill': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: ['biz.results.get'] },
  'biz.redeem.preview': { auth: 'biz', kind: 'read', staffOnly: true, counted: true, errors: ['limit'] },
  'biz.redeem.confirm': {
    auth: 'biz', kind: 'write', once: true, staffOnly: true, counted: true, errors: ['limit'],
    invalidates: ['biz.redeem.preview', 'biz.redeem.recent', 'biz.today.get', 'biz.offers.list', 'biz.results.get', 'coupons.status', 'coupons.mine'],
  },
  'biz.redeem.recent': { auth: 'biz', kind: 'read', errors: [] },

  'biz.bookings.list': { auth: 'biz', kind: 'read', pollMs: 15_000, errors: [] },
  'biz.bookings.days': { auth: 'biz', kind: 'read', pollMs: 60_000, errors: [] },
  'biz.bookings.create': { auth: 'biz', kind: 'write', once: true, errors: ['full'], invalidates: BOOKINGS },
  'biz.bookings.setStatus': { auth: 'biz', kind: 'write', errors: ['not_found', 'conflict', 'full'], invalidates: BOOKINGS },
  'biz.bookings.setNote': { auth: 'biz', kind: 'write', errors: ['not_found'], invalidates: ['biz.bookings.list'] },
  'biz.bookings.settings': { auth: 'biz', kind: 'read', errors: [] },
  'biz.bookings.saveSettings': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: ['biz.bookings.settings', 'bookings.slots', 'venues.get', 'venues.list', 'biz.bookings.list'] },

  'biz.offers.list': { auth: 'biz', kind: 'read', errors: [] },
  'biz.offers.save': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['alcohol', 'limit', 'not_found'], invalidates: [...OFFERS, ...VENUE] },
  'biz.offers.setPaused': { auth: 'biz', kind: 'write', owner: true, errors: ['limit', 'not_found'], invalidates: [...OFFERS, ...VENUE] },
  'biz.offers.remove': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: [...OFFERS, ...VENUE] },
  'biz.stories.list': { auth: 'biz', kind: 'read', errors: [] },
  'biz.stories.publish': { auth: 'biz', kind: 'write', once: true, errors: ['alcohol', 'limit', 'not_found'], invalidates: ['biz.stories.list', 'stories.list', 'venues.list', 'venues.get', 'biz.plan.get'] },
  'biz.stories.remove': { auth: 'biz', kind: 'write', errors: [], invalidates: ['biz.stories.list', 'stories.list', 'venues.list', 'venues.get', 'biz.plan.get'] },
  'biz.events.list': { auth: 'biz', kind: 'read', errors: [] },
  'biz.events.save': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['alcohol', 'limit', 'not_found'], invalidates: ['biz.events.list', 'events.list', 'events.get', 'venues.get', 'saves.list', 'biz.plan.get'] },
  'biz.events.cancel': { auth: 'biz', kind: 'write', owner: true, errors: ['not_found'], invalidates: ['biz.events.list', 'events.list', 'events.get', 'venues.get', 'saves.list', 'biz.plan.get'] },
  'biz.reviews.list': { auth: 'biz', kind: 'read', errors: [] },
  'biz.reviews.reply': { auth: 'biz', kind: 'write', owner: true, errors: ['not_found'], invalidates: ['biz.reviews.list', 'reviews.list', 'biz.today.get'] },
  'biz.letters.list': { auth: 'biz', kind: 'read', errors: [] },
  'biz.letters.reply': { auth: 'biz', kind: 'write', once: true, errors: ['not_found', 'limit'], invalidates: ['biz.letters.list', 'letters.get', 'biz.today.get'] },
  'biz.letters.seen': { auth: 'biz', kind: 'write', errors: ['not_found'], invalidates: ['biz.letters.list', 'inbox.list', 'biz.today.get'] },
  'biz.letters.close': { auth: 'biz', kind: 'write', errors: ['not_found'], invalidates: ['biz.letters.list', 'letters.get', 'biz.today.get'] },

  'biz.team.list': { auth: 'biz', kind: 'read', errors: [] },
  'biz.team.invite': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['limit'], invalidates: ['biz.team.list', 'biz.plan.get'] },
  'biz.team.cancelInvite': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: ['biz.team.list', 'biz.plan.get'] },
  'biz.team.join': { auth: 'user', kind: 'write', once: true, counted: true, errors: ['not_found', 'expired', 'conflict', 'limit'], invalidates: ['session.get', 'biz.venues.mine', 'biz.team.list', 'biz.plan.get'] },
  'biz.team.setRole': { auth: 'biz', kind: 'write', owner: true, errors: ['not_found', 'conflict'], invalidates: ['biz.team.list', 'biz.venues.mine', 'biz.venue.get'] },
  'biz.team.remove': { auth: 'biz', kind: 'write', errors: ['conflict'], invalidates: ['biz.team.list', 'biz.venues.mine', 'session.get', 'biz.plan.get'] },
  'biz.stands.list': { auth: 'biz', kind: 'read', owner: true, errors: [] },
  'biz.stands.order': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['alcohol', 'limit', 'conflict'], invalidates: ORDERS },
  'biz.stickers.order': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['alcohol', 'limit', 'conflict'], invalidates: ORDERS },
  'biz.stands.cancelOrder': { auth: 'biz', kind: 'write', owner: true, errors: ['not_found'], invalidates: ORDERS },
  'biz.stands.replaceCode': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['not_found', 'limit'], invalidates: ['biz.stands.list'] },
  'biz.plan.get': { auth: 'biz', kind: 'read', owner: true, errors: [] },
  'biz.plan.startTrial': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['conflict'], invalidates: [...PLAN, ...CARD, ...PUBLIC, 'admin.business.get'] },
  'biz.plan.request': { auth: 'biz', kind: 'write', once: true, owner: true, errors: ['conflict'], invalidates: ['biz.plan.get', 'biz.invoices.list', 'biz.invoices.data', 'admin.queue.list'] },
  'biz.plan.cancelRequest': { auth: 'biz', kind: 'write', owner: true, errors: ['not_found'], invalidates: ['biz.plan.get', 'biz.invoices.list', 'admin.queue.list'] },
  'biz.plan.setRenewal': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: ['biz.plan.get', 'admin.business.get'] },
  'biz.invoices.list': { auth: 'biz', kind: 'read', owner: true, errors: [] },
  'biz.invoices.data': { auth: 'biz', kind: 'read', owner: true, errors: [] },
  'biz.invoices.saveData': { auth: 'biz', kind: 'write', owner: true, errors: [], invalidates: ['biz.invoices.data'] },
  'biz.notify.get': { auth: 'biz', kind: 'read', staffOnly: true, errors: [] },
  'biz.notify.set': { auth: 'biz', kind: 'write', staffOnly: true, errors: [], invalidates: ['biz.notify.get', 'biz.today.get'] },

  'admin.queue.list': { auth: 'admin', kind: 'read', pollMs: 30_000, errors: [] },
  'admin.queue.decide': {
    auth: 'admin', kind: 'write', once: true, errors: ['not_found', 'conflict'],
    invalidates: DECISION,
  },
  'admin.queue.undo': {
    auth: 'admin', kind: 'write', once: true, errors: ['not_found', 'conflict'],
    invalidates: DECISION,
  },
  'admin.queue.reveal': { auth: 'admin', kind: 'write', errors: ['not_found', 'limit'], invalidates: ['admin.audit.list'] },
  'admin.venues.list': { auth: 'admin', kind: 'read', errors: [] },
  'admin.venues.get': { auth: 'admin', kind: 'read', errors: ['not_found'] },
  'admin.venues.create': { auth: 'admin', kind: 'write', once: true, errors: ['conflict'], invalidates: [...PUBLIC, 'biz.venues.search', 'admin.venues.list', 'admin.business.get', 'admin.audit.list'] },
  'admin.venues.saveListed': { auth: 'admin', kind: 'write', once: true, errors: ['conflict'], invalidates: [...CARD, ...PUBLIC, 'venues.menu', 'biz.venues.search', 'admin.venues.list', 'admin.venues.get', 'admin.business.get', 'admin.audit.list'] },
  'admin.venues.checked': { auth: 'admin', kind: 'write', errors: ['not_found'], invalidates: [...CARD, 'admin.venues.list', 'admin.venues.get', 'admin.audit.list'] },
  'admin.venues.suspend': { auth: 'admin', kind: 'write', errors: ['not_found'], invalidates: [...CARD, ...PUBLIC, 'admin.audit.list', 'admin.business.get'] },
  'admin.venues.restore': { auth: 'admin', kind: 'write', errors: ['not_found'], invalidates: [...CARD, ...PUBLIC, 'admin.audit.list', 'admin.business.get'] },
  'admin.venues.setPlan': { auth: 'admin', kind: 'write', errors: ['not_found'], invalidates: [...PLAN, ...CARD, ...PUBLIC, 'admin.audit.list', 'admin.business.get'] },
  'admin.people.list': { auth: 'admin', kind: 'read', errors: [] },
  'admin.people.get': { auth: 'admin', kind: 'read', errors: ['not_found'] },
  'admin.people.reveal': { auth: 'admin', kind: 'write', errors: ['not_found', 'limit'], invalidates: ['admin.people.get', 'admin.audit.list'] },
  'admin.people.adjustPoints': { auth: 'admin', kind: 'write', once: true, errors: ['not_found', 'no_points'], invalidates: [...PERSON, ...POINTS] },
  'admin.people.block': { auth: 'admin', kind: 'write', errors: ['not_found', 'conflict'], invalidates: [...PERSON, 'session.get'] },
  'admin.people.unblock': { auth: 'admin', kind: 'write', errors: ['not_found'], invalidates: [...PERSON, 'session.get'] },
  'admin.people.setAdmin': { auth: 'admin', kind: 'write', errors: ['not_found', 'conflict'], invalidates: [...PERSON, 'session.get'] },
  'admin.broadcast.estimate': { auth: 'admin', kind: 'read', errors: [] },
  'admin.broadcast.send': { auth: 'admin', kind: 'write', once: true, errors: ['alcohol', 'limit'], invalidates: ['admin.broadcast.list', 'admin.audit.list', 'inbox.list', 'session.get'] },
  'admin.broadcast.cancel': { auth: 'admin', kind: 'write', errors: ['not_found', 'conflict'], invalidates: ['admin.broadcast.list', 'admin.audit.list'] },
  'admin.broadcast.list': { auth: 'admin', kind: 'read', errors: [] },
  'admin.wishes.list': { auth: 'admin', kind: 'read', errors: [] },
  'admin.business.get': { auth: 'admin', kind: 'read', errors: [] },
  'admin.crowd.get': { auth: 'admin', kind: 'read', errors: [] },
  'admin.business.setGoal': { auth: 'admin', kind: 'write', errors: [], invalidates: ['admin.business.get', 'admin.audit.list'] },
  'admin.stands.list': { auth: 'admin', kind: 'read', errors: [] },
  'admin.stands.update': { auth: 'admin', kind: 'write', errors: ['not_found'], invalidates: ['admin.stands.list', 'admin.queue.list', 'admin.business.get', 'biz.stands.list', 'admin.audit.list'] },
  'admin.events.list': { auth: 'admin', kind: 'read', errors: [] },
  'admin.events.save': { auth: 'admin', kind: 'write', once: true, errors: ['alcohol', 'not_found'], invalidates: ['admin.events.list', 'events.list', 'events.get', 'saves.list', 'admin.audit.list'] },
  'admin.events.cancel': { auth: 'admin', kind: 'write', errors: ['not_found'], invalidates: ['admin.events.list', 'events.list', 'events.get', 'venues.get', 'saves.list', 'biz.events.list', 'admin.audit.list'] },
  'admin.spots.list': { auth: 'admin', kind: 'read', errors: [] },
  'admin.spots.save': { auth: 'admin', kind: 'write', once: true, errors: ['not_found'], invalidates: ['admin.spots.list', 'admin.audit.list'] },
  'admin.spots.remove': { auth: 'admin', kind: 'write', errors: [], invalidates: ['admin.spots.list', 'admin.audit.list'] },
  'admin.flags.list': { auth: 'admin', kind: 'read', errors: [] },
  'admin.flags.set': { auth: 'admin', kind: 'write', errors: [], invalidates: ['admin.flags.list', 'session.get', ...PUBLIC, 'admin.audit.list'] },
  'admin.audit.list': { auth: 'admin', kind: 'read', errors: [] },
} as const satisfies { [M in MethodName]: InfoOf<M> };

/** The same table with plain types, for code that loops over it. */
export const methodInfo = (method: MethodName): { auth: Auth } & (ReadInfo | WriteInfo) => METHODS[method];

/** "biz.bookings.setStatus" → "api_biz_bookings_set_status". The edge function has dashes: "biz-menu-scan". */
export const rpcName = (method: MethodName): string =>
  'api_' + method.replace(/\./g, '_').replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase());

/* Mistakes that must not compile: a venue method that forgets to say which venue. */
type Nothing<T extends never> = T;
type HasVenueId<Args> = Args extends { venueId: Id } ? true : false;
export type _BizMethodsWithoutVenueId = Nothing<
  { [M in MethodName]: Methods[M]['auth'] extends 'biz' ? (HasVenueId<ArgsOf<M>> extends true ? never : M) : never }[MethodName]
>;

/* ═════════════════════════════════════════════════════════ codes and links ═══ */

/**
 * Every code people read or type uses these 31 characters: no 0 O 1 I L.
 * Coupon 6 characters (unique among the coupons of the last day), all others (stand, friend, room, crew, team) 8.
 * The server draws them from a cryptographic source (`gen_random_bytes`, `crypto.getRandomValues`).
 */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** "br7 – k2x" → "BR7K2X". Both sides clean a typed code this way before comparing. */
export const cleanCode = (typed: string): string => typed.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const SITE = 'https://tapi.app';
const PATHS = { venue: 'v', event: 'w', stand: 's', claim: 'k', friend: 'z', room: 'p', plan: 'd', team: 't', crew: 'c' } as const;
export type LinkKind = keyof typeof PATHS;

/** The content of every QR code, NFC chip and shared link: https://tapi.app/s/BR7K2XQM */
export const makeLink = (kind: LinkKind, code: string): string => `${SITE}/${PATHS[kind]}/${encodeURIComponent(code)}`;

/**
 * Reads a scanned text or an opened link. `null` = not ours: say so and do nothing else.
 * Capitals are accepted, a QR code written in capitals is smaller.
 */
export function parseLink(text: string): { kind: LinkKind; code: string } | null {
  const match = /^(?:https:\/\/(?:www\.)?tapi\.app\/|tapi:\/\/)([a-z])\/([a-z0-9_-]{1,80})\/?(?:[?#].*)?$/i.exec(text.trim());
  const path = match?.[1]?.toLowerCase();
  const code = match?.[2];
  const kind = (Object.keys(PATHS) as LinkKind[]).find((key) => PATHS[key] === path);
  if (!kind || !code) return null;
  const typed = kind === 'stand' || kind === 'friend' || kind === 'room' || kind === 'team' || kind === 'crew';
  return { kind, code: typed ? cleanCode(code) : code };
}

/* ═══════════════════════════════════════════════════════════════ the client ═══ */

export interface CallOptions {
  /**
   * One UUID for one intention of the person, for methods marked `once`. The hook `useMutation` makes it at the
   * first try and keeps it for „Spróbuj ponownie” until the server gives a definite answer. Left out = a new
   * one for this call. On the wire it is `p.onceKey`; the client itself repeats a call once, with the same key,
   * when the connection broke before the answer. Methods that are not `once` never carry it.
   */
  onceKey?: string;
}
/** `{}` arguments may be left out: `api.call('session.get')`. */
export type CallArgs<M extends MethodName> = None extends ArgsOf<M>
  ? [args?: ArgsOf<M>, options?: CallOptions]
  : [args: ArgsOf<M>, options?: CallOptions];

/** A company that can say who somebody is, beside the code from the e-mail. */
export type Provider = 'google' | 'apple';
/** A way into the account. The code is always there, for `me.email`, and is not on this list. */
export interface SignInWay {
  provider: Provider;
  /** `null` = not connected. `hidden`: Apple gave an address of its own that sends letters on; do not print it. */
  connected: null | { email: string | null; hidden: boolean; since: Iso };
  /** `false` when the account was made with it and stands on nothing else: `disconnect` would be refused. */
  removable: boolean;
}
/** The end of a trip nobody waits for any more: Android closed the app under the page of the company, or a browser started it again. */
export interface ProviderEnd {
  provider: Provider;
  intent: 'signIn' | 'connect';
  /** `null` = done: signed in, or connected. */
  error: ApiError | null;
}

export interface AuthClient {
  /**
   * The buttons to draw, in this order, all of the same size. Empty = draw none: the keys of the owner are missing
   * (`LOGIN` in config/login.ts) or this build cannot be sent back to. In the demo both, and they lead to sample accounts:
   * the screen says so. Screens use `useProviders`, not this.
   */
  readonly providers: readonly Provider[];
  /**
   * Opens the page of the company in the browser of the phone and comes back signed in. `null` = the person closed it, or
   * `cancelProvider` was called: say nothing. `onBack`: the person is back, the last request is on its way. The terms and
   * the age are asked for afterwards, as with the code (`me.termsAccepted`). An address the company has confirmed leads to
   * the account that already has it, any other never does.
   * Rejects with `offline`, `limit`, `expired` (it took too long), `not_allowed` (`off`, `blocked`), `conflict: taken` (the
   * address has an account and the company has not confirmed it), `invalid` ({ email }) (not confirmed), `server`.
   */
  signInWith(provider: Provider, locale: Locale, onBack?: () => void): Promise<{ personId: Id } | null>;
  /** Closes the page of the company; `signInWith` and `connect` answer `null`. */
  cancelProvider(): void;
  /** Also tells about one that ended just before. */
  onProviderEnd(listener: (end: ProviderEnd) => void): () => void;
  /** The first name the company gave: put it in the field of the first form, it is not saved anywhere else. `null` = none. */
  suggestedName(): string | null;
  /** The surname the company gave, for the same form. `null` = none. */
  suggestedSurname(): string | null;
  /** One row for each of `providers`, and for one that is connected although its button is gone. */
  ways(): Promise<SignInWay[]>;
  /** Another way into this account, any address will do. Rejects like `signInWith`; `conflict: taken`: it opens somebody else's account. */
  connect(provider: Provider, locale: Locale, onBack?: () => void): Promise<SignInWay[] | null>;
  /**
   * `conflict: last_one`: the account stands on nothing else. When the address of the account came from this company, the one
   * of the way that is left takes its place: read `session.get` again.
   */
  disconnect(provider: Provider): Promise<SignInWay[]>;
  /**
   * Sends a 6-digit code. Rejects with `invalid`, `limit`, `offline`.
   * `shownCode`: only in the demo, where no e-mail goes out. The screen shows the code and says so.
   */
  sendCode(email: string, locale: Locale): Promise<{ resendAt: Iso; shownCode: string | null }>;
  /** Rejects with `invalid` ({ code: 'unknown' }), `expired`, `limit`, `offline`. */
  verifyCode(email: string, code: string): Promise<{ personId: Id }>;
  /**
   * A new address for this account. The code goes to the new one: `invalid` ({ email }), also when it is the one I have,
   * `conflict: taken`, `limit`. Nothing changes until `confirmEmail`; the old address is told when it did.
   */
  changeEmail(email: string, locale: Locale): Promise<{ resendAt: Iso; shownCode: string | null }>;
  /** Then read `session.get` again: `me.email`. Rejects like `verifyCode`. */
  confirmEmail(email: string, code: string): Promise<{ email: string }>;
  /** Call `push.unregister` first. Works without a connection too: the phone forgets the session. */
  signOut(): Promise<void>;
  /**
   * Also called once at the start. The session kept on the phone counts, even without a connection.
   * When the person changes, everything read so far is thrown away.
   */
  onChange(listener: (personId: Id | null) => void): () => void;
}

/**
 * Files go straight to storage, methods get only the ref. The server attaches a ref only if the same
 * person sent it for the same purpose and it is not used yet; what nobody attached is deleted after a day.
 */
export type UploadPurpose = 'avatar' | 'venue' | 'menu' | 'offer' | 'story' | 'event' | 'spot' | 'room' | 'document' | 'menu_scan' | 'talk' | 'moment' | 'capsule' | 'talk_picture' | 'cut' | 'logo';
export interface MediaClient {
  /**
   * JPEG, PNG or WebP; for `menu_scan` also a PDF of at most `MENU_SCAN.pdfBytes`, sent as it is. The client draws it again as a JPEG no longer than 2000 px on a side, which also drops
   * the place and the date hidden in the file. `room`, `document`, `menu_scan`, `talk` (a photo in a conversation)
   * and `talk_picture` (the picture of a crew) become private.
   * `cut` is a thing without its background: it stays transparent, the empty edges are trimmed, and a picture with a
   * background is refused with `invalid` ({ photo: 'format' }). The answer goes to `biz.photos.setLook` as `cut`.
   * `logo` becomes a square of at most `LOGO.px`: a sign on one plain colour (or on none) gets room around it, a photograph
   * is cut from the middle; a transparent one stays transparent. The answer goes to `biz.logo.set`.
   * The answer already says `hue`, `focal` and `zoom`, counted from the picture itself (`tint.ts`).
   * Rejects with `invalid` (type, size), `limit`, `offline`.
   */
  upload(file: Blob, purpose: UploadPurpose): Promise<NewPhoto>;
  /**
   * A recording for `talks.send`, m4a or webm, at most `TALK.voiceBytes`. Sent as it is, private. `seconds` and `wave`
   * come from the recorder and are only checked for shape. Rejects with `invalid` ({ voice }), `limit`, `offline`.
   */
  uploadVoice(file: Blob, about: { seconds: number; wave: number[] }): Promise<NewVoice>;
  /**
   * A film for `biz.stories.publish`, an mp4 already cut and made light (`src/view/biz/relacje/film`), at most `FILM.bytes`. Sent as it is.
   * `onProgress` says how much of it is gone, 0–1. `signal` stops it: rejects with an `AbortError`, and nothing is kept.
   * Rejects with `invalid` ({ video }), `limit`, `offline`.
   */
  uploadFilm(file: Blob, about: Omit<Film, 'ref'>, more?: { onProgress?(part: number): void; signal?: AbortSignal }): Promise<Film>;
  /** Rejects with `not_found` when the file is gone or not yours to see. */
  url(ref: MediaRef): Promise<string>;
}

/**
 * The demo has no stands on real tables and no second phone. Anybody can sign in with any e-mail; the first
 * person on this phone runs one of the sample venues and is the admin, the others are ordinary guests.
 */
export interface DemoTools {
  /** Stands to „tap” from the screen. */
  stands(): Promise<{ code: string; venue: VenueRef }[]>;
  /** Back to the sample data, signed out. */
  reset(): Promise<void>;
}

export interface Api {
  /** `demo`: sample data in this phone, shown with the „Pokaz” mark. */
  mode: 'demo' | 'live';
  /** `null` when live. */
  demo: DemoTools | null;
  call<M extends MethodName>(method: M, ...args: CallArgs<M>): Promise<ResultOf<M>>;
  auth: AuthClient;
  media: MediaClient;
}
