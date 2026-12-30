import { useRef, useState } from 'react';
import type { VenueRole } from '../../api/contract';
import { data, describeError, isApiError, useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Count, feel, Item, Line, List, Person, say, Screen, Text, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble, useHere, useLostAccess } from '../dzis/venue';
import { useRoom } from '../wyniki/room';
import { copy } from './copy';

export default function Team({ entryKey }: ScreenProps<'biz.team'>) {
  const t = useT(copy);
  const f = useFormat();
  const room = useRoom();
  const words = glossary[useLocale()];
  const { id, owner } = useHere();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const [choosing, setChoosing] = useState(false);
  const [full, setFull] = useState(false);
  const team = useQuery('biz.team.list', { venueId: id ?? '' }, { enabled: id !== null });
  useLostAccess(team.error);
  const invite = useMutation('biz.team.invite', {
    onError: (error) => {
      feel('opor');
      if (isApiError(error, 'limit')) setFull(true);
      else say(describeError(error).title, { urgent: true });
    },
  });
  const now = data.serverNow();
  // A small team leaves room on the screen: the number takes it.
  const tall = room(212 + 60 * Math.max(0, 3 - (team.data ? team.data.members.length + team.data.invites.length : 0)));
  const make = async (role: VenueRole) => {
    if (!id) return;
    const made = await invite.run({ venueId: id, role });
    setChoosing(false);
    if (!made.ok) return;
    feel('zatrzask');
    sheets.open('biz-invite', { inviteId: made.value.id });
  };

  return (
    <Screen scroll scrollRef={box} left={t('title')} onClose={() => router.back()}>
      {team.status === 'error' ? <Trouble error={team.error} onAgain={team.refetch} height={room(690)} /> : team.status === 'loading' ? <Wait blocks={[1.6, 0.8, 0.5, 0.5]} height={520} /> : (
        <>
          <Block tone="number" height={tall} pad="14px 20px">
            <Line height={tall - 28}>
              <Count value={team.data.members.length} valign="middle" />
              <Text align="end" style={{ alignSelf: 'end' }}>{t('people', { count: team.data.members.length })}</Text>
            </Line>
          </Block>
          {!owner ? <Text kind="small" style={{ padding: '6px 16px' }}>{t('onlyOwner')}</Text> : full ? (
            <Block tone="active" height={120} onPress={(press) => router.push('biz.plan', {}, press)}><Word>{t('full')}</Word><Text kind="small">{t('plans')}</Text></Block>
          ) : choosing ? (
            <Line height={150} role="group" aria-label={t('whom')}>
              {(['staff', 'owner'] as const).map((role) => (
                <Block key={role} tone={role === 'staff' ? 'yes' : 'card'} grow={role === 'staff' ? 1.4 : 1} disabled={invite.busy} onPress={() => void make(role)}>
                  <Word>{words.role[role]}</Word>
                  <Text kind="note" lines={2}>{t(role === 'owner' ? 'owns' : 'works2')}</Text>
                </Block>
              ))}
            </Line>
          ) : (
            <Block tone="yes" height={150} onPress={() => setChoosing(true)}><Word align="middle" valign="middle">{t('invite')}</Word></Block>
          )}
          {team.data.members.length === 1 && owner ? <Text kind="small" read style={{ padding: '8px 16px' }}>{t('alone')}</Text> : null}
          <List>
            {team.data.members.map(({ id: memberId, person, role, me, since }) => (
              <Item
                key={memberId}
                start={<Person name={person.name} id={person.id} avatar={person.avatar} silent />}
                end={words.role[role]}
                sub={t('since', { date: f.date(since, 'long', { now }) })}
                {...((owner || me) && { onPress: () => sheets.open('biz-member', { memberId }) })}
              >
                {me ? `${person.name} (${t('me')})` : person.name}
              </Item>
            ))}
          </List>
          {owner && team.data.invites.length ? (
            <List title={t('waiting')}>
              {team.data.invites.map((one) => (
                <Item key={one.id} end={words.role[one.role]} sub={t('works', { date: f.date(one.expiresAt, 'long', { now }) })} onPress={() => sheets.open('biz-invite', { inviteId: one.id })}>{one.code.replace(/(.{4})/, '$1 ')}</Item>
              ))}
            </List>
          ) : null}
        </>
      )}
    </Screen>
  );
}
