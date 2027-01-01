import { useState } from 'react';
import type { Id } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Lista } from '../rozmowa/parts';
import { FriendPick, toggled } from '../rozmowa/People';
import '../rozmowa/talk.css';
import { copy } from './copy';

export default function Hide({ params, close }: SheetProps<'moment-hide'>) {
  const t = useT(copy);
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(new Set(params.personIds));
  return (
    <Lista>
      <SheetHead title={t('hideTitle')} sub={t('hideText')} onClose={() => close()} />
      <FriendPick chosen={chosen} onToggle={(id) => setChosen(toggled(chosen, id))} />
      <div className="sheet-foot"><Button onPress={() => close({ personIds: [...chosen] })}>{chosen.size ? t('hideFromN', { count: chosen.size }) : t('allSee')}</Button></div>
    </Lista>
  );
}
