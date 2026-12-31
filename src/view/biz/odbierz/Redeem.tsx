/** The counter: one pin as big as a hand opens the camera, or six signs are typed. The answer fills the glass: a bright yes, a coral no. */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CODE_ALPHABET, SITE, cleanCode, parseLink, type ApiError, type Id, type RedeemCheck } from '../../api/contract';
import { data, isApiError, useAsk, useCountdown, useMutation, usePages, useQuery } from '../../api';
import { camera, holdScreen, open, type Permission } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Button, feel, Hold, Icon, Line, PinShape, Screen, Segments, Text, Wait, Word } from '../../kit';
import { useBlock, router, useStarting } from '../../shell/app';
import { useFullScreen } from '../../shell/bar';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { HUE, Part, Sun } from '../dzis/Sun';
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

/** The answer takes the whole glass, in the colour of what it says. */
const Answer = ({ hue, children, footer, onClose }: { hue: number; children: ReactNode; footer: ReactNode; onClose(): void }) => (
  <div className="od" {...barwa(hue)}>
    <Screen ground="full" onClose={onClose} footer={footer}><div className="od-middle">{children}</div></Screen>
  </div>
);

export default function Redeem({ params, entryKey, active }: ScreenProps<'biz.redeem'>) {
  const t = useT(copy);
  const here = useHere();
  const waiting = here.venue && (here.venue.access !== 'active' || here.venue.status !== 'verified');
  if (here.status === 'loading' || !here.id) return <Sun name={t('title')} top={here.status === 'error' ? <Trouble error={here.error} onAgain={here.again} /> : <Wait blocks={[0.6, 2, 0.6]} />} />;
  if (waiting) {
    return (
      <Sun
        name={t('title')}
        help="biz.redeem"
        top={<div className="od-wait"><span className="od-pin" aria-hidden="true"><PinShape className="od-shape" /><Icon name="clock" size={64} weight={2} /></span><h2>{t('notActive')}</h2><Button onPress={() => router.select('biz.today')}>{t('seeWhy')}</Button></div>}
      />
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
      const press = () => (may === 'blocked' ? void open.settings() : void scan());
      const top = (
        <>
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
            <div className="od-scan">
              <button type="button" className="od-pin" data-press="" data-wrong={wrong || undefined} onClick={press}>
                <PinShape className="od-shape" />
                <span><Icon name={off ? 'camera' : 'scan'} size={76} weight={1.9} /><b>{may === 'blocked' ? t('settings') : off ? t('camera') : t('scan')}</b></span>
              </button>
              {wrong ? <p role="alert" className="od-hint">{t('notCoupon')}</p>
                : off ? <p className="od-hint">{may === 'blocked' ? words.permissions.cameraCoupon.off : words.permissions.cameraCoupon.body}</p> : null}
            </div>
          ) : (
            <Keys
              typed={step.at === 'keys' ? step.typed : step.code.length === LENGTH ? step.code : ''}
              busy={step.at === 'checking'}
              onType={(typed) => setStep({ at: 'keys', typed })}
              onFull={(full) => void check(full)}
            />
          )}
        </>
      );
      return <Sun className="od-counter" name={t('title')} help="biz.redeem" top={top}>{typing ? null : <Recent venueId={venueId} today={used} />}</Sun>;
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
            const done = await confirm.run({ venueId, claimId, ...(answer.crew && { crewHere: true }) });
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
          why={answer.at && (answer.why === 'used' || answer.why === 'expired' || answer.why === 'not_now')
            ? t(answer.why === 'used' ? 'usedAt' : answer.why === 'expired' ? 'expiredAt' : 'startsAt', { at: f.moment(answer.at, { now: data.serverNow() }) })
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

/** What went over the counter, newest first: the question „was it already given?” has an answer without anybody's help. */
function Recent({ venueId, today }: { venueId: Id; today: number }) {
  const t = useT(copy);
  const f = useFormat();
  const list = usePages('biz.redeem.recent', { venueId });
  if (list.status === 'error') return <Trouble error={list.error} onAgain={list.refetch} />;
  if (list.status !== 'ready') return <Wait blocks={[0.4, 0.7, 0.7]} />;
  if (!list.data.items.length) return null;
  return (
    <Part title={t('recent')} aside={today ? t('today', { count: today }) : undefined}>
      <ul className="od-recent">
        {list.data.items.map(({ id, at, title, by }) => (
          <li key={id}><b>{f.pick(title)}</b><small>{[f.moment(at, { now: data.serverNow() }), by].filter(Boolean).join(' · ')}</small></li>
        ))}
      </ul>
      {list.hasMore ? <Button look="soft" busy={list.loadingMore} onPress={() => void list.loadMore()}>{t('more')}</Button> : null}
    </Part>
  );
}

/** Yes: what to hand over and for how long. Held to the end, the same colour says that it is done. */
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
  const { reward, guest, visits, crew } = answer;
  if (left <= 0 && !busy && !given) return <No big={words.redeem.no} why={t('over')} code="" action={t('next')} onAction={onClose} onClose={onClose} />;
  const worth = reward.type === 'percent' ? t('off', { count: reward.percent }) : reward.type === 'price' ? f.money(reward.priceGrosze) : '';
  const footer = given ? (
    <Line className="k-rise">
      <Button look="quiet" onPress={() => calmly(() => { onClose(); router.select('biz.today'); })}>{t('ready')}</Button>
      <Button icon="scan" onPress={() => calmly(onClose)}>{t('next')}</Button>
    </Line>
  ) : (
    <Hold busy={busy} label={t('holdLabel', { title, guest })} onDone={() => void onGive(answer.claimId)}>
      <Text align="middle" kind="row">{crew ? t('holdCrew', { count: crew }) : t('hold')}</Text>
    </Hold>
  );
  return (
    <Answer hue={given ? HUE.scans : HUE.guests} footer={footer} onClose={() => (given ? calmly(onClose) : onClose())}>
      <div key={given ? 'done' : 'yes'} className="od-said" data-signs={given ? undefined : words.redeem.yes.length} style={longest(t('done'))}>
        {given ? <span className="od-tick" aria-hidden="true"><PinShape className="od-shape" /><Icon name="check" size={52} weight={3.2} /></span> : null}
        <Word heading={1} label={given ? t('done') : `${words.redeem.yes}. ${title}`}>{given ? t('done') : words.redeem.yes}</Word>
      </div>
      <div className="od-reward">
        <b>{title}</b>
        {terms || worth ? <p>{[worth, terms].filter(Boolean).join(' · ')}</p> : null}
      </div>
      <p className="od-guest">
        <span>{guest}</span>
        {visits === undefined ? null : <span data-first={visits < 2 || undefined}>{visits < 2 ? t('first') : t('returns', { count: visits })}</span>}
        {crew ? <span>{t('crew', { count: crew })}</span> : null}
        {given ? <span>{at.current}</span> : <span role="timer">{t('left', { time: f.countdown(left) })}</span>}
      </p>
      {given && used ? <p className="od-hint">{t('today', { count: used })}</p> : null}
      {failed && !given ? <p role="alert" className="od-hint">{t('notSure')}</p> : null}
    </Answer>
  );
}

/** The longest word decides how big all of them can be. */
const longest = (text: string): CSSProperties => ({ '--longest': Math.max(5, ...text.split(/\s+/).map((word) => word.length)) } as CSSProperties);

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
    <Answer hue={quiet ? HUE.stories : HUE.events} onClose={onClose} footer={<Button onPress={() => calmly(onAction)}>{action}</Button>}>
      <div className="od-said" data-signs={quiet ? undefined : big.length} style={longest(big)}><Word heading={1}>{big}</Word></div>
      <p className="od-why">{why}</p>
      {code.length === LENGTH ? <p className="od-spelt">{code}</p> : null}
    </Answer>
  );
}
