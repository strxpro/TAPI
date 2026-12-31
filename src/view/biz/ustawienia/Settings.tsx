import { useEffect, useRef, useState } from 'react';
import { data, describeError, useMutation, useQuery } from '../../api';
import { SITE, type BizNotifyPrefs, type BizVenue, type Device, type Id } from '../../api/contract';
import { boot, copyText, notify, open, share, type Permission } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, feel, Icon, Item, List, PinShape, say, SwitchRow, TextButton, Wait, type IconName } from '../../kit';
import { OPERATOR } from '../../legal';
import { router, sheets, useScroll, useVenueId, worlds } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Part, Sun } from '../dzis/Sun';
import '../lokal/common.css';
import { setSignals, signalsOn } from '../silnik/guide';
import { Trouble } from '../wyniki/Trouble';
import { copy } from './copy';
import './ustawienia.css';

const SIGNALS = ['bookings', 'taps', 'reviews', 'weeklyReport', 'orders', 'hints'] as const satisfies readonly (keyof BizNotifyPrefs)[];
const ICONS: Record<(typeof SIGNALS)[number], IconName> = { bookings: 'calendar', taps: 'tap', reviews: 'chat', weeklyReport: 'chart', orders: 'stand', hints: 'spark' };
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
    <Sun name={t('title')} help="biz.settings" onClose={() => router.back()} scrollRef={box}
      top={lost ? <Wait rows={7} />
        : venue.status === 'error' ? <Trouble error={venue.error} onAgain={venue.refetch} />
        : venue.data && mine.data ? own ? <Signals venueId={venue.data.id} /> : <p className="bu-admin">{t('admin')}</p>
        : mine.status === 'error' ? <Trouble error={mine.error} onAgain={mine.refetch} />
        : <Wait rows={7} />}>
      {!lost && venue.data && mine.data ? <Body venue={venue.data} own={own} /> : null}
    </Sun>
  );
}

function Body({ venue, own }: { venue: BizVenue; own: boolean }) {
  const t = useT(copy);
  const owner = venue.role === 'owner';
  const team = useQuery('biz.team.list', { venueId: venue.id }, { enabled: own });
  const me = team.data?.members.find((member) => member.me);
  const email = OPERATOR.email.trim();
  const locale = useLocale();
  const show = useMutation('biz.venue.update', { onSuccess: () => feel('zgoda'), onError });

  const write = async () => {
    try {
      await open.url(`mailto:${email}`);
    } catch {
      await copyText(email).then(() => say(t('copied', { email })), () => say(email));
    }
  };

  const invite = async () => {
    const sent = await share({ text: t('inviteText'), url: `${SITE}/${locale}/dla-lokali` }).catch(() => null);
    if (sent?.shared) feel('zgoda');
  };

  return (
    <>
      <Devices />
      <Part title={t('app')}>
        <div className="su-list"><List label={t('app')}>
          <Item icon="info" sub={t('tourSub')} onPress={() => sheets.open('biz-tour', {})}>{t('tour')}</Item>
          <Item icon="globe" end={t('languageName')} onPress={() => sheets.open('language', {})}>{t('language')}</Item>
          <Item icon="share" sub={t('inviteSub')} onPress={() => void invite()}>{t('invite')}</Item>
          <Item icon="doc" onPress={() => sheets.open('legal', { doc: 'biz' })}>{t('terms')}</Item>
          {email ? <Item icon="mail" sub={email} onPress={() => void write()}>{t('contact')}</Item> : <Item icon="mail" sub={t('noContactText')}>{t('noContact')}</Item>}
        </List></div>
      </Part>
      {owner && venue.status === 'verified' ? (
        <Part title={t('seen')}>
          <SwitchRow icon="eye" value={!venue.hidden} disabled={show.busy} sub={t(venue.hidden ? 'hiddenText' : 'visibleText')} onChange={(visible) => void show.run({ venueId: venue.id, patch: { hidden: !visible } })}>{t('visible')}</SwitchRow>
        </Part>
      ) : null}
      {me || owner ? (
        <div className="su-list"><List>
          {me ? <Item icon="out" onPress={() => sheets.open('biz-member', { memberId: me.id })}>{t('leave')}</Item> : null}
          {owner ? <Item icon="trash" onPress={() => void sheets.ask('venue-remove', {})}>{t('remove')}</Item> : null}
        </List></div>
      ) : null}
      <p className="bu-foot">{t('foot', { version: boot.appVersion })}</p>
    </>
  );
}

