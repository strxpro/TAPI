import { useRef } from 'react';
import { useMutation, useProblem, useQuery, useSession } from '../../api';
import type { AuditEntry } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Count, Empty, Item, Line, List, Pair, say, Screen, Stack, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { useStory } from '../dziennik/story';
import { copy } from './copy';
import { Trouble, useWords } from './shared';

export default function Person({ params: { personId }, entryKey }: ScreenProps<'admin.person'>) {
  const t = useT(copy);
  const f = useFormat();
  const words = useWords();
  const story = useStory();
  const me = useSession()?.me?.id;
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const query = useQuery('admin.people.get', { personId });
  const free = useMutation('admin.people.unblock', { onSuccess: () => say(t('unblockedDone')) });
  const freeProblem = useProblem(free.error);
  const back = () => router.back();

  if (query.status === 'loading') return <Screen onClose={back}><Wait blocks={[2.2, 1, [1, 1], 1.4]} /></Screen>;
  if (query.status === 'error') {
    return (
      <Screen onClose={back}>
        {query.error.code === 'not_found' ? <Stack><Empty title={t('gone')} next={{ name: words.buttons.back, onPress: back }}>{t('goneText')}</Empty></Stack> : <Trouble error={query.error} onAgain={query.refetch} />}
      </Screen>
    );
  }
  const person = query.data;
  const name = person.name || person.email;
  const mine = person.id === me;

  return (
    <Screen scroll scrollRef={box} onClose={back} left={name}>
      <Block tone={person.blocked ? 'block' : 'number'} height={270} morph={`person-${person.id}`} pad="18px 20px 16px" label={t('changePoints', { points: f.points(person.balance) })}
        onPress={() => sheets.open('person-points', { personId, name, balance: person.balance })}>
        <Pair><span>{t('points')}</span><span>{words.levels[person.level]}</span></Pair>
        <Count value={person.balance} align="middle" valign="middle" format={(value) => f.number(value, 0)} style={{ margin: '10px 0 8px' }} />
        <Pair kind="small"><span>{t('visits', { count: person.visits })}</span><span>{t('change')}</span></Pair>
      </Block>

      {person.statement ? (
        <Block tone="no" grow={0} pad="20px 20px 12px">
          <Pair kind="small"><span>{t('blockedSince', { date: f.date(person.statement.at) })}</span></Pair>
          <Word height={64} align="start" style={{ margin: '8px 0' }}>{words.decisionReasons[person.statement.reason]}</Word>
          <Text kind="body">{person.statement.text}</Text>
          <div style={{ marginTop: 16 }}><Button tone="yes" busy={free.busy} onPress={() => void free.run({ personId })}>{t('unblock')}</Button></div>
          {freeProblem ? <Text kind="small">{freeProblem.title}. {freeProblem.body}</Text> : null}
        </Block>
      ) : null}

      <Block tone={toneFor(person.id)} height={136} label={t('show')} onPress={() => sheets.open('person-reveal', { personId, name })}>
        <Word valign="middle" style={{ marginBottom: 8 }}>{t('show')}</Word>
        <Pair kind="small"><span>{person.email}</span></Pair>
      </Block>

      <Line height={96}>
        {person.blocked ? null : (
          <Block tone={person.isAdmin ? 'block' : 'no'} disabled={person.isAdmin} label={t('block')} pad={16} onPress={() => sheets.open('person-block', { personId, name })}>
            <Word align="middle" valign="middle">{t('block')}</Word>
          </Block>
        )}
        {person.blocked ? null : (
          <Block tone={person.isAdmin ? 'active' : 'block'} grow={1.3} label={person.isAdmin ? t('takeRole') : t('giveRole')} pad={16} onPress={() => sheets.open('person-role', { personId, name, isAdmin: !person.isAdmin })}>
            <Word align="middle" valign="middle">{person.isAdmin ? t('takeRole') : t('giveRole')}</Word>
          </Block>
        )}
      </Line>
      {person.isAdmin && !mine ? <Text kind="small" style={{ padding: '2px 16px 8px' }}>{t('adminFirst')}</Text> : null}

      {person.venueList.length ? (
        <List title={t('runs')} tone="card">
          {person.venueList.map((venue) => (
            <Item key={venue.id} morph={`venue-${venue.id}`} sub={words.role[venue.role]} end={words.plan[venue.plan].name} onPress={(press) => router.push('admin.venue', { venueId: venue.id }, press)}>{venue.name}</Item>
          ))}
        </List>
      ) : null}

      <List title={t('ledger')} aside={person.ledger.length ? undefined : t('noLedger')}>
        {/* A visit has no day and no place here: where somebody was is not the business of TAPI. */}
        {person.ledger.map((entry) => (
          <Item key={entry.id} sub={entry.reason === 'adjust' ? [entry.note, f.date(entry.at)].filter(Boolean).join(' · ') : undefined} end={f.points(entry.points, { sign: true })}>{words.ledger[entry.reason]}</Item>
        ))}
      </List>

      {person.reportsMade + person.reportsAgainst > 0 ? (
        <List title={t('reports')}>
          <Item end={f.number(person.reportsAgainst)} strong={person.reportsAgainst > 0}>{t('reportsAgainst')}</Item>
          <Item end={f.number(person.reportsMade)}>{t('reportsMade')}</Item>
        </List>
      ) : null}

      {person.history.length ? (
        <List title={t('history')} aside={<TextButton onPress={() => router.push('admin.audit', { targetId: personId })}>{t('wholeLog')}</TextButton>}>
          {person.history.slice(0, 5).map((entry: AuditEntry) => (
            <Item key={entry.id} sub={[entry.actor, f.day(entry.at), story(entry).why].filter(Boolean).join(' · ')}>{story(entry).what}</Item>
          ))}
        </List>
      ) : null}

      <Text kind="small" style={{ padding: '8px 16px 20px' }}>
        {t('since', { date: f.date(person.createdAt) })}<br />{t('seen', { when: person.lastSeenAt ? f.relative(person.lastSeenAt) : t('never') })}
      </Text>
    </Screen>
  );
}
