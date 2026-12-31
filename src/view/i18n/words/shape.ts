/** What the glossary holds, and how a language is put together with config/business.ts. The words are beside: pl.ts, en.ts, it.ts. */
import type {
  BizHint,
  BookingStatus,
  Broadcast,
  ClaimStatus,
  DecisionReason,
  ErrorCode,
  ErrorDetails,
  EventKind,
  InterestId,
  InvalidReason,
  L10n,
  LedgerReason,
  Level,
  LimitName,
  Locale,
  Mood,
  NotificationKind,
  NotifyTopic,
  Offer,
  OfferStatus,
  Pace,
  PlanId,
  PlanStop,
  QueueKind,
  RedeemCheck,
  ReportReason,
  Slot,
  StandOrderStatus,
  VenueKind,
  VenueRole,
  VenueStatus,
  VenueTrait,
} from '../../api/contract';
import {
  DECISION_REASONS,
  EVENT_KINDS,
  INTERESTS,
  LEVELS,
  MOODS,
  NOTIFICATIONS,
  QUEUE_DUE_HOURS,
  QUEUE_KINDS,
  REPORT_REASONS,
  VENUE_KINDS,
  TRAITS,
} from '../../config/business';

/** One verb each. A button says what happens after the tap, never „OK”, „Tak” or „Anuluj”. */
export type ButtonKey =
  // guest
  | 'tap' | 'typeCode' | 'getCoupon' | 'returnCoupon' | 'book' | 'cancelBooking' | 'directions' | 'call' | 'share' | 'save' | 'unsave'
  | 'planDay' | 'surprise' | 'swap' | 'findPlaces' | 'review' | 'report' | 'invite' | 'join' | 'leave' | 'vote' | 'block' | 'unblock'
  // business
  | 'accept' | 'decline' | 'scanCoupon' | 'publish' | 'pause' | 'resume' | 'closeToday' | 'openToday' | 'reply' | 'addOffer'
  | 'cancelEvent' | 'orderStand' | 'startTrial' | 'requestPlan' | 'seePlans' | 'submitVenue'
  // admin
  | 'approve' | 'reject' | 'undo' | 'suspend' | 'restore' | 'send'
  // everywhere
  | 'signIn' | 'signOut' | 'sendCode' | 'next' | 'done' | 'saveChanges' | 'add' | 'edit' | 'remove' | 'keep' | 'show' | 'copy'
  | 'clear' | 'close' | 'back' | 'retry' | 'refresh' | 'openSettings' | 'readTerms' | 'writeToUs' | 'deleteAccount' | 'keepAccount';

/** What stands on a button that is held, not tapped. */
export type HoldKey = 'getCoupon' | 'confirmCoupon' | 'send' | 'deleteAccount';

export type TermKey =
  | 'tap' | 'stand' | 'points' | 'pointsShort' | 'level' | 'streak' | 'stamp' | 'fog' | 'offer' | 'coupon' | 'booking' | 'event'
  | 'story' | 'menu' | 'review' | 'saved' | 'dayPlan' | 'crew' | 'evening' | 'inbox' | 'page' | 'venue' | 'guest' | 'team'
  | 'results' | 'plan' | 'trial' | 'invoice' | 'hours' | 'language' | 'account';

export type EmptyKey =
  // guest
  | 'search' | 'nothingOpen' | 'saved' | 'offers' | 'coupons' | 'bookings' | 'events' | 'visits' | 'points' | 'dayPlans' | 'crew' | 'evenings'
  | 'chat' | 'photos' | 'reviews' | 'inbox'
  // business
  | 'bizToday' | 'bizBookings' | 'bizOffers' | 'bizReviews' | 'bizMenu' | 'bizResults' | 'bizTeam'
  // admin
  | 'queue' | 'people' | 'venues' | 'broadcasts';

