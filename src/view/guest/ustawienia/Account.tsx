import { useState } from 'react';
import { data, signOut, useMutation, useProblem, useQuery, useSession } from '../../api';
import { notify } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, feel, Hold, Line, Pair, say, Stack, Text, Wait, Word } from '../../kit';
import { gate, router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Room, sayWhy } from './parts';

/** Leaves nothing of this person on the phone, also without a connection. */
async function leave(): Promise<void> {
  notify.cancelAll();
  notify.clear();
  notify.badge(0);
  await signOut();
}

export default function Account(_: ScreenProps<'guest.account'>) {
  const t = useT(copy);
  const f = useFormat();
  const { done, buttons } = glossary[useLocale()];
  const session = useSession();
  const me = session?.me;
  const [open, setOpen] = useState<'out' | 'delete' | null>(null);
  const [leaving, setLeaving] = useState(false);
  const mine = useQuery('biz.venues.mine', {}, { enabled: Boolean(me && session?.hasVenues) });
  const remove = useMutation('account.delete');
  const keep = useMutation('account.keep');
  const problem = useProblem(remove.error, data.serverNow());

  if (!session) return <Room min={600} left={t('account')} onClose={() => router.back()}><Wait blocks={[1.4, 1, 1]} /></Room>;
  if (!me) {
    return (
      <Room min={400} left={t('account')} onClose={() => router.back()}>
        <Block tone="active" onPress={() => void gate.ask('account')}><Word valign="middle">{t('signIn')}</Word></Block>
      </Room>
    );
  }

  const goOut = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await leave();
      feel('zgoda');
      say(done.signedOut);
    } catch {
      feel('odmowa');
      setLeaving(false);
      say(buttons.retry, { urgent: true });
    }
  };
  const goAway = async () => {
    const answer = await remove.run({ confirm: true });
    // The first try may have worked and only its answer got lost.
    const gone = answer.ok ? answer.value.status === 'deleted' : answer.error?.code === 'not_signed_in';
    if (gone) {
      feel('zgoda');
      await leave().catch(() => {});
      say(done.accountDeleted, { urgent: true });
    } else if (answer.ok) {
      feel('zgoda');
      setOpen(null);
    } else feel('odmowa');
  };
  const stay = async () => {
    const answer = await keep.run();
    if (answer.ok) {
      feel('zgoda');
      say(done.accountKept);
    } else sayWhy(answer.error);
  };
  const responsible = mine.data?.some(({ role, access }) => role === 'owner' && access === 'active');

  if (me.deletion) {
    return (
      <Room min={560} left={t('account')} onClose={() => router.back()}>
        <Block tone="wine" grow={2.4} role="group">
          <Text>{t('goneBy')}</Text>
          <Word heading={1} valign="middle">{f.date(me.deletion.dueAt)}</Word>
          <Text kind="small">{t('deletionText')}</Text>
        </Block>
        <Button grow={1} busy={keep.busy} onPress={() => void stay()}>{t('keepIt')}</Button>
      </Room>
    );
  }
  return (
    <Room min={open === 'delete' ? 760 : 600} left={t('account')} onClose={() => router.back()}>
      <Block tone="block" grow={open ? 0.8 : 1.7} role="group">
        <Word heading={1} valign="middle">{me.name || me.email}</Word>
        {open !== 'delete' && me.name && <Text kind="small" style={{ overflowWrap: 'anywhere', marginTop: 8 }}>{me.email}</Text>}
      </Block>
      {open === 'out' ? (
        <Block grow={1.6} tone="active" role="group" pad={16}>
          <Word heading={2} valign="middle">{t('signOutAsk')}</Word>
          <Line grow={0} height={72}>
            <Button grow={1} tone="tint" onPress={() => setOpen(null)}>{t('stay')}</Button>
            <Button grow={1} tone="flip" busy={leaving} onPress={() => void goOut()}>{t('signOut')}</Button>
          </Line>
        </Block>
      ) : (
        <Block grow={open ? 0.5 : 1} onPress={() => setOpen('out')}><Word valign="middle">{t('signOut')}</Word></Block>
      )}
      {open === 'delete' ? (
        <Block grow={4.6} tone="wine" role="group" pad={16}>
          <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 10, padding: '4px 6px 12px' }}>
            <Word heading={2} height={54}>{t('deleteTitle')}</Word>
            {/* The refusal takes the place of the list: it is the news. */}
            <div role={problem ? 'alert' : undefined} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Text kind="small">{problem ? `${problem.title}. ${problem.body}` : t('deleteList')}</Text>
              {!problem && <Text kind="note">{responsible ? t('deleteVenue') : t('deleteStays')}</Text>}
            </div>
          </div>
          <Stack>
            <Hold tone="flip" grow={1} label={t('deleteLabel')} busy={remove.busy} onDone={() => void goAway()} pad="14px 18px">
            <Word valign="middle">{t('deleteAccount')}</Word>
            <Pair kind="small"><span>{t('deleteHold')}</span></Pair>
          </Hold>
          <Button size="small" tone="tint" disabled={remove.busy} onPress={() => (setOpen(null), remove.reset())}>{t('keepAccount')}</Button>
          </Stack>
        </Block>
      ) : (
        <Block grow={open ? 0.5 : 0.7} onPress={() => setOpen('delete')}><Word valign="middle">{t('deleteAccount')}</Word></Block>
      )}
    </Room>
  );
}
