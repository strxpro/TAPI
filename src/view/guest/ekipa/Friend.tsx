/** The page of a friend in the colour of that friend: the face, where they are now, a word to them. Quieter under it: what we can start, their stories, what we have in common. */
import { useRef, type MouseEvent } from 'react';
import { data, isApiError, useQuery } from '../../api';
import type { FriendPage } from '../../api/contract';
import { LEVELS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, Empty, feel, Icon, IconButton, IconWord, Nazwa, Photo, PIN, pinPath, pressOf, Screen, useAct, Wait } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa, hueFor } from '../../theme';
import { CapsuleTile } from '../kapsula/Tile';
import { useLook } from '../miasto/known';
import { THEME_HUE } from '../rozmowa/look';
import { Twarz, ZnakRozmowy } from '../rozmowa/parts';
import { writeTo } from './go';
import { Bar } from './Bar';
import { Now } from './Now';
import { cap, firstName, serverNow, Trouble } from './parts';
import { words } from './words';
import '../rozmowa/talk.css';
import './ekipa.css';

export default function Friend({ params: { personId }, entryKey, active }: ScreenProps<'guest.friend'>) {
  const t = useT(words);
  const hue = hueFor({ id: personId });
  const box = useRef<HTMLDivElement>(null);
  useScroll(entryKey, box);
  useLight(entryKey, hue);
  const page = useQuery('friends.page', { personId }, { pollMs: active ? 30_000 : false });
  const ground = useLook() === 'dark' ? 'glow' : 'full';
  const back = <IconButton icon="back" look="ink" label={t('back')} onPress={() => { feel('dotyk'); void router.back(); }} />;
  return (
    <div className="zn zn-friend" {...barwa(hue)}>
      <Screen scroll scrollRef={box} ground={ground}>
        <Bar title={page.data ? firstName(page.data.person.name) : ''} after={330} start={back} end={page.data && !page.data.me ? <IconButton icon="more" label={t('moreOf', { name: page.data.person.name })} onPress={() => { feel('dotyk'); sheets.open('crew-person', { personId }); }} /> : null} />
        {page.status === 'loading' ? <Wait blocks={[2.4, 0.6, 0.8, 1]} />
          : page.status === 'error' ? (isApiError(page.error, 'not_found') ? <Empty title={t('friendGone')} next={{ name: t('toFriends'), onPress: () => void router.back() }}>{t('friendGoneText')}</Empty> : <Trouble error={page.error} onAgain={() => void page.refetch()} />)
            : <Page page={page.data} hue={hue} />}
      </Screen>
    </div>
  );
}