const KINDS: Record<Device['type'], 'dIphone' | 'dIpad' | 'dAndroid' | 'dComputer' | 'dOther'> = { iphone: 'dIphone', ipad: 'dIpad', android: 'dAndroid', computer: 'dComputer', other: 'dOther' };

/** „Bezpieczeństwo”: where this account is open now, and one button that closes it everywhere else. */
function Devices() {
  const t = useT(copy);
  const f = useFormat();
  const list = useQuery('account.devices');
  const out = useMutation('account.signOutDevice', { onError });
  const rest = useMutation('account.signOutOthers', { onError });
  const nameOf = ({ type, app }: Device) => (app ? t(KINDS[type]) : t('dBrowser', { name: t(KINDS[type]) }));
  const now = data.serverNow();
  const drop = async (one: Device) => {
    const done = await out.run({ deviceId: one.id });
    if (!done.ok) return;
    feel('zgoda');
    say(t('dGone', { name: nameOf(one) }));
  };
  const dropAll = async () => {
    const done = await rest.run({});
    if (!done.ok) return;
    feel('zgoda');
    say(t('dAllGone', { count: done.value.signedOut }), { tone: 'yes' });
  };
  const others = list.data?.filter(({ current }) => !current) ?? [];
  return (
    <Part title={t('safe')}>
      {list.status === 'loading' ? <Wait rows={2} /> : list.status === 'error' ? <Trouble error={list.error} onAgain={list.refetch} /> : (
        <ul className="bu-devices">
          {list.data.map((one) => (
            <li key={one.id}>
              <span className="su-way-pin" aria-hidden="true"><PinShape size={46} /><Icon name={one.type === 'computer' ? 'globe' : 'tap'} size={21} weight={2.1} /></span>
              <span><b>{nameOf(one)}</b><small>{one.current ? t('dThis') : t('dSeen', { when: f.relative(one.lastSeenAt, { now }) })}</small></span>
              {one.current ? null : <TextButton disabled={out.busy || rest.busy} label={`${t('dOut')}: ${nameOf(one)}`} onPress={() => void drop(one)}>{t('dOut')}</TextButton>}
            </li>
          ))}
        </ul>
      )}
      {others.length > 1 ? <Button look="soft" icon="out" busy={rest.busy} onPress={() => void dropAll()}>{t('dAll')}</Button> : null}
      <p className="su-text">{t('safeText')}</p>
    </Part>
  );
}

/** What the phone should speak up about. */
function Signals({ venueId }: { venueId: Id }) {
  const t = useT(copy);
  const prefs = useQuery('biz.notify.get', { venueId });
  const [wanted, setWanted] = useState<Partial<BizNotifyPrefs>>({});
  const set = useMutation('biz.notify.set', { onError });
  const [loud, setLoud] = useState(signalsOn);
  if (prefs.status === 'error') return <Trouble error={prefs.error} onAgain={prefs.refetch} />;
  if (!prefs.data) return <Wait rows={3} />;
  const now = { ...prefs.data, ...wanted };

  const flip = async (key: keyof BizNotifyPrefs) => {
    const value = !(now[key] ?? key !== 'taps');
    setWanted((before) => ({ ...before, [key]: value }));
    await set.run({ venueId, [key]: value });
    // Kept or refused, the server's answer counts from here.
    setWanted((before) => {
      if (before[key] !== value) return before;
      const { [key]: _settled, ...rest } = before;
      return rest;
    });
  };
  // An older server does not say these: what it leaves out works as it does there.
  const value = (key: keyof BizNotifyPrefs) => now[key] ?? key !== 'taps';
  return (
    <>
      <h2 className="bu-big">{t('notify')}</h2>
      {SIGNALS.some(value) ? <PhoneOff /> : null}
      <div className="bu-part su-card" role="group" aria-label={t('notify')}>
        {SIGNALS.map((key) => <SwitchRow key={key} icon={ICONS[key]} value={value(key)} sub={t(`${key}Sub`)} onChange={() => void flip(key)}>{t(key)}</SwitchRow>)}
        <SwitchRow icon="bell" value={loud} sub={t('loudSub')} onChange={(next) => { setSignals(next); setLoud(next); feel(next ? 'zgoda' : 'dotyk'); }}>{t('loud')}</SwitchRow>
      </div>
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
