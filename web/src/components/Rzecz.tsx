import Image from 'next/image';
import { rzecz, type RzeczId } from '@/lib/rzeczy';

/** One thing cut out of a photograph. It never carries a meaning of its own, so it has no name for a reader. */
export function Rzecz({ id, sizes, first = false, className }: { id: RzeczId; sizes: string; first?: boolean; className?: string }) {
  const image = rzecz(id);
  return image && <Image className={className} src={image} alt="" sizes={sizes} {...(first && { loading: 'eager' as const, fetchPriority: 'high' as const })} />;
}
