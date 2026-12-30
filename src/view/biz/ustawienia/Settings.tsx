import { useEffect, useRef, useState } from 'react';
import { data, describeError, useMutation, useQuery } from '../../api';
import type { BizNotifyPrefs, BizVenue, Id } from '../../api/contract';
import { copyText, notify, open, type Permission } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Block, Button, feel, Item, List, say, Screen, Stack, Text, Toggle, Wait, Word } from '../../kit';
import { OPERATOR } from '../../legal';
import { router, sheets, useScroll, useVenueId, worlds } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { useRoom } from '../wyniki/room';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';

const SIGNALS = ['bookings', 'reviews', 'weeklyReport'] as const satisfies readonly (keyof BizNotifyPrefs)[];
/** Small things that fail say so where the finger is. */
const onError = (error: unknown) => {
  feel('odmowa');
  say(describeError(error).title, { urgent: true });
};

export default function Settings({ entryKey, active }: ScreenProps<'biz.settings'>) {
  const t = useT(copy);
  const room = useRoom();
  const venueId = useVenueId();
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  const mine = useQuery('biz.venues.mine');
  const venue = useQuery('biz.venue.get', { venueId: venueId ?? '' }, { enabled: venueId !== null });
  const own = mine.data?.some(({ id }) => id === venueId) ?? false;
  const wasOwn = useRef<Id | null>(null);
  if (own) wasOwn.current = venueId;
  const lost = mine.data !== undefined && !own && wasOwn.current !== null && wasOwn.current === venueId;

  // Left the team, or the venue is gone: these settings were about it, so the screen ends with it. Not before
  // the sheet that did it has closed: `back` would only close that sheet.
  useEffect(() => {
    if (!lost || !active || !mine.data) return;
    // Not `keepVenue`: it leaves an admin inside a venue that is not theirs, and this one is gone for good.
    worlds.setVenue((mine.data.find(({ access }) => access === 'active') ?? mine.data[0])?.id ?? null);
    router.back();
  }, [lost, active, mine.data]);

  return (
    <Screen scroll scrollRef={box} left={<h1 className="k-text k-sub">{t('title')}</h1>} onClose={() => router.back()}>
      {lost ? <Wait blocks={[1.6, 1.6, 0.8]} height={600} />
        : venue.status === 'error' ? <Trouble error={venue.error} onAgain={venue.refetch} height={room(690)} />
        : venue.data && mine.data ? <Body venue={venue.data} own={own} />
        : mine.status === 'error' ? <Trouble error={mine.error} onAgain={mine.refetch} height={room(690)} />
        : <Wait blocks={[1.6, 1.6, 0.8]} rows={2} height={600} />}
    </Screen>
  );
}

function Body({ venue, own }: { venue: BizVenue; own: boolean }) {
  const t = useT(copy);
  const owner = venue.role === 'owner';
  const team = useQuery('biz.team.list', { venueId: venue.id }, { enabled: own });
  const me = team.data?.members.find((member) => member.me);
  const email = OPERATOR.email.trim();
  const show = useMutation('biz.venue.update', { onSuccess: () => feel('zgoda'), onError });

  const write = async () => {
    try {
      await open.url(`mailto:${email}`);
    } catch {
      await copyText(email).then(() => say(t('copied', { email })), () => say(email));
    }
  };

  return (
    <>
      {own ? <Signals venueId={venue.id} /> : <Text kind="small" style={{ padding: '10px 18px 16px' }}>{t('admin')}</Text>}
      <List title={t('app')}>
        <Item end={t('languageName')} onPress={() => sheets.open('language', {})}>{t('language')}</Item>
        <Item onPress={() => sheets.open('legal', { doc: 'biz' })}>{t('terms')}</Item>
        {email ? <Item end={email} onPress={() => void write()}>{t('contact')}</Item> : <Item sub={t('noContactText')}>{t('noContact')}</Item>}
      </List>
      {owner && venue.status === 'verified' ? (
        <Block tone="tint" height={venue.hidden ? 188 : 140} pad={6} role="group" label={t('seen')}>
          <Text kind="small" style={{ padding: '10px 14px 8px' }}>{t('seen')}</Text>
          <Toggle
            label={t('seen')} height={80} value={!venue.hidden} disabled={show.busy}
            on={[t('visible'), t('hide')]} off={[t('show'), t('hidden')]} offTone="open"
            onChange={(visible) => void show.run({ venueId: venue.id, patch: { hidden: !visible } })}
          />
          {venue.hidden ? <Text kind="note" style={{ padding: '10px 14px 0' }}>{t('hiddenText')}</Text> : null}
        </Block>
      ) : null}
      {me || owner ? (
        <List>
          {me ? <Item onPress={() => sheets.open('biz-member', { memberId: me.id })}>{t('leave')}</Item> : null}
          {owner ? <Item onPress={() => void sheets.ask('venue-remove', {})}>{t('remove')}</Item> : null}
        </List>
      ) : null}
    </>
  );
}

