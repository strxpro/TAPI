/** Private words between a guest and a venue. One conversation for the two of them; the whole team reads it. */
import { LETTERS } from '../../../config/business';
import type { GuestLetters, Id, VenueLetter, VenueLetters } from '../../contract';
import { newId, strangerName, localeOf, type Ctx, type UserCtx } from '../context';
import type { LetterRow, LetterThreadRow, VenueRow } from '../schema';
import { DAY, iso, ms } from '../time';
import { notify } from './notify';

export const threadId = (venueId: Id, personId: Id): Id => `${venueId}:${personId}`;
const oldest = (a: LetterRow, b: LetterRow): number => (a.at === b.at ? (a.no < b.no ? -1 : 1) : a.at < b.at ? -1 : 1);
export const lettersOf = (ctx: Ctx, id: Id): LetterRow[] => ctx.db.by('letters', 'threadId', id).filter(({ removed, at }) => !removed && at <= ctx.at).sort(oldest);
/** Somebody of the venue reads here. The sample venues answer by themselves, places from our list do not. */
export const isRead = (ctx: Ctx, venue: VenueRow): boolean => (venue.demo === true && !('listing' in venue && venue.listing)) || ctx.db.by('members', 'venueId', venue.id).some(({ access }) => access === 'active');

const view = ({ id, from, text, at }: LetterRow): VenueLetter => ({ id, from, text, at });
const after = (rows: readonly LetterRow[], from: LetterRow['from'], seen: number): number => rows.filter((row) => row.from === from && row.no > seen).length;

export function guestSide(ctx: UserCtx, venue: VenueRow): VenueLetters {
  const thread = ctx.db.get('letterThreads', threadId(venue.id, ctx.me.id));
  const rows = thread ? lettersOf(ctx, thread.id) : [];
  return { reads: isRead(ctx, venue), closed: thread?.closed ?? false, letters: rows.slice(-LETTERS.shown).map(view), unread: after(rows, 'venue', thread?.guestSeen ?? 0) };
}
export function venueSide(ctx: Ctx, thread: LetterThreadRow): GuestLetters {
  const rows = lettersOf(ctx, thread.id);
  const last = rows.at(-1);
  return {
    id: thread.key, guest: strangerName(ctx.db.get('people', thread.personId), localeOf(ctx)), letters: rows.slice(-LETTERS.shown).map(view),
    waiting: last?.from === 'guest' && last.no > (thread.doneNo ?? 0) && !thread.closed, unread: after(rows, 'guest', thread.venueSeen), closed: thread.closed, at: last?.at ?? thread.at,
  };
}
/** The conversations that have anything in them, the newest first. */
export const threadsOf = (ctx: Ctx, venueId: Id): GuestLetters[] =>
  ctx.db.by('letterThreads', 'venueId', venueId).map((row) => venueSide(ctx, row)).filter(({ letters }) => letters.length).sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1));
export const waitingLetters = (ctx: Ctx, venueId: Id): number => threadsOf(ctx, venueId).filter(({ waiting }) => waiting).length;

export function write(ctx: Ctx, thread: LetterThreadRow, from: LetterRow['from'], text: string, at = ctx.at): LetterRow {
  const no = ctx.db.by('letters', 'threadId', thread.id).reduce((most, row) => Math.max(most, row.no), 0) + 1;
  return ctx.db.put('letters', { id: newId(ctx), threadId: thread.id, no, from, text, at, removed: false });
}
export const answered = (ctx: Ctx, venue: VenueRow, thread: LetterThreadRow, text: string, at = ctx.at): void =>
  void notify(ctx, { to: thread.personId, kind: 'letter_reply', link: { to: 'letters', venueId: venue.id }, vars: { venue: venue.name, text }, at });

/** Everything about one of them: with the guest, with the venue. */
export function dropThread(ctx: Ctx, thread: LetterThreadRow): void {
  for (const row of ctx.db.by('letters', 'threadId', thread.id)) ctx.db.remove('letters', row.id);
  ctx.db.remove('letterThreads', thread.id);
}

/** What a sample venue says back, once to a conversation, so that the whole way can be seen. The badge „pokaz” is over it all the time. */
const ANSWERS: readonly [RegExp, Record<'pl' | 'en' | 'it', string>][] = [
  [/zewn|ogr[oó]d|taras|outside|terrace|fuori|esterno/i, { pl: 'Tak, dwa stoliki na zewnątrz są jeszcze wolne. Zapraszamy!', en: 'Yes, two tables outside are still free. Come over!', it: 'Sì, fuori ci sono ancora due tavoli liberi. Vi aspettiamo!' }],
  [/pies|psem|psa|dog|cane/i, { pl: 'Pies też jest gościem. Miska z wodą już czeka.', en: 'Dogs are guests too. A bowl of water is waiting.', it: 'Anche il cane è un ospite. La ciotola d’acqua è pronta.' }],
  [/gluten|wege|wegań|vegan|veget/i, { pl: 'Mamy kilka takich rzeczy. Powiedz przy ladzie, pokażemy wszystkie.', en: 'We have a few. Say so at the counter and we will show you all of them.', it: 'Ne abbiamo alcuni. Diccelo al banco e te li mostriamo tutti.' }],
  [/dziec|kids|child|bambin/i, { pl: 'Pewnie, mamy krzesełko i kredki.', en: 'Of course, we have a high chair and crayons.', it: 'Certo, abbiamo il seggiolone e i colori.' }],
];
const ANY = { pl: 'Dzięki za wiadomość! Wpadnij, chętnie pogadamy.', en: 'Thanks for writing! Drop by, we would love to talk.', it: 'Grazie del messaggio! Passa da noi, ne parliamo volentieri.' };
const ANSWER_MS = 9_000;
/** Only where nobody on this phone works, and only once. */
export function planAnswer(ctx: UserCtx, venue: VenueRow, thread: LetterThreadRow, text: string): void {
  if (!venue.demo || thread.sampled || lettersOf(ctx, thread.id).some(({ from }) => from === 'venue')) return;
  if (ctx.db.by('members', 'venueId', venue.id).some(({ personId, access }) => access === 'active' && !ctx.db.get('people', personId)?.demo)) return;
  const words = (ANSWERS.find(([about]) => about.test(text))?.[1] ?? ANY)[localeOf(ctx)];
  ctx.db.patch('letterThreads', thread.id, { sampled: true, answer: { text: words, at: iso(ctx.now + ANSWER_MS) } });
}
export function tendLetters(ctx: Ctx): void {
  for (const thread of ctx.db.all('letterThreads')) {
    const { answer } = thread;
    if (!answer || answer.at > ctx.at) continue;
    const venue = ctx.db.get('venues', thread.venueId);
    ctx.db.patch('letterThreads', thread.id, { answer: null, venueSeen: ctx.db.by('letters', 'threadId', thread.id).reduce((most, { no }) => Math.max(most, no), 0) });
    if (!venue || thread.closed) continue;
    write(ctx, thread, 'venue', answer.text, answer.at);
    answered(ctx, venue, thread, answer.text, answer.at);
  }
  const before = iso(ctx.now - LETTERS.keepDays * DAY);
  for (const row of ctx.db.all('letters')) if (ms(row.at) < ms(before)) ctx.db.remove('letters', row.id);
}
