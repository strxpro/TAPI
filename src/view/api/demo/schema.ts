/** What the demo engine keeps. One interface = one table; the database has the same facts in its own shape. */
import type {
  CityId, WishKind,
  Audience, BizNotifyPrefs, BookingSettings, BookingStatus, BroadcastLink, Broadcast, ClaimStatus, DailyPrize, DateKey, DecisionReason, EventCard,
  EventKind, FlagKey, GoesWith, Grosze, HeardFrom, HHmm, HoursException, Id, InterestId, InvoiceData, Iso, L10n, LedgerReason, Locale, MediaRef, MenuSection,
  GroupTopic, LatLng, Mood, Notification, NotifyPrefs, OfferAudience, OfferKeep, OfferReward, OfferWindow, Period, Photo, PlanId, PlanPlaceRef, PlanRequest, Points, Privacy, Provider, QueueKind,
  ReactionKey, ReportReason, ReportTarget, SocialTarget, Spot, StandDesign, StandOrderStatus, StickerKey, Address, Statement, TalkEffect, TalkInfo, TalkKind,
  TalkMention, TalkNight, TalkPollTopic, TalkSign, TalkTheme, TapResult, StoryAction, UploadPurpose, VenueApplication, VenueKind, VenueLinks, VenueListing, VenueRole,
  Town, TownRef, UsageAct, UsageScreen, UsageStep, VenueStatus, VenueTrait, Voice, AuditEntry, WeekHours, Film,
} from '../contract';

export interface Row {
  id: Id;
  /** Sample data. */
  demo?: true;
}

export interface PersonRow extends Row {
  email: string;
  name: string;
  avatar: MediaRef | null;
  locale: Locale;
  interests: InterestId[];
  createdAt: Iso;
  /** The accepted version, `null` = never. */
  terms: string | null;
  bizTerms: string | null;
  offersConsent: boolean;
  privacy: Privacy;
  notify: NotifyPrefs;
  /** Quiet hours of the conversations. Left out = never changed. */
  night?: TalkNight;
  /** When the list of followed venues was last looked at (`follows.seen`). */
  followsSeenAt?: Iso | null;
  isAdmin: boolean;
  blocked: Statement | null;
  deletion: { requestedAt: Iso; dueAt: Iso; why?: 'chosen' | 'venue' } | null;
  lastSeenAt: Iso | null;
  handle?: string | null;
  /** When the nick last changed. */
  handleAt?: Iso;
  phone?: string | null;
  city?: CityId | null;
  /** The whole town, so that reading an account needs no list of towns. */
  town?: Town | null;
  birthYear?: number | null;
  surname?: string | null;
  heardFrom?: HeardFrom | null;
  look?: string | null;
  about?: string | null;
  birthday?: DateKey | null;
  goesWith?: GoesWith | null;
  /** Where they live. The whole town, as `town`. */
  home?: Town | null;
  /** Google and Apple. Left out = none. */
  ways?: { provider: Provider; email: string; since: Iso }[];
  /** The account was made with one of them and stands on nothing else. */
  noCode?: boolean;
}
/** One row, id 'me': who is signed in on this phone. */
export interface SessionRow extends Row {
  personId: Id | null;
  at?: Iso;
}
/** id = the e-mail. */
export interface SignInCodeRow extends Row {
  code: string;
  sentAt: Iso;
  expiresAt: Iso;
  wrong: number;
}
/** id = the token of the phone. */
export interface PushRow extends Row {
  personId: Id;
  platform: 'ios' | 'android';
}
export interface NotificationRow extends Row, Omit<Notification, 'id'> {
  personId: Id;
  /** Would it also ring? (the switches of the person at that moment) */
  push: boolean;
  /** Entries of conversations: it has made its one sound since the person last looked in. */
  rang?: boolean;
  /** Entries of conversations: the message it quotes. */
  messageId?: Id;
  /** Whose doing it is. It goes with their account, and when the person blocks them. */
  byId?: Id;
  /** The admin's message it came from, to count who opened it. */
  broadcastId?: Id;
}

