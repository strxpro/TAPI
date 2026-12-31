/** Messages: the text from the config in the recipient's language, into the inbox, and a ring when the person wants it. */
import type { AppLink, BizNotifyPrefs, Id, Iso, Locale, NotificationKind, NotifyPrefs } from '../../contract';
import { MONTHS, NOTIFICATIONS, QUEUE_KINDS } from '../../../config/business';
import type { MemberRow, NotificationRow, PersonRow, VenueRow } from '../schema';
import { newId, type Ctx } from '../context';
import { DAY, toLocal } from '../time';
import { pairOf } from './friends';
import { isAsleep } from './people';

type Vars = Record<string, string | number>;

/** „5 sty”; more than half a year away „5 sty 2028”, so that nobody takes it for this winter. */
export const shortDate = (at: number, locale: Locale, zone?: string, now?: number): string => {
  const { date } = toLocal(at, zone);
  const far = now !== undefined && at - now > 180 * DAY;
  return `${Number(date.slice(8))} ${MONTHS[locale][Number(date.slice(5, 7)) - 1]}${far ? ` ${date.slice(0, 4)}` : ''}`;
};
export const shortTime = (at: number, zone?: string): string => toLocal(at, zone).time;

const cut = (text: string): string => {
  const letters = [...text.replace(/\s+/g, ' ').trim()];
  return letters.length > 120 ? `${letters.slice(0, 119).join('').trimEnd()}…` : letters.join('');
};

export function fillTemplate(template: string, vars: Vars): string {
  return template
    .replace(/\{(\w+)\}/g, (_, key: string) => {
      const value = vars[key];
      return value === undefined ? '' : key === 'text' ? cut(String(value)) : String(value);
    })
    .replace(/\s{2,}/g, ' ')
    .replace(/(^|\s)\.(?=\s|$)/g, '')
    .trim();
}

export interface Message {
  to: Id;
  kind: NotificationKind;
  link: AppLink;
  /** Words in the braces; a function when they depend on the language. */
  vars?: Vars | ((locale: Locale) => Vars);
  /** Team messages: the member's own switch for this venue. */
  venueId?: Id;
  /** Whose doing it is, when it names somebody. */
  byId?: Id;
  /** A message in this conversation: one entry for the whole conversation, whatever its kind, and one sound until the person looks in. */
  talk?: { id: Id; messageId: Id; /** The person has quiet hours now: it comes, but does not use up the sound. */ quiet: boolean };
  at?: Iso;
}

const TALK_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>(['room_message', 'pair_message', 'crew_message', 'talk_mention']);
/** Let in, by a friend or by whoever leads the group. */
const ENTRY_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>([...TALK_KINDS, 'talk_added', 'group_accepted']);
const isAbout = ({ link }: NotificationRow, talkId: Id): boolean =>
  (link.to === 'talk' && link.talkId === talkId) || (link.to === 'room' && link.roomId === talkId);

/** The person has looked in: the entry is read, and so is the one that said they were added. One about a message after `upTo` stays. */
export function readEntries(ctx: Ctx, talkId: Id, personId: Id, upTo = Infinity): void {
  for (const row of ctx.db.by('notifications', 'personId', personId)) {
    if (row.read || !ENTRY_KINDS.has(row.kind) || !isAbout(row, talkId)) continue;
    if ((ctx.db.get('roomMessages', row.messageId ?? '')?.no ?? 0) <= upTo) ctx.db.patch('notifications', row.id, { read: true });
  }
}
/** The conversation is not there any more, for one person or, when nobody is named, for all. */
export function dropEntries(ctx: Ctx, talkId: Id, personId?: Id): void {
  for (const row of personId === undefined ? ctx.db.all('notifications') : ctx.db.by('notifications', 'personId', personId)) {
    if (ENTRY_KINDS.has(row.kind) && isAbout(row, talkId)) ctx.db.remove('notifications', row.id);
  }
}

