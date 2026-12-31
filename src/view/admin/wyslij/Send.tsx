import { useEffect, useRef, useState } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery } from '../../api';
import type { Broadcast } from '../../api/contract';
import { Way } from '../../biz/dzis/Sun';
import { findAlcohol } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, Count, Icon, Item, Line, List, Text, TextButton, Word } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import { Desk, HoldButton, Note, Warn } from '../parts';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { blank, keepDraft, keptDraft, missing, outOfQuiet, type Draft } from './draft';
import './send.css';

/** The top of a phone shows what they will see and when; under it whom, when and where to. */
export default function Send({ entryKey }: ScreenProps<'admin.send'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const words = glossary[locale];
  const [draft, setDraft] = useState<Draft>(keptDraft);
  const [sent, setSent] = useState<Broadcast | null>(null);
  const change = (part: Partial<Draft>) => {
    send.reset();
    setDraft((now) => keepDraft({ ...now, ...part }));
  };
  const estimate = useQuery('admin.broadcast.estimate', { audience: draft.audience }, { keepPrevious: true });
  const send = useMutation('admin.broadcast.send');
  const [now, setNow] = useState(() => data.serverNow());
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  // The night can begin while the text is being written.
  useEffect(() => {
    const timer = setInterval(() => setNow(data.serverNow()), 20_000);
    return () => clearInterval(timer);
  }, []);

  if (sent) return <Sent broadcast={sent} onNew={() => setSent(null)} />;

  const people = estimate.data?.people;
  const start = draft.at ? Date.parse(draft.at) : now;
  const goes = outOfQuiet(start);
  const night = goes !== start;
  const planned = draft.at !== null || night;
  const title = draft.title.pl.trim();
  const body = draft.body.pl.trim();
  const alcohol = findAlcohol(Object.values(draft.title).concat(Object.values(draft.body)).join('\n'));
  const others = missing(draft).map((lang) => t(lang === 'en' ? 'inEnglish' : 'inItalian'));
  const text = async () => {
    const next = await sheets.ask('send-text', { title: draft.title, body: draft.body });
    if (next) change(next);
  };
  const who = async () => {
    const audience = await sheets.ask('send-who', { audience: draft.audience });
    if (audience) change({ audience });
  };
  const when = async () => {
    const next = await sheets.ask('send-when', { at: draft.at });
    if (next) change({ at: next.at });
  };
  const where = async () => {
    const next = await sheets.ask('send-where', { link: draft.link, name: draft.linkName });
    if (next) change({ link: next.link, linkName: next.name });
  };
  const go = async () => {
    const spoken = (value: Draft['title']) => ({ pl: value.pl.trim(), en: value.en.trim(), it: value.it.trim() });
    const done = await send.run({ title: spoken(draft.title), body: spoken(draft.body), link: draft.link, audience: draft.audience, ...(draft.at && { sendAt: draft.at }) });
    if (!done.ok) return;
    setDraft(keepDraft(blank()));
    setSent(done.value);
  };
  const arrives = new Date(goes).toISOString();
  const { visitedVenueId, quietDays, ...lists } = draft.audience;
  const narrowed = [visitedVenueId, quietDays, ...Object.values(lists).map((value) => value?.length)].filter(Boolean).length > 0;
  const reach = people === undefined ? (estimate.status === 'error' ? words.errors.offline.title : t('counting')) : people === 0 ? t('toNobody') : t('to', { count: people });

  return (
    <Desk
      name={t('fresh')}
      scrollRef={box}
      footer={!title || !body || alcohol.length ? <Button icon="edit" onPress={() => void text()}>{t('writeFirst')}</Button>
        // The widest group cannot be made wider: there is nothing to change, only to wait for.
        : people === 0 ? (narrowed ? <Button icon="people" onPress={() => void who()}>{t('changeWho')}</Button> : undefined)
        : <HoldButton word={t('hold')} sub={t(planned ? 'holdPlan' : 'holdSend')} label={`${t('hold')}, ${t(planned ? 'holdPlan' : 'holdSend')}`} busy={send.busy} disabled={people === undefined} onDone={() => void go()} />}
      top={
        <>
          <div className="wys-reach"><h2>{reach}</h2></div>
          <Block pad={0} className="wys-phone" morph="broadcast-new" onPress={() => void text()} label={title ? `${title}. ${body}` : t('writeFirst')}>
            <div className="wys-screen">
              <p className="wys-day">{f.date(arrives, 'weekday')}</p>
              <p className="wys-clock">{f.time(arrives)}</p>
              <div className="wys-bubble">
                <i aria-hidden="true"><Icon name="spark" size={16} weight={2} /></i>
                <div>
                  <p className="wys-from"><span>TAPI</span><span>{planned ? f.day(arrives, { now }) : t('now')}</span></p>
                  <p className="wys-title" data-empty={title ? undefined : ''}>{title || t('write').replace('\n', ' ')}</p>
                  <Text kind="small" lines={4}>{body || t('writeBody')}</Text>
                </div>
              </div>
            </div>
          </Block>
        </>
      }
    >
      <div className="wys-form">
      {alcohol.length ? <Warn role="status">{t('alcohol', { words: alcohol.join(', ') })}</Warn>
        : people === 0 ? <Warn role="status">{t(narrowed ? 'nobody' : 'nobodyYet')}</Warn>
        : night && title ? <Warn role="status">{t('night', { when: f.moment(arrives, { now }) })}</Warn>
        : title && body && others.length ? <Note>{t('asPolish', { langs: others.join(', ') })}</Note> : null}
      <List label={t('settings')}>
        <Item icon="people" sub={t('who')} onPress={() => void who()}>{t(narrowed ? 'narrowed' : 'everyone')}</Item>
        <Item icon="clock" sub={t('when')} onPress={() => void when()}>{planned ? f.moment(arrives, { now }) : t('nowWord')}</Item>
        <Item icon="arrow" sub={t('where')} onPress={() => void where()}>{draft.linkName || t(draft.link.to)}</Item>
      </List>
      <Trouble error={send.error ?? (estimate.data ? null : estimate.error)} onAgain={estimate.data ? null : estimate.refetch} />
      </div>
      <Way icon="mail" sub={t('pastText')} onPress={(press) => router.push('admin.broadcasts', {}, press)}>{t('past')}</Way>
    </Desk>
  );
}

