/**
 * „Dokąd”: one field split between the places somebody has proposed. A vote pushes the border of its place out and the others make
 * room, so who leads is seen before anything is read. A touch votes, another one takes the vote back.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Id, Room } from '../../api/contract';
import { useCountdown, useMutation, useQuery, useSession, type ApiError } from '../../api';
import { useT } from '../../i18n/core';
import { Button, Empty, feel, Icon, Okno, pressOf, Wait, ZnakLokalu } from '../../kit';
import { calm, clamp, lerp, onDraw, Spring, SPRINGS } from '../../motion';
import { router, sheets } from '../../shell/app';
import { barwa } from '../../theme';
import { firstName, Odmowa, Trouble, Twarz, useWords } from '../rozmowa/parts';
import { copy } from './copy';
import './pokoj.css';

/** The vote is there at once: the borders move before the server answers. */
export function useVote(): NonNullable<Parameters<typeof useMutation<'rooms.vote'>>[1]> {
  const me = useSession()?.me?.id ?? '';
  return {
    optimistic: (change, { roomId, venueId }) =>
      change('rooms.get', (now) => ({
        ...now,
        votes: now.votes.map((one) => {
          const voters = [...one.voters.filter((id) => id !== me), ...(one.venue.id === venueId ? [me] : [])];
          return { ...one, voters, count: voters.length, mine: one.venue.id === venueId };
        }),
      }), (args) => args.roomId === roomId),
    onSuccess: () => feel('klocek'),
  };
}

export default function Where({ roomId, active }: { roomId: Id; active: boolean }) {
  const t = useT(copy);
  const room = useQuery('rooms.get', { roomId }, { ...(active ? {} : { pollMs: false }) });
  const vote = useMutation('rooms.vote', useVote());
  const left = useCountdown(room.data?.revealAt ?? null);
  if (room.status === 'loading') return <Wait blocks={[1.2, 1.2]} />;
  if (room.status === 'error') return <Trouble error={room.error} onAgain={() => void room.refetch()} />;
  const over = left <= 0;
  const add = async () => {
    const chosen = await sheets.ask('room-place', {});
    if (chosen) await vote.run({ roomId, venueId: chosen.venueId });
  };
  if (!room.data.votes.length) {
    return over ? <Empty icon="pin" title={t('noVotes')}>{t('whereOver')}</Empty>
      : <div className="e-empty"><h2>{t('whereEmpty')}</h2><p>{t('whereEmptyText')}</p><Button icon="plus" busy={vote.busy} onPress={() => void add()}>{t('addPlace')}</Button><Odmowa error={vote.error} /></div>;
  }
  return <Fields room={room.data} over={over} error={vote.error} busy={vote.busy} onAdd={() => void add()} onVote={(venueId) => void vote.run({ roomId, venueId })} />;
}

const GAP = 8;
const LEAST = 116;
const WINDOW = { wide: 188, high: 244 };

