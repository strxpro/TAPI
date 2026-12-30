import { useMemo, useState } from 'react';
import { ROOM, TEXT } from '../../config/business';
import { toUtc, toVenueTime, useMutation, useProblem, venueToday } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, Days, Eyebrow, feel, Field, SheetHead, Times } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import { cap, Gap, Refusal, serverNow } from './parts';

const HOURS = ['17:00', '18:00', '19:00', '20:00', '21:00', '22:00'];
const plus = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export default function NewEvening({ close }: SheetProps<'crew-new'>) {
  const t = useT(copy);
  const f = useFormat();
  const now = serverNow();
  const today = venueToday(now);
  const clock = toVenueTime(now).time;
  const [date, setDate] = useState(() => (clock < '21:30' ? today : plus(today, 1)));
  const [time, setTime] = useState<string>(() => (clock < '21:30' ? (HOURS.find((hour) => hour > clock && hour >= '19:00') ?? '22:00') : '19:00'));
  const [name, setName] = useState('');
  const create = useMutation('rooms.create', { reason: 'crew' });
  const problem = useProblem(create.error);
  const days = useMemo(() => Array.from({ length: ROOM.daysAhead }, (_, i) => ({ date: plus(today, i) })), [today]);
  const auto = date === today ? t('tonight') : t('defaultName', { day: cap(f.day(date, { now })) }).slice(0, TEXT.roomName);

  const send = async () => {
    const done = await create.run({ name: name.trim() || auto, startsAt: toUtc(date, time) });
    if (!done.ok) return;
    feel('zgoda');
    close({ roomId: done.value.id });
  };
  return (
    <>
      <SheetHead title={t('nextEvening')} sub={t('nextText')} />
      <Gap>
        <Eyebrow>{t('when')}</Eyebrow>
        <Days label={t('when')} today={today} value={date} onChange={(next) => { setDate(next); if (next === today && time <= clock) setTime('22:00'); }} days={days} />
        <Eyebrow>{t('time')}</Eyebrow>
        <Times label={t('time')} value={time} onChange={setTime} times={HOURS.map((hour) => ({ time: hour, disabled: date === today && hour <= clock }))} />
        <Field label={t('name')} hint={name.trim() ? undefined : auto} value={name} onChange={setName} maxLength={TEXT.roomName} enterKeyHint="done" autoComplete="off" error={problem?.fields.name} />
        <Refusal error={create.error} />
      </Gap>
      <div className="cr-foot sheet-foot"><Button arrow busy={create.busy} onPress={() => void send()}>{t('create')}</Button></div>
    </>
  );
}
