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
import { router, sheets } from '../../shell/app';
import { useNoAvatar } from '../../shell/bar';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa, hueFor } from '../../theme';
import { useClock } from './clock';
import { Show, type Beside } from './Show';
import { askWay, closesInto, useSpot } from './spot';
import { Glyph, REACTION_GLYPH } from '../rozmowa/glyphs';
import { REACTION_HUE, THEME_HUE } from '../rozmowa/look';
import { Trouble } from '../rozmowa/parts';
import { opensAt } from '../miasto/told';
import { copy } from './copy';
import './relacje.css';

const LATE_MS = 2_500;
const KEYS = Object.keys(REACTIONS) as ReactionKey[];

/** From the page of a place: only what was told there. */
const toldAt = (ring: MomentRing, venueId: string): MomentRing => {
  const moments = ring.moments.filter(({ venue }) => venue?.id === venueId);
  return { ...ring, moments, allSeen: moments.every(({ seen }) => seen) };
};
const alive = (ring: MomentRing): Moment[] => ring.moments.filter((one) => Date.parse(one.until) > data.serverNow());

export default function Viewer({ params, entryKey, active }: ScreenProps<'guest.moment'>) {
  const t = useT(copy);
  const all = useQuery('moments.circles', {}, { pollMs: false });
  const close = () => void router.back();
  // The order of the first answer counts: what has just been seen must not jump away under the finger.
  const [queue, setQueue] = useState<string[] | null>(null);
  const { personId, momentId, venueId } = params;
  const rings = useMemo(() => new Map([...(all.data?.mine ? [all.data.mine] : []), ...(all.data?.circles ?? []).flatMap((one) => (one.of === 'friend' ? [one.ring] : []))].map((ring) => [ring.person.id, venueId ? toldAt(ring, venueId) : ring])), [all.data, venueId]);
  // One that has just been added may not be in the answer from a moment ago: it gets the time to come.
  const [late, setLate] = useState(false);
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
  const startOf = (ring: MomentRing | undefined): number => (ring ? opensAt(alive(ring)) : 0);
  const [place, setPlace] = useState(() => {
    const ring = rings.get(queue[0]!);
    const at = first && ring ? alive(ring).findIndex(({ id }) => id === first) : -1;
    return { ring: 0, at: at >= 0 ? at : startOf(ring) };
  });
  const [writing, setWriting] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [turn, setTurn] = useState<{ by: 1 | -1 } | null>(null);
  const [old] = useState(() => new Set([...rings.values()].flatMap((one) => one.moments.filter(({ seen }) => seen).map(({ id }) => id))));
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

  const full = (i: number) => { const it = rings.get(queue[i] ?? ''); return Boolean(it && alive(it).length); };
  const after = queue.findIndex((_, i) => i > place.ring && full(i));
  const before = queue.findLastIndex((_, i) => i < place.ring && full(i));
  const hueOf = (it: Moment, who: string) => (it.theme ? THEME_HUE[it.theme] : { id: who });
  const beside = (at: number, last = false): Beside | null => {
    const it = rings.get(queue[at] ?? '');
    if (!it) return null;
    const all = alive(it);
    const from = last ? all.length - 1 : startOf(it);
    const pic = all[from]!;
    return { id: pic.id, hue: hueOf(pic, it.person.id), photo: pic.photo, text: pic.text ?? '', of: it.person.id, seen: all.map(({ seen }) => seen), at: from };
  };
  const step = (by: 1 | -1, byFinger: boolean) => {
    if (!ring || !one) return close();
    if (byFinger) feel('dotyk');
    const next = list.indexOf(one) + by;
    if (next >= 0 && next < list.length) return setPlace({ ...place, at: next });
    if (by > 0 ? after < 0 : before < 0) {
      if (by > 0) return close();
      clock.again();
      if (byFinger) feel('opor');
      return;
    }
    setTurn({ by });
  };
  const clock = useClock({ id, text: one?.text ?? '', running: active && ready && !writing && !moving, onEnd: () => step(1, false) });
  const spot = useSpot(one?.venue);
  // Gone while somebody watched: removed, hidden, or a day old.
  useEffect(() => { if (!one) close(); }, [one, close]);

  const { run: tell } = useMutation('moments.seen');
  const fresh = one && !one.seen && !me && ready && active ? one.id : null;
  useEffect(() => {
    if (fresh) void tell({ momentIds: [fresh] });
  }, [fresh, tell]);

  if (!ring || !one) return null;
  const { person } = ring;
  const at = list.indexOf(one);
  const soon = list[at + 1];
  return (
    <Show
      entryKey={entryKey} hue={hue} who={person.id} id={one.id} photo={one.photo} text={one.text ?? ''} at={at} of={list.length} seen={list.map((it) => old.has(it.id))}
      line={clock.line} held={clock.held} stopped={clock.stopped} onStop={clock.toggle} onClose={close} onMoving={setMoving} turn={turn}
      onHold={() => { if (!writing) clock.hold(); }}
      soon={soon ? { id: soon.id, hue: hueOf(soon, person.id), photo: soon.photo, text: soon.text ?? '' } : null} next={beside(after)} back={beside(before, true)} spot={spot} onWay={askWay}
      onStep={(by) => { if (writing) return (document.activeElement as HTMLElement | null)?.blur(); if (!clock.rested.current) step(by, true); }}
      onSide={(by) => {
        const to = by > 0 ? after : before;
        const who = rings.get(queue[to] ?? '');
        if (who) closesInto(entryKey, `moment-${who.person.id}`);
        if (who) setPlace({ ring: to, at: by > 0 ? startOf(who) : alive(who).length - 1 });
      }}
      extra={me ? null : <button type="button" className="s-close re-more" data-press="" aria-label={t('more')} onClick={() => { feel('dotyk'); sheets.open('moment-more', { momentId: one.id, personId: person.id, name: person.name }); }}><Icon name="more" size={20} weight={2.8} /></button>}
      head={(
        <button type="button" className="s-who" data-press="" aria-label={me ? t('yours') : t('pageOf', { name: person.name })} disabled={me} onClick={() => { feel('dotyk'); router.push('guest.friend', { personId: person.id }); }}>
          <Person name={person.name} id={person.id} avatar={person.avatar} size={44} silent />
          <span><b>{me ? t('yours') : person.name}</b><small>{me ? t('left', { count: Math.max(1, Math.ceil((Date.parse(one.until) - data.serverNow()) / 3_600_000)) }) : f.relative(one.at, { now: data.serverNow() })}</small></span>
        </button>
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
          <button key={key} type="button" data-press="" aria-pressed={one.reaction === key} aria-label={f.pick(REACTIONS[key])} {...barwa(REACTION_HUE[key])}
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
