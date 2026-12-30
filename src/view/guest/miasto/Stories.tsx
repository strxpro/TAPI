/**
 * Stories of one venue, then of the next one that has something new. Right half goes on, left third goes back,
 * a resting finger stops the time, a pull down closes. Time runs only while the picture is there to be seen.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { data as client, useMedia, useMutation, useProblem, useQuery, useSession } from '../../api';
import type { Id, Story, StoryRing } from '../../api/contract';
import { Block, Empty, feel, Line, Offline, Photo, Problem, Screen, Text, TextButton, toneFor, Wait, Word } from '../../kit';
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
  const all = useQuery('stories.list', {}, { pollMs: false });
  const problem = useProblem(all.error);
  const close = () => void router.back();
  const seen = useSeen();
  const [queue, setQueue] = useState<StoryRing[] | null>(null);
  useEffect(() => {
    if (queue || all.status !== 'ready') return;
    const now = client.serverNow();
    const live = all.data.filter((ring) => alive(ring, now).length > 0);
    const mine = live.find((ring) => ring.venue.id === params.venueId);
    setQueue(mine ? [mine, ...live.filter((ring) => ring !== mine && !isSeen(ring, seen))] : []);
  }, [queue, all.status, all.data, params.venueId, seen]);

  if (all.status === 'error')
    return <Screen onClose={close}>{all.error.code === 'offline' ? <Offline onAgain={all.refetch} /> : <Problem onAgain={all.refetch}>{problem?.body}</Problem>}</Screen>;
  if (!queue) return <Screen onClose={close} tone={toneFor(params.venueId)}><Wait blocks={[1]} tone="tint" /></Screen>;
  if (!queue.length)
    return (
      <Screen onClose={close} tone={toneFor(params.venueId)}>
        <Empty tone="tint" title={t('storyGone')} next={{ name: t('venue'), onPress: () => router.replace('guest.venue', { venueId: params.venueId }) }}>{t('storyGoneText')}</Empty>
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
      tone={toneFor(ring.venue.id)}
      left={<TextButton label={`${ring.venue.name}, ${t('seeVenue')}`} onPress={() => router.push('guest.venue', { venueId: ring.venue.id })}>{ring.venue.name}</TextButton>}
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
        {story.photo ? <Photo key={story.id} photo={story.photo} alt={text} /> : <div className="s-plain" data-tone="tint"><Word valign="middle">{text || ring.venue.name}</Word></div>}
        <button type="button" className="s-tap" data-side="back" aria-label={t('storyBack')} onClick={tap(-1)} />
        <button type="button" className="s-tap" data-side="next" aria-label={t('storyNext')} onClick={tap(1)} />
        {story.photo && text ? <div className="s-text"><Text>{text}</Text></div> : null}
      </div>
      <Line height={76} style={{ marginTop: 'var(--gap)' }}>
        <Block
          tone={action ? 'flip' : 'tint'}
          grow={3}
          pad="14px 20px"
          onPress={(press) => {
            if (action?.to === 'event') router.push('guest.event', { eventId: action.id }, press);
            else if (action) sheets.open('offer', { offerId: action.id, venueId: ring.venue.id });
            else router.push('guest.venue', { venueId: ring.venue.id }, press);
          }}
        >
          <Word align="middle" valign="middle">{action ? t(action.to === 'event' ? 'seeEvent' : 'seeOffer') : t('seeVenue')}</Word>
        </Block>
        <Block tone="tint" pad="8px 10px" onPress={() => sheets.open('report', { target: 'story', targetId: story.id })}>
          <Text kind="small" align="middle" className="k-mid">{words.buttons.report}</Text>
        </Block>
      </Line>
    </Screen>
  );
}
