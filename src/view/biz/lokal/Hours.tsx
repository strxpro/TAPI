/** The week as seven blocks. The longer a day is open, the taller it stands. The edges are pulled with a finger. */
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { data, useMutation, venueToday } from '../../api';
import type { BizVenue, DateKey, HoursException, WeekHours, Weekday } from '../../api/contract';
import { useDrag } from '../../motion/gestures';
import { useFormat, useT } from '../../i18n/core';
import { Block, Button, Choice, Days, feel, Line, Screen, Stack, Text, toneFor, Wait, Word, type BlockHandle } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { LeaveAsk, Refused, Trouble, useBiz, useLeave, useWords } from './common';
import { clock, cut, DAY, frameOf, pull, rangesOf, spansOf, STEP, whole, type Span } from './day';
import { DragNumber } from './DragNumber';
import './hours.css';

const WEEK = [1, 2, 3, 4, 5, 6, 7] as const;
const USUAL: Span[] = [{ from: 540, to: 1020 }];
const DAYS_AHEAD = 60;

export default function Hours(props: ScreenProps<'biz.hours'>) {
  const t = useT(copy);
  const { venue, error, again } = useBiz();
  const back = () => router.back();
  if (error) return <Screen left={t('hours')} onClose={back}><Trouble error={error} onAgain={again} /></Screen>;
  if (!venue) return <Screen left={t('hours')} onClose={back}><Wait blocks={[1, [1, 1, 1, 1, 1, 1, 1], 0.4]} /></Screen>;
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
  const blocks = useRef(new Map<string, BlockHandle>());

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
      blocks.current.get(id)?.hit(140, 60, 140, 60);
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
    : dirty ? <Button tone="flip" busy={save.busy} onPress={() => void send()}>{w.buttons.saveChanges}</Button> : undefined;

  return (
    <Screen tone={toneFor(venue.id)} left={owner ? <span className="b-hours-day">{chosen?.long ?? t('special')}</span> : t('ownerOnly')} onClose={() => router.back()} footer={footer}>
      <Stack>
        {save.error ? <Refused error={save.error} /> : null}
        {span && chosen ? (
          owner ? (
            <Line height={156}>
              {(['from', 'to'] as const).map((end) => (
                <Block key={`${chosen.id}-${index}-${end}`} tone="tint" pad="10px 14px 8px">
                  <DragNumber
                    label={t(end === 'from' ? 'edgeOpen' : 'edgeClose', { day: chosen.long })}
                    value={span[end]}
                    onChange={change(end)}
                    min={end === 'from' ? 0 : STEP}
                    max={end === 'from' ? DAY - STEP : DAY * 2 - STEP}
                    step={STEP}
                    major={4}
                    px={9}
                    text={(at) => short(at ?? 0)}
                  />
                </Block>
              ))}
            </Line>
          ) : <div style={{ flex: 'none', height: 110, padding: '0 14px' }}><Word height={110} valign="middle">{`${short(span.from)}–${short(span.to)}`}</Word></div>
        ) : (
          <div className="b-hours-shut" style={{ height: 156 }}>
            <Word valign="middle" heading={1}>{nothing ? t('noHours') : mode === 'special' && !columns.length ? t('special') : t('closed')}</Word>
            {nothing ? <Text kind="small">{t('noHoursText')}</Text> : mode === 'special' && !columns.length ? <Text kind="small">{t('specialEmpty')}</Text> : null}
          </div>
        )}

        {columns.length ? (
          <div className="b-hours" data-many={columns.length > 7 || undefined}>
            <Line style={{ height: '100%', ...(columns.length > 7 && { width: columns.length * 56 }) }}>
              {columns.map((column) => (
                <DayBlock
                  key={column.id}
                  column={column}
                  frame={frame}
                  on={column.id === chosen?.id}
                  target={copying && column.id !== chosen?.id}
                  piece={index}
                  owner={owner}
                  short={short}
                  say={say}
                  hold={(handle) => void (handle ? blocks.current.set(column.id, handle) : blocks.current.delete(column.id))}
                  onPick={() => pick(column.id)}
                  onPiece={(i) => { setDay(column.id); setPiece(i); }}
                  onChange={(spans) => put(column.id, spans)}
                />
              ))}
            </Line>
          </div>
        ) : null}

        {mode === 'week' && !nothing && !leave.asking ? (
          <Text kind="note" align="middle" lines={2} className="b-note">{f.week(Object.fromEntries(WEEK.map((one) => [one, week[one] ? rangesOf(week[one]) : venue.week[one]])) as unknown as WeekHours).map(({ days, hours }) => `${days} ${hours}`).join(', ')}</Text>
        ) : null}
        {adding ? (
          <div className="b-own"><div style={{ flex: 'none' }}>
            <Days label={t('pickDay')} today={today} value={null} onChange={(date) => {
              const usual = venue.week[(((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1) as Weekday];
              setSpecial((before) => ({ ...before, [date]: usual.length ? spansOf(usual) : USUAL }));
              setDay(date);
              setPiece(0);
              setAdding(false);
            }} days={Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(Date.parse(`${today}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)).map((date) => ({ date, disabled: exceptions.some(([one]) => one === date) }))} />
          </div></div>
        ) : null}

        {!owner || leave.asking ? null : copying ? (
          <Line height={68}>
            <Block tone="tint" grow={1.7} pad="12px 14px" onPress={() => {
              if (!chosen) return;
              setWeek(Object.fromEntries(WEEK.map((one) => [one, chosen.spans.map((span) => ({ ...span }))])));
              feel('bum');
              blocks.current.forEach((block) => block.hit(140, 60, 140, 60));
              setCopying(false);
            }}><Word align="middle" valign="middle">{t('everywhere')}</Word></Block>
            <Block tone="flip" pad="12px 14px" onPress={() => setCopying(false)}><Word align="middle" valign="middle">{t('done')}</Word></Block>
          </Line>
        ) : (
          <Line height={68}>
            {nothing ? <Action name={t('firstHours')} onPress={() => (feel('klocek'), setWeek(Object.fromEntries(WEEK.map((one) => [one, USUAL]))))} strong /> : null}
            {adding ? <Action name={t('giveUp')} onPress={() => setAdding(false)} /> : null}
            {!nothing && !adding && chosen ? <Action name={chosen.spans.length ? t('close') : t('open')} onPress={() => put(chosen.id, chosen.spans.length ? [] : USUAL)} /> : null}
            {!nothing && !adding && chosen && chosen.spans.length > 1 ? <Action name={t('noPause')} onPress={() => (setPiece(0), put(chosen.id, whole(chosen.spans)))} /> : null}
            {!nothing && !adding && chosen && cuttable && chosen.spans.length === 1 ? <Action name={t('pause')} onPress={() => put(chosen.id, cuttable)} /> : null}
            {!nothing && chosen && mode === 'week' ? <Action name={t('copyTo')} onPress={() => setCopying(true)} /> : null}
            {mode === 'special' && chosen && !adding ? <Action name={t('removeDay')} onPress={() => setSpecial((before) => ({ ...before, [chosen.id]: null }))} /> : null}
            {mode === 'special' && !adding ? <Action name={t('addDay')} onPress={() => setAdding(!adding)} strong /> : null}
          </Line>
        )}
        {!leave.asking && (owner || venue.exceptions.length) ? (
          <Choice label={t('hours')} height={58} tone="tint" activeTone="flip" value={mode} onChange={(next) => {
            setMode(next);
            setCopying(false);
            setAdding(false);
            setPiece(0);
            setDay(next === 'week' ? weekdayNow : (exceptions[0]?.[0] ?? ''));
          }} options={[{ id: 'week', name: t('week') }, { id: 'special', name: t('special') }]} />
        ) : null}
      </Stack>
    </Screen>
  );
}

function Action({ name, onPress, strong = false }: { name: string; onPress(): void; strong?: boolean }) {
  return <Block tone={strong ? 'flip' : 'tint'} pad="12px 14px" onPress={onPress}><Word align="middle" valign="middle">{name}</Word></Block>;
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
  hold(handle: BlockHandle | null): void;
  onPick(): void;
  onPiece(index: number): void;
  onChange(spans: Span[]): void;
}
function DayBlock({ column, frame, on, target, piece, owner, short, say, hold, onPick, onPiece, onChange }: DayProps) {
  const t = useT(copy);
  const room = useRef<HTMLDivElement>(null);
  const long = frame.to - frame.from;
  return (
    <Block ref={hold} tone={on ? 'deep' : 'tint'} grow={on ? 2.1 : 1} tempo="choose" radius={24} pad={0} onPress={onPick} pressed={on} label={`${column.long}, ${column.spans.length ? column.spans.map(({ from, to }) => `${say(from)}–${say(to)}`).join(', ') : t('closed')}`}>
      <div className="b-day" data-target={target || undefined}>
        <div ref={room} className="b-day-room">
          {column.spans.length ? column.spans.map((span, i) => (
            <Piece
              key={i}
              style={{ top: `${((span.from - frame.from) / long) * 100}%`, height: `${((span.to - span.from) / long) * 100}%` }}
              dim={on && column.spans.length > 1 && i !== piece}
              open={short(span.from)}
              close={short(span.to)}
              names={[t('edgeOpen', { day: column.long }), t('edgeClose', { day: column.long })]}
              span={span}
              say={say}
              owner={owner && !target}
              perPx={() => long / (room.current?.offsetHeight || 1)}
              onStart={() => onPiece(i)}
              onPull={(end, goal) => {
                const next = pull(column.spans, i, end, goal);
                const was = column.spans[i];
                const now = next[i];
                if (!was || !now || (was.from === now.from && was.to === now.to)) return;
                const edge = end === 'to' ? now.to : now.from;
                feel(edge % 60 === 0 ? 'dotyk' : 'przeskok');
                onChange(next);
              }}
            />
          )) : <span className="b-day-shut k-text k-note">{t('closed')}</span>}
        </div>
        <span className="k-text k-note b-day-name">{column.name}</span>
      </div>
    </Block>
  );
}

interface PieceProps {
  style: CSSProperties;
  dim: boolean;
  open: string;
  close: string;
  names: readonly [string, string];
  span: Span;
  say(at: number): string;
  owner: boolean;
  perPx(): number;
  onStart(): void;
  onPull(end: 'from' | 'to' | 'both', goal: number): void;
}
function Piece({ style, dim, open, close, names, span, say, owner, perPx, onStart, onPull }: PieceProps) {
  const latest = useRef(onPull);
  latest.current = onPull;
  const start = useRef({ at: 0, per: 1 });
  const drag = (end: 'from' | 'to' | 'both') => ({
    axis: 'y' as const,
    slop: 4,
    disabled: !owner,
    onStart() {
      start.current = { at: end === 'to' ? span.to : span.from, per: perPx() };
      feel('ugiecie');
      onStart();
    },
    onMove: ({ dy }: { dy: number }) => latest.current(end, start.current.at + dy * start.current.per),
    onEnd: () => feel('klocek'),
  });
  const from = useDrag(drag('from'));
  const to = useDrag(drag('to'));
  const both = useDrag(drag('both'));
  const keys = (end: 'from' | 'to') => (event: KeyboardEvent) => {
    const by = { ArrowUp: -STEP, ArrowDown: STEP, PageUp: -60, PageDown: 60 }[event.key];
    if (!by) return;
    event.preventDefault();
    onStart();
    onPull(end, span[end] + by);
  };
  const slider = (end: 'from' | 'to', name: string) => owner ? { role: 'slider', tabIndex: 0, 'aria-label': name, 'aria-orientation': 'vertical' as const, 'aria-valuemin': 0, 'aria-valuemax': DAY * 2, 'aria-valuenow': span[end], 'aria-valuetext': say(span[end]), onKeyDown: keys(end) } : { 'aria-hidden': true };
  return (
    <div className="b-piece" data-tone="flip" data-own-drag="" data-dim={dim || undefined} style={style}>
      <span className="b-piece-both" onPointerDown={both.onPointerDown} style={both.style} />
      <span className="b-edge" data-end="from" {...slider('from', names[0])} onPointerDown={from.onPointerDown} style={from.style}><b data-half={open.includes(':') || undefined}>{open}</b></span>
      <span className="b-edge" data-end="to" {...slider('to', names[1])} onPointerDown={to.onPointerDown} style={to.style}><b data-half={close.includes(':') || undefined}>{close}</b></span>
    </div>
  );
}
