import { useMutation, useQuery } from '../../api';
import { useFormat, useLocale, useT } from '../../i18n/core';
import { errorWords } from '../../i18n/glossary';
import { Block, say, Screen, Text, Wait, Word } from '../../kit';
import { router } from '../../shell/app';
import type { ScreenProps } from '../../shell/routes';
import { SUSPEND } from '../kolejka/reasons';
import { Why, type Said } from '../kolejka/Why';
import { Trouble } from '../ludzie/shared';
import { copy } from './copy';

/** The owner gets the reason word for word, so there is no suspending without one. */
export default function Suspend({ params: { venueId } }: ScreenProps<'admin.venue-suspend'>) {
  const t = useT(copy);
  const f = useFormat();
  const locale = useLocale();
  const query = useQuery('admin.venues.get', { venueId });
  const suspend = useMutation('admin.venues.suspend');
  const back = () => router.back();
  if (query.status === 'loading') return <Screen><Wait blocks={[1, 1, 1, 1, 0.5]} /></Screen>;
  if (query.status === 'error' || !query.data) return <Screen onClose={back}><Trouble error={query.error} onAgain={query.refetch} /></Screen>;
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
    <Screen nav={false}>
      <Block tone="block" height={window.innerHeight < 700 ? 152 : 206} pad="18px 24px 16px" morph={`suspend-${venueId}`}>
        <Word heading={1} valign="middle" style={{ marginBottom: 8 }}>{t('suspendNow', { name: query.data.venue.name })}</Word>
        <Text kind="small">{t('suspendMeans')}</Text>
      </Block>
      <div className="aq-room"><Why reasons={SUSPEND} tone="no" title={t('suspend')} send={t('suspend')} busy={suspend.busy} onPick={(said) => void pick(said)} onBack={back} /></div>
    </Screen>
  );
}
