/**
 * One capsule through its whole life. Filling: things drop in between the halves, and whoever looks after it presses the halves together
 * with a held finger. Closed: only the days that are left. Ready: one touch cuts it open and everything flies out.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { data, useCountdown, useMutation, useQuery, type ApiError } from '../../api';
import type { Capsule as CapsuleData, CapsuleThing } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, IconButton, Nazwa, Person, Photo, Screen, shake, useAct, Wait, ZnakLokalu } from '../../kit';
import { fill } from '../../feel/feel';
import { calm, clamp, HOLD_MS, onTick, Spring, SPRINGS } from '../../motion';
import { router, sheets } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa } from '../../theme';
import { takeCard } from '../pocztowka/hand';
import { useShot } from '../relacje/photo';
import { playEffect } from '../rozmowa/effects';
import { Glyph } from '../rozmowa/glyphs';
import { THEME_HUE } from '../rozmowa/look';
import { Odmowa, Trouble } from '../rozmowa/parts';
import { Bar } from '../ekipa/Bar';
import { VoiceBubble } from '../rozmowa/voice';
import '../rozmowa/talk.css';
import { copy } from './copy';
import { useSaid } from './say';
import { Shell } from './Shell';
import './kapsula.css';

const HUES = [92, 355, 232, 293, 37] as const;
const APART = 0.72;
const PARTY_MS = 1_900;
/** Where the things fly to, from the middle of the capsule: x and y in px, then the turn. */
const OUT = [[-112, -76, -13], [112, -92, 11], [2, -14, -5], [-118, 62, 8], [116, 50, -9], [6, 128, 6]] as const;

export default function Capsule({ params: { capsuleId }, entryKey, active }: ScreenProps<'guest.capsule'>) {
  const t = useT(copy);
  const one = useQuery('capsules.get', { capsuleId }, { pollMs: active ? 30_000 : false });
  const hue = one.data ? THEME_HUE[one.data.theme] : 355;
  useLight(entryKey, hue);
  const close = () => { feel('cofnij'); void router.back(); };
  const bar = (
    <Bar title={one.data?.name ?? ''} after={130} start={<IconButton icon="back" look="ink" label={t('back')} onPress={close} />}
      end={<IconButton icon="more" look="ink" label={t('more')} disabled={!one.data} onPress={() => { feel('dotyk'); sheets.open('capsule-more', { capsuleId }); }} />} />
  );
  return (
    <div className="ka" {...barwa(hue)}>
      <Screen scroll ground="full" nav={false}>
        {bar}
        {one.status === 'loading' ? <Wait blocks={[2.6, 1]} /> : one.status === 'error' ? (
          one.error.code === 'not_found' ? <Empty title={t('gone')} next={{ name: t('back'), onPress: close }}>{t('goneText')}</Empty> : <Trouble error={one.error} onAgain={() => void one.refetch()} />
        ) : <Life key={one.data.id} one={one.data} active={active} />}
      </Screen>
    </div>
  );
}

function Life({ one, active }: { one: CapsuleData; active: boolean }) {
  const t = useT(copy);
  const layer = useRef<HTMLDivElement>(null);
  const [part] = useState(() => new Spring(one.state === 'filling' ? APART : one.state === 'opened' ? 1 : 0, SPRINGS.gum));
  const before = useRef(one.state);
  /** Just opened by my finger: everything flies out first, the list comes after it. */
  const [party, setParty] = useState(false);
  const flown = useRef<Flown | null>(null);
  useEffect(() => {
    if (!party) return;
    const timer = setTimeout(() => {
      const page = layer.current?.parentElement;
      const shell = page?.querySelector('.ka-press .ka-shell')?.getBoundingClientRect();
      if (shell && !calm()) flown.current = { shell, things: [...page!.querySelectorAll('.ka-out')].map((one) => one.getBoundingClientRect()) };
      setParty(false);
    }, calm() ? 500 : PARTY_MS);
    return () => clearTimeout(timer);
  }, [party]);
  // Closed or opened by somebody else while I look: the halves follow, without my finger.
  useEffect(() => {
    if (before.current === one.state) return;
    part.tune(SPRINGS.gum).to(one.state === 'filling' ? APART : one.state === 'opened' ? 1 : 0);
    before.current = one.state;
  }, [one.state, part]);
  const f = useFormat();
  const { line, who } = useSaid()(one);
  return (
    <>
      <div className="ka-head">
        <Nazwa as="h1" max={56} lines={3}>{one.name}</Nazwa>
        <p>{who}{one.state === 'filling' ? <span>{one.opens.on === 'date' ? t('opensOn', { date: f.date(one.opens.date) }) : t('opensThere', { venue: one.opens.venue.name })}</span> : null}{one.venue ? <button type="button" className="ka-place" data-press="" onClick={() => { feel('dotyk'); router.push('guest.venue', { venueId: one.venue!.id }); }}><ZnakLokalu venue={one.venue} size={28} />{one.venue.name}</button> : null}</p>
      </div>
      {one.state === 'filling' ? <Fill one={one} part={part} line={line} /> : one.state === 'opened' && !party ? <Opened one={one} part={part} line={line} from={flown} /> : <Shut one={one} part={part} active={active} onOpen={() => { setParty(true); if (layer.current) playEffect('confetti', layer.current); }} />}
      <div ref={layer} className="ka-layer" aria-hidden="true" />
      <p className="k-sr" role="status">{t(one.state)}</p>
    </>
  );
}

