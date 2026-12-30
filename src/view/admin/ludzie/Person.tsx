import { useRef } from 'react';
import { useMutation, useProblem, useQuery, useSession } from '../../api';
import type { AuditEntry } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Count, Empty, Item, Line, List, PageHead, Pair, Person as Face, say, Screen, SectionHead, Text, TextButton, Wait, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { useStory } from '../dziennik/story';
import { Lead, Note } from '../parts';
import { copy } from './copy';
import './ludzie.css';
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

  if (query.status === 'loading') return <Screen onClose={back}><Wait blocks={[1.2, 1.8, 0.8, 1.6]} /></Screen>;
  if (query.status === 'error') {
    return (
      <Screen onClose={back}>
        {query.error.code === 'not_found' ? <Empty title={t('gone')} next={{ name: words.buttons.back, onPress: back }}>{t('goneText')}</Empty> : <Trouble error={query.error} onAgain={query.refetch} />}
      </Screen>
    );
  }
  const person = query.data;
  const name = person.name || person.email;
  const mine = person.id === me;

  const mark = person.blocked ? t('blockedOne') : mine ? t('isMe') : person.isAdmin ? t('admin') : null;

  return (
    <Screen scroll scrollRef={box} onClose={back} left={mark ? <span className="k-tag">{mark}</span> : undefined}>
      <div className="lu-who" data-morph={`person-${person.id}`}>
        <Face name={name} id={person.id} size={64} silent />
        <PageHead bar={false} title={name} sub={<>{person.email}<br />{t('since', { date: f.date(person.createdAt) })} · {t('seen', { when: person.lastSeenAt ? f.relative(person.lastSeenAt) : t('never') })}</>} />
      </div>

      {person.statement ? (
        <Block tone="open">
          <p className="k-eyebrow" data-acc="">{t('blockedSince', { date: f.date(person.statement.at) })}</p>
          <Word heading={2}>{words.decisionReasons[person.statement.reason]}</Word>
          <Text kind="body">{person.statement.text}</Text>
          <div className="lu-gap"><Button busy={free.busy} onPress={() => void free.run({ personId })}>{t('unblock')}</Button></div>
          {freeProblem ? <Text kind="small">{freeProblem.title}. {freeProblem.body}</Text> : null}
        </Block>
      ) : null}

      <Block className="lu-points" label={t('changePoints', { points: f.points(person.balance) })} onPress={() => sheets.open('person-points', { personId, name, balance: person.balance })}>
        <Pair kind="small"><span className="k-eyebrow">{t('points')}</span><span className="k-acc">{t('change')}</span></Pair>
        <Count value={person.balance} format={(value) => f.number(value, 0)} />
        <Text kind="note">{`${words.levels[person.level]}, ${t('visits', { count: person.visits })}`}</Text>
      </Block>
      <Lead look="paper" icon="eye" title={t('show')} sub={t('logged')} onPress={() => sheets.open('person-reveal', { personId, name })} />

      {person.venueList.length ? (
        <>
          <SectionHead>{t('runs')}</SectionHead>
          <List label={t('runs')}>
            {person.venueList.map((venue) => (
              <Item key={venue.id} icon="shop" morph={`venue-${venue.id}`} sub={words.role[venue.role]} end={words.plan[venue.plan].name} onPress={(press) => router.push('admin.venue', { venueId: venue.id }, press)}>{venue.name}</Item>
            ))}
          </List>
        </>
      ) : null}

      <SectionHead {...(!person.ledger.length && { sub: t('noLedger') })}>{t('ledger')}</SectionHead>
      {/* A visit has no day and no place here: where somebody was is not the business of TAPI. */}
      {person.ledger.length ? (
        <List label={t('ledger')}>
          {person.ledger.map((entry) => (
            <Item key={entry.id} sub={entry.reason === 'adjust' ? [entry.note, f.date(entry.at)].filter(Boolean).join(' · ') : undefined} end={f.points(entry.points, { sign: true })}>{words.ledger[entry.reason]}</Item>
          ))}
        </List>
      ) : null}

      {person.reportsMade + person.reportsAgainst > 0 ? (
        <>
          <SectionHead>{t('reports')}</SectionHead>
          <List label={t('reports')}>
            <Item end={f.number(person.reportsAgainst)}>{t('reportsAgainst')}</Item>
            <Item end={f.number(person.reportsMade)}>{t('reportsMade')}</Item>
          </List>
        </>
      ) : null}

      {person.history.length ? (
        <>
          <SectionHead aside={<TextButton onPress={() => router.push('admin.audit', { targetId: personId })}>{t('wholeLog')}</TextButton>}>{t('history')}</SectionHead>
          <List label={t('history')}>
            {person.history.slice(0, 5).map((entry: AuditEntry) => (
              <Item key={entry.id} sub={[entry.actor, f.day(entry.at), story(entry).why].filter(Boolean).join(' · ')}>{story(entry).what}</Item>
            ))}
          </List>
        </>
      ) : null}

      {person.blocked ? null : (
        <div className="lu-end">
          <Line>
            {person.isAdmin ? null : <Button look="quiet" onPress={() => sheets.open('person-block', { personId, name })}>{t('block')}</Button>}
            <Button look="quiet" onPress={() => sheets.open('person-role', { personId, name, isAdmin: !person.isAdmin })}>{person.isAdmin ? t('takeRole') : t('giveRole')}</Button>
          </Line>
          {person.isAdmin && !mine ? <Note>{t('adminFirst')}</Note> : null}
        </div>
      )}
    </Screen>
  );
}
