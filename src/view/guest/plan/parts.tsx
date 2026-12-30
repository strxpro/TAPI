import type { CSSProperties, ReactNode } from 'react';
import type { PlanDraft } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Count, Empty, Eyebrow, Icon } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';

/** What the day costs and how far it is, said no more exactly than we know it. */
export function Cost({ draft }: { draft: PlanDraft | undefined }) {
  const t = useT(copy);
  const f = useFormat();
  if (!draft?.stops.length) return null;
  const { costGrosze, walkM, request: { budgetGrosze } } = draft;
  const known = draft.stops.filter((stop) => stop.costGrosze !== null).length;
  const all = known === draft.stops.length;
  const left = budgetGrosze === null ? null : budgetGrosze - costGrosze;
  // The words around the number come from the sentence of each language.
  const [before = '', after = ''] = t(all ? 'costPerson' : 'costAtLeast', { money: '|' }).split('|');
  return (
    <section className="pl-card pl-cost">
      <div>
        <div>
          <Eyebrow>{t('costLabel')}</Eyebrow>
          {known ? <p className="pl-total"><span>{before.trim()} </span><b><Count value={costGrosze} format={(value) => f.money(value)} /></b><span> {after.trim()}</span></p> : <p className="pl-total"><b>{t('costUnknown')}</b></p>}
          {budgetGrosze !== null ? <small>{t('ofBudget', { money: f.money(budgetGrosze) })}</small> : null}
        </div>
        {left && known && (all || left < 0) ? <p className="pl-left"><b>{f.money(Math.abs(left))}</b><small>{t(left < 0 ? 'overBudget' : 'leftFor')}</small></p> : null}
      </div>
      {budgetGrosze !== null && budgetGrosze > 0 ? <div className="pl-track" style={{ '--part': Math.min(1, costGrosze / budgetGrosze) } as CSSProperties}><i /></div> : null}
      {walkM > 0 ? <p className="pl-walk"><Icon name="walk" size={15} />{t('walk', { distance: f.distance(walkM) })}</p> : null}
    </section>
  );
}

export function NoStops({ onUndo }: { onUndo?(): void }) {
  const t = useT(copy);
  return <Empty title={t('emptyPlan')} next={onUndo ? { name: t('back'), onPress: onUndo } : { name: t('again'), onPress: () => router.replace('guest.planner', {}) }}>{t('emptyPlanText')}</Empty>;
}

/** The day and its hours over the timeline. */
export const DayLine = ({ children, end }: { children: ReactNode; end: ReactNode }) => <div className="pl-day"><h2 className="k-eyebrow">{children}</h2><b>{end}</b></div>;
