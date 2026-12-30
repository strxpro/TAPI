import { useRef, useState } from 'react';
import { useAsk, useMutation, useProblem, useQuery, useSession, data as api } from '../../api';
import { shareFile } from '../../feel/bridge';
import type { Person as PersonData, Privacy as PrivacyData } from '../../api/contract';
import { dateKey, useT } from '../../i18n/core';
import { useLocale } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, Button, feel, Item, List, Person, Problem, say, Screen, Stack, Text, TextButton, Wait, Word } from '../../kit';
import { router, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Enter, Flip, lettering, sayWhy, useStanding, useWish } from './parts';

/** What a new account starts with, shown to somebody without one. */
const START: PrivacyData = { friendsSeeVisits: false, inFriendsRanking: true };

function Switches() {
  const t = useT(copy);
  const me = useSession()?.me;
  const update = useMutation('profile.update');
  const [now, wish] = useWish(me?.privacy ?? START, async (privacy) => {
    const done = await update.run({ privacy });
    if (!done.ok) sayWhy(done.error);
    return done.ok;
  });
  const set = (part: Partial<PrivacyData>) => {
    feel('zatrzask');
    wish({ ...now, ...part });
  };
  return (
    <Stack height={Math.round(330 * lettering())}>
      <Flip tone="teal" name={t('friendsSee')} label={t('friendsSeeLabel')} value={now.friendsSeeVisits} onChange={(friendsSeeVisits) => set({ friendsSeeVisits })}>
        {now.friendsSeeVisits ? t('friendsSeeOn') : t('friendsSeeOff')}
      </Flip>
      <Flip tone="amber" name={t('ranking')} label={t('rankingLabel')} value={now.inFriendsRanking} onChange={(inFriendsRanking) => set({ inFriendsRanking })}>
        {now.inFriendsRanking ? t('rankingOn') : t('rankingOff')}
      </Flip>
    </Stack>
  );
}

function MyData() {
  const t = useT(copy);
  const ask = useAsk('account.export');
  const problem = useProblem(ask.error, api.serverNow());
  const [file, setFile] = useState<{ name: string; size: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);

  const fetchFile = async () => {
    if (running.current) return;
    running.current = true;
    setFailed(false);
    const answer = await ask.run();
    if (answer.ok) {
      const name = `tapi-${dateKey(answer.value.generatedAt)}`;
      const text = JSON.stringify(answer.value, null, 2);
      try {
        await shareFile({ text, mime: 'application/json', name, title: t('myData') });
        feel('zgoda');
        setFile({ name: `${name}.json`, size: Math.max(1, Math.round(new Blob([text]).size / 1024)) });
      } catch {
        feel('odmowa');
        setFailed(true);
      }
    }
    running.current = false;
  };
  const trouble = problem ? `${problem.title}. ${problem.body}` : failed ? t('fileFailed') : null;
  return (
    <Block tone={file ? 'teal' : 'block'} height={Math.round(250 * lettering())} pad="20px 20px 14px" role="group" label={t('myData')}>
      <Word heading={2} valign="middle">{file ? t('fileReady') : t('myData')}</Word>
      <div role="status" style={{ margin: '6px 0 14px' }}>
        <Text kind="small">{trouble ?? (file ? t('fileSaved', { name: file.name, size: file.size }) : t('myDataText'))}</Text>
      </div>
      <Button size="small" tone="flip" busy={ask.busy} onPress={() => void fetchFile()}>{file ? t('fileAgain') : t('getFile')}</Button>
    </Block>
  );
}

function Blocked() {
  const t = useT(copy);
  const words = glossary[useLocale()].buttons;
  const list = useQuery('friends.blocked');
  const unblock = useMutation('friends.unblock');
  const free = async (person: PersonData) => {
    const done = await unblock.run({ personId: person.id });
    if (done.ok) say(t('unblocked', { name: person.name }));
    else sayWhy(done.error);
  };
  if (list.status === 'loading') return <Wait rows={1} height={70} />;
  if (list.status === 'error') return <Problem height={230} onAgain={list.refetch}>{t('blockedFailed')}</Problem>;
  if (!list.data.length) return <Text kind="small" style={{ padding: '10px 18px' }}>{t('blockedNone')}</Text>;
  return (
    <List title={t('blocked')} aside={list.data.length}>
      {list.data.map((person) => (
        <Item key={person.id} start={<Person name={person.name} id={person.id} avatar={person.avatar} silent />} end={<TextButton disabled={unblock.busy} onPress={() => void free(person)}>{words.unblock}</TextButton>}>
          {person.name}
        </Item>
      ))}
    </List>
  );
}

export default function Privacy({ entryKey }: ScreenProps<'guest.privacy'>) {
  const t = useT(copy);
  const standing = useStanding();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} left={t('privacy')} onClose={() => router.back()}>
      {standing !== 'blocked' && <Switches />}
      {(standing === 'stranger' || standing === 'terms') && <Enter />}
      {standing !== 'stranger' && standing !== 'unknown' && <MyData />}
      {standing === 'ready' && <Blocked />}
      <Block height={92} morph="legal-privacy" onPress={(press) => router.push('guest.legal', { doc: 'privacy' }, press)}><Word valign="middle">{t('policy')}</Word></Block>
    </Screen>
  );
}
