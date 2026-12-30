/** Messages: the text from the config in the recipient's language, into the inbox, and a ring when the person wants it. */
import type { AppLink, Id, Iso, Locale, NotificationKind } from '../../contract';
import { MONTHS, NOTIFICATIONS, QUEUE_KINDS } from '../../../config/business';
import type { NotificationRow, PersonRow, VenueRow } from '../schema';
import { newId, type Ctx } from '../context';
import { DAY, toLocal } from '../time';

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
  /** Replaces the last unread message with the same link (one entry per room). */
  replace?: boolean;
  at?: Iso;
}

function rings(ctx: Ctx, person: PersonRow, message: Message): boolean {
  const { topic, push } = NOTIFICATIONS[message.kind];
  if (!push) return false;
  if (topic === 'always' || topic === 'offers') return true;
  if (topic === 'bookings' || topic === 'points' || topic === 'social') return person.notify[topic];
  const member = ctx.db.by('members', 'personId', person.id).find((row) => row.venueId === message.venueId && row.access === 'active');
  if (!member) return false;
  return topic === 'biz.bookings' ? member.notify.bookings : topic === 'biz.reviews' ? member.notify.reviews : member.notify.weeklyReport;
}

export function notify(ctx: Ctx, message: Message): NotificationRow | null {
  const person = ctx.db.get('people', message.to);
  if (!person) return null;
  const template = NOTIFICATIONS[message.kind];
  if (template.topic === 'offers' && !person.offersConsent) return null;
  const vars = typeof message.vars === 'function' ? message.vars(person.locale) : (message.vars ?? {});
  const text = {
    title: fillTemplate(template.title[person.locale], vars),
    body: fillTemplate(template.body[person.locale], vars),
  };
  const link = JSON.stringify(message.link);
  const old = message.replace
    ? ctx.db.by('notifications', 'personId', person.id).find((row) => row.kind === message.kind && JSON.stringify(row.link) === link)
    : undefined;
  return ctx.db.put('notifications', {
    id: old?.id ?? newId(ctx),
    personId: person.id,
    kind: message.kind,
    ...text,
    at: message.at ?? ctx.at,
    read: false,
    link: message.link,
    // One ring per room until the person looks in.
    push: rings(ctx, person, message) && (!old || old.read),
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
