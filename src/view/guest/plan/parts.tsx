import type { PlanDraft } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Empty, Word } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';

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
