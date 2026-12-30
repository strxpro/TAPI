import { useEffect, useRef, useState } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery } from '../../api';
import type { Broadcast } from '../../api/contract';
import { findAlcohol } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Count, Hold, Line, Screen, Stack, Text, TextButton, Word } from '../../kit';
import { router, sheets } from '../../shell/app';
import { copy } from './copy';
import { blank, keepDraft, keptDraft, missing, outOfQuiet, type Draft } from './draft';
import './send.css';

/** The phone it lands on is the screen: what stands on the card is what they will see. */
export default function Send() {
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
  const hours = f.time(new Date(goes).toISOString());
  const everyone = Object.values(draft.audience).every((value) => value === undefined || (Array.isArray(value) && value.length === 0));
  const linkWord = draft.linkName || t(draft.link.to);

  return (
    <Screen
      tone="action"
      left={<span className="k-small" role="status">{people === undefined ? (estimate.status === 'error' ? words.errors.offline.title : t('counting')) : people === 0 ? t('toNobody') : t('to', { count: people })}</span>}
      right={<TextButton onPress={() => router.push('admin.broadcasts')}>{t('past')}</TextButton>}
    >
      <Stack>
        <Block tone="card" grow={4.4} radius={54} pad="18px 24px 22px" morph="broadcast-new" onPress={() => void text()} label={title ? `${title}. ${body}` : t('writeFirst')}>
          <div className="ws-from k-text k-small"><span><i data-tone="action" aria-hidden="true">T</i>TAPI</span><span>{planned ? f.moment(new Date(goes).toISOString(), { now }) : t('now')}</span></div>
          <Word heading={1} valign="middle" weight={title ? 850 : 430} style={{ marginBottom: 8 }}>{title || t('write')}</Word>
          <Text kind="body" lines={window.innerHeight < 700 ? 2 : 4}>{body || t('writeBody')}</Text>
        </Block>
        {alcohol.length ? <Notice>{t('alcohol', { words: alcohol.join(', ') })}</Notice>
          : people === 0 ? <Notice>{t('nobody')}</Notice>
          : night && title ? <Notice>{t('night', { when: f.moment(new Date(goes).toISOString(), { now }) })}</Notice>
          : title && body && others.length ? <Text kind="small" style={{ margin: '4px 18px' }}>{t('asPolish', { langs: others.join(', ') })}</Text> : null}
        <Line height={92}>
          <Pick name={t('who')} value={everyone ? t('everyone') : t('narrowed')} onPress={() => void who()} />
          <Pick name={t('when')} value={planned ? hours : t('nowWord')} onPress={() => void when()} />
          <Pick name={t('where')} value={linkWord} onPress={() => void where()} />
        </Line>
        <Trouble error={send.error ?? (estimate.data ? null : estimate.error)} onAgain={estimate.data ? null : estimate.refetch} />
        {!title || !body || alcohol.length ? <Next onPress={() => void text()}>{t('writeFirst')}</Next>
          : people === 0 ? <Next onPress={() => void who()}>{t('changeWho')}</Next>
          : (
            <Hold tone="flip" grow={1.3} pad="14px 24px" label={`${t('hold')}, ${t(planned ? 'holdPlan' : 'holdSend')}`} busy={send.busy} disabled={people === undefined} onDone={() => void go()}>
              <Word align="middle" valign="middle" lines={2}>{`${t('hold')}\n${t(planned ? 'holdPlan' : 'holdSend')}`}</Word>
            </Hold>
          )}
      </Stack>
    </Screen>
  );
}

function Pick({ name, value, onPress }: { name: string; value: string; onPress(): void }) {
  return (
    <Block tone="tint" pad="12px 10px 10px 14px" label={`${name}: ${value}`} onPress={onPress}>
      <Word valign="middle" lines={1} maxSize={34} style={{ marginBottom: 4 }}>{name}</Word>
      <Text kind="small" lines={1}>{value}</Text>
    </Block>
  );
}
const Next = ({ children, onPress }: { children: string; onPress(): void }) => <Block tone="flip" grow={1.3} pad="18px 26px" onPress={onPress}><Word align="middle" valign="middle">{children}</Word></Block>;
const Notice = ({ children }: { children: string }) => <div className="ws-notice k-text k-small" data-tone="open" role="status">{children}</div>;

function Trouble({ error, onAgain }: { error: unknown; onAgain: (() => void) | null }) {
  const words = glossary[useLocale()];
  const problem = useProblem(error);
  if (!problem) return null;
  const fields = isApiError(error, 'invalid') ? Object.values(problem.fields) : [];
  return (
    <div className="ws-notice k-text k-small" data-tone="open" role="alert">
      {fields.length ? fields.join('. ') : `${problem.title}. ${problem.body}`}
      {onAgain ? <> <TextButton onPress={onAgain}>{words.buttons[problem.button]}</TextButton></> : null}
    </div>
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
  return (
    <Screen tone="action">
      <Stack>
        <Block tone="flip" grow={1.1} pad="24px 26px"><Word heading={1} align="middle" valign="middle">{t(planned ? 'planned' : 'sent')}</Word></Block>
        <Block tone="card" grow={2} radius={54} pad="24px 26px 22px" label={planned ? t('willGo', { when: f.moment(broadcast.sendAt) }) : `${broadcast.people} ${t('gotIt', { count: broadcast.people })}`}>
          {planned ? <Word valign="middle">{f.moment(broadcast.sendAt).replace(', ', '\n')}</Word> : <Count value={broadcast.people} from={0} valign="middle" />}
          <Text kind="body">{planned ? broadcast.title.pl : t('gotIt', { count: broadcast.people })}</Text>
        </Block>
        <Line height={104}>
          <Block tone="tint" pad="18px 20px" onPress={() => free.current && onNew()}><Word align="middle" valign="middle">{t('another')}</Word></Block>
          <Block tone="flip" grow={1.6} pad="18px 20px" onPress={(press) => free.current && router.push('admin.broadcasts', undefined, press)}><Word align="middle" valign="middle">{t('past')}</Word></Block>
        </Line>
      </Stack>
    </Screen>
  );
}
