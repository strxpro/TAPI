/**
 * Stories of one venue, then of the next one that has something new. Right half goes on, left third goes back,
 * a resting finger stops the time, a pull down closes. Time runs only while the picture is there to be seen.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { data as client, useMedia, useMutation, useProblem, useQuery, useSession, useTown } from '../../api';
import type { Id, Story, StoryRing } from '../../api/contract';
import { Button, Empty, feel, IconButton, Offline, Photo, Problem, Screen, toneFor, Wait, ZnakLokalu } from '../../kit';
import { onTick } from '../../motion';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { copy } from './copy';
import { isSeen, markSeen, useSeen } from './seen';
import './miasto.css';

const EACH_MS = 5_000;
/** More words, more time. */
const LETTER_MS = 45;
/** A finger that stays longer wants to look, not to go on. */
const REST_MS = 220;

const alive = (ring: StoryRing, now: number): Story[] => ring.stories.filter((story) => Date.parse(story.expiresAt) > now);

export default function Stories({ params, active }: ScreenProps<'guest.stories'>) {
  const t = useT(copy);
  // Seen ones must not jump to the end of the line while somebody is watching: the first answer counts.
  const { town } = useTown();
  const all = useQuery('stories.list', { town: town.id }, { pollMs: false });
  // A story opened from elsewhere may belong to a place of another town.
  const lone = useQuery('stories.list', { venueId: params.venueId }, { pollMs: false, enabled: all.status === 'ready' && !all.data.some((ring) => ring.venue.id === params.venueId) });
  const problem = useProblem(all.error);
  const close = () => void router.back();
  const seen = useSeen();
  const [queue, setQueue] = useState<StoryRing[] | null>(null);
  useEffect(() => {
    if (queue || all.status !== 'ready') return;
    const here = all.data.some((ring) => ring.venue.id === params.venueId);
    if (!here && lone.status === 'loading') return;
    const now = client.serverNow();
    const live = [...(here ? [] : lone.data ?? []), ...all.data].filter((ring) => alive(ring, now).length > 0);
    const mine = live.find((ring) => ring.venue.id === params.venueId);
    setQueue(mine ? [mine, ...live.filter((ring) => ring !== mine && !isSeen(ring, seen))] : []);
  }, [queue, all.status, all.data, lone.status, lone.data, params.venueId, seen]);

  if (all.status === 'error')
    return <Screen onClose={close}>{all.error.code === 'offline' ? <Offline onAgain={all.refetch} /> : <Problem onAgain={all.refetch}>{problem?.body}</Problem>}</Screen>;
  if (!queue) return <Screen onClose={close}><Wait blocks={[2]} /></Screen>;
  if (!queue.length)
    return (
      <Screen onClose={close}>
        <Empty title={t('storyGone')} next={{ name: t('venue'), onPress: () => router.replace('guest.venue', { venueId: params.venueId }) }}>{t('storyGoneText')}</Empty>
      </Screen>
    );
  return <Player queue={queue} active={active} close={close} />;
}

