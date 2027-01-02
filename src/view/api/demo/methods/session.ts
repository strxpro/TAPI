import type { Notification, Session } from '../../contract';
import { CITIES, GOES_WITH, HEARD_FROM, INTERESTS, LIMITS, TERMS, TEXT, TOWN, cleanHandle, isHandle, oldEnough } from '../../../config/business';
import { isFace } from '../../../config/face';
import type { DateKey, InterestId } from '../../contract';
import { Check, fail, forUsers, invalid, newest, notAllowed, page, uniq, type Ctx, type Handlers, type UserCtx } from '../context';
import type { NotificationRow } from '../schema';
import { dateOf, isDate } from '../time';
import { attach } from '../rules/files';
import { takeHandle } from '../rules/handles';
import { prefsOf } from '../rules/notify';
import { allFlags, meView } from '../rules/people';
import { checkTown, townById } from '../towns';

const LOCALES = ['pl', 'en', 'it'];

export const unreadOf = (ctx: Ctx): number => (ctx.me ? ctx.db.by('notifications', 'personId', ctx.me.id).filter((row) => !row.read && row.at <= ctx.at).length : 0);

export function sessionView(ctx: Ctx): Session {
  const { me } = ctx;
  return {
    me: me ? meView(me, TERMS.guest) : null,
    hasVenues: me !== null && ctx.db.by('members', 'personId', me.id).some((row) => row.access !== 'refused' && ctx.db.get('venues', row.venueId)?.removedAt === null),
    unread: unreadOf(ctx),
    flags: allFlags(ctx),
    terms: { ...TERMS },
    now: ctx.at,
  };
}

const thisYear = (ctx: Ctx): number => Number(dateOf(ctx.now).slice(0, 4));
function checkYear(ctx: Ctx, check: Check, year: number): boolean {
  check.int('birthYear', year, 1900, thisYear(ctx));
  return check.fields.birthYear === undefined;
}

function checkBirthday(ctx: Ctx, check: Check, day: DateKey): boolean {
  const today = dateOf(ctx.now);
  if (!isDate(day) || day < '1900-01-01' || day > today) check.add('birthday', 'format');
  else if (day > `${Number(today.slice(0, 4)) - LIMITS.minAge}${today.slice(4)}`) check.add('birthday', 'too_big');
  return check.fields.birthday === undefined;
}

const update = (ctx: UserCtx, change: Partial<UserCtx['me']>): void => {
  ctx.me = ctx.db.patch('people', ctx.me.id, change);
};

const notificationView = (row: NotificationRow): Notification => ({ id: row.id, kind: row.kind, title: row.title, body: row.body, at: row.at, read: row.read, link: row.link });

