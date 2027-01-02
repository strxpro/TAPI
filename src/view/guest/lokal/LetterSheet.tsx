/** One sheet of paper with big letters. The only question is who reads it: the people of the venue, or everybody. */
import { useEffect, useRef, useState } from 'react';
import { data, isApiError, useMutation, useProblem, useQuery, useSession } from '../../api';
import type { Review, VenueDetail, VenueLetter } from '../../api/contract';
import { TEXT } from '../../config/business';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Line, Ocena, say, Segments, SheetHead, TextButton, Wait } from '../../kit';
import { calm } from '../../motion';
import { router, sheets } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { Quiet } from './Letter';
import { letterCopy } from './letter-copy';
import { LetterFly } from './LetterFly';
import { Trouble } from './parts';
import './letter.css';
import './lokal.css';

type Readers = 'venue' | 'all';
const isRating = (value: number): value is Review['stars'] => value >= 1 && value <= 5;
/** Few words are big, many are small enough to be seen together. */
const sizeOf = (text: string): 'big' | 'mid' | 'small' => (text.length <= 60 ? 'big' : text.length <= 150 ? 'mid' : 'small');
/** Letters not sent yet stay while the app is open, each with its venue. */
const drafts = new Map<string, string>();

export default function LetterSheet({ params, close }: SheetProps<'letter'>) {
  const venue = useQuery('venues.get', { venueId: params.venueId });
  if (venue.status === 'error') return <Trouble error={venue.error} onAgain={venue.refetch} what="thing" />;
  if (venue.status !== 'ready') return <Wait blocks={[0.5, 1.4]} />;
  return <Sheet venue={venue.data} close={() => close()} />;
}

/** Hard spaces hold a line together on the screen; what is sent is written with ordinary ones. */
const plain = (text: string): string => text.replaceAll('\u00a0', ' ');

function Sheet({ venue, close }: { venue: VenueDetail; close(): void }) {
  const t = useT(letterCopy);
  const signedIn = Boolean(useSession()?.me);
  const talk = useQuery('letters.get', { venueId: venue.id }, { enabled: signedIn, pollMs: 10_000, staleMs: 2_000 });
  const [readers, setReaders] = useState<Readers>('venue');
  const [text, setText] = useState(drafts.get(venue.id) ?? '');
  const [stars, setStars] = useState<Review['stars'] | null>(venue.my.review?.stars ?? null);
  const [flying, setFlying] = useState<{ text: string; to: Readers; width: number } | null>(null);
  const paper = useRef<HTMLLabelElement>(null);
  const send = useMutation('letters.send', { reason: 'account' });
  const publish = useMutation('reviews.save', { reason: 'review' });
  const seen = useMutation('letters.seen');
  const problem = useProblem(readers === 'venue' ? send.error : publish.error, data.serverNow());
  useEffect(() => void drafts.set(venue.id, text), [venue.id, text]);
  const unread = talk.data?.unread ?? 0;
  const { run: markSeen } = seen;
  useEffect(() => {
    if (unread) void markSeen({ venueId: venue.id });
  }, [unread, markSeen, venue.id]);

  const forAll = readers === 'all';
  const letters = talk.data?.letters ?? [];
  const closed = talk.data?.closed ?? false;
  const reads = talk.data?.reads ?? !venue.listed;
  const canReview = venue.my.canReview || venue.my.review !== null;
  const words = text.trim();
  const max = forAll ? TEXT.review : TEXT.letter;
  const lacks = forAll ? Math.max(0, TEXT.reviewMin - words.length) : words ? 0 : 1;
  const over = words.length > max;
  const ready = !lacks && !over && (!forAll || stars !== null);
  const busy = send.busy || publish.busy;

  const go = async () => {
    if (!ready || busy) return feel('opor');
    const done = forAll && stars ? await publish.run({ venueId: venue.id, stars, text: words }) : await send.run({ venueId: venue.id, text: words });
    if (done.ok) {
      drafts.delete(venue.id);
      setFlying({ text: words, to: readers, width: paper.current?.offsetWidth ?? 320 });
      setText('');
    } else if (done.error) feel('odmowa');
  };

  if (flying) return <LetterFly venue={venue} text={flying.text} width={flying.width} toAll={flying.to === 'all'} onAgain={() => setFlying(null)} onDone={close} />;
  const quick = forAll ? [t('a1'), t('a2'), t('a3')] : [t('q1'), t('q2'), t('q3'), t('q4')].filter((one) => !letters.some(({ text: said }) => said === plain(one)));
  const off = isApiError(send.error, 'not_allowed') && !forAll;
  // Above the button that stays at the bottom: below it, it would lie under it.
  const drop = !forAll && letters.length ? <Drop venueId={venue.id} /> : null;
  const writes = forAll ? canReview : reads && !closed && !off;
  return (
    <div className="l-sheet l-letter">
      <SheetHead title={t('title')} sub={venue.name} />
      <Segments label={t('who')} value={readers} onChange={setReaders} options={[{ id: 'venue', name: t('toVenue') }, { id: 'all', name: t('toAll') }]} />
      {forAll ? null : talk.error && !talk.data ? <Trouble error={talk.error} onAgain={talk.refetch} what="thing" /> : <Talk letters={letters} venue={venue} />}
      {!forAll && !closed && (!reads || off) ? <Quiet venue={venue} /> : null}
      {!forAll && closed ? <p className="l-letter-who"><Icon name="lock" size={18} weight={2.2} />{t('closedText')}</p> : null}
      {forAll && !canReview ? (
        <div className="l-letter-need"><p>{t('needTap')}</p><Button icon="scan" onPress={() => { close(); router.select('guest.tap'); }}>{t('scan')}</Button></div>
      ) : writes ? (
        <>
          {forAll ? <Ocena label={t('stars')} value={stars ?? 0} onChange={(value) => { if (isRating(value)) setStars(value); }} /> : null}
          <label ref={paper} className="l-paper" data-size={sizeOf(text)} data-wrong={problem || over ? '' : undefined}>
            <span aria-hidden="true">{`${text || t('write')}\u200b`}</span>
            <textarea aria-label={t('write')} placeholder={t('write')} rows={1} value={text} enterKeyHint="enter" autoCapitalize="sentences" onChange={(event) => setText(event.target.value)} />
            {max - words.length <= 60 ? <small aria-live="polite">{t('left', { count: max - words.length })}</small> : null}
          </label>
          {text ? null : (
            <div className="l-quick" role="group" aria-label={t('quick')}>
              {quick.map((one) => <button key={one} type="button" data-press="" onClick={() => { feel('wybor'); setText(plain(one)); }}>{one}</button>)}
            </div>
          )}
          {problem ? <p className="l-quiet-no" role="alert">{problem.fields.text ?? `${problem.title}. ${problem.body}`}</p> : null}
          <p className="l-letter-who"><Icon name={forAll ? 'eye' : 'lock'} size={18} weight={2.2} />{forAll ? t('everyone') : signedIn ? t('onlyThem') : t('account')}</p>
          {drop}
          <div className="sheet-foot"><Button icon="arrow" busy={busy} disabled={!ready} onPress={() => void go()}>{forAll && stars && lacks ? t('short', { count: lacks }) : t(forAll ? 'publish' : 'send')}</Button></div>
        </>
      ) : null}
      {writes ? null : drop}
    </div>
  );
}

