/** The counter: a dark room with one mint light. Scan the guest's coupon or type its six signs, hold, done. */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CODE_ALPHABET, SITE, cleanCode, parseLink, type ApiError, type Id, type RedeemCheck } from '../../api/contract';
import { data, isApiError, useAsk, useCountdown, useMutation, useQuery } from '../../api';
import { camera, holdScreen, open, type Permission } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Hold, Icon, Line, PageHead, Screen, ScanFrame, Segments, Text, Wait, Word } from '../../kit';
import { useBlock, router, useStarting } from '../../shell/app';
import { useFullScreen } from '../../shell/bar';
import type { ScreenProps } from '../../shell/routes';
import { Trouble, useHere, useLostAccess } from '../dzis/venue';
import { useShort } from '../dzis/short';
import { copy } from './copy';
import './odbierz.css';

const LENGTH = 6;

type Yes = Extract<RedeemCheck, { ok: true }>;
type Step =
  | { at: 'ready' }
  | { at: 'keys'; typed: string }
  | { at: 'checking'; code: string }
  | { at: 'answer'; code: string; answer: RedeemCheck }
  | { at: 'unsure'; code: string; error: ApiError }
  | { at: 'given'; code: string; answer: Yes };

/** Always night in here, in the colours of the first drawing, whatever the rest of the phone wears. */
const Dark = ({ children, onClose, title, over, nav = false }: { children: ReactNode; onClose?: () => void; title?: string; over?: ReactNode; nav?: boolean }) => (
  <div className="od" data-world="guest" data-theme="dark">
    <Screen {...(onClose && { onClose })} nav={nav}>
      {title ? <PageHead title={title} eyebrow={over} /> : null}
      {children}
    </Screen>
  </div>
);

export default function Redeem({ params, entryKey, active }: ScreenProps<'biz.redeem'>) {
  const t = useT(copy);
  const here = useHere();
  const waiting = here.venue && (here.venue.access !== 'active' || here.venue.status !== 'verified');
  if (here.status === 'loading' || !here.id) {
    return <Dark title={t('title')} nav>{here.status === 'error' ? <Trouble error={here.error} onAgain={here.again} /> : <Wait blocks={[0.6, 2, 0.6]} />}</Dark>;
  }
  if (waiting) {
    return (
      <Dark title={t('title')} nav>
        <div className="od-middle">
          <Round icon="clock" />
          <Word heading={2} align="middle">{t('notActive')}</Word>
          <Button size="small" onPress={() => router.select('biz.today')}>{t('seeWhy')}</Button>
        </div>
      </Dark>
    );
  }
  return <Counter key={here.id} venueId={here.id} code={params.code} entryKey={entryKey} active={active} />;
}

