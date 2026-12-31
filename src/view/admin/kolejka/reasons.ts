/** Three likely reasons for each decision: a word for the block and the sentence that the person reads. */
import type { DecisionReason, QueueItem, ReportReason } from '../../api/contract';
import type { ReasonKey } from './copy';

export interface Reason {
  reason: DecisionReason;
  word: ReasonKey;
  text: ReasonKey;
}
const R = {
  noProof: { reason: 'no_proof', word: 'rNoProof', text: 'rNoProofText' },
  duplicate: { reason: 'duplicate', word: 'rDuplicate', text: 'rDuplicateText' },
  notVenue: { reason: 'not_a_venue', word: 'rNotVenue', text: 'rNotVenueText' },
  wrong: { reason: 'wrong_data', word: 'rWrong', text: 'rWrongText' },
  taken: { reason: 'duplicate', word: 'rTaken', text: 'rTakenText' },
  fine: { reason: 'other', word: 'rFine', text: 'rFineText' },
  unknown: { reason: 'other', word: 'rUnknown', text: 'rUnknownText' },
  opinion: { reason: 'other', word: 'rOpinion', text: 'rOpinionText' },
  fake: { reason: 'fake', word: 'rFake', text: 'rFakeText' },
  offensive: { reason: 'offensive', word: 'rOffensive', text: 'rOffensiveText' },
  privacy: { reason: 'privacy', word: 'rPrivacy', text: 'rPrivacyText' },
  alcohol: { reason: 'alcohol', word: 'rAlcohol', text: 'rAlcoholText' },
  spam: { reason: 'spam', word: 'rSpam', text: 'rSpamText' },
  illegal: { reason: 'illegal', word: 'rIllegal', text: 'rIllegalText' },
  closed: { reason: 'wrong_data', word: 'rClosed', text: 'rClosedText' },
  noMoney: { reason: 'other', word: 'rNoMoney', text: 'rNoMoneyText' },
  address: { reason: 'wrong_data', word: 'rAddress', text: 'rAddressText' },
  resigned: { reason: 'other', word: 'rResigned', text: 'rResignedText' },
  invoice: { reason: 'wrong_data', word: 'rInvoice', text: 'rInvoiceText' },
  hasOne: { reason: 'duplicate', word: 'rHasOne', text: 'rHasOneText' },
  fixed: { reason: 'wrong_data', word: 'rFixed', text: 'rFixedText' },
  terms: { reason: 'terms', word: 'rTerms', text: 'rTermsText' },
} as const satisfies Record<string, Reason>;

const REPORTED: Record<ReportReason, Reason> = {
  wrong_info: R.fixed, closed_for_good: R.closed, offensive: R.offensive, spam: R.spam, fake: R.fake, alcohol: R.alcohol, privacy: R.privacy, illegal: R.illegal,
  coupon_refused: R.terms, wrong_photos: R.fixed, take_down: R.resigned, other: R.terms,
};
const first = (one: Reason, ...rest: Reason[]): Reason[] => [one, ...rest.filter((other) => other !== one)].slice(0, 3);

/** `similar`: a venue like this one is on the map already, so that reason goes first. */
export function reasonsFor(item: QueueItem, approve: boolean, similar = false): Reason[] {
  switch (item.kind) {
    case 'venue':
      return similar ? [R.duplicate, R.noProof, R.notVenue] : [R.noProof, R.duplicate, R.notVenue];
    case 'venue_claim':
      return [R.noProof, R.taken, R.wrong];
    case 'venue_change':
      return [R.wrong, R.fake, R.duplicate];
    case 'report':
      if (approve) return first(REPORTED[item.report.reason], R.fake, R.offensive, R.privacy);
      return item.report.target === 'review' ? [R.fine, R.unknown, R.opinion] : [R.fine, R.unknown];
    case 'stand_order':
      return [R.noMoney, R.address, R.hasOne];
    case 'billing':
      return [R.noMoney, R.invoice, R.resigned];
    case 'account_deletion':
      return [];
  }
}

export const SUSPEND: Reason[] = [R.terms, R.alcohol, R.closed];
/** The matter needs a sentence for the person it concerns. */
export const asksWhy = (item: QueueItem, approve: boolean): boolean => (item.kind === 'report' ? true : item.kind !== 'account_deletion' && !approve);
