import { useQuery } from '../../api';
import type { Id } from '../../api/contract';
import { open } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button } from '../../kit';
import { copy } from './copy';

/** The number lives in the full card of the venue, so the button asks for it when it is shown. */
export function CallButton({ venueId, name }: { venueId: Id; name: string }) {
  const t = useT(copy);
  const venue = useQuery('admin.venues.get', { venueId }, { staleMs: 300_000 });
  const phone = venue.data?.venue.phone;
  if (venue.status === 'ready' && !phone) return <p className="k-text k-small">{t('noPhone')}</p>;
  return <Button tone="yes" disabled={!phone} label={`${t('call')}: ${name}`} onPress={() => phone && void open.phone(phone)}>{t('call')}</Button>;
}
