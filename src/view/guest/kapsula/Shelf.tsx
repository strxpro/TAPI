/** All my capsules: first what can be opened today, then what still takes things in, then what waits, then what has been opened. */
import { useQuery } from '../../api';
import type { CapsuleState } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Button, Wait } from '../../kit';
import { router } from '../../shell/app';
import { barwa } from '../../theme';
import { Trouble } from '../rozmowa/parts';
import { copy } from './copy';
import { Shell } from './Shell';
import { CapsuleTile } from './Tile';
import './kapsula.css';

const ORDER: readonly CapsuleState[] = ['ready', 'filling', 'sealed', 'opened'];
const HUE = 355;

export function Shelf() {
  const t = useT(copy);
  const all = useQuery('capsules.list');
  if (all.status === 'loading') return <Wait blocks={[1.2, 1.2, 1.2]} />;
  if (all.status === 'error') return <Trouble error={all.error} onAgain={() => void all.refetch()} />;
  const make = <Button icon="plus" onPress={(press) => router.push('guest.capsule-new', {}, press)}>{t('make')}</Button>;
  if (!all.data.length) {
    return (
      <section className="ka-none">
        <div {...barwa(92)}><Shell size={190} part={0.34} /></div>
        <h2>{t('noneTitle')}</h2>
        <p>{t('noneText')}</p>
        {make}
      </section>
    );
  }
  return (
    <>
      <p className="ka-what">{t('what')}</p>
      {ORDER.map((state) => {
        const some = all.data.filter((one) => one.state === state);
        return some.length ? <section key={state} className="ka-shelf"><h2>{t(state)}</h2>{some.map((one) => <CapsuleTile key={one.id} capsule={one} ground={HUE} />)}</section> : null;
      })}
      <div className="ka-make">{make}</div>
    </>
  );
}
