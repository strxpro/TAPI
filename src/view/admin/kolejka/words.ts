/** What stands on the card of every kind of matter: the question, the two answers, what has happened. */
import type { QueueItem } from '../../api/contract';
import type { T } from '../../i18n/core';
import type { IconName } from '../../kit';
import type { copy } from './copy';

export interface MatterWords {
  ask: string;
  yes: string;
  no: string;
  /** Said only after the server has done it. */
  didYes: string;
  didNo: string;
}
type Say = T<(typeof copy)['pl']>;

export const ICONS: Record<QueueItem['kind'], IconName> = {
  venue: 'shop', venue_claim: 'user', venue_change: 'edit', report: 'flag', stand_order: 'stand', billing: 'money', account_deletion: 'trash',
};

/** One colour for one kind of matter, on the deck and in the list. */
export const HUES: Record<QueueItem['kind'], number> = { report: 355, venue: 92, venue_claim: 330, venue_change: 210, stand_order: 37, billing: 125, account_deletion: 300 };

/** „Głosówka”, „Naklejki”, „Nowy lokal”: what lies on the table. */
export function whatOf(item: QueueItem, t: Say): string {
  if (item.kind === 'stand_order' && item.order.kind === 'stickers') return t('what_stickers');
  if (item.kind !== 'report') return t(`kind_${item.kind}`);
  const { target, social, voice } = item.report;
  return t(voice && !social ? 'what_voice' : `what_${social ?? target}`);
}

/** Whom or what it is about, for a row of the list. */
export function nameOf(item: QueueItem, t: Say, money: (grosze: number) => string): string {
  switch (item.kind) {
    case 'venue':
    case 'venue_claim':
    case 'venue_change':
      return item.venue.name;
    case 'report':
      return item.report.venue?.name ?? wordsOf(item, t).ask.replace('\n', ' ');
    case 'stand_order':
      return item.order.venue.name;
    case 'billing':
      return `${item.venue.name}, ${money(item.request.priceGrosze)}`;
    case 'account_deletion':
      return item.person.name;
  }
}

export function wordsOf(item: QueueItem, t: Say): MatterWords {
  const both = { yes: t('yes'), no: t('no') };
  switch (item.kind) {
    case 'venue':
      return item.venue.status === 'suspended'
        ? { ask: t('askBack', { name: item.venue.name }), ...both, didYes: t('didBack'), didNo: t('didBackNo') }
        : { ask: t('askVenue', { name: item.venue.name }), ...both, didYes: t('didVenue'), didNo: t('didVenueNo') };
    case 'venue_claim':
      return { ask: t('askClaim', { name: item.venue.name }), ...both, didYes: t('didClaim'), didNo: t('didClaimNo') };
    case 'venue_change':
      return { ask: item.venue.pendingChange?.name ? t('askChangeName') : t('askChangePlace'), ...both, didYes: t('didChange'), didNo: t('didChangeNo') };
    case 'report': {
      const { target, reason, social, voice } = item.report;
      if (reason === 'wrong_info' || reason === 'wrong_photos') return { ask: t('askFixed'), ...both, didYes: t('didFixed'), didNo: t('didKeep') };
      const keep = { no: t('keep'), didNo: t('didKeep') };
      if (social === 'group') return { ask: t('askGroup'), yes: t('hide'), didYes: t('didHide'), ...keep };
      if (reason === 'take_down') return { ask: t('askTakeDown'), yes: t('takeDown'), didYes: t('didTakeDown'), ...keep };
      if (target === 'venue') return { ask: t('askSuspend'), ...both, didYes: t('didSuspend'), didNo: t('didKeep') };
      if (target === 'person') return { ask: t('askPerson'), ...both, didYes: t('didBlock'), didNo: t('didKeep') };
      const ask = { review: 'askReview', story: 'askStory', offer: 'askOffer', event: 'askEvent', room_message: 'askMessage', room_photo: 'askPhoto' } as const;
      return { ask: t(social === 'capsule_thing' ? 'askThing' : voice ? 'askVoice' : social === 'moment' ? 'askMoment' : ask[target]), yes: t('remove'), didYes: t('didRemove'), ...keep };
    }
    case 'stand_order': {
      const count = item.order.quantity;
      if (item.order.kind === 'stickers') {
        return item.order.status === 'requested'
          ? { ask: t('askStickers', { count }), yes: t('yes'), no: t('cancel'), didYes: t('didMake'), didNo: t('didCancel') }
          : { ask: t('askSentStickers'), yes: t('yes'), no: t('cancel'), didYes: t('didShip'), didNo: t('didCancel') };
      }
      return item.order.status === 'requested'
        ? { ask: t('askMake', { count }), yes: t('yes'), no: t('cancel'), didYes: t('didMake'), didNo: t('didCancel') }
        : { ask: t('askShip', { count }), yes: t('yes'), no: t('cancel'), didYes: t('didShip'), didNo: t('didCancel') };
    }
    case 'billing': {
      const plan = item.request.plan.toUpperCase();
      return { ask: t('askPlan', { plan }), ...both, didYes: t('didPlan', { plan }), didNo: t('didPlanNo') };
    }
    case 'account_deletion':
      return { ask: t('askDelete'), yes: t('remove'), no: t('later'), didYes: t('didDelete'), didNo: '' };
  }
}
