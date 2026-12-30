import type { PlanDraft } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Empty, Word } from '../../kit';
import { router } from '../../shell/app';
import { storage } from '../../feel/bridge';
import { copy } from './copy';
import type { Stays } from './times';

/** What the day costs and how far it is, said no more exactly than we know it. */
export function useSums(draft: PlanDraft | undefined): string {
  const t = useT(copy);
  const f = useFormat();
  if (!draft?.stops.length) return '';
  const known = draft.stops.filter(({ costGrosze }) => costGrosze !== null).length;
  const cost = !known ? t('costUnknown') : t(known < draft.stops.length ? 'costAtLeast' : 'costPerson', { money: f.money(draft.costGrosze) });
  return draft.walkM > 0 ? `${cost}, ${t('walk', { distance: f.distance(draft.walkM) })}` : cost;
}

export function NoStops({ onUndo }: { onUndo?(): void }) {
  const t = useT(copy);
  return <Empty height={460} title={t('emptyPlan')} next={onUndo ? { name: t('back'), onPress: onUndo } : { name: t('again'), onPress: () => router.replace('guest.planner', {}) }}>{t('emptyPlanText')}</Empty>;
}

export const Big = ({ children, tone = 'active', busy = false, onPress, grow = 1, data }: { children: string; tone?: 'active' | 'block'; busy?: boolean; onPress(): void; grow?: number; data?: Record<`data-${string}`, string> }) => (
  <Block tone={tone} grow={grow} pad="12px 20px" className={busy ? 'k-breathe' : ''} disabled={busy} onPress={onPress} {...(data && { data })}><Word align="middle" valign="middle">{children}</Word></Block>
);

/** Lengths chosen by hand have no place on the server yet, so they stay beside the plan on this phone. */
const staysKey = (planId: string) => `tapi.plan.stays.${planId}`;
export function readStays(planId: string): Stays {
  try {
    const saved: unknown = JSON.parse(storage.get(staysKey(planId)) ?? '{}');
    if (typeof saved !== 'object' || saved === null) return {};
    return Object.fromEntries(Object.entries(saved).filter((pair): pair is [string, number] => typeof pair[1] === 'number' && pair[1] > 0));
  } catch {
    return {};
  }
}
export const keepStays = (planId: string, stays: Stays): Promise<null> => storage.set(staysKey(planId), Object.keys(stays).length ? JSON.stringify(stays) : null);
