/** The story as its guest will see it, and under it everything it is made of. */
import { useEffect, useRef, useState } from 'react';
import { isApiError, useMutation, usePages, useQuery, useSession, type ApiError } from '../../api';
import type { Id, Photo as PhotoData, StoryInput } from '../../api/contract';
import { FILM, findAlcohol, LIMITS, PLANS, TEXT } from '../../config/business';
import { storage } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Chips, feel, Icon, IconButton, Photo, type IconName } from '../../kit';
import { calm } from '../../motion';
import { barwa } from '../../theme';
import { HUE } from '../dzis/Sun';
import { Denied, Input, noText, Picks, Refused, useBiz } from '../lokal/common';
import { copy } from './copy';
import { useStoryMedia, type StoryMedia } from './media';
import { FilmLook, Trim } from './Trim';
import './relacje.css';

type Hours = StoryInput['hours'];
type About = 'offer' | 'event' | 'place';
interface Link { id: Id; name: string; photo: PhotoData | null }

export interface Story {
  text: string;
  write(text: string): void;
  hours: Hours;
  live(hours: Hours): void;
  about: About;
  choose(about: About): void;
  links: Record<'offer' | 'event', Link[]>;
  link: Link | null;
  point(id: Id): void;
  picked: StoryMedia;
  spirit: string | undefined;
  ready: boolean;
  dirty: boolean;
  busy: boolean;
  /** Has just gone out: the button says so for a moment. */
  out: boolean;
  error: ApiError | null;
  /** The id of the story that went out, `null` when it did not. */
  send(): Promise<Id | null>;
  forget(): void;
  /** Why there is nothing to write yet. */
  shut: 'plan' | 'status' | 'flag' | null;
}

