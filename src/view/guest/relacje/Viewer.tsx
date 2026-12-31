/**
 * Stories of friends, one person after another. The right side goes on, the left goes back, a resting finger stops the time.
 * Time stands still also while somebody writes an answer or a sheet lies over it. My own ones say who has seen them.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { data, useMedia, useMutation, useQuery } from '../../api';
import type { Moment, MomentRing, ReactionKey } from '../../api/contract';
import { REACTIONS, TEXT } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Empty, feel, Icon, Person, Screen, shake, Wait, ZnakLokalu } from '../../kit';
import { onTick } from '../../motion';
import { router, sheets } from '../../shell/app';
import { useNoAvatar } from '../../shell/bar';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa, hueFor } from '../../theme';
import { dye } from '../ekipa/go';
import { Show } from '../miasto/Show';
import '../miasto/miasto.css';
import { Glyph, REACTION_GLYPH } from '../rozmowa/glyphs';
import { REACTION_HUE, THEME_HUE } from '../rozmowa/look';
import { Trouble } from '../rozmowa/parts';
import { copy } from './copy';
import './relacje.css';

const EACH_MS = 5_000;
/** More words, more time. */
const LETTER_MS = 45;
/** A finger that stays longer wants to look, not to go on. */
const REST_MS = 220;
const LATE_MS = 2_500;
const KEYS = Object.keys(REACTIONS) as ReactionKey[];

const alive = (ring: MomentRing): Moment[] => ring.moments.filter((one) => Date.parse(one.until) > data.serverNow());

export default function Viewer({ params, entryKey, active }: ScreenProps<'guest.moment'>) {
  const t = useT(copy);
  const all = useQuery('moments.circles', {}, { pollMs: false });
  const close = () => void router.back();
  // The order of the first answer counts: what has just been seen must not jump away under the finger.
  const [queue, setQueue] = useState<string[] | null>(null);
  const rings = useMemo(() => new Map([...(all.data?.mine ? [all.data.mine] : []), ...(all.data?.circles ?? []).flatMap((one) => (one.of === 'friend' ? [one.ring] : []))].map((ring) => [ring.person.id, ring])), [all.data]);
  // One that has just been added may not be in the answer from a moment ago: it gets the time to come.
  const [late, setLate] = useState(false);
  const { personId, momentId } = params;
  const missing = all.status === 'ready' && !queue && (momentId ? !rings.get(personId)?.moments.some(({ id }) => id === momentId) : !rings.has(personId));
  useEffect(() => {
    if (!missing) return;
    const timer = setTimeout(() => setLate(true), LATE_MS);
    return () => clearTimeout(timer);
  }, [missing]);
  useEffect(() => {
    if (queue || all.status !== 'ready' || (missing && !late)) return;
    const first = rings.get(personId);
    const mine = first?.me ?? false;
    setQueue(first && alive(first).length ? [personId, ...(mine ? [] : [...rings.values()].filter((ring) => !ring.me && !ring.allSeen && ring !== first && alive(ring).length).map((ring) => ring.person.id))] : []);
  }, [queue, all.status, rings, personId, missing, late]);
  const plain = (body: ReactNode) => <div className="re-plain" {...barwa({ id: personId })}><Screen ground="full" onClose={close}>{body}</Screen></div>;
  if (all.status === 'error') return plain(<Trouble error={all.error} onAgain={() => void all.refetch()} />);
  if (!queue) return plain(<Wait blocks={[2]} />);
  if (!queue.length) return plain(<Empty title={t('gone')} next={{ name: t('back'), onPress: close }}>{t('goneText')}</Empty>);
  return <Player queue={queue} rings={rings} first={momentId} entryKey={entryKey} active={active} close={close} />;
}

