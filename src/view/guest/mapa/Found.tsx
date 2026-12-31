/** „Odkryte”: how much of the town has come out of the ice, under the map that shows it. Touched, it opens the whole story. */
import { useT } from '../../i18n/core';
import { feel, Icon } from '../../kit';
import { barwa } from '../../theme';
import { copy } from './copy';
import type { Discovery } from './places';
import { Ring } from './Ring';

export function Found({ discovery: { quarters, places }, tall, small, onOpen }: { discovery: Discovery; tall: number; small: boolean; onOpen(): void }) {
  const t = useT(copy);
  const label = t('progressLabel', { q: quarters.seen, qs: quarters.all, p: places.seen, ps: places.all });
  return (
    <button type="button" className="found" data-press="" data-small={small || undefined} style={{ minHeight: tall }} aria-label={`${label}. ${places.seen ? '' : t('none')}`} onPointerDown={() => feel('ugiecie')} onClick={onOpen} {...barwa('shop')}>
      <span className="found-ring"><Ring value={places.all ? places.seen / places.all : 0} size={small ? 96 : 132} stroke={small ? 12 : 16}><b>{places.seen}</b><small>{t('ofAll', { all: places.all })}</small></Ring></span>
      <span className="found-say">
        <b>{t(places.seen ? 'foundTitle' : 'foundNone')}</b>
        <small>{places.seen ? t('foundBlocks', { count: quarters.seen }) : t('none')}</small>
        <em>{t('foundMore')}<Icon name="next" size={16} weight={2.8} /></em>
      </span>
    </button>
  );
}
