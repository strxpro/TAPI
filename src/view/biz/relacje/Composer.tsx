/** The story as its guest will see it, and beside it everything it is made of. On the tab it is small, on its own screen big. */
import { useEffect, useRef, useState } from 'react';
import { isApiError, useMutation, usePages, useQuery, useSession, type ApiError } from '../../api';
import type { Id, Photo as PhotoData, StoryInput } from '../../api/contract';
import { findAlcohol, LIMITS, PLANS, TEXT } from '../../config/business';
import { storage } from '../../feel/bridge';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { Button, Chips, feel, Icon, IconButton, Photo, toneFor, type IconName } from '../../kit';
import { router } from '../../shell/app';
import { Denied, Input, noText, Picks, Refused, useBiz, usePhoto, useWords, type Picked } from '../lokal/common';
import { copy } from './copy';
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
  picked: Picked;
  spirit: string | undefined;
  ready: boolean;
  dirty: boolean;
  busy: boolean;
  /** Has just gone out: the button says so for a moment. */
  out: boolean;
  error: ApiError | null;
  send(): Promise<boolean>;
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
  const picked = usePhoto('story');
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
    ready: Boolean(picked.photo || (text.trim() && !picked.preview)) && !spirit,
    dirty: Boolean(text.trim() || picked.preview),
    busy: publish.busy,
    error: publish.error,
    shut: !venue ? null : !flag ? 'flag' : venue.status !== 'verified' ? 'status' : byPlan ? 'plan' : null,
    async send() {
      const said = text.trim();
      const done = await publish.run({
        venueId,
        story: { photo: picked.photo, text: { ...noText(), pl: said, ...(locale !== 'pl' && { [locale]: said }) }, hours, action: link && about !== 'place' ? { to: about, id: link.id } : null },
      });
      if (!done.ok) {
        feel('odmowa');
        return false;
      }
      feel('oferta');
      forget();
      setOut(true);
      timer.current = setTimeout(() => setOut(false), 2600);
      return true;
    },
  };
}

const KINDS: readonly { id: About; icon: IconName; word: 'deal' | 'event' | 'menuDay' }[] = [
  { id: 'offer', icon: 'tag', word: 'deal' },
  { id: 'event', icon: 'calendar', word: 'event' },
  { id: 'place', icon: 'fork', word: 'menuDay' },
];

/** What the guest sees: the photo with the sentence on it, or the sentence alone on the colour of the place. */
export function StoryLook({ story, big = false }: { story: Story; big?: boolean }) {
  const t = useT(copy);
  const { venueId, venue } = useBiz();
  const { picked, link } = story;
  const said = story.text.trim();
  const words = said || t('sentenceHere');
  return (
    <div className="r-look" data-big={big || undefined} data-tone={toneFor(venueId)} data-photo={picked.preview ? '' : undefined}>
      {picked.preview ? <img src={picked.preview} alt="" data-sending={picked.busy || undefined} /> : null}
      <div className="r-look-top">
        {story.shut ? <span /> : (
          <>
            <IconButton size={36} look="glass" icon="camera" label={t('camera')} disabled={picked.busy} onPress={() => void picked.pick('camera')} />
            <IconButton size={36} look="glass" icon="image" label={t('gallery')} disabled={picked.busy} onPress={() => void picked.pick('library')} />
            {picked.preview ? <IconButton size={36} look="glass" icon="close" label={t('noPhoto')} onPress={picked.clear} /> : null}
          </>
        )}
      </div>
      <div className="r-look-words" data-empty={said ? undefined : ''}>
        <span className="r-look-place">{[venue?.name, venue?.district].filter(Boolean).join(' · ')}</span>
        {said || !picked.preview ? <p key={said ? 'said' : 'none'}>{words}</p> : null}
        {link ? <span className="r-look-link k-pop" key={link.id}><Icon name="arrow" size={11} weight={2.4} /><i>{link.name}</i></span> : null}
      </div>
    </div>
  );
}

