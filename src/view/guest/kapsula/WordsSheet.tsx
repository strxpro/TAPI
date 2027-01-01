import { useState } from 'react';
import { TEXT } from '../../config/business';
import { useT } from '../../i18n/core';
import { Area, Button, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';

export default function WordsSheet({ close }: SheetProps<'capsule-words'>) {
  const t = useT(copy);
  const [text, setText] = useState('');
  return (
    <>
      <SheetHead title={t('wordsTitle')} onClose={() => close()} />
      <Area label={t('wordsLabel')} value={text} onChange={setText} max={TEXT.capsuleText} rows={6} autoFocus />
      <div className="sheet-foot"><Button disabled={!text.trim()} onPress={() => close({ text: text.trim() })}>{t('putIn')}</Button></div>
    </>
  );
}
