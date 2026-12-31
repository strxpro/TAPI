/** „@nazwa”: who has which nick, and for how long an old one waits for its owner. */
import { HANDLE } from '../../../config/business';
import { fail, type Ctx, type UserCtx } from '../context';
import type { PersonRow } from '../schema';
import { DAY, iso, ms } from '../time';

/** A reserved word, also with digits after it: „admin7” would pretend as well as „admin”. */
const isReserved = (handle: string): boolean => (HANDLE.reserved as readonly string[]).includes(handle.replace(/[._]?\d*$/, ''));

export const byHandle = (ctx: Ctx, handle: string): PersonRow | undefined => ctx.db.by('people', 'handle', handle)[0];

/** Nobody else may take it: a reserved word, somebody has it, or gave it up a short while ago. */
export function isTaken(ctx: UserCtx, handle: string): boolean {
  const owner = byHandle(ctx, handle);
  const held = ctx.db.get('handles', handle);
  return isReserved(handle) || (owner !== undefined && owner.id !== ctx.me.id) || (held !== undefined && held.personId !== ctx.me.id && held.until > ctx.at);
}

export function takeHandle(ctx: UserCtx, handle: string | null): void {
  const { handle: old = null, handleAt } = ctx.me;
  if (handle === old) return;
  if (handle !== null) {
    if (isTaken(ctx, handle)) fail('conflict', { reason: 'taken', id: null });
    // One of my own that I gave up may come back at once.
    const mine = ctx.db.get('handles', handle)?.personId === ctx.me.id;
    const next = handleAt === undefined || mine ? 0 : ms(handleAt) + HANDLE.changeDays * DAY;
    if (next > ctx.now) fail('too_soon', { nextAt: iso(next) });
    ctx.db.remove('handles', handle);
  }
  if (old !== null) ctx.db.put('handles', { id: old, personId: ctx.me.id, until: iso(ctx.now + HANDLE.holdDays * DAY) });
  // Giving it up does not start the clock again, otherwise a change of mind would cost another two weeks.
  ctx.me = ctx.db.patch('people', ctx.me.id, { handle, ...(handle === null ? {} : { handleAt: ctx.at }) });
}