function Talk({ letters, venue }: { letters: readonly VenueLetter[]; venue: VenueDetail }) {
  const t = useT(letterCopy);
  const f = useFormat();
  const list = useRef<HTMLOListElement>(null);
  const last = letters.at(-1);
  const fresh = last?.from === 'venue' ? last.id : null;
  // An answer is what one came for: it stands in the middle, not behind the button.
  useEffect(() => {
    if (fresh) list.current?.lastElementChild?.scrollIntoView({ block: 'center', behavior: calm() ? 'instant' : 'smooth' });
  }, [fresh]);
  if (!letters.length) return null;
  return (
    <ol ref={list} className="l-talk" aria-label={t('letters')}>
      {letters.map((one) => (
        <li key={one.id} data-from={one.from}>
          <p>{one.text}</p>
          <small>{one.from === 'guest' ? t('me') : venue.name}, {f.relative(one.at, { now: data.serverNow() })}
            {one.from === 'venue' ? <button type="button" onClick={() => { feel('dotyk'); sheets.open('report-social', { target: 'venue_letter', targetId: one.id }); }}>{t('report')}</button> : null}
          </small>
        </li>
      ))}
    </ol>
  );
}

function Drop({ venueId }: { venueId: string }) {
  const t = useT(letterCopy);
  const [asking, setAsking] = useState(false);
  const remove = useMutation('letters.remove', { onSuccess: () => { feel('cofnij'); say(t('dropped')); } });
  if (!asking) return <TextButton onPress={() => setAsking(true)}>{t('drop')}</TextButton>;
  return (
    <div className="l-letter-need k-quick" role="alert">
      <p>{t('dropAsk')}</p>
      <Line><Button look="line" onPress={() => setAsking(false)}>{t('keep')}</Button><Button look="soft" busy={remove.busy} onPress={() => void remove.run({ venueId }).then(() => setAsking(false))}>{t('dropYes')}</Button></Line>
    </div>
  );
}