function Page({ page, hue }: { page: FriendPage; hue: number }) {
  const t = useT(words);
  const f = useFormat();
  const locale = useLocale();
  const { person, me, handle, level, places, ranking, here, lastVisit, moments, crews, capsules, talkId, since } = page;
  const title = LEVELS.find((one) => one.level === level)?.name;
  const name = firstName(person.name);
  const now = serverNow();
  const there = here && Date.parse(here.until) > now ? here : null;
  const write = useAct(() => writeTo(person.id, talkId));
  const evening = async () => {
    const made = await sheets.ask('crew-new', {});
    if (!made) return;
    void data.write('talks.addPeople', { talkId: made.roomId, personIds: [person.id] }, { reason: 'crew' });
    router.push('guest.room', { roomId: made.roomId });
  };
  const newest = moments.at(-1);
  // With a place to go to, and on a short phone, the face makes room: what one came for is on the first screen.
  const short = window.innerHeight < 720;
  const face = (there ? 148 : 186) - (short ? 52 : 0);
  const openStory = (el: HTMLElement, event: MouseEvent) => { feel('rosnie'); router.push('guest.moment', { personId: person.id }, pressOf(event, el, `moment-${person.id}`)); };
  return (
    <>
      <section className="zn-hero">
        <button type="button" className="zn-hero-face" data-story={newest ? (moments.every(({ seen }) => seen) ? 'seen' : 'new') : undefined} disabled={!newest} data-press="" data-morph={newest ? `moment-${person.id}` : `person-${person.id}`} aria-label={newest ? t('storyOf', { name }) : person.name} onClick={(event) => openStory(event.currentTarget, event)}>
          {newest ? <i style={{ width: face + 32, height: (face + 32) * PIN, clipPath: `path('${pinPath(face + 32)}')` }}><u style={{ width: face + 14, height: (face + 14) * PIN, clipPath: `path('${pinPath(face + 14)}')` }} /></i> : null}
          <Twarz who={person} size={newest ? face : face + 20} />
          {newest ? <span>{t('storyNew')}</span> : null}
        </button>
        <Nazwa as="h1" max={there || short ? 56 : 76} lines={there || short ? 1 : 2}>{person.name}</Nazwa>
        {page.about ? <p className="zn-about">{page.about}</p> : null}
        <p>{[handle ? `@${handle}` : null, title ? f.pick(title) : null].filter(Boolean).join(', ')}</p>
      </section>

      {there ? <Now page person={person} here={there} ground={hue} /> : null}
      {me ? null : (
        <div className="zn-do">
          {there ? null : <Button icon="chat" act={write}>{t('write')}</Button>}
          <div className="zn-three">
            <IconWord icon="calendar" onPress={() => void evening()}>{t('eveningTogether')}</IconWord>
            <IconWord icon="people" onPress={async () => { const made = await sheets.ask('talk-new', { personIds: [person.id] }); if (made) router.push('guest.talk', { talkId: made.talkId }); }}>{t('newCrew')}</IconWord>
            <IconWord icon="clock" onPress={() => router.push('guest.capsule-new', { personId: person.id })}>{t('capsule')}</IconWord>
          </div>
        </div>
      )}

      {moments.length ? (
        <section className="zn-floor">
          <h2>{t('stories')}</h2>
          <ul className="zn-moments">{moments.map((one) => (
            <li key={one.id} {...barwa(one.theme ? THEME_HUE[one.theme] : hue)}>
              <button type="button" data-press="" aria-label={one.text ?? t('storyOf', { name })} onClick={(event) => { feel('rosnie'); router.push('guest.moment', { personId: person.id, momentId: one.id }, pressOf(event, event.currentTarget)); }}>
                <i>{one.photo ? <Photo photo={one.photo} radius={0} /> : <em>{one.text}</em>}</i>
                <small>{one.venue?.name ?? f.relative(one.at)}</small>
              </button>
            </li>
          ))}</ul>
        </section>
      ) : null}

      {capsules.length ? <section className="zn-floor"><h2>{t('ourCapsules')}</h2><div className="zn-caps">{capsules.map((one) => <CapsuleTile key={one.id} capsule={one} ground={hue} />)}</div></section> : null}

      {crews.length ? (
        <section className="zn-floor">
          <h2>{t('ourCrews')}</h2>
          <ul className="zn-panel">{crews.map((one) => <li key={one.id} className="zn-talk" {...barwa(THEME_HUE[one.theme])}><button type="button" data-press="" onClick={(event) => { feel('rosnie'); router.push('guest.talk', { talkId: one.id }, pressOf(event, event.currentTarget)); }}><ZnakRozmowy talk={{ ...one, kind: 'crew' }} size={48} /><span className="zn-row-main"><b>{one.name}</b><small>{counted(locale, one.members, 'person')}</small></span><Icon name="next" size={18} weight={2.6} /></button></li>)}</ul>
        </section>
      ) : null}
      <div className="zn-end">
        {lastVisit && !there ? <button type="button" className="zn-line" data-press="" onClick={(event) => { feel('rosnie'); router.push('guest.venue', { venueId: lastVisit.venue.id }, pressOf(event, event.currentTarget)); }}><Icon name="pin" size={22} /><span>{t('lastBeen', { venue: lastVisit.venue.name })}<small>{cap(f.day(lastVisit.date, { now }))}</small></span><Icon name="next" size={18} weight={2.6} /></button> : null}
        {ranking ? <button type="button" className="zn-line" data-press="" onClick={(event) => { feel('rosnie'); router.push('guest.ranking', {}, pressOf(event, event.currentTarget)); }}><Icon name="crown" size={22} /><span>{t('inMonth', { place: ranking.place, of: ranking.of })}<small>{f.points(ranking.points)}</small></span><Icon name="next" size={18} weight={2.6} /></button> : null}
        <p className="zn-line"><Icon name="people" size={22} /><span>{t('since', { date: f.date(since) })}{places !== null ? <small>{t('placesKnown', { count: places })}</small> : null}</span></p>
      </div>
    </>
  );
}
