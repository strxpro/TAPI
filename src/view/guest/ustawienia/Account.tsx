import { useCallback, useState } from 'react';
import { data, signOut, useMutation, useProblem, useQuery, useSession } from '../../api';
import { notify } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, feel, Hold, Line, Pair, say, Text, Wait, Word } from '../../kit';
import { gate, router, useBlock } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Room, sayWhy } from './parts';

/** Leaves nothing of this person on the phone, also without a connection. */
async function leave(): Promise<void> {
  notify.cancelAll();
  notify.clear();
  notify.badge(0);
  await signOut();
  router.select('guest.me');
}

export default function Account({ entryKey }: ScreenProps<'guest.account'>) {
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
  /** Back from a question is an answer: no. It leads to the account, not out of it. */
  const { reset, busy: removing } = remove;
  const unask = useCallback(() => {
    if (!removing) {
      setOpen(null);
      reset();
    }
    return true;
  }, [removing, reset]);
  useBlock(entryKey, open !== null && !leaving && Boolean(me && !me.deletion), unask);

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
  const goAway = async (): Promise<boolean> => {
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
    } else {
      feel('odmowa');
    }
    return answer.ok || gone;
  };
  const stay = async () => {
    const answer = await keep.run();
    if (answer.ok) {
      feel('zgoda');
      say(done.accountKept);
    } else if (answer.error?.code === 'conflict') {
      feel('odmowa');
      say(t('tooLate'), { urgent: true, at: 'top' });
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
  if (open === 'delete') {
    return (
      <Room min={620} left={t('deleteAccount')} onClose={() => router.back()}>
        <Block grow={2.6} tone="wine" role="group">
          <Word heading={1} valign="middle">{problem ? problem.title : t('deleteTitle')}</Word>
          {/* The refusal takes the place of the list: it is the news. */}
          <div role={problem ? 'alert' : undefined} style={{ flex: 'none', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            <Text kind="small">{problem ? problem.body : t('deleteList')}</Text>
            {!problem && <Text kind="note">{responsible ? t('deleteVenue') : t('deleteStays')}</Text>}
          </div>
        </Block>
        {/* Trying again helps with a lost connection, not with being the last admin. A refusal empties the block. */}
        {remove.error?.code !== 'conflict' && <Hold grow={1.35} tone="active" label={t('deleteLabel')} busy={remove.busy} onDone={goAway}>
          <Word valign="middle">{t('deleteAccount')}</Word>
          <Pair kind="small"><span>{t('deleteHold')}</span></Pair>
        </Hold>}
        <Block grow={0.8} disabled={remove.busy} onPress={unask}><Word align="middle" valign="middle">{t('keepAccount')}</Word></Block>
      </Room>
    );
  }
  return (
    <Room min={600} left={t('account')} onClose={() => router.back()}>
      <Block tone="block" grow={open ? 1.1 : 1.7} role="group">
        <Word heading={1} valign="middle">{me.name || me.email}</Word>
        {me.name && <Text kind="small" style={{ overflowWrap: 'anywhere', marginTop: 8 }}>{me.email}</Text>}
      </Block>
      {open ? (
        <Block grow={1.6} tone="active" role="group" pad={16}>
          <Word heading={2} valign="middle">{t('signOutAsk')}</Word>
          <Line grow={0} height={72}>
            <Button grow={1} tone="tint" onPress={() => setOpen(null)}>{t('stay')}</Button>
            <Button grow={1} tone="flip" busy={leaving} onPress={() => void goOut()}>{t('signOut')}</Button>
          </Line>
        </Block>
      ) : (
        <Block onPress={() => setOpen('out')}><Word valign="middle">{t('signOut')}</Word></Block>
      )}
      <Block grow={open ? 0.5 : 0.7} onPress={() => setOpen('delete')}><Word valign="middle">{t('deleteAccount')}</Word></Block>
    </Room>
  );
}