export interface VenueRow extends Row {
  slug: string;
  name: string;
  kind: VenueKind;
  tagline: L10n;
  about: L10n;
  address: string;
  district: string | null;
  lat: number;
  lng: number;
  timezone: string;
  /** Left out = Kraków. */
  town?: TownRef;
  phone: string | null;
  links: VenueLinks;
  priceLevel: 1 | 2 | 3 | null;
  moods: Mood[];
  /** Left out = none chosen. */
  traits?: VenueTrait[];
  /** When the team last changed the card, the hours, the photos or the menu. Left out = never. */
  updatedAt?: Iso | null;
  /** Chosen by the owner. Left out or `null` = that of the first photo. */
  hue?: number | null;
  photos: Photo[];
  logo?: Photo | null;
  week: WeekHours;
  exceptions: HoursException[];
  /** The working day closed with „Zamknięte dziś”. */
  closedOn: DateKey | null;
  hidden: boolean;
  status: VenueStatus;
  inReview: boolean;
  statement: Statement | null;
  application: VenueApplication | null;
  pendingChange: { name: string | null; address: string | null; lat: number | null; lng: number | null } | null;
  booking: BookingSettings;
  /** `plan` counts until `until`; afterwards the venue is on BASE. Ask `planOf()`. */
  plan: PlanId;
  planBy: 'trial' | 'paid' | null;
  planUntil: Iso | null;
  monthGrosze: Grosze;
  trialUsedAt: Iso | null;
  /** The `planUntil` the team was already reminded of. */
  remindedOf: Iso | null;
  /** The Monday of the last weekly report. */
  reportedWeek?: DateKey;
  /** The first day of the month of the last monthly report. */
  reportedMonth?: DateKey;
  email?: string | null;
  /** Left out = nobody but the team sees the e-mail. */
  emailPublic?: boolean;
  /** For the estimate in results, the owner's own number. */
  averageBillGrosze?: Grosze | null;
  /** „Dane do faktury”. */
  invoice?: InvoiceData | null;
  /** Given with the request for a check. */
  nip?: string | null;
  /** `false` = „nie przedłużaj”. Left out = yes. A new paid period starts from yes. */
  renew?: boolean;
  /** The first of the 30 founders' places, with the day the lower price ends. */
  founderUntil: Iso | null;
  createdAt: Iso;
  /** First time on the map. */
  publicSince: Iso | null;
  /** From our list: `null` or left out once somebody of the place runs it. See `VenueRef.listed`. */
  listing?: (VenueListing & { months: number[] | null }) | null;
  kindName?: L10n | null;
  /** Lives from selling alcohol. */
  alcohol?: boolean;
  /** Gone for good. The row stays, because visits and coupons remember the name. */
  removedAt: Iso | null;
}
/** id = the venue. */
export interface MenuRow extends Row {
  sections: MenuSection[];
}
export interface MemberRow extends Row {
  venueId: Id;
  personId: Id;
  role: VenueRole;
  access: 'active' | 'waiting' | 'refused';
  since: Iso;
  /** When `access` last changed. */
  decidedAt: Iso | null;
  application: VenueApplication | null;
  /** Rows of older versions know only three switches: ask `prefsOf()`. */
  notify: BizNotifyPrefs;
  /** Up to when this person has heard about taps (`biz_taps`). */
  toldTapsAt?: Iso;
}
export interface TeamInviteRow extends Row {
  venueId: Id;
  code: string;
  role: VenueRole;
  createdAt: Iso;
  expiresAt: Iso;
  usedAt: Iso | null;
}
export interface StandRow extends Row {
  venueId: Id;
  type: 'qr' | 'stand' | 'sticker';
  code: string;
  active: boolean;
  lastTapAt: Iso | null;
  orderId: Id | null;
}
export interface StandOrderRow extends Row {
  venueId: Id;
  /** Left out = a stand, of the time before stickers. */
  kind?: 'stand' | 'stickers';
  status: StandOrderStatus;
  quantity: number;
  stickers?: number;
  design: StandDesign;
  delivery: 'courier' | 'handover';
  address: Address;
  itemsGrosze: Grosze;
  shippingGrosze: Grosze;
  discountGrosze?: Grosze;
  plan?: PlanId;
  paid: boolean;
  tracking: string | null;
  reason: string | null;
  createdAt: Iso;
  updatedAt: Iso;
}
export interface BillingRow extends Row {
  venueId: Id;
  plan: 'pro' | 'vip';
  period: Period;
  priceGrosze: Grosze;
  invoice: InvoiceData;
  status: 'open' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: Iso;
  reason: string | null;
}

