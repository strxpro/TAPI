import type { Id } from '../../api/contract';
import { useQuery } from '../../api';
import { useT } from '../../i18n/core';
import { feel } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';
import './dzis.css';

/** What the venue pays for, „próba” while it is free. Only the owner may ask, so only the owner sees it. */
export function PlanBadge({ venueId, owner }: { venueId: Id; owner: boolean }) {
  const t = useT(copy);
  const plan = useQuery('biz.plan.get', { venueId }, { enabled: owner && venueId !== '' }).data;
  if (!owner || !plan) return null;
  const name = plan.plan.toUpperCase();
  const trial = plan.by === 'trial';
  return (
    <button type="button" className="dz-plan" data-press="" aria-label={t('plan', { plan: trial ? t('trialBadge', { plan: name }) : name })} onPointerDown={() => feel('dotyk')} onClick={() => router.push('biz.plan')}>
      <b>{name}</b>{trial ? <small>{t('trialShort')}</small> : null}
    </button>
  );
}