function Fields({ room, over, error, busy, onAdd, onVote }: { room: Room; over: boolean; error: ApiError | null; busy: boolean; onAdd(): void; onVote(venueId: Id | null): void }) {
  const t = useT(copy);
  const words = useWords();
  const box = useRef<HTMLDivElement>(null);
  const [high, setHigh] = useState(420);
  // Places keep their spot: nothing runs from under a finger. Only their share changes.
  const order = useRef<Id[]>([]);
  for (const { venue } of room.votes) if (!order.current.includes(venue.id)) order.current.push(venue.id);
  const votes = order.current.flatMap((id) => room.votes.find(({ venue }) => venue.id === id) ?? []);
  const most = Math.max(0, ...votes.map(({ count }) => count));
  const leads = most > 0 && votes.filter(({ count }) => count === most).length === 1;
  const people = new Map(room.people.map((one) => [one.id, one]));

  useLayoutEffect(() => {
    const host = box.current?.parentElement;
    if (!host) return;
    const measure = () => setHigh(host.clientHeight);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(host);
    return () => watch.disconnect();
  }, []);

  const free = Math.max(high, votes.length * (LEAST + GAP) - GAP);
  const spare = free - (votes.length * (LEAST + GAP) - GAP);
  const sum = votes.reduce((all, { count }) => all + count + 0.35, 0);
  let from = 0;
  const bands = votes.map(({ venue, count }) => {
    const height = LEAST + (spare * (count + 0.35)) / sum;
    const band = { id: venue.id, top: from, height };
    from += height + GAP;
    return band;
  });

  /* The border moves on a spring: the field itself never changes its size, only what is cut out of it. */
  const springs = useRef(new Map<Id, { top: Spring; height: Spring; el: HTMLElement | null }>());
  for (const { id, top, height } of bands) if (!springs.current.has(id)) springs.current.set(id, { top: new Spring(top, SPRINGS.gum), height: new Spring(height, SPRINGS.gum), el: null });
  const full = useRef(free);
  full.current = free;
  const draw = () => {
    for (const { top, height, el } of springs.current.values()) {
      if (!el) continue;
      el.style.transform = `translateY(${top.p.toFixed(1)}px)`;
      el.style.clipPath = `inset(0 0 ${Math.max(0, full.current - height.p).toFixed(1)}px 0 round var(--r-card))`;
      el.style.setProperty('--low', `${height.p.toFixed(1)}px`);
      // A high field shows its place big, under the name; a low one keeps it small, beside the name.
      const under = lerp(10, 66, clamp((height.p - 130) / 80, 0, 1));
      el.style.setProperty('--grow', Math.min(1, (height.p - under) / WINDOW.high, (el.offsetWidth * 0.46) / WINDOW.wide).toFixed(3));
    }
  };
  useEffect(() => {
    const off = onDraw(draw);
    const own = springs.current;
    return () => {
      off();
      for (const { top, height } of own.values()) {
        top.stop();
        height.stop();
      }
    };
  }, []);
  useLayoutEffect(() => {
    for (const { id, top, height } of bands) {
      const own = springs.current.get(id);
      if (!own) continue;
      if (calm()) {
        own.top.set(top);
        own.height.set(height);
      } else {
        own.top.to(top);
        own.height.to(height);
      }
    }
    draw();
  }, [bands.map(({ top, height }) => `${top.toFixed()}.${height.toFixed()}`).join(), free]);

  return (
    <div className="e-where">
      <div className="e-scroll" data-scroller=""><div ref={box} className="e-fields" style={{ height: free }}>
        {votes.map(({ venue, count, voters, mine }, i) => (
          <article key={venue.id} ref={(el) => { const own = springs.current.get(venue.id); if (own) own.el = el; }} className="e-field" data-venue={venue.id} data-mine={mine || undefined} data-high={bands[i]!.height > 180 || undefined} data-leads={(leads && count === most) || undefined} style={{ height: free }} {...barwa(venue)}>
            <button
              type="button" className="e-cover" aria-pressed={mine} aria-disabled={over || undefined}
              aria-label={`${venue.name}, ${count ? t('votes', { count }) : t('noVotes')}${mine ? `, ${t('myVote')}` : ''}`}
              onPointerDown={() => !over && feel('ugiecie')} onClick={() => (over ? void feel('opor') : onVote(mine ? null : venue.id))}
            />
            <span className="e-window" aria-hidden="true"><Okno photo={venue.cover} kind={venue.kind} size={WINDOW.wide} tall={WINDOW.high / WINDOW.wide} /></span>
            <span className="e-name"><span><ZnakLokalu venue={venue} size={40} rim />{mine ? <i className="k-pop"><Icon name="check" size={14} weight={3.4} /></i> : null}</span><strong>{venue.name}</strong><small>{leads && count === most ? t('leads') : words.venueKinds[venue.kind]}</small></span>
            <span className="e-voters">{voters.slice(0, 4).map((id) => <Twarz key={id} who={people.get(id) ?? { id, name: t('someone'), avatar: null }} size={30} rim />)}{voters.length > 4 ? <b>+{voters.length - 4}</b> : null}{count ? null : <small>{t('noVotes')}</small>}</span>
            <button type="button" className="e-info" data-press="" aria-label={t('about', { name: venue.name })} onClick={(event) => { feel('dotyk'); router.push('guest.venue', { venueId: venue.id }, pressOf(event, event.currentTarget)); }}><Icon name="info" size={20} weight={2.3} /></button>
          </article>
        ))}
      </div></div>
      <Odmowa error={error} />
      {over ? null : <Button look="main" icon="plus" busy={busy} onPress={onAdd}>{t('addPlace')}</Button>}
    </div>
  );
}
