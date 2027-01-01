/** One message from close: who reacted, who has read it, and the way out when it hurts somebody. */
import { useState } from 'react';
import { readersOf, tally, useMutation, useTalk } from '../../api';
import { REACTIONS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, say, SheetHead, Wait } from '../../kit';
import { sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { copy } from './copy';
import { Glyph, REACTION_GLYPH } from './glyphs';
import { REACTION_HUE } from './look';
import { firstName, Lista, Odmowa, serverNow, Twarz } from './parts';
import './talk.css';

export default function Who({ params: { talkId, messageId }, close }: SheetProps<'talk-who'>) {
  const t = useT(copy);
  const f = useFormat();
  const { talk, items, reads, status } = useTalk(talkId, { active: false });
  const [asks, setAsks] = useState(false);
  const block = useMutation('friends.block', { onSuccess: () => { feel('odmowa'); say(t('blocked')); close(); } });
  const message = items.find((item) => item.message.id === messageId)?.message;
  if (!message || !talk) return status === 'loading' ? <Wait height={260} blocks={[0.4, 0.6, 0.6]} /> : <Empty height={220} icon="chat" title={t('removed')} />;
  const { author, me, reactions, at } = message;
  const name = firstName(author.name || t('someone'));
  const readers = me && talk.receipts ? readersOf(message, reads, talk.people).filter((one) => one.id !== author.id) : [];
  const others = talk.people.filter((one) => !one.me).length;
  return (
    <Lista>
      <SheetHead title={me ? t('you') : name} sub={f.moment(at, { now: serverNow() })} onClose={() => close()} />
      {asks ? (
        <div className="t-sure" role="alertdialog" aria-label={t('blockAsk')}>
          <h2>{t('blockAsk')}</h2><p>{t('blockText', { name })}</p>
          <div className="t-pairbtn"><Button look="soft" onPress={() => setAsks(false)}>{t('cancel')}</Button><Button busy={block.busy} onPress={() => void block.run({ personId: author.id })}>{t('block')}</Button></div>
          <Odmowa error={block.error} />
        </div>
      ) : (
        <>
          <h2 className="t-h">{t('whoReacted')}</h2>
          {reactions.length ? (
            <ul className="t-whos">
              {tally(reactions).flatMap(({ key }) => reactions.filter((one) => one.key === key)).map((one) => (
                <li key={one.personId}><Twarz who={talk.people.find(({ id }) => id === one.personId) ?? { id: one.personId, name: one.name, avatar: null }} size={36} /><b>{one.me ? t('you') : one.name}</b><span {...barwa(REACTION_HUE[one.key])} role="img" aria-label={f.pick(REACTIONS[one.key])}><Glyph name={REACTION_GLYPH[one.key]} size={20} weight={2.6} /></span></li>
              ))}
            </ul>
          ) : <p className="t-note">{t('nobodyReacted')}</p>}
          {me && talk.receipts ? (
            <>
              <h2 className="t-h">{t('whoRead')}</h2>
              {readers.length ? <ul className="t-whos">{readers.map((one) => <li key={one.id}><Twarz who={one} size={36} /><b>{one.name}</b></li>)}</ul> : null}
              <p className="t-note">{!readers.length ? t('nobodyRead') : readers.length >= others && others > 1 ? t('whoAll') : null}</p>
            </>
          ) : null}
          {me || !author.id ? null : (
            <div className="t-rows">
              <button type="button" className="t-act" data-press="" onClick={() => { feel('dotyk'); sheets.replace('report', { target: 'room_message', targetId: messageId }); }}><Icon name="flag" size={21} />{t('report')}</button>
              <button type="button" className="t-act" data-press="" onClick={() => { feel('dotyk'); setAsks(true); }}><Icon name="lock" size={21} />{t('block')}</button>
            </div>
          )}
        </>
      )}
    </Lista>
  );
}
