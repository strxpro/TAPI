/** Nothing here yet, and that is fine: one sign in a soft circle, a sentence, one step. */
import type { ReactNode } from 'react';
import { Button, Icon, type IconName } from '../../kit';
import './nagrody.css';

export function Calm({ icon, title, children, next }: { icon: IconName; title: string; children: ReactNode; next: { name: string; icon?: IconName; onPress(): void } }) {
  return (
    <section className="pts-card pts-out calm k-rise">
      <i><Icon name={icon} size={30} weight={1.6} /></i>
      <div><h2>{title}</h2><p>{children}</p></div>
      <Button {...(next.icon && { icon: next.icon })} onPress={next.onPress}>{next.name}</Button>
    </section>
  );
}
