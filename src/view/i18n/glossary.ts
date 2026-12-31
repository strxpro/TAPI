/**
 * The words of the product, once, in three languages. The reasons stand in docs/GLOS.md.
 *
 * A word that two screens share comes from here. A sentence that lives on one screen stays in that
 * screen's `copy.ts` and uses the words from here.
 *
 *   import { glossary, counted, errorWords } from '../../i18n/glossary';
 *   const w = glossary[locale];
 *   w.buttons.tap                    "Stuknij"
 *   w.booking.confirmed              "Przyjęta"
 *   counted(locale, 5, 'point')      "5 punktów"
 *   errorWords(error, locale, when)  { title, body, button }
 *
 * `{…}` is filled by whoever shows the text. Names of kinds, moods, levels, reasons and the texts of
 * notifications are read from config/business.ts, because the database needs the same ones.
 */

import { isApiError } from '../api/contract';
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
  Iso,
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
} from '../api/contract';
import {
  DECISION_REASONS,
  EVENT_KINDS,
  INTERESTS,
  LEVELS,
  LIMITS,
  MOODS,
  NOTIFICATIONS,
  QUEUE_DUE_HOURS,
  QUEUE_KINDS,
  REPORT_REASONS,
  VENUE_KINDS,
  TRAITS,
} from '../config/business';

/* ═══════════════════════════════════════════════════════════════════ shape ═══ */

/**
 * The longest a text may be, in characters, in every language, on a phone 360 px wide.
 * How they were measured: docs/GLOS.md, „Ile się zmieści”.
 */
