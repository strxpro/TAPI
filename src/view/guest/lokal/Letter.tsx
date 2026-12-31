/** A big note in the colour of the place: one touch and the words are already being written. A place nobody runs in TAPI says so, and shows another way. */
import { useEffect, useRef, useState } from 'react';
import { data, useMutation, useProblem, useQuery, useSession } from '../../api';
import { open as phone } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button, feel, Icon } from '../../kit';
import { sheets } from '../../shell/app';
import { Floor } from './Floor';
import type { Shown } from './Head';
import { letterCopy } from './letter-copy';
import './letter.css';

export function Letter({ venue }: { venue: Shown }) {
  const t = useT(letterCopy);
  const signedIn = Boolean(useSession()?.me);
  // It asks again by itself only as long as somebody is to answer.
  const [waits, setWaits] = useState(false);
  const talk = useQuery('letters.get', { venueId: venue.id }, { enabled: signedIn && !venue.listed && !venue.mine, ...(waits && { pollMs: 10_000, staleMs: 5_000 }) }).data;
  const waiting = talk?.letters.at(-1)?.from === 'guest' && !talk.closed;
  useEffect(() => setWaits(waiting), [waiting]);
  const box = useRef<HTMLButtonElement>(null);
  const quiet = venue.listed === true || talk?.reads === false;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((one) => one.isIntersecting)) return;
      el.dataset.here = '';
      seen.disconnect();
    }, { threshold: 0.35 });
    seen.observe(el);
    return () => seen.disconnect();
  }, [quiet]);

  // The people who work there have the other side of the counter.
  if (venue.mine || venue.preview) return null;
  const last = talk?.letters.at(-1);
  if (quiet && !last) return <Floor part="letter" edge="flap" paint="soft"><Quiet venue={venue} /></Floor>;
  const state = !last ? 'none' : talk?.closed ? 'closed' : last.from === 'venue' ? 'reply' : 'waits';
  const title = t(state === 'none' ? 'title' : state === 'reply' ? 'reply' : 'yours');
  return (
    <Floor part="letter" edge="flap" paint="full">
      <button ref={box} type="button" className="l-post" data-press="" data-state={state} data-new={talk?.unread ? '' : undefined} aria-label={last ? `${title}: ${last.text}` : title} onClick={() => { feel('klocek'); sheets.open('letter', { venueId: venue.id }); }}>
        <strong role="heading" aria-level={2}>{title}</strong>
        <span className="l-post-paper">{state === 'waits' || state === 'closed' ? <small>{t(state)}</small> : null}<span key={last?.id ?? 'none'}>{last?.text ?? t('sample')}{last ? null : <i />}</span></span>
        <u className="l-post-go"><Icon name={last ? 'chat' : 'edit'} size={24} weight={2.2} /></u>
      </button>
    </Floor>
  );
}

/** No sending into the air: the phone, the page of the place, and a voice for having it here. */
export function Quiet({ venue }: { venue: Shown }) {
  const t = useT(letterCopy);
  const signedIn = Boolean(useSession()?.me);
  const asked = useQuery('profile.wishes', {}, { enabled: signedIn }).data?.some((one) => one.kind === 'venue' && one.venueId === venue.id) ?? false;
  const wish = useMutation('profile.wish', { reason: 'account', onSuccess: () => feel('stempel') });
  const problem = useProblem(wish.error, data.serverNow());
  const { phone: number } = venue;
  const site = venue.links?.website;
  return (
    <div className="l-quiet">
      <strong role="heading" aria-level={2}>{t(number ? 'quietTitle' : 'quietAlone')}</strong>
      <p>{number ? `${t('quietCall')} ` : null}{t('quietText')}</p>
      {number || site ? (
        <div className="l-do">
          {number ? <Button icon="phone" onPress={() => void phone.phone(number)}>{t('call')}</Button> : null}
          {site ? <Button look={number ? 'line' : 'main'} icon="globe" onPress={() => void phone.url(site)}>{t('site')}</Button> : null}
        </div>
      ) : null}
      {asked ? <p className="l-quiet-yes k-quick" role="status"><Icon name="check" size={20} weight={2.6} /><span><b>{t('invited')}</b>{t('invitedText')}</span></p>
        : <Button look={number || site ? 'soft' : 'main'} icon="plus" busy={wish.busy} onPress={() => void wish.run({ kind: 'venue', value: venue.name, wanted: true, venueId: venue.id })}>{t('invite')}</Button>}
      {problem ? <p className="l-quiet-no" role="alert">{problem.title}. {problem.body}</p> : null}
    </div>
  );
}