/** Shown only after the server has answered. */
export type DoneKey =
  | 'saved' | 'unsaved' | 'changesSaved' | 'copied' | 'removed' | 'undone' | 'signedIn' | 'signedOut'
  | 'couponReturned' | 'couponUsed' | 'bookingSent' | 'bookingConfirmed' | 'bookingCancelled' | 'reviewLive' | 'reportSent'
  | 'dayPlanSaved' | 'linkOff' | 'crewJoined' | 'eveningCreated' | 'voted' | 'blocked' | 'consentOn' | 'consentOff'
  | 'accountDeleted' | 'accountScheduled' | 'accountKept'
  | 'offerLive' | 'offerPaused' | 'storyLive' | 'eventLive' | 'closedToday' | 'openToday' | 'replyLive' | 'couponConfirmed'
  | 'standOrdered' | 'planRequested' | 'trialStarted' | 'venueSent' | 'inviteReady'
  | 'approved' | 'rejected' | 'broadcastSent' | 'broadcastScheduled' | 'venueSuspended' | 'venueRestored';

/** Asked before something that cannot be taken back, or costs somebody else something. */
export type AskKey =
  | 'cancelBooking' | 'returnCoupon' | 'leaveEvening' | 'blockPerson' | 'removeReview' | 'removeDayPlan' | 'signOut'
  | 'deleteAccount' | 'deleteAccountWithVenue' | 'closeToday' | 'removeOffer' | 'cancelEvent' | 'removeVenue' | 'replaceCode' | 'removeFromTeam';

export type PermissionKey =
  | 'cameraTap' | 'cameraCoupon' | 'cameraPhoto' | 'photos' | 'locationNear' | 'locationTap' | 'locationPlan'
  | 'notifyBooking' | 'notifyCrew' | 'notifyBusiness';

export interface Words {
  title: string;
  body: string;
}
export interface WordsWithButton extends Words {
  button: ButtonKey;
}
/** What happened + what to do. `bare` replaces `body` when the server did not say when, how many or which. */
export interface ErrorText extends WordsWithButton {
  bare?: string;
}

type Whole = Exclude<ErrorCode, 'not_allowed' | 'limit' | 'conflict'>;
export type ErrorTexts = Record<Whole, ErrorText> & {
  not_allowed: Record<ErrorDetails['not_allowed']['reason'], ErrorText>;
  limit: Record<LimitName, ErrorText>;
  conflict: Record<ErrorDetails['conflict']['reason'], ErrorText>;
};

type Tabs<K extends string> = Record<K, string>;

/** Everything that is written here by hand. The rest of `Glossary` comes from config/business.ts. */
export interface Written {
  worlds: Record<'guest' | 'biz' | 'admin', { name: string; enter: string }>;
  tabs: {
    guest: Tabs<'city' | 'map' | 'tap' | 'crew' | 'me'>;
    biz: Tabs<'today' | 'bookings' | 'redeem' | 'offers' | 'venue'>;
    admin: Tabs<'queue' | 'venues' | 'send' | 'people' | 'business'>;
  };
  terms: Record<TermKey, string>;
  buttons: Record<ButtonKey, string>;
  hold: Record<HoldKey, string>;

  /** A coupon as its guest sees it. */
  claim: Record<ClaimStatus, string>;
  /** A booking as its guest sees it. */
  booking: Record<BookingStatus, string>;
  /** The same booking as the venue sees it. */
  bizBooking: Record<BookingStatus, string>;
  venue: Record<VenueStatus | 'hidden', Words>;
  offer: Record<OfferStatus, string>;
  standOrder: Record<StandOrderStatus, string>;
  broadcast: Record<Broadcast['status'], string>;
  slot: Record<Slot['state'], string>;
  role: Record<VenueRole | 'admin', string>;
  plan: Record<PlanId, { name: string; line: string }>;
  pace: Record<Pace, string>;
  ledger: Record<LedgerReason, string>;
  notifyTopic: Record<NotifyTopic | 'offers', string>;
  /** Why a coupon cannot be taken now. Said beside the button that does not work. */
  offerWhy: Record<Exclude<Offer['my']['why'], null>, string>;
  /** The reason under the big NIE. */
  redeem: { yes: string; no: string; why: Record<Extract<RedeemCheck, { ok: false }>['why'], string> };
  stopWhy: Record<PlanStop['why'][number], string>;
  stopWarning: Record<Exclude<PlanStop['warning'], null>, string>;
  hint: Record<BizHint['key'], WordsWithButton>;

