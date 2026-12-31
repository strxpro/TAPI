/** Where a plan goes: into any conversation at once, or out of the app as a link. */
import { useState } from 'react';
import { makeLink } from '../../api/contract';
import { useMutation, usePages, useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, say, SheetHead, Stack, TextButton, Wait, Wiersz } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { cap, Refusal, sendLink, serverNow, Trouble, useWords } from '../ekipa/parts';
import { ZnakRozmowy } from '../rozmowa/parts';
import { copy } from './copy';
import './plan.css';

export default function ShareSheet({ params: { planId }, close }: SheetProps<'plan-share'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const plan = useQuery('plans.get', { planId });
  const talks = usePages('talks.list');
  const share = useMutation('plans.share', { reason: 'plan' });
  const off = useMutation('plans.share', { onSuccess: () => { feel('odmowa'); say(words.done.linkOff); } });
  const send = useMutation('talks.send', { reason: 'crew' });
  const [to, setTo] = useState<string | null>(null);
  if (plan.status === 'loading') return <><SheetHead title={t('share')} /><Wait blocks={[0.6, 1, 1]} /></>;
  if (plan.status === 'error') return <Trouble error={plan.error} height={320} onAgain={() => void plan.refetch()} />;
  const { name, date, shareCode } = plan.data;
  const now = serverNow();
  const link = async () => {
    const code = shareCode ?? (await share.run({ planId, on: true }).then((done) => (done.ok ? done.value.shareCode : null)));
    if (code) await sendLink(t('shareText', { day: f.day(date, { now }), name }), makeLink('plan', code), words.done.copied);
  };
  const drop = async (talkId: string, talkName: string) => {
    if (send.busy) return;
    setTo(talkId);
    const done = await send.run({ talkId, content: { type: 'plan', planId } });
    setTo(null);
    if (!done.ok) return;
    feel('poszlo');
    say(t('sent', { name: talkName }));
    close();
  };
  return (
    <>
      <SheetHead eyebrow={cap(f.day(date, { now }))} title={t('share')} sub={name} />
      <div className="pl-sheet">
        {talks.data?.items.length ? (
          <Stack gap={0}>
            {talks.data.items.map((talk) => <Wiersz key={talk.id} start={<ZnakRozmowy talk={talk} size={40} />} dim={send.busy && to !== talk.id} sub={to === talk.id ? t('sending') : talk.kind === 'pair' ? undefined : t('people', { count: talk.members })} arrow onPress={() => void drop(talk.id, talk.name)}>{talk.name}</Wiersz>)}
          </Stack>
        ) : null}
        {talks.hasMore ? <TextButton onPress={() => void talks.loadMore()}>{words.buttons.show}</TextButton> : null}
        <Refusal error={share.error ?? send.error ?? off.error} />
        <Button icon="share" busy={share.busy} onPress={() => void link()}>{t('shareLink')}</Button>
        <p className="pl-fine">{t('linkOn')} {shareCode ? <TextButton onPress={() => void off.run({ planId, on: false })}>{t('linkOff')}</TextButton> : null}</p>
      </div>
    </>
  );
}
