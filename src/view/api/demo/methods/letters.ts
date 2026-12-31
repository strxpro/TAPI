/** „Zostaw wiadomość”: the guest’s side of `letters.*`, and the counter’s side of `biz.letters.*`. */
import { LETTERS, TEXT } from '../../../config/business';
import type { GuestLetters, Id } from '../../contract';
import { Check, count, ensureBelow, forUsers, newId, notAllowed, notFound, page, strangerName, type Ctx, type Handlers } from '../context';
import type { LetterThreadRow, VenueRow } from '../schema';
import { DAY } from '../time';
import { answered, dropThread, guestSide, isRead, lettersOf, planAnswer, threadId, threadsOf, venueSide, write } from '../rules/letters';
import { notifyTeam } from '../rules/notify';
import { memberOf } from '../rules/people';
import { maySee } from '../rules/venues';
import { venueOf } from './biz.shared';

const venueFor = (ctx: Ctx, venueId: Id) => {
  const venue = ctx.db.get('venues', venueId);
  return venue && maySee(ctx, venue) ? venue : notFound();
};

export const letters: Handlers = {
  ...forUsers({
    'letters.get': (ctx, { venueId }) => guestSide(ctx, venueFor(ctx, venueId)),
    'letters.send'(ctx, { venueId, text }) {
      const venue = venueFor(ctx, venueId);
      if (memberOf(ctx, venue.id, ctx.me.id)) return notAllowed('own_venue');
      const check = new Check();
      const words = check.text('text', text, TEXT.letter, { required: true });
      check.done();
      const id = threadId(venue.id, ctx.me.id);
      const old = ctx.db.get('letterThreads', id);
      if (!isRead(ctx, venue) || old?.closed) return notAllowed('off');
      ensureBelow(ctx, ctx.me.id, `letter:${venue.id}`, DAY, 'messages', LETTERS.perVenue);
      ensureBelow(ctx, ctx.me.id, 'letter', DAY, 'messages', LETTERS.perDay);
      count(ctx, ctx.me.id, `letter:${venue.id}`);
      count(ctx, ctx.me.id, 'letter');
      const thread = old ?? ctx.db.put('letterThreads', { id, key: newId(ctx), venueId: venue.id, personId: ctx.me.id, at: ctx.at, closed: false, guestSeen: 0, venueSeen: 0 });
      // Whoever answers has read what was there before.
      const row = write(ctx, thread, 'guest', words);
      ctx.db.patch('letterThreads', id, { guestSeen: row.no });
      notifyTeam(ctx, venue, { kind: 'biz_letter_new', link: { to: 'biz_letters', venueId: venue.id }, vars: (locale) => ({ name: strangerName(ctx.me, locale), text: words }), byId: ctx.me.id });
      planAnswer(ctx, venue, ctx.db.get('letterThreads', id) ?? thread, words);
      return guestSide(ctx, venue);
    },
    'letters.seen'(ctx, { venueId }) {
      const thread = ctx.db.get('letterThreads', threadId(venueId, ctx.me.id));
      if (!thread) return { ok: true };
      ctx.db.patch('letterThreads', thread.id, { guestSeen: lettersOf(ctx, thread.id).at(-1)?.no ?? thread.guestSeen });
      for (const row of ctx.db.by('notifications', 'personId', ctx.me.id)) {
        if (!row.read && row.kind === 'letter_reply' && row.link.to === 'letters' && row.link.venueId === venueId) ctx.db.patch('notifications', row.id, { read: true });
      }
      return { ok: true };
    },
    'letters.remove'(ctx, { venueId }) {
      const thread = ctx.db.get('letterThreads', threadId(venueId, ctx.me.id));
      if (!thread) return { ok: true };
      if (thread.closed) {
        for (const row of ctx.db.by('letters', 'threadId', thread.id)) ctx.db.remove('letters', row.id);
        // The numbers start again, so what was seen and done does too.
        ctx.db.patch('letterThreads', thread.id, { guestSeen: 0, venueSeen: 0, doneNo: 0 });
      } else dropThread(ctx, thread);
      for (const row of ctx.db.by('notifications', 'byId', ctx.me.id)) if (row.kind === 'biz_letter_new' && row.link.to === 'biz_letters' && row.link.venueId === venueId) ctx.db.remove('notifications', row.id);
      for (const row of ctx.db.by('notifications', 'personId', ctx.me.id)) if (row.kind === 'letter_reply' && row.link.to === 'letters' && row.link.venueId === venueId) ctx.db.remove('notifications', row.id);
      return { ok: true };
    },
  }),
};

/** Only those who work there. The admin acts in every venue, but does not read what people write to it: a report shows one letter. */
function counter(ctx: Ctx, args: { venueId: Id }): VenueRow {
  const venue = venueOf(ctx, args);
  return memberOf(ctx, venue.id, ctx.me?.id) ? venue : notAllowed('role');
}
const threadOf = (ctx: Ctx, args: { venueId: Id; threadId: Id }): LetterThreadRow =>
  ctx.db.by('letterThreads', 'venueId', counter(ctx, args).id).find(({ key }) => key === args.threadId) ?? notFound();

export const bizLetters: Handlers = {
  'biz.letters.list'(ctx, args) {
    const rows = threadsOf(ctx, counter(ctx, args).id).filter(({ waiting }) => !args.waiting || waiting);
    return page(rows, args, (row: GuestLetters) => row.id, (row) => row);
  },
  'biz.letters.reply'(ctx, args) {
    const venue = counter(ctx, args);
    const thread = threadOf(ctx, args);
    const check = new Check();
    const words = check.text('text', args.text, TEXT.reply, { required: true });
    check.done();
    const row = write(ctx, thread, 'venue', words);
    ctx.db.patch('letterThreads', thread.id, { venueSeen: row.no, answer: null });
    answered(ctx, venue, thread, words);
    return venueSide(ctx, ctx.db.get('letterThreads', thread.id) ?? thread);
  },
  'biz.letters.seen'(ctx, args) {
    const thread = threadOf(ctx, args);
    const venueSeen = lettersOf(ctx, thread.id).at(-1)?.no ?? thread.venueSeen;
    ctx.db.patch('letterThreads', thread.id, { venueSeen, ...(args.done === true && { doneNo: venueSeen }) });
    if (ctx.me) for (const row of ctx.db.by('notifications', 'personId', ctx.me.id)) if (!row.read && row.kind === 'biz_letter_new' && row.byId === thread.personId) ctx.db.patch('notifications', row.id, { read: true });
    return { ok: true };
  },
  'biz.letters.close'(ctx, args) {
    const check = new Check();
    check.oneOf('closed', args.closed, [true, false]);
    check.done();
    const thread = threadOf(ctx, args);
    return venueSide(ctx, ctx.db.patch('letterThreads', thread.id, { closed: args.closed, ...(args.closed && { answer: null }) }));
  },
};
