import type { BizBooking, Id } from '../../api/contract';
import { Decide, Text, Word, type Tone } from '../../kit';
import { useT } from '../../i18n/core';
import { sheets } from '../../shell/app';
import './rezerwacje.css';
import { useAnswers } from './answer';
import { copy } from './copy';

interface Props {
  venueId: Id;
  booking: BizBooking;
  /** How many more wait behind this one. */
  behind?: number;
  /** Which day it is about, where that is not plain from the screen: "jutro". */
  day?: string;
  grow?: number;
  height?: number;
}

/** A booking that waits for an answer: to the right yes, to the left no, or a button. */
export function AskCard({ venueId, booking, behind = 0, day, grow, height }: Props) {
  const t = useT(copy);
  const answers = useAnswers(venueId);
  const waiting: Tone[] = Array.from({ length: Math.min(3, behind) }, () => 'block');
  const { name, party, note, time } = booking;
  return (
    <Decide
      id={booking.id}
      yes={t('accept')}
      no={t('decline')}
      yesDone={t('accepting')}
      noDone={t('declining')}
      waiting={waiting}
      onDecide={(side) => (side === 'yes' ? answers.accept(booking) : answers.decline(booking))}
      {...(grow !== undefined && { grow })}
      {...(height !== undefined && { height })}
    >
      <div
        role="button"
        tabIndex={0}
        className="rz-ask"
        aria-label={t('show', { time: day ? `${day}, ${time}` : time, name, people: t('people', { count: party }) })}
        onClick={() => sheets.open('biz-booking', { bookingId: booking.id, date: booking.date })}
        onKeyDown={(event) => event.key === 'Enter' && sheets.open('biz-booking', { bookingId: booking.id, date: booking.date })}
      >
        <Word valign="middle" lines={1}>{time}</Word>
        <div className="rz-ask-who" data-day={day ? '' : undefined}>
          {day ? <Text align="end" lines={1} className="rz-ask-day">{day}</Text> : null}
          <Text align="end" lines={2}>{height === undefined ? name.split(' ')[0] : name}</Text>
          <Text align="end">{t('people', { count: party })}</Text>
          {note && height !== undefined ? <Text kind="note" align="end" lines={2}>{note}</Text> : null}
        </div>
      </div>
    </Decide>
  );
}
