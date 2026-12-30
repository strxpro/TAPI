import { useState } from 'react';
import { TEXT } from '../../config/business';
import { useT } from '../../i18n/core';
import { Area, Block, Button, Stack, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';

export default function OwnWords({ params, close }: SheetProps<'admin-words'>) {
  const t = useT(copy);
  const [text, setText] = useState('');
  const words = text.trim();
  return (
    <Stack style={{ flex: 'none' }}>
      <Block tone="block" height={112} pad="20px 80px 18px 22px"><Word heading={2} maxSize={64}>{params.title}</Word></Block>
      <Area label={t('ownLabel')} hint={t('ownHint')} value={text} onChange={setText} max={TEXT.reason} rows={4} autoFocus />
      <Button disabled={!words} onPress={() => words && close(words)}>{params.send}</Button>
    </Stack>
  );
}
