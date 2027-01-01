/** One story being made: the picture, the sentence, the button under it and for how long. The preview is the guest's own screen, small. */
import { useEffect, useRef, useState } from 'react';
import { isApiError, useMutation, usePages, useQuery, useSession, type ApiError } from '../../api';
import type { BizVenue, Id, StoryAction, StoryInput } from '../../api/contract';
import { FILM, findAlcohol, LIMITS, PLANS, TEXT } from '../../config/business';
import { StoryLook, useGoal, type Goal } from '../../guest/relacje/Look';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Chips, feel, Icon, IconWord, say } from '../../kit';
import { calm } from '../../motion';
import { barwa } from '../../theme';
import { HUE } from '../dzis/Sun';
import { Denied, Input, noText, Picks, Refused, useBiz } from '../lokal/common';
import { copy } from './copy';
import { useDesk, type Desk, type Draft } from './media';
import { FilmLook, Trim } from './Trim';
import './relacje.css';

type Hours = StoryInput['hours'];
interface Link { id: Id; name: string }

export interface Story {
  desk: Desk;
  draft: Draft;
  /** Where the button may lead: only what the venue really has. */
  goals: readonly Goal[];
  goal: Goal;
  /** What there is to choose from, and what is chosen. */
  links: readonly Link[];
  link: Link | null;
  spirit: string | undefined;
  ready: boolean;
  dirty: boolean;
  busy: boolean;
  /** It went out: the button says so while the screen leaves. */
  out: boolean;
  error: ApiError | null;
  /** The id of the story that went out, `null` when it did not. */
  send(): Promise<Id | null>;
  /** Why there is nothing to write yet. */
  shut: 'plan' | 'status' | 'flag' | null;
}

