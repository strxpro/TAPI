import { makeLink } from '../../api/contract';
import { useMutation, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Item, List, say, SectionHead, SheetHead, Wait } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { cap, Gap, Refusal, sendLink, serverNow, Trouble, useWords } from '../ekipa/parts';
import { copy } from './copy';
import './plan.css';

export default function ShareSheet({ params: { planId }, close }: SheetProps<'plan-share'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const plan = useQuery('plans.get', { planId });
  const rooms = useQuery('rooms.mine');
  const share = useMutation('plans.share', { reason: 'plan' });
  const off = useMutation('plans.share', { onSuccess: () => { feel('odmowa'); say(words.done.linkOff); } });
  const send = useMutation('rooms.send', { reason: 'crew' });
  if (plan.status === 'loading') return <><SheetHead title={t('share')} /><Wait blocks={[0.6, 1, 1]} /></>;
  if (plan.status === 'error') return <Trouble error={plan.error} height={320} onAgain={() => void plan.refetch()} />;
  const { name, date, shareCode } = plan.data;
  const now = serverNow();
  const link = async () => {
    const code = shareCode ?? (await share.run({ planId, on: true }).then((done) => (done.ok ? done.value.shareCode : null)));
    if (code) await sendLink(t('shareText', { day: f.day(date, { now }), name }), makeLink('plan', code), words.done.copied);
  };
  const ahead = rooms.data?.filter((room) => Date.parse(room.revealAt) > now) ?? [];
  return (
    <>
      <SheetHead eyebrow={cap(f.day(date, { now }))} title={t('share')} sub={name} />
      <Gap>
        <Button icon="share" busy={share.busy} onPress={() => void link()}>{t('shareLink')}</Button>
        <p className="pl-small">{t('linkOn')}</p>
        {ahead.length ? (
          <>
            <SectionHead sub={t('toCrewText')}>{t('toCrew')}</SectionHead>
            <List>
            {ahead.map((room) => (
              <Item key={room.id} icon="chat" sub={cap(f.moment(room.startsAt, { now }))} disabled={send.busy} onPress={async () => {
                const done = await send.run({ roomId: room.id, content: { type: 'plan', planId } });
                if (!done.ok) return;
                feel('zgoda');
                say(t('sent', { name: room.name }));
                close();
              }}>{room.name}</Item>
            ))}
            </List>
          </>
        ) : null}
        {shareCode ? <Button look="quiet" size="small" busy={off.busy} onPress={() => void off.run({ planId, on: false })}>{t('linkOff')}</Button> : null}
        <Refusal error={share.error ?? send.error ?? off.error} />
      </Gap>
    </>
  );
}