/** What a venue had and paid, period after period: the history of the income. Ends at `until`, or earlier at `endedAt`. */
export interface PlanSpanRow extends Row {
  venueId: Id;
  plan: 'pro' | 'vip';
  by: 'trial' | 'paid';
  monthGrosze: Grosze;
  from: Iso;
  until: Iso;
  endedAt: Iso | null;
}

export interface TapRow extends Row {
  /** `null` = the account is gone, the tap stays in the results. Sample guests have ids without a person. */
  personId: Id | null;
  venueId: Id;
  at: Iso;
  /** Somebody from the team tried the stand: never counted. */
  test: boolean;
  earned: Points;
  parts: TapResult['parts'];
  visitNo: number;
  cell: string;
  cellIsNew: boolean;
  levelUp: boolean;
}
/** How many times a card was opened on one day. Nobody's: id = venue and day. */
export interface ViewRow extends Row {
  venueId: Id;
  date: DateKey;
  count: number;
}
/** One line of the counters of use: the day, the town ('' = none of ours), the part of the app, what, how many times. Nobody's. */
export interface UsageRow extends Row {
  date: DateKey;
  town: string;
  at: UsageScreen | UsageStep;
  act: UsageAct;
  n: number;
}
export interface LedgerRow extends Row {
  personId: Id;
  at: Iso;
  points: Points;
  reason: LedgerReason;
  venueId: Id | null;
  note: string | null;
}
export interface OfferRow extends Row {
  venueId: Id;
  title: L10n;
  terms: L10n;
  reward: OfferReward;
  photo: Photo | null;
  cost: Points;
  stock: number | null;
  perGuest: number | null;
  validFrom: Iso | null;
  validTo: Iso | null;
  window: OfferWindow | null;
  /** Left out: ask `audienceOf()` and `keepOf()`. */
  audience?: OfferAudience;
  keep?: OfferKeep;
  /** Pieces a day for the scratch card. */
  daily?: number | null;
  published: boolean;
  /** Left out = since it was created. */
  publishedAt?: Iso | null;
  paused: boolean;
  createdAt: Iso;
  removedAt: Iso | null;
}
/** `id` is `person:date`, so that two phones meet in one row. */
export interface DailyRow extends Row {
  personId: Id;
  date: DateKey;
  at: Iso;
  /** Which day in a row it is, counted on past seven. */
  run: number;
  kind: DailyPrize['kind'];
  points: Points;
  claimId: Id | null;
  /** `double`: when the visit came. */
  usedAt: Iso | null;
}
export interface ClaimRow extends Row {
  personId: Id | null;
  offerId: Id;
  venueId: Id;
  title: L10n;
  terms: L10n;
  reward: OfferReward;
  cost: Points;
  /** As they were when it was taken. Left out = short, any hour, no crew. */
  keep?: OfferKeep;
  window?: OfferWindow | null;
  crew?: number | null;
  /** The day on which it came out of the scratch card. */
  daily?: DateKey;
  token: string;
  code: string;
  status: ClaimStatus;
  createdAt: Iso;
  expiresAt: Iso;
  /** The extra minute after TAK was given. */
  extended: boolean;
  usedAt: Iso | null;
  /** The member of the team who confirmed it. */
  usedBy: Id | null;
}
export interface BookingRow extends Row {
  venueId: Id;
  personId: Id | null;
  source: 'app' | 'manual';
  status: BookingStatus;
  date: DateKey;
  time: HHmm;
  startsAt: Iso;
  endsAt: Iso;
  party: number;
  name: string;
  phone: string | null;
  note: string | null;
  staffNote: string | null;
  reason: string | null;
  cancelledBy: 'guest' | 'venue' | null;
  createdAt: Iso;
  /** When the status last changed. */
  changedAt: Iso;
  reminded: boolean;
}

