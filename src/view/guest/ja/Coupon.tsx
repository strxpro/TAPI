import { useEffect, type CSSProperties } from 'react';
import { useCountdown } from '../../api';
import type { Claim } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Icon, PodpisLokalu, Rzecz } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { copy } from './copy';

/** A coupon that is running: what for, how long still, and the way to show it. */
export function Coupon({ claim, onOver }: { claim: Claim; onOver(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  const over = left <= 0;
  useEffect(() => { if (over) onOver(); }, [over, onOver]);
  if (over) return null;
  const whole = Math.max(1, Date.parse(claim.expiresAt) - Date.parse(claim.createdAt));
  return (
    <article className="me-coupon" data-morph={`claim-${claim.id}`} {...barwa(claim.venue)}>
      <header><div><h2>{f.pick(claim.title)}</h2><PodpisLokalu venue={claim.venue} size={30} /></div><Rzecz picture={claim.venue.cover} kind={claim.venue.kind} size={92} /></header>
      <p role="timer"><Icon name="clock" size={18} weight={2.4} />{t('left', { time: f.countdown(left) })}</p>
      <i style={{ '--part': Math.min(1, left / whole) } as CSSProperties} />
      <footer>{claim.code ? <b>{claim.code.slice(0, 3)} {claim.code.slice(3)}</b> : null}<Button size="small" onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)}>{t('showAtVenue')}</Button></footer>
    </article>
  );
}
