/**
 * The questions with one touch for an answer. From the card in „Profil”: whatever was left after making the account, one after another.
 * With `ask`, from a row of „Twój profil”: only that one, also to change the answer or to take it back.
 */
import { useState } from 'react';
import { useMutation, useSession } from '../../api';
import { useT } from '../../i18n/core';
import { Button, feel, say, SheetHead, TextButton } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { sayWhy } from '../ustawienia/parts';
import { asksNoMore, quickLeft, type Quick } from './asked';
import { copy } from './copy';
import { Dom } from './Dom';
import { Kafle } from './Kafle';
import { useYear } from './useYear';

const NOTHING = { born: { birthYear: null }, heard: { heardFrom: null }, with: { goesWith: null }, home: { home: null } } as const;

export default function Skad({ params, close }: SheetProps<'heard'>) {
  const t = useT(copy);
  const me = useSession()?.me;
  const [todo] = useState<readonly Quick[]>(() => (params.ask ? [params.ask] : me ? quickLeft(me) : []));
  const [at, setAt] = useState(0);
  const update = useMutation('profile.update');
  const ask = todo[at] ?? 'heard';
  const born = useYear();
  const said = ask === 'born' ? me?.birthYear : ask === 'heard' ? me?.heardFrom : ask === 'with' ? me?.goesWith : me?.home?.id;
  const next = () => {
    if (at + 1 < todo.length) return setAt(at + 1);
    say(t('thanks'));
    close();
  };
  const date = async () => {
    const done = await update.run({ birthYear: born.year });
    if (done.ok) next();
    else sayWhy(done.error);
  };
  const refuse = async () => {
    feel('cofnij');
    if (!params.ask) asksNoMore();
    else if (said) {
      const done = await update.run(NOTHING[ask]);
      if (!done.ok) return sayWhy(done.error);
    }
    close();
  };
  return (
    <div className="sd" key={ask}>
      <SheetHead title={t(`${ask}Ask`)} sub={ask === 'born' ? born.why : t(`${ask}Why`)} />
      {ask === 'born' ? <><div className="sd-wheel">{born.wheel}</div><Button disabled={!born.ready} busy={update.busy} onPress={() => void date()}>{born.word}</Button></>
        : ask === 'home' ? <Dom said={me?.home?.id} onSaved={next} /> : <Kafle ask={ask} said={ask === 'heard' ? me?.heardFrom : me?.goesWith} onSaved={next} />}
      <TextButton onPress={() => void refuse()}>{t('notSaying')}</TextButton>
    </div>
  );
}