export function useStory(): Story {
  const f = useFormat();
  const locale = useLocale();
  const { venueId, venue } = useBiz();
  const flag = useSession()?.flags.stories ?? true;
  const on = venueId !== '';
  const offers = useQuery('biz.offers.list', { venueId }, { enabled: on });
  const events = usePages('biz.events.list', { venueId, when: 'upcoming' }, { enabled: on });
  const draft = `biz.story.${venueId}`;
  const [text, setText] = useState(() => storage.get(draft) ?? '');
  const [hours, setHours] = useState<Hours>(24);
  const [about, setAbout] = useState<About>('place');
  const [target, setTarget] = useState<Id | null>(null);
  const [out, setOut] = useState(false);
  const picked = useStoryMedia();
  const publish = useMutation('biz.stories.publish');
  useEffect(() => {
    if (venueId) storage.set(draft, text || null);
  }, [draft, venueId, text]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const links = {
    offer: (offers.data ?? []).filter(({ status }) => status === 'live').map(({ id, title, photo }) => ({ id, name: f.pick(title), photo })),
    event: (events.data?.items ?? []).filter(({ cancelled }) => !cancelled).map(({ id, title, cover }) => ({ id, name: f.pick(title), photo: cover })),
  };
  const link = about === 'place' ? null : (links[about].find(({ id }) => id === target) ?? links[about][0] ?? null);
  const spirit = findAlcohol(text)[0];
  const byPlan = venue && (PLANS[venue.plan].liveStories === 0 || (isApiError(publish.error, 'not_allowed') && publish.error.details.reason === 'plan'));
  const forget = () => {
    storage.set(draft, null);
    setText('');
    picked.clear();
  };
  return {
    text, hours, about, links, link, picked, spirit, out, forget,
    write: setText,
    live: setHours,
    choose: (next) => (setAbout(next), setTarget(null)),
    point: setTarget,
    ready: Boolean(picked.photo || picked.film || (text.trim() && !picked.preview)) && picked.coming === null && !spirit,
    dirty: Boolean(text.trim() || picked.preview || picked.film),
    busy: publish.busy || picked.sending !== null,
    error: publish.error,
    shut: !venue ? null : !flag ? 'flag' : venue.status !== 'verified' ? 'status' : byPlan ? 'plan' : null,
    async send() {
      const said = text.trim();
      const made = picked.film ? await picked.prepare() : null;
      if (picked.film && !made) return null;
      const done = await publish.run({
        venueId,
        story: { photo: made?.photo ?? picked.photo, ...(made && { video: made.video }), text: { ...noText(), pl: said, ...(locale !== 'pl' && { [locale]: said }) }, hours, action: link && about !== 'place' ? { to: about, id: link.id } : null },
      });
      if (!done.ok) {
        feel('odmowa');
        return null;
      }
      feel('oferta');
      forget();
      setOut(true);
      timer.current = setTimeout(() => setOut(false), 2600);
      return done.value.id;
    },
  };
}

const KINDS: readonly { id: About; icon: IconName; word: 'deal' | 'event' | 'menuDay' }[] = [
  { id: 'offer', icon: 'tag', word: 'deal' },
  { id: 'event', icon: 'calendar', word: 'event' },
  { id: 'place', icon: 'fork', word: 'menuDay' },
];

const KIND_HUE: Record<About, number> = { offer: HUE.coupons, event: HUE.events, place: HUE.points };

/** What the guest sees: the photo with the sentence under it, or the sentence alone on the colour of the place. */
export function StoryLook({ story }: { story: Story }) {
  const t = useT(copy);
  const { venue } = useBiz();
  const { picked, link } = story;
  const { film, sending, coming } = picked;
  const video = useRef<HTMLVideoElement>(null);
  const look = useRef<HTMLDivElement>(null);
  const goes = sending !== null;
  useEffect(() => {
    if (goes) look.current?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }, [goes]);
  const said = story.text.trim();
  const taken = picked.preview || film;
  const waits = picked.busy || coming !== null || sending !== null;
  const part = sending ?? coming;
  return (
    <>
    <div ref={look} className="r-look su-raw" {...barwa(venue ?? 'biz')} data-photo={taken ? '' : undefined} data-film={film ? '' : undefined}>
      {film ? <FilmLook film={film} video={video} still={goes} /> : null}
      {part === null ? null : (
        <div className="r-send" role="progressbar" aria-label={t(sending === null ? 'coming' : 'sending')} aria-valuenow={Math.round(part * 100)}>
          <i style={{ clipPath: `inset(0 0 ${(part * 100).toFixed(1)}% 0)` }} />
          <b className="k-num">{t('percent', { n: Math.round(part * 100) })}</b>
        </div>
      )}
      {picked.preview ? <img src={picked.preview} alt="" data-sending={picked.busy || undefined} /> : null}
      <div className="r-look-top">
        {taken ? null : <IconButton look="glass" icon="camera" label={t('camera')} disabled={waits} onPress={() => void picked.take('camera')} />}
        {taken ? null : <IconButton look="glass" icon="film" label={t('record')} disabled={waits} onPress={() => void picked.take('film')} />}
        {taken && part !== null ? null : <IconButton look="glass" icon="image" label={t('gallery')} disabled={waits} onPress={() => void picked.take('library')} />}
        {taken && part === null ? <IconButton look="glass" icon="close" label={t(film ? 'noFilm' : 'noPhoto')} onPress={picked.clear} /> : null}
      </div>
      <div className="r-look-words">
        <span className="r-look-place">{venue?.name}</span>
        <Input bare label={t('sentence')} example={t('example')} value={story.text} max={TEXT.story} onChange={story.write} />
        {link ? <span className="r-look-link k-pop" key={link.id}><Icon name="arrow" size={13} weight={2.6} /><i>{link.name}</i></span> : null}
      </div>
      {said ? null : <i className="r-look-pen" aria-hidden="true"><Icon name="edit" size={20} weight={2.2} /></i>}
    </div>
    {film && !goes ? <Trim media={picked} film={film} video={video} /> : null}
    {taken || part !== null ? null : <p className="b-hint b-mid">{t('mediaHint', { seconds: FILM.seconds })}</p>}
    </>
  );
}

export function StoryKinds({ story }: { story: Story }) {
  const t = useT(copy);
  return (
    <div className="r-kinds" role="radiogroup" aria-label={t('attach')}>
      {KINDS.map(({ id, icon, word }) => {
        const first = id === 'place' ? null : story.links[id][0];
        const photo = id === story.about ? story.link?.photo : first?.photo;
        return (
          <button key={id} type="button" role="radio" aria-checked={story.about === id} data-press="" onClick={() => {
            if (story.about === id) return;
            feel('zatrzask');
            story.choose(id);
          }}>
            <span className="r-swatch" {...barwa(KIND_HUE[id])}>{photo ? <Photo photo={photo} /> : <Icon name={icon} size={22} weight={2.1} />}</span>
            <span>{t(word)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The parts under the preview that are only sometimes there: which offer, what is wrong. */
export function StoryRest({ story, onAgain }: { story: Story; onAgain(): void }) {
  const t = useT(copy);
  const { about, links, link, picked } = story;
  const many = about === 'place' ? [] : links[about];
  const told = useRef<HTMLDivElement>(null);
  const trouble = picked.failed ?? picked.wrong ?? picked.denied ?? story.error;
  // Under a film the words would be behind the button that has just been pressed.
  useEffect(() => {
    if (trouble) told.current?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  }, [trouble]);
  return (
    <>
      {about !== 'place' && !many.length ? <p className="b-hint">{t(about === 'offer' ? 'noOffers' : 'noEvents')}</p> : null}
      {many.length > 1 ? <Chips line label={t('attach')} value={link ? [link.id] : []} onChange={(next) => { const id = next.at(-1); if (id) story.point(id); }} options={many.map(({ id, name }) => ({ id, name }))} /> : null}
      {story.spirit ? <p className="b-wrong" role="alert">{t('alcohol', { word: story.spirit })}</p> : null}
      {trouble ? (
        <div ref={told} className="r-told">
          {picked.failed ? (
            <div className="b-refused k-rise" role="alert">
              <span className="k-square"><Icon name="warning" size={16} /></span>
              <div>
                <p>{t(picked.film ? 'filmLost' : 'photoLost')}</p>
                <Button size="small" look="soft" icon="refresh" onPress={() => void (picked.film ? onAgain() : picked.again())}>{t('again')}</Button>
              </div>
            </div>
          ) : null}
          {picked.wrong ? <p className="b-wrong" role="alert">{t(picked.wrong, { long: FILM.sourceSeconds, mb: FILM.sourceBytes / 1_000_000 })}</p> : null}
          <Denied picked={{ ...picked, pick: async () => null, again: async () => null }} />
          {story.error ? <Refused error={story.error} /> : null}
        </div>
      ) : null}
    </>
  );
}

export function StoryLife({ story }: { story: Story }) {
  const t = useT(copy);
  return <Picks label={t('hours')} value={String(story.hours)} onChange={(id) => story.live(Number(id) as Hours)} options={LIMITS.storyHours.map((n) => ({ id: String(n), name: t('hour', { hours: n }) }))} />;
}

export function StoryGo({ story, onGo }: { story: Story; onGo(): void }) {
  const t = useT(copy);
  const { sending } = story.picked;
  if (sending !== null) return <Button look="soft" icon="close" onPress={story.picked.stop}>{t('stop', { n: Math.round(sending * 100) })}</Button>;
  return (
    <Button icon={story.out ? 'check' : 'plus'} busy={story.busy || story.picked.busy} disabled={!story.ready && !story.out} onPress={onGo}>
      {t(story.out ? 'outShort' : 'publishStory')}
    </Button>
  );
}
