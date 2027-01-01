import type { CardProps } from '../../shell/cards';
import KeptCard from './Kept';

/** Plans live inside „Zapisane”: this door opens it on them. */
export default function Plans(props: CardProps) {
  return <KeptCard {...props} part="plans" />;
}