function Counter({ venueId, code, entryKey, active }: { venueId: Id; code: string | undefined; entryKey: string; active: boolean }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const starting = useStarting();
  const [step, setStep] = useState<Step>({ at: 'ready' });
  const [may, setMay] = useState<Permission | null>(null);
  const [wrong, setWrong] = useState(false);
  const { run: preview } = useAsk('biz.redeem.preview');
  const today = useQuery('biz.today.get', { venueId });
  const confirm = useMutation('biz.redeem.confirm');
  /** Only the newest check may speak: a slow answer to an older code must not cover a new one. */
  const run = useRef(0);
  const scanning = useRef(false);
  const short = useShort();
  useFullScreen(entryKey, step.at !== 'ready' && (short || (step.at !== 'keys' && step.at !== 'checking')));
  useLostAccess(step.at === 'unsure' ? step.error : null);

  const check = useCallback(async (typed: string) => {
    const mine = ++run.current;
    setStep({ at: 'checking', code: typed });
    const done = await preview({ venueId, code: typed });
    if (mine !== run.current) return;
    if (done.ok) {
      feel(done.value.ok ? 'zgoda' : 'odmowa');
      setStep({ at: 'answer', code: typed, answer: done.value });
    } else if (done.error) {
      feel('opor');
      setStep({ at: 'unsure', code: typed, error: done.error });
    } else setStep({ at: 'ready' });
  }, [preview, venueId]);

  /** A coupon's address, or six characters written by hand somewhere. */
  const read = (text: string): string | null => {
    const link = parseLink(text);
    if (link) return link.kind === 'claim' ? link.code : null;
    const plain = cleanCode(text);
    return plain.length === LENGTH ? plain : null;
  };

  const scan = async () => {
    if (scanning.current) return;
    scanning.current = true;
    const found = await camera.scan({ title: t('title'), hint: t('scanHint'), accept: [`${SITE}/k/`], wrong: t('scanWrong'), manual: true }).catch(() => null);
    scanning.current = false;
    setMay(await camera.permission().catch(() => null));
    if (found?.status === 'manual') return setStep({ at: 'keys', typed: '' });
    if (found?.status !== 'code') return;
    const text = read(found.text);
    if (text) void check(text);
    else {
      feel('odmowa');
      setWrong(true);
    }
  };

  useEffect(() => {
    if (active) void camera.permission().then(setMay, () => setMay(null));
  }, [active]);
  // A link from the guest's phone: the code is already known.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!code || starting || opened.current === code) return;
    opened.current = code;
    void check(code.length > LENGTH ? code : cleanCode(code));
  }, [code, starting, check]);

  const next = () => {
    run.current++;
    confirm.reset();
    setWrong(false);
    setStep({ at: 'ready' });
  };
  // "Back" closes the answer, or stops the check, before it leaves the counter. While a coupon is being given it only waits.
  useBlock(entryKey, step.at !== 'ready', () => {
    if (!confirm.busy) next();
    return true;
  });
  const used = today.data?.coupons.used ?? 0;

  switch (step.at) {
    case 'ready':
    case 'keys':
    case 'checking': {
      const typing = step.at !== 'ready';
      const off = may === 'blocked' || (may !== null && may !== 'granted');
      return (
        <Dark {...(!(typing && short) && { title: t('title') })} nav={!typing || !short} over={used ? t('today', { count: used }) : null}>
          <Segments
            label={t('how')}
            value={typing ? 'type' : 'scan'}
            options={[{ id: 'scan', name: t('byScan') }, { id: 'type', name: t('type') }]}
            onChange={(id) => {
              run.current++;
              setWrong(false);
              setStep(id === 'type' ? { at: 'keys', typed: '' } : { at: 'ready' });
            }}
          />
          {step.at === 'ready' ? (
            <div className="od-scan k-rise">
              <button type="button" className="od-frame" aria-hidden="true" tabIndex={-1} onClick={() => (may === 'blocked' ? void open.settings() : void scan())}>
                <ScanFrame still={off}><Icon name={off ? 'camera' : 'qr'} size={74} weight={1.3} /></ScanFrame>
              </button>
              {wrong ? <p role="alert" className="od-hint" data-wrong="">{t('notCoupon')}</p>
                : <p className="od-hint">{may === 'blocked' ? words.permissions.cameraCoupon.off : off ? words.permissions.cameraCoupon.body : t('ask')}</p>}
              <Button icon="scan" onPress={() => (may === 'blocked' ? void open.settings() : void scan())}>{may === 'blocked' ? t('settings') : off ? t('camera') : t('scan')}</Button>
            </div>
          ) : (
            <Keys
              typed={step.at === 'keys' ? step.typed : step.code.length === LENGTH ? step.code : ''}
              busy={step.at === 'checking'}
              onType={(typed) => setStep({ at: 'keys', typed })}
              onFull={(full) => void check(full)}
            />
          )}
        </Dark>
      );
    }
    case 'answer':
    case 'given': {
      const { answer, code: typed } = step;
      return answer.ok ? (
        <Coupon
          key={typed}
          answer={answer}
          given={step.at === 'given'}
          used={used}
          busy={confirm.busy}
          failed={confirm.error}
          onClose={next}
          onGive={async (claimId) => {
            const done = await confirm.run({ venueId, claimId });
            if (!done.ok) return;
            if (!done.value.ok) {
              feel('odmowa');
              setStep({ at: 'answer', code: typed, answer: done.value });
              return;
            }
            feel('stempel');
            setStep({ at: 'given', code: typed, answer });
          }}
        />
      ) : (
        <No
          big={words.redeem.no}
          why={answer.at && (answer.why === 'used' || answer.why === 'expired')
            ? t(answer.why === 'used' ? 'usedAt' : 'expiredAt', { at: f.moment(answer.at, { now: data.serverNow() }) })
            : answer.why === 'used' || answer.why === 'expired' ? words.redeem.why[answer.why] : t(answer.why)}
          code={typed}
          action={t('next')}
          onAction={next}
          onClose={next}
        />
      );
    }
    case 'unsure': {
      const { error } = step;
      const until = isApiError(error, 'limit') ? error.details.retryAt : null;
      const adminOnly = isApiError(error, 'not_allowed');
      return (
        <No
          quiet
          big={until || adminOnly ? t('stop') : t('dontKnow')}
          why={adminOnly ? t('admin') : until ? t('until', { time: f.time(until) }) : t(isApiError(error, 'offline') ? 'noNet' : 'slow')}
          code={step.code}
          action={until || adminOnly ? words.buttons.close : t('again')}
          onAction={() => (until || adminOnly ? next() : void check(step.code))}
          onClose={next}
        />
      );
    }
  }
}