export const session: Handlers = {
  'session.get': sessionView,
  ...forUsers({
    'profile.acceptTerms'(ctx, { version, name, age16, birthYear, offersConsent, locale }) {
      const check = new Check();
      check.oneOf('locale', locale, LOCALES);
      if (birthYear !== undefined) checkYear(ctx, check, birthYear);
      // An app from before the year of birth sends only `age16`. Whoever has accepted once has said it already.
      else if (ctx.me.terms === null && age16 !== true) check.add('birthYear', 'required');
      if (typeof offersConsent !== 'boolean') check.add('offersConsent', 'required');
      const typed = check.text('name', name, TEXT.personName, { required: !ctx.me.name });
      check.done();
      if (birthYear !== undefined) {
        const old = oldEnough(birthYear, thisYear(ctx), LIMITS.minAge);
        if (old === 'no') return notAllowed('age');
        if (old === 'ask' && age16 !== true) return invalid('age16', 'required');
      }
      if (version !== TERMS.guest) fail('conflict', { reason: 'changed', id: null });
      update(ctx, { terms: version, locale, offersConsent, name: typed || ctx.me.name, ...(birthYear === undefined ? {} : { birthYear }) });
      return sessionView(ctx);
    },
    'profile.update'(ctx, { name, avatar, locale, interests, privacy, handle, phone, city, town, birthYear, surname, heardFrom, goesWith, home, look, about, birthday }) {
      const check = new Check();
      const change: Partial<UserCtx['me']> = {};
      if (name !== undefined) change.name = check.text('name', name, TEXT.personName, { required: true });
      if (locale !== undefined) {
        check.oneOf('locale', locale, LOCALES);
        change.locale = locale;
      }
      if (interests !== undefined) {
        if (!Array.isArray(interests) || interests.some((id) => !(id in INTERESTS))) check.add('interests', 'unknown');
        else change.interests = uniq<InterestId>(interests);
      }
      if (privacy) {
        const { friendsSeeVisits = ctx.me.privacy.friendsSeeVisits, inFriendsRanking = ctx.me.privacy.inFriendsRanking, findableByHandle = ctx.me.privacy.findableByHandle ?? true, friendsSeePlaces = ctx.me.privacy.friendsSeePlaces ?? true } = privacy;
        change.privacy = { friendsSeeVisits, inFriendsRanking, findableByHandle, friendsSeePlaces };
        for (const [key, value] of Object.entries(change.privacy)) check.oneOf(`privacy.${key}`, value, [true, false]);
      }
      if (phone !== undefined) change.phone = check.phone('phone', phone);
      if (city !== undefined) {
        if (city !== null) check.oneOf('city', city, Object.keys(CITIES));
        change.city = city;
        // The older way to say it: whoever says „nowhere” says it about the town as well.
        change.town = city === null ? null : townById(TOWN.first);
      }
      if (town !== undefined) {
        change.town = checkTown(check, town);
        change.city = town === TOWN.first ? 'krakow' : null;
      }
      if (birthYear !== undefined) {
        if (birthYear !== null && checkYear(ctx, check, birthYear) && oldEnough(birthYear, thisYear(ctx), LIMITS.minAge) === 'no') check.add('birthYear', 'too_big');
        change.birthYear = birthYear;
        if (birthYear !== Number(ctx.me.birthday?.slice(0, 4))) change.birthday = null;
      }
      if (birthday !== undefined) {
        change.birthday = birthday;
        if (birthday !== null && checkBirthday(ctx, check, birthday)) change.birthYear = Number(birthday.slice(0, 4));
      }
      if (surname !== undefined) change.surname = surname === null ? null : check.text('surname', typeof surname === 'string' ? surname.replace(/\s+/g, ' ') : surname, TEXT.personName) || null;
      if (heardFrom !== undefined) {
        if (heardFrom !== null) check.oneOf('heardFrom', heardFrom, HEARD_FROM);
        change.heardFrom = heardFrom;
      }
      if (about !== undefined) change.about = check.optional('about', about, TEXT.groupAbout);
      if (look !== undefined) {
        if (look !== null && !isFace(look)) check.add('look', 'format');
        change.look = look;
        // Worn at once; without it the letter comes back, but a photograph stays.
        if (look !== null || isFace(ctx.me.avatar)) change.avatar = look;
      }
      if (goesWith !== undefined) {
        if (goesWith !== null) check.oneOf('goesWith', goesWith, GOES_WITH);
        change.goesWith = goesWith;
      }
      if (home !== undefined) change.home = checkTown(check, home, 'home');
      const nick = typeof handle === 'string' ? cleanHandle(handle) : null;
      if (nick !== null && !isHandle(nick)) check.add('handle', 'format');
      check.done();
      // The same picture sent again is not a new one.
      if (look === undefined && avatar !== undefined && avatar !== ctx.me.avatar) change.avatar = avatar === null ? null : attach(ctx, 'avatar', avatar, 'avatar').ref;
      update(ctx, change);
      if (handle !== undefined) takeHandle(ctx, nick);
      return meView(ctx.me, TERMS.guest);
    },
    'profile.setOffersConsent'(ctx, { granted }) {
      const check = new Check();
      check.oneOf('granted', granted, [true, false]);
      check.done();
      update(ctx, { offersConsent: granted });
      return meView(ctx.me, TERMS.guest);
    },
    'push.register'(ctx, { token, platform }) {
      const check = new Check();
      const id = check.text('token', token, 400, { required: true });
      check.oneOf('platform', platform, ['ios', 'android']);
      check.done();
      ctx.db.put('push', { id, personId: ctx.me.id, platform });
      return { ok: true };
    },
    'push.unregister'(ctx, { token }) {
      if (ctx.db.get('push', token)?.personId === ctx.me.id) ctx.db.remove('push', token);
      return { ok: true };
    },
    'inbox.list'(ctx, args) {
      const rows = ctx.db.by('notifications', 'personId', ctx.me.id).filter((row) => row.at <= ctx.at).sort(newest((row) => row.at));
      return page(rows, args, (row) => row.id, notificationView);
    },
    'inbox.markRead'(ctx, { ids }) {
      if (ids !== 'all' && !Array.isArray(ids)) return invalid('ids', 'format');
      for (const row of ctx.db.by('notifications', 'personId', ctx.me.id)) {
        if (!row.read && row.at <= ctx.at && (ids === 'all' || ids.includes(row.id))) ctx.db.patch('notifications', row.id, { read: true });
      }
      return { unread: unreadOf(ctx) };
    },
    'inbox.prefs': (ctx) => prefsOf(ctx.me),
    'inbox.setPrefs'(ctx, args) {
      const check = new Check();
      const old = prefsOf(ctx.me);
      const { bookings = old.bookings, points = old.points, social = old.social, follows = old.follows, discover = old.discover, news = old.news } = args;
      const notify = { bookings, points, social, follows, discover, news };
      for (const [key, value] of Object.entries(notify)) check.oneOf(key, value, [true, false]);
      check.done();
      update(ctx, { notify });
      return notify;
    },
  }),
};
