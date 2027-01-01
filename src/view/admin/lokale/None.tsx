import { useT } from '../../i18n/core';
import { Button } from '../../kit';
import { copy } from './copy';

/** Nothing fits: what is picked now, and the way back to all of them. */
export function None({ picked, onAll }: { picked: readonly (string | false | null | undefined)[]; onAll(): void }) {
  const t = useT(copy);
  return <div className="lo-none" role="status"><h2>{t('noneTitle')}</h2><p>{picked.filter(Boolean).join(', ')}</p><Button onPress={onAll}>{t('all')}</Button></div>;
}
