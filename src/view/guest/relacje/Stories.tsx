/**
 * Stories of one venue, then of the next one that has something new. Right half goes on, left third goes back, a resting finger
 * stops the time; sideways the next place, down closes, up falls on the map (all of it in Show.tsx).
 * Time runs only while the picture is there to be seen.
 */
import { useEffect, useRef, useState } from 'react';
import { data as client, useMedia, useMutation, useProblem, useQuery, useSession, useTown } from '../../api';
import type { Id, Story, StoryRing } from '../../api/contract';
import { Button, Empty, feel, IconButton, Offline, Problem, Screen, Wait, ZnakLokalu } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { router, sheets } from '../../shell/app';
import { useNoAvatar } from '../../shell/bar';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { useClock } from './clock';
import { useFilm } from './film';
import { copy } from '../miasto/copy';
import { isSeen, markSeen, useSeen } from '../miasto/seen';
import { goalOf, useGoal } from './Look';
import { Show, type Beside } from './Show';
import { copy as own } from './show-copy';
import { askWay, closesInto, useSpot } from './spot';

const alive = (ring: StoryRing, now: number): Story[] => ring.stories.filter((story) => Date.parse(story.expiresAt) > now);

export default function Stories({ params, entryKey, active }: ScreenProps<'guest.stories'>) {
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
  return <Player queue={queue} entryKey={entryKey} active={active} close={close} />;
}

