import { useState } from 'react';
import { useMutation } from '../../api';
import { useT } from '../../i18n/core';
import { Item, List, say, SheetHead } from '../../kit';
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
      <SheetHead title={mine ? t('you') : author} />
      <p className="room-quote">{text}</p>
      {asking ? <Ask what="blockPerson" busy={block.busy} error={block.error} onYes={() => void block.run({ personId: authorId })} onNo={() => setAsking(false)} /> : (
        <>
          <List label={t('message')}>
            <Item icon="doc" arrow={false} onPress={async () => { if (await copyLink(text, words.done.copied)) close(); }}>{t('copyText')}</Item>
            {mine ? <Item icon="trash" arrow={false} disabled={remove.busy} onPress={() => void remove.run({ roomId, messageId })}>{t('drop')}</Item> : null}
            {mine ? null : <Item icon="lock" arrow={false} onPress={() => setAsking(true)}>{words.buttons.block}</Item>}
            {mine ? null : <Item icon="flag" arrow={false} onPress={() => sheets.replace('report', { target: 'room_message', targetId: messageId })}>{words.buttons.report}</Item>}
          </List>
          <Refusal error={remove.error} />
        </>
      )}
    </Gap>
  );
}