/** Six big letters and a keyboard that has only what a code can have. The sixth one checks by itself. */
function Keys({ typed, busy, onType, onFull }: { typed: string; busy: boolean; onType(typed: string): void; onFull(full: string): void }) {
  const t = useT(copy);
  // Fingers are faster than React: the truth of what was pressed lives here.
  const now = useRef(typed);
  now.current = busy ? now.current : typed;
  const press = (key: string) => {
    if (busy || now.current.length >= LENGTH) return;
    const next = now.current + key;
    now.current = next;
    feel('dotyk');
    if (next.length === LENGTH) onFull(next);
    else onType(next);
  };
  const erase = () => {
    if (busy || !now.current) return;
    now.current = now.current.slice(0, -1);
    feel('przeskok');
    onType(now.current);
  };
  const live = useRef({ press, erase });
  live.current = { press, erase };
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.key === 'Backspace') return live.current.erase();
      const key = cleanCode(event.key);
      if (event.key.length === 1 && key) live.current.press(key);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, []);
  return (
    <div className="od-type k-rise" data-busy={busy || undefined}>
      <div className="od-code" role="img" aria-label={t('code', { count: typed.length })} data-busy={busy || undefined}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <span key={i} data-on={typed[i] ? '' : undefined} data-next={(!busy && i === typed.length) || undefined}>{typed[i] ? <b>{typed[i]}</b> : null}</span>
        ))}
      </div>
      <p role="status" className="od-hint">{busy ? t('checking') : t('typeHint')}</p>
      <div className="od-keys" data-busy={busy || undefined}>
        {[...CODE_ALPHABET].map((key) => <button key={key} type="button" data-press="" aria-label={t('key', { key })} onClick={() => press(key)}>{key}</button>)}
        <button type="button" data-press="" data-erase="" aria-label={t('erase')} onClick={erase} disabled={!typed || busy}><Icon name="back" size={20} weight={2} /></button>
      </div>
    </div>
  );
}

/** The mark over an answer: a tick that lands, a cross, a clock. */
function Round({ icon, look = 'quiet' }: { icon: 'check' | 'close' | 'clock' | 'offline'; look?: 'yes' | 'no' | 'quiet' }) {
  return (
    <span className="od-round" data-look={look} {...(look === 'no' && { 'data-world': 'guest', 'data-accent': 'glina', 'data-theme': 'dark' })} aria-hidden="true">
      {look === 'yes' ? <i /> : null}
      <Icon name={icon} size={34} weight={2.8} />
    </span>
  );
}

