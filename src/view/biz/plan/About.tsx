/** What the plan of this place gives, for somebody who cannot change it. */
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, SheetHead, Text } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { useHere } from '../dzis/venue';
import { copy } from './copy';
import { PLAN_HUE } from './left';
import './plan.css';

export default function About({ close }: SheetProps<'biz-plan-about'>) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  const { venue } = useHere();
  if (!venue) return null;
  return (
    <div className="bp-tell" {...barwa(PLAN_HUE[venue.plan])}>
      <SheetHead title={`${venue.plan.toUpperCase()}, ${venue.name}`} />
      <p>{words.plan[venue.plan].line}</p>
      <Text kind="small">{t('ownerOnly')}</Text>
      <Button onPress={() => close()}>{words.buttons.close}</Button>
    </div>
  );
}
