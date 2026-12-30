import { useEffect, useRef, useState } from 'react';
import { data, useCountdown, useMutation, useProblem, useQuery } from '../../api';
import { makeLink, type Claim as Coupon } from '../../api/contract';
import { holdScreen } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, Count, feel, Line, Pair, Qr, Screen, Stamp, Text, TextButton, toneFor, Wait, Word } from '../../kit';
import { calm, onDraw, Spring, SPRINGS } from '../../motion';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { Trouble } from '../lokal/parts';
import { knownClaim } from './known';
import { copy } from './copy';
import '../lokal/lokal.css';
import './rezerwacja.css';

export default function Claim({ params, active }: ScreenProps<'guest.claim'>) {
  const f = useFormat();
  const claim = useQuery('coupons.status', params, { staleMs: 0 });
  const frame = { onClose: () => void router.back() };
  const [known] = useState(() => knownClaim(params.claimId));
  // The code itself waits for the server: an old one must never be shown to the staff.
  if (claim.status === 'loading' && known)
    return (
      <Screen {...frame} tone={toneFor(known.venue.id)} left={<><Text as="span" lines={2}>{f.pick(known.title)}</Text><Text as="span" kind="note">{known.venue.name}</Text></>}>
        <Wait blocks={[2, 1.4, 0.5]} tone="tint" />
      </Screen>
    );
  if (claim.status === 'loading') return <Screen {...frame} left=" "><Wait blocks={[2, 1.4, 0.5]} /></Screen>;
  if (claim.status === 'error') return <Screen {...frame}><Trouble error={claim.error} onAgain={claim.refetch} what="thing" /></Screen>;
  const { venue, title } = claim.data;
  return (
    <Screen {...frame} tone={toneFor(venue.id)} left={<><Text as="span" lines={2}>{f.pick(title)}</Text><Text as="span" kind="note">{venue.name}</Text></>}>
      <Shown claim={claim.data} active={active} onAsk={claim.refetch} />
    </Screen>
  );
}

function Shown({ claim, active, onAsk }: { claim: Coupon; active: boolean; onAsk(): void }) {
  const left = useCountdown(claim.status === 'active' ? claim.expiresAt : null);
  const live = claim.status === 'active' && left > 0;
  /** It was open when this screen came: whatever happened since happened in front of these eyes. */
  const [opened] = useState(claim.status === 'active');
  const now = opened && claim.status !== 'active';
  useEffect(() => {
    if (!now) return;
    // The staff's phone changed it, so nothing here knows that the lists are old.
    data.invalidate(['coupons.mine', 'points.get', 'venues.get']);
    if (claim.status === 'expired') feel('opor');
  }, [now, claim.status]);
  // The code dies in the same second. The server says what happened with the points.
  const over = claim.status === 'active' && left === 0;
  const ask = useRef(onAsk);
  ask.current = onAsk;
  useEffect(() => {
    if (over) ask.current();
  }, [over]);
  useEffect(() => (live && active ? holdScreen() : undefined), [live, active]);

  if (claim.status === 'used') return <Used claim={claim} now={now} />;
  if (claim.status !== 'active') return <Back claim={claim} now={now} />;
  if (!live || !claim.token || !claim.code) return <Checking />;
  return <Code claim={claim} token={claim.token} code={claim.code} left={left} />;
}

function Checking() {
  const t = useT(copy);
  return <><Text kind="row" style={{ padding: '20px 16px' }}>{t('checking')}</Text><Wait blocks={[2, 1]} tone="tint" /></>;
}