export function StoryKinds({ story, row = false }: { story: Story; row?: boolean }) {
  const t = useT(copy);
  return (
    <div className="r-kinds" data-row={row || undefined} role="radiogroup" aria-label={t('attach')}>
      {KINDS.map(({ id, icon, word }) => {
        const first = id === 'place' ? null : story.links[id][0];
        const photo = id === story.about ? story.link?.photo : first?.photo;
        return (
          <button key={id} type="button" role="radio" aria-checked={story.about === id} data-press="" onClick={() => {
            if (story.about === id) return;
            feel('zatrzask');
            story.choose(id);
          }}>
            <span className="r-swatch" data-kind={id}>{photo ? <Photo photo={photo} /> : <Icon name={icon} size={14} />}</span>
            <span>{t(word)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The parts under the preview that are only sometimes there: which offer, what is wrong. */
export function StoryRest({ story }: { story: Story }) {
  const t = useT(copy);
  const { about, links, link, picked } = story;
  const many = about === 'place' ? [] : links[about];
  return (
    <>
      {about !== 'place' && !many.length ? <p className="b-hint">{t(about === 'offer' ? 'noOffers' : 'noEvents')}</p> : null}
      {many.length > 1 ? <Chips line label={t('attach')} value={link ? [link.id] : []} onChange={(next) => { const id = next.at(-1); if (id) story.point(id); }} options={many.map(({ id, name }) => ({ id, name }))} /> : null}
      {story.spirit ? <p className="b-wrong" role="alert">{t('alcohol', { word: story.spirit })}</p> : null}
      {picked.failed ? (
        <div className="b-refused k-rise" role="alert">
          <span className="k-square"><Icon name="warning" size={16} /></span>
          <div>
            <p>{t('photoLost')}</p>
            <Button size="small" look="soft" icon="refresh" onPress={() => void picked.again()}>{t('again')}</Button>
          </div>
        </div>
      ) : null}
      <Denied picked={picked} />
      {story.error ? <Refused error={story.error} /> : null}
    </>
  );
}

export function StoryLife({ story }: { story: Story }) {
  const t = useT(copy);
  return <Picks label={t('hours')} value={String(story.hours)} onChange={(id) => story.live(Number(id) as Hours)} options={LIMITS.storyHours.map((n) => ({ id: String(n), name: t('hour', { hours: n }) }))} />;
}

export function StoryGo({ story, onDone }: { story: Story; onDone?(): void }) {
  const t = useT(copy);
  const go = async () => {
    if (story.busy || story.out) return;
    if (await story.send()) onDone?.();
  };
  return (
    <Button icon={story.out ? 'check' : 'plus'} busy={story.busy || story.picked.busy} disabled={!story.ready && !story.out} onPress={() => void go()}>
      {t(story.out ? 'outShort' : 'publishStory')}
    </Button>
  );
}

/** For the tab "Oferty i relacje": the preview on the left, the parts beside it. */
export function Composer() {
  const t = useT(copy);
  const w = useWords();
  const story = useStory();
  const { owner } = useBiz();
  return (
    <section className="r-maker" aria-label={t('story')}>
      <div className="r-maker-in">
        <StoryLook story={story} />
        <div className="r-maker-side">
          {story.shut ? (
            <div className="r-shut">
              <h2>{t(story.shut === 'plan' ? 'planTitle' : 'story')}</h2>
              <p>{story.shut === 'flag' ? w.errors.not_allowed.off.title : story.shut === 'status' ? t('state') : owner ? t('planShort') : t('planStaff')}</p>
              {story.shut === 'plan' && owner ? <Button size="small" onPress={() => router.push('biz.plan')}>{t('plans')}</Button> : null}
            </div>
          ) : (
            <>
              <StoryKinds story={story} />
              <Input bare label={t('sentence')} example={t('example')} value={story.text} max={TEXT.story} onChange={story.write} />
              <StoryLife story={story} />
              <StoryGo story={story} />
            </>
          )}
        </div>
      </div>
      {story.shut ? null : <StoryRest story={story} />}
    </section>
  );
}
