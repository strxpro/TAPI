/** Made by tools/lokale.py. Never edited by hand. */
import places from './santa-teresa-gallura.json';
import p0 from './santa-teresa-gallura/da-gianni-1.avif';
import p1 from './santa-teresa-gallura/millo-1.avif';
import p2 from './santa-teresa-gallura/terrazza-di-dante-2.avif';
import p3 from './santa-teresa-gallura/terrazza-di-dante-2-cut.avif';
import p4 from './santa-teresa-gallura/il-girasole-1.avif';
import p5 from './santa-teresa-gallura/il-baretto-1.avif';
import p6 from './santa-teresa-gallura/petite-patisserie-1.avif';
import p7 from './santa-teresa-gallura/porta-dei-venti-1.avif';
import p8 from './santa-teresa-gallura/enoteca-la-bottega-1.avif';
import p9 from './santa-teresa-gallura/isola-del-gioiello-1.avif';
import p10 from './santa-teresa-gallura/torre-longonsardo-wieza.avif';
import type { ListedPlace } from '../../api/demo/seed/listed';

export default {
  // JSON knows no closed lists.
  places: places as unknown as ListedPlace[],
  files: {
    'da-gianni-1': p0,
    'millo-1': p1,
    'terrazza-di-dante-2': p2,
    'terrazza-di-dante-2-cut': p3,
    'il-girasole-1': p4,
    'il-baretto-1': p5,
    'petite-patisserie-1': p6,
    'porta-dei-venti-1': p7,
    'enoteca-la-bottega-1': p8,
    'isola-del-gioiello-1': p9,
    'torre-longonsardo-wieza': p10,
  },
};