function Player({ queue, rings, first, entryKey, active, close }: { queue: readonly string[]; rings: ReadonlyMap<string, MomentRing>; first: string | undefined; entryKey: string; active: boolean; close(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const startOf = (ring: MomentRing | undefined): number => (ring ? Math.max(0, alive(ring).findIndex((one) => !one.seen)) : 0);
  const [place, setPlace] = useState(() => {
    const ring = rings.get(queue[0]!);
    const at = first && ring ? alive(ring).findIndex(({ id }) => id === first) : -1;
    return { ring: 0, at: at >= 0 ? at : ring?.me ? 0 : startOf(ring) };
  });
  const [held, setHeld] = useState(false);
  const [writing, setWriting] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);
  const bar = useRef<HTMLElement>(null);
  const spent = useRef(0);
  const ring = rings.get(queue[place.ring] ?? '');
  const list = ring ? alive(ring) : [];
  const one = list[Math.min(place.at, list.length - 1)];
  const hue = one?.theme ? THEME_HUE[one.theme] : { id: ring?.person.id ?? '' };
  useLight(entryKey, hue);
  useNoAvatar(entryKey);
  const picture = useMedia(one?.photo?.ref);
  const ready = Boolean(one) && (!one?.photo || picture.url !== null || picture.error !== null || loaded === one.id);
  const id = one?.id;
  const me = ring?.me ?? false;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => setLoaded(id), 1_500);
    return () => clearTimeout(timer);
  }, [id]);

  const step = (by: 1 | -1, byFinger: boolean) => {
    if (!ring || !one) return close();
    if (byFinger) feel('dotyk');
    const next = list.indexOf(one) + by;
    if (next >= 0 && next < list.length) return setPlace({ ...place, at: next });
    if (by < 0) {
      const before = rings.get(queue[place.ring - 1] ?? '');
      if (before && alive(before).length) return setPlace({ ring: place.ring - 1, at: alive(before).length - 1 });
      spent.current = 0;
      if (byFinger) feel('opor');
      return;
    }
    const after = queue.findIndex((who, i) => i > place.ring && alive(rings.get(who)!).length > 0);
    if (after < 0) return close();
    feel('klocek');
    setPlace({ ring: after, at: startOf(rings.get(queue[after]!)) });
  };
  const go = useRef(step);
  useEffect(() => { go.current = step; });
  // Gone while somebody watched: removed, hidden, or a day old.
  useEffect(() => { if (!one) close(); }, [one, close]);

  const { run: tell } = useMutation('moments.seen');
  const fresh = one && !one.seen && !me && ready && active ? one.id : null;
  useEffect(() => {
    spent.current = 0;
    if (fresh) void tell({ momentIds: [fresh] });
  }, [id, fresh, tell]);

  const time = EACH_MS + (one?.text?.length ?? 0) * LETTER_MS;
  const running = active && ready && !held && !writing;
  useEffect(() => {
    if (!running) return;
    return onTick((dt) => {
      spent.current += dt * 1000;
      const part = Math.min(1, spent.current / time);
      if (bar.current) bar.current.style.transform = `scaleX(${part.toFixed(4)})`;
      if (part < 1) return true;
      spent.current = 0;
      go.current(1, false);
      return false;
    });
  }, [running, time, id]);

  const finger = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rested = useRef(false);
  useEffect(() => {
    const up = () => {
      if (finger.current) clearTimeout(finger.current);
      finger.current = null;
      setHeld(false);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      up();
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, []);
  if (!ring || !one) return null;
  const { person } = ring;
  return (
    <Show
      hue={hue} id={one.id} photo={one.photo} text={one.text ?? ''} at={list.indexOf(one)} of={list.length} line={bar} held={held} onClose={close}
      onStep={(by) => { if (writing) return (document.activeElement as HTMLElement | null)?.blur(); if (!rested.current) step(by, true); }}
      onHold={() => {
        rested.current = false;
        finger.current = setTimeout(() => { rested.current = true; feel('ugiecie'); setHeld(true); }, REST_MS);
      }}
      head={(
        <>
          <button type="button" className="s-who" data-press="" aria-label={me ? t('yours') : t('pageOf', { name: person.name })} disabled={me} onClick={() => { feel('dotyk'); router.push('guest.friend', { personId: person.id }); }}>
            <Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent />
            <span><b>{me ? t('yours') : person.name}</b><small>{me ? t('left', { count: Math.max(1, Math.ceil((Date.parse(one.until) - data.serverNow()) / 3_600_000)) }) : f.relative(one.at, { now: data.serverNow() })}</small></span>
          </button>
          {me ? null : <button type="button" className="s-close re-more" data-press="" aria-label={t('more')} onClick={() => { feel('dotyk'); sheets.open('moment-more', { momentId: one.id, personId: person.id, name: person.name }); }}><Icon name="more" size={20} weight={2.8} /></button>}
        </>
      )}
    >
      {one.venue ? <button type="button" className="s-at" data-press="" onClick={() => { feel('dotyk'); router.push('guest.venue', { venueId: one.venue!.id }); }}><ZnakLokalu venue={one.venue} size={30} />{one.venue.name}<Icon name="next" size={15} weight={2.8} /></button> : null}
      {me ? <Own one={one} onGone={() => step(list.length > 1 && list.indexOf(one) === list.length - 1 ? -1 : 1, false)} /> : <Answer key={one.id} one={one} hue={hueFor(hue)} name={person.name} onWriting={setWriting} />}
    </Show>
  );
}

function Own({ one, onGone }: { one: Moment; onGone(): void }) {
  const t = useT(copy);
  const remove = useMutation('moments.remove');
  const [sure, setSure] = useState(false);
  useEffect(() => { setSure(false); }, [one.id]);
  const drop = async (el: HTMLElement) => {
    if (!sure) { feel('opor'); return setSure(true); }
    const done = await remove.run({ momentId: one.id });
    if (!done.ok) return shake(el);
    feel('cofnij');
    onGone();
  };
  return (
    <div className="re-own">
      <button type="button" data-press="" onClick={() => { feel('dotyk'); sheets.open('moment-views', { momentId: one.id }); }}><Icon name="eye" size={21} weight={2.3} />{one.views ? t('views', { count: one.views }) : t('noViews')}</button>
      <button type="button" data-press="" data-sure={sure || undefined} aria-busy={remove.busy || undefined} onClick={(event) => void drop(event.currentTarget)}><Icon name="trash" size={20} weight={2.3} />{t(sure ? 'sure' : 'remove')}</button>
      <button type="button" data-press="" className="re-again" aria-label={t('add')} onClick={() => { feel('rosnie'); router.push('guest.moment-new', {}); }}><Icon name="plus" size={22} weight={2.8} /></button>
    </div>
  );
}

/** One touch leaves a sign, words go to our conversation. */
function Answer({ one, hue, name, onWriting }: { one: Moment; hue: number; name: string; onWriting(on: boolean): void }) {
  const t = useT(copy);
  const f = useFormat();
  const [text, setText] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [on, setOn] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const react = useMutation('moments.react', {
    reason: 'crew',
    optimistic: (change, { momentId, key }) => change('moments.circles', (all) => ({ ...all, circles: all.circles.map((circle) => (circle.of === 'friend' ? { ...circle, ring: { ...circle.ring, moments: circle.ring.moments.map((it) => (it.id === momentId ? { ...it, reaction: key } : it)) } } : circle)) })),
  });
  const reply = useMutation('moments.reply', { reason: 'crew' });
  useEffect(() => () => onWriting(false), [onWriting]);
  const send = async () => {
    if (!text.trim() || reply.busy) return;
    const done = await reply.run({ momentId: one.id, text: text.trim() });
    if (!done.ok) return shake(field.current);
    feel('poszlo');
    setText('');
    setSent(done.value.talkId);
    field.current?.blur();
  };
  return (
    <>
      <div className="re-reacts" role="group" aria-label={t('react')} data-chosen={one.reaction ? '' : undefined}>
        {KEYS.map((key) => (
          <button key={key} type="button" data-press="" aria-pressed={one.reaction === key} aria-label={f.pick(REACTIONS[key])} {...barwa(dye(REACTION_HUE[key], hue))}
            onClick={(event) => {
              const again = one.reaction === key;
              feel(again ? 'dotyk' : 'reakcja');
              const el = event.currentTarget;
              void react.run({ momentId: one.id, key: again ? null : key }).then((done) => { if (!done.ok) shake(el); });
            }}><Glyph name={REACTION_GLYPH[key]} size={24} weight={2.5} /></button>
        ))}
      </div>
      {sent && !on ? <button type="button" className="re-sent" data-press="" onClick={() => { feel('dotyk'); router.push('guest.talk', { talkId: sent }); }}><Icon name="check" size={19} weight={3} />{t('answered')}<Icon name="next" size={16} weight={2.8} /></button> : (
        <form className="re-answer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <input ref={field} value={text} maxLength={TEXT.message} placeholder={t('answer', { name: name.split(' ')[0] ?? name })} aria-label={t('answer', { name })} enterKeyHint="send" autoComplete="off"
            onChange={(event) => setText(event.target.value)} onFocus={() => { setOn(true); onWriting(true); }} onBlur={() => { setOn(false); onWriting(false); }} />
          <button type="submit" data-press="" aria-label={t('send')} aria-disabled={!text.trim() || undefined} aria-busy={reply.busy || undefined}><Glyph name="send" size={21} weight={2.4} /></button>
        </form>
      )}
      {reply.error || react.error ? <p className="re-bad" role="alert">{t('notSent')}</p> : null}
    </>
  );
}
