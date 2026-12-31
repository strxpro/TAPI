/** Made by tools/lokale.py. Never edited by hand. */
import places from './skoczow.json';
import p0 from './skoczow/zamkowa-2.avif';
import p1 from './skoczow/zamkowa-1-cut.avif';
import p2 from './skoczow/zamkowa-1.avif';
import p3 from './skoczow/zamkowa-3.avif';
import p4 from './skoczow/zamkowa-4.avif';
import p5 from './skoczow/zamkowa-5.avif';
import p6 from './skoczow/zamkowa-6.avif';
import p7 from './skoczow/zamkowa-7.avif';
import p8 from './skoczow/zamkowa-logo.avif';
import p9 from './skoczow/cukiernia-bajka-2.avif';
import p10 from './skoczow/kawiarnia-2-pietro-2.avif';
import p11 from './skoczow/english-pub-1.avif';
import p12 from './skoczow/english-pub-1-cut.avif';
import p13 from './skoczow/kapka-wina-skoczow-1.avif';
import p14 from './skoczow/muzeum-morcinka-2.avif';
import p15 from './skoczow/muzeum-morcinka-2-cut.avif';
import p16 from './skoczow/teatr-elektryczny-1.avif';
import p17 from './skoczow/truckbar-2.avif';
import type { ListedPlace } from '../../api/demo/seed/listed';

export default {
  // JSON knows no closed lists.
  places: places as unknown as ListedPlace[],
  files: {
    'zamkowa-2': p0,
    'zamkowa-1-cut': p1,
    'zamkowa-1': p2,
    'zamkowa-3': p3,
    'zamkowa-4': p4,
    'zamkowa-5': p5,
    'zamkowa-6': p6,
    'zamkowa-7': p7,
    'zamkowa-logo': p8,
    'cukiernia-bajka-2': p9,
    'kawiarnia-2-pietro-2': p10,
    'english-pub-1': p11,
    'english-pub-1-cut': p12,
    'kapka-wina-skoczow-1': p13,
    'muzeum-morcinka-2': p14,
    'muzeum-morcinka-2-cut': p15,
    'teatr-elektryczny-1': p16,
    'truckbar-2': p17,
  },
};