function Code({ claim, token, code, left }: { claim: Coupon; token: string; code: string; left: number }) {
  const t = useT(copy);
  const f = useFormat();
  const w = glossary[useLocale()];
  const cancel = useMutation('coupons.cancel');
  const problem = useProblem(cancel.error, data.serverNow());
  const [asking, setAsking] = useState(false);
  const total = Math.max(1, Date.parse(claim.expiresAt) - Date.parse(claim.createdAt));
  const time = f.countdown(left);
  const row = <><b className="c-clock">{time}</b><span>{t('showStaff')}</span></>;
  const giveBack = async () => {
    const done = await cancel.run({ claimId: claim.id });
    if (done.ok) feel('cofnij');
    else feel('odmowa');
  };
  return (
    <>
      <div className="c-qr"><Qr value={makeLink('claim', token)} size={320} /></div>
      <Word grow={1} heading={1} valign="middle" label={t('codeLabel', { code: [...code].join(' ') })} style={{ margin: '14px 14px 10px' }}>{`${code.slice(0, 3)}\n${code.slice(3)}`}</Word>
      {asking ? (
        <div role="alert" style={{ display: 'grid', gap: 8, padding: '0 0 4px' }}>
          <Text kind="small" style={{ padding: '0 14px' }}>{problem ? `${problem.title}. ${problem.body}` : `${w.ask.returnCoupon.title} ${claim.cost ? w.ask.returnCoupon.body : ''}`}</Text>
          <Line height={76}><Button grow={1} tone="flip" onPress={() => setAsking(false)}>{w.buttons.keep}</Button><Button grow={1} tone="tint" busy={cancel.busy} onPress={() => void giveBack()}>{w.buttons.returnCoupon}</Button></Line>
        </div>
      ) : (
        <>
          <div className="c-time k-text k-sub" role="timer" aria-label={t('timeLeft', { time })}>
            <div aria-hidden="true">{row}</div>
            <div aria-hidden="true" className="c-time-left" style={{ clipPath: `inset(0 ${(100 - (100 * Math.max(0, left - 1000)) / total).toFixed(2)}% 0 0 round 36px)` }}>{row}</div>
          </div>
          <div className="k-text k-small" style={{ alignSelf: 'center' }}><TextButton onPress={() => setAsking(true)}>{w.buttons.returnCoupon}</TextButton></div>
        </>
      )}
    </>
  );
}

/** Taken by the staff: the block of colour floods the screen from where the code was. */
function Used({ claim, now }: { claim: Coupon; now: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const flood = useRef<HTMLDivElement>(null);
  const [wave] = useState(() => new Spring(now && !calm() ? 0 : 1, SPRINGS.flood));
  const [landed, setLanded] = useState(!now);
  useEffect(() => {
    if (!now) return;
    feel('bum');
    const stamp = setTimeout(() => setLanded(true), calm() ? 0 : 420);
    const off = onDraw(() => {
      const el = flood.current;
      if (!el) return;
      const p = wave.p;
      el.style.clipPath = p >= 1 && wave.t === 1 ? '' : `circle(${(p * 130).toFixed(1)}% at 50% 34%)`;
    });
    wave.to(1);
    return () => {
      clearTimeout(stamp);
      off();
      wave.stop();
    };
  }, [now, wave]);
  const when = claim.usedAt ? f.moment(claim.usedAt, { now: data.serverNow() }) : '';
  return (
    <div ref={flood} className="c-flood" data-tone="flip" role="status" style={now && !calm() ? { clipPath: 'circle(0% at 50% 34%)' } : undefined}>
      <div>
      <span style={{ flex: 1, display: 'grid', placeItems: 'center' }}>{landed ? <Stamp hit={now} size={Math.round(Math.min(290, window.innerWidth * 0.7, window.innerHeight * 0.34))} date={claim.usedAt ? f.date(claim.usedAt, 'short') : ''}>{claim.venue.name}</Stamp> : null}</span>
      <Word grow={0.9} heading={1} valign="bottom" align="middle" style={{ margin: '14px 14px 0' }}>{t('enjoy')}</Word>
      <Pair><span style={{ padding: '14px' }}>{f.pick(claim.title)}</span><span style={{ padding: '14px' }}>{when}</span></Pair>
      <Line height={76}><Button grow={1} tone="tint" onPress={() => void router.back()}>{t('backToVenue')}</Button></Line>
      </div>
    </div>
  );
}

/** Time is up or it was given back: the points are seen coming home, counted by the server. */
function Back({ claim, now }: { claim: Coupon; now: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const points = useQuery('points.get', {}, { staleMs: 0 });
  const refetch = points.refetch;
  useEffect(() => {
    refetch();
    if (now && claim.refunded && claim.cost) feel('punkty');
  }, [refetch, now, claim.refunded, claim.cost]);
  const back = claim.refunded && claim.cost > 0;
  const title = claim.status === 'expired' ? t('timeUp') : t('returned');
  const go = () => {
    const below = router.nav.stacks[router.tab].at(-2);
    if (below?.name === 'guest.venue') router.back();
    else router.replace('guest.venue', { venueId: claim.venue.id });
  };
  return (
    <>
      {back ? <Count value={claim.cost} from={now ? 0 : claim.cost} format={(value) => `+${f.number(value, 0)}`} heading={2} valign="middle" align="middle" style={{ margin: '0 14px' }} /> : null}
      <Word heading={1} grow={0.8} valign="middle" align="middle" style={{ margin: '0 14px' }}>{title}</Word>
      <Text style={{ padding: '14px 16px 20px' }}>{back ? (points.data ? t('pointsBack', { points: f.points(points.data.balance) }) : ' ') : t('freeBack')}</Text>
      <Line height={76}><Button grow={1} tone="flip" onPress={go}>{t('backToVenue')}</Button></Line>
    </>
  );
}
