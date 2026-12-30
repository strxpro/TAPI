import { useRef, useState } from 'react';
import { useAsk, useMutation, useProblem, useQuery, useSession, data as api } from '../../api';
import { shareFile } from '../../feel/bridge';
import type { Person as PersonData, Privacy as PrivacyData } from '../../api/contract';
import { dateKey, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Icon, PageHead, Person, say, Screen, SwitchRow, TextButton } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { Enter, Group, Row, sayWhy, useStanding, useWish } from './parts';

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
  return (
    <Group title={t('whoSees')}>
      <SwitchRow sub={t(now.friendsSeeVisits ? 'friendsSeeOn' : 'friendsSeeOff')} value={now.friendsSeeVisits} onChange={(friendsSeeVisits) => wish({ ...now, friendsSeeVisits })}>{t('friendsSeeLabel')}</SwitchRow>
      <SwitchRow sub={t(now.inFriendsRanking ? 'rankingOn' : 'rankingOff')} value={now.inFriendsRanking} onChange={(inFriendsRanking) => wish({ ...now, inFriendsRanking })}>{t('rankingLabel')}</SwitchRow>
    </Group>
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
    <Group title={t('myData')}>
      <div className="u-box">
        <b key={file?.name}>{file ? <span className="u-got k-quick"><Icon name="check" size={16} weight={2.8} />{t('fileReady')}</span> : t('myDataTitle')}</b>
        <p role="status">{trouble ?? (file ? t('fileSaved', { name: file.name, size: file.size }) : t('myDataText'))}</p>
        <Button size="small" look={file ? 'quiet' : 'soft'} icon="download" busy={ask.busy} onPress={() => void fetchFile()}>{file ? t('fileAgain') : t('getFile')}</Button>
      </div>
    </Group>
  );
}

function Blocked() {
  const t = useT(copy);
  const words = glossary[useLocale()].buttons;
  const list = useQuery('friends.blocked');
  const unblock = useMutation('friends.unblock');
  const free = async (person: PersonData) => {
    const done = await unblock.run({ personId: person.id });
    if (done.ok) {
      feel('zgoda');
      say(t('unblocked', { name: person.name }));
    } else sayWhy(done.error);
  };
  if (list.status === 'loading') return null;
  if (list.status === 'error') return <Group title={t('blocked')}><Row sub={t('nAgain')} onPress={list.refetch}>{t('blockedFailed')}</Row></Group>;
  if (!list.data.length) return null;
  return (
    <Group title={t('blocked')}>
      {list.data.map((person) => (
        <div key={person.id} className="u-row">
          <Person name={person.name} id={person.id} avatar={person.avatar} size={40} silent />
          <span className="u-row-main"><b>{person.name}</b></span>
          <TextButton label={`${words.unblock} ${person.name}`} disabled={unblock.busy} onPress={() => void free(person)}>{words.unblock}</TextButton>
        </div>
      ))}
    </Group>
  );
}

export default function Privacy({ entryKey }: ScreenProps<'guest.privacy'>) {
  const t = useT(copy);
  const standing = useStanding();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('privacy')} />
      {standing === 'stranger' || standing === 'terms' ? <><p className="u-note">{t('privacyStranger')}</p><Enter /></> : null}
      {standing === 'ready' ? <Switches /> : null}
      {standing !== 'stranger' && standing !== 'unknown' ? <MyData /> : null}
      {standing === 'ready' ? <Blocked /> : null}
      <Group title={t('documents')}><Row onPress={() => sheets.open('legal', { doc: 'privacy' })}>{t('policy')}</Row></Group>
    </Screen>
  );
}
