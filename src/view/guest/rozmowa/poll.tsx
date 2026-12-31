/** A poll and a draw. In both everybody sees the same: who chose what, and what luck chose. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Id, TalkDraw, TalkPoll, TalkPollOption } from '../../api/contract';
import { POLL_QUESTIONS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, Okno, ZnakLokalu } from '../../kit';
import { calm } from '../../motion';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { stage, useActs } from './acts';
import { copy } from './copy';
import { Glyph } from './glyphs';
import { serverNow, Twarz, Twarze } from './parts';

/** Up to this many places stand side by side as windows; more of them, times and words are rows. */
const WINDOWS = 3;

export function PollCard({ id, poll }: { id: Id; poll: TalkPoll }) {
  const t = useT(copy);
  const f = useFormat();
  const acts = useActs();
  const closed = poll.closedAt !== null;
  const nameOf = (option: TalkPollOption): string => option.venue?.name ?? (option.at ? f.moment(option.at, { now: serverNow() }) : (option.text ?? ''));
  const facesOf = (option: TalkPollOption) => option.votes.map(({ personId, name }) => acts.people.get(personId) ?? { id: personId, name, avatar: null });
  const most = Math.max(0, ...poll.options.map(({ votes }) => votes.length));
  const first = poll.options.filter(({ votes }) => votes.length === most);
  const winner = most > 0 && first.length === 1 ? first[0] : undefined;
  const pick = (option: TalkPollOption) => {
    if (closed || !acts.canWrite) return void feel('opor');
    const mine = poll.options.filter((one) => one.mine).map((one) => one.id);
    feel(option.mine ? 'dotyk' : 'klocek');
    acts.vote(id, option.mine ? mine.filter((one) => one !== option.id) : poll.many ? [...mine, option.id] : [option.id]);
  };
  const windows = poll.options.length <= WINDOWS && poll.options.every(({ venue }) => venue);
  const label = (option: TalkPollOption) => `${t('voteFor', { name: nameOf(option), count: option.votes.length })}${option.mine ? `, ${t('myVote')}` : ''}`;
  return (
    <div className="t-poll" data-closed={closed || undefined}>
      <h3>{poll.topic === 'own' ? poll.question : f.pick(POLL_QUESTIONS[poll.topic])}</h3>
      {windows ? (
        <div className="t-windows">
          {poll.options.map((option) => option.venue ? (
            <button key={option.id} type="button" data-press="" aria-pressed={option.mine} aria-disabled={closed || undefined} aria-label={label(option)} {...barwa(option.venue)} onClick={() => pick(option)}>
              <span className="t-window" style={{ scale: String(0.86 + 0.14 * (most ? option.votes.length / most : 0)) }}><Okno photo={option.venue.cover} kind={option.venue.kind} hue={option.venue} size={84} tall={1.16} />{option.mine ? <i><Icon name="check" size={13} weight={3.2} /></i> : null}</span>
              <span className="t-named"><ZnakLokalu venue={option.venue} size={24} /><b>{option.venue.name}</b></span>
              <Twarze people={facesOf(option)} size={20} max={4} />
            </button>
          ) : null)}
        </div>
      ) : (
        <div className="t-options">
          {poll.options.map((option) => (
            <button key={option.id} type="button" data-press="" aria-pressed={option.mine} aria-disabled={closed || undefined} aria-label={label(option)} data-first={(closed && option === winner) || undefined} {...(option.venue && barwa(option.venue))} onClick={() => pick(option)}>
              <i style={{ transform: `scaleX(${(option.votes.length / Math.max(1, acts.people.size)).toFixed(3)})` }} />
              {option.venue ? <ZnakLokalu venue={option.venue} size={30} /> : <span className="t-tick">{option.mine ? <Icon name="check" size={14} weight={3.2} /> : null}</span>}
              <b>{nameOf(option)}</b>
              <Twarze people={facesOf(option)} size={20} max={3} />
              {option.votes.length > 3 ? <small>{option.votes.length}</small> : null}
            </button>
          ))}
        </div>
      )}
      <footer>
        <small>{closed ? (winner ? t('wins', { name: nameOf(winner) }) : most ? t('tie') : t('pollClosed')) : [poll.voters ? t('voters', { count: poll.voters }) : t('noVotes'), poll.many ? t('many') : null].filter(Boolean).join('. ')}</small>
        {closed && winner?.venue ? <button type="button" data-press="" onClick={() => { feel('rosnie'); if (winner.venue) router.push('guest.venue', { venueId: winner.venue.id }); }}>{t('openPlace')}</button>
          : !closed && poll.canClose ? <button type="button" data-press="" onClick={() => { feel('zatrzask'); acts.closePoll(id); }}>{t('closePoll')}</button> : null}
      </footer>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────── a draw ── */

/** One line of the drum, px. */
const ROW = 64;
/** Whole turns before it stops; the haptic wheel of `losowanie` lasts exactly as long. */
const TURNS = 3;
const SPIN_MS = 1500;

export function DrawCard({ id, draw }: { id: Id; draw: TalkDraw }) {
  const t = useT(copy);
  const drum = useRef<HTMLDivElement>(null);
  const turn = useRef<Animation | null>(null);
  const [spins, setSpins] = useState(false);
  const at = draw.pool.findIndex((one) => one.id === draw.winner);
  const winner = draw.pool[at];
  const play = () => {
    if (at < 0 || !drum.current || calm()) return;
    setSpins(true);
    feel('losowanie');
    const to = -(TURNS * draw.pool.length + at) * ROW;
    turn.current?.cancel();
    turn.current = drum.current.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${to}px)` }], { duration: SPIN_MS, easing: 'cubic-bezier(0.12, 0.72, 0.1, 1)', fill: 'forwards' });
    turn.current.onfinish = () => {
      setSpins(false);
      feel('laduje');
    };
  };
  // The drum goes back to its beginning in the same frame in which only the winner is left on it.
  useLayoutEffect(() => {
    if (!spins) turn.current?.cancel();
  }, [spins]);
  const latest = useRef(play);
  latest.current = play;
  useEffect(() => stage.on(id, () => latest.current()), [id]);
  const line = (one: TalkDraw['pool'][number], key: number) => (
    <span key={key} className="t-drum-line" {...barwa(one.venue ?? 'guest')}>
      {one.venue ? <ZnakLokalu venue={one.venue} size={44} /> : <Twarz who={one.person ?? { id: one.id, name: one.name, avatar: null }} size={40} />}
      <b>{one.name}</b>
    </span>
  );
  // While it stands there is one line; the drum is drawn only for the turn.
  const strip = spins ? Array.from({ length: TURNS + 1 }, () => draw.pool).flat() : winner ? [winner] : draw.pool.slice(0, 1);
  return (
    <div className="t-draw" data-spins={spins || undefined}>
      <p><Glyph name="dice" size={18} />{draw.what === 'venues' ? t('drawPlaces') : t('drawPeople')}</p>
      <div className="t-drum" role="status" aria-label={winner && !spins ? t('drawn', { name: winner.name }) : t('spinning')}><div ref={drum}>{strip.map(line)}</div></div>
      <footer>
        <small>{draw.pool.map(({ name }) => name).join(', ')}</small>
        {winner ? (
          <span>
            <button type="button" data-press="" aria-label={t('playAgain')} onClick={play}><Icon name="refresh" size={17} weight={2.3} /></button>
            {winner.venue ? <button type="button" data-press="" onClick={() => { feel('rosnie'); if (winner.venue) router.push('guest.venue', { venueId: winner.venue.id }); }}>{t('openPlace')}</button> : null}
          </span>
        ) : null}
      </footer>
    </div>
  );
}
