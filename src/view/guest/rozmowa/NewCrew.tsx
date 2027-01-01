/** A new group in one sheet: a name, who is in, a colour and a sign. The sign at the top is already the one everybody will see. People who were chosen before are not asked for again. */
import { useState } from 'react';
import type { Id, TalkSign, TalkTheme } from '../../api/contract';
import { requireSession, useMutation, usePages, useQuery } from '../../api';
import { TEXT } from '../../config/business';
import { useT } from '../../i18n/core';
import { Button, feel, Field, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Colours, Signs } from './Looks';
import { freshLook, THEME_HUE } from './look';
import { firstName, Lista, Odmowa, useMeAsPerson, ZnakRozmowy } from './parts';
import { FriendPick, toggled } from './People';
import './talk.css';

/** As many names as fit. */
const nameOf = (names: readonly string[]): string => {
  let all = '';
  for (const one of names) {
    const next = all ? `${all}, ${one}` : one;
    if (next.length > TEXT.roomName) break;
    all = next;
  }
  return all;
};

export default function NewCrew({ params: { personIds }, close }: SheetProps<'talk-new'>) {
  const t = useT(copy);
  const me = useMeAsPerson();
  const friends = useQuery('friends.list').data ?? [];
  const fresh = freshLook((usePages('talks.list').data?.items ?? []).filter(({ kind }) => kind === 'crew'));
  const [typed, setTyped] = useState<string | null>(null);
  const [look, setLook] = useState<{ theme?: TalkTheme; sign?: TalkSign }>({});
  const { theme, sign } = { ...fresh, ...look };
  const [chosen, setChosen] = useState<ReadonlySet<Id>>(new Set(personIds));
  /** Nobody has to think of a name: „Kuba, Mati, Ola” is one. */
  const auto = chosen.size ? nameOf([...[...chosen].flatMap((id) => friends.find((one) => one.id === id)?.name ?? []), me.name].map(firstName)) : '';
  const name = typed ?? auto;
  const [missing, setMissing] = useState(false);
  const make = useMutation('talks.create', { reason: 'crew', onSuccess: () => feel('zgoda') });
  const done = async () => {
    if (!name.trim()) return setMissing(true);
    const made = await requireSession(() => make.run({ name: name.trim(), personIds: [...chosen], sign, theme }), 'crew');
    if (made?.ok) close({ talkId: made.value.id });
  };
  return (
    <Lista>
      <div className="t-newhead" {...barwa(THEME_HUE[theme])}><ZnakRozmowy talk={{ kind: 'crew', name, theme, sign }} size={86} /><SheetHead title={name.trim() || t('newCrew')} onClose={() => close()} /></div>
      <Field label={t('crewName')} value={name} maxLength={TEXT.roomName} onChange={(next) => { setTyped(next); setMissing(false); }} {...(missing && { error: t('needName') })} />
      {personIds && personIds.length > 1 ? null : (
        <>
          <h2 className="t-h">{t('whoIn')}</h2>
          <FriendPick chosen={chosen} onToggle={(id) => setChosen(toggled(chosen, id))} />
        </>
      )}
      <h2 className="t-h">{t('look')}</h2>
      <Colours value={theme} onChange={(next) => setLook({ ...look, theme: next })} />
      <Signs value={sign} onChange={(next) => setLook({ ...look, sign: next })} />
      <Odmowa error={make.error} />
      <div className="sheet-foot"><Button busy={make.busy} onPress={() => void done()}>{t('create')}</Button></div>
    </Lista>
  );
}