/** Somebody was blocked: the conversation of the two is gone for both, and in groups the one who blocked sees no words of the other. */
export function hideEntries(ctx: Ctx, personId: Id, blockedId: Id): void {
  for (const { id } of ctx.db.by('talks', 'pair', pairOf(personId, blockedId))) dropEntries(ctx, id);
  for (const row of ctx.db.by('notifications', 'personId', personId)) {
    if (row.byId === blockedId || (row.messageId && ctx.db.get('roomMessages', row.messageId)?.personId === blockedId)) ctx.db.remove('notifications', row.id);
  }
}

/** People from before a switch existed have it as it starts. */
export const prefsOf = (person: PersonRow): Required<NotifyPrefs> => ({ follows: true, discover: false, news: false, ...person.notify });

/** The same for the switches of one venue. */
export const bizPrefsOf = ({ notify: kept }: Pick<MemberRow, 'notify'>): Required<BizNotifyPrefs> => ({ taps: false, hints: true, orders: true, ...kept });

function rings(ctx: Ctx, person: PersonRow, message: Message): boolean {
  const { topic, push } = NOTIFICATIONS[message.kind];
  if (!push) return false;
  if (topic === 'always' || topic === 'offers' || topic === 'news') return true;
  if (topic === 'bookings' || topic === 'points' || topic === 'social' || topic === 'follows' || topic === 'discover') return prefsOf(person)[topic];
  const member = ctx.db.by('members', 'personId', person.id).find((row) => row.venueId === message.venueId && row.access === 'active');
  if (!member) return false;
  const prefs = bizPrefsOf(member);
  switch (topic) {
    case 'biz.bookings': return prefs.bookings;
    case 'biz.reviews': return prefs.reviews;
    case 'biz.weeklyReport': return prefs.weeklyReport;
    case 'biz.taps': return prefs.taps;
    case 'biz.orders': return prefs.orders;
    default: return false;
  }
}

export function notify(ctx: Ctx, message: Message): NotificationRow | null {
  const person = ctx.db.get('people', message.to);
  if (!person || isAsleep(person)) return null;
  const template = NOTIFICATIONS[message.kind];
  if (template.topic === 'offers' && !person.offersConsent) return null;
  if (template.topic === 'news' && !person.notify.news) return null;
  const vars = typeof message.vars === 'function' ? message.vars(person.locale) : (message.vars ?? {});
  const text = {
    title: fillTemplate(template.title[person.locale], vars),
    body: fillTemplate(template.body[person.locale], vars),
  };
  const { talk } = message;
  const old = talk && ctx.db.by('notifications', 'personId', person.id).find((row) => TALK_KINDS.has(row.kind) && isAbout(row, talk.id));
  const rang = old !== undefined && !old.read && (old.rang ?? old.push);
  const push = rings(ctx, person, message) && !rang && !talk?.quiet;
  return ctx.db.put('notifications', {
    id: old?.id ?? newId(ctx),
    personId: person.id,
    kind: message.kind,
    ...text,
    at: message.at ?? ctx.at,
    read: false,
    link: message.link,
    push,
    ...(message.byId ? { byId: message.byId } : {}),
    ...(talk ? { rang: rang || push, messageId: talk.messageId } : {}),
  });
}

/** To everyone who works there. `ownersOnly` for money and decisions about the venue. */
export function notifyTeam(ctx: Ctx, venue: VenueRow, message: Omit<Message, 'to' | 'venueId'>, ownersOnly = false): void {
  for (const member of ctx.db.by('members', 'venueId', venue.id)) {
    if (member.access === 'active' && (!ownersOnly || member.role === 'owner')) notify(ctx, { ...message, to: member.personId, venueId: venue.id });
  }
}

export function notifyAdmins(ctx: Ctx, kind: keyof typeof QUEUE_KINDS): void {
  for (const person of ctx.db.all('people')) {
    if (person.isAdmin && !person.blocked) {
      notify(ctx, { to: person.id, kind: 'admin_queue_new', link: { to: 'admin_queue' }, vars: (locale) => ({ text: QUEUE_KINDS[kind][locale] }) });
    }
  }
}
