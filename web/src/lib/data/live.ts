import 'server-only';
import { rpc } from './rpc';
import type { SiteData, SiteRead } from './types';

/** Seconds. „Otwarte teraz” is counted by the database, so nothing that shows it may live long. */
const KEEP: Record<SiteRead, number> = {
  'venues.get': 60,
  'venues.list': 60,
  'venues.menu': 300,
  'events.list': 300,
  'events.get': 60,
  'reviews.list': 300,
  // Codes can be replaced and invitations taken back at any moment.
  'tap.preview': 30,
  'invites.preview': 0,
  'talks.preview': 0,
  'plans.get': 0,
};

export const live: SiteData = {
  mode: 'live',
  read: (method, args) => rpc(method, args, { keep: KEEP[method] }),
};
