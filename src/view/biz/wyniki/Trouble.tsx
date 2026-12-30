import { data, isApiError, useProblem } from '../../api';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { Empty, Offline, Problem } from '../../kit';
import { router } from '../../shell/app';
import { copy } from './copy';

/** For a place the staff can reach but only the owner may use. */
export function OwnerOnly({ height }: { height?: number }) {
  const t = useT(copy);
  const words = glossary[useLocale()];
  return <Empty title={t('ownerOnly')} next={{ name: words.buttons.back, onPress: () => router.back() }} {...(height !== undefined && { height })}>{t('ownerOnlyText')}</Empty>;
}

/** What a business screen shows when its data did not come: no network, not for this role, or broken. */
export function Trouble({ error, onAgain, height }: { error: unknown; onAgain(): void; height?: number }) {
  const words = glossary[useLocale()];
  const problem = useProblem(error, data.serverNow());
  const size = height === undefined ? {} : { height };
  if (isApiError(error, 'offline')) return <Offline onAgain={onAgain} {...size} />;
  if (isApiError(error, 'not_allowed') && error.details.reason === 'role') {
    return <OwnerOnly {...size} />;
  }
  return <Problem title={problem?.title ?? ''} {...(problem?.retry === false ? { next: { name: words.buttons.back, onPress: () => router.back() } } : { onAgain })} {...size}>{problem?.body}</Problem>;
}
