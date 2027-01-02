import { useT } from '../../i18n/core';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import KeptCard from './Kept';
import { RoomScreen } from './parts';

export default function Saved(props: ScreenProps<'guest.saved'>) {
  const t = useT(copy);
  return <RoomScreen {...props} title={t('saved')}>{(room) => <KeptCard {...room} />}</RoomScreen>;
}
