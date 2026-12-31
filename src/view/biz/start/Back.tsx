/** Holding the arrow: where else it can go. */
import { useT } from '../../i18n/core';
import { SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { HUE, Way } from '../dzis/Sun';
import { copy } from './copy';

export default function Back({ params, close }: SheetProps<'start-back'>) {
  const t = useT(copy);
  return (
    <>
      <SheetHead title={t('backTitle')} />
      {params.first ? null : <Way icon="back" hue={HUE.guests} onPress={() => close('step')}>{t('backStep')}</Way>}
      {params.first ? null : <Way icon="refresh" hue={HUE.coupons} sub={t('backClearText')} onPress={() => close('clear')}>{t('backClear')}</Way>}
      <Way icon="map" hue={HUE.scans} sub={t('backOutText')} onPress={() => close('out')}>{t('backOut')}</Way>
    </>
  );
}
