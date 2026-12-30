import type { ReactNode } from 'react';
import { useT } from '../i18n/core';
import type { Tone } from '../theme/tokens';
import { Block } from './Block';
import { Button } from './Button';
import { copy } from './copy';
import { Doodle } from './Drawing';
import { Text } from './Text';
import { Word } from './Word';

export interface NextStep {
  /** One verb. */
  name: string;
  onPress(): void;
  busy?: boolean;
}
export interface StateProps {
  /** One or two words. */
  title?: string;
  /** One sentence: what happened and what now. */
  children?: ReactNode;
  /** The one next step. */
  next?: NextStep;
  /** Kept for screens that have not been rebuilt yet. */
  tone?: Tone;
  grow?: number;
  height?: number;
}

function State({ title, children, next, alert }: StateProps & { title: string; alert?: boolean }) {
  return (
    <Block tone="card" role={alert ? 'alert' : 'group'} pad="24px 18px 20px" className="k-state">
      <Doodle />
      <Word heading={2} align="middle">{title}</Word>
      {children ? <Text kind="note" align="middle" className="k-state-text">{children}</Text> : null}
      {next ? <Button size="small" icon={alert ? 'refresh' : 'arrow'} onPress={next.onPress} busy={next.busy ?? false}>{next.name}</Button> : null}
    </Block>
  );
}

/** There is nothing here yet, and this is how it starts. */
export function Empty({ title, ...rest }: StateProps) {
  const t = useT(copy);
  return <State title={title ?? t('empty')} {...rest} />;
}
/** Something failed. `next` is usually the same thing again. */
export function Problem({ title, onAgain, next, ...rest }: StateProps & { onAgain?(): void }) {
  const t = useT(copy);
  const step = next ?? (onAgain ? { name: t('again'), onPress: onAgain } : undefined);
  return <State alert title={title ?? t('problem')} {...(step && { next: step })} {...rest} />;
}
/** No network and nothing saved to show. With saved data show the data and `say()` it. */
export function Offline({ title, children, onAgain, ...rest }: StateProps & { onAgain?(): void }) {
  const t = useT(copy);
  return <State title={title ?? t('offline')} {...(onAgain && { next: { name: t('again'), onPress: onAgain } })} {...rest}>{children ?? t('offlineText')}</State>;
}
