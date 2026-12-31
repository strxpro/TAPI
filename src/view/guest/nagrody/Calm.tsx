/** Nothing here yet, and that is fine: one sign in a black pin, a sentence, one step. */
import type { ReactNode } from 'react';
import { Button, Icon, PinShape, type IconName } from '../../kit';
import './nagrody.css';

export function Calm({ icon, title, children, next }: { icon: IconName; title: string; children: ReactNode; next: { name: string; icon?: IconName; onPress(): void } }) {
  return (
    <section className="calm k-rise">
      <span className="calm-pin" aria-hidden="true"><PinShape size={120} /><Icon name={icon} size={46} weight={1.7} /></span>
      <div><h2>{title}</h2><p>{children}</p></div>
      <Button {...(next.icon && { icon: next.icon })} onPress={next.onPress}>{next.name}</Button>
    </section>
  );
}
