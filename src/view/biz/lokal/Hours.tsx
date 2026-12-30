/** The week as seven bars, one under another. A touched day opens under them; its ends are pulled with a finger. */
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { data, useMutation, venueToday } from '../../api';
import type { BizVenue, DateKey, HoursException, WeekHours, Weekday } from '../../api/contract';
import { useDrag } from '../../motion/gestures';
import { useFormat, useT } from '../../i18n/core';
import { Button, Chip, Days, feel, Icon, Line, Screen, Segments, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { LeaveAsk, Refused, Title, Trouble, useBiz, useLeave, useWords } from './common';
import { clock, cut, DAY, frameOf, pull, rangesOf, spansOf, STEP, whole, type Span } from './day';
import { DragNumber } from './DragNumber';
import './hours.css';

const WEEK = [1, 2, 3, 4, 5, 6, 7] as const;
const USUAL: Span[] = [{ from: 540, to: 1020 }];
const DAYS_AHEAD = 60;

export default function Hours(props: ScreenProps<'biz.hours'>) {
  const t = useT(copy);
  const { venue, error, again } = useBiz();
  const head = { left: <Title>{t('hoursTitle')}</Title>, onClose: () => router.back() };
  if (error) return <Screen {...head}><Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen {...head}><Wait blocks={[4, 2]} /></Screen>;
  return <Editor key={venue.id} venue={venue} {...props} />;
}

interface Column { id: string; name: string; long: string; spans: Span[] }

function Editor({ venue, entryKey }: ScreenProps<'biz.hours'> & { venue: BizVenue }) {
  const t = useT(copy);
  const f = useFormat();
  const w = useWords();
  const owner = venue.role === 'owner';
  const today = venueToday(data.serverNow(), venue.timezone);
  const weekdayNow = String(((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7) + 1);

  // Only the days that were touched. The rest comes from the server, also when somebody else has just changed it.
  const [week, setWeek] = useState<Partial<Record<Weekday, Span[]>>>({});
  const [special, setSpecial] = useState<Record<DateKey, Span[] | null>>({});
  const [mode, setMode] = useState<'week' | 'special'>('week');
  const [day, setDay] = useState(weekdayNow);
  const [piece, setPiece] = useState(0);
  const [copying, setCopying] = useState(false);
  const [adding, setAdding] = useState(false);
  const save = useMutation('biz.hours.save');

  const exceptions = useMemo(() => {
    const all = new Map(venue.exceptions.map((one) => [one.date, spansOf(one.ranges)] as const));
    for (const [date, spans] of Object.entries(special)) {
      if (spans) all.set(date, spans);
      else all.delete(date);
    }
    return [...all].sort(([a], [b]) => (a < b ? -1 : 1));
  }, [venue.exceptions, special]);
  const columns: Column[] = mode === 'week'
    ? WEEK.map((one) => ({ id: String(one), name: f.weekday(one, 'short'), long: f.weekday(one), spans: week[one] ?? spansOf(venue.week[one]) }))
    : exceptions.map(([date, spans]) => ({ id: date, name: f.date(date, 'short'), long: f.date(date, 'weekday'), spans }));

  const dirty = WEEK.some((one) => week[one] && JSON.stringify(rangesOf(week[one])) !== JSON.stringify(venue.week[one]))
    || Object.entries(special).some(([date, spans]) => JSON.stringify(spans && rangesOf(spans)) !== JSON.stringify(venue.exceptions.find((one) => one.date === date)?.ranges ?? null));
  const leave = useLeave(entryKey, dirty);

  const chosen = columns.find(({ id }) => id === day) ?? columns[0];
  const index = Math.min(piece, Math.max(0, (chosen?.spans.length ?? 1) - 1));
  const span = chosen?.spans[index];
  const frame = frameOf(columns.map(({ spans }) => spans));
  const nothing = mode === 'week' && columns.every(({ spans }) => !spans.length);

  const put = (id: string, spans: Span[]) => {
    if (mode === 'week') setWeek((before) => ({ ...before, [Number(id)]: spans }));
    else setSpecial((before) => ({ ...before, [id]: spans }));
  };
  const say = (at: number) => f.time(clock(at));
  const short = (at: number) => clock(at).replace(/^0/, '').replace(':00', '');

  const pick = (id: string) => {
    if (copying && chosen && id !== chosen.id) {
      put(id, chosen.spans.map((one) => ({ ...one })));
      feel('klocek');
      return;
    }
    if (id !== day) setPiece(0);
    setDay(id);
  };
  const send = async (then: 'stay' | 'leave' = 'stay') => {
    const nextWeek = Object.fromEntries(WEEK.map((one) => [one, week[one] ? rangesOf(week[one]) : venue.week[one]])) as unknown as WeekHours;
    const nextDays: HoursException[] = exceptions.map(([date, spans]) => ({ date, ranges: rangesOf(spans), note: venue.exceptions.find((one) => one.date === date)?.note ?? null }));
    const done = await save.run({ venueId: venue.id, week: nextWeek, exceptions: nextDays });
    if (!done.ok) return leave.stay();
    feel('zgoda');
    setWeek({});
    setSpecial({});
    setCopying(false);
    if (then === 'leave') leave.go();
  };

  const change = (end: 'from' | 'to') => (value: number | null) => {
    if (chosen && value !== null) put(chosen.id, pull(chosen.spans, index, end, value));
  };
  const cuttable = chosen ? cut(chosen.spans) : null;

  const footer = !owner ? undefined : leave.asking
    ? <LeaveAsk onDrop={leave.go} onSave={() => void send('leave')} busy={save.busy} />
    : dirty ? <Button busy={save.busy} onPress={() => void send()}>{w.buttons.saveChanges}</Button> : undefined;
  const choose = (next: 'week' | 'special') => {
    setMode(next);
    setCopying(false);
    setAdding(false);
    setPiece(0);
    setDay(next === 'week' ? weekdayNow : (exceptions[0]?.[0] ?? ''));
  };
  const empty = mode === 'special' && !columns.length;

  return (
    <Screen scroll left={<Title>{t('hoursTitle')}</Title>} onClose={() => router.back()} footer={footer}>
      {owner ? null : <p className="b-lead">{t('ownerOnly')}</p>}
      {save.error ? <Refused error={save.error} /> : null}
      {owner || venue.exceptions.length ? <Segments label={t('hours')} value={mode} onChange={choose} options={[{ id: 'week', name: t('week') }, { id: 'special', name: t('special') }]} /> : null}

      {nothing || empty ? (
        <div className="h-none">
          <Icon name="clock" size={20} />
          <p>{t(nothing ? 'noHoursText' : 'specialEmpty')}</p>
          {nothing && owner ? <Button size="small" onPress={() => (feel('klocek'), setWeek(Object.fromEntries(WEEK.map((one) => [one, USUAL]))))}>{t('firstHours')}</Button> : null}
        </div>
      ) : (
        <div className="h-card" data-copying={copying || undefined}>
          {columns.map((column) => (
            <DayRow key={column.id} column={column} frame={frame} on={column.id === chosen?.id} target={copying && column.id !== chosen?.id} piece={index} owner={owner} short={short} say={say}
              onPick={() => pick(column.id)} onPiece={setPiece} onChange={(spans) => put(column.id, spans)} />
          ))}
        </div>
      )}

      {adding ? (
        <div className="k-rise">
          <Days label={t('pickDay')} today={today} value={null} onChange={(date) => {
            const usual = venue.week[(((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1) as Weekday];
            setSpecial((before) => ({ ...before, [date]: usual.length ? spansOf(usual) : USUAL }));
            setDay(date);
            setPiece(0);
            setAdding(false);
          }} days={Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(Date.parse(`${today}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)).map((date) => ({ date, disabled: exceptions.some(([one]) => one === date) }))} />
        </div>
      ) : null}
      {owner && mode === 'special' ? <Button look="quiet" icon={adding ? 'close' : 'plus'} onPress={() => setAdding(!adding)}>{t(adding ? 'giveUp' : 'addDay')}</Button> : null}

      {owner && chosen && !nothing && !adding ? (
        <section className="h-day k-rise" key={`${mode}-${chosen.id}`} aria-label={chosen.long}>
          <h2>{copying ? t('copyAsk') : chosen.long}</h2>
          {copying ? null : span ? (
            <Line>
              {(['from', 'to'] as const).map((end) => (
                <div key={`${index}-${end}`} className="h-end">
                  <span className="k-eyebrow">{t(end)}</span>
                  <DragNumber bare label={t(end === 'from' ? 'edgeOpen' : 'edgeClose', { day: chosen.long })} value={span[end]} onChange={change(end)} min={end === 'from' ? 0 : STEP} max={end === 'from' ? DAY - STEP : DAY * 2 - STEP} step={STEP} major={4} px={9} text={(at) => say(at ?? 0)} />
                </div>
              ))}
            </Line>
          ) : <p className="b-hint">{t('closed')}</p>}
          <div className="h-do">
            {copying ? (
              <>
                <Chip on onPress={() => setCopying(false)}>{t('done')}</Chip>
                <Chip onPress={() => {
                  setWeek(Object.fromEntries(WEEK.map((one) => [one, chosen.spans.map((span) => ({ ...span }))])));
                  feel('bum');
                  setCopying(false);
                }}>{t('everywhere')}</Chip>
              </>
            ) : (
              <>
                <Chip onPress={() => put(chosen.id, chosen.spans.length ? [] : USUAL)}>{chosen.spans.length ? t('close') : t('open')}</Chip>
                {chosen.spans.length > 1 ? <Chip onPress={() => (setPiece(0), put(chosen.id, whole(chosen.spans)))}>{t('noPause')}</Chip> : null}
                {cuttable && chosen.spans.length === 1 ? <Chip onPress={() => put(chosen.id, cuttable)}>{t('pause')}</Chip> : null}
                {mode === 'week' ? <Chip onPress={() => setCopying(true)}>{t('copyTo')}</Chip> : <Chip onPress={() => setSpecial((before) => ({ ...before, [chosen.id]: null }))}>{t('removeDay')}</Chip>}
              </>
            )}
          </div>
        </section>
      ) : null}
    </Screen>
  );
}

interface DayProps {
  column: Column;
  frame: Span;
  on: boolean;
  target: boolean;
  piece: number;
  owner: boolean;
  short(at: number): string;
  say(at: number): string;
  onPick(): void;
  onPiece(index: number): void;
  onChange(spans: Span[]): void;
}
function DayRow({ column, frame, on, target, piece, owner, short, say, onPick, onPiece, onChange }: DayProps) {
  const t = useT(copy);
  const room = useRef<HTMLDivElement>(null);
  const long = frame.to - frame.from;
  const { spans } = column;
  return (
    <div className="h-row" data-on={(on && owner) || undefined} data-target={target || undefined}>
      <button type="button" className="h-pick" data-press="" aria-pressed={on} disabled={!owner} onClick={() => (feel('ugiecie'), onPick())}
        aria-label={`${column.long}, ${spans.length ? spans.map(({ from, to }) => `${say(from)}–${say(to)}`).join(', ') : t('closed')}`} />
      <span className="h-name">{column.name}</span>
      <div ref={room} className="h-track">
        {spans.map((span, i) => (
          <Piece
            key={i}
            style={{ left: `${((span.from - frame.from) / long) * 100}%`, width: `${((span.to - span.from) / long) * 100}%` }}
            dim={on && spans.length > 1 && i !== piece}
            names={[t('edgeOpen', { day: column.long }), t('edgeClose', { day: column.long })]}
            span={span}
            say={say}
            owner={owner && on}
            perPx={() => long / (room.current?.offsetWidth || 1)}
            onStart={() => onPiece(i)}
            onPull={(end, goal) => {
              const next = pull(spans, i, end, goal);
              const was = spans[i];
              const now = next[i];
              if (!was || !now || (was.from === now.from && was.to === now.to)) return;
              const edge = end === 'to' ? now.to : now.from;
              feel(edge % 60 === 0 ? 'dotyk' : 'przeskok');
              onChange(next);
            }}
          />
        ))}
      </div>
      <span className="h-range" data-shut={spans.length ? undefined : ''}>{target ? <Icon name="plus" size={16} /> : spans.length ? spans.map(({ from, to }) => <span key={from}>{spans.length > 1 ? `${short(from)}–${short(to)}` : `${say(from)}–${say(to)}`}</span>) : t('closed')}</span>
    </div>
  );
}

interface PieceProps {
  style: CSSProperties;
  dim: boolean;
  names: readonly [string, string];
  span: Span;
  say(at: number): string;
  owner: boolean;
  perPx(): number;
  onStart(): void;
  onPull(end: 'from' | 'to' | 'both', goal: number): void;
}
function Piece({ style, dim, names, span, say, owner, perPx, onStart, onPull }: PieceProps) {
  const latest = useRef(onPull);
  latest.current = onPull;
  const start = useRef({ at: 0, per: 1 });
  const drag = (end: 'from' | 'to' | 'both') => ({
    axis: 'x' as const,
    slop: 4,
    disabled: !owner,
    onStart() {
      start.current = { at: end === 'to' ? span.to : span.from, per: perPx() };
      feel('ugiecie');
      onStart();
    },
    onMove: ({ dx }: { dx: number }) => latest.current(end, start.current.at + dx * start.current.per),
    onEnd: () => feel('klocek'),
  });
  const from = useDrag(drag('from'));
  const to = useDrag(drag('to'));
  const both = useDrag(drag('both'));
  const keys = (end: 'from' | 'to') => (event: KeyboardEvent) => {
    const by = { ArrowLeft: -STEP, ArrowDown: -STEP, ArrowRight: STEP, ArrowUp: STEP, PageDown: -60, PageUp: 60 }[event.key];
    if (!by) return;
    event.preventDefault();
    onStart();
    onPull(end, span[end] + by);
  };
  const slider = (end: 'from' | 'to', name: string) => ({ role: 'slider', tabIndex: 0, 'aria-label': name, 'aria-valuemin': 0, 'aria-valuemax': DAY * 2, 'aria-valuenow': span[end], 'aria-valuetext': say(span[end]), onKeyDown: keys(end) });
  return (
    <div className="h-piece" data-own-drag={owner ? '' : undefined} data-late={span.to > DAY || undefined} data-dim={dim || undefined} style={style}>
      {owner ? (
        <>
          <span className="h-both" onPointerDown={both.onPointerDown} style={both.style} />
          <span className="h-edge" data-end="from" {...slider('from', names[0])} onPointerDown={from.onPointerDown} style={from.style} />
          <span className="h-edge" data-end="to" {...slider('to', names[1])} onPointerDown={to.onPointerDown} style={to.style} />
        </>
      ) : null}
    </div>
  );
}
