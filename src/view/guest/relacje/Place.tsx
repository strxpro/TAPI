import { useT } from '../../i18n/core';
import { SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Lista } from '../rozmowa/parts';
import { Places } from '../rozmowa/Pick';
import '../rozmowa/talk.css';
import { copy } from './copy';

export default function Place({ close }: SheetProps<'moment-place'>) {
  const t = useT(copy);
  return <Lista><SheetHead title={t('whereAreYou')} onClose={() => close()} /><Places onPick={(venue) => close({ venue })} /></Lista>;
}
