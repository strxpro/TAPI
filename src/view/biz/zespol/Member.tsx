import { useState } from 'react';
import { data, describeError, isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Choice, Empty, feel, Hold, say, Stack, Text, Wait, Word } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { useHere } from '../dzis/venue';
import { copy } from './copy';

export default function Member({ params, close }: SheetProps<'biz-member'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const { id, venue, owner } = useHere();
  const [last, setLast] = useState(false);
  const team = useQuery('biz.team.list', { venueId: id ?? '' }, { enabled: id !== null });
  const onError = (error: unknown) => {
    if (isApiError(error, 'conflict') && error.details.reason === 'last_one') {
      feel('opor');
      setLast(true);
    } else say(describeError(error).title, { urgent: true });
  };
  const setRole = useMutation('biz.team.setRole', { onError });
  const remove = useMutation('biz.team.remove', { onError });
  if (!id || team.status === 'loading') return <Wait blocks={[1.4, 1]} height={360} />;
  const member = team.data?.members.find((one) => one.id === params.memberId);
  if (!member) return <Empty height={280} title={t('gone')} next={{ name: words.buttons.close, onPress: () => close() }} />;
  const { person, role, me } = member;
  const name = person.name;
  const out = async () => {
    const done = await remove.run({ venueId: id, memberId: member.id });
    if (!done.ok) return;
    say(me ? t('left') : t('removed', { name }));
    close();
    // Somebody who left has nothing to see here: the list says which venue is next, or that there is none.
    if (me) data.refreshAll();
  };
  return (
    <Stack>
      <Block tone="number" height={176} pad="16px 20px">
        <Word heading={2} valign="middle" style={{ marginRight: 56 }}>{name}</Word>
        <Text kind="small">{t('since', { date: f.date(member.since, 'long', { now: data.serverNow() }) })}</Text>
      </Block>
      {last ? (
        <Block tone="open" height={172}><Word valign="middle" style={{ marginBottom: 10 }}>{t('last')}</Word><Text kind="small" read>{t('lastText')}</Text></Block>
      ) : null}
      {owner ? (
        <Choice
          label={t('role')}
          height={104}
          value={role}
          options={(['staff', 'owner'] as const).map((one) => ({ id: one, name: words.role[one] }))}
          onChange={(next) => void setRole.run({ venueId: id, memberId: member.id, role: next }).then(({ ok }) => {
            if (!ok) return;
            setLast(false);
            say(t('changed', { name, role: words.role[next] }));
          })}
        />
      ) : null}
      {owner || me ? (
        <Hold tone="no" height={104} busy={remove.busy} label={me ? t('holdLeave', { venue: venue?.name ?? '' }) : t('holdRemove', { name })} onDone={() => void out()} key={String(last)}>
          <Word align="middle" valign="middle" style={{ margin: '18px 22px' }}>{me ? t('leave') : t('remove')}</Word>
        </Hold>
      ) : null}
    </Stack>
  );
}
