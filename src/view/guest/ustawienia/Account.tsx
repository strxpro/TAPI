/** „Konto i bezpieczeństwo”: the address, ways in, devices, a copy of everything, and the way out. */
import { useRef, useState } from 'react';
import { data as api, useAsk, useMutation, useProblem, useQuery, useSession, useWays } from '../../api';
import type { Device, Provider } from '../../api/contract';
import { shareFile } from '../../feel/bridge';
import { dateKey, useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, PageHead, say, Screen, TextButton, Wait } from '../../kit';
import { gate, router, sheets, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { Going } from '../ja/parts';
import { End } from './Card';
import { copy } from './copy';
import { DANGER, Group, Pinned, Row, sayWhy, useStanding } from './parts';

export default function Account({ entryKey }: ScreenProps<'guest.account'>) {
  const t = useT(copy);
  const session = useSession();
  const me = session?.me;
  const ready = useStanding() === 'ready';
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  return (
    <Screen scroll scrollRef={box} onClose={() => router.back()}>
      <PageHead bar={false} title={t('accountRow')} />
      {!session ? <Wait rows={5} /> : !me ? <Button arrow onPress={() => void gate.ask('account')}>{t('signIn')}</Button> : (
        <div className="me-card">
          {me.deletion ? <Going deletion={me.deletion} /> : null}
          <Group>
            {ready ? <Row icon="user" hue={172} sub={t('yoursText')} onPress={(press) => router.push('guest.profile', {}, press)}>{t('yours')}</Row> : null}
            {ready
              ? <Row icon="mail" hue={37} sub={me.email} onPress={() => sheets.open('new-email')}>{t('email')}</Row>
              : <div className="u-row"><Pinned icon="mail" hue={37} /><span className="u-row-main"><b>{t('email')}</b><small>{me.email}</small></span></div>}
          </Group>
          <SignInWays />
          <Devices />
          <MyData />
          {me.deletion ? null : <div className="u-end"><End /></div>}
        </div>
      )}
    </Screen>
  );
}

const BRAND: Record<Provider, string> = { google: 'Google', apple: 'Apple' };
const TROUBLE = { offline: 'wayOffline', taken: 'wayTaken', late: 'wayLate', last: 'wayLast' } as const;

/** Google and Apple, only when this server has them. Until the owner has the keys there is nothing to show. */
function SignInWays() {
  const t = useT(copy);
  const list = useWays(useLocale());
  if (!list.ways?.length) return null;
  const flip = async (provider: Provider, on: boolean) => {
    feel('dotyk');
    if (await (on ? list.disconnect(provider) : list.connect(provider))) feel(on ? 'cofnij' : 'zgoda');
  };
  return (
    <Group title={t('ways')} note={list.sample ? `${t('wayCode')} ${t('waySample')}` : t('wayCode')}>
      {list.ways.map(({ provider, connected, removable }) => {
        const busy = list.busy?.provider === provider;
        const trouble = list.trouble?.provider === provider ? list.trouble.what : null;
        const state = trouble ? t(trouble in TROUBLE ? TROUBLE[trouble as keyof typeof TROUBLE] : 'wayFailed') : !connected ? t('wayOff') : connected.hidden || !connected.email ? t(connected.hidden ? 'wayHidden' : 'wayOn') : connected.email;
        return (
          <div key={provider} className="u-row">
            <Pinned icon="lock" hue={connected ? 172 : 250} />
            <span className="u-row-main"><b>{BRAND[provider]}</b><small role={trouble ? 'alert' : undefined}>{state}</small></span>
            {busy ? <TextButton onPress={list.cancel}>{t('wayBack')}</TextButton>
              : <TextButton label={`${t(connected ? 'wayDrop' : 'wayConnect')}: ${BRAND[provider]}`} disabled={Boolean(list.busy) || Boolean(connected && !removable)} onPress={() => void flip(provider, Boolean(connected))}>{t(connected ? 'wayDrop' : 'wayConnect')}</TextButton>}
          </div>
        );
      })}
    </Group>
  );
}

const KINDS = { iphone: 'dIphone', ipad: 'dIpad', android: 'dAndroid', computer: 'dComputer', other: 'dOther' } as const;

function Devices() {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('account.devices');
  const out = useMutation('account.signOutDevice');
  const others = useMutation('account.signOutOthers');
  if (list.status === 'loading') return <Group title={t('devices')}><Wait rows={2} /></Group>;
  if (list.status === 'error') return <Group title={t('devices')}><Row icon="refresh" sub={t('nAgain')} onPress={list.refetch}>{t('devicesFailed')}</Row></Group>;
  const nameOf = ({ type, app }: Device) => (app ? t(KINDS[type]) : t('dBrowser', { name: t(KINDS[type]) }));
  const drop = async (device: Device) => {
    const done = await out.run({ deviceId: device.id });
    if (!done.ok) return sayWhy(done.error);
    feel('zgoda');
    say(t('dGone'));
  };
  const dropAll = async () => {
    const done = await others.run({});
    if (!done.ok) return sayWhy(done.error);
    feel('zgoda');
    say(t('dOthersDone', { count: done.value.signedOut }));
  };
  const rest = list.data.filter(({ current }) => !current);
  return (
    <Group title={t('devices')} note={t('devicesText')}>
      {[...list.data].sort((a, b) => Number(b.current) - Number(a.current)).map((device) => (
        <div key={device.id} className="u-row">
          <Pinned icon={device.type === 'computer' ? 'globe' : 'phone'} hue={device.current ? 172 : 250} />
          <span className="u-row-main"><b>{nameOf(device)}</b><small>{device.current ? t('dThis') : t('dSeen', { when: f.relative(device.lastSeenAt) })}</small></span>
          {device.current ? null : <TextButton label={t('dOutName', { name: nameOf(device) })} disabled={out.busy || others.busy} onPress={() => void drop(device)}>{t('dOut')}</TextButton>}
        </div>
      ))}
      {rest.length > 1 ? <div className="u-box" {...barwa(DANGER)}><Button size="small" look="soft" busy={others.busy} onPress={() => void dropAll()}>{t('dOthers')}</Button></div> : null}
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
    <Group title={t('myDataTitle')}>
      <div className="u-box">
        {file ? <b className="u-got k-quick"><Icon name="check" size={20} weight={3} />{t('fileReady')}</b> : null}
        <p role="status">{trouble ?? (file ? t('fileSaved', { name: file.name, size: file.size }) : t('myDataText'))}</p>
        <Button size="small" look="soft" icon="download" busy={ask.busy} onPress={() => void fetchFile()}>{file ? t('fileAgain') : t('getFile')}</Button>
      </div>
    </Group>
  );
}