export interface EventRow extends Row {
  /** `null` = an event of the city. */
  venueId: Id | null;
  title: L10n;
  about: L10n;
  kind: EventKind;
  startsAt: Iso;
  endsAt: Iso | null;
  priceGrosze: Grosze | null;
  ticketUrl: string | null;
  cover: Photo | null;
  /** Only for events of the city; an event of a venue stands where the venue stands. */
  place: EventCard['place'] | null;
  /** Of the pin, only for events of a city. Left out = Kraków. */
  town?: TownRef;
  cancelled: boolean;
  createdAt: Iso;
  removedAt: Iso | null;
}
export interface StoryRow extends Row {
  venueId: Id;
  photo: Photo | null;
  video?: Film | null;
  text: L10n;
  action: StoryAction | null;
  publishedAt: Iso;
  expiresAt: Iso;
  removedAt: Iso | null;
  /** Views by sample guests. */
  baseViews: number;
}
/** id = `person:story`. */
export interface StorySeenRow extends Row {
  personId: Id;
  storyId: Id;
}
/** id = `person:type:thing`. */
export interface SaveRow extends Row {
  personId: Id;
  type: 'venue' | 'event';
  thingId: Id;
  at: Iso;
  /** Only of an event. Left out = yes. */
  remind?: boolean;
  /** „Idę”, and since when. */
  goingAt?: Iso;
  /** The beginning about which the message has already gone out: an event that moved is announced once more. */
  remindedFor?: Iso;
}
/** id = `person:venue`. */
export interface FollowRow extends Row {
  personId: Id;
  venueId: Id;
  at: Iso;
  /** The bell: since when, `null` = off. Only what appeared later is announced. */
  notifyAt: Iso | null;
}
/** id = `venue:other`. The row stays when it is switched off, so that „nie pokazuj mnie tam” cannot be gone around. */
export interface RecommendationRow extends Row {
  venueId: Id;
  otherId: Id;
  on: boolean;
  place: number;
  at: Iso;
  refused: boolean;
  /** The other team has heard of it, `null` = not yet. Once is enough. */
  toldAt: Iso | null;
}
/** What was already announced to whom, id = `person:thing`. Kept only as long as the limits look back. */
export interface NewsSentRow extends Row {
  personId: Id;
  topic: 'follows' | 'discover';
  venueId: Id | null;
  at: Iso;
}
export interface PlanRow extends Row {
  personId: Id;
  name: string;
  request: PlanRequest;
  stops: PlanPlaceRef[];
  shareCode: string | null;
  createdAt: Iso;
}

/** Two rows for one friendship, id = `person:friend`. */
export interface FriendRow extends Row {
  personId: Id;
  friendId: Id;
  since: Iso;
  /** Whose link it was. Left out = they found each other by a nick. */
  invitedBy?: Id;
}
/** Somebody asked by a nick. A refusal and taking it back leave the row until it runs out, so asking again does not ring again. */
export interface FriendAskRow extends Row {
  personId: Id;
  toId: Id;
  at: Iso;
  /** `refused_back`: refused, then taken back. For whoever asked it looks exactly like `taken_back`. */
  state: 'waiting' | 'refused' | 'taken_back' | 'refused_back';
}
/** id = a nick somebody has given up. It still waits for them. */
export interface HandleRow extends Row {
  personId: Id;
  until: Iso;
}
export interface CollectionRow extends Row {
  personId: Id;
  name: string;
  venueIds: Id[];
  updatedAt: Iso;
}
/** id = `person:kind:value`, the value in small letters without accents. */
export interface WishRow extends Row {
  personId: Id;
  kind: WishKind;
  value: string;
  /** Chosen from the list. */
  town?: Id;
  venueId?: Id;
  at: Iso;
}
/** id = the code. */
export interface FriendInviteRow extends Row {
  personId: Id;
  createdAt: Iso;
  expiresAt: Iso;
  uses: number;
  closed: boolean;
}
/** id = `person:blocked`. */
export interface BlockRow extends Row {
  personId: Id;
  blockedId: Id;
  at: Iso;
}
export interface RoomRow extends Row {
  name: string;
  startsAt: Iso;
  revealAt: Iso;
  code: string;
  createdAt: Iso;
  /** Places on the voting list, in the order they were proposed. */
  venueIds: Id[];
  revealed: boolean;
}
/**
 * What makes a conversation: one row for a pair or a crew. An evening is a `RoomRow` and gets a row here only once something
 * of the kind has happened in it. People and messages of all three stand in `roomMembers` and `roomMessages`, `roomId` = this id.
 * Read it with `headOf`, never directly.
 */
