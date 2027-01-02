/** „Skąd o nas wiesz?” from the card in „Profil”, for whoever skipped it after making the account. Answered or refused, nobody asks again. */
import { useT } from '../../i18n/core';
import { feel, say, SheetHead, TextButton } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { asksNoMore } from './asked';
import { copy } from './copy';
import { Kafle } from './Kafle';

export default function Skad({ close }: SheetProps<'heard'>) {
  const t = useT(copy);
  return (
    <div className="sd">
      <SheetHead title={t('heardAsk')} />
      <Kafle onSaved={() => { say(t('thanks')); close(); }} />
      <TextButton onPress={() => { feel('cofnij'); asksNoMore(); close(); }}>{t('notSaying')}</TextButton>
    </div>
  );
}
