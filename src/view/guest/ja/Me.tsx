import { data, useCountdown, useQuery, useSession } from '../../api';
import type { Booking, Claim, Me as MeData, Session } from '../../api/contract';
import { LEVELS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Block, Count, Line, Offline, Pair, Person, Problem, Stack, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { gate, router, sheets, useAccess } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { lettering, Room } from '../ustawienia/parts';
import { useShown } from '../nagrody/seen';
import { useKeepLocale } from '../ustawienia/locale';
import { copy } from './copy';
import { enterWorld } from './enter';

/** The one thing that is on now: a coupon that runs out beats a table that waits. */
function Coupon({ claim }: { claim: Claim }) {
  const t = useT(copy);
  const f = useFormat();
  const left = useCountdown(claim.expiresAt);
  if (left <= 0) return null;
  return (
    <Block tone={toneFor(claim.venue.id)} grow={1.35} morph={`claim-${claim.id}`} pad="14px 20px 16px" onPress={(press) => router.push('guest.claim', { claimId: claim.id }, press)}>
      <Word valign="middle">{f.pick(claim.title)}</Word>
      <div style={{ marginTop: 8 }}><Pair kind="small"><span>{t('couponNow', { venue: claim.venue.name })}</span><span>{f.countdown(left)}</span></Pair></div>
    </Block>
  );
}
function Table({ booking }: { booking: Booking }) {
  const t = useT(copy);
  const f = useFormat();
  const day = f.day(booking.date, { now: data.serverNow() });
  return (
    <Block tone={toneFor(booking.venue.id)} grow={1.35} morph={`booking-${booking.id}`} pad="14px 20px 16px" onPress={(press) => router.push('guest.booking', { bookingId: booking.id }, press)}>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 14 }}>
        <Word valign="middle">{f.time(booking.time)}</Word>
        <Text kind="small" align="end" style={{ alignSelf: 'center', flex: 'none', maxWidth: '38%' }}>{day}<br />{t('people', { count: booking.party })}</Text>
      </div>
      <div style={{ marginTop: 8 }}><Pair kind="small"><span>{booking.venue.name}</span><span>{booking.status === 'pending' ? t('waiting') : ''}</span></Pair></div>
    </Block>
  );
}
function Next() {
  const claims = useQuery('coupons.mine', { status: 'active' });
  const bookings = useQuery('bookings.mine', { when: 'upcoming' });
  const now = data.serverNow();
  const claim = claims.data?.items.find(({ expiresAt }) => Date.parse(expiresAt) > now);
  const booking = bookings.data?.items.find(({ status, endsAt }) => (status === 'confirmed' || status === 'pending') && Date.parse(endsAt) > now);
  return claim ? <Coupon key={claim.id} claim={claim} /> : booking ? <Table booking={booking} /> : null;
}

/** Points that came while another tab was on screen run up when somebody is back to see it. */
function Balance({ value, active }: { value: number; active: boolean }) {
  return <Count value={useShown(value, active)} valign="middle" />;
}

function Points({ active }: { active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const points = useQuery('points.get');
  if (points.status === 'loading') return <Stack grow={2}><Wait blocks={[1]} tone="amber" /></Stack>;
  if (points.status === 'error') {
    return <Block tone="amber" grow={2} role="alert" onPress={points.refetch}><Word valign="middle">{t('points')}</Word><Text kind="small">{t('pointsFailed')}</Text></Block>;
  }
  const { balance, level } = points.data;
  const name = LEVELS.find((one) => one.level === level.level)?.name;
  return (
    <Block tone="amber" grow={2} morph="points" label={`${t('points')}: ${balance}`} pad="18px 20px 16px" onPress={(press) => router.push('guest.points', {}, press)}>
      <Pair kind="small"><span>{t('points')}</span><span>{name ? f.pick(name) : ''}</span></Pair>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', paddingTop: 10 }}><Balance value={balance} active={active} /></div>
    </Block>
  );
}

/** The doors to the other two worlds, or an invitation for somebody who has no venue here yet. */
function Doors({ session }: { session: Session }) {
  const t = useT(copy);
  const biz = useAccess('biz');
  const admin = useAccess('admin');
  const invited = biz === 'start' || (biz === 'account' && session.flags.biz_signup);
  if (biz !== 'open' && !invited && admin !== 'open') return null;
  return (
    <Line grow={biz === 'open' ? 1.05 : 0.8}>
      {(biz === 'open' || invited) && (
        <Block tone="biz" grow={1.35} onPress={(press) => void enterWorld('biz', press)}>
          <Word align="middle" valign="middle" lines={1}>{biz === 'open' ? t('myVenue') : t('haveVenue')}</Word>
        </Block>
      )}
      {admin === 'open' && <Block tone="admin" onPress={(press) => void enterWorld('admin', press)}><Word align="middle" valign="middle">{t('panel')}</Word></Block>}
    </Line>
  );
}

function Tile({ word, to, grow = 1, shape }: { word: string; to: 'guest.saved' | 'guest.coupons' | 'guest.bookings' | 'guest.settings' | 'guest.account'; grow?: number; shape?: 'round' }) {
  return (
    <Block grow={grow} morph={to} {...(shape && { shape })} pad={shape ? '10% 12%' : '14px 18px'} onPress={(press) => router.push(to, {}, press)}>
      <Word align="middle" valign="middle">{word}</Word>
    </Block>
  );
}

function Inbox({ unread, grow = 1 }: { unread: number; grow?: number }) {
  const t = useT(copy);
  return (
    <Block grow={unread ? grow * 1.35 : grow} tone={unread ? 'active' : 'block'} morph="guest.inbox" label={unread ? `${t('inbox')}, ${t('unread', { count: unread })}` : t('inbox')} pad="12px 18px" onPress={(press) => router.push('guest.inbox', {}, press)}>
      <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 12 }}>
        <Word align="middle" valign="middle" grow={2.6}>{t('inbox')}</Word>
        {unread > 0 && <Word align="end" valign="middle">{unread > 99 ? '99+' : unread}</Word>}
      </div>
    </Block>
  );
}

