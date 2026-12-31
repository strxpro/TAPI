/** A town where nobody is in TAPI yet: instead of empty stories, its places, and a tap on the ones somebody waits for. */
import { memo } from 'react';
import { useMutation, useQuery, useSession } from '../../api';
import type { VenueCard } from '../../api/contract';
import { useT } from '../../i18n/core';
import { feel, Icon, Photo, Pietro, PIN, pinPath, ZnakLokalu } from '../../kit';
import { barwa } from '../../theme';
import type { City } from './data';
import { words } from './words';

const W = 92;
const INNER = 80;
const cut = (size: number) => ({ clipPath: `path('${pinPath(size)}')` });

export const Invite = memo(function Invite({ city, hue }: { city: City; hue: number }) {
  const t = useT(words);
  const signedIn = Boolean(useSession()?.me);
  const wishes = useQuery('profile.wishes', {}, { enabled: signedIn }).data;
  return (
    <Pietro hue={hue} title={t('invite')} full={false} id="invite">
      <p className="od-lead">{t('inviteText')}</p>
      <ul className="od-rings">
        {city.venues.filter(({ alcohol }) => !alcohol).map((venue) => <li key={venue.id}><Voice venue={venue} on={wishes?.some(({ venueId }) => venueId === venue.id) ?? false} /></li>)}
      </ul>
    </Pietro>
  );
});

function Voice({ venue, on }: { venue: VenueCard; on: boolean }) {
  const t = useT(words);
  const wish = useMutation('profile.wish', { reason: 'account', onSuccess: () => feel(on ? 'wybor' : 'stempel') });
  return (
    <button type="button" className="od-ring od-voice" data-press="" aria-pressed={on} aria-busy={wish.busy || undefined} data-bad={wish.error ? '' : undefined} aria-label={t(on ? 'invitedNamed' : 'inviteNamed', { name: venue.name })} {...barwa(venue)}
      onClick={() => { feel('dotyk'); if (!wish.busy) void wish.run({ kind: 'venue', value: venue.name, wanted: !on, venueId: venue.id }); }}>
      <span className="od-ring-pic" data-place="" style={{ width: W, height: W * PIN }}>
        <i style={{ ...cut(W), width: W, height: W * PIN }} />
        <span className="od-ring-in" style={{ ...cut(INNER), width: INNER, height: INNER * PIN }}><Photo photo={venue.cover} /></span>
        <span className="od-ring-who">{on ? <em className="od-voice-yes k-quick"><Icon name="check" size={20} weight={3.2} /></em> : <ZnakLokalu venue={venue} size={34} rim />}</span>
      </span>
      <b>{venue.name}</b><small>{on ? t('invited') : ' '}</small>
    </button>
  );
}
