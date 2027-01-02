/** „Pomagaj ulepszać TAPI”: the counters of use, on or off for this phone. For „Ustawienia”. */
import { useUsage } from '../../api/usage';
import { useT } from '../../i18n/core';
import { SwitchRow } from '../../kit';
import { copy } from './copy';

export function Pomagaj() {
  const t = useT(copy);
  const [on, turn] = useUsage();
  return <SwitchRow value={on} onChange={turn} sub={t(on ? 'helpOn' : 'helpOff')}>{t('help')}</SwitchRow>;
}
