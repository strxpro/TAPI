import type { Notification, Session } from '../../contract';
import { INTERESTS, TERMS, TEXT } from '../../../config/business';
import type { InterestId } from '../../contract';
import { Check, fail, forUsers, invalid, newest, page, uniq, type Ctx, type Handlers, type UserCtx } from '../context';
import type { NotificationRow } from '../schema';
import { attach } from '../rules/files';
import { prefsOf } from '../rules/notify';
import { allFlags, meView } from '../rules/people';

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

const update = (ctx: UserCtx, change: Partial<UserCtx['me']>): void => {
  ctx.me = ctx.db.patch('people', ctx.me.id, change);
};

const notificationView = (row: NotificationRow): Notification => ({ id: row.id, kind: row.kind, title: row.title, body: row.body, at: row.at, read: row.read, link: row.link });

export const session: Handlers = {
  'session.get': sessionView,
  ...forUsers({
    'profile.acceptTerms'(ctx, { version, name, age16, offersConsent, locale }) {
      const check = new Check();
      check.oneOf('locale', locale, LOCALES);
      check.oneOf('age16', age16, [true]);
      if (typeof offersConsent !== 'boolean') check.add('offersConsent', 'required');
      const typed = check.text('name', name, TEXT.personName, { required: !ctx.me.name });
      check.done();
      if (version !== TERMS.guest) fail('conflict', { reason: 'changed', id: null });
      update(ctx, { terms: version, locale, offersConsent, name: typed || ctx.me.name });
      return sessionView(ctx);
    },
    'profile.update'(ctx, { name, avatar, locale, interests, privacy }) {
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
        const { friendsSeeVisits = ctx.me.privacy.friendsSeeVisits, inFriendsRanking = ctx.me.privacy.inFriendsRanking } = privacy;
        change.privacy = { friendsSeeVisits, inFriendsRanking };
      }
      check.done();
      // The same picture sent again is not a new one.
      if (avatar !== undefined && avatar !== ctx.me.avatar) change.avatar = avatar === null ? null : attach(ctx, 'avatar', avatar, 'avatar').ref;
      update(ctx, change);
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
      const { bookings = old.bookings, points = old.points, social = old.social, follows = old.follows, discover = old.discover } = args;
      const notify = { bookings, points, social, follows, discover };
      for (const [key, value] of Object.entries(notify)) check.oneOf(key, value, [true, false]);
      check.done();
      update(ctx, { notify });
      return notify;
    },
  }),
};
