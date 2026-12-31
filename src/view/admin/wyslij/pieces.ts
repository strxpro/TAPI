import type { StandOrder } from '../../api/contract';
import type { T } from '../../i18n/core';
import type { copy } from './copy';

/** „1 sztuka i 10 naklejek”, „30 naklejek”: what goes into the parcel. */
export const piecesOf = ({ kind, quantity, stickers }: StandOrder, t: T<(typeof copy)['pl']>): string =>
  kind === 'stickers' ? t('stickerCount', { count: quantity }) : [t('pieces', { count: quantity }), stickers ? t('stickersToo', { count: stickers }) : null].filter(Boolean).join(' ');