function Player({ queue, active, close }: { queue: readonly StoryRing[]; active: boolean; close(): void }) {
  const t = useT(copy);
  const f = useFormat();
  const words = glossary[useLocale()];
  const known = useSeen();
  const signedIn = Boolean(useSession()?.me);
  const tell = useMutation('stories.seen');
  // From the first one not seen yet; a ring seen to the end starts over.
  const startOf = (ring: StoryRing): number => Math.max(0, alive(ring, client.serverNow()).findIndex((story) => !story.seen && !known.includes(story.id)));
  const [place, setPlace] = useState(() => ({ ring: 0, story: queue[0] ? startOf(queue[0]) : 0 }));
  const [held, setHeld] = useState(false);
  const [loaded, setLoaded] = useState<Id | null>(null);
  const bar = useRef<HTMLElement>(null);
  const spent = useRef(0);
  const ring = queue[place.ring] ?? queue[0];
  const list = useMemo(() => (ring ? alive(ring, client.serverNow()) : []), [ring, place.story]);
  const story = list[Math.min(place.story, list.length - 1)];
  const picture = useMedia(story?.photo?.ref);
  const text = story ? f.pick(story.text) : '';
  const ready = Boolean(story) && (!story?.photo || picture.url !== null || picture.error !== null || loaded === story.id);

  // A picture that hides behind an unusual address must not stop the show for good.
  useEffect(() => {
    if (!story) return;
    const timer = setTimeout(() => setLoaded(story.id), 1_500);
    return () => clearTimeout(timer);
  }, [story]);

  const step = (by: 1 | -1, byFinger: boolean) => {
    if (!ring || !story) return;
    if (byFinger) feel('dotyk');
    const next = list.indexOf(story) + by;
    if (next >= 0 && next < list.length) setPlace({ ...place, story: next });
    else if (by < 0) {
      const before = queue[place.ring - 1];
      if (before) setPlace({ ring: place.ring - 1, story: alive(before, client.serverNow()).length - 1 });
      else {
        spent.current = 0;
        if (byFinger) feel('opor');
      }
    } else {
      const after = queue.findIndex((one, i) => i > place.ring && alive(one, client.serverNow()).length > 0);
      const found = queue[after];
      if (found) {
        feel('klocek');
        setPlace({ ring: after, story: startOf(found) });
      } else close();
    }
  };
  const go = useRef(step);
  useEffect(() => {
    go.current = step;
  });

  const id = story?.id;
  const { run } = tell;
  useEffect(() => {
    spent.current = 0;
    if (!id || !ready || !active) return;
    // Told once: this phone remembers, and the server too when it knows who is looking.
    if (markSeen(id) && signedIn) void run({ storyIds: [id] });
  }, [id, ready, active, signedIn, run]);

  const time = EACH_MS + text.length * LETTER_MS;
  const running = active && ready && !held;
  useEffect(() => {
    if (!running) return;
    return onTick((dt) => {
      spent.current += dt * 1000;
      const part = Math.min(1, spent.current / time);
      if (bar.current) bar.current.style.transform = `scaleX(${part.toFixed(4)})`;
      if (part >= 1) {
        spent.current = 0;
        go.current(1, false);
        return false;
      }
      return true;
    });
  }, [running, time, id]);

  // The time runs out while somebody is watching: the story is over for them too.
  const expires = story?.expiresAt;
  useEffect(() => {
    if (!expires) return;
    const left = Date.parse(expires) - client.serverNow();
    if (left > 2 ** 31 - 1) return;
    const timer = setTimeout(() => go.current(1, false), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [expires]);

  const finger = useRef<{ x: number; y: number; at: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const rested = useRef(false);
  useEffect(() => {
    const up = () => {
      const down = finger.current;
      if (!down) return;
      clearTimeout(down.timer);
      finger.current = null;
      setHeld(false);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      up();
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, []);

  if (!ring || !story) return null;
  const { action } = story;
  const tap = (by: 1 | -1) => () => {
    if (rested.current) return;
    step(by, true);
  };
  return (
    <Screen
      className="s-screen"
      left={(
        <button type="button" className="s-who" data-press="" aria-label={`${ring.venue.name}, ${t('seeVenue')}`} onClick={() => { feel('dotyk'); router.push('guest.venue', { venueId: ring.venue.id }); }}>
          <ZnakLokalu venue={ring.venue} size={38} />
          <span><b>{ring.venue.name}</b><small>{f.relative(story.publishedAt, { now: client.serverNow() })}</small></span>
        </button>
      )}
      onClose={close}
    >
      <div className="s-bars" role="img" aria-label={t('storyPlace', { index: list.indexOf(story) + 1, count: list.length })}>
        {list.map((one, i) => (
          <i key={one.id}><b ref={one === story ? bar : null} style={{ transform: `scaleX(${i < list.indexOf(story) ? 1 : 0})` }} key={one === story ? 'now' : 'other'} /></i>
        ))}
      </div>
      <div
        className="s-room"
        data-held={held || undefined}
        data-tone={toneFor(ring.venue.id)}
        onPointerDown={(event) => {
          rested.current = false;
          const timer = setTimeout(() => {
            rested.current = true;
            feel('ugiecie');
            setHeld(true);
          }, REST_MS);
          finger.current = { x: event.clientX, y: event.clientY, at: event.timeStamp, timer };
        }}
        onContextMenu={(event) => event.preventDefault()}
      >
        {story.photo ? <Photo key={story.id} photo={story.photo} alt={text} /> : <div className="s-plain"><p>{text || ring.venue.name}</p></div>}
        <button type="button" className="s-tap" data-side="back" aria-label={t('storyBack')} onClick={tap(-1)} />
        <button type="button" className="s-tap" data-side="next" aria-label={t('storyNext')} onClick={tap(1)} />
        {story.photo && text ? <p className="s-text">{text}</p> : null}
      </div>
      <div className="s-do">
        <Button
          icon={action?.to === 'event' ? 'calendar' : action ? 'ticket' : 'pin'}
          onPress={(press) => {
            if (action?.to === 'event') router.push('guest.event', { eventId: action.id }, press);
            else if (action) sheets.open('offer', { offerId: action.id, venueId: ring.venue.id });
            else router.push('guest.venue', { venueId: ring.venue.id }, press);
          }}
        >{action ? t(action.to === 'event' ? 'seeEvent' : 'seeOffer') : t('seeVenue')}</Button>
        <IconButton icon="flag" size={56} label={words.buttons.report} onPress={() => sheets.open('report', { target: 'story', targetId: story.id })} />
      </div>
    </Screen>
  );
}