export interface TalkRow extends Row {
  kind: TalkKind;
  /** pair: both ids, the lower one first, with „|” between: two friends never get a second conversation. */
  pair: string | null;
  /** crew. */
  name: string;
  /** crew. */
  code: string | null;
  sign: TalkSign | null;
  /** `null` = the first colour of its kind. */
  theme: TalkTheme | null;
  picture: Photo | null;
  /** The pinned message. */
  pinId: Id | null;
  createdAt: Iso;
  /** The number of the last message, also when that one is gone. */
  lastNo: number;
  /** The number of the last change. */
  rev: number;
  /** Sample conversations move with the calendar until somebody does something in them. Then they stay where they are. */
  kept?: true;
}
/** Who is out and may not simply be added again. id = `talk:person`. */
export interface TalkLeaverRow extends Row {
  roomId: Id;
  personId: Id;
  by: 'self' | 'owner';
}
/** What a sample friend is about to do in a conversation, see `rules/life.ts`. */
export interface ActRow extends Row {
  roomId: Id;
  personId: Id;
  at: Iso;
  /** Since then the person is seen writing. */
  from: Iso | null;
  act: { do: 'read' } | { do: 'react'; key: ReactionKey } | { do: 'vote' } | { do: 'say'; content: MessageContent };
  /** What it is about; `null` = nobody’s words, a new crew. */
  messageId: Id | null;
  done: boolean;
}

/** id = `room:person`. */
export interface RoomMemberRow extends Row {
  roomId: Id;
  personId: Id;
  owner: boolean;
  joinedAt: Iso;
  /** Order of the last message this person has seen. */
  readNo: number;
  voteId: Id | null;
  /** Everything up to this `no` does not exist for this person: written before they came, or cleared by them. */
  fromNo?: number;
  muted?: { until: Iso | null } | null;
  pinned?: boolean;
  /** Left out = on. */
  receipts?: boolean;
  mentionsRing?: boolean;
}
export type MessageContent =
  | { type: 'text'; text: string }
  | { type: 'photo'; photo: Photo; text: string | null }
  | { type: 'voice'; voice: Voice }
  | { type: 'venue'; venueId: Id }
  | { type: 'plan'; planId: Id }
  | {
    type: 'poll'; topic: TalkPollTopic; question: string | null; many: boolean; closedAt: Iso | null;
    options: { id: Id; text: string | null; venueId: Id | null; at: Iso | null }[];
    votes: { personId: Id; optionIds: Id[] }[];
  }
  | { type: 'eta'; arriveAt: Iso; moved: boolean; arrivedAt: Iso | null; venueId: Id | null }
  | { type: 'here'; venueId: Id | null; point: LatLng | null; until: Iso }
  | { type: 'sticker'; key: StickerKey | null; venueId: Id | null }
  | { type: 'draw'; what: 'venues' | 'people'; ids: Id[]; winner: Id }
  | { type: 'event'; eventId: Id }
  | { type: 'offer'; offerId: Id }
  | { type: 'booking'; bookingId: Id }
  | { type: 'moment'; momentId: Id; ownerId: Id; text: string | null; reaction: ReactionKey | null }
  | { type: 'info'; info: TalkInfo; venueId: Id | null; personId?: Id | null; text?: string | null }
  /** `by` left out = the author, as before there was a choice. */
  | { type: 'removed'; by?: 'author' | 'tapi' };
export interface RoomMessageRow extends Row {
  roomId: Id;
  /** Grows by one in the whole store: two messages of one millisecond keep their order. */
  no: number;
  personId: Id;
  at: Iso;
  key: string | null;
  content: MessageContent;
  /** The number of its last change. Left out = `no`: it never changed. */
  rev?: number;
  /** The message it answers. */
  replyId?: Id | null;
  /** In the order they came, one per person. */
  reactions?: { personId: Id; key: ReactionKey }[];
  effect?: TalkEffect | null;
  mentions?: TalkMention[];
  editedAt?: Iso | null;
  forwarded?: true;
  /** What a card of an event, an offer or a booking said last. */
  card?: string;
}
export interface RoomPhotoRow extends Row {
  roomId: Id;
  personId: Id;
  at: Iso;
  photo: Photo;
}