/* ───────────────────────────────────────────────────────────── putting things in ── */

function Fill({ one, part, line }: { one: CapsuleData; part: Spring; line: string }) {
  const t = useT(copy);
  const drop = useRef<HTMLDivElement>(null);
  const put = useMutation('capsules.put');
  const back = useMutation('capsules.takeBack', { onSuccess: () => feel('cofnij') });
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<'photo' | 'voice' | 'text' | null>(null);
  const [sure, setSure] = useState(false);
  const full = one.people.some(({ added }) => added);
  const mine = one.people.some(({ me, added }) => me && added);

  /** What has just gone in falls between the halves, and they give under it. */
  const falls = (kind: 'photo' | 'voice' | 'text', url?: string) => {
    part.kick(7);
    feel('klocek');
    const box = drop.current;
    if (!box || calm()) return;
    const el = document.createElement('i');
    el.className = `ka-fall ka-${kind}`;
    if (url) el.style.backgroundImage = `url("${url}")`;
    box.append(el);
    const run = el.animate([
      { transform: 'translate(-50%, 190px) scale(1.5) rotate(-9deg)', opacity: 1 },
      { transform: 'translate(-50%, -46px) scale(1.12) rotate(5deg)', opacity: 1, offset: 0.55, easing: 'cubic-bezier(.5,0,.9,.4)' },
      { transform: 'translate(-50%, 34px) scale(.3) rotate(0)', opacity: 1 },
    ], { duration: 640, easing: 'cubic-bezier(.2,.8,.3,1)' });
    run.onfinish = run.oncancel = () => { el.remove(); if (url) URL.revokeObjectURL(url); part.kick(4); };
  };
  const add = async (kind: 'photo' | 'voice' | 'text', make: () => Promise<Parameters<typeof put.run>[0]['thing']>, url?: string) => {
    setBusy(kind);
    setError(null);
    try {
      const done = await put.run({ capsuleId: one.id, thing: await make() });
      if (!done.ok) { setError(done.error); feel('odmowa'); return; }
      falls(kind, url);
    } catch (reason) {
      setError(reason as ApiError);
      feel('odmowa');
    } finally {
      setBusy(null);
    }
  };
  const shot = useShot((next) => void add('photo', async () => ({ type: 'photo', photo: await data.engine.media.upload(next.file, 'capsule') }), URL.createObjectURL(next.file)));
  // The postcard of the day falls in by itself.
  useEffect(() => {
    const card = takeCard('capsule');
    if (card) void add('photo', async () => ({ type: 'photo', photo: await data.engine.media.upload(card.shot.file, 'capsule'), ...(card.text && { text: card.text }) }), URL.createObjectURL(card.shot.file));
  }, []);
  const words = async () => {
    feel('dotyk');
    const got = await sheets.ask('capsule-words', {});
    if (got) void add('text', async () => ({ type: 'text', text: got.text }));
  };
  const voice = async () => {
    feel('dotyk');
    const got = await sheets.ask('capsule-voice', {});
    if (got) void add('voice', async () => ({ type: 'voice', voice: await data.engine.media.uploadVoice(got.file, { seconds: got.seconds, wave: got.wave }) }));
  };
  const seal = useMutation('capsules.seal');
  const close = useCallback(async () => {
    const done = await seal.run({ capsuleId: one.id });
    if (!done.ok) { setError(done.error); feel('odmowa'); }
    return done.ok;
  }, [seal, one.id]);
  return (
    <>
      <Press part={part} onDone={close} able={one.mine && full && !busy} busy={seal.busy} label={t(one.mine ? (full ? 'holdToClose' : 'emptyYet') : 'ownerCloses')}>
        <div ref={drop} className="ka-drop" />
      </Press>
      <ul className="ka-in" aria-label={t('whoAdded')}>{one.people.map(({ person, me, added }) => <li key={person.id} data-added={added || undefined} aria-label={`${me ? t('you') : person.name}: ${t(added ? 'added' : 'notYet')}`}><Person name={person.name} id={person.id} avatar={person.avatar} size={46} silent />{added ? <i><Icon name="check" size={14} weight={3.6} /></i> : null}</li>)}<li className="ka-until">{line}</li></ul>
      <div className="ka-puts">
        <button type="button" data-press="" aria-busy={busy === 'photo' || shot.busy || undefined} disabled={busy !== null} onClick={() => { feel('dotyk'); void shot.take('library'); }}><Icon name="image" size={30} weight={2.1} /><b>{t('photo')}</b></button>
        <button type="button" data-press="" aria-busy={busy === 'voice' || undefined} disabled={busy !== null} onClick={() => void voice()}><Glyph name="mic" size={30} weight={2.1} /><b>{t('voice')}</b></button>
        <button type="button" data-press="" aria-busy={busy === 'text' || undefined} disabled={busy !== null} onClick={() => void words()}><Icon name="edit" size={30} weight={2.1} /><b>{t('words')}</b></button>
      </div>
      <button type="button" className="ka-quiet" data-press="" disabled={busy !== null || shot.busy} onClick={() => { feel('dotyk'); void shot.take('camera'); }}><Icon name="camera" size={20} weight={2.3} />{t('takeNow')}</button>
      <Odmowa error={error ?? back.error} />
      <p className="ka-hint">{t('nobodySees')}</p>
      {mine ? <button type="button" className="ka-quiet" data-press="" aria-busy={back.busy || undefined} onClick={(event) => {
        const el = event.currentTarget;
        if (!sure) { feel('opor'); return setSure(true); }
        void back.run({ capsuleId: one.id }).then((done) => { setSure(false); if (!done.ok) shake(el); });
      }}><Icon name="trash" size={19} weight={2.3} />{t(sure ? 'takeAllSure' : 'takeAll')}</button> : null}
    </>
  );
}

