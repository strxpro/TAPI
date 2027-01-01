/** Any place in the city, for the vote. */
import { useT } from '../../i18n/core';
import { SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Lista } from '../rozmowa/parts';
import { Places } from '../rozmowa/Pick';
import '../rozmowa/talk.css';
import { copy } from './copy';

export default function PlaceSheet({ close }: SheetProps<'room-place'>) {
  const t = useT(copy);
  return <Lista><SheetHead title={t('addPlace')} onClose={() => close()} /><Places onPick={({ id }) => close({ venueId: id })} /></Lista>;
}