function Known({ me, session, active }: { me: MeData; session: Session; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  useKeepLocale();
  return (
    <Room
      min={700}
      left={
        <TextButton label={`${me.name}. ${t('edit')}`} onPress={() => sheets.open('profile')}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Person name={me.name} id={me.id} avatar={me.avatar} size={40} silent />
            {/* Big letters on a narrow phone: the face stays, the name would run into „Ustawienia”. */}
            {window.innerWidth / lettering() < 300 ? null : <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '32vw' }}>{me.name.split(' ')[0]}</span>}
          </span>
        </TextButton>
      }
      right={<TextButton onPress={() => router.push('guest.settings')}>{t('settings')}</TextButton>}
    >
      <Points active={active} />
      {me.deletion ? (
        <Block tone="wine" grow={0.95} morph="set-account" pad="14px 20px 16px" onPress={(press) => router.push('guest.account', {}, press)}>
          <Text kind="small">{t('goneBy')}</Text>
          <Word valign="middle">{f.date(me.deletion.dueAt)}</Word>
        </Block>
      ) : <Next />}
      <Line grow={2.1}>
        <Stack>
          <Tile word={t('saved')} to="guest.saved" shape="round" grow={1.75} />
          <Tile word={t('coupons')} to="guest.coupons" />
        </Stack>
        <Stack grow={1.12}>
          <Inbox unread={session.unread} />
          <Tile word={t('bookings')} to="guest.bookings" grow={1.1} />
        </Stack>
      </Line>
      <Doors session={session} />
    </Room>
  );
}

/** Nobody signed in, new terms, or a block: one sentence and one way out. */
function Outside({ session }: { session: Session }) {
  const t = useT(copy);
  const { me } = session;
  if (me?.blocked) {
    return (
      <Room min={640} left={t('me')}>
        <Block tone="wine" grow={3} role="group">
          <Word heading={1} valign="middle">{t('blocked')}</Word>
          <Text kind="small" style={{ marginTop: 10 }}>{me.blocked.text || t('blockedText')}</Text>
        </Block>
        <Inbox unread={session.unread} />
        <Line grow={0.9}>
          <Tile word={t('settings')} to="guest.settings" grow={1.3} />
          <Tile word={t('account')} to="guest.account" />
        </Line>
      </Room>
    );
  }
  const [title, text, next] = !me ? (['strangerTitle', 'strangerText', 'signIn'] as const)
    : me.name ? (['newTerms', 'newTermsText', 'read'] as const)
    : (['startTitle', 'startText', 'finish'] as const);
  return (
    <Room min={600} left={t('me')} right={<TextButton onPress={() => router.push('guest.settings')}>{t('settings')}</TextButton>}>
      <Block tone="amber" grow={3} role="group">
        <Word heading={1} valign="middle">{t(title)}</Word>
        <Text kind="small" style={{ marginTop: 10 }}>{t(text)}</Text>
      </Block>
      <Block tone="active" grow={1.2} onPress={() => void gate.ask('account')}><Word align="middle" valign="middle">{t(next)}</Word></Block>
      <Doors session={session} />
    </Room>
  );
}

export default function Me({ active }: ScreenProps<'guest.me'>) {
  const t = useT(copy);
  const session = useQuery('session.get');
  if (session.status === 'loading') return <Room min={0} left={t('me')}><Wait blocks={[2, 1, [1, 1.12], 0.9]} /></Room>;
  if (session.status === 'error') {
    return <Room min={0} left={t('me')}>{session.error.code === 'offline' ? <Offline onAgain={session.refetch} /> : <Problem onAgain={session.refetch}>{t('failed')}</Problem>}</Room>;
  }
  const { me } = session.data;
  return me?.termsAccepted && !me.blocked ? <Known me={me} session={session.data} active={active} /> : <Outside session={session.data} />;
}
