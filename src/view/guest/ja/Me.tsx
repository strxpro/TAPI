/** „Profil”: a face, a name and four parts: Konto, Zapisane, Nagrody, Ustawienia. */
import { useRef, useState, type CSSProperties } from 'react';
import { data, useCountdown, useQuery } from '../../api';
import type { Booking, Claim, Me as MeData, Session } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Offline, PageHead, Person, pressOf, Problem, Screen, Segments, Wait } from '../../kit';
import { gate, router, sheets, useAccess, useScroll } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { useKeepLocale } from '../ustawienia/locale';
import { Group, Row } from '../ustawienia/parts';
import { SettingsPart } from '../ustawienia/Settings';
import { copy } from './copy';
import { Details, Going } from './Details';
import { enterWorld } from './enter';
import { RewardsPart } from './Rewards';
import { SavedPart } from './SavedPart';
import './ja.css';

type Part = 'account' | 'saved' | 'rewards' | 'settings';
const PARTS: readonly Part[] = ['account', 'saved', 'rewards', 'settings'];

/** Where this person was the last time. In memory: another person starts from the beginning. */
let last: { person: string; part: Part } | null = null;

function CouponNow({ claim }: { claim: Claim }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  if (left <= 0) return null;
  return <Now big={f.countdown(left)} title={f.pick(claim.title)} sub={t('couponNow', { venue: claim.venue.name })} morph={`claim-${claim.id}`} hot onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)} />;
}
function TableNow({ booking }: { booking: Booking }) {
  const t = useT(copy);
  const f = useFormat();
  const day = f.day(booking.date, { now: data.serverNow() });
  return <Now big={f.time(booking.time)} title={booking.venue.name} sub={[day, t('people', { count: booking.party }), booking.status === 'pending' ? t('waiting') : null].filter(Boolean).join(' · ')} morph={`booking-${booking.id}`} onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)} />;
}
function Now({ big, title, sub, morph, hot, onPress }: { big: string; title: string; sub: string; morph: string; hot?: boolean; onPress(press: ReturnType<typeof pressOf>): void }) {
  return (
    <button type="button" className="me-now" data-press="" data-morph={morph} data-hot={hot || undefined} onClick={(event) => { feel('dotyk'); onPress(pressOf(event, event.currentTarget, morph)); }}>
      <b>{big}</b><span><strong>{title}</strong><small>{sub}</small></span><Icon name="next" size={16} weight={2} />
    </button>
  );
}

/** The one thing that is on now: a coupon that runs out beats a table that waits. */
function Next() {
  const claims = useQuery('coupons.mine', { status: 'active' });
  const bookings = useQuery('bookings.mine', { when: 'upcoming' });
  const now = data.serverNow();
  const claim = claims.data?.items.find(({ expiresAt }) => Date.parse(expiresAt) > now);
  const booking = bookings.data?.items.find(({ status, endsAt }) => (status === 'confirmed' || status === 'pending') && Date.parse(endsAt) > now);
  return claim ? <CouponNow key={claim.id} claim={claim} /> : booking ? <TableNow booking={booking} /> : null;
}

/** The doors to the other two worlds, or an invitation for somebody who has no venue here yet. */
function Doors({ session }: { session: Session }) {
  const t = useT(copy);
  const biz = useAccess('biz');
  const admin = useAccess('admin');
  const invited = biz === 'start' || (biz === 'account' && session.flags.biz_signup);
  return (
    <>
      {biz === 'open' || admin === 'open' ? (
        <Group title={t('places2')}>
          {biz === 'open' ? <Row icon="shop" ink="kobalt" sub={t('myVenueText')} onPress={(press) => void enterWorld('biz', press)}>{t('myVenue')}</Row> : null}
          {admin === 'open' ? <Row icon="chart" ink="sliwka" sub={t('panelText')} onPress={(press) => void enterWorld('admin', press)}>{t('panel')}</Row> : null}
        </Group>
      ) : null}
      {invited ? (
        <button type="button" className="me-invite" data-press="" onClick={(event) => { feel('dotyk'); void enterWorld('biz', pressOf(event, event.currentTarget)); }}>
          <span><b>{t('haveVenue')}</b><small>{t('haveVenueText')}</small></span><Icon name="next" size={16} weight={2} />
        </button>
      ) : null}
    </>
  );
}

function AccountPart({ me, session }: { me: MeData; session: Session }) {
  const t = useT(copy);
  return (
    <>
      {me.deletion ? <Going deletion={me.deletion} /> : <Next />}
      <Details me={me} />
      <Group title={t('yours')}>
        <Row icon="calendar" onPress={(press) => router.push('guest.bookings', {}, press)}>{t('bookings')}</Row>
        <Inbox unread={session.unread} />
      </Group>
      <Doors session={session} />
    </>
  );
}

