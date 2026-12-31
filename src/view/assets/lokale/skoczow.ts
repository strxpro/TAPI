/** Made by tools/lokale.py. Never edited by hand. */
import places from './skoczow.json';
import p0 from './skoczow/zamkowa-2.avif';
import p1 from './skoczow/zamkowa-1-cut.avif';
import p2 from './skoczow/zamkowa-logo.avif';
import p3 from './skoczow/cukiernia-bajka-2.avif';
import p4 from './skoczow/kawiarnia-2-pietro-2.avif';
import p5 from './skoczow/english-pub-1.avif';
import p6 from './skoczow/english-pub-1-cut.avif';
import p7 from './skoczow/kapka-wina-skoczow-1.avif';
import p8 from './skoczow/muzeum-morcinka-dom.avif';
import p9 from './skoczow/muzeum-morcinka-2-cut.avif';
import p10 from './skoczow/teatr-elektryczny-dom.avif';
import p11 from './skoczow/truckbar-2.avif';
import type { ListedPlace } from '../../api/demo/seed/listed';

export default {
  // JSON knows no closed lists.
  places: places as unknown as ListedPlace[],
  files: {
    'zamkowa-2': p0,
    'zamkowa-1-cut': p1,
    'zamkowa-logo': p2,
    'cukiernia-bajka-2': p3,
    'kawiarnia-2-pietro-2': p4,
    'english-pub-1': p5,
    'english-pub-1-cut': p6,
    'kapka-wina-skoczow-1': p7,
    'muzeum-morcinka-dom': p8,
    'muzeum-morcinka-2-cut': p9,
    'teatr-elektryczny-dom': p10,
    'truckbar-2': p11,
  },
};