export const LENGTH = {
  /** The bottom bar, five in a row. */
  tab: 12,
  /** Two buttons side by side. If either is longer, put one above the other. */
  buttonHalf: 14,
  /** A button across the screen. */
  buttonWide: 28,
  /** A status on a card. */
  status: 24,
  /** Heading of a sheet, an error, an empty screen, a push. */
  title: 40,
  /** One or two sentences under it, a push. */
  body: 110,
} as const;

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
interface Written {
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

const CHECK_DAYS = (QUEUE_DUE_HOURS.venue ?? 48) / 24;
const REPORT_HOURS = QUEUE_DUE_HOURS.report ?? 24;

/* ══════════════════════════════════════════════════════════════════ polski ═══ */

const plWritten: Written = {
  worlds: {
    guest: { name: 'Miasto', enter: 'Wróć do miasta' },
    biz: { name: 'Mój lokal', enter: 'Mój lokal' },
    admin: { name: 'Panel TAPI', enter: 'Panel TAPI' },
  },
  tabs: {
    guest: { city: 'Odkrywaj', map: 'W pobliżu', tap: 'Skanuj', crew: 'Znajomi', me: 'Profil' },
    biz: { today: 'Pulpit', bookings: 'Rezerwacje', redeem: 'Odbierz', offers: 'Oferty', venue: 'Profil' },
    admin: { queue: 'Kolejka', venues: 'Lokale', send: 'Wyślij', people: 'Ludzie', business: 'Biznes' },
  },
  terms: {
    tap: 'Stuknięcie', stand: 'Stojak', points: 'Punkty', pointsShort: 'pkt', level: 'Poziom', streak: 'Seria', stamp: 'Stempel', fog: 'Mgła',
    offer: 'Oferta', coupon: 'Kupon', booking: 'Rezerwacja', event: 'Wydarzenie', story: 'Relacja', menu: 'Menu', review: 'Opinia',
    saved: 'Zapisane', dayPlan: 'Plan dnia', crew: 'Ekipa', evening: 'Wspólny wieczór', inbox: 'Skrzynka', page: 'Wizytówka', venue: 'Lokal',
    guest: 'Gość', team: 'Zespół', results: 'Wyniki', plan: 'Plan', trial: 'Próba PRO', invoice: 'Faktura', hours: 'Godziny',
    language: 'Język', account: 'Konto',
  },
  buttons: {
    tap: 'Stuknij', typeCode: 'Wpisz kod', getCoupon: 'Weź kupon', returnCoupon: 'Oddaj kupon', book: 'Zarezerwuj', cancelBooking: 'Odwołaj',
    directions: 'Prowadź', call: 'Zadzwoń', share: 'Wyślij link', save: 'Zapisz', unsave: 'Usuń z zapisanych',
    planDay: 'Zaplanuj dzień', surprise: 'Nie wiem, wylosuj', swap: 'Wymień', findPlaces: 'Znajdź miejsce', review: 'Napisz opinię',
    report: 'Zgłoś', invite: 'Zaproś', join: 'Dołącz', leave: 'Wyjdź', vote: 'Zagłosuj', block: 'Zablokuj', unblock: 'Odblokuj',
    accept: 'Przyjmij', decline: 'Odmów', scanCoupon: 'Skanuj kupon', publish: 'Opublikuj', pause: 'Wstrzymaj', resume: 'Wznów',
    closeToday: 'Zamknij na dziś', openToday: 'Otwórz z powrotem', reply: 'Odpowiedz', addOffer: 'Dodaj ofertę', cancelEvent: 'Odwołaj wydarzenie', orderStand: 'Zamów stojak',
    startTrial: 'Zacznij próbę', requestPlan: 'Poproś o plan', seePlans: 'Zobacz plany', submitVenue: 'Wyślij do sprawdzenia',
    approve: 'Zatwierdź', reject: 'Odrzuć', undo: 'Cofnij', suspend: 'Zawieś', restore: 'Przywróć', send: 'Wyślij',
    signIn: 'Zaloguj się', signOut: 'Wyloguj się', sendCode: 'Wyślij kod', next: 'Dalej', done: 'Gotowe', saveChanges: 'Zapisz zmiany',
    add: 'Dodaj', edit: 'Zmień', remove: 'Usuń', keep: 'Zostaw', show: 'Pokaż', copy: 'Skopiuj', clear: 'Wyczyść', close: 'Zamknij',
    back: 'Wróć', retry: 'Spróbuj ponownie', refresh: 'Odśwież', openSettings: 'Otwórz ustawienia', readTerms: 'Zobacz regulamin',
    writeToUs: 'Napisz do nas', deleteAccount: 'Usuń konto', keepAccount: 'Zostaw konto',
  },
  hold: {
    getCoupon: 'Przytrzymaj, żeby wziąć',
    confirmCoupon: 'Przytrzymaj, żeby wydać',
    send: 'Przytrzymaj, żeby wysłać',
    deleteAccount: 'Przytrzymaj, żeby usunąć',
  },

  claim: { active: 'Ważny teraz', used: 'Wykorzystany', expired: 'Wygasł', cancelled: 'Oddany' },
  booking: {
    pending: 'Czeka na odpowiedź', confirmed: 'Przyjęta', declined: 'Brak miejsca', cancelled: 'Odwołana', expired: 'Bez odpowiedzi',
    arrived: 'Po wizycie', no_show: 'Niewykorzystana',
  },
  bizBooking: {
    pending: 'Do przyjęcia', confirmed: 'Przyjęta', declined: 'Odmowa', cancelled: 'Odwołana', expired: 'Bez odpowiedzi',
    arrived: 'Przyszli', no_show: 'Nie przyszli',
  },
  venue: {
    draft: { title: 'Szkic', body: 'Widzisz go tylko Ty. Uzupełnij i wyślij do sprawdzenia.' },
    pending: { title: 'Sprawdzamy', body: `Odpowiemy do ${CHECK_DAYS} dni. Do tego czasu wizytówkę widzi tylko Twój zespół.` },
    verified: { title: 'Na mapie', body: 'Goście widzą wizytówkę.' },
    rejected: { title: 'Do poprawy', body: 'Powód jest niżej. Popraw i wyślij jeszcze raz.' },
    suspended: { title: 'Zawieszona', body: 'Goście jej nie widzą. Powód jest niżej, możesz się odwołać.' },
    hidden: { title: 'Ukryta', body: 'Goście jej nie widzą. Pokażesz ją jednym ruchem.' },
  },
  offer: { draft: 'Szkic', scheduled: 'Zaplanowana', live: 'Działa', paused: 'Wstrzymana', sold_out: 'Rozeszła się', ended: 'Zakończona' },
  standOrder: { requested: 'Wysłane do TAPI', accepted: 'Robimy', shipped: 'W drodze', delivered: 'Dotarło', cancelled: 'Odwołane' },
  broadcast: { scheduled: 'Zaplanowane', sending: 'Wysyła się', sent: 'Wysłane', cancelled: 'Odwołane' },
  slot: { free: 'Wolne', few: 'Ostatnie miejsca', full: 'Pełno' },
  role: { owner: 'Właściciel', staff: 'Obsługa', admin: 'Admin TAPI' },
  plan: {
    base: { name: 'BASE', line: 'Wizytówka i jedna oferta. Za 0 zł, bez końca.' },
    pro: { name: 'PRO', line: 'Rezerwacje bez prowizji, relacje, wydarzenia i pełne wyniki.' },
    vip: { name: 'VIP', line: 'Wszystko z PRO i wyróżnienie w mieście, z napisem „Reklama”.' },
  },
  pace: { slow: 'Powoli', normal: 'Normalnie', fast: 'Szybko' },
  ledger: {
    visit: 'Wizyta', first_visit: 'Pierwsza wizyta', streak: 'Seria tygodni', claim: 'Kupon', refund: 'Zwrot za kupon', adjust: 'Zmiana od TAPI',
  },
  notifyTopic: { bookings: 'Rezerwacje', points: 'Punkty i kupony', social: 'Ekipa i opinie', follows: 'Obserwowane lokale', discover: 'Nowe w Twoim guście', news: 'Nowości w TAPI', offers: 'Oferty lokali' },
  offerWhy: {
    sign_in: 'Potrzebne konto', points: 'Brakuje punktów', tap: 'Najpierw stuknij w tym lokalu', used: 'Ta oferta już za Tobą',
    window: 'Nie o tej porze', closed: 'Lokal jest zamknięty', sold_out: 'Rozeszło się', other_active: 'Masz już otwarty kupon',
    day_limit: 'Na dziś koniec kuponów', first_only: 'Tylko na pierwszą wizytę', visits: 'Jeszcze nie ta wizyta',
  },
  redeem: {
    yes: 'TAK',
    no: 'NIE',
    why: {
      unknown: 'Nie znamy takiego kodu', expired: 'Kupon wygasł', used: 'Kupon już wykorzystany', cancelled: 'Kupon oddany przez gościa',
      other_venue: 'Kupon do innego lokalu', not_now: 'Nie o tej porze',
    },
  },
  stopWhy: {
    mood: 'Pasuje do klimatu', interest: 'To, co lubisz', near: 'Po drodze', budget: 'Mieści się w budżecie', offer: 'Jest oferta',
    event: 'Coś się dzieje',
  },
  stopWarning: { closed: 'O tej porze zamknięte', late: 'Nie zmieści się w planie' },
  hint: {
    finish_card: { title: 'Dokończ wizytówkę', body: 'Brakuje kilku rzeczy, o które goście pytają najpierw.', button: 'edit' },
    add_hours: { title: 'Dodaj godziny', body: 'Bez nich goście widzą „Godziny nieznane”.', button: 'add' },
    add_photo: { title: 'Dodaj zdjęcie', body: 'Jedno dobre zdjęcie wnętrza wystarczy na start.', button: 'add' },
    add_menu: { title: 'Dodaj menu', body: 'Zrób zdjęcie karty, resztę odczytamy.', button: 'add' },
    add_offer: { title: 'Dodaj pierwszą ofertę', body: 'Kawa albo deser za punkty: powód, żeby wrócić.', button: 'addOffer' },
    order_stand: { title: 'Postaw stojak', body: 'Bez niego nie ma stuknięć. Na początek starczy kod QR z drukarki.', button: 'orderStand' },
    waiting_for_tapi: { title: 'Teraz nasza kolej', body: `Sprawdzamy lokal. Damy znać do ${CHECK_DAYS} dni.`, button: 'show' },
    answer_bookings: { title: 'Rezerwacje czekają: {count}', body: 'Bez odpowiedzi przepadną po dobie.', button: 'show' },
    answer_reviews: { title: 'Opinie bez odpowiedzi: {count}', body: 'Dwa zdania od Ciebie wystarczą.', button: 'reply' },
    offer_ending: { title: 'Oferta kończy się: {time}', body: 'Przedłuż ją albo dodaj nową.', button: 'show' },
    trial_ending: { title: 'Próba PRO trwa do {date}', body: 'Potem lokal działa dalej na BASE za 0 zł.', button: 'seePlans' },
    plan_ending: { title: 'Plan działa do {date}', body: 'Chcesz dalej? Poproś o fakturę.', button: 'requestPlan' },
    quiet: { title: 'Dni bez stuknięcia: {days}', body: 'Sprawdź, czy stojak stoi tam, gdzie goście płacą.', button: 'show' },
  },

  beside: { about: 'ok.', free: 'Za darmo', freeEntry: 'Wejście wolne', straightLine: 'w linii prostej' },
  state: {
    loading: 'Wczytuję',
    slow: 'Jeszcze chwila, sieć ledwo dyszy',
    offlineOld: 'Brak sieci. To ostatnie, co mamy.',
    demo: 'Pokaz',
  },

  errors: {
    not_signed_in: { title: 'Tu potrzebne jest konto', body: 'Wystarczy e-mail i 6 cyfr. Wrócisz dokładnie w to miejsce.', button: 'signIn' },
    not_allowed: {
      terms: { title: 'Jeszcze regulamin', body: 'Zaakceptuj aktualny regulamin i dokończ, co zaczęte.', button: 'readTerms' },
      blocked: { title: 'To konto jest zablokowane', body: 'Powód znajdziesz w zakładce Profil. Nie zgadzasz się? Napisz do nas.', button: 'writeToUs' },
      role: { title: 'To konto tego nie może', body: 'Poproś właściciela lokalu, żeby dał Ci dostęp.', button: 'back' },
      too_far: { title: 'Za daleko od lokalu', body: 'Punkty są za wizytę na miejscu. Podejdź do stojaka i stuknij jeszcze raz.', button: 'retry' },
      needs_tap: { title: 'Najpierw wizyta', body: 'Stuknij w stojak w tym lokalu i wróć tutaj.', button: 'directions' },
      own_venue: { title: 'To Twój lokal', body: 'O miejscu, w którym pracujesz, opinii nie dodasz.', button: 'back' },
      plan: { title: 'Tego nie ma w Twoim planie', body: 'Zobacz, co daje wyższy. Nic nie włączy się samo.', button: 'seePlans' },
      off: { title: 'To jest teraz wyłączone', body: 'Zajrzyj później.', button: 'back' },
      state: { title: 'Tego już nie da się zmienić', body: 'Coś ruszyło w międzyczasie. Odśwież i zobacz, jak jest teraz.', button: 'refresh' },
      audience: { title: 'Ta oferta czeka na inną wizytę', body: 'Jest za pierwszą wizytę albo dopiero od którejś z kolei. Zobacz inne w tym lokalu.', button: 'show' },
      age: { title: 'TAPI jest od 16 lat', body: 'Wróć, gdy skończysz 16. Miasto poczeka.', button: 'close' },
    },
    not_found: { title: 'Nie ma tego tutaj', body: 'Mogło zniknąć albo w kodzie jest pomyłka. Sprawdź i spróbuj jeszcze raz.', button: 'back' },
    invalid: { title: 'Popraw zaznaczone pola', body: 'Reszta zostaje, jak była.', button: 'edit' },
    limit: {
      taps: { title: 'Na dziś komplet', body: 'Liczymy najwyżej tyle miejsc na dobę: {max}. Następne punkty: {time}.', bare: 'Liczymy najwyżej tyle miejsc na dobę: {max}. Wróć jutro.', button: 'close' },
      claims: { title: 'Na dziś koniec kuponów', body: 'Na dobę przypada: {max}. Następny weźmiesz: {time}.', bare: 'Na dobę przypada: {max}. Wróć jutro.', button: 'close' },
      offer_per_guest: { title: 'Ta oferta już za Tobą', body: 'Ile razy na osobę: {max}. Zobacz inne w tym lokalu.', button: 'show' },
      bookings: { title: 'Dość rezerwacji naraz', body: 'Możesz mieć tyle: {max}. Odwołaj jedną i zarezerwuj tę.', button: 'show' },
      code_attempts: { title: 'Za dużo pomyłek w kodzie', body: 'Złap oddech. Następna próba: {time}.', bare: 'Odczekaj chwilę i spróbuj jeszcze raz.', button: 'close' },
      messages: { title: 'Wolniej, ekipa nie nadąża', body: 'Odczekaj chwilę i wyślij jeszcze raz.', button: 'retry' },
      photos: { title: 'Więcej zdjęć nie wejdzie', body: 'Zmieści się: {max}. Usuń jedno i dodaj to.', bare: 'Na dziś to już dużo zdjęć. Spróbuj jutro.', button: 'edit' },
      offers: { title: 'Tyle ofert daje Twój plan', body: 'Działać może: {max}. Wstrzymaj jedną albo zmień plan.', button: 'seePlans' },
      events: { title: 'Tyle wydarzeń daje Twój plan', body: 'Zaplanować można: {max}. Odwołaj jedno albo zmień plan.', button: 'seePlans' },
      stories: { title: 'Tyle relacji daje Twój plan', body: 'Naraz widać: {max}. Usuń jedną albo zmień plan.', button: 'seePlans' },
      team: { title: 'Zespół jest pełny', body: 'W tym planie mieści się osób: {max}. Zaproszenia też się liczą.', button: 'seePlans' },
      venues: { title: 'Więcej lokali nie dodasz', body: 'Na jedno konto przypada: {max}. Masz sieć? Napisz do nas.', button: 'writeToUs' },
      menu_items: { title: 'Menu jest pełne', body: 'Mieści się pozycji: {max}. Usuń coś, czego już nie podajecie.', button: 'edit' },
      rooms: { title: 'Dużo wieczorów naraz', body: 'Możesz być w tylu: {max}. Wyjdź z jednego.', button: 'show' },
      members: { title: 'Ten wieczór jest pełny', body: 'Mieści się osób: {max}. Załóżcie drugi.', button: 'back' },
      friends: { title: 'Ekipa jest pełna', body: 'Mieści się osób: {max}. Zrób trochę miejsca.', button: 'show' },
      plans: { title: 'Masz komplet planów', body: 'Zmieści się: {max}. Usuń stary i zapisz ten.', button: 'show' },
      reports: { title: 'Dużo zgłoszeń jak na dziś', body: 'Dziennie przyjmujemy: {max}. Pilne? Napisz do nas.', button: 'writeToUs' },
      exports: { title: 'Plik już dziś był', body: 'Dziennie przygotujemy: {max}. Następny: {time}.', bare: 'Dziennie przygotujemy: {max}. Wróć jutro.', button: 'close' },
      broadcasts: { title: 'Dość wysyłek w tym tygodniu', body: 'W 7 dni wolno: {max}. Następna: {time}.', bare: 'W 7 dni wolno: {max}. Zaplanuj na później.', button: 'close' },
      films: { title: 'Na dziś koniec filmów', body: 'Dziennie wyślesz ich: {max}. Zdjęcie dodasz od razu.', button: 'edit' },
      menu_scans: { title: 'Na dziś koniec odczytów', body: 'Dziennie odczytamy zdjęć: {max}. Resztę wpisz ręcznie.', button: 'edit' },
      requests: { title: 'Poprzednie jeszcze trwa', body: 'Naraz przyjmujemy: {max}. Poczekaj na koniec albo napisz do nas.', button: 'writeToUs' },
      talks: { title: 'Dużo rozmów naraz', body: 'Zmieści się: {max}. Zwolnij jedno miejsce.', button: 'show' },
      follows: { title: 'Dużo obserwowanych', body: 'Zmieści się: {max}. Zwolnij jedno miejsce.', button: 'show' },
      recommended: { title: 'Komplet polecanych', body: 'Polecisz najwyżej tyle miejsc: {max}. Zdejmij jedno, żeby dodać nowe.', button: 'close' },
      lookups: { title: 'Dużo szukania naraz', body: 'Następny nick sprawdzisz: {time}.', bare: 'Odczekaj chwilę i spróbuj jeszcze raz.', button: 'close' },
      friend_asks: { title: 'Dużo próśb naraz', body: 'Może czekać: {max}. Cofnij którąś albo poczekaj na odpowiedź.', button: 'show' },
      wishes: { title: 'Mamy już kilka od Ciebie', body: 'Limit to: {max}. Usuń jedno, jeśli to nowe jest ważniejsze.', button: 'edit' },
      moments: { title: 'Dość relacji na dziś', body: 'Na dobę przypada: {max}. Następną dodasz: {time}.', bare: 'Na dobę przypada: {max}. Wróć jutro.', button: 'close' },
      capsules: { title: 'Dużo kapsuł naraz', body: 'Zamkniętych mieści się: {max}. Poczekaj, aż któraś się otworzy.', button: 'show' },
      capsule_things: { title: 'Więcej już nie wejdzie', body: 'Jedna osoba włoży najwyżej: {max}. Zostaw miejsce innym.', button: 'close' },
      groups: { title: 'Dużo otwartych grup', body: 'Prowadzić można naraz: {max}. Zamknij jedną, żeby otworzyć nową.', button: 'show' },
      group_asks: { title: 'Dużo próśb naraz', body: 'Może czekać: {max}. Cofnij którąś albo poczekaj na odpowiedź.', button: 'show' },
      collections: { title: 'Tu już się nie zmieści', body: 'Limit to: {max}. Zrób trochę miejsca.', button: 'edit' },
    },
    too_soon: { title: 'Punkty stąd już masz', body: 'Każde miejsce liczy się raz na dobę. Następne punkty: {time}.', button: 'close' },
    expired: { title: 'Czas minął', body: 'Było ważne do: {time}. Weź nowe i spróbuj jeszcze raz.', bare: 'To już nieważne. Weź nowe i spróbuj jeszcze raz.', button: 'back' },
    already_used: { title: 'To już wykorzystane', body: 'Kiedy: {time}. Jeden kod działa raz.', bare: 'Jeden kod działa raz.', button: 'back' },
    no_points: { title: 'Brakuje punktów: {missing}', body: 'Masz {have}, trzeba {need}. Stuknij w kolejnym miejscu.', button: 'findPlaces' },
    alcohol: { title: 'Bez alkoholu, proszę', body: 'Do usunięcia: {words}. Nie promujemy go w TAPI, także piwa i wersji 0%.', button: 'edit' },
    closed: { title: 'Teraz zamknięte', body: 'Otwierają: {time}. Wybierz inną porę.', bare: 'Zajrzyj do godzin w wizytówce i wybierz inną porę.', button: 'back' },
    full: { title: 'Nie starczy dla wszystkich', body: 'Zostało: {left}. Weź mniej albo wybierz inną porę.', bare: 'Ktoś był szybszy. Wybierz coś innego.', button: 'back' },
    conflict: {
      duplicate_venue: { title: 'Ten lokal już jest w TAPI', body: 'Zobacz, czy to ten. Jeśli jest Twój, poproś o dostęp.', button: 'show' },
      already_claimed: { title: 'Ktoś już prowadzi ten lokal', body: 'Poproś go o zaproszenie do zespołu albo napisz do nas.', button: 'writeToUs' },
      already_open: { title: 'Jedno już czeka', body: 'Najpierw dokończ albo odwołaj poprzednie.', button: 'show' },
      last_one: { title: 'Ktoś musi zostać', body: 'Najpierw przekaż tę rolę komuś innemu.', button: 'back' },
      trial_used: { title: 'Próba już była', body: 'Każdy lokal ma jedną. BASE działa dalej za 0 zł, a o PRO możesz poprosić.', button: 'requestPlan' },
      already_member: { title: 'Już tu jesteś', body: 'To zaproszenie jest dla kogoś innego. Wyślij je dalej.', button: 'back' },
      too_late: { title: 'Za późno na cofnięcie', body: 'Wiadomość już poszła. Możesz podjąć nową decyzję.', button: 'refresh' },
      changed: { title: 'Ktoś to przed chwilą zmienił', body: 'Odśwież i popraw jeszcze raz.', button: 'refresh' },
      taken: { title: 'Zajęte', body: 'Ktoś już tego używa. Spróbuj czegoś innego.', button: 'edit' },
    },
    offline: { title: 'Nie ma sieci', body: 'Sprawdź Wi-Fi albo dane w telefonie i spróbuj jeszcze raz.', button: 'retry' },
    server: { title: 'Coś się u nas zepsuło', body: 'Spróbuj za chwilę. Jeśli wróci, podaj nam ten numer: {ref}.', bare: 'To nasza wina, nie Twoja. Spróbuj za chwilę.', button: 'retry' },
  },
  fields: {
    required: 'To jest potrzebne', too_short: 'Trochę za krótko', too_long: 'Za długo, skróć', too_small: 'Za mało', too_big: 'Za dużo',
    format: 'Coś tu się nie zgadza', in_past: 'Ta pora już minęła', too_far_ahead: 'Za daleko w przyszłość', unknown: 'Nie znamy tego',
  },
  empty: {
    search: { title: 'Nic takiego nie mamy', body: 'Sprawdź literówkę albo zdejmij któryś filtr.', button: 'clear' },
    nothingOpen: { title: 'Teraz wszystko zamknięte', body: 'Zobacz, co otwiera się rano.', button: 'show' },
    saved: { title: 'Jeszcze nic tu nie ma', body: 'Zapisuj miejsca po drodze. Poczekają tutaj.', button: 'findPlaces' },
    offers: { title: 'Dziś bez ofert', body: 'Punkty nie przepadają. Zajrzyj jutro.', button: null },
    coupons: { title: 'Tu będą Twoje kupony', body: 'Wymień punkty na kawę albo deser.', button: 'show' },
    bookings: { title: 'Nie masz rezerwacji', body: 'Znajdź miejsce i wybierz godzinę.', button: 'findPlaces' },
    events: { title: 'Nic w tym terminie', body: 'Wybierz inny dzień albo cały tydzień.', button: 'clear' },
    visits: { title: 'Pierwszy stempel przed Tobą', body: 'Stuknij telefonem w stojak w dowolnym lokalu TAPI.', button: 'tap' },
    points: { title: 'Zero, ale to się zmieni', body: 'Pierwsze stuknięcie w nowym miejscu daje najwięcej.', button: 'tap' },
    dayPlans: { title: 'Dzień bez planu', body: 'Wybierz klimat i porę, trasę ułożymy z otwartych miejsc.', button: 'planDay' },
    crew: { title: 'Ekipa czeka na ludzi', body: 'Wyślij link. Znajomi dołączą jednym ruchem.', button: 'invite' },
    evenings: { title: 'Żadnych planów na wieczór', body: 'Załóż wspólny wieczór i zagłosujcie, dokąd idziecie.', button: 'add' },
    chat: { title: 'Cisza', body: 'Rzuć pierwszą propozycję.', button: null },
    photos: { title: 'Jeszcze bez zdjęć', body: 'Dodawajcie w trakcie. Odsłonią się następnego dnia o {time}.', button: 'add' },
    reviews: { title: 'Jeszcze bez opinii', body: 'Pierwszą może napisać każdy, kto stuknie w tym lokalu.', button: null },
    inbox: { title: 'Wszystko przeczytane', body: 'Damy znać, gdy coś się wydarzy.', button: null },
    bizToday: { title: 'Dziś jeszcze spokojnie', body: 'Pierwsze stuknięcie zobaczysz tu od razu.', button: null },
    bizBookings: { title: 'Wolny dzień w zeszycie', body: 'Ktoś dzwoni? Dopisz rezerwację ręcznie.', button: 'add' },
    bizOffers: { title: 'Nie ma jeszcze oferty', body: 'Zacznij od czegoś małego: kawa, deser, przystawka.', button: 'addOffer' },
    bizReviews: { title: 'Jeszcze bez opinii', body: 'Napisze ją każdy, kto u Ciebie stuknie i zechce.', button: null },
    bizMenu: { title: 'Menu jest puste', body: 'Zrób zdjęcie karty albo wpisz pierwszą pozycję.', button: 'add' },
    bizResults: { title: 'Za wcześnie na wyniki', body: 'Pojawią się po pierwszym stuknięciu.', button: null },
    bizTeam: { title: 'Na razie tylko Ty', body: 'Zaproś obsługę, żeby też mogła przyjmować kupony.', button: 'invite' },
    queue: { title: 'Kolejka pusta', body: 'Nic nie czeka na decyzję.', button: null },
    people: { title: 'Nie ma nikogo takiego', body: 'Szukaj po imieniu albo całym adresie e-mail.', button: 'clear' },
    venues: { title: 'Nie ma takiego lokalu', body: 'Zmień filtr albo dodaj lokal.', button: 'add' },
    broadcasts: { title: 'Nic jeszcze nie poszło', body: 'Pierwsza wiadomość dotrze tylko do osób ze zgodą.', button: null },
  },
  done: {
    saved: 'Zapisane', unsaved: 'Usunięte z zapisanych', changesSaved: 'Zmiany zapisane', copied: 'Skopiowane', removed: 'Usunięte',
    undone: 'Cofnięte', signedIn: 'Jesteś u siebie', signedOut: 'Do zobaczenia',
    couponReturned: 'Kupon oddany, punkty wróciły', couponUsed: 'Kupon przyjęty. Miłego!',
    bookingSent: 'Prośba wysłana. Lokal odpowie do doby', bookingConfirmed: 'Stolik jest Twój', bookingCancelled: 'Rezerwacja odwołana',
    reviewLive: 'Opinia już widoczna', reportSent: 'Mamy zgłoszenie. Sprawdzimy',
    dayPlanSaved: 'Plan zapisany', linkOff: 'Link przestał działać', crewJoined: 'Jesteście w ekipie', eveningCreated: 'Wieczór założony',
    voted: 'Głos oddany', blocked: 'Ta osoba już Cię nie znajdzie', consentOn: 'Oferty włączone', consentOff: 'Oferty wyłączone',
    accountDeleted: 'Konto usunięte', accountScheduled: 'Konto zniknie najpóźniej {date}', accountKept: 'Konto zostaje',
    offerLive: 'Oferta działa, goście ją widzą', offerPaused: 'Oferta wstrzymana', storyLive: 'Relacja działa do {time}',
    eventLive: 'Wydarzenie jest w kalendarzu', closedToday: 'Dziś zamknięte. Goście to widzą', openToday: 'Znowu otwarte',
    replyLive: 'Odpowiedź widoczna pod opinią', couponConfirmed: 'Kupon przyjęty',
    standOrdered: 'Zamówienie wysłane do TAPI', planRequested: 'Prośba wysłana do TAPI', trialStarted: 'PRO działa do {date}',
    venueSent: `Wysłane. Odpowiemy do ${CHECK_DAYS} dni`, inviteReady: 'Zaproszenie gotowe',
    approved: 'Zatwierdzone', rejected: 'Odrzucone', broadcastSent: 'Poszło do osób: {people}', broadcastScheduled: 'Wyślemy: {time}',
    venueSuspended: 'Lokal zawieszony', venueRestored: 'Lokal przywrócony',
  },
  ask: {
    cancelBooking: { title: 'Odwołać rezerwację?', body: 'Lokal dowie się od razu i odda stolik komuś innemu.', yes: 'cancelBooking', no: 'keep' },
    returnCoupon: { title: 'Oddać kupon?', body: 'Punkty wrócą od razu.', yes: 'returnCoupon', no: 'keep' },
    leaveEvening: { title: 'Wyjść z tego wieczoru?', body: 'Stracisz dostęp do czatu i zdjęć.', yes: 'leave', no: 'back' },
    blockPerson: { title: 'Zablokować tę osobę?', body: 'Zniknie z ekipy i nie zaprosi Cię ponownie. Nie powiemy jej o tym.', yes: 'block', no: 'back' },
    removeReview: { title: 'Usunąć opinię?', body: 'Zniknie razem z odpowiedzią lokalu.', yes: 'remove', no: 'keep' },
    removeDayPlan: { title: 'Usunąć ten plan?', body: 'Link, który ktoś dostał, też przestanie działać.', yes: 'remove', no: 'keep' },
    signOut: { title: 'Wylogować?', body: 'Punkty i rezerwacje poczekają na koncie.', yes: 'signOut', no: 'back' },
    deleteAccount: { title: 'Usunąć konto?', body: 'Znikną punkty, kupony, rezerwacje i ekipa. Tego nie da się cofnąć.', yes: 'deleteAccount', no: 'keepAccount' },
    deleteAccountWithVenue: { title: 'Usunąć konto z lokalem?', body: `Najpierw zamkniemy lokal. Potrwa to do ${LIMITS.deletionDays} dni, do tego czasu możesz się rozmyślić.`, yes: 'deleteAccount', no: 'keepAccount' },
    closeToday: { title: 'Zamknąć na dziś?', body: 'Goście zobaczą „Dziś zamknięte”. Przyjęte rezerwacje odwołaj osobno.', yes: 'closeToday', no: 'back' },
    removeOffer: { title: 'Usunąć ofertę?', body: 'Kupony, które goście już wzięli, zadziałają do końca.', yes: 'remove', no: 'keep' },
    cancelEvent: { title: 'Odwołać wydarzenie?', body: 'Damy znać wszystkim, którzy je zapisali.', yes: 'cancelEvent', no: 'keep' },
    removeVenue: { title: 'Usunąć lokal z TAPI?', body: 'Zniknie wizytówka, menu i oferty. Tego nie da się cofnąć.', yes: 'remove', no: 'keep' },
    replaceCode: { title: 'Wymienić kod?', body: 'Stary przestanie działać od razu. Wydrukuj i postaw nowy.', yes: 'swap', no: 'keep' },
    removeFromTeam: { title: 'Usunąć z zespołu?', body: 'Ta osoba od razu straci dostęp do lokalu.', yes: 'remove', no: 'keep' },
  },
  permissions: {
    cameraTap: { title: 'Aparat odczyta kod', body: 'Potrzebujemy go tylko do kodu QR na stojaku. Nic nie nagrywamy.', off: 'Aparat jest wyłączony. Włącz go w ustawieniach albo wpisz kod.' },
    cameraCoupon: { title: 'Aparat odczyta kupon', body: 'Potrzebujemy go tylko do kodu na telefonie gościa.', off: 'Aparat jest wyłączony. Włącz go w ustawieniach albo wpisz kod z kuponu.' },
    cameraPhoto: { title: 'Zrób zdjęcie', body: 'Aparat włączy się tylko na czas zdjęcia.', off: 'Aparat jest wyłączony. Włącz go w ustawieniach albo wybierz gotowe zdjęcie.' },
    photos: { title: 'Wybierz zdjęcia', body: 'Zobaczymy tylko te, które wskażesz.', off: 'Nie mamy dostępu do zdjęć. Włącz go w ustawieniach.' },
    locationNear: { title: 'Co jest blisko', body: 'Położenie posłuży do policzenia odległości. Nie zapisujemy go.', off: 'Lokalizacja jest wyłączona. Pokazujemy całe miasto, bez odległości.' },
    locationTap: { title: 'Jesteś na miejscu?', body: 'Sprawdzimy raz, czy telefon jest w lokalu. Nie zapisujemy, gdzie dokładnie.', off: 'Lokalizacja jest wyłączona. Stuknąć i tak możesz.' },
    locationPlan: { title: 'Skąd ruszasz?', body: 'Ułożymy trasę od Twojego miejsca. Nie zapisujemy go w planie.', off: 'Lokalizacja jest wyłączona. Trasa zacznie się od pierwszego miejsca.' },
    notifyBooking: { title: 'Damy znać o rezerwacji', body: 'Powiadomienie przyjdzie, gdy lokal odpowie, i kilka godzin przed wizytą.', off: 'Powiadomienia są wyłączone. Odpowiedź lokalu znajdziesz w skrzynce.' },
    notifyCrew: { title: 'Damy znać od ekipy', body: 'Powiadomienie przyjdzie, gdy ktoś napisze albo odsłonią się zdjęcia.', off: 'Powiadomienia są wyłączone. Wiadomości czekają w aplikacji.' },
    notifyBusiness: { title: 'Damy znać o rezerwacjach', body: 'Powiadomienie przyjdzie, gdy gość zarezerwuje, odwoła albo napisze opinię.', off: 'Powiadomienia są wyłączone. Rezerwacje bez odpowiedzi przepadają po dobie.' },
  },

  legal: {
    ad: 'Reklama',
    adWhy: 'Ten lokal płaci za wyróżnienie. Nie wpływa to na jego opinie.',
    order: 'Kolejność: jedno miejsce płatne z napisem „Reklama”, dalej otwarte teraz, zgodne z Twoimi zainteresowaniami i najbliższe.',
    reviewCheck: 'Opinię może napisać tylko ktoś, kto stuknął telefonem w stojak w tym lokalu. Sprawdzamy to automatycznie. Pokazujemy wszystkie opinie, dobre i złe. Usuwamy tylko te, które łamią regulamin.',
    reviewVisit: 'Wizyta: {date}',
    noPointsForReviews: 'Za opinie nie ma punktów, ani tu, ani w Google.',
    alcohol: 'Alkohol nie może być nagrodą, kuponem ani treścią promocji.',
    alcoholExcluded: 'Rabat nie obejmuje alkoholu.',
    lowestPrice: 'Najniższa cena z 30 dni przed obniżką: {price}',
    allergensUnknown: 'Lokal nie podał alergenów. Zapytaj obsługę.',
    allergensAsk: 'Alergeny podaje lokal. Przy silnej alergii zapytaj obsługę.',
    termsConsent: 'Akceptuję regulamin.',
    age: `Mam skończone ${LIMITS.minAge} lat.`,
    offersConsent: 'Chcę dostawać od TAPI oferty i wydarzenia lokali: w aplikacji i jako powiadomienia na telefon.',
    offersConsentNote: `Dobrowolnie. Najwyżej ${LIMITS.broadcastsPerWeek} w tygodniu, nigdy między ${LIMITS.quietFrom} a ${LIMITS.quietTo}. Dobieramy je po języku, zainteresowaniach i wizytach. Wyłączysz je w każdej chwili w zakładce Profil.`,
    location: 'Mapę odsłaniają stuknięcia, nie śledzenie. Nie zapisujemy, którędy chodzisz.',
    cardsOff: 'Płatności kartą jeszcze nie ma. Wyślij prośbę, odezwiemy się z fakturą.',
    reported: `Zgłoszenia czyta człowiek. Staramy się odpowiedzieć do ${REPORT_HOURS} godzin.`,
    appeal: 'Nie zgadzasz się z decyzją? Napisz do nas, sprawdzimy jeszcze raz.',
  },
};

/* ═════════════════════════════════════════════════════════════════ English ═══ */

const enWritten: Written = {
  worlds: {
    guest: { name: 'The city', enter: 'Back to the city' },
    biz: { name: 'My venue', enter: 'My venue' },
    admin: { name: 'TAPI desk', enter: 'TAPI desk' },
  },
  tabs: {
    guest: { city: 'Discover', map: 'Nearby', tap: 'Scan', crew: 'Friends', me: 'Profile' },
    biz: { today: 'Dashboard', bookings: 'Bookings', redeem: 'Redeem', offers: 'Offers', venue: 'Profile' },
    admin: { queue: 'Queue', venues: 'Venues', send: 'Send', people: 'People', business: 'Business' },
  },
  terms: {
    tap: 'Tap', stand: 'Stand', points: 'Points', pointsShort: 'pts', level: 'Level', streak: 'Streak', stamp: 'Stamp', fog: 'Fog',
    offer: 'Offer', coupon: 'Coupon', booking: 'Booking', event: 'Event', story: 'Story', menu: 'Menu', review: 'Review',
    saved: 'Saved', dayPlan: 'Day plan', crew: 'Crew', evening: 'Night out', inbox: 'Inbox', page: 'Page', venue: 'Venue',
    guest: 'Guest', team: 'Team', results: 'Results', plan: 'Plan', trial: 'PRO trial', invoice: 'Invoice', hours: 'Opening hours',
    language: 'Language', account: 'Account',
  },
  buttons: {
    tap: 'Tap', typeCode: 'Type the code', getCoupon: 'Get coupon', returnCoupon: 'Return coupon', book: 'Book', cancelBooking: 'Cancel booking',
    directions: 'Take me there', call: 'Call', share: 'Share', save: 'Save', unsave: 'Remove from saved',
    planDay: 'Plan a day', surprise: 'Surprise me', swap: 'Swap', findPlaces: 'Find a place', review: 'Write a review',
    report: 'Report', invite: 'Invite', join: 'Join', leave: 'Leave', vote: 'Vote', block: 'Block', unblock: 'Unblock',
    accept: 'Accept', decline: 'Decline', scanCoupon: 'Scan coupon', publish: 'Publish', pause: 'Pause', resume: 'Resume',
    closeToday: 'Close for today', openToday: 'Open again', reply: 'Reply', addOffer: 'Add an offer', cancelEvent: 'Cancel event',
    orderStand: 'Order a stand', startTrial: 'Start trial', requestPlan: 'Request a plan', seePlans: 'See plans', submitVenue: 'Send for review',
    approve: 'Approve', reject: 'Reject', undo: 'Undo', suspend: 'Suspend', restore: 'Restore', send: 'Send',
    signIn: 'Sign in', signOut: 'Sign out', sendCode: 'Send the code', next: 'Continue', done: 'Done', saveChanges: 'Save changes',
    add: 'Add', edit: 'Edit', remove: 'Delete', keep: 'Keep it', show: 'Show', copy: 'Copy', clear: 'Clear', close: 'Close',
    back: 'Back', retry: 'Try again', refresh: 'Refresh', openSettings: 'Open settings', readTerms: 'Read the terms',
    writeToUs: 'Write to us', deleteAccount: 'Delete account', keepAccount: 'Keep account',
  },
  hold: { getCoupon: 'Hold to get it', confirmCoupon: 'Hold to redeem', send: 'Hold to send', deleteAccount: 'Hold to delete' },

  claim: { active: 'Valid now', used: 'Used', expired: 'Expired', cancelled: 'Returned' },
  booking: {
    pending: 'Waiting for an answer', confirmed: 'Confirmed', declined: 'No room', cancelled: 'Cancelled', expired: 'No answer',
    arrived: 'Visited', no_show: 'Missed',
  },
  bizBooking: {
    pending: 'To answer', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled', expired: 'Not answered',
    arrived: 'Arrived', no_show: 'No-show',
  },
  venue: {
    draft: { title: 'Draft', body: 'Only you can see it. Fill it in and send it for review.' },
    pending: { title: 'In review', body: `We answer within ${CHECK_DAYS} days. Until then only your team can see the page.` },
    verified: { title: 'On the map', body: 'Guests can see your page.' },
    rejected: { title: 'Needs a fix', body: 'The reason is below. Correct it and send it again.' },
    suspended: { title: 'Suspended', body: 'Guests cannot see it. The reason is below, and you can appeal.' },
    hidden: { title: 'Hidden', body: 'Guests cannot see it. Bring it back whenever you like.' },
  },
  offer: { draft: 'Draft', scheduled: 'Scheduled', live: 'Live', paused: 'Paused', sold_out: 'All gone', ended: 'Ended' },
  standOrder: { requested: 'Sent to TAPI', accepted: 'Being made', shipped: 'On its way', delivered: 'Delivered', cancelled: 'Cancelled' },
  broadcast: { scheduled: 'Scheduled', sending: 'Sending', sent: 'Sent', cancelled: 'Cancelled' },
  slot: { free: 'Free', few: 'Last seats', full: 'Full' },
  role: { owner: 'Owner', staff: 'Staff', admin: 'TAPI admin' },
  plan: {
    base: { name: 'BASE', line: 'Your page and one offer. 0 zł, for as long as you like.' },
    pro: { name: 'PRO', line: 'Bookings without commission, stories, events and full results.' },
    vip: { name: 'VIP', line: 'All of PRO, plus a highlighted spot in the city, marked “Ad”.' },
  },
  pace: { slow: 'Slow', normal: 'Steady', fast: 'Fast' },
  ledger: {
    visit: 'Visit', first_visit: 'First visit', streak: 'Weekly streak', claim: 'Coupon', refund: 'Coupon refund', adjust: 'Changed by TAPI',
  },
  notifyTopic: { bookings: 'Bookings', points: 'Points and coupons', social: 'Crew and reviews', follows: 'Places you follow', discover: 'New things you might like', news: 'News from TAPI', offers: 'Venue offers' },
  offerWhy: {
    sign_in: 'You need an account', points: 'Not enough points', tap: 'Tap in this venue first', used: 'You have had this one',
    window: 'Not at this hour', closed: 'The venue is closed', sold_out: 'All gone', other_active: 'You already have a coupon open',
    day_limit: 'No more coupons today', first_only: 'First visit only', visits: 'Not this visit yet',
  },
  redeem: {
    yes: 'YES',
    no: 'NO',
    why: {
      unknown: 'We do not know this code', expired: 'This coupon has expired', used: 'This coupon has been used',
      cancelled: 'The guest returned this coupon', other_venue: 'This coupon is for another venue', not_now: 'Not at this hour',
    },
  },
  stopWhy: {
    mood: 'Fits the mood', interest: 'Your kind of thing', near: 'On the way', budget: 'Within budget', offer: 'Has an offer', event: 'Something is on',
  },
  stopWarning: { closed: 'Closed at that hour', late: 'Runs past the end of the day' },
  hint: {
    finish_card: { title: 'Finish your page', body: 'A few things guests look for first are still missing.', button: 'edit' },
    add_hours: { title: 'Add opening hours', body: 'Without them guests see “Hours unknown”.', button: 'add' },
    add_photo: { title: 'Add a photo', body: 'One good picture of the room is enough to start.', button: 'add' },
    add_menu: { title: 'Add your menu', body: 'Take a photo of it and we will read the rest.', button: 'add' },
    add_offer: { title: 'Add your first offer', body: 'A coffee or a dessert for points: a reason to come back.', button: 'addOffer' },
    order_stand: { title: 'Put a stand on the counter', body: 'No stand, no taps. A printed QR code will do for a start.', button: 'orderStand' },
    waiting_for_tapi: { title: 'Now it is our turn', body: `We are checking your venue. You will hear from us within ${CHECK_DAYS} days.`, button: 'show' },
    answer_bookings: { title: 'Bookings waiting: {count}', body: 'Unanswered ones run out after a day.', button: 'show' },
    answer_reviews: { title: 'Reviews to answer: {count}', body: 'Two sentences from you will do.', button: 'reply' },
    offer_ending: { title: 'Offer ends: {time}', body: 'Extend it or add a new one.', button: 'show' },
    trial_ending: { title: 'PRO trial runs until {date}', body: 'After that the venue stays on BASE for 0 zł.', button: 'seePlans' },
    plan_ending: { title: 'Your plan runs until {date}', body: 'Want to keep it? Ask for an invoice.', button: 'requestPlan' },
    quiet: { title: 'Days without a tap: {days}', body: 'Is the stand where guests pay?', button: 'show' },
  },

  beside: { about: 'approx.', free: 'Free', freeEntry: 'Free entry', straightLine: 'in a straight line' },
  state: {
    loading: 'Loading',
    slow: 'Hang on, the connection is slow',
    offlineOld: 'No connection. This is the last we have.',
    demo: 'Demo',
  },

  errors: {
    not_signed_in: { title: 'This needs an account', body: 'An e-mail and 6 digits will do. You will come right back here.', button: 'signIn' },
    not_allowed: {
      terms: { title: 'First, the terms', body: 'Accept the current terms and carry on where you were.', button: 'readTerms' },
      blocked: { title: 'This account is blocked', body: 'The reason is under Me. Do you disagree? Write to us.', button: 'writeToUs' },
      role: { title: 'This account cannot do that', body: 'Ask the owner of the venue to give you access.', button: 'back' },
      too_far: { title: 'Too far from the venue', body: 'Points are for being there. Walk up to the stand and tap again.', button: 'retry' },
      needs_tap: { title: 'Visit first', body: 'Tap the stand in this venue, then come back here.', button: 'directions' },
      own_venue: { title: 'This one is yours', body: 'You cannot review a place you work in.', button: 'back' },
      plan: { title: 'Your plan does not include this', body: 'See what the next one gives you. Nothing switches on by itself.', button: 'seePlans' },
      off: { title: 'This is switched off for now', body: 'Look in again later.', button: 'back' },
      state: { title: 'This can no longer be changed', body: 'Something moved in the meantime. Refresh to see where it stands.', button: 'refresh' },
      audience: { title: 'This offer is for another visit', body: 'It is for a first visit, or only from a later one. See the others in this venue.', button: 'show' },
      age: { title: 'TAPI starts at 16', body: 'Come back when you turn 16. The city will wait.', button: 'close' },
    },
    not_found: { title: 'It is not here', body: 'It may be gone, or the code has a typo. Check it and try again.', button: 'back' },
    invalid: { title: 'Check the marked fields', body: 'Everything else stays as it was.', button: 'edit' },
    limit: {
      taps: { title: 'That is it for today', body: 'We count this many places a day: {max}. Next points: {time}.', bare: 'We count this many places a day: {max}. Come back tomorrow.', button: 'close' },
      claims: { title: 'No more coupons today', body: 'Coupons a day: {max}. Next one: {time}.', bare: 'Coupons a day: {max}. Come back tomorrow.', button: 'close' },
      offer_per_guest: { title: 'You have had this one', body: 'Times per person: {max}. See what else this venue has.', button: 'show' },
      bookings: { title: 'Enough bookings for now', body: 'You can hold: {max}. Cancel one and book this.', button: 'show' },
      code_attempts: { title: 'Too many wrong codes', body: 'Take a breath. Next try: {time}.', bare: 'Wait a moment and try again.', button: 'close' },
      messages: { title: 'Slow down, the crew cannot keep up', body: 'Wait a moment and send it again.', button: 'retry' },
      photos: { title: 'No room for more photos', body: 'It holds: {max}. Delete one and add this.', bare: 'That is a lot of photos for one day. Try again tomorrow.', button: 'edit' },
      offers: { title: 'That is all the offers in your plan', body: 'Live at once: {max}. Pause one or change your plan.', button: 'seePlans' },
      events: { title: 'That is all the events in your plan', body: 'Coming up at once: {max}. Cancel one or change your plan.', button: 'seePlans' },
      stories: { title: 'That is all the stories in your plan', body: 'Live at once: {max}. Delete one or change your plan.', button: 'seePlans' },
      team: { title: 'The team is full', body: 'People in this plan: {max}. Open invitations count too.', button: 'seePlans' },
      venues: { title: 'You cannot add more venues', body: 'Venues per account: {max}. Running a chain? Write to us.', button: 'writeToUs' },
      menu_items: { title: 'The menu is full', body: 'It holds this many items: {max}. Delete something you no longer serve.', button: 'edit' },
      rooms: { title: 'That is a lot of nights out', body: 'You can be in this many: {max}. Leave one first.', button: 'show' },
      members: { title: 'This night out is full', body: 'People at most: {max}. Start another one.', button: 'back' },
      friends: { title: 'Your crew is full', body: 'People at most: {max}. Make some room.', button: 'show' },
      plans: { title: 'No room for more plans', body: 'It holds: {max}. Delete an old one and save this.', button: 'show' },
      reports: { title: 'A lot of reports for one day', body: 'We take this many a day: {max}. Urgent? Write to us.', button: 'writeToUs' },
      exports: { title: 'You have had your file today', body: 'Files a day: {max}. Next one: {time}.', bare: 'Files a day: {max}. Come back tomorrow.', button: 'close' },
      broadcasts: { title: 'Enough messages this week', body: 'Allowed in 7 days: {max}. Next one: {time}.', bare: 'Allowed in 7 days: {max}. Schedule it for later.', button: 'close' },
      films: { title: 'No more films today', body: 'You can send this many a day: {max}. A photo goes at once.', button: 'edit' },
      menu_scans: { title: 'No more scans today', body: 'Photos we read a day: {max}. Type in the rest.', button: 'edit' },
      requests: { title: 'The last one is still open', body: 'We take this many at once: {max}. Wait for it or write to us.', button: 'writeToUs' },
      talks: { title: 'That is a lot of chats', body: 'It holds: {max}. Free up one spot first.', button: 'show' },
      follows: { title: 'You follow a lot of places', body: 'It holds: {max}. Free up one spot first.', button: 'show' },
      recommended: { title: 'Your list is full', body: 'You can recommend this many places: {max}. Take one off to add another.', button: 'close' },
      lookups: { title: 'That is a lot of searching', body: 'You can check the next nickname: {time}.', bare: 'Wait a moment and try again.', button: 'close' },
      friend_asks: { title: 'A lot of requests at once', body: 'This many can wait: {max}. Take one back or give it time.', button: 'show' },
      wishes: { title: 'We already have a few from you', body: 'The limit is {max}. Remove one if the new one matters more.', button: 'edit' },
      moments: { title: 'That is all the stories for today', body: 'In 24 hours you can add: {max}. The next one: {time}.', bare: 'In 24 hours you can add: {max}. Come back tomorrow.', button: 'close' },
      capsules: { title: 'That is a lot of capsules', body: 'You can keep this many closed: {max}. Wait until one opens.', button: 'show' },
      capsule_things: { title: 'No more will fit', body: 'One person can put in up to: {max}. Leave some room for the others.', button: 'close' },
      groups: { title: 'That is a lot of open groups', body: 'You can lead at once: {max}. Close one to open another.', button: 'show' },
      group_asks: { title: 'A lot of requests at once', body: 'This many can wait: {max}. Take one back or wait for an answer.', button: 'show' },
      collections: { title: 'This one is full', body: 'The limit is {max}. Make some room first.', button: 'edit' },
    },
    too_soon: { title: 'You have the points from here', body: 'Each place counts once a day. Next points: {time}.', button: 'close' },
    expired: { title: 'Time is up', body: 'It was valid until: {time}. Get a new one and try again.', bare: 'It is no longer valid. Get a new one and try again.', button: 'back' },
    already_used: { title: 'Already used', body: 'When: {time}. A code works once.', bare: 'A code works once.', button: 'back' },
    no_points: { title: 'Points still missing: {missing}', body: 'You have {have}, it takes {need}. Tap in another place.', button: 'findPlaces' },
    alcohol: { title: 'No alcohol, please', body: 'Take out: {words}. TAPI does not promote it, beer and 0% versions included.', button: 'edit' },
    closed: { title: 'Closed right now', body: 'Opens: {time}. Pick another time.', bare: 'Check the hours on the page and pick another time.', button: 'back' },
    full: { title: 'Not enough left', body: 'Left: {left}. Take fewer or pick another time.', bare: 'Somebody was faster. Pick something else.', button: 'back' },
    conflict: {
      duplicate_venue: { title: 'This venue is already on TAPI', body: 'See if it is the one. If it is yours, ask for access.', button: 'show' },
      already_claimed: { title: 'Someone already runs this venue', body: 'Ask them for an invitation to the team, or write to us.', button: 'writeToUs' },
      already_open: { title: 'There is one open already', body: 'Finish or cancel that one first.', button: 'show' },
      last_one: { title: 'Somebody has to stay', body: 'Hand this role to someone else first.', button: 'back' },
      trial_used: { title: 'The trial has been used', body: 'One per venue. BASE keeps running for 0 zł, and you can request PRO.', button: 'requestPlan' },
      already_member: { title: 'You are already in', body: 'This invitation is for someone else. Pass it on.', button: 'back' },
      too_late: { title: 'Too late to undo', body: 'The message has gone out. You can make a new decision.', button: 'refresh' },
      changed: { title: 'Someone has just changed this', body: 'Refresh and make your change again.', button: 'refresh' },
      taken: { title: 'Taken', body: 'Somebody already uses this. Try another one.', button: 'edit' },
    },
    offline: { title: 'No connection', body: 'Check your Wi-Fi or mobile data and try again.', button: 'retry' },
    server: { title: 'Something broke on our side', body: 'Try again in a moment. If it comes back, give us this number: {ref}.', bare: 'It is our fault, not yours. Try again in a moment.', button: 'retry' },
  },
  fields: {
    required: 'We need this', too_short: 'A little too short', too_long: 'Too long, trim it', too_small: 'Too little', too_big: 'Too much',
    format: 'This does not look right', in_past: 'That time has passed', too_far_ahead: 'Too far ahead', unknown: 'We do not know this one',
  },
  empty: {
    search: { title: 'Nothing like that here', body: 'Check the spelling or drop a filter.', button: 'clear' },
    nothingOpen: { title: 'Everything is closed now', body: 'See what opens in the morning.', button: 'show' },
    saved: { title: 'Nothing here yet', body: 'Save places as you go. They will wait here.', button: 'findPlaces' },
    offers: { title: 'No offers today', body: 'Your points do not expire. Look in tomorrow.', button: null },
    coupons: { title: 'Your coupons will live here', body: 'Swap points for a coffee or a dessert.', button: 'show' },
    bookings: { title: 'No bookings', body: 'Find a place and pick a time.', button: 'findPlaces' },
    events: { title: 'Nothing on that day', body: 'Pick another day or the whole week.', button: 'clear' },
    visits: { title: 'Your first stamp is out there', body: 'Tap your phone on the stand in any TAPI venue.', button: 'tap' },
    points: { title: 'Zero, but not for long', body: 'The first tap in a new place gives the most.', button: 'tap' },
    dayPlans: { title: 'A day without a plan', body: 'Pick a mood and a time. We build the route from places that are open.', button: 'planDay' },
    crew: { title: 'A crew needs people', body: 'Send a link. Friends join in one tap.', button: 'invite' },
    evenings: { title: 'No plans for tonight', body: 'Start a night out and vote on where to go.', button: 'add' },
    chat: { title: 'Quiet in here', body: 'Make the first suggestion.', button: null },
    photos: { title: 'No photos yet', body: 'Add them as you go. They unlock the next day at {time}.', button: 'add' },
    reviews: { title: 'No reviews yet', body: 'Anyone who taps in this venue can write the first one.', button: null },
    inbox: { title: 'All read', body: 'We will let you know when something happens.', button: null },
    bizToday: { title: 'A quiet start', body: 'You will see the first tap here right away.', button: null },
    bizBookings: { title: 'Nothing in the book', body: 'Someone on the phone? Add the booking by hand.', button: 'add' },
    bizOffers: { title: 'No offers yet', body: 'Start small: a coffee, a dessert, a starter.', button: 'addOffer' },
    bizReviews: { title: 'No reviews yet', body: 'Any guest who taps at your place can write one.', button: null },
    bizMenu: { title: 'The menu is empty', body: 'Take a photo of it or type in the first item.', button: 'add' },
    bizResults: { title: 'Too early for results', body: 'They start with the first tap.', button: null },
    bizTeam: { title: 'Just you so far', body: 'Invite your staff so they can redeem coupons too.', button: 'invite' },
    queue: { title: 'The queue is empty', body: 'Nothing is waiting for a decision.', button: null },
    people: { title: 'Nobody like that', body: 'Search by first name or by the whole e-mail address.', button: 'clear' },
    venues: { title: 'No such venue', body: 'Change the filter or add the venue.', button: 'add' },
    broadcasts: { title: 'Nothing sent yet', body: 'Messages only reach people who said yes to them.', button: null },
  },
  done: {
    saved: 'Saved', unsaved: 'Removed from saved', changesSaved: 'Changes saved', copied: 'Copied', removed: 'Deleted',
    undone: 'Undone', signedIn: 'You are in', signedOut: 'See you around',
    couponReturned: 'Coupon returned, points are back', couponUsed: 'Coupon redeemed. Enjoy!',
    bookingSent: 'Request sent. Answer within a day', bookingConfirmed: 'The table is yours', bookingCancelled: 'Booking cancelled',
    reviewLive: 'Your review is up', reportSent: 'We have your report', dayPlanSaved: 'Plan saved', linkOff: 'The link no longer works',
    crewJoined: 'You are in the same crew', eveningCreated: 'Night out created', voted: 'Vote counted',
    blocked: 'They can no longer reach you', consentOn: 'Offers are on', consentOff: 'Offers are off',
    accountDeleted: 'Account deleted', accountScheduled: 'Account gone by {date} at the latest', accountKept: 'Your account stays',
    offerLive: 'Offer live, guests can see it', offerPaused: 'Offer paused', storyLive: 'Story live until {time}',
    eventLive: 'The event is in the calendar', closedToday: 'Closed today. Guests can see it', openToday: 'Open again',
    replyLive: 'Your reply is under the review', couponConfirmed: 'Coupon redeemed',
    standOrdered: 'Order sent to TAPI', planRequested: 'Request sent to TAPI', trialStarted: 'PRO runs until {date}',
    venueSent: `Sent. You will hear within ${CHECK_DAYS} days`, inviteReady: 'Invitation ready',
    approved: 'Approved', rejected: 'Rejected', broadcastSent: 'Sent to this many people: {people}', broadcastScheduled: 'Goes out: {time}',
    venueSuspended: 'Venue suspended', venueRestored: 'Venue restored',
  },
  ask: {
    cancelBooking: { title: 'Cancel this booking?', body: 'The venue will know right away and give the table to someone else.', yes: 'cancelBooking', no: 'keep' },
    returnCoupon: { title: 'Return this coupon?', body: 'Your points come back right away.', yes: 'returnCoupon', no: 'keep' },
    leaveEvening: { title: 'Leave this night out?', body: 'You will lose access to the chat and the photos.', yes: 'leave', no: 'back' },
    blockPerson: { title: 'Block this person?', body: 'They leave your crew and cannot invite you again. We will not tell them.', yes: 'block', no: 'back' },
    removeReview: { title: 'Delete your review?', body: 'The venue’s reply goes with it.', yes: 'remove', no: 'keep' },
    removeDayPlan: { title: 'Delete this plan?', body: 'The link you sent will stop working too.', yes: 'remove', no: 'keep' },
    signOut: { title: 'Sign out?', body: 'Your points and bookings stay on the account.', yes: 'signOut', no: 'back' },
    deleteAccount: { title: 'Delete your account?', body: 'Points, coupons, bookings and your crew will be gone. This cannot be undone.', yes: 'deleteAccount', no: 'keepAccount' },
    deleteAccountWithVenue: { title: 'Delete the account and the venue?', body: `We close the venue first. It takes up to ${LIMITS.deletionDays} days, and you can change your mind until then.`, yes: 'deleteAccount', no: 'keepAccount' },
    closeToday: { title: 'Close for today?', body: 'Guests will see “Closed today”. Cancel the confirmed bookings separately.', yes: 'closeToday', no: 'back' },
    removeOffer: { title: 'Delete this offer?', body: 'Coupons guests already hold will work until they run out.', yes: 'remove', no: 'keep' },
    cancelEvent: { title: 'Cancel this event?', body: 'We will tell everyone who saved it.', yes: 'cancelEvent', no: 'keep' },
    removeVenue: { title: 'Delete this venue from TAPI?', body: 'The page, the menu and the offers will be gone. This cannot be undone.', yes: 'remove', no: 'keep' },
    replaceCode: { title: 'Replace the code?', body: 'The old one stops working at once. Print the new one and put it up.', yes: 'swap', no: 'keep' },
    removeFromTeam: { title: 'Remove from the team?', body: 'This person loses access to the venue at once.', yes: 'remove', no: 'keep' },
  },
  permissions: {
    cameraTap: { title: 'The camera reads the code', body: 'We only need it for the QR code on the stand. Nothing is recorded.', off: 'The camera is off. Turn it on in settings or type the code.' },
    cameraCoupon: { title: 'The camera reads the coupon', body: 'We only need it for the code on the guest’s phone.', off: 'The camera is off. Turn it on in settings or type the code from the coupon.' },
    cameraPhoto: { title: 'Take a photo', body: 'The camera is on only while you take the picture.', off: 'The camera is off. Turn it on in settings or pick a photo you already have.' },
    photos: { title: 'Pick your photos', body: 'We only see the ones you choose.', off: 'We have no access to your photos. Turn it on in settings.' },
    locationNear: { title: 'What is close', body: 'Your location is used to work out distances. We do not store it.', off: 'Location is off. We show the whole city, without distances.' },
    locationTap: { title: 'Are you there?', body: 'We check once that the phone is in the venue. We do not store where exactly.', off: 'Location is off. You can still tap.' },
    locationPlan: { title: 'Where do you start?', body: 'We build the route from where you are. It is not saved in the plan.', off: 'Location is off. The route starts at the first place.' },
    notifyBooking: { title: 'News about your booking', body: 'You will hear when the venue answers, and a few hours before your visit.', off: 'Notifications are off. The answer will be in your inbox.' },
    notifyCrew: { title: 'News from your crew', body: 'You will hear when someone writes or when the photos unlock.', off: 'Notifications are off. Messages wait in the app.' },
    notifyBusiness: { title: 'News about bookings', body: 'You will hear when a guest books, cancels or writes a review.', off: 'Notifications are off. Unanswered bookings run out after a day.' },
  },

  legal: {
    ad: 'Ad',
    adWhy: 'This venue pays to be highlighted. It has no effect on its reviews.',
    order: 'Order: one paid place marked “Ad”, then places open now, matching your interests and closest to you.',
    reviewCheck: 'Only someone who tapped their phone on the stand in this venue can write a review. We check it automatically. We show every review, good or bad, and remove only those that break the terms.',
    reviewVisit: 'Visited: {date}',
    noPointsForReviews: 'There are no points for reviews, here or on Google.',
    alcohol: 'Alcohol cannot be a reward, a coupon or part of a promotion.',
    alcoholExcluded: 'Discount excluding alcohol.',
    lowestPrice: 'Lowest price in the 30 days before the reduction: {price}',
    allergensUnknown: 'The venue has not listed allergens. Ask the staff.',
    allergensAsk: 'Allergens are given by the venue. If your allergy is severe, ask the staff.',
    termsConsent: 'I accept the terms.',
    age: `I am ${LIMITS.minAge} or older.`,
    offersConsent: 'I want TAPI to send me offers and events from venues: in the app and as notifications on my phone.',
    offersConsentNote: `Your choice. At most ${LIMITS.broadcastsPerWeek} a week, never between ${LIMITS.quietFrom} and ${LIMITS.quietTo}. We pick them by language, interests and visits. Turn them off any time under Profile.`,
    location: 'Taps clear the map, not tracking. We do not store where you walk.',
    cardsOff: 'Card payments are not available yet. Send a request and we will come back with an invoice.',
    reported: `A person reads every report. We aim to answer within ${REPORT_HOURS} hours.`,
    appeal: 'Do you disagree with the decision? Write to us and we will look again.',
  },
};

/* ════════════════════════════════════════════════════════════════ italiano ═══ */

const itWritten: Written = {
  worlds: {
    guest: { name: 'La città', enter: 'Torna in città' },
    biz: { name: 'Il mio locale', enter: 'Il mio locale' },
    admin: { name: 'Pannello TAPI', enter: 'Pannello TAPI' },
  },
  tabs: {
    guest: { city: 'Scopri', map: 'Vicino', tap: 'Scansiona', crew: 'Amici', me: 'Profilo' },
    biz: { today: 'Pannello', bookings: 'Prenotazioni', redeem: 'Convalida', offers: 'Offerte', venue: 'Profilo' },
    admin: { queue: 'Coda', venues: 'Locali', send: 'Invia', people: 'Persone', business: 'Business' },
  },
  terms: {
    tap: 'Tocco', stand: 'Espositore', points: 'Punti', pointsShort: 'punti', level: 'Livello', streak: 'Serie', stamp: 'Timbro', fog: 'Nebbia',
    offer: 'Offerta', coupon: 'Coupon', booking: 'Prenotazione', event: 'Evento', story: 'Storia', menu: 'Menù', review: 'Recensione',
    saved: 'Salvati', dayPlan: 'Itinerario', crew: 'Squadra', evening: 'Serata', inbox: 'Notifiche', page: 'Scheda', venue: 'Locale',
    guest: 'Ospite', team: 'Team', results: 'Risultati', plan: 'Piano', trial: 'Prova PRO', invoice: 'Fattura', hours: 'Orari',
    language: 'Lingua', account: 'Account',
  },
  buttons: {
    tap: 'Tocca', typeCode: 'Scrivi il codice', getCoupon: 'Prendi il coupon', returnCoupon: 'Restituisci', book: 'Prenota', cancelBooking: 'Disdici',
    directions: 'Portami lì', call: 'Chiama', share: 'Condividi', save: 'Salva', unsave: 'Togli dai salvati',
    planDay: 'Crea un itinerario', surprise: 'Scegli tu', swap: 'Cambia', findPlaces: 'Trova un locale', review: 'Scrivi una recensione',
    report: 'Segnala', invite: 'Invita', join: 'Unisciti', leave: 'Lascia', vote: 'Vota', block: 'Blocca', unblock: 'Sblocca',
    accept: 'Accetta', decline: 'Rifiuta', scanCoupon: 'Scansiona', publish: 'Pubblica', pause: 'Sospendi', resume: 'Riprendi',
    closeToday: 'Chiudi per oggi', openToday: 'Riapri', reply: 'Rispondi', addOffer: 'Aggiungi offerta', cancelEvent: 'Annulla evento',
    orderStand: 'Ordina l’espositore', startTrial: 'Inizia la prova', requestPlan: 'Richiedi un piano', seePlans: 'Vedi i piani', submitVenue: 'Invia per la verifica',
    approve: 'Approva', reject: 'Respingi', undo: 'Torna indietro', suspend: 'Sospendi', restore: 'Riattiva', send: 'Invia',
    signIn: 'Accedi', signOut: 'Esci', sendCode: 'Invia il codice', next: 'Continua', done: 'Fatto', saveChanges: 'Salva modifiche',
    add: 'Aggiungi', edit: 'Modifica', remove: 'Elimina', keep: 'Lascia così', show: 'Mostra', copy: 'Copia', clear: 'Azzera', close: 'Chiudi',
    back: 'Indietro', retry: 'Riprova', refresh: 'Aggiorna', openSettings: 'Apri impostazioni', readTerms: 'Leggi i termini',
    writeToUs: 'Scrivici', deleteAccount: 'Elimina account', keepAccount: 'Tieni l’account',
  },
  hold: {
    getCoupon: 'Tieni premuto per prenderlo',
    confirmCoupon: 'Tieni premuto e convalida',
    send: 'Tieni premuto per inviare',
    deleteAccount: 'Tieni premuto per eliminare',
  },

  claim: { active: 'Valido ora', used: 'Usato', expired: 'Scaduto', cancelled: 'Restituito' },
  booking: {
    pending: 'In attesa di risposta', confirmed: 'Confermata', declined: 'Niente posto', cancelled: 'Disdetta', expired: 'Senza risposta',
    arrived: 'Conclusa', no_show: 'Non utilizzata',
  },
  bizBooking: {
    pending: 'Da confermare', confirmed: 'Confermata', declined: 'Rifiutata', cancelled: 'Disdetta', expired: 'Senza risposta',
    arrived: 'Arrivati', no_show: 'Non venuti',
  },
  venue: {
    draft: { title: 'Bozza', body: 'La vedi solo tu. Completala e inviala per la verifica.' },
    pending: { title: 'In verifica', body: `Rispondiamo entro ${CHECK_DAYS} giorni. Fino ad allora la scheda la vede solo il tuo team.` },
    verified: { title: 'Sulla mappa', body: 'Gli ospiti vedono la scheda.' },
    rejected: { title: 'Da correggere', body: 'Il motivo è qui sotto. Correggi e invia di nuovo.' },
    suspended: { title: 'Sospesa', body: 'Gli ospiti non la vedono. Il motivo è qui sotto, puoi fare ricorso.' },
    hidden: { title: 'Nascosta', body: 'Gli ospiti non la vedono. Puoi mostrarla quando vuoi.' },
  },
  offer: { draft: 'Bozza', scheduled: 'Programmata', live: 'Attiva', paused: 'In pausa', sold_out: 'Esaurita', ended: 'Finita' },
  standOrder: { requested: 'Inviato a TAPI', accepted: 'In preparazione', shipped: 'In viaggio', delivered: 'Consegnato', cancelled: 'Annullato' },
  broadcast: { scheduled: 'Programmato', sending: 'In invio', sent: 'Inviato', cancelled: 'Annullato' },
  slot: { free: 'Libero', few: 'Ultimi posti', full: 'Pieno' },
  role: { owner: 'Titolare', staff: 'Staff', admin: 'Admin TAPI' },
  plan: {
    base: { name: 'BASE', line: 'La scheda e un’offerta. A 0 zł, senza scadenza.' },
    pro: { name: 'PRO', line: 'Prenotazioni senza commissioni, storie, eventi e risultati completi.' },
    vip: { name: 'VIP', line: 'Tutto PRO, più la visibilità in città, con la scritta «Pubblicità».' },
  },
  pace: { slow: 'Con calma', normal: 'Normale', fast: 'Veloce' },
  ledger: {
    visit: 'Visita', first_visit: 'Prima visita', streak: 'Serie settimanale', claim: 'Coupon', refund: 'Rimborso coupon', adjust: 'Modifica di TAPI',
  },
  notifyTopic: { bookings: 'Prenotazioni', points: 'Punti e coupon', social: 'Squadra e recensioni', follows: 'Locali che segui', discover: 'Novità che fanno per te', news: 'Novità di TAPI', offers: 'Offerte dei locali' },
  offerWhy: {
    sign_in: 'Serve un account', points: 'Mancano punti', tap: 'Prima un tocco in questo locale', used: 'Questa l’hai già presa',
    window: 'Non a quest’ora', closed: 'Il locale è chiuso', sold_out: 'Esaurita', other_active: 'Hai già un coupon aperto',
    day_limit: 'Per oggi basta coupon', first_only: 'Solo alla prima visita', visits: 'Non ancora a questa visita',
  },
  redeem: {
    yes: 'SÌ',
    no: 'NO',
    why: {
      unknown: 'Codice sconosciuto', expired: 'Coupon scaduto', used: 'Coupon già usato', cancelled: 'Coupon restituito dall’ospite',
      other_venue: 'Coupon di un altro locale', not_now: 'Non a quest’ora',
    },
  },
  stopWhy: {
    mood: 'Giusta atmosfera', interest: 'Fa per te', near: 'È di strada', budget: 'Rientra nel budget', offer: 'C’è un’offerta', event: 'Succede qualcosa',
  },
  stopWarning: { closed: 'A quell’ora è chiuso', late: 'Non rientra nella giornata' },
  hint: {
    finish_card: { title: 'Completa la scheda', body: 'Mancano alcune cose che gli ospiti cercano per prime.', button: 'edit' },
    add_hours: { title: 'Aggiungi gli orari', body: 'Senza, gli ospiti leggono «Orari sconosciuti».', button: 'add' },
    add_photo: { title: 'Aggiungi una foto', body: 'Per iniziare basta una bella foto della sala.', button: 'add' },
    add_menu: { title: 'Aggiungi il menù', body: 'Fotografa la carta, al resto pensiamo noi.', button: 'add' },
    add_offer: { title: 'Aggiungi la prima offerta', body: 'Un caffè o un dolce in cambio di punti: un motivo per tornare.', button: 'addOffer' },
    order_stand: { title: 'Metti l’espositore', body: 'Senza, niente tocchi. Per cominciare basta un codice QR stampato.', button: 'orderStand' },
    waiting_for_tapi: { title: 'Ora tocca a noi', body: `Stiamo verificando il locale. Ti rispondiamo entro ${CHECK_DAYS} giorni.`, button: 'show' },
    answer_bookings: { title: 'Prenotazioni in attesa: {count}', body: 'Senza risposta scadono dopo un giorno.', button: 'show' },
    answer_reviews: { title: 'Recensioni senza risposta: {count}', body: 'Bastano due frasi.', button: 'reply' },
    offer_ending: { title: 'L’offerta finisce: {time}', body: 'Prolungala o aggiungine una nuova.', button: 'show' },
    trial_ending: { title: 'Prova PRO fino al {date}', body: 'Poi il locale resta su BASE, a 0 zł.', button: 'seePlans' },
    plan_ending: { title: 'Piano attivo fino al {date}', body: 'Vuoi continuare? Chiedi la fattura.', button: 'requestPlan' },
    quiet: { title: 'Giorni senza tocchi: {days}', body: 'L’espositore è dove gli ospiti pagano?', button: 'show' },
  },

  beside: { about: 'circa', free: 'Gratis', freeEntry: 'Ingresso libero', straightLine: 'in linea d’aria' },
  state: {
    loading: 'Carico',
    slow: 'Un attimo, la rete è lenta',
    offlineOld: 'Sei offline. Ecco gli ultimi dati.',
    demo: 'Demo',
  },

  errors: {
    not_signed_in: { title: 'Qui serve un account', body: 'Bastano un’e-mail e 6 cifre. Poi torni esattamente qui.', button: 'signIn' },
    not_allowed: {
      terms: { title: 'Prima i termini d’uso', body: 'Accetta la versione attuale e riprendi da dove eri.', button: 'readTerms' },
      blocked: { title: 'Questo account è bloccato', body: 'Il motivo è nel Profilo. Non sei d’accordo? Scrivici.', button: 'writeToUs' },
      role: { title: 'Questo account non può farlo', body: 'Chiedi l’accesso al titolare del locale.', button: 'back' },
      too_far: { title: 'Troppo lontano dal locale', body: 'I punti sono per chi c’è davvero. Avvicinati all’espositore e tocca di nuovo.', button: 'retry' },
      needs_tap: { title: 'Prima la visita', body: 'Tocca l’espositore in questo locale, poi torna qui.', button: 'directions' },
      own_venue: { title: 'Questo locale è tuo', body: 'Non puoi recensire il posto in cui lavori.', button: 'back' },
      plan: { title: 'Il tuo piano non lo prevede', body: 'Guarda cosa offre quello superiore. Niente si attiva da solo.', button: 'seePlans' },
      off: { title: 'Per ora è disattivato', body: 'Ripassa più tardi.', button: 'back' },
      state: { title: 'Non si può più modificare', body: 'Nel frattempo è cambiato qualcosa. Aggiorna per vedere com’è ora.', button: 'refresh' },
      audience: { title: 'Questa offerta è per un’altra visita', body: 'Vale alla prima visita oppure solo da una certa visita in poi. Guarda le altre del locale.', button: 'show' },
      age: { title: 'TAPI è dai 16 anni', body: 'Torna quando ne avrai 16. La città ti aspetta.', button: 'close' },
    },
    not_found: { title: 'Qui non c’è', body: 'Forse non esiste più o c’è un errore nel codice. Controlla e riprova.', button: 'back' },
    invalid: { title: 'Correggi i campi segnati', body: 'Il resto rimane com’era.', button: 'edit' },
    limit: {
      taps: { title: 'Per oggi basta così', body: 'Locali che contano in un giorno: {max}. Prossimi punti: {time}.', bare: 'Locali che contano in un giorno: {max}. Torna domani.', button: 'close' },
      claims: { title: 'Per oggi basta coupon', body: 'Coupon al giorno: {max}. Il prossimo: {time}.', bare: 'Coupon al giorno: {max}. Torna domani.', button: 'close' },
      offer_per_guest: { title: 'Questa l’hai già presa', body: 'Volte a persona: {max}. Guarda le altre di questo locale.', button: 'show' },
      bookings: { title: 'Troppe prenotazioni insieme', body: 'Puoi averne: {max}. Disdici una e prenota questa.', button: 'show' },
      code_attempts: { title: 'Troppi codici sbagliati', body: 'Prendi fiato. Prossimo tentativo: {time}.', bare: 'Aspetta un attimo e riprova.', button: 'close' },
      messages: { title: 'Piano, la squadra non ti segue', body: 'Aspetta un attimo e invia di nuovo.', button: 'retry' },
      photos: { title: 'Non c’è posto per altre foto', body: 'Ce ne stanno: {max}. Eliminane una e aggiungi questa.', bare: 'Per oggi le foto sono già tante. Riprova domani.', button: 'edit' },
      offers: { title: 'Le offerte del tuo piano finiscono qui', body: 'Attive insieme: {max}. Metti in pausa una o cambia piano.', button: 'seePlans' },
      events: { title: 'Gli eventi del tuo piano finiscono qui', body: 'In programma insieme: {max}. Annullane uno o cambia piano.', button: 'seePlans' },
      stories: { title: 'Le storie del tuo piano finiscono qui', body: 'Visibili insieme: {max}. Eliminane una o cambia piano.', button: 'seePlans' },
      team: { title: 'Il team è al completo', body: 'Persone in questo piano: {max}. Contano anche gli inviti aperti.', button: 'seePlans' },
      venues: { title: 'Non puoi aggiungere altri locali', body: 'Locali per account: {max}. Hai una catena? Scrivici.', button: 'writeToUs' },
      menu_items: { title: 'Il menù è pieno', body: 'Voci al massimo: {max}. Elimina qualcosa che non servite più.', button: 'edit' },
      rooms: { title: 'Troppe serate insieme', body: 'Puoi essere in: {max}. Prima lasciane una.', button: 'show' },
      members: { title: 'Questa serata è al completo', body: 'Persone al massimo: {max}. Createne un’altra.', button: 'back' },
      friends: { title: 'La squadra è al completo', body: 'Persone al massimo: {max}. Fai un po’ di spazio.', button: 'show' },
      plans: { title: 'Non c’è posto per altri itinerari', body: 'Ce ne stanno: {max}. Elimina uno vecchio e salva questo.', button: 'show' },
      reports: { title: 'Troppe segnalazioni per oggi', body: 'Al giorno ne accettiamo: {max}. È urgente? Scrivici.', button: 'writeToUs' },
      exports: { title: 'Il file di oggi l’hai già avuto', body: 'File al giorno: {max}. Il prossimo: {time}.', bare: 'File al giorno: {max}. Torna domani.', button: 'close' },
      broadcasts: { title: 'Per questa settimana basta invii', body: 'In 7 giorni se ne possono fare: {max}. Il prossimo: {time}.', bare: 'In 7 giorni se ne possono fare: {max}. Programmalo per dopo.', button: 'close' },
      films: { title: 'Per oggi basta video', body: 'Al giorno ne mandi: {max}. Una foto parte subito.', button: 'edit' },
      menu_scans: { title: 'Per oggi basta foto del menù', body: 'Al giorno ne leggiamo: {max}. Il resto scrivilo a mano.', button: 'edit' },
      requests: { title: 'La precedente è ancora aperta', body: 'Ne accettiamo insieme: {max}. Aspetta che si chiuda o scrivici.', button: 'writeToUs' },
      talks: { title: 'Troppe chat insieme', body: 'Ce ne stanno: {max}. Prima libera un posto.', button: 'show' },
      follows: { title: 'Segui già tanti locali', body: 'Ce ne stanno: {max}. Prima libera un posto.', button: 'show' },
      recommended: { title: 'Lista al completo', body: 'Puoi consigliare al massimo: {max}. Togline uno per aggiungerne un altro.', button: 'close' },
      lookups: { title: 'Troppe ricerche di fila', body: 'Potrai cercare di nuovo: {time}.', bare: 'Aspetta un attimo e riprova.', button: 'close' },
      friend_asks: { title: 'Tante richieste insieme', body: 'Possono restare in attesa: {max}. Annullane una o aspetta la risposta.', button: 'show' },
      wishes: { title: 'Ne abbiamo già alcuni da te', body: 'Il limite è {max}. Togline uno, se quello nuovo conta di più.', button: 'edit' },
      moments: { title: 'Per oggi basta storie', body: 'In 24 ore puoi aggiungerne: {max}. La prossima: {time}.', bare: 'In 24 ore puoi aggiungerne: {max}. Torna domani.', button: 'close' },
      capsules: { title: 'Troppe capsule insieme', body: 'Chiuse ce ne stanno: {max}. Aspetta che una si apra.', button: 'show' },
      capsule_things: { title: 'Non ci sta altro', body: 'Ogni persona può mettere al massimo: {max}. Lascia spazio agli altri.', button: 'close' },
      groups: { title: 'Troppi gruppi aperti', body: 'Puoi guidarne insieme: {max}. Chiudine uno per aprirne un altro.', button: 'show' },
      group_asks: { title: 'Troppe richieste insieme', body: 'Possono aspettare: {max}. Ritirane una o attendi la risposta.', button: 'show' },
      collections: { title: 'Qui non c’è più posto', body: 'Il limite è {max}. Libera un po’ di spazio.', button: 'edit' },
    },
    too_soon: { title: 'I punti di qui li hai già', body: 'Ogni locale conta una volta al giorno. Prossimi punti: {time}.', button: 'close' },
    expired: { title: 'Tempo scaduto', body: 'Era valido fino a: {time}. Prendine uno nuovo e riprova.', bare: 'Non è più valido. Prendine uno nuovo e riprova.', button: 'back' },
    already_used: { title: 'Già usato', body: 'Quando: {time}. Un codice vale una volta sola.', bare: 'Un codice vale una volta sola.', button: 'back' },
    no_points: { title: 'Punti mancanti: {missing}', body: 'Ne hai {have}, ne servono {need}. Tocca in un altro locale.', button: 'findPlaces' },
    alcohol: { title: 'Niente alcolici, per favore', body: 'Da togliere: {words}. Su TAPI non li promuoviamo, birra e versioni 0% comprese.', button: 'edit' },
    closed: { title: 'Adesso è chiuso', body: 'Apre: {time}. Scegli un altro orario.', bare: 'Guarda gli orari nella scheda e scegli un altro momento.', button: 'back' },
    full: { title: 'Non basta per tutti', body: 'Rimasti: {left}. Prendine meno o scegli un altro orario.', bare: 'Qualcuno è arrivato prima. Scegli qualcos’altro.', button: 'back' },
    conflict: {
      duplicate_venue: { title: 'Questo locale è già su TAPI', body: 'Controlla se è lui. Se è tuo, chiedi l’accesso.', button: 'show' },
      already_claimed: { title: 'Qualcuno gestisce già questo locale', body: 'Chiedigli un invito nel team o scrivici.', button: 'writeToUs' },
      already_open: { title: 'Ce n’è già uno in corso', body: 'Prima concludi o annulla quello.', button: 'show' },
      last_one: { title: 'Qualcuno deve restare', body: 'Prima passa questo ruolo a un’altra persona.', button: 'back' },
      trial_used: { title: 'La prova c’è già stata', body: 'Una per locale. BASE continua a 0 zł e PRO puoi richiederlo.', button: 'requestPlan' },
      already_member: { title: 'Ci sei già', body: 'Questo invito è per qualcun altro. Giralo.', button: 'back' },
      too_late: { title: 'Troppo tardi per tornare indietro', body: 'Il messaggio è già partito. Puoi prendere una nuova decisione.', button: 'refresh' },
      changed: { title: 'Qualcuno l’ha appena modificato', body: 'Aggiorna e rifai la modifica.', button: 'refresh' },
      taken: { title: 'Già in uso', body: 'Lo usa già qualcun altro. Prova con un altro.', button: 'edit' },
    },
    offline: { title: 'Non c’è rete', body: 'Controlla il Wi-Fi o i dati mobili e riprova.', button: 'retry' },
    server: { title: 'Si è rotto qualcosa da noi', body: 'Riprova tra poco. Se succede ancora, dacci questo numero: {ref}.', bare: 'È colpa nostra, non tua. Riprova tra poco.', button: 'retry' },
  },
  fields: {
    required: 'Questo serve', too_short: 'Un po’ troppo corto', too_long: 'Troppo lungo, accorcia', too_small: 'Troppo poco', too_big: 'Troppo',
    format: 'Qui qualcosa non torna', in_past: 'Quest’ora è già passata', too_far_ahead: 'Troppo in là', unknown: 'Non lo conosciamo',
  },
  empty: {
    search: { title: 'Non abbiamo niente del genere', body: 'Controlla se c’è un errore o togli un filtro.', button: 'clear' },
    nothingOpen: { title: 'Adesso è tutto chiuso', body: 'Guarda cosa apre domattina.', button: 'show' },
    saved: { title: 'Qui non c’è ancora niente', body: 'Salva i locali che trovi in giro. Ti aspettano qui.', button: 'findPlaces' },
    offers: { title: 'Oggi niente offerte', body: 'I punti non scadono. Ripassa domani.', button: null },
    coupons: { title: 'Qui staranno i tuoi coupon', body: 'Cambia i punti con un caffè o un dolce.', button: 'show' },
    bookings: { title: 'Nessuna prenotazione', body: 'Trova un locale e scegli l’orario.', button: 'findPlaces' },
    events: { title: 'Niente in programma', body: 'Scegli un altro giorno o tutta la settimana.', button: 'clear' },
    visits: { title: 'Il primo timbro ti aspetta', body: 'Tocca con il telefono l’espositore di un locale TAPI.', button: 'tap' },
    points: { title: 'Zero, ma ancora per poco', body: 'Il primo tocco in un locale nuovo vale di più.', button: 'tap' },
    dayPlans: { title: 'Una giornata senza programma', body: 'Scegli atmosfera e orario: il giro lo facciamo con i locali aperti.', button: 'planDay' },
    crew: { title: 'La squadra aspetta gente', body: 'Manda un link. Gli amici entrano con un tocco.', button: 'invite' },
    evenings: { title: 'Nessun programma per stasera', body: 'Crea una serata e votate dove andare.', button: 'add' },
    chat: { title: 'Che silenzio', body: 'Fai la prima proposta.', button: null },
    photos: { title: 'Ancora nessuna foto', body: 'Aggiungetele durante la serata. Si sbloccano il giorno dopo alle {time}.', button: 'add' },
    reviews: { title: 'Ancora nessuna recensione', body: 'La prima può scriverla chiunque tocchi in questo locale.', button: null },
    inbox: { title: 'Tutto letto', body: 'Ti avvisiamo quando succede qualcosa.', button: null },
    bizToday: { title: 'Per ora tutto tranquillo', body: 'Il primo tocco lo vedi subito qui.', button: null },
    bizBookings: { title: 'Agenda libera', body: 'Chiamano al telefono? Aggiungi la prenotazione a mano.', button: 'add' },
    bizOffers: { title: 'Ancora nessuna offerta', body: 'Parti da poco: un caffè, un dolce, un antipasto.', button: 'addOffer' },
    bizReviews: { title: 'Ancora nessuna recensione', body: 'Può scriverla ogni ospite che tocca da te.', button: null },
    bizMenu: { title: 'Il menù è vuoto', body: 'Fotografa la carta o scrivi la prima voce.', button: 'add' },
    bizResults: { title: 'Troppo presto per i risultati', body: 'Arrivano con il primo tocco.', button: null },
    bizTeam: { title: 'Per ora ci sei solo tu', body: 'Invita lo staff, così anche loro convalidano i coupon.', button: 'invite' },
    queue: { title: 'Coda vuota', body: 'Nessuna decisione in attesa.', button: null },
    people: { title: 'Non c’è nessuno così', body: 'Cerca per nome o con l’indirizzo e-mail completo.', button: 'clear' },
    venues: { title: 'Nessun locale così', body: 'Cambia il filtro o aggiungi il locale.', button: 'add' },
    broadcasts: { title: 'Ancora nessun invio', body: 'I messaggi arrivano solo a chi ha detto sì.', button: null },
  },
  done: {
    saved: 'Salvato', unsaved: 'Tolto dai salvati', changesSaved: 'Modifiche salvate', copied: 'Copiato', removed: 'Eliminato',
    undone: 'Come prima', signedIn: 'Ci siamo', signedOut: 'A presto',
    couponReturned: 'Coupon restituito, punti di nuovo tuoi', couponUsed: 'Coupon convalidato. Buon divertimento!',
    bookingSent: 'Richiesta inviata. Risposta in giornata', bookingConfirmed: 'Il tavolo è tuo', bookingCancelled: 'Prenotazione disdetta',
    reviewLive: 'La recensione è online', reportSent: 'Segnalazione ricevuta', dayPlanSaved: 'Itinerario salvato', linkOff: 'Il link non funziona più',
    crewJoined: 'Siete nella stessa squadra', eveningCreated: 'Serata creata', voted: 'Voto registrato',
    blocked: 'Questa persona non può più contattarti', consentOn: 'Offerte attivate', consentOff: 'Offerte disattivate',
    accountDeleted: 'Account eliminato', accountScheduled: 'L’account sparirà entro il {date}', accountKept: 'L’account resta',
    offerLive: 'Offerta attiva, gli ospiti la vedono', offerPaused: 'Offerta in pausa', storyLive: 'Storia attiva fino a: {time}',
    eventLive: 'L’evento è in calendario', closedToday: 'Oggi chiuso. Gli ospiti lo vedono', openToday: 'Di nuovo aperto',
    replyLive: 'Risposta visibile sotto la recensione', couponConfirmed: 'Coupon convalidato',
    standOrdered: 'Ordine inviato a TAPI', planRequested: 'Richiesta inviata a TAPI', trialStarted: 'PRO attivo fino al {date}',
    venueSent: `Inviato. Rispondiamo entro ${CHECK_DAYS} giorni`, inviteReady: 'Invito pronto',
    approved: 'Approvato', rejected: 'Respinto', broadcastSent: 'Inviato a persone: {people}', broadcastScheduled: 'Partirà: {time}',
    venueSuspended: 'Locale sospeso', venueRestored: 'Locale riattivato',
  },
  ask: {
    cancelBooking: { title: 'Disdire la prenotazione?', body: 'Il locale lo saprà subito e darà il tavolo a qualcun altro.', yes: 'cancelBooking', no: 'keep' },
    returnCoupon: { title: 'Restituire il coupon?', body: 'I punti tornano subito.', yes: 'returnCoupon', no: 'keep' },
    leaveEvening: { title: 'Lasciare questa serata?', body: 'Non vedrai più la chat e le foto.', yes: 'leave', no: 'back' },
    blockPerson: { title: 'Bloccare questa persona?', body: 'Esce dalla squadra e non potrà invitarti di nuovo. Non glielo diciamo.', yes: 'block', no: 'back' },
    removeReview: { title: 'Eliminare la recensione?', body: 'Sparisce insieme alla risposta del locale.', yes: 'remove', no: 'keep' },
    removeDayPlan: { title: 'Eliminare l’itinerario?', body: 'Anche il link che hai mandato smetterà di funzionare.', yes: 'remove', no: 'keep' },
    signOut: { title: 'Vuoi uscire?', body: 'Punti e prenotazioni restano nell’account.', yes: 'signOut', no: 'back' },
    deleteAccount: { title: 'Eliminare l’account?', body: 'Spariranno punti, coupon, prenotazioni e squadra. Non si può tornare indietro.', yes: 'deleteAccount', no: 'keepAccount' },
    deleteAccountWithVenue: { title: 'Eliminare l’account e il locale?', body: `Prima chiudiamo il locale. Ci vogliono al massimo ${LIMITS.deletionDays} giorni: fino ad allora puoi ripensarci.`, yes: 'deleteAccount', no: 'keepAccount' },
    closeToday: { title: 'Chiudere per oggi?', body: 'Gli ospiti vedranno «Oggi chiuso». Le prenotazioni confermate vanno disdette a parte.', yes: 'closeToday', no: 'back' },
    removeOffer: { title: 'Eliminare l’offerta?', body: 'I coupon già presi valgono fino alla scadenza.', yes: 'remove', no: 'keep' },
    cancelEvent: { title: 'Annullare l’evento?', body: 'Avvisiamo tutti quelli che l’hanno salvato.', yes: 'cancelEvent', no: 'keep' },
    removeVenue: { title: 'Eliminare il locale da TAPI?', body: 'Spariranno scheda, menù e offerte. Non si può tornare indietro.', yes: 'remove', no: 'keep' },
    replaceCode: { title: 'Cambiare il codice?', body: 'Il vecchio smette subito di funzionare. Stampa quello nuovo ed esponilo.', yes: 'swap', no: 'keep' },
    removeFromTeam: { title: 'Togliere dal team?', body: 'Questa persona perde subito l’accesso al locale.', yes: 'remove', no: 'keep' },
  },
  permissions: {
    cameraTap: { title: 'La fotocamera legge il codice', body: 'Serve solo per il codice QR sull’espositore. Non registriamo niente.', off: 'La fotocamera è disattivata. Attivala nelle impostazioni o scrivi il codice.' },
    cameraCoupon: { title: 'La fotocamera legge il coupon', body: 'Serve solo per il codice sul telefono dell’ospite.', off: 'La fotocamera è disattivata. Attivala nelle impostazioni o scrivi il codice del coupon.' },
    cameraPhoto: { title: 'Scatta una foto', body: 'La fotocamera resta accesa solo per lo scatto.', off: 'La fotocamera è disattivata. Attivala nelle impostazioni o scegli una foto che hai già.' },
    photos: { title: 'Scegli le foto', body: 'Vediamo solo quelle che scegli.', off: 'Non abbiamo accesso alle foto. Attivalo nelle impostazioni.' },
    locationNear: { title: 'Cosa c’è vicino', body: 'La posizione serve a calcolare le distanze. Non la salviamo.', off: 'La posizione è disattivata. Mostriamo tutta la città, senza distanze.' },
    locationTap: { title: 'Sei sul posto?', body: 'Controlliamo una volta che il telefono sia nel locale. Non salviamo dove di preciso.', off: 'La posizione è disattivata. Puoi toccare lo stesso.' },
    locationPlan: { title: 'Da dove parti?', body: 'Facciamo partire il giro da dove sei. Non lo salviamo nell’itinerario.', off: 'La posizione è disattivata. Il giro comincia dalla prima tappa.' },
    notifyBooking: { title: 'Notizie sulla prenotazione', body: 'Ti avvisiamo quando il locale risponde e qualche ora prima della visita.', off: 'Le notifiche sono disattivate. La risposta la trovi nell’app.' },
    notifyCrew: { title: 'Notizie dalla squadra', body: 'Ti avvisiamo quando qualcuno scrive o quando si sbloccano le foto.', off: 'Le notifiche sono disattivate. I messaggi ti aspettano nell’app.' },
    notifyBusiness: { title: 'Notizie sulle prenotazioni', body: 'Ti avvisiamo quando un ospite prenota, disdice o scrive una recensione.', off: 'Le notifiche sono disattivate. Le prenotazioni senza risposta scadono dopo un giorno.' },
  },

  legal: {
    ad: 'Pubblicità',
    adWhy: 'Questo locale paga per essere in evidenza. Le recensioni non cambiano.',
    order: 'Ordine: un posto a pagamento con la scritta «Pubblicità», poi i locali aperti ora, vicini ai tuoi interessi e a te.',
    reviewCheck: 'Può scrivere una recensione solo chi ha toccato con il telefono l’espositore di questo locale. Il controllo è automatico. Mostriamo tutte le recensioni, belle e brutte, e togliamo solo quelle che violano i termini.',
    reviewVisit: 'Visita: {date}',
    noPointsForReviews: 'Le recensioni non danno punti, né qui né su Google.',
    alcohol: 'Gli alcolici non possono essere un premio, un coupon o parte di una promozione.',
    alcoholExcluded: 'Sconto valido escluso alcol.',
    lowestPrice: 'Prezzo più basso nei 30 giorni prima dello sconto: {price}',
    allergensUnknown: 'Il locale non ha indicato gli allergeni. Chiedi allo staff.',
    allergensAsk: 'Gli allergeni li indica il locale. In caso di allergia grave chiedi allo staff.',
    termsConsent: 'Accetto i termini d’uso.',
    age: `Ho compiuto ${LIMITS.minAge} anni.`,
    offersConsent: 'Voglio ricevere da TAPI offerte ed eventi dei locali: nell’app e come notifiche sul telefono.',
    offersConsentNote: `È facoltativo. Al massimo ${LIMITS.broadcastsPerWeek} a settimana, mai tra le ${LIMITS.quietFrom} e le ${LIMITS.quietTo}. Li scegliamo in base a lingua, interessi e visite. Puoi disattivarli quando vuoi dal Profilo.`,
    location: 'La mappa si apre con i tocchi, non seguendoti. Non salviamo dove cammini.',
    cardsOff: 'I pagamenti con carta non ci sono ancora. Invia una richiesta, ti rispondiamo con la fattura.',
    reported: `Ogni segnalazione la legge una persona. Cerchiamo di rispondere entro ${REPORT_HOURS} ore.`,
    appeal: 'Non sei d’accordo con la decisione? Scrivici e la ricontrolliamo.',
  },
};

/* ════════════════════════════════════════════════ put together with business.ts ═══ */

function inOne<K extends string, V>(table: Record<K, V>, pick: (value: V) => string): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const key of Object.keys(table) as K[]) out[key] = pick(table[key]);
  return out;
}

