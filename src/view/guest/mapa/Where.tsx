/** Before the phone asks where the person is: what for. The second touch is the one that asks. */
import { Button, Icon, PinShape } from '../../kit';
import { useT } from '../../i18n/core';
import type { SheetProps } from '../../shell/sheets';
import { copy } from './copy';
import './mapa.css';

export default function Where({ params, close }: SheetProps<'where'>) {
  const t = useT(copy);
  return (
    <div className="where">
      <span className="where-sign"><PinShape size={92} /><Icon name="near" size={36} weight={2} /></span>
      <h1>{t(params.off ? 'offTitle' : 'whereTitle')}</h1>
      <p>{t(params.off ? 'offText' : 'whereText')}</p>
      <div className="where-two">
        <Button look="quiet" onPress={() => close()}>{t('later')}</Button>
        <Button onPress={() => close(true)}>{t(params.off ? 'settings' : 'allow')}</Button>
      </div>
    </div>
  );
}
