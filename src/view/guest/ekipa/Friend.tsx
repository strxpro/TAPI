/** The page of a friend in the colour of that friend: where they are now, a word to them, their stories, what we have in common. */
import { useRef, type MouseEvent } from 'react';
import { data, isApiError, useQuery } from '../../api';
import type { FriendPage } from '../../api/contract';
import { LEVELS } from '../../config/business';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { counted } from '../../i18n/glossary';
import { Button, Empty, feel, Icon, IconButton, IconWord, Nazwa, Photo, PIN, pinPath, pressOf, Screen, useAct, Wait, ZnakLokalu } from '../../kit';
import { router, sheets, useScroll } from '../../shell/app';
import { useLight } from '../../shell/light';
import type { ScreenProps } from '../../shell/routes';
import { barwa, hueFor } from '../../theme';
import { CapsuleTile } from '../kapsula/Tile';
import { copy as way } from '../dojazd/copy';
import { useLook } from '../miasto/known';
import { THEME_HUE } from '../rozmowa/look';
import { Twarz, ZnakRozmowy } from '../rozmowa/parts';
import { arrival, dye, useSpot, writeTo } from './go';
import { Bar } from './Bar';
import { firstName, serverNow, Trouble } from './parts';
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
  const w = useT(way);
  const f = useFormat();
  const locale = useLocale();
  const { person, me, handle, level, places, ranking, here, lastVisit, moments, crews, capsules, talkId, since } = page;
  const title = LEVELS.find((one) => one.level === level)?.name;
  const name = firstName(person.name);
  const now = serverNow();
  const there = here && Date.parse(here.until) > now ? here : null;
  const spot = useSpot();
  const at = there ? arrival(there, spot, now) : null;
  const write = useAct(() => writeTo(person.id, talkId));
  const come = useAct(async () => {
    if (!at) return false;
    const done = await data.write('friends.comeOver', { personId: person.id, arriveAt: at }, { reason: 'crew' });
    if (done.ok) feel('poszlo');
    return done;
  }, { back: false, done: at ? t('coming', { time: f.time(at) }) : '' });
  const evening = async () => {
    const made = await sheets.ask('crew-new', {});
    if (!made) return;
    void data.write('talks.addPeople', { talkId: made.roomId, personIds: [person.id] }, { reason: 'crew' });
    router.push('guest.room', { roomId: made.roomId });
  };
  const newest = moments.at(-1);
  const openStory = (el: HTMLElement, event: MouseEvent) => { feel('rosnie'); router.push('guest.moment', { personId: person.id }, pressOf(event, el, `moment-${person.id}`)); };
  return (
    <>
      <section className="zn-hero">
        <button type="button" className="zn-hero-face" data-story={newest ? (moments.every(({ seen }) => seen) ? 'seen' : 'new') : undefined} disabled={!newest} data-press="" data-morph={newest ? `moment-${person.id}` : `person-${person.id}`} aria-label={newest ? t('storyOf', { name }) : person.name} onClick={(event) => openStory(event.currentTarget, event)}>
          {newest ? <i style={{ width: 218, height: 218 * PIN, clipPath: `path('${pinPath(218)}')` }}><u style={{ width: 200, height: 200 * PIN, clipPath: `path('${pinPath(200)}')` }} /></i> : null}
          <Twarz who={person} size={newest ? 186 : 206} />
          {newest ? <span>{t('storyNew')}</span> : null}
        </button>
        <Nazwa as="h1" max={76} lines={2}>{person.name}</Nazwa>
        <p>{[handle ? `@${handle}` : null, title ? f.pick(title) : null].filter(Boolean).join(', ')}</p>
      </section>

      {there ? (
        <section className="zn-now" {...barwa(dye(there.venue ?? 60, hue))}>
          <button type="button" data-press="" onClick={(event) => { feel('rosnie'); if (there.venue) router.push('guest.venue', { venueId: there.venue.id }, pressOf(event, event.currentTarget)); else router.select('guest.map'); }}>
            {there.venue ? <ZnakLokalu venue={there.venue} size={56} rim /> : <i className="zn-point"><Icon name="pin" size={26} weight={2.4} /></i>}
            <span><small>{t('isNow')}</small><b>{there.venue?.name ?? t('onMap')}</b><small>{t('till', { time: f.time(there.until) })}</small></span>
            <Icon name="next" size={20} weight={2.8} />
          </button>
          {me ? null : <Button act={come} icon="walk">{at ? t('comeAt', { time: f.time(at) }) : t('join')}</Button>}
          {me ? null : <Button look="quiet" icon="route" onPress={() => { feel('dotyk'); sheets.open('way', { lat: there.lat, lng: there.lng, name: there.venue?.name ?? t('onMap'), distanceM: null, person: { id: person.id, name } }); }}>{w('wayTo', { name })}</Button>}
        </section>
      ) : null}

      {me ? null : (
        <div className="zn-do">
          <Button icon="chat" act={write}>{t('write')}</Button>
          <div className="zn-three">
            <IconWord icon="calendar" onPress={() => void evening()}>{t('invite')}</IconWord>
            <IconWord icon="people" onPress={async () => { const made = await sheets.ask('talk-new', { personIds: [person.id] }); if (made) router.push('guest.talk', { talkId: made.talkId }); }}>{t('newCrew')}</IconWord>
            <IconWord icon="clock" onPress={() => router.push('guest.capsule-new', { personId: person.id })}>{t('capsule')}</IconWord>
          </div>
        </div>
      )}

      <div className="zn-facts">
        {ranking ? <button type="button" data-press="" {...barwa(dye(92, hue))} onClick={(event) => { feel('rosnie'); router.push('guest.ranking', {}, pressOf(event, event.currentTarget)); }}><b>{ranking.place}.</b><span>{t('inMonth', { count: ranking.place, of: ranking.of })}</span><small>{f.points(ranking.points)}</small></button> : null}
        {places !== null ? <div {...barwa(dye(355, hue))}><b>{places}</b><span>{t('placesKnown', { count: places })}</span><small>{t('sinceShort', { date: f.date(since, 'short') })}</small></div> : null}
      </div>

      {lastVisit && !there ? (
        <button type="button" className="zn-last" data-press="" onClick={(event) => { feel('rosnie'); router.push('guest.venue', { venueId: lastVisit.venue.id }, pressOf(event, event.currentTarget)); }}>
          <ZnakLokalu venue={lastVisit.venue} size={48} rim /><span><small>{t('lastBeen')}</small><b>{lastVisit.venue.name}</b><small>{f.day(lastVisit.date, { now })}</small></span><Icon name="next" size={20} weight={2.6} />
        </button>
      ) : null}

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
    </>
  );
}
