/** Whose photograph it is and on which licence. It opens the page of the photograph, where the whole licence is. */
import type { Photo } from '../../api/contract';
import { useT } from '../../i18n/core';
import { Icon } from '../../kit';
import { copy } from './copy';

export function Credit({ photo }: { photo: Photo | null | undefined }) {
  const t = useT(copy);
  const source = photo?.source;
  if (!source?.author) return null;
  const said = [t('photoBy', { author: source.author }), source.license].filter(Boolean).join(', ');
  return source.url ? <a className="l-credit" data-press="" href={source.url} target="_blank" rel="noreferrer">{said}<Icon name="next" size={14} /></a> : <span className="l-credit">{said}</span>;
}