function build(locale: Locale, written: Written): Glossary {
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

export const pl: Glossary = build('pl', plWritten);
export const en: Glossary = build('en', enWritten);
export const it: Glossary = build('it', itWritten);

export const glossary: Record<Locale, Glossary> = { pl, en, it };

/* ═════════════════════════════════════════════════════════ numbers with nouns ═══ */

export type Noun =
  | 'point' | 'tap' | 'visit' | 'place' | 'venue' | 'person' | 'guest' | 'coupon' | 'booking' | 'offer' | 'event' | 'review' | 'photo'
  | 'message' | 'seat' | 'stop' | 'week' | 'day' | 'hour' | 'minute';

/** Polish: 1 · 2–4 · 5 and more. English and Italian: 1 · more. */
const NOUNS: Record<Noun, { pl: readonly [string, string, string]; en: readonly [string, string]; it: readonly [string, string] }> = {
  point: { pl: ['punkt', 'punkty', 'punktów'], en: ['point', 'points'], it: ['punto', 'punti'] },
  tap: { pl: ['stuknięcie', 'stuknięcia', 'stuknięć'], en: ['tap', 'taps'], it: ['tocco', 'tocchi'] },
  visit: { pl: ['wizyta', 'wizyty', 'wizyt'], en: ['visit', 'visits'], it: ['visita', 'visite'] },
  place: { pl: ['miejsce', 'miejsca', 'miejsc'], en: ['place', 'places'], it: ['posto', 'posti'] },
  venue: { pl: ['lokal', 'lokale', 'lokali'], en: ['venue', 'venues'], it: ['locale', 'locali'] },
  person: { pl: ['osoba', 'osoby', 'osób'], en: ['person', 'people'], it: ['persona', 'persone'] },
  guest: { pl: ['gość', 'goście', 'gości'], en: ['guest', 'guests'], it: ['ospite', 'ospiti'] },
  coupon: { pl: ['kupon', 'kupony', 'kuponów'], en: ['coupon', 'coupons'], it: ['coupon', 'coupon'] },
  booking: { pl: ['rezerwacja', 'rezerwacje', 'rezerwacji'], en: ['booking', 'bookings'], it: ['prenotazione', 'prenotazioni'] },
  offer: { pl: ['oferta', 'oferty', 'ofert'], en: ['offer', 'offers'], it: ['offerta', 'offerte'] },
  event: { pl: ['wydarzenie', 'wydarzenia', 'wydarzeń'], en: ['event', 'events'], it: ['evento', 'eventi'] },
  review: { pl: ['opinia', 'opinie', 'opinii'], en: ['review', 'reviews'], it: ['recensione', 'recensioni'] },
  photo: { pl: ['zdjęcie', 'zdjęcia', 'zdjęć'], en: ['photo', 'photos'], it: ['foto', 'foto'] },
  message: { pl: ['wiadomość', 'wiadomości', 'wiadomości'], en: ['message', 'messages'], it: ['messaggio', 'messaggi'] },
  seat: { pl: ['miejsce', 'miejsca', 'miejsc'], en: ['seat', 'seats'], it: ['posto', 'posti'] },
  stop: { pl: ['przystanek', 'przystanki', 'przystanków'], en: ['stop', 'stops'], it: ['tappa', 'tappe'] },
  week: { pl: ['tydzień', 'tygodnie', 'tygodni'], en: ['week', 'weeks'], it: ['settimana', 'settimane'] },
  day: { pl: ['dzień', 'dni', 'dni'], en: ['day', 'days'], it: ['giorno', 'giorni'] },
  hour: { pl: ['godzina', 'godziny', 'godzin'], en: ['hour', 'hours'], it: ['ora', 'ore'] },
  minute: { pl: ['minuta', 'minuty', 'minut'], en: ['minute', 'minutes'], it: ['minuto', 'minuti'] },
};

/** The noun alone, for a number drawn apart from it: big "5", small "punktów". Whole numbers only. */
export function noun(locale: Locale, count: number, name: Noun): string {
  const n = Math.abs(count);
  if (locale !== 'pl') return NOUNS[name][locale][n === 1 ? 0 : 1];
  const [one, few, many] = NOUNS[name].pl;
  if (n === 1) return one;
  const tens = n % 100;
  const units = n % 10;
  return units >= 2 && units <= 4 && !(tens >= 12 && tens <= 14) ? few : many;
}

const REGION: Record<Locale, string> = { pl: 'pl-PL', en: 'en-GB', it: 'it-IT' };

/** `counted('pl', 1200, 'point')` → "1200 punktów", with a space that does not break. */
export const counted = (locale: Locale, count: number, name: Noun): string =>
  `${count.toLocaleString(REGION[locale])}\u00A0${noun(locale, count, name)}`;

/* ══════════════════════════════════════════════════════════ from error to words ═══ */

/**
 * What to say about anything caught from `api.call`, `api.auth` or `api.media`.
 *
 * `when` is `useFormat().moment`: "dziś, 18:30", "jutro, 09:00", "5 sty, 18:30". Every text puts it after a
 * colon, so no form needs a preposition. A field error is named under the field: `glossary.fields`.
 */
export function errorWords(error: unknown, locale: Locale, when: (at: Iso) => string): WordsWithButton {
  const texts = glossary[locale].errors;
  const say = (text: ErrorText, values: Record<string, string | number | null> = {}): WordsWithButton => {
    const known = Object.values(values).every((value) => value != null && value !== '');
    const fill = (line: string): string => line.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
    return { title: fill(text.title), body: fill(known ? text.body : (text.bare ?? text.body)), button: text.button };
  };
  const at = (moment: Iso | null): string | null => (moment === null ? null : when(moment));

  if (isApiError(error, 'not_allowed')) return say(texts.not_allowed[error.details.reason]);
  if (isApiError(error, 'conflict')) return say(texts.conflict[error.details.reason]);
  if (isApiError(error, 'limit')) {
    const { what, max, retryAt } = error.details;
    // 0 = the server did not say how many.
    return say(texts.limit[what], { max: max || null, time: at(retryAt) });
  }
  if (isApiError(error, 'too_soon')) return say(texts.too_soon, { time: when(error.details.nextAt) });
  if (isApiError(error, 'expired')) return say(texts.expired, { time: at(error.details.at) });
  if (isApiError(error, 'already_used')) return say(texts.already_used, { time: at(error.details.at) });
  if (isApiError(error, 'closed')) return say(texts.closed, { time: at(error.details.opensAt) });
  if (isApiError(error, 'full')) return say(texts.full, { left: error.details.left > 0 ? error.details.left : null });
  if (isApiError(error, 'no_points')) {
    const { need, have } = error.details;
    return say(texts.no_points, { need, have, missing: need - have });
  }
  if (isApiError(error, 'alcohol')) return say(texts.alcohol, { words: error.details.words.join(', ') });
  if (isApiError(error, 'server')) return say(texts.server, { ref: error.details.ref });
  if (isApiError(error, 'not_signed_in')) return say(texts.not_signed_in);
  if (isApiError(error, 'not_found')) return say(texts.not_found);
  if (isApiError(error, 'invalid')) return say(texts.invalid);
  if (isApiError(error, 'offline')) return say(texts.offline);
  return say(texts.server, { ref: null });
}

/** Every text of a language with its path, for tests: `['buttons.tap', 'Stuknij']`. */
export function everyText(locale: Locale): [path: string, text: string][] {
  const found: [string, string][] = [];
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'string') found.push([path, value]);
    else if (typeof value === 'object' && value !== null) {
      for (const [key, inner] of Object.entries(value)) walk(inner, path ? `${path}.${key}` : key);
    }
  };
  walk(glossary[locale], '');
  return found;
}