/** Three words. What rings is big, what is quiet is thin. */
function Signals({ venueId }: { venueId: Id }) {
  const t = useT(copy);
  const room = useRoom();
  const prefs = useQuery('biz.notify.get', { venueId });
  const [wanted, setWanted] = useState<Partial<BizNotifyPrefs>>({});
  const set = useMutation('biz.notify.set', { onError });
  if (prefs.status === 'error') return <Trouble error={prefs.error} onAgain={prefs.refetch} height={room(380)} />;
  if (!prefs.data) return <Wait blocks={[1.6, 1.6, 0.8]} height={room(400)} />;
  const now = { ...prefs.data, ...wanted };

  const flip = async (key: keyof BizNotifyPrefs) => {
    const value = !now[key];
    feel('zatrzask');
    setWanted((before) => ({ ...before, [key]: value }));
    await set.run({ venueId, [key]: value });
    // Kept or refused, the server's answer counts from here.
    setWanted((before) => {
      if (before[key] !== value) return before;
      const { [key]: _settled, ...rest } = before;
      return rest;
    });
  };
  return (
    <>
      <Text style={{ padding: '6px 18px 10px' }} as="h2">{t('notify')}</Text>
      <Stack height={room(400)}>
        {SIGNALS.map((key) => (
          <Block key={key} role="switch" checked={now[key]} label={t(key)} tone={now[key] ? 'active' : 'block'} grow={now[key] ? 1.7 : 0.8} tempo="choose" pad="12px 20px" onPress={() => void flip(key)}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'end', gap: 14, minHeight: 0 }}>
              <Word valign="middle" lines={1} style={{ alignSelf: 'stretch' }}>{t(key)}</Word>
              <Text kind="sub" align="end" style={{ whiteSpace: 'nowrap' }}>{t(now[key] ? 'on' : 'off')}</Text>
            </div>
          </Block>
        ))}
      </Stack>
      {SIGNALS.some((key) => now[key]) ? <PhoneOff /> : null}
    </>
  );
}

/** The switches above mean nothing while the phone itself keeps TAPI quiet. */
function PhoneOff() {
  const t = useT(copy);
  const [state, setState] = useState<Permission | null>(null);
  useEffect(() => {
    let here = true;
    const look = () => {
      if (!document.hidden) void notify.permission().then((next) => here && setState(next), () => undefined);
    };
    look();
    document.addEventListener('visibilitychange', look);
    return () => {
      here = false;
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  if (state === null || state === 'granted') return null;
  const canAsk = state === 'undetermined';
  const fix = async () => {
    try {
      if (!canAsk) return void (await open.settings());
      const next = await notify.ask();
      feel(next === 'granted' ? 'zgoda' : 'odmowa');
      setState(next);
      if (next === 'granted') void data.refreshAll();
    } catch (error) {
      onError(error);
    }
  };
  return (
    <Block tone="open" height={220} pad="16px 20px 14px" role="group" label={t('phoneOff')}>
      <Word valign="middle" lines={1} heading={2}>{t('phoneOff')}</Word>
      <Text kind="small" style={{ margin: '6px 0 12px' }}>{t('phoneOffText')}</Text>
      <Button size="small" tone="flip" onPress={() => void fix()}>{t(canAsk ? 'phoneAsk' : 'phoneSettings')}</Button>
    </Block>
  );
}
