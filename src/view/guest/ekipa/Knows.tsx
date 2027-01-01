/** What they know of my coming. Before: the hour they will hear. After: that hour, and the way to take it back. */
import { useFormat, useT } from '../../i18n/core';
import { Icon, TextButton } from '../../kit';
import type { Coming } from './go';
import { coming as copy } from './told';
import { words } from './words';

export function Knows({ name, coming: { at, told, never } }: { name: string; coming: Coming }) {
  const t = useT(words);
  const c = useT(copy);
  const f = useFormat();
  if (!told) return <p className="zn-knows" role="status">{t('theyWillKnow', { name, time: f.time(at) })}</p>;
  return (
    <div className="zn-knows">
      <p role="status"><Icon name="check" size={17} weight={3} />{told.at ? c('knows', { name, time: f.time(told.at) }) : c('knowsHere', { name })}</p>
      {told.at ? <TextButton disabled={never.state === 'busy'} onPress={() => void never.run()}>{never.words ?? c('never')}</TextButton> : null}
    </div>
  );
}
