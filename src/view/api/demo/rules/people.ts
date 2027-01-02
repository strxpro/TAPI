/** Accounts, points and the settling of things whose time has passed. */
import type { FlagKey, Flags, Id, LevelProgress, Me, Person, Points, Streak, TownRef, VenueRole } from '../../contract';
import { LEVELS, POINTS } from '../../../config/business';
import type { LedgerRow, MemberRow, PersonRow, TapRow } from '../schema';
import { notAllowed, type Ctx } from '../context';
import { inTown } from '../towns';
import { DAY, addDays, dateOf, daysBetween, instant, iso, mondayOf, ms } from '../time';

export const DELETED_NAME = '—';

export const personView = (row: PersonRow): Person => ({ id: row.id, name: row.name, avatar: row.avatar });

export const meView = (row: PersonRow, termsVersion: string): Me => ({
  ...personView(row),
  email: row.email,
  locale: row.locale,
  interests: row.interests,
  createdAt: row.createdAt,
  termsAccepted: row.terms === termsVersion,
  offersConsent: row.offersConsent,
  privacy: { findableByHandle: true, friendsSeePlaces: true, ...row.privacy },
  isAdmin: row.isAdmin,
  blocked: row.blocked,
  deletion: row.deletion,
  handle: row.handle ?? null,
  phone: row.phone ?? null,
  city: row.city ?? null,
  town: row.town ?? null,
  birthYear: row.birthYear ?? null,
  surname: row.surname ?? null,
  heardFrom: row.heardFrom ?? null,
  look: row.look ?? null,
  about: row.about ?? null,
  // The year may have been said again since, with new terms.
  birthday: row.birthday && Number(row.birthday.slice(0, 4)) === row.birthYear ? row.birthday : null,
  goesWith: row.goesWith ?? null,
  home: row.home ?? null,
});

/** The person chose to go in 30 days: until then nobody meets them and nothing arrives. */
export const isAsleep = (row: PersonRow): boolean => row.deletion?.why === 'chosen';

/* ─── switches ─── */

export const FLAGS: readonly FlagKey[] = ['bookings', 'planner', 'stories', 'friends', 'rooms', 'room_photos', 'reviews', 'menu_scan', 'vip', 'biz_signup', 'google'];
export const flagOn = (ctx: Ctx, key: FlagKey): boolean => ctx.db.get('flags', key)?.on ?? (key !== 'menu_scan' && key !== 'google');
export const allFlags = (ctx: Ctx): Flags => Object.fromEntries(FLAGS.map((key) => [key, flagOn(ctx, key)])) as Flags;
export const needFlag = (ctx: Ctx, key: FlagKey): void => {
  if (!flagOn(ctx, key)) notAllowed('off');
};

/* ─── membership ─── */

export const memberOf = (ctx: Ctx, venueId: Id, personId: Id | undefined): MemberRow | undefined =>
  personId === undefined ? undefined : ctx.db.by('members', 'personId', personId).find((row) => row.venueId === venueId && row.access === 'active');
export const roleIn = (ctx: Ctx, venueId: Id): VenueRole | null => (ctx.me ? (memberOf(ctx, venueId, ctx.me.id)?.role ?? null) : null);

/* ─── points ─── */

const FROM_TAPS: ReadonlySet<LedgerRow['reason']> = new Set(['visit', 'first_visit', 'streak']);
const sum = (rows: readonly LedgerRow[]): Points => rows.reduce((total, row) => total + row.points, 0);

export const balanceOf = (ctx: Ctx, personId: Id): Points => sum(ctx.db.by('ledger', 'personId', personId));
/** From taps alone; `since` for the ranking of a month. */
/** Did it happen in this town? Without a town everything did. */
export function isIn(ctx: Ctx, venueId: Id | null, town: TownRef | null | undefined): boolean {
  if (!town) return true;
  const venue = venueId === null ? undefined : ctx.db.get('venues', venueId);
  return venue !== undefined && inTown(venue, town);
}
export const earnedBy = (ctx: Ctx, personId: Id, since = '', town?: TownRef | null): Points =>
  sum(ctx.db.by('ledger', 'personId', personId).filter((row) => FROM_TAPS.has(row.reason) && row.at >= since && isIn(ctx, row.venueId, town)));

export function levelFor(earned: Points): LevelProgress {
  const reached = LEVELS.filter(({ from }) => earned >= from);
  const next = LEVELS[reached.length];
  return { level: reached.at(-1)?.level ?? 1, earned, toNext: next ? next.from - earned : null };
}

/** Real visits: the team trying its own stand does not count. */
export const visitsOf = (ctx: Ctx, personId: Id): TapRow[] =>
  ctx.db.by('taps', 'personId', personId).filter((tap) => !tap.test).sort((a, b) => (a.at < b.at ? -1 : 1));

export function streakOf(visits: readonly TapRow[], now: number): Streak {
  const week = (at: number): number => Math.floor(daysBetween('1970-01-05', mondayOf(dateOf(at))) / 7);
  const weeks = [...new Set(visits.map((tap) => week(ms(tap.at))))].sort((a, b) => a - b);
  const current = week(now);
  let best = 0;
  let run = 0;
  let previous = -2;
  for (const one of weeks) {
    run = one === previous + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = one;
  }
  const thisWeek = previous === current;
  const alive = thisWeek || previous === current - 1;
  if (!alive) return { weeks: 0, thisWeek: false, best, endsAt: null };
  const breaks = addDays(mondayOf(dateOf(now)), thisWeek ? 14 : 7);
  return { weeks: run, thisWeek, best, endsAt: iso(instant(breaks, '00:00')) };
}

/** What a tap that is the first of its week adds. */
export function streakBonus(before: Streak): Points {
  const weeks = before.thisWeek ? 0 : before.weeks + 1;
  return weeks < 2 ? 0 : Math.min(POINTS.streakMax, POINTS.streakPerWeek * weeks);
}

/* ─── lifetime of small things ─── */

export const olderThan = (ctx: Ctx, days: number): string => iso(ctx.now - days * DAY);
