/** How much of the plan is left, for the ring round the sign, the line of days and the list of the panel. No React. */
import type { PlanId, PlanState } from '../../api/contract';
import { TRIAL } from '../../config/business';

const DAY = 86_400_000;
/** Pieces of the ring and of the line: a trial loses one every day. */
export const PIECES = 30;
/** From here on it is worth a glance, and the list of the panel calls it „kończy się”. */
export const SOON = 7;
/** The colour of a plan, the same in the plate, on its own screen and in the panel of TAPI. */
export const PLAN_HUE: Record<PlanId, number> = { base: 210, pro: 37, vip: 330 };

export interface Left {
  /** Whole days still to come, today counted: 0 = it ends within the hour that runs. */
  days: number;
  /** Of how many. */
  total: number;
  /** 0 to 1. */
  share: number;
  /** Pieces that still shine, of `PIECES`. */
  pieces: number;
  soon: boolean;
}

/** `null` = nothing runs out: BASE is free and has no end. */
export function leftOf({ by, until, since }: Pick<PlanState, 'by' | 'until' | 'since'>, now: number): Left | null {
  if (by === 'free' || !until) return null;
  const end = Date.parse(until);
  const days = Math.max(0, Math.ceil((end - now) / DAY));
  // An older engine does not say when it began: then the usual period that would hold it.
  const total = since ? Math.max(1, Math.round((end - Date.parse(since)) / DAY)) : by === 'trial' ? TRIAL.days : days <= 31 ? 30 : days <= 92 ? 91 : 365;
  const share = Math.min(1, Math.max(0, (end - now) / DAY / total));
  return { days, total, share, pieces: Math.min(PIECES, Math.max(0, Math.ceil(share * PIECES - 1e-6))), soon: days <= SOON };
}

/** Which day a place on the line means: 0 = the first, 1 = the last. */
export const dayAt = (part: number, since: number, until: number): number => since + Math.min(1, Math.max(0, part)) * (until - since);
