/** Made by tools/lokale.py. Never edited by hand. */
import places from './pszczyna.json';
import p0 from './pszczyna/brovar-16-2.avif';
import p1 from './pszczyna/brovar-16-3-cut.avif';
import p2 from './pszczyna/wodna-wieza-1.avif';
import p3 from './pszczyna/wodna-wieza-1-cut.avif';
import p4 from './pszczyna/u-brzeczka-piekarska-1.avif';
import p5 from './pszczyna/u-brzeczka-piekarska-2-cut.avif';
import p6 from './pszczyna/zamek-pszczyna-1.avif';
import p7 from './pszczyna/zamek-pszczyna-1-cut.avif';
import p8 from './pszczyna/delikatesy-ksiazece-2.avif';
import p9 from './pszczyna/skansen-pszczyna-1.avif';
import p10 from './pszczyna/skansen-pszczyna-4-cut.avif';
import type { ListedPlace } from '../../api/demo/seed/listed';

export default {
  // JSON knows no closed lists.
  places: places as unknown as ListedPlace[],
  files: {
    'brovar-16-2': p0,
    'brovar-16-3-cut': p1,
    'wodna-wieza-1': p2,
    'wodna-wieza-1-cut': p3,
    'u-brzeczka-piekarska-1': p4,
    'u-brzeczka-piekarska-2-cut': p5,
    'zamek-pszczyna-1': p6,
    'zamek-pszczyna-1-cut': p7,
    'delikatesy-ksiazece-2': p8,
    'skansen-pszczyna-1': p9,
    'skansen-pszczyna-4-cut': p10,
  },
};
