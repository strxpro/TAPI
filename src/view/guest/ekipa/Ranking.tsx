import { useState } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Block, Choice, Empty, Item, List, Person, Screen, Stack, Text, Toggle, toneFor, Wait, Word } from '../../kit';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { firstName, Refusal, Trouble, useWords } from './parts';

/** As many as fit with letters big enough to read; everybody else stands in a list below. */
const BLOCKS = 4;

export default function Ranking(_: ScreenProps<'guest.ranking'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const me = useSession()?.me;
  const [period, setPeriod] = useState<'month' | 'all'>('month');
  const ranking = useQuery('friends.ranking', { period }, { keepPrevious: true });
  const update = useMutation('profile.update', {
    optimistic: (change, { privacy }) => change('session.get', (session) => (session.me ? { ...session, me: { ...session.me, privacy: { ...session.me.privacy, ...privacy } } } : session)),
  });
  const rows = ranking.data?.rows ?? [];
  const best = rows[0]?.points ?? 0;
  /** Equal points share a place. */
  const placeOf = (points: number) => 1 + rows.filter((row) => row.points > points).length;
  const visible = me?.privacy.inFriendsRanking ?? true;

  return (
    <Screen left={<h1 style={{ font: 'inherit', fontStretch: 'inherit' }}>{t('ranking')}</h1>} onClose={() => router.back()} scroll={rows.length > BLOCKS}
      footer={me ? (
        <>
          <Toggle label={t('visible')} value={visible} disabled={update.busy} onChange={(next) => void update.run({ privacy: { inFriendsRanking: next } })} on={[t('seen'), t('hide')]} off={[t('show'), t('hidden')]} />
          <Refusal error={update.error} />
        </>
      ) : undefined}
    >
      <Choice label={t('ranking')} value={period} onChange={setPeriod} height={64} letters="text" big={1.5} options={[{ id: 'month', name: t('month') }, { id: 'all', name: t('all') }]} />
      {ranking.status === 'loading' ? <Wait blocks={[1.8, 1.2, 0.8]} /> : null}
      {ranking.status === 'error' ? <Trouble error={ranking.error} onAgain={() => void ranking.refetch()} /> : null}
      {rows.length === 1 ? <Empty title={t('onlyYou')} next={{ name: words.buttons.invite, onPress: () => sheets.open('crew-invite', { kind: 'friend' }) }}>{t('onlyYouText')}</Empty> : null}
      {rows.length > 1 ? (
        <Stack {...(rows.length > BLOCKS && { height: 430 })}>
          {rows.slice(0, BLOCKS).map(({ person, points, me: mine }) => {
            const share = best > 0 ? points / best : 0;
            const name = mine ? t('you') : firstName(person.name);
            return (
              <Block key={person.id} grow={0.62 + 1.5 * share} tone={mine ? 'active' : toneFor(person.id)} pad="12px 22px 14px" tempo="pack" {...(mine ? {} : { onPress: () => sheets.open('crew-person', { personId: person.id }) })} label={t('place', { place: placeOf(points), name: mine ? t('you') : person.name, points: f.points(points) })}>
                <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'stretch', gap: 16 }}>
                  <Word grow={2} valign="middle" lines={1}>{name}</Word>
                  <Text kind={share > 0.6 ? 'row' : 'sub'} style={{ alignSelf: 'center', flex: 'none' }}>{f.points(points)}</Text>
                </div>
              </Block>
            );
          })}
        </Stack>
      ) : null}
      {rows.length > BLOCKS ? (
        <List title={t('rest')}>
          {rows.slice(BLOCKS).map(({ person, points, me: mine }) => (
            <Item key={person.id} strong={mine} start={<Person name={person.name} id={person.id} avatar={person.avatar} silent />} end={f.points(points)} label={t('place', { place: placeOf(points), name: person.name, points: f.points(points) })} {...(!mine && { onPress: () => sheets.open('crew-person', { personId: person.id }) })}>{mine ? t('you') : person.name}</Item>
          ))}
        </List>
      ) : null}
      {rows.length > 1 && !visible ? <Text kind="note" style={{ padding: '0 14px' }}>{t('hiddenNote')}</Text> : null}
    </Screen>
  );
}
