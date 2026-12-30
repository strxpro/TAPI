import { useCallback, useEffect, useRef, useState } from 'react';
import { CODE_ALPHABET, SITE, cleanCode, parseLink, type ApiError, type Id, type RedeemCheck } from '../../api/contract';
import { data, isApiError, useAsk, useCountdown, useMutation, useQuery } from '../../api';
import { camera, holdScreen, open, type Permission } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Block, feel, Hold, Line, Pair, Screen, Stack, Stamp, Text, Wait, Word } from '../../kit';
import { router, useStarting } from '../../shell/app';
import { useFullScreen } from '../../shell/bar';
import type { ScreenProps } from '../../shell/routes';
import { Alert, Trouble, useHere, useLostAccess } from '../dzis/venue';
import { useNarrow } from '../dzis/short';
import { copy } from './copy';
import './odbierz.css';

const LENGTH = 6;

type Step =
  | { at: 'ready' }
  | { at: 'keys'; typed: string }
  | { at: 'checking'; code: string }
  | { at: 'answer'; code: string; answer: RedeemCheck }
  | { at: 'unsure'; code: string; error: ApiError }
  | { at: 'given'; title: string };

export default function Redeem({ params, entryKey, active }: ScreenProps<'biz.redeem'>) {
  const t = useT(copy);
  const here = useHere();
  const waiting = here.venue && (here.venue.access !== 'active' || here.venue.status !== 'verified');
  if (here.status === 'loading' || !here.id) {
    return <Screen tone="action">{here.status === 'error' ? <Trouble error={here.error} onAgain={here.again} /> : <Wait blocks={[2.2, 0.6]} />}</Screen>;
  }
  if (waiting) {
    return (
      <Screen tone="action" left={t('title')}>
        <Stack>
          <Block tone="deep" grow={2.4} pad={24}><Word align="middle" valign="middle" heading={1}>{t('notActive')}</Word></Block>
          <Block tone="card" grow={0.8} onPress={() => router.select('biz.today')}><Word align="middle" valign="middle">{t('seeWhy')}</Word></Block>
        </Stack>
      </Screen>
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
  useFullScreen(entryKey, step.at !== 'ready');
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
  const narrow = useNarrow();
  const used = today.data?.coupons.used ?? 0;

  switch (step.at) {
    case 'ready':
      return (
        <Screen tone="action" left={t('title')} right={used && !narrow ? t('today', { count: used }) : ''}>
          <Stack>
            {may === 'granted' || may === null ? (
              <Block key="scan" tone="deep" grow={2.4} onPress={() => void scan()} pad={24}><Word align="middle" valign="middle" tall>{t('scan')}</Word></Block>
            ) : (
              <Block key="scan" tone="deep" grow={2.4} onPress={() => (may === 'blocked' ? void open.settings() : void scan())} pad={24}>
                <Text read>{may === 'blocked' ? words.permissions.cameraCoupon.off : words.permissions.cameraCoupon.body}</Text>
                <Word valign="bottom">{may === 'blocked' ? t('settings') : t('camera')}</Word>
              </Block>
            )}
            {wrong ? <Block tone="active" grow={0.4}><Alert middle>{t('notCoupon')}</Alert></Block> : null}
            <Block tone="card" grow={0.8} onPress={() => { setWrong(false); setStep({ at: 'keys', typed: '' }); }}><Word align="middle" valign="middle">{t('type')}</Word></Block>
          </Stack>
        </Screen>
      );
    case 'keys':
    case 'checking':
      return (
        <Screen tone="action" left={t('title')} onClose={next}>
          <Keys
            typed={step.at === 'keys' ? step.typed : step.code.slice(0, step.code.length === LENGTH ? LENGTH : 0)}
            busy={step.at === 'checking'}
            onType={(typed) => setStep({ at: 'keys', typed })}
            onFull={(full) => void check(full)}
          />
        </Screen>
      );
    case 'answer':
      return step.answer.ok ? (
        <Yes
          key={step.code}
          answer={step.answer}
          busy={confirm.busy}
          failed={confirm.error}
          onClose={next}
          onGive={async (claimId, title) => {
            const done = await confirm.run({ venueId, claimId });
            if (!done.ok) return;
            if (!done.value.ok) {
              feel('odmowa');
              setStep({ at: 'answer', code: step.code, answer: done.value });
              return;
            }
            feel('stempel');
            setStep({ at: 'given', title });
          }}
        />
      ) : (
        <No
          big={words.redeem.no}
          why={step.answer.at && (step.answer.why === 'used' || step.answer.why === 'expired')
            ? t(step.answer.why === 'used' ? 'usedAt' : 'expiredAt', { at: f.moment(step.answer.at, { now: data.serverNow() }) })
            : step.answer.why === 'used' || step.answer.why === 'expired' ? words.redeem.why[step.answer.why] : t(step.answer.why)}
          code={step.code}
          action={t('next')}
          onAction={next}
          onClose={next}
        />
      );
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
    case 'given':
      return <Given title={step.title} used={used} onNext={next} />;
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
    <Stack gap={10}>
      <div className="od-code" role="img" aria-label={t('code', { count: typed.length })}>
        {Array.from({ length: LENGTH }, (_, i) => (
          <span key={i} data-tone={typed[i] ? 'card' : 'deep'} data-on={typed[i] ? '' : undefined}>{typed[i] ? <Word align="middle" valign="middle" tall>{typed[i]}</Word> : null}</span>
        ))}
      </div>
      <div role="status" data-hug=""><Text align="middle">{busy ? t('checking') : ' '}</Text></div>
      <div className="od-keys" data-hug="">
        {[...CODE_ALPHABET].map((key) => (
          <Block key={key} tone="tint" radius={20} pad="10px 6px" label={t('key', { key })} onPress={() => press(key)}><Word align="middle" valign="middle" maxSize={34}>{key}</Word></Block>
        ))}
        <Block tone="deep" radius={20} pad={0} label={t('erase')} onPress={erase} disabled={!typed || busy} style={{ gridColumn: 'span 5' }}><Word align="middle" valign="middle" maxSize={34}>←</Word></Block>
      </div>
    </Stack>
  );
}

function Yes({ answer, busy, failed, onGive, onClose }: { answer: Extract<RedeemCheck, { ok: true }>; busy: boolean; failed: ApiError | null; onGive(claimId: Id, title: string): Promise<void>; onClose(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const left = useCountdown(answer.expiresAt);
  useEffect(() => holdScreen(), []);
  const title = f.pick(answer.title);
  const terms = f.pick(answer.terms);
  const { reward, guest } = answer;
  const over = left <= 0 && !busy;
  if (over) return <No big={words.redeem.no} why={t('over')} code="" action={t('next')} onAction={onClose} onClose={onClose} />;
  return (
    <Screen tone="yes" left={guest} right={<span role="timer">{t('left', { time: f.countdown(left) })}</span>} onClose={onClose}>
      <Stack>
        <Block tone="card" grow={2.1} pad="18px 20px" className="od-answer">
          <Word align="middle" valign="middle" label={`${words.redeem.yes}. ${title}`} heading={1}>{words.redeem.yes}</Word>
        </Block>
        <Block tone="tint" grow={1.05} pad="16px 20px">
          <Word valign="middle" style={{ marginBottom: 8 }}>{title}</Word>
          <Pair kind="small"><span>{terms}</span><span>{reward.type === 'percent' ? t('off', { count: reward.percent }) : reward.type === 'price' ? f.money(reward.priceGrosze) : ''}</span></Pair>
        </Block>
        {failed ? <Alert middle>{t('notSure')}</Alert> : null}
        <Hold tone="number" grow={0.72} busy={busy} label={t('holdLabel', { title, guest })} onDone={() => void onGive(answer.claimId, title)}>
          <Word align="middle" valign="middle" style={{ margin: '14px 18px' }}>{t('hold')}</Word>
        </Hold>
      </Stack>
    </Screen>
  );
}

/** The finger that held the button is still there, and a fast typist is one tap ahead: a new screen is not pressed at once. */
function useCalmFinger(action: () => void): () => void {
  const [since] = useState(() => performance.now());
  return () => void (performance.now() - since > 600 && action());
}

function Given({ title, used, onNext }: { title: string; used: number; onNext(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const next = useCalmFinger(onNext);
  const [at] = useState(() => new Date(data.serverNow()).toISOString());
  return (
    <Screen tone="yes" onClose={next} left={title}>
      <Stack>
        <Block tone="card" grow={2.2} className="od-answer" pad="22px 20px 18px">
          <Word align="middle" valign="middle" heading={1}>{t('done')}</Word>
          <Text align="middle">{used ? t('today', { count: used }) : ''}</Text>
          <span className="od-stamp"><Stamp hit size={132} date={f.time(at)}>{title}</Stamp></span>
        </Block>
        <Block tone="number" grow={0.8} onPress={next}><Word align="middle" valign="middle">{t('next')}</Word></Block>
      </Stack>
    </Screen>
  );
}

/** No, or no answer at all: the two must never look alike. */
function No({ big, why, code, action, quiet = false, onAction, onClose }: { big: string; why: string; code: string; action: string; quiet?: boolean; onAction(): void; onClose(): void }) {
  const act = useCalmFinger(onAction);
  return (
    <Screen tone={quiet ? 'block' : 'number'} left={code.length === LENGTH ? code : ''} onClose={onClose}>
      <Stack>
        <Block tone={quiet ? 'card' : 'action'} grow={2.1} pad="18px 20px" className="od-answer"><Word align="middle" valign="middle" heading={1}>{big}</Word></Block>
        <Block tone="deep" grow={0.95} pad="16px 22px"><Word valign="middle" maxSize={52}>{why}</Word></Block>
        <Line grow={0.62}><Block tone="card" onPress={act}><Word align="middle" valign="middle">{action}</Word></Block></Line>
      </Stack>
    </Screen>
  );
}