/** A story of a friend. Gone when its day is over or when the author takes it away, unless a report about it waits. */
export interface MomentRow extends Row {
  personId: Id;
  photo: Photo | null;
  theme: TalkTheme | null;
  text: string | null;
  venueId: Id | null;
  at: Iso;
  until: Iso;
  /** Friends who do not see this one. Those who never see any are in `momentHidden`. */
  hiddenFrom: Id[];
  removedAt: Iso | null;
}
/** id = `person:moment`. */
export interface MomentSeenRow extends Row {
  personId: Id;
  momentId: Id;
  at: Iso;
  reaction: ReactionKey | null;
  /** The message the reaction stands in. */
  messageId: Id | null;
}
/** id = `person:hidden`. */
export interface MomentHiddenRow extends Row {
  personId: Id;
  hiddenId: Id;
}
export interface CapsuleRow extends Row {
  kind: 'solo' | 'pair' | 'crew';
  name: string;
  theme: TalkTheme;
  venueId: Id | null;
  /** crew. */
  talkId: Id | null;
  /** Opens when one of its people taps in `venueId` on a later day, at the latest on `opensOn`. */
  onReturn: boolean;
  opensOn: DateKey;
  opensAt: Iso;
  closesAt: Iso;
  createdAt: Iso;
  sealedAt: Iso | null;
  openedAt: Iso | null;
  /** Who has heard already that it can be opened. */
  told: Id[];
}
/** id = `capsule:person`. */
export interface CapsulePersonRow extends Row {
  capsuleId: Id;
  personId: Id;
  owner: boolean;
  joinedAt: Iso;
}
export interface CapsuleThingRow extends Row {
  capsuleId: Id;
  personId: Id;
  at: Iso;
  content: { type: 'photo'; photo: Photo; text: string | null } | { type: 'voice'; voice: Voice } | { type: 'text'; text: string };
}
/** A crew its town can see. id = the crew. */
export interface GroupRow extends Row {
  topic: GroupTopic;
  about: string | null;
  /** Left out = Kraków. */
  town?: TownRef;
  at: Iso;
  /** By TAPI, for good. */
  takenDown?: true;
}
/** The states are those of `FriendAskRow`. */
export interface GroupAskRow extends Row {
  groupId: Id;
  personId: Id;
  text: string | null;
  at: Iso;
  state: 'waiting' | 'refused' | 'taken_back' | 'refused_back';
  /** The lead has heard of it. */
  told: boolean;
  /** When the lead of a sample group says yes. */
  answerAt?: Iso;
}

export interface ReviewRow extends Row {
  venueId: Id;
  personId: Id;
  stars: 1 | 2 | 3 | 4 | 5;
  text: string;
  visitedOn: DateKey;
  at: Iso;
  reply: { text: string; at: Iso } | null;
}
/** id = `venue:person`. */
export interface LetterThreadRow extends Row {
  /** What the venue knows it by: never the id of the person. */
  key: Id;
  venueId: Id;
  personId: Id;
  at: Iso;
  closed: boolean;
  /** The `no` of the last letter this side has seen. */
  guestSeen: number;
  venueSeen: number;
  /** Up to this `no` nothing waits for an answer: the venue said so. */
  doneNo?: number;
  /** A sample venue answers once, a moment later. */
  answer?: { text: string; at: Iso } | null;
  sampled?: boolean;
}
export interface LetterRow extends Row {
  threadId: Id;
  no: number;
  from: 'guest' | 'venue';
  text: string;
  at: Iso;
  /** Taken down after a report. */
  removed: boolean;
}
export interface ReportRow extends Row {
  target: ReportTarget | SocialTarget;
  targetId: Id;
  reason: ReportReason;
  message: string;
  personId: Id | null;
  email: string | null;
  /** Only with `coupon_refused`. */
  claimId?: Id | null;
  at: Iso;
}
/** One matter for the admin. Several reports of the same thing are one matter. */
export interface QueueRow extends Row {
  kind: QueueKind;
  at: Iso;
  dueAt: Iso | null;
  /** venue · venue_change: the venue; venue_claim: the member row; report: the first report; stand_order, billing: that row; account_deletion: the person. */
  refId: Id;
  /** Only for reports: `target:targetId`. */
  about: string | null;
  open: boolean;
  /** Set by a decision, or when the matter went away by itself. */
  closedAt: Iso | null;
}

export interface SpotRow extends Row, Omit<Spot, 'id' | 'town'> {
  /** Left out = Kraków. */
  town?: TownRef;
}
export interface FlagRow extends Row {
  id: FlagKey;
  on: boolean;
  updatedAt: Iso | null;
}
export interface BroadcastRow extends Row, Omit<Broadcast, 'id' | 'opened'> {
  link: BroadcastLink;
  audience: Audience;
}
export interface AuditRow extends Row, Omit<AuditEntry, 'id'> {}
/** One row, id 'goal'. */
export interface GoalRow extends Row {
  mrrGrosze: Grosze;
  payingVenues: number;
}

