import { open } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { Button } from '../../kit';
import { copy } from './copy';

/** Calls the number that stands on the venue's own page. */
export function CallButton({ phone, name }: { phone: string | null; name: string }) {
  const t = useT(copy);
  if (!phone) return <p className="k-text k-small">{t('noPhone')}</p>;
  return <Button look="ink" icon="phone" label={`${t('call')}: ${name}`} onPress={() => void open.phone(phone)}>{t('call')}</Button>;
}
