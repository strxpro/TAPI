import { useEffect, useRef, useState } from 'react';
import { data, describeError, useMutation, useQuery } from '../../api';
import type { BizNotifyPrefs, BizVenue, Id } from '../../api/contract';
import { copyText, notify, open, type Permission } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, Eyebrow, feel, Icon, Item, List, say, Screen, SwitchRow, Wait, type IconName } from '../../kit';
import { OPERATOR } from '../../legal';
import { router, sheets, useScroll, useVenueId, worlds } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Title } from '../lokal/common';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import './ustawienia.css';

const SIGNALS = ['bookings', 'reviews', 'weeklyReport'] as const satisfies readonly (keyof BizNotifyPrefs)[];
const ICONS: Record<(typeof SIGNALS)[number], IconName> = { bookings: 'calendar', reviews: 'chat', weeklyReport: 'chart' };
/** Small things that fail say so where the finger is. */
const onError = (error: unknown) => {
  feel('odmowa');
  say(describeError(error).title, { urgent: true });
};

export default function Settings({ entryKey, active }: ScreenProps<'biz.settings'>) {
  const t = useT(copy);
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
    <Screen scroll scrollRef={box} left={<Title>{t('title')}</Title>} onClose={() => router.back()}>
      {lost ? <Wait rows={7} />
        : venue.status === 'error' ? <Trouble error={venue.error} onAgain={venue.refetch} />
        : venue.data && mine.data ? <Body venue={venue.data} own={own} />
        : mine.status === 'error' ? <Trouble error={mine.error} onAgain={mine.refetch} />
        : <Wait rows={7} />}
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
      {own ? <Signals venueId={venue.id} /> : <p className="b-lead">{t('admin')}</p>}
      <List title={t('app')}>
        <Item icon="globe" end={t('languageName')} onPress={() => sheets.open('language', {})}>{t('language')}</Item>
        <Item icon="doc" onPress={() => sheets.open('legal', { doc: 'biz' })}>{t('terms')}</Item>
        {email ? <Item icon="mail" sub={email} onPress={() => void write()}>{t('contact')}</Item> : <Item icon="mail" sub={t('noContactText')}>{t('noContact')}</Item>}
      </List>
      {owner && venue.status === 'verified' ? (
        <div className="bu-part" role="group" aria-label={t('seen')}>
          <Eyebrow>{t('seen')}</Eyebrow>
          <SwitchRow icon="eye" value={!venue.hidden} disabled={show.busy} sub={t(venue.hidden ? 'hiddenText' : 'visibleText')} onChange={(visible) => void show.run({ venueId: venue.id, patch: { hidden: !visible } })}>{t('visible')}</SwitchRow>
        </div>
      ) : null}
      {me || owner ? (
        <List>
          {me ? <Item icon="out" onPress={() => sheets.open('biz-member', { memberId: me.id })}>{t('leave')}</Item> : null}
          {owner ? <Item icon="trash" onPress={() => void sheets.ask('venue-remove', {})}>{t('remove')}</Item> : null}
        </List>
      ) : null}
    </>
  );
}

/** What the phone should speak up about. */
function Signals({ venueId }: { venueId: Id }) {
  const t = useT(copy);
  const prefs = useQuery('biz.notify.get', { venueId });
  const [wanted, setWanted] = useState<Partial<BizNotifyPrefs>>({});
  const set = useMutation('biz.notify.set', { onError });
  if (prefs.status === 'error') return <Trouble error={prefs.error} onAgain={prefs.refetch} />;
  if (!prefs.data) return <Wait rows={3} />;
  const now = { ...prefs.data, ...wanted };

  const flip = async (key: keyof BizNotifyPrefs) => {
    const value = !now[key];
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
    <div className="bu-part">
      <Eyebrow>{t('notify')}</Eyebrow>
      {SIGNALS.map((key) => <SwitchRow key={key} icon={ICONS[key]} value={now[key]} sub={t(`${key}Sub`)} onChange={() => void flip(key)}>{t(key)}</SwitchRow>)}
      {SIGNALS.some((key) => now[key]) ? <PhoneOff /> : null}
    </div>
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
    <div className="b-refused k-rise" role="group" aria-label={t('phoneOff')}>
      <span className="k-square"><Icon name="bell" size={16} /></span>
      <div>
        <b>{t('phoneOff')}</b>
        <p>{t('phoneOffText')}</p>
        <Button size="small" onPress={() => void fix()}>{t(canAsk ? 'phoneAsk' : 'phoneSettings')}</Button>
      </div>
    </div>
  );
}
