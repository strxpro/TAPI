import { useState } from 'react';
import { data, toUtc, toVenueTime, venueToday } from '../../api';
import { LIMITS } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, Days, SheetHead, Times } from '../../kit';
import type { SheetProps } from '../../shell/sheets';
import { Group, Note, Tiles } from '../parts';
import { copy } from './copy';
import './send.css';

const DAYS = 21;
const inMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** Every half an hour outside the quiet hours. */
const TIMES = Array.from({ length: (inMinutes(LIMITS.quietFrom) - inMinutes(LIMITS.quietTo)) / 30 }, (_, i) => {
  const at = inMinutes(LIMITS.quietTo) + i * 30;
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
});

export default function WhenSheet({ params, close }: SheetProps<'send-when'>) {
  const t = useT(copy);
  const f = useFormat();
  const now = data.serverNow();
  const today = venueToday(now);
  const days = Array.from({ length: DAYS }, (_, i) => new Date(Date.parse(`${today}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));
  const late = (date: string, time: string) => Date.parse(toUtc(date, time)) <= now;
  const start = params.at ? toVenueTime(params.at) : null;
  const [mode, setMode] = useState<'now' | 'later'>(params.at ? 'later' : 'now');
  const [day, setDay] = useState(start?.date ?? (TIMES.every((time) => late(today, time)) ? (days[1] ?? today) : today));
  const [time, setTime] = useState<string | null>(start?.time ?? null);
  const good = time !== null && !late(day, time);
  return (
    <div className="wys-form">
      <SheetHead title={t('when')} />
      <Tiles<'now' | 'later'> label={t('when')} value={mode} onChange={setMode} options={[{ id: 'now', name: t('atOnce'), icon: 'near' }, { id: 'later', name: t('laterOn'), icon: 'clock' }]} />
      {mode === 'later' ? (
        <>
          <Group title={t('day')}><Days label={t('day')} today={today} value={day} onChange={setDay} days={days.map((date) => ({ date, disabled: TIMES.every((one) => late(date, one)) }))} /></Group>
          <Group title={t('time')}><Times columns={4} label={t('time')} value={good ? time : null} onChange={setTime} times={TIMES.map((one) => ({ time: one, disabled: late(day, one) }))} /></Group>
        </>
      ) : null}
      <Note>{t('quietHours', { from: LIMITS.quietFrom, to: LIMITS.quietTo.replace(/^0/, '') })}</Note>
      <Button disabled={mode === 'later' && !good} onPress={() => close({ at: mode === 'later' && time ? toUtc(day, time) : null })}>
        {mode === 'later' && good && time ? f.moment(toUtc(day, time), { now }) : t('set')}
      </Button>
    </div>
  );
}
