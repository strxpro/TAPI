/** A friend who is somewhere in the town right now: the place as it looks, their face standing in it, and one thing to do about it. */
import { useSession } from '../../api';
import type { HereNow, Person } from '../../api/contract';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, IconButton, Photo, pressOf, useAct } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { Twarz } from '../rozmowa/parts';
import { dye, openFriend, useComing, writeTo } from './go';
import { firstName } from './parts';
import { words } from './words';

/** `page`: on the page of that person, whose face already stands above. There the card is the place. */
export function Now({ person, here, ground, page = false }: { person: Person; here: HereNow; ground: number; page?: boolean }) {
  const t = useT(words);
  const f = useFormat();
  const me = useSession()?.me;
  const { at, told, act, way } = useComing(person, here);
  const write = useAct(() => writeTo(person.id, here.talkId));
  const { venue } = here;
  const name = firstName(person.name);
  const where = venue?.name ?? t('onMap');
  const till = t('till', { time: f.time(here.until) });
  const go = told ? <Button icon="route" onPress={way}>{t('showWay')}</Button> : <Button icon="walk" act={act}>{t('goThere')}</Button>;
  return (
    <article className="zn-now" data-page={page || undefined} {...barwa(dye(venue ?? { id: person.id }, ground))}>
      <button type="button" className="zn-now-in" data-press="" aria-label={page ? `${where}, ${till}` : `${person.name}, ${where}, ${till}`}
        onClick={(event) => {
          feel('rosnie');
          if (!page) return openFriend(person.id, pressOf(event, event.currentTarget.querySelector('.zn-now-pins > :first-child') ?? event.currentTarget, `person-${person.id}`));
          if (venue) router.push('guest.venue', { venueId: venue.id }, pressOf(event, event.currentTarget));
          else router.select('guest.map');
        }}>
        <span className="zn-now-pic">{venue?.cover ? <Photo photo={venue.cover} radius={0} /> : <Icon name="map" size={64} weight={1.6} />}</span>
        <span className="zn-now-pins">
          {page ? null : <span data-morph={`person-${person.id}`}><Twarz who={person} size={88} rim /></span>}
          {told && me ? <span className="k-pop"><Twarz who={me} size={page ? 74 : 62} rim /></span> : null}
        </span>
        <span className="zn-now-say">
          <b>{page ? where : name}</b>
          <small>{page ? till : <><Icon name="pin" size={16} weight={2.6} filled />{where}, {till}</>}</small>
        </span>
      </button>
      {page ? null : <IconButton icon="chat" look="soft" label={t('writeTo', { name: person.name })} busy={write.state === 'busy'} onPress={() => void write.run()} />}
      <div className="zn-now-do">
        {page ? <div className="zn-two"><Button look="soft" icon="chat" act={write}>{t('write')}</Button>{go}</div> : go}
        <p role="status">{t(told ? 'theyKnow' : 'theyWillKnow', { name, time: f.time(told ?? at) })}</p>
      </div>
    </article>
  );
}
