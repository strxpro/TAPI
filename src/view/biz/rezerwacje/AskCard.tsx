import { useRef } from 'react';
import type { BizBooking, Id } from '../../api/contract';
import { Decide, Person, Text, Word, type Tone } from '../../kit';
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
}

/** A booking that waits for an answer: to the right yes, to the left no, or a button. */
export function AskCard({ venueId, booking, behind = 0, day }: Props) {
  const t = useT(copy);
  const box = useRef<HTMLDivElement>(null);
  const answers = useAnswers(venueId, () => box.current?.getBoundingClientRect().top);
  const waiting: Tone[] = Array.from({ length: Math.min(3, behind) }, () => 'block');
  const { name, party, note, time } = booking;
  const show = () => sheets.open('biz-booking', { bookingId: booking.id, date: booking.date });
  return (
    <div ref={box} className="k-rise">
      <Decide
        id={booking.id}
        yes={t('accept')}
        no={t('decline')}
        yesDone={t('accepting')}
        noDone={t('declining')}
        waiting={waiting}
        onDecide={(side) => (side === 'yes' ? answers.accept(booking) : answers.decline(booking))}
      >
        <div
          role="button"
          tabIndex={0}
          className="rz-ask"
          aria-label={t('show', { time: day ? `${day}, ${time}` : time, name, people: t('people', { count: party }) })}
          onClick={show}
          onKeyDown={(event) => event.key === 'Enter' && show()}
        >
          <span className="rz-ask-time">
            {day ? <span className="k-tag rz-ask-day">{day}</span> : null}
            <Word maxSize={34}>{time}</Word>
          </span>
          {booking.avatar ? <Person name={name} avatar={booking.avatar} size={48} silent /> : null}
          <span className="rz-ask-who">
            <b>{name}</b>
            <span>{t('people', { count: party })}</span>
            {note ? <Text kind="note" as="span" lines={2}>{note}</Text> : null}
          </span>
        </div>
      </Decide>
    </div>
  );
}
