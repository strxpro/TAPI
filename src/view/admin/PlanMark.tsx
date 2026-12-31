/** The plan of a venue for the team: the same ring as in the panel of the firm, the days inside it and always the word beside. */
import { data } from '../api';
import type { PlanId, PlanState } from '../api/contract';
import { leftOf, PLAN_HUE } from '../biz/plan/left';
import { Ring } from '../biz/plan/Ring';
import { useFormat, useT } from '../i18n/core';
import { barwa } from '../theme';
import { copy } from './lokale/copy';
import './plan-mark.css';

export interface PlanLine { plan: PlanId; by: PlanState['by']; until: string | null; since?: string | null; renew?: boolean }

/** „próba do 2 lut”, „do 2 lut, nie przedłuża”; BASE has no end and says nothing. */
export function usePlanWords(): (line: PlanLine) => string {
  const t = useT(copy);
  const f = useFormat();
  return ({ by, until, renew }) => (by === 'free' || !until ? '' : `${t(by === 'trial' ? 'trial' : 'until', { when: f.date(until, 'short') })}${by === 'paid' && renew === false ? `, ${t('noRenew')}` : ''}`);
}

/** `days` beyond ninety would only be a long number: the ring says it. */
export function PlanMark({ line, size = 38 }: { line: PlanLine; size?: number }) {
  const left = leftOf({ ...line, since: line.since ?? null }, data.serverNow());
  return (
    <span className="pm" data-free={line.plan === 'base' || undefined} data-soon={left?.soon || undefined} aria-hidden="true" {...barwa(PLAN_HUE[line.plan])}>
      {left ? <i><Ring size={size} by={line.by} left={left} />{left.days < 100 ? <small>{left.days}</small> : null}</i> : null}
      <b>{line.plan.toUpperCase()}</b>
    </span>
  );
}
