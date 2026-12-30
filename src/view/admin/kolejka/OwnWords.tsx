import { useState } from 'react';
import { TEXT } from '../../config/business';
import { useT } from '../../i18n/core';
import { Area, Button, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './queue.css';

export default function OwnWords({ params, close }: SheetProps<'admin-words'>) {
  const t = useT(copy);
  const [text, setText] = useState('');
  const words = text.trim();
  return (
    <div className="aq-matter">
      <SheetHead eyebrow={params.title} title={t('ownWords')} />
      <Area label={t('ownLabel')} hint={t('ownHint')} value={text} onChange={setText} max={TEXT.reason} rows={4} autoFocus />
      <Button disabled={!words} onPress={() => words && close(words)}>{params.send}</Button>
    </div>
  );
}
