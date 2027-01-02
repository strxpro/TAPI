/** The counters of use: only how many times, on which day, in which town. */
import { USAGE } from '../../../config/business';
import { Check, type Handlers } from '../context';
import { isPublic } from '../rules/venues';
import { workDayOf } from '../time';
import { checkTown, townHere } from '../towns';

export const usage: Handlers = {
  'usage.add'(ctx, { town, lines }) {
    const check = new Check();
    const where = checkTown(check, town);
    if (!Array.isArray(lines)) check.add('lines', 'format');
    else if (!lines.length || lines.length > USAGE.lines) check.add('lines', lines.length ? 'too_long' : 'required');
    else {
      const known: readonly unknown[] = [...USAGE.screens, ...USAGE.steps];
      const acts: readonly unknown[] = USAGE.acts;
      if (lines.some(({ at, act, n }) => !known.includes(at) || !acts.includes(act) || !Number.isInteger(n) || n < 1 || n > USAGE.most)) check.add('lines', 'unknown');
    }
    check.done();
    // One guest in a village would be that village: only towns with places of ours are written down.
    const ours = where && ctx.db.all('venues').some((venue) => isPublic(venue) && townHere(venue).id === where.id) ? where.id : '';
    const date = workDayOf(ctx.now);
    for (const { at, act, n } of lines) {
      const id = [date, ours, at, act].join('|');
      ctx.db.put('usage', { id, date, town: ours, at, act, n: (ctx.db.get('usage', id)?.n ?? 0) + n });
    }
    return { ok: true };
  },
};