function Trouble({ error, onAgain }: { error: unknown; onAgain: (() => void) | null }) {
  const words = glossary[useLocale()];
  const problem = useProblem(error);
  if (!problem) return null;
  const fields = isApiError(error, 'invalid') ? Object.values(problem.fields) : [];
  return (
    <Warn role="alert">
      {fields.length ? fields.join('. ') : `${problem.title}. ${problem.body}`}
      {onAgain ? <> <TextButton onPress={onAgain}>{words.buttons[problem.button]}</TextButton></> : null}
    </Warn>
  );
}

/** Said once the server has it: how many people, or when it leaves. */
function Sent({ broadcast, onNew }: { broadcast: Broadcast; onNew(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const planned = broadcast.status === 'scheduled';
  // The finger that has just sent it still rests here: lifting it must not press what has grown under it.
  const free = useRef(false);
  useEffect(() => {
    let timer = setTimeout(() => (free.current = true), 2500);
    const lifted = () => {
      clearTimeout(timer);
      timer = setTimeout(() => (free.current = true), 300);
    };
    window.addEventListener('pointerup', lifted, { once: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerup', lifted);
    };
  }, []);
  const when = f.moment(broadcast.sendAt);
  return (
    <Desk name={t('fresh')} top={<>
      <div className="wys-sent">
        <span className="ap-done"><Icon name="check" size={52} weight={2.4} /></span>
        <Word heading={1} align="middle">{t(planned ? 'planned' : 'sent')}</Word>
        {planned ? <Text align="middle">{t('willGo', { when })}</Text> : (
          <div className="wys-got" role="img" aria-label={`${broadcast.people} ${t('gotIt', { count: broadcast.people })}`}>
            <Count value={broadcast.people} from={0} align="middle" />
            <Text align="middle">{t('gotIt', { count: broadcast.people })}</Text>
          </div>
        )}
      </div>
      <Line>
        <Button look="quiet" onPress={() => free.current && onNew()}>{t('another')}</Button>
        <Button onPress={() => free.current && router.push('admin.broadcasts')}>{t('past')}</Button>
      </Line>
    </>} />
  );
}
