import { useEffect } from 'react';
import { useMutation, useSession } from '../../api';
import { useLocale } from '../../i18n/core';

/** Notifications are written in the language of the profile: it follows the language of the app. */
export function useKeepLocale(): void {
  const me = useSession()?.me;
  const locale = useLocale();
  const { run } = useMutation('profile.update');
  // A stranger, new terms or a block: nothing to keep, and nothing worth a sheet that nobody asked for.
  const behind = Boolean(me && me.termsAccepted && !me.blocked && me.locale !== locale);
  useEffect(() => {
    if (behind) void run({ locale });
  }, [behind, locale, run]);
}