/** Yes: what to hand over and for how long. Held to the end, the same card says that it is done. */
function Coupon({ answer, given, used, busy, failed, onGive, onClose }: { answer: Yes; given: boolean; used: number; busy: boolean; failed: ApiError | null; onGive(claimId: Id): Promise<void>; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const left = useCountdown(answer.expiresAt);
  useEffect(() => holdScreen(), []);
  const at = useRef('');
  if (given && !at.current) at.current = f.time(new Date(data.serverNow()).toISOString());
  const calmly = useCalmFinger(given);
  const title = f.pick(answer.title);
  const terms = f.pick(answer.terms);
  const { reward, guest } = answer;
  if (left <= 0 && !busy && !given) return <No big={words.redeem.no} why={t('over')} code="" action={t('next')} onAction={onClose} onClose={onClose} />;
  const worth = reward.type === 'percent' ? t('off', { count: reward.percent }) : reward.type === 'price' ? f.money(reward.priceGrosze) : '';
  return (
    <Dark onClose={() => (given ? calmly(onClose) : onClose())}>
      <div className="od-middle">
        {given ? <Round key="given" icon="check" look="yes" /> : null}
        <div key={given ? 'done' : 'yes'} className="od-word" data-yes={!given || undefined}>
          <Word align="middle" heading={1} label={given ? t('done') : `${words.redeem.yes}. ${title}`}>{given ? t('done') : words.redeem.yes}</Word>
        </div>
        <div className="od-reward">
          <b>{title}</b>
          {terms || worth ? <p>{[worth, terms].filter(Boolean).join(' · ')}</p> : null}
          <footer><span>{guest}</span><span>{given ? at.current : <span role="timer">{t('left', { time: f.countdown(left) })}</span>}</span></footer>
        </div>
        {given && used ? <p className="od-hint">{t('today', { count: used })}</p> : null}
      </div>
      {failed && !given ? <p role="alert" className="od-hint" data-wrong="">{t('notSure')}</p> : null}
      {given ? (
        <Line className="k-rise" style={{ '--turn': 4 } as CSSProperties}>
          <Button look="quiet" onPress={() => calmly(onClose)}>{t('next')}</Button>
          <Button onPress={() => calmly(() => { onClose(); router.select('biz.today'); })}>{t('ready')}</Button>
        </Line>
      ) : (
        <Hold busy={busy} label={t('holdLabel', { title, guest })} onDone={() => void onGive(answer.claimId)}>
          <Text align="middle" kind="row">{t('hold')}</Text>
        </Hold>
      )}
    </Dark>
  );
}

/** The finger that held the button is still there, and a fast typist is one tap ahead: a new screen is not pressed at once. */
function useCalmFinger(state: unknown): (action: () => void) => void {
  const since = useRef(0);
  const was = useRef<unknown>(undefined);
  if (!since.current || was.current !== state) {
    since.current = performance.now();
    was.current = state;
  }
  return (action) => void (performance.now() - since.current > 600 && action());
}

/** No, or no answer at all: the two must never look alike. */
function No({ big, why, code, action, quiet = false, onAction, onClose }: { big: string; why: string; code: string; action: string; quiet?: boolean; onAction(): void; onClose(): void }) {
  const calmly = useCalmFinger(true);
  return (
    <Dark onClose={onClose}>
      <div className="od-middle">
        <Round icon={quiet ? 'offline' : 'close'} look={quiet ? 'quiet' : 'no'} />
        <div className="od-word"><Word align="middle" heading={1}>{big}</Word></div>
        <p className="od-why">{why}</p>
        {code.length === LENGTH ? <p className="od-hint od-spelt">{code}</p> : null}
      </div>
      <Button onPress={() => calmly(onAction)}>{action}</Button>
    </Dark>
  );
}
