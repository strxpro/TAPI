import { useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { errorWords } from '../../i18n/glossary';
import { say, Wait } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { SUSPEND } from '../kolejka/reasons';
import { Why, type Said } from '../kolejka/Why';
import { Trouble } from '../ludzie/shared';
import { Page, Title } from '../parts';
import { copy } from './copy';

/** The owner gets the reason word for word, so there is no suspending without one. */
export default function Suspend({ params: { venueId } }: ScreenProps<'admin.venue-suspend'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const query = useQuery('admin.venues.get', { venueId });
  const suspend = useMutation('admin.venues.suspend');
  const back = () => router.back();
  if (query.status === 'loading') return <Page onClose={back}><Wait blocks={[1, 1, 1, 1]} /></Page>;
  if (query.status === 'error' || !query.data) return <Page onClose={back}><Trouble error={query.error} onAgain={query.refetch} /></Page>;
  const pick = async (said: Said) => {
    const done = await suspend.run({ venueId, ...said });
    // The venue behind says it in its own headline.
    if (done.ok) back();
    else if (done.error) {
      const words = errorWords(done.error, locale, (at) => f.moment(at));
      say(`${words.title}. ${words.body}`, { urgent: true });
    }
  };
  return (
    <Page onClose={back}>
      <Title sub={t('suspendMeans')}>{t('suspendNow', { name: query.data.venue.name })}</Title>
      <div className="aq-why"><Why reasons={SUSPEND} title={t('suspend')} send={t('suspend')} busy={suspend.busy} onPick={(said) => void pick(said)} /></div>
    </Page>
  );
}
