/** A town without a single place yet: said plainly, with the closest ones and two ways to change it. */
import { useMutation, useQuery, useSession } from '../../api';
import { SITE } from '../../api/contract';
import { share } from '../../feel/bridge';
import { Button, Nazwa, PodpisLokalu, useAct, Wait } from '../../kit';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { barwa } from '../../theme';
import { openVenue } from './rows';
import type { City } from './data';
import { words } from './words';

export default function Quiet({ city }: { city: City }) {
  const t = useT(words);
  const f = useFormat();
  const w = glossary[useLocale()];
  const { town } = city;
  const name = f.pick(town.name);
  const now = useQuery('towns.get', { town: town.id });
  const signedIn = Boolean(useSession()?.me);
  const wish = useMutation('profile.wish', { reason: 'save' });
  const wait = useAct(() => wish.run({ kind: 'city', value: name, wanted: true, town: town.id }), { busy: t('wishing'), done: t('wished'), back: false });
  const wished = signedIn && now.data?.wished;
  const nearest = now.data?.nearest ?? [];
  return (
    <div className="od-quiet">
      <Nazwa as="h2" max={46} lines={3}>{t('quiet', { town: name })}</Nazwa>
      <p>{t(now.status === 'ready' && !nearest.length ? 'quietAlone' : 'quietText')}</p>
      {wished ? <p className="od-wished" role="status">{t('wished')}</p> : <Button act={wait} icon="bell">{t('wish')}</Button>}
      <Button look="soft" icon="share" onPress={() => void share({ text: t('adviseText'), url: SITE }).catch(() => undefined)}>{t('advise')}</Button>
      {now.status === 'loading' ? <Wait rows={3} /> : nearest.length ? (
        <ul className="od-near">
          {nearest.map(({ venue, fromM }) => (
            <li key={venue.id}>
              <button type="button" data-press="" data-morph={`venue-${venue.id}`} {...barwa(venue)} onClick={(event) => openVenue(venue)({ point: { x: event.clientX, y: event.clientY }, rect: event.currentTarget.getBoundingClientRect(), morph: { id: `venue-${venue.id}`, rect: event.currentTarget.getBoundingClientRect() } })}>
                <PodpisLokalu venue={venue} size={48} note={[venue.town ? f.pick(venue.town.name) : w.venueKinds[venue.kind], f.distance(fromM)].join(' · ')} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