function Player({ queue, entryKey, active, close }: { queue: readonly StoryRing[]; entryKey: string; active: boolean; close(): void }) {
  const t = useT(copy);
  const n = useT(own);
  const f = useFormat();
  const words = glossary[useLocale()];
  const known = useSeen();
  // The ring as it was when it opened: what is watched now turns pale on the way back.
  const [old] = useState(() => new Set(known));
  const signedIn = Boolean(useSession()?.me);
  const tell = useMutation('stories.seen');
  const listOf = (ring: StoryRing | undefined): Story[] => (ring ? alive(ring, client.serverNow()) : []);
  // From the first one not seen yet; a ring seen to the end starts over.
  const startOf = (ring: StoryRing): number => Math.max(0, listOf(ring).findIndex((story) => !story.seen && !known.includes(story.id)));
  const [place, setPlace] = useState(() => ({ ring: 0, story: queue[0] ? startOf(queue[0]) : 0 }));
  const [loaded, setLoaded] = useState<Id | null>(null);
  const [moving, setMoving] = useState(false);
  const [turn, setTurn] = useState<{ by: 1 | -1 } | null>(null);
  const ring = queue[place.ring] ?? queue[0];
  useLight(entryKey, ring?.venue ?? null);
  useNoAvatar(entryKey);
  const list = listOf(ring);
  const story = list[Math.min(place.story, list.length - 1)];
  const picture = useMedia(story?.photo?.ref);
  const text = story ? f.pick(story.text) : '';
  const ready = Boolean(story) && (!story?.photo || picture.url !== null || picture.error !== null || loaded === story.id);
  const spot = useSpot(ring?.venue);

  // A picture that hides behind an unusual address must not stop the show for good.
  const id = story?.id;
  useEffect(() => {
    if (!id) return;
    const timer = setTimeout(() => setLoaded(id), 1_500);
    return () => clearTimeout(timer);
  }, [id]);

  const after = queue.findIndex((one, i) => i > place.ring && listOf(one).length > 0);
  const before = queue.findLastIndex((one, i) => i < place.ring && listOf(one).length > 0);
  const beside = (at: number, last = false): Beside | null => {
    const one = queue[at];
    if (!one) return null;
    const all = listOf(one);
    const first = last ? all.length - 1 : startOf(one);
    const pic = all[first]!;
    return { id: pic.id, hue: one.venue, photo: pic.photo, text: f.pick(pic.text) || one.venue.name, of: one.venue.id, seen: all.map((it) => it.seen || known.includes(it.id)), at: first };
  };
  const step = (by: 1 | -1, byFinger: boolean) => {
    if (!story) return;
    if (byFinger) feel('dotyk');
    const next = list.indexOf(story) + by;
    if (next >= 0 && next < list.length) setPlace({ ...place, story: next });
    else if (by > 0 && after < 0) close();
    else if (by < 0 && before < 0) {
      clock.again();
      film.again();
      if (byFinger) feel('opor');
    } else setTurn({ by });
  };
  const running = active && ready && !moving;
  const clock = useClock({ id, text, running, film: () => film.part(), onEnd: () => step(1, false) });
  const film = useFilm(id, story?.video, text, running && !clock.held && !clock.stopped);
  const go = useRef(step);
  useEffect(() => {
    go.current = step;
  });

  const { run } = tell;
  useEffect(() => {
    if (!id || !ready || !active) return;
    // Told once: this phone remembers, and the server too when it knows who is looking.
    if (markSeen(id) && signedIn) void run({ storyIds: [id] });
  }, [id, ready, active, signedIn, run]);

  // The time runs out while somebody is watching: the story is over for them too.
  const expires = story?.expiresAt;
  useEffect(() => {
    if (!expires) return;
    const left = Date.parse(expires) - client.serverNow();
    if (left > 2 ** 31 - 1) return;
    const timer = setTimeout(() => go.current(1, false), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [expires]);

  const goal = useGoal(goalOf(story?.action ?? null), ring?.venue.kind ?? 'other');
  if (!ring || !story) return null;
  const { action } = story;
  const at = list.indexOf(story);
  const soon = list[at + 1];
  return (
    <Show
      entryKey={entryKey} hue={ring.venue} who={ring.venue.id} id={story.id} photo={story.photo} text={text || ring.venue.name} at={at} of={list.length} seen={list.map((one) => old.has(one.id) || (one.seen && !known.includes(one.id)))}
      film={film.film} extra={film.sound} line={clock.line} held={clock.held} stopped={clock.stopped} onStop={clock.toggle} onClose={close} onHold={clock.hold} onMoving={setMoving} turn={turn}
      soon={soon ? { id: soon.id, hue: ring.venue, photo: soon.photo, text: f.pick(soon.text) || ring.venue.name } : null} next={beside(after)} back={beside(before, true)} spot={spot} onFall={askWay}
      onStep={(by) => { if (!clock.rested.current) step(by, true); }}
      onSide={(by) => {
        const to = by > 0 ? after : before;
        const one = queue[to];
        if (one) closesInto(entryKey, `story-${one.venue.id}`);
        if (one) setPlace({ ring: to, story: by > 0 ? startOf(one) : listOf(one).length - 1 });
      }}
      head={(
        <button type="button" className="s-who" data-press="" aria-label={`${ring.venue.name}, ${n('seeVenue')}`} onClick={() => { feel('dotyk'); router.push('guest.venue', { venueId: ring.venue.id }); }}>
          <ZnakLokalu venue={ring.venue} size={44} />
          <span><b>{ring.venue.name}</b><small>{f.relative(story.publishedAt, { now: client.serverNow() })}</small></span>
        </button>
      )}
    >
      <div className="s-do">
        <Button
          icon={goal.icon}
          onPress={(press) => {
            if (action?.to === 'event') router.push('guest.event', { eventId: action.id }, press);
            else if (action?.to === 'offer') sheets.open('offer', { offerId: action.id, venueId: ring.venue.id });
            else if (action) router.push('guest.menu', { venueId: ring.venue.id }, press);
            else router.push('guest.venue', { venueId: ring.venue.id }, press);
          }}
        >{goal.word}</Button>
        <IconButton icon="flag" size={56} label={words.buttons.report} onPress={() => sheets.open('report', { target: 'story', targetId: story.id })} />
      </div>
    </Show>
  );
}
