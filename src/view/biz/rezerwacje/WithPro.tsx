/** A venue without tables yet: what a day with them looks like, said to be an example, and the one step that leads there. */
import { SITE } from '../../api/contract';
import { share } from '../../feel/bridge';
import { useLocale, useT } from '../../i18n/core';
import { Button, feel } from '../../kit';
import { router } from '../../shell/app';
import { Big, Dots, type DotCol } from '../dzis/Sun';
import { copy } from './copy';

const FRIDAY: readonly [hour: number, people: number, waits?: number][] = [[16, 2], [17, 5], [18, 8, 2], [19, 9], [20, 4, 3], [21, 2]];
const GUESTS = FRIDAY.reduce((sum, [, people]) => sum + people, 0);

export function WithPro({ owner, venue }: { owner: boolean; venue: string }) {
  const t = useT(copy);
  const locale = useLocale();
  const ask = async () => {
    const sent = await share({ text: t('askOwnerText', { venue }), url: `${SITE}/${locale}/dla-lokali` }).catch(() => null);
    if (sent?.shared) feel('zgoda');
  };
  const cols = FRIDAY.map(([hour, value, waits = 0]): DotCol => ({ id: String(hour), name: String(hour), value, waits, label: String(hour) }));
  return (
    <div className="rz-pro">
      <h2>{t('proTitle')}</h2>
      <p>{t('proText')}</p>
      <div className="su-card rz-example" role="img" aria-label={t('example')}>
        <small>{t('example')}</small>
        <div inert>
          <Big value={GUESTS} unit={t('guests', { count: GUESTS })} share={0.4} />
          <Dots label="" cols={cols} value={null} onSelect={() => {}} rows={4} />
        </div>
      </div>
      {owner ? <Button arrow onPress={() => router.push('biz.plan')}>{t('plans')}</Button> : <Button icon="share" onPress={() => void ask()}>{t('askOwner')}</Button>}
    </div>
  );
}
