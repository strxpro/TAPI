import type { AuditEntry, FlagKey, StandOrderStatus } from '../../api/contract';
import { useLocale, useT, type T } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import type { Press } from '../../kit';
import { router } from '../../shell/app';
import { copy as flagCopy } from '../biznes/flagCopy';
import { copy } from './copy';

export interface Story {
  /** „Punkty: K••••• Z.” */
  what: string;
  /** What was written down with it, in words, or "". */
  why: string;
  /** To the thing it is about. `null` = it has no screen of its own. */
  open: ((press?: Press) => void) | null;
}
type Key = Exclude<keyof typeof copy.pl, 'about' | 'decideReport' | 'contactReport'>;

const DEEDS: Record<string, Key> = {
  'admin.people.reveal': 'reveal', 'admin.people.adjustPoints': 'points', 'admin.people.block': 'block', 'admin.people.unblock': 'unblock',
  'admin.venues.create': 'venueCreate', 'admin.venues.saveListed': 'venueListed', 'admin.venues.suspend': 'venueSuspend', 'admin.venues.restore': 'venueRestore', 'admin.venues.setPlan': 'venuePlan',
  'biz.plan.startTrial': 'venueTrial', 'biz.venues.submit': 'venueSubmit', 'biz.venues.remove': 'venueRemove',
  'admin.queue.decide': 'decide', 'admin.queue.reveal': 'contact', 'admin.queue.undo': 'undo', 'admin.stands.update': 'stand',
  'admin.broadcast.send': 'broadcast', 'admin.broadcast.cancel': 'broadcastOff', 'admin.events.save': 'eventSave', 'admin.events.cancel': 'eventOff',
  'admin.spots.save': 'spotSave', 'admin.spots.remove': 'spotOff', 'admin.business.setGoal': 'goal',
};

function wayTo({ type, id }: AuditEntry['target']): Story['open'] {
  if (type === 'flag') return (press) => router.push('admin.flags', {}, press);
  if (!id) return null;
  if (type === 'venue') return (press) => router.push('admin.venue', { venueId: id }, press);
  if (type === 'person') return (press) => router.push('admin.person', { personId: id }, press);
  if (type === 'event') return (press) => router.push('admin.event-edit', { eventId: id }, press);
  if (type === 'spot') return (press) => router.push('admin.spot-edit', { spotId: id }, press);
  if (type === 'stand_order') return (press) => router.push('admin.stands', {}, press);
  if (type === 'broadcast') return (press) => router.push('admin.broadcasts', {}, press);
  return null;
}

/** From a line of the log to a sentence a person would say. */
export function useStory(): (entry: AuditEntry) => Story {
  const t = useT(copy) as T<typeof copy.pl>;
  const flags = useT(flagCopy);
  const words = glossary[useLocale()];
  return ({ action, target, note }) => {
    const open = action === 'biz.venues.remove' ? null : wayTo(target);
    const say = (key: Key, who = target.label) => t(key, { who } as never);
    if (action === 'admin.people.setAdmin') return { what: say(note === '+' ? 'adminOn' : 'adminOff'), why: '', open };
    if (action === 'admin.flags.set') return { what: say(note === 'on' ? 'flagOn' : 'flagOff', flags(target.label as FlagKey)), why: '', open };
    if (action === 'admin.queue.decide' && target.type === 'report') return { what: t('decideReport'), why: note ?? '', open };
    if (action === 'admin.queue.reveal' && target.type === 'report') return { what: t('contactReport'), why: '', open };
    if (action === 'admin.stands.update') {
      // The note begins with the new state: "shipped", "cancelled. Bo tak".
      const [state = '', ...rest] = (note ?? '').split('. ');
      return { what: say('stand'), why: [words.standOrder[state as StandOrderStatus] ?? state, ...rest].filter(Boolean).join('. '), open };
    }
    const key = DEEDS[action] ?? (action.startsWith('biz.') ? 'fix' : 'other');
    return { what: say(key), why: note ?? '', open };
  };
}