export function useStory(): Story {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const { venueId, venue } = useBiz();
  const flag = useSession()?.flags.stories ?? true;
  const on = venueId !== '';
  const offers = useQuery('biz.offers.list', { venueId }, { enabled: on });
  const events = usePages('biz.events.list', { venueId, when: 'upcoming' }, { enabled: on });
  const [out, setOut] = useState(false);
  const { desk, draft } = useDesk(venueId);
  const publish = useMutation('biz.stories.publish');

  const ways: Record<'offer' | 'event', Link[]> = {
    offer: (offers.data ?? []).filter(({ status }) => status === 'live').map(({ id, title }) => ({ id, name: f.pick(title) })),
    event: (events.data?.items ?? []).filter(({ cancelled }) => !cancelled).map(({ id, title }) => ({ id, name: f.pick(title) })),
  };
  const goals: Goal[] = [...(venue?.done.menu ? ['menu' as const] : []), ...(['offer', 'event'] as const).filter((one) => ways[one].length), 'venue'];
  const goal = draft.goal && goals.includes(draft.goal) ? draft.goal : venue?.done.menu ? 'menu' : 'venue';
  const links = goal === 'offer' || goal === 'event' ? ways[goal] : [];
  const link = links.find(({ id }) => id === draft.target) ?? links[0] ?? null;
  const spirit = findAlcohol(draft.text)[0];
  const byPlan = venue && (PLANS[venue.plan].liveStories === 0 || (isApiError(publish.error, 'not_allowed') && publish.error.details.reason === 'plan'));
  const dirty = Boolean(draft.text.trim() || draft.preview || draft.film);

  // Every way out is the same: nothing is asked, because nothing is lost.
  const left = useRef({ gone: false, sent: false, dirty });
  useEffect(() => void (left.current.dirty = dirty), [dirty]);
  useEffect(() => {
    const now = left.current;
    now.gone = false;
    return () => {
      now.gone = true;
      if (now.sent) desk.forget();
      else if (now.dirty) say(t('kept'));
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desk]);

  return {
    desk, draft, goals, goal, links, link, spirit, out, dirty,
    ready: Boolean(draft.photo || draft.film || (draft.text.trim() && !draft.preview)) && draft.coming === null && !spirit,
    busy: publish.busy || draft.sending !== null,
    error: publish.error,
    shut: !venue ? null : !flag ? 'flag' : venue.status !== 'verified' ? 'status' : byPlan ? 'plan' : null,
    async send() {
      const said = draft.text.trim();
      const made = draft.film ? await desk.prepare() : null;
      if (draft.film && !made) return null;
      const action: StoryAction | null = link && (goal === 'offer' || goal === 'event') ? { to: goal, id: link.id } : goal === 'menu' ? { to: 'menu' } : null;
      const done = await publish.run({
        venueId,
        story: { photo: made?.photo ?? draft.photo, ...(made && { video: made.video }), text: { ...noText(), pl: said, ...(locale !== 'pl' && { [locale]: said }) }, hours: draft.hours, action },
      });
      if (!done.ok) {
        feel('odmowa');
        return null;
      }
      feel('oferta');
      desk.done(done.value);
      if (left.current.gone) {
        desk.forget();
        say(t('out'));
        return null;
      }
      left.current.sent = true;
      setOut(true);
      return done.value.id;
    },
  };
}

/** Nothing yet: the whole field takes a photo. With a picture or a sentence: what the guest will see, and beside it what can be done with it. */
export function StoryField({ story, venue }: { story: Story; venue: BizVenue }) {
  const t = useT(copy);
  const f = useFormat();
  const { desk, draft, goal } = story;
  const { film, preview, sending, coming } = draft;
  const video = useRef<HTMLVideoElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const goes = sending !== null;
  useEffect(() => {
    if (goes) field.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  }, [goes]);
  const taken = Boolean(preview || film);
  const text = draft.text.trim();
  const part = sending ?? coming;
  const waits = part !== null || draft.busy;
  const progress = part === null ? null : (
    <div className="r-send" role="progressbar" aria-label={t(sending === null ? 'coming' : 'sending')} aria-valuenow={Math.round(part * 100)} {...barwa(venue)}>
      <i style={{ clipPath: `inset(0 0 ${(part * 100).toFixed(1)}% 0)` }} />
      <b className="k-num">{t('percent', { n: Math.round(part * 100) })}</b>
    </div>
  );
  return (
    <>
      <div ref={field} className="r-make su-raw" data-film={film ? '' : undefined}>
        {taken || text ? (
          <>
            <StoryLook venue={venue} text={text} goal={goal} when={f.relative(new Date().toISOString())} picture={film ? <FilmLook film={film} video={video} still={goes} /> : preview ? <img src={preview} alt="" data-sending={draft.busy || undefined} /> : null}>{progress}</StoryLook>
            <div className="r-acts">
              {taken ? (
                <>
                  <IconWord icon="image" disabled={waits} onPress={() => void desk.take('library')}>{t('change')}</IconWord>
                  <IconWord icon="trash" disabled={goes} label={t(film ? 'noFilm' : 'noPhoto')} onPress={() => desk.clear()}>{t('drop')}</IconWord>
                  {film?.movie.sound ? <IconWord icon="music" on={film.sound} disabled={goes} onPress={() => desk.hush(!film.sound)}>{t(film.sound ? 'withSound' : 'noSound')}</IconWord> : null}
                </>
              ) : (
                <>
                  <IconWord icon="camera" disabled={waits} onPress={() => void desk.take('camera')}>{t('camera')}</IconWord>
                  <IconWord icon="film" disabled={waits} onPress={() => void desk.take('film')}>{t('record')}</IconWord>
                  <IconWord icon="image" disabled={waits} onPress={() => void desk.take('library')}>{t('gallery')}</IconWord>
                </>
              )}
            </div>
          </>
        ) : (
          <div className="r-empty" {...barwa(HUE.stories)}>
            <button type="button" className="r-shoot" data-press="" disabled={waits} onClick={() => { feel('dotyk'); void desk.take('camera'); }}>
              <i><Icon name="camera" size={44} weight={2.1} /></i><b>{t('camera')}</b>
            </button>
            <div>
              <button type="button" data-press="" disabled={waits} aria-label={`${t('record')}, ${t('upTo', { seconds: FILM.seconds })}`} onClick={() => { feel('dotyk'); void desk.take('film'); }}><Icon name="film" size={24} weight={2.2} /><span>{t('record')}<small>{t('upTo', { seconds: FILM.seconds })}</small></span></button>
              <button type="button" data-press="" disabled={waits} onClick={() => { feel('dotyk'); void desk.take('library'); }}><Icon name="image" size={24} weight={2.2} /><span>{t('gallery')}</span></button>
            </div>
            {progress}
          </div>
        )}
      </div>
      {film && !goes ? <Trim desk={desk} film={film} video={video} /> : null}
      <div className="r-say su-raw"><Input bare label={t('sentence')} example={t('example')} value={draft.text} max={TEXT.story} onChange={(words) => desk.change({ text: words })} /></div>
    </>
  );
}

function GoalButton({ goal, venue, on, onPress }: { goal: Goal; venue: BizVenue; on: boolean; onPress(): void }) {
  const { icon, word } = useGoal(goal, venue.kind);
  return <button type="button" role="radio" aria-checked={on} data-press="" onClick={onPress}><Icon name={icon} size={22} weight={2.2} /><span>{word}</span></button>;
}

/** What stands on the button under the story, in the words the guest reads. */
export function StoryGoals({ story, venue }: { story: Story; venue: BizVenue }) {
  const t = useT(copy);
  const { desk, goals, goal, links, link } = story;
  return (
    <>
      <div className="r-goals" role="radiogroup" aria-label={t('attach')}>
        {goals.map((one) => (
          <GoalButton key={one} goal={one} venue={venue} on={one === goal} onPress={() => {
            if (one === goal) return;
            feel('zatrzask');
            desk.change({ goal: one, target: null });
          }} />
        ))}
      </div>
      {links.length > 1 ? <Chips line label={t('which')} value={link ? [link.id] : []} onChange={(next) => { const id = next.at(-1); if (id) desk.change({ target: id }); }} options={[...links]} /> : link ? <p className="b-hint">{link.name}</p> : null}
    </>
  );
}

/** What is wrong, right under the field it is about. */
export function StoryTrouble({ story, onAgain }: { story: Story; onAgain(): void }) {
  const t = useT(copy);
  const { desk, draft } = story;
  const told = useRef<HTMLDivElement>(null);
  const trouble = draft.failed ?? draft.wrong ?? draft.denied ?? story.error;
  // Under a film the words would be behind the button that has just been pressed.
  useEffect(() => {
    if (trouble) told.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  }, [trouble]);
  return (
    <>
      {story.spirit ? <p className="b-wrong" role="alert">{t('alcohol', { word: story.spirit })}</p> : null}
      {trouble ? (
        <div ref={told} className="r-told">
          {draft.failed ? (
            <div className="b-refused k-rise" role="alert">
              <span className="k-square"><Icon name="warning" size={16} /></span>
              <div>
                <p>{t(draft.film ? 'filmLost' : 'photoLost')}</p>
                <Button size="small" look="soft" icon="refresh" onPress={() => void (draft.film ? onAgain() : desk.again())}>{t('again')}</Button>
              </div>
            </div>
          ) : null}
          {draft.wrong ? <p className="b-wrong" role="alert">{t(draft.wrong, { long: FILM.sourceSeconds, mb: FILM.sourceBytes / 1_000_000 })}</p> : null}
          <Denied picked={{ ...draft, pick: async () => null, again: async () => null, clear: () => {} }} />
          {story.error ? <Refused error={story.error} /> : null}
        </div>
      ) : null}
    </>
  );
}

export function StoryLife({ story: { desk, draft } }: { story: Story }) {
  const t = useT(copy);
  return <Picks label={t('hours')} value={String(draft.hours)} onChange={(id) => desk.change({ hours: Number(id) as Hours })} options={LIMITS.storyHours.map((n) => ({ id: String(n), name: t('hour', { hours: n }) }))} />;
}

export function StoryGo({ story, onGo }: { story: Story; onGo(): void }) {
  const t = useT(copy);
  const { sending, busy } = story.draft;
  if (sending !== null) return <Button look="soft" icon="close" onPress={() => story.desk.stop()}>{t('stop', { n: Math.round(sending * 100) })}</Button>;
  return (
    <Button icon={story.out ? 'check' : 'plus'} busy={story.busy || busy} disabled={!story.ready && !story.out} onPress={onGo}>
      {t(story.out ? 'outShort' : 'publishStory')}
    </Button>
  );
}
