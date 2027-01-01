import { useState } from 'react';
import { ROOM, TEXT } from '../../config/business';
import { toUtc, toVenueTime, useMutation, useProblem, venueToday } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Field, Icon, SheetHead } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { clockOf, DayPick, Zegar } from '../rozmowa/Pick';
import '../rozmowa/talk.css';
import { copy } from './copy';
import { cap, Gap, Refusal, serverNow } from './parts';
import { words } from './words';

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const plus = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export default function NewEvening({ close }: SheetProps<'crew-new'>) {
  const t = useT(copy);
  const n = useT(words);
  const f = useFormat();
  const now = serverNow();
  const today = venueToday(now);
  const clock = toVenueTime(now).time;
  const [date, setDate] = useState(() => (clock < '22:00' ? today : plus(today, 1)));
  /** The next half an hour that is still ahead. */
  const first = clockOf(Math.min(23 * 60 + 30, Math.floor(minutesOf(clock) / 30 + 1) * 30));
  const [time, setTime] = useState<string>(() => (clock < '22:00' && first > '19:00' ? first : '19:00'));
  const [name, setName] = useState<string | null>(null);
  const create = useMutation('rooms.create', { reason: 'crew' });
  const problem = useProblem(create.error);
  const auto = date === today ? t('tonight') : t('defaultName', { day: cap(f.day(date, { now })) }).slice(0, TEXT.roomName);

  const send = async () => {
    const done = await create.run({ name: name?.trim() || auto, startsAt: toUtc(date, time) });
    if (!done.ok) return;
    feel('zgoda');
    close({ roomId: done.value.id });
  };
  return (
    <>
      <SheetHead title={t('nextEvening')} sub={t('nextText')} onClose={() => close()} />
      <Gap>
        <DayPick value={date} onChange={(next) => { setDate(next); if (next === today && time <= clock) setTime(first); }} />
        <label className="zn-day" data-on={date >= plus(today, 7) || undefined}>
          <Icon name="calendar" size={21} weight={2.3} /><b>{n('otherDay')}</b>{date >= plus(today, 7) ? <span>{f.date(date)}</span> : null}
          <input type="date" min={today} max={plus(today, ROOM.daysAhead)} value={date} aria-label={n('otherDay')} onChange={({ target }) => { if (target.value >= today && target.value <= plus(today, ROOM.daysAhead)) { feel('wybor'); setDate(target.value); if (target.value === today && time <= clock) setTime(first); } }} />
        </label>
        <Zegar minutes={minutesOf(time)} step={30} {...(date === today && { least: minutesOf(first) })} most={23 * 60 + 30} onChange={(next) => setTime(clockOf(next))} />
        <Field label={t('name')} value={name ?? auto} onChange={setName} maxLength={TEXT.roomName} enterKeyHint="done" autoComplete="off" error={problem?.fields.name} />
        <Refusal error={create.error} />
      </Gap>
      <div className="cr-foot sheet-foot"><Button arrow busy={create.busy} onPress={() => void send()}>{t('create')}</Button></div>
    </>
  );
}