/** The capsule itself is what the finger holds: the halves come together under it, harder and harder, until they click. */
function Press({ part, onDone, able, busy, label, children }: { part: Spring; onDone(): Promise<boolean>; able: boolean; busy: boolean; label: string; children: ReactNode }) {
  const box = useRef<HTMLButtonElement>(null);
  const held = useRef(false);
  const done = useRef(false);
  const latest = useRef({ onDone, able });
  latest.current = { onDone, able };
  const hush = useRef(() => {});
  useEffect(() => () => { held.current = false; hush.current(); }, []);
  const start = () => {
    if (held.current || done.current) return;
    if (!latest.current.able) { feel('opor'); shake(box.current); return; }
    held.current = true;
    feel('ugiecie');
    let time = clamp(1 - part.p / APART, 0, 0.5) * HOLD_MS;
    hush.current = fill(time, HOLD_MS);
    part.set(part.p);
    onTick((dt) => {
      if (!held.current) return false;
      time += dt * 1000;
      const v = Math.min(1, time / HOLD_MS);
      part.set(APART * (1 - v) + (calm() ? 0 : Math.sin(time / 21) * 0.012 * v));
      if (v < 1) return true;
      hush.current();
      held.current = false;
      done.current = true;
      part.tune(SPRINGS.recoil).to(0);
      feel('zatrzask');
      box.current?.animate(calm() ? [{ opacity: 1 }] : [{ transform: 'scale(1)' }, { transform: 'scale(.9, 1.06)' }, { transform: 'scale(1.06, .95)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
      void latest.current.onDone().then((ok) => {
        if (ok) return feel('stempel');
        done.current = false;
        part.tune(SPRINGS.gum).to(APART);
      });
      return false;
    });
  };
  const stop = () => {
    if (!held.current) return;
    held.current = false;
    hush.current();
    part.tune(SPRINGS.gum).to(APART);
    feel('cofnij');
  };
  return (
    <div className="ka-press">
      <button ref={box} type="button" aria-label={label} aria-disabled={!able || undefined} aria-busy={busy || undefined}
        onPointerDown={(event) => { if (event.button) return; event.currentTarget.setPointerCapture(event.pointerId); start(); }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) { event.preventDefault(); start(); } }} onKeyUp={stop} onBlur={stop}>
        <Shell size={164} part={part}>{children}</Shell>
      </button>
      <b aria-hidden="true" data-on={able || undefined}>{label}</b>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────── waiting, opening ── */

const two = (n: number): string => String(Math.floor(n)).padStart(2, '0');
const clock = (ms: number): string => `${Math.floor(ms / 3_600_000)}:${two((ms / 60_000) % 60)}:${two((ms / 1000) % 60)}`;

function Shut({ one, part, active, onOpen }: { one: CapsuleData; part: Spring; active: boolean; onOpen(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const ready = one.state === 'ready';
  const out = one.state === 'opened';
  const { days } = useSaid()(one);
  const left = useCountdown(one.opens.on === 'date' && !ready && days !== null && days < 2 ? one.opensAt : null);
  const last = left > 0 && left < 86_400_000;
  const box = useRef<HTMLButtonElement>(null);
  // On a short phone the button under it has to be in sight.
  const low = innerHeight < 700 && !out;
  const open = useMutation('capsules.open');
  const turn = useAct(async () => {
    if (!ready) { feel('opor'); part.kick(1.6); return false; }
    part.tune(SPRINGS.edge).to(-0.04);
    feel('rosnie');
    const done = await open.run({ capsuleId: one.id });
    if (!done.ok) { part.to(0); return done; }
    feel('pekniecie');
    part.tune(SPRINGS.gum).to(1);
    onOpen();
    return done;
  });
  // It knocks from inside now and then, only while somebody looks.
  useEffect(() => {
    if (!ready || !active || calm()) return;
    const knock = setInterval(() => part.kick(3.2), 1_700);
    return () => clearInterval(knock);
  }, [ready, active, part]);
  return (
    <>
      <div className="ka-press">
        <button ref={box} type="button" aria-label={t(ready ? 'openIt' : 'shut')} aria-busy={turn.state === 'busy' || undefined} disabled={out} onClick={() => void turn.run()}><Shell size={low ? 150 : ready || out ? 226 : 176} part={part}>
          {out ? (one.things ?? []).slice(0, OUT.length).map((thing, i) => (
            <i key={thing.id} className="ka-out" data-type={thing.type} style={{ '--x': `${OUT[i]![0]}px`, '--y': `${OUT[i]![1]}px`, '--r': `${OUT[i]![2]}deg`, '--turn': i } as CSSProperties} {...barwa(HUES[i % HUES.length]!)}>
              {thing.type === 'photo' ? <Photo photo={thing.photo} radius={0} /> : thing.type === 'voice' ? <Glyph name="mic" size={34} weight={2.3} /> : <em><span>{thing.text}</span></em>}
            </i>
          )) : null}
        </Shell></button>
      </div>
      {out ? null : ready ? <Button act={turn}>{t('openIt')}</Button> : days !== null ? (
        <div className="ka-left"><b data-clock={last || undefined}>{last ? clock(left) : days}</b><span>{last ? t('toOpening') : t('daysLeft', { count: days })}</span></div>
      ) : one.opens.on === 'return' ? (
        <button type="button" className="ka-go-there" data-press="" {...barwa(one.opens.venue)} onClick={() => { feel('dotyk'); if (one.opens.on === 'return') router.push('guest.venue', { venueId: one.opens.venue.id }); }}><ZnakLokalu venue={one.opens.venue} size={56} rim /><span><b>{t('comeBack')}</b><small>{one.opens.venue.name}</small></span><Icon name="next" size={22} weight={2.6} /></button>
      ) : null}
      <Odmowa error={open.error} />
      {out ? null : <p className="ka-hint">{one.opens.on === 'date' ? ready ? t('readyText') : t('opensOnLong', { date: f.date(one.opens.date) }) : ready ? t('readyText') : t('tapThere', { date: f.date(one.opensAt) })}</p>}
    </>
  );
}

/** Where the capsule and what flew out of it were when the list took over, on the glass. */
interface Flown { shell: DOMRect; things: DOMRect[] }
const FLY: KeyframeAnimationOptions = { duration: 640, easing: 'cubic-bezier(.3,1.12,.4,1)', fill: 'backwards' };
/** From the place it had to the place it has now; its middle goes, and its width. */
function fly(el: Element | null | undefined, from: DOMRect | undefined, turn = 0, delay = 0): void {
  if (!el || !from) return;
  const to = el.getBoundingClientRect();
  const [dx, dy] = [from.x + from.width / 2 - to.x - to.width / 2, from.y + from.height / 2 - to.y - to.height / 2];
  el.animate([{ transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width}) rotate(${turn}deg)` }, { transform: 'none' }], { ...FLY, delay });
}

function Opened({ one, part, line, from }: { one: CapsuleData; part: Spring; line: string; from: RefObject<Flown | null> }) {
  const t = useT(copy);
  const list = one.things ?? [];
  const box = useRef<HTMLDivElement>(null);
  const things = useRef<HTMLUListElement>(null);
  const [flies] = useState(() => from.current?.things.length ?? 0);
  useLayoutEffect(() => {
    const before = from.current;
    if (!before) return;
    // The same capsule goes up and gets smaller, and every thing lands on its own place in the list.
    fly(box.current?.firstElementChild, before.shell);
    before.things.forEach((rect, i) => fly(things.current?.children[i], rect, OUT[i]?.[2] ?? 0, i * 34));
    from.current = null;
  }, [from]);
  return (
    <>
      <div ref={box} className="ka-press ka-small"><Shell size={104} part={part} /></div>
      <p className="ka-when-open">{line}</p>
      {list.length ? <ul ref={things} className="ka-things">{list.map((thing, i) => <li key={thing.id} className={i < flies ? undefined : 'k-rise'} style={{ '--turn': Math.min(i, 9) } as CSSProperties} {...barwa(HUES[i % HUES.length]!)}><Thing thing={thing} capsuleId={one.id} /></li>)}</ul> : <Empty title={t('emptied')}>{t('emptiedText')}</Empty>}
    </>
  );
}

function Thing({ thing, capsuleId }: { thing: CapsuleThing; capsuleId: string }) {
  const t = useT(copy);
  const f = useFormat();
  const remove = useMutation('capsules.removeThing');
  const [sure, setSure] = useState(false);
  return (
    <article data-type={thing.type}>
      {thing.type === 'photo' ? <><Photo photo={thing.photo} alt={thing.text ?? t('photoOf', { name: thing.by.name })} radius={20} />{thing.text ? <p>{thing.text}</p> : null}</> : thing.type === 'voice' ? <VoiceBubble id={thing.id} voice={thing.voice} file={null} /> : <blockquote data-long={thing.text.length > 120 || undefined}>{thing.text}</blockquote>}
      <footer>
        <Person name={thing.by.name} id={thing.by.id} avatar={thing.by.avatar} size={32} silent /><span><b>{thing.me ? t('you') : thing.by.name}</b><small>{f.date(thing.at)}</small></span>
        {thing.me ? <button type="button" data-press="" data-sure={sure || undefined} aria-busy={remove.busy || undefined} aria-label={t(sure ? 'removeSure' : 'remove')} onClick={(event) => {
          const el = event.currentTarget;
          if (!sure) { feel('opor'); return setSure(true); }
          void remove.run({ capsuleId, thingId: thing.id }).then((done) => { if (!done.ok) shake(el); else feel('cofnij'); });
        }}><Icon name="trash" size={18} weight={2.4} />{sure ? t('removeSure') : null}</button>
          : <button type="button" data-press="" aria-label={t('report')} onClick={() => { feel('dotyk'); sheets.open('report-social', { target: 'capsule_thing', targetId: thing.id }); }}><Icon name="flag" size={18} weight={2.4} /></button>}
      </footer>
    </article>
  );
}