/** The first result of a `once` call, id = `person|method|key`. */
export interface OnceRow extends Row {
  at: Iso;
  result: unknown;
}
/** Things that are counted to be limited: wrong codes, reports, exports… */
export interface AttemptRow extends Row {
  who: string;
  what: string;
  at: Iso;
}
/** A file sent from this phone. The bytes lie under their own key of the storage. id = the ref. */
export interface UploadRow extends Row {
  personId: Id;
  purpose: UploadPurpose;
  at: Iso;
  bytes: number;
  used: boolean;
  /** `null` = a recording. */
  photo: Omit<Photo, 'id'> | null;
  voice?: Voice;
  video?: Film;
}
/** A decision of the admin that can still be undone. */
export interface DecisionRow extends Row {
  queueId: Id;
  approve: boolean;
  reason: DecisionReason | null;
  text: string;
  at: Iso;
  undoUntil: Iso;
  settled: boolean;
  /** Rows as they were before the decision. */
  before: { table: string; id: Id; row: unknown }[];
  /** Messages that go out when the time to undo is over. */
  after: unknown[];
}

export interface Tables {
  people: PersonRow;
  session: SessionRow;
  codes: SignInCodeRow;
  push: PushRow;
  notifications: NotificationRow;
  venues: VenueRow;
  menus: MenuRow;
  members: MemberRow;
  teamInvites: TeamInviteRow;
  stands: StandRow;
  standOrders: StandOrderRow;
  billing: BillingRow;
  planSpans: PlanSpanRow;
  taps: TapRow;
  views: ViewRow;
  usage: UsageRow;
  ledger: LedgerRow;
  offers: OfferRow;
  claims: ClaimRow;
  daily: DailyRow;
  bookings: BookingRow;
  events: EventRow;
  stories: StoryRow;
  storySeen: StorySeenRow;
  saves: SaveRow;
  follows: FollowRow;
  recommendations: RecommendationRow;
  newsSent: NewsSentRow;
  plans: PlanRow;
  friends: FriendRow;
  friendInvites: FriendInviteRow;
  friendAsks: FriendAskRow;
  handles: HandleRow;
  collections: CollectionRow;
  wishes: WishRow;
  blocks: BlockRow;
  rooms: RoomRow;
  roomMembers: RoomMemberRow;
  roomMessages: RoomMessageRow;
  roomPhotos: RoomPhotoRow;
  talks: TalkRow;
  talkLeavers: TalkLeaverRow;
  acts: ActRow;
  moments: MomentRow;
  momentSeen: MomentSeenRow;
  momentHidden: MomentHiddenRow;
  capsules: CapsuleRow;
  capsulePeople: CapsulePersonRow;
  capsuleThings: CapsuleThingRow;
  groups: GroupRow;
  groupAsks: GroupAskRow;
  reviews: ReviewRow;
  letterThreads: LetterThreadRow;
  letters: LetterRow;
  reports: ReportRow;
  queue: QueueRow;
  spots: SpotRow;
  flags: FlagRow;
  broadcasts: BroadcastRow;
  audit: AuditRow;
  goal: GoalRow;
  once: OnceRow;
  attempts: AttemptRow;
  uploads: UploadRow;
  decisions: DecisionRow;
}
export type TableName = keyof Tables;

export const TABLES = [
  'people', 'session', 'codes', 'push', 'notifications', 'venues', 'menus', 'members', 'teamInvites', 'stands', 'standOrders', 'billing', 'planSpans',
  'taps', 'views', 'usage', 'ledger', 'offers', 'claims', 'bookings', 'events', 'stories', 'storySeen', 'saves', 'plans', 'friends', 'friendInvites', 'blocks', 'friendAsks', 'handles', 'collections', 'wishes',
  'rooms', 'roomMembers', 'roomMessages', 'roomPhotos', 'talks', 'talkLeavers', 'acts', 'moments', 'momentSeen', 'momentHidden', 'capsules', 'capsulePeople', 'capsuleThings', 'groups', 'groupAsks', 'reviews', 'letterThreads', 'letters', 'reports', 'queue', 'spots', 'flags', 'broadcasts',
  'audit', 'goal', 'once', 'attempts', 'uploads', 'decisions',
  'follows', 'recommendations', 'newsSent', 'daily',
] as const satisfies readonly TableName[];
type Missing = Exclude<TableName, (typeof TABLES)[number]>;
const complete: Missing extends never ? true : Missing = true;
void complete;
