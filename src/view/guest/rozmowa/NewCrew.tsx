/** A new crew in one sheet: a name, who is in, a colour and a sign. The sign at the top is already the one everybody will see. */
import { useState } from 'react';
import type { Id, TalkSign, TalkTheme } from '../../api/contract';
import { requireSession, useMutation } from '../../api';
import { TEXT } from '../../config/business';
import { useT } from '../../i18n/core';
import { Button, feel, Field, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Colours, Signs } from './Looks';
import { THEME_HUE } from './look';
import { Lista, Odmowa, ZnakRozmowy } from './parts';
import { FriendPick, toggled } from './People';
import './talk.css';

export default function NewCrew({ params: { personIds }, close }: SheetProps<'talk-new'>) {
  const t = useT(copy);
  const [name, setName] = useState('');
  const [theme, setTheme] = useState<TalkTheme>('peach');
  const [sign, setSign] = useState<TalkSign>('pizza');
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(new Set(personIds));
  const [missing, setMissing] = useState(false);
  const make = useMutation('talks.create', { reason: 'crew', onSuccess: () => feel('zgoda') });
  const done = async () => {
    if (!name.trim()) return setMissing(true);
    const made = await requireSession(() => make.run({ name: name.trim(), personIds: [...chosen], sign, theme }), 'crew');
    if (made?.ok) close({ talkId: made.value.id });
  };
  return (
    <Lista>
      <div className="t-newhead" {...barwa(THEME_HUE[theme])}><ZnakRozmowy talk={{ kind: 'crew', name, theme, sign }} size={86} /><SheetHead title={name.trim() || t('newCrew')} /></div>
      <Field label={t('crewName')} placeholder={t('crewHint')} value={name} maxLength={TEXT.roomName} onChange={(next) => { setName(next); setMissing(false); }} {...(missing && { error: t('needName') })} />
      <h2 className="t-h">{t('whoIn')}</h2>
      <FriendPick chosen={chosen} onToggle={(id) => setChosen(toggled(chosen, id))} />
      <h2 className="t-h">{t('look')}</h2>
      <Colours value={theme} onChange={setTheme} />
      <Signs value={sign} onChange={setSign} />
      <Odmowa error={make.error} />
      <div className="sheet-foot"><Button busy={make.busy} onPress={() => void done()}>{t('create')}</Button></div>
    </Lista>
  );
}
