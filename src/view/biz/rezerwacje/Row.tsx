/** One thing worth doing or knowing, in a white card: an icon, a sentence, a smaller one, an arrow when it leads somewhere. */
import type { ReactNode } from 'react';
import { Block, Icon, type IconName, type Press } from '../../kit';
import './rezerwacje.css';

export function Row({ icon, title, text, onPress, morph }: { icon: IconName; title: ReactNode; text?: ReactNode; onPress?: ((press: Press) => void) | undefined; morph?: string }) {
  return (
    <Block pad="13px 15px" className="k-rise" {...(onPress && { onPress })} {...(morph && { morph })}>
      <span className="rz-row">
        <span className="k-square"><Icon name={icon} size={17} /></span>
        <span><b>{title}</b>{text ? <small>{text}</small> : null}</span>
        {onPress ? <Icon name="next" size={16} weight={2} /> : null}
      </span>
    </Block>
  );
}
