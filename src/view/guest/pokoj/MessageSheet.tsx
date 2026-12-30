import { useState } from 'react';
import { useMutation } from '../../api';
import { useT } from '../../i18n/core';
import { Block, Button, say, Text } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Ask, copyLink, Gap, Refusal, useWords } from '../ekipa/parts';
import { copy } from './copy';

export default function MessageSheet({ params: { roomId, messageId, authorId, author, mine, text }, close }: SheetProps<'room-message'>) {
  const t = useT(copy);
  const words = useWords();
  const [asking, setAsking] = useState(false);
  const remove = useMutation('rooms.removeMessage', { onSuccess: () => { say(words.done.removed); close(); } });
  const block = useMutation('friends.block', { onSuccess: () => { say(words.done.blocked); close(); } });
  return (
    <Gap>
      <Block grow={0} pad="20px 76px 22px 22px"><h2 className="k-text k-small">{mine ? t('you') : author}</h2><Text read lines={6}>{text}</Text></Block>
      {asking ? <Ask what="blockPerson" busy={block.busy} error={block.error} onYes={() => void block.run({ personId: authorId })} onNo={() => setAsking(false)} /> : (
        <>
          <Button onPress={async () => { if (await copyLink(text, words.done.copied)) close(); }}>{t('copyText')}</Button>
          {mine ? <Button tone="block" busy={remove.busy} onPress={() => void remove.run({ roomId, messageId })}>{t('drop')}</Button> : (
            <>
              <Button tone="block" onPress={() => setAsking(true)}>{words.buttons.block}</Button>
              <Button tone="block" onPress={() => sheets.replace('report', { target: 'room_message', targetId: messageId })}>{words.buttons.report}</Button>
            </>
          )}
          <Refusal error={remove.error} />
        </>
      )}
    </Gap>
  );
}