function Inbox({ unread }: { unread: number }) {
  const t = useT(copy);
  return <Row icon="mail" {...(unread > 0 && { value: unread > 99 ? '99+' : String(unread), dot: true, label: `${t('inbox')}, ${t('unread', { count: unread })}` })} onPress={(press) => router.push('guest.inbox', {}, press)}>{t('inbox')}</Row>;
}

function Known({ me, session, active, entryKey }: { me: MeData; session: Session; active: boolean; entryKey: string }) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const [part, setPart] = useState<Part>(last?.person === me.id ? last.part : 'account');
  const from = useRef(part);
  useKeepLocale();
  useScroll(entryKey, box);
  const go = (next: Part) => {
    from.current = part;
    last = { person: me.id, part: next };
    if (box.current) box.current.scrollTop = 0;
    setPart(next);
  };
  const edit = () => {
    feel('dotyk');
    sheets.open('profile');
  };
  const side = Math.sign(PARTS.indexOf(part) - PARTS.indexOf(from.current));
  return (
    <Screen scroll scrollRef={box}>
      <PageHead
        title={me.name}
        sub={<>{me.email}<button type="button" className="me-face" data-press="" aria-label={t('edit')} onClick={edit}><Person name={me.name} id={me.id} avatar={me.avatar} size={56} silent /></button></>}
      />
      <div className="me-tabs">
        <Segments<Part> label={t('me')} value={part} onChange={go} options={[{ id: 'account', name: t('account') }, { id: 'saved', name: t('saved') }, { id: 'rewards', name: t('rewards') }, { id: 'settings', name: t('settings') }]} />
      </div>
      <div key={part} className="me-part" style={{ '--side': side } as CSSProperties}>
        {part === 'account' ? <AccountPart me={me} session={session} /> : part === 'saved' ? <SavedPart me={me} /> : part === 'rewards' ? <RewardsPart active={active} /> : <SettingsPart active={active} />}
      </div>
    </Screen>
  );
}

/** Nobody signed in, new terms, or a block: one sentence and one way out. */
function Outside({ session, entryKey }: { session: Session; entryKey: string }) {
  const t = useT(copy);
  const { me } = session;
  const box = useRef<HTMLDivElement>(null);
  const biz = useAccess('biz');
  useScroll(entryKey, box);
  const blocked = me?.blocked;
  const [title, text, next] = blocked ? (['blocked', 'blockedText', 'write'] as const)
    : !me ? (['strangerTitle', 'strangerText', 'signIn'] as const)
    : me.name ? (['newTerms', 'newTermsText', 'read'] as const)
    : (['startTitle', 'startText', 'finish'] as const);
  return (
    <Screen scroll scrollRef={box}>
      <PageHead title={t('me')} />
      <section className="me-out">
        <span className="me-out-mark" aria-hidden="true"><Icon name={blocked ? 'lock' : 'user'} size={24} /></span>
        <h2>{t(title)}</h2>
        <p>{blocked?.text || t(text)}</p>
        {me ? null : <ul>{(['perk1', 'perk2', 'perk3'] as const).map((perk) => <li key={perk}><i><Icon name="check" size={11} weight={3.2} /></i>{t(perk)}</li>)}</ul>}
        <Button arrow={!blocked} onPress={() => (blocked ? router.push('guest.help') : void gate.ask('account'))}>{t(next)}</Button>
        {!me && session.flags.biz_signup && biz !== 'open' ? (
          <p className="me-out-biz">{t('haveVenueShort')} <button type="button" data-press="" onClick={(event) => { feel('dotyk'); void enterWorld('biz', pressOf(event, event.currentTarget)); }}>{t('bizSignIn')}</button></p>
        ) : null}
      </section>
      <Group>
        {blocked ? <><Inbox unread={session.unread} /><Row icon="user" onPress={(press) => router.push('guest.account', {}, press)}>{t('account')}</Row></> : null}
        <Row icon="gear" sub={t('settingsText')} onPress={(press) => router.push('guest.settings', {}, press)}>{t('settings')}</Row>
        <Row icon="info" onPress={(press) => router.push('guest.help', {}, press)}>{t('help')}</Row>
      </Group>
      {biz === 'open' || (me && !blocked) ? <Doors session={session} /> : null}
    </Screen>
  );
}

export default function Me({ active, entryKey }: ScreenProps<'guest.me'>) {
  const t = useT(copy);
  const session = useQuery('session.get');
  if (session.status !== 'ready') {
    return (
      <Screen>
        <PageHead title={t('me')} />
        {session.status === 'loading' ? <Wait blocks={[0.6, 2, 1]} /> : session.error.code === 'offline' ? <Offline onAgain={session.refetch} /> : <Problem onAgain={session.refetch}>{t('failed')}</Problem>}
      </Screen>
    );
  }
  const { me } = session.data;
  return me?.termsAccepted && !me.blocked ? <Known key={me.id} me={me} session={session.data} active={active} entryKey={entryKey} /> : <Outside session={session.data} entryKey={entryKey} />;
}