  /** Small words beside a number. Days, times and „Otwarte do …” come from `useFormat()` in core.ts. */
  beside: Record<'about' | 'free' | 'freeEntry' | 'straightLine', string>;
  state: Record<'loading' | 'slow' | 'offlineOld' | 'demo', string>;

  errors: ErrorTexts;
  /** Under the field that has to be corrected. */
  fields: Record<InvalidReason, string>;
  empty: Record<EmptyKey, Words & { button: ButtonKey | null }>;
  done: Record<DoneKey, string>;
  ask: Record<AskKey, Words & { yes: ButtonKey; no: ButtonKey }>;
  /** `body`: on the screen before the system asks. `off`: when the system will not ask again. */
  permissions: Record<PermissionKey, Words & { off: string }>;

  legal: {
    ad: string;
    adWhy: string;
    order: string;
    reviewCheck: string;
    reviewVisit: string;
    noPointsForReviews: string;
    alcohol: string;
    alcoholExcluded: string;
    lowestPrice: string;
    allergensUnknown: string;
    allergensAsk: string;
    termsConsent: string;
    age: string;
    offersConsent: string;
    offersConsentNote: string;
    location: string;
    cardsOff: string;
    reported: string;
    appeal: string;
  };
}

export interface Glossary extends Written {
  levels: Record<Level, string>;
  venueKinds: Record<VenueKind, string>;
  moods: Record<Mood, string>;
  interests: Record<InterestId, string>;
  eventKinds: Record<EventKind, string>;
  /** What a venue is known for. */
  traits: Record<VenueTrait, string>;
  reportReasons: Record<ReportReason, string>;
  decisionReasons: Record<DecisionReason, string>;
  queueKinds: Record<QueueKind, string>;
  /** The texts the server sends, `{…}` not filled. For previews; the inbox shows what the server stored. */
  notifications: Record<NotificationKind, Words>;
}

/** In days and hours, as the sentences say it. */
export const CHECK_DAYS = (QUEUE_DUE_HOURS.venue ?? 48) / 24;
export const REPORT_HOURS = QUEUE_DUE_HOURS.report ?? 24;

function inOne<K extends string, V>(table: Record<K, V>, pick: (value: V) => string): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const key of Object.keys(table) as K[]) out[key] = pick(table[key]);
  return out;
}

export function build(locale: Locale, written: Written): Glossary {
  const say = (text: L10n): string => text[locale];
  const levels = {} as Record<Level, string>;
  for (const { level, name } of LEVELS) levels[level] = say(name);
  const notifications = {} as Record<NotificationKind, Words>;
  for (const kind of Object.keys(NOTIFICATIONS) as NotificationKind[]) {
    notifications[kind] = { title: say(NOTIFICATIONS[kind].title), body: say(NOTIFICATIONS[kind].body) };
  }
  return {
    ...written,
    levels,
    venueKinds: inOne(VENUE_KINDS, say),
    moods: inOne(MOODS, say),
    interests: inOne(INTERESTS, (interest) => say(interest.name)),
    eventKinds: inOne(EVENT_KINDS, say),
    traits: inOne(TRAITS, (trait) => say(trait.name)),
    reportReasons: inOne(REPORT_REASONS, say),
    decisionReasons: inOne(DECISION_REASONS, say),
    queueKinds: inOne(QUEUE_KINDS, say),
    notifications,
  };
}
