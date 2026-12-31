/** Friends who say „Jestem tu” right now, place by place. A face opens the person, the place takes the map there. Nobody is ever measured or followed. */
import { useQuery, useTown } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Person, PodpisLokalu, pressOf, SheetHead, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { barwa } from '../../theme';
import { openFriend } from '../ekipa/go';
import { copy } from './copy';
import './mapa.css';

export default function People({ close }: SheetProps<'map-friends'>) {
  const t = useT(copy);
  const f = useFormat();
  const { town } = useTown();
  const here = useQuery('friends.map', { town: town.id });
  const ranking = useQuery('friends.ranking', { period: 'month' }).data?.rows ?? [];
  const mine = ranking.findIndex((row) => row.me) + 1;
  return (
    <div className="folk">
      <SheetHead title={t('friends')} sub={here.data && !here.data.length ? t('nobodyHere') : t('friendsText')} />
      {here.status === 'loading' ? <Wait rows={2} /> : null}
      {(here.data ?? []).map(({ venue, people }) => (
        <section key={venue.id} {...barwa(venue)}>
          <button type="button" className="folk-at" data-press="" aria-label={t('atVenue', { venue: venue.name })} onClick={() => (feel('klocek'), close({ venueId: venue.id }))}>
            <PodpisLokalu venue={venue} size={40} /><Icon name="pin" size={20} weight={2.2} />
          </button>
          {people.map(({ person, since }) => (
            <button key={person.id} type="button" className="folk-one" data-press="" aria-label={t('person', { name: person.name, venue: venue.name })} onClick={(event) => { feel('rosnie'); const press = pressOf(event, event.currentTarget); close(); openFriend(person.id, press); }}>
              <Person id={person.id} name={person.name} avatar={person.avatar} size={46} silent />
              <span><b>{person.name}</b><small>{t('since', { time: f.time(since) })}</small></span>
              <Icon name="next" size={19} weight={2.4} />
            </button>
          ))}
        </section>
      ))}
      {mine && ranking.length > 1 ? (
        <button type="button" className="folk-rank" data-press="" aria-label={t('rankingLabel', { place: mine, all: ranking.length })} onClick={() => (feel('dotyk'), close(), router.push('guest.ranking'))}>
          <Icon name="crown" size={24} weight={2} /><b>{t('ranking', { place: mine })}<small>{t('rankTitle')}</small></b><span>{ranking.slice(0, 3).map((row) => <Person key={row.person.id} id={row.person.id} name={row.person.name} avatar={row.person.avatar} size={32} silent />)}</span><Icon name="next" size={19} weight={2.4} />
        </button>
      ) : null}
      <Button look="soft" icon="people" onPress={() => (close(), router.select('guest.crew'))}>{t('allFriends')}</Button>
    </div>
  );
}
