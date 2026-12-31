/** The way round the panel: one note for every tab this person has, turned with a finger or a button, skipped at any moment. */
import { useEffect, useState } from 'react';
import { useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, PinShape, TextButton, Wait, type IconName } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { tourOf, tourSeen } from '../silnik/guide';
import { copy } from './copy';
import { useHere } from './venue';
import './help.css';

const LOOK: Partial<Record<string, readonly [IconName, number]>> = { 'biz.today': ['sun', 92], 'biz.redeem': ['ticket', 355], 'biz.offers': ['tag', 262], 'biz.bookings': ['calendar', 300], 'biz.venue': ['shop', 210] };

export default function Tour({ close }: SheetProps<'biz-tour'>) {
  const t = useT(copy);
  const locale = useLocale();
  const { venue } = useHere();
  const [at, setAt] = useState(0);
  // Seen also after „Pomiń”: it comes by itself only once.
  useEffect(() => tourSeen(), []);
  if (!venue) return <Wait height={360} blocks={[2, 1]} />;
  const steps = tourOf(venue.role, venue.plan, locale);
  const step = steps[Math.min(at, steps.length - 1)];
  if (!step) return null;
  const last = at >= steps.length - 1;
  const [icon, hue] = LOOK[step.tab] ?? ['sun', 92];
  const next = () => {
    if (last) return (close(), router.select('biz.today'));
    feel('przeskok');
    setAt(at + 1);
  };
  return (
    <div className="tr-tour" {...barwa(hue)}>
      <div className="tr-tour-pin" key={step.tab} aria-hidden="true"><PinShape size={168} tall={1.12} /><Icon name={icon} size={76} weight={1.9} /></div>
      <div aria-live="polite" key={`${step.tab}-words`} className="k-rise"><h2>{step.title}</h2><p>{step.text}</p></div>
      <div className="tr-tour-at" role="img" aria-label={`${at + 1} / ${steps.length}`}>{steps.map(({ tab }, i) => <i key={tab} data-on={i <= at || undefined} />)}</div>
      <Button onPress={next}>{t(last ? 'tourDone' : 'tourNext')}</Button>
      {last ? null : <TextButton onPress={() => close()}>{t('tourSkip')}</TextButton>}
    </div>
  );
}
