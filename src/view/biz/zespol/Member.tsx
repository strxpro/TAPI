/** One person of the team: a face that stands on a role. Moved to the other side, it takes that role. */
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { data, describeError, isApiError, useMutation, useQuery } from '../../api';
import type { TeamMember, VenueRole } from '../../api/contract';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, feel, Hold, Icon, Nazwa, Person, say, Wait } from '../../kit';
import { clamp, onDraw, rubber, Spring, SPRINGS, useDrag } from '../../motion';
import type { SheetProps } from '../../shell/sheets';
import { Pole } from '../../guest/ustawienia/Pole';
import { useHere } from '../dzis/venue';
import { copy } from './copy';
import { memberCopy } from './member-copy';
import './member.css';

const ROLES = ['staff', 'owner'] as const;

export default function Member({ params, close }: SheetProps<'biz-member'>) {
  const t = useT(copy);
  const m = useT(memberCopy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const { id, venue, owner } = useHere();
  const [last, setLast] = useState(false);
  const team = useQuery('biz.team.list', { venueId: id ?? '' }, { enabled: id !== null });
  const onError = (error: unknown) => {
    if (isApiError(error, 'conflict') && error.details.reason === 'last_one') {
      feel('opor');
      setLast(true);
    } else say(describeError(error).title, { urgent: true });
  };
  const setRole = useMutation('biz.team.setRole', { onError });
  const remove = useMutation('biz.team.remove', { onError });
  if (!id || team.status === 'loading') return <Wait blocks={[1, 1]} />;
  const member = team.data?.members.find((one) => one.id === params.memberId);
  if (!member) return <Empty title={t('gone')} next={{ name: words.buttons.close, onPress: () => close() }} />;
  const { person, role, me } = member;
  const { name } = person;
  const give = async (next: VenueRole) => {
    const done = await setRole.run({ venueId: id, memberId: member.id, role: next });
    if (!done.ok) return false;
    setLast(false);
    say(t('changed', { name, role: words.role[next] }));
    return true;
  };
  const out = async () => {
    const done = await remove.run({ venueId: id, memberId: member.id });
    if (!done.ok) return false;
    say(me ? t('left') : t('removed', { name }));
    close();
    // Somebody who left has nothing to see here: the list says which venue is next, or that there is none.
    if (me) data.refreshAll();
    return true;
  };
  return (
    <Pole hue={{ id: person.id }}>
      <Nazwa as="h1" max={62} lines={2}>{name}</Nazwa>
      <p className="zo-since">{t('since', { date: f.date(member.since, 'long', { now: data.serverNow() }) })}</p>
      {owner ? <Roles person={person} role={role} busy={setRole.busy} onGive={give} /> : (
        <>
          <span className="zo-face zo-one"><Person name={name} id={person.id} avatar={person.avatar} size={148} silent /></span>
          <b>{words.role[role]}</b>
        </>
      )}
      {last ? <p className="zo-does k-quick" role="alert"><b>{t('last')}</b>. {t('lastText')}</p>
        : <p key={role} className="zo-does k-quick">{m(role === 'owner' ? 'ownerDoes' : 'staffDoes')}</p>}
      {owner || me ? (
        <>
          <Hold height={62} pad="0 20px" busy={remove.busy} label={me ? t('holdLeave', { venue: venue?.name ?? '' }) : t('holdRemove', { name })} onDone={out}><span className="pole-hold">{m(me ? 'leaveNow' : 'removeNow')}</span></Hold>
          <p>{m(me ? 'outMe' : 'outOther')}</p>
        </>
      ) : null}
    </Pole>
  );
}

/** Two places and a rail. The finger leads the face, a throw carries it on, a refusal brings it back. */
function Roles({ person, role, busy, onGive }: { person: TeamMember['person']; role: VenueRole; busy: boolean; onGive(role: VenueRole): Promise<boolean> }) {
  const t = useT(copy);
  const m = useT(memberCopy);
  const words = glossary[useLocale()];
  const box = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLSpanElement>(null);
  /** 0 = staff, 1 = owner. */
  const place = ROLES.indexOf(role);
  const at = useFace(face, box, place);
  const from = useRef({ p: 0, far: 1, side: place });
  const give = async (next: number, v = 0) => {
    const one = ROLES[next];
    if (!one || busy) return;
    at.tune(SPRINGS.tab).to(next, v);
    if (next === place) return;
    feel('zatrzask');
    if (!(await onGive(one))) at.tune(SPRINGS.recoil).to(place);
  };
  const drag = useDrag({
    axis: 'x',
    disabled: busy,
    onStart() {
      from.current = { p: at.p, far: (box.current?.clientWidth ?? 2) / 2, side: Math.round(clamp(at.p, 0, 1)) };
      feel('dotyk');
    },
    onMove({ dx }) {
      const goal = from.current.p + dx / from.current.far;
      const inside = clamp(goal, 0, 1);
      at.set(inside + (goal === inside ? 0 : rubber(goal - inside, 0.12)));
      const side = Math.round(inside);
      if (side === from.current.side) return;
      from.current.side = side;
      feel(side === place ? 'przeskok' : 'prog');
    },
    onEnd({ vx, cancelled }) {
      const v = vx / from.current.far;
      void give(cancelled ? place : Math.round(clamp(at.p + v * 0.12, 0, 1)), v);
    },
  });
  const keys = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: 0, ArrowUp: 0 }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    void give(by);
  };
  return (
    <div ref={box} className="zo-roles" role="radiogroup" aria-label={t('role')} aria-busy={busy || undefined} aria-description={m('hand')} data-own-drag="" onPointerDown={drag.onPointerDown} onKeyDown={keys} style={drag.style}>
      {ROLES.map((one, i) => (
        <button key={one} type="button" role="radio" aria-checked={one === role} tabIndex={one === role ? 0 : -1} onClick={() => void give(i)}>
          <i aria-hidden="true"><Icon name={one === 'owner' ? 'crown' : 'scan'} size={40} weight={2.2} /></i>
          <b>{words.role[one]}</b>
        </button>
      ))}
      <span ref={face} className="zo-face"><Person name={person.name} id={person.id} avatar={person.avatar} size={116} silent /></span>
    </div>
  );
}

function useFace(face: RefObject<HTMLElement | null>, box: RefObject<HTMLElement | null>, place: number): Spring {
  const [at] = useState(() => new Spring(place, SPRINGS.tab));
  useEffect(() => {
    const draw = () => {
      if (face.current) face.current.style.transform = `translateX(${(at.p * (box.current?.clientWidth ?? 0) / 2).toFixed(1)}px) rotate(${((at.p - at.t) * 14).toFixed(1)}deg)`;
    };
    const off = onDraw(draw);
    draw();
    return () => {
      off();
      at.stop();
    };
  }, [at, box, face]);
  useEffect(() => {
    if (at.t !== place) at.tune(SPRINGS.tab).to(place);
  }, [at, place]);
  return at;
}
