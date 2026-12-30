import { useRef, type CSSProperties } from 'react';
import { useCountdown } from '../../api';
import type { Claim } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Icon } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';

/** A coupon that is running: what for, how long still, and the way to show it. */
export function Coupon({ claim, onOver }: { claim: Claim; onOver(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  const told = useRef(false);
  const whole = Math.max(1, Date.parse(claim.expiresAt) - Date.parse(claim.createdAt));
  if (left <= 0 && !told.current) {
    told.current = true;
    queueMicrotask(onOver);
  }
  if (left <= 0) return null;
  return (
    <article className="me-coupon" data-morph={`claim-${claim.id}`}>
      <header><h3>{f.pick(claim.title)}</h3><span role="timer"><Icon name="clock" size={14} weight={2} />{f.countdown(left)}</span></header>
      <p>{claim.venue.name}</p>
      <i style={{ '--part': Math.min(1, left / whole) } as CSSProperties} />
      <footer>{claim.code ? <b>{claim.code.slice(0, 3)} {claim.code.slice(3)}</b> : null}<Button size="small" look="ink" onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)}>{t('showAtVenue')}</Button></footer>
    </article>
  );
}
