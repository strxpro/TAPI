/** Friends who say „Jestem tu” right now, and where. A touch takes the map there. Nobody is ever measured or followed. */
import { useQuery } from '../../api';
import { useFormat, useT } from '../../i18n/core';
import { Button, feel, Icon, Person, SheetHead } from '../../kit';
import { router } from '../../shell/app';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './mapa.css';

export default function People({ close }: SheetProps<'map-friends'>) {
  const t = useT(copy);
  const f = useFormat();
  const here = useQuery('friends.here').data?.friends ?? [];
  return (
    <div className="folk">
      <SheetHead title={t('friends')} sub={t('friendsText')} />
      {here.map((one) => (
        <button key={one.person.id} type="button" data-press="" onClick={() => (feel('klocek'), close({ venueId: one.venue?.id ?? null, lat: one.lat, lng: one.lng }))}>
          <Person id={one.person.id} name={one.person.name} avatar={one.person.avatar} size={48} silent />
          <span><b>{one.person.name}</b><small>{one.venue?.name ?? t('onMap')} · {t('since', { time: f.time(one.since) })}</small></span>
          <Icon name="pin" size={20} weight={1.9} />
        </button>
      ))}
      <Button look="quiet" icon="people" onPress={() => (close(), router.select('guest.crew'))}>{t('allFriends')}</Button>
    </div>
  );
}
