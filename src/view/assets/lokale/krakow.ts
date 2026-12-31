/** Made by tools/lokale.py. Never edited by hand. */
import places from './krakow.json';
import p0 from './krakow/cukiernia-cichowscy-1.avif';
import p1 from './krakow/karma-1.avif';
import p2 from './krakow/hamsa-dom.avif';
import p3 from './krakow/emalia-zablocie-1.avif';
import p4 from './krakow/harris-piano-jazz-bar-2.avif';
import p5 from './krakow/alchemia-1.avif';
import p6 from './krakow/lokator-1.avif';
import p7 from './krakow/mocak-gmach.avif';
import p8 from './krakow/kino-pod-baranami-brama.avif';
import type { ListedPlace } from '../../api/demo/seed/listed';

export default {
  // JSON knows no closed lists.
  places: places as unknown as ListedPlace[],
  files: {
    'cukiernia-cichowscy-1': p0,
    'karma-1': p1,
    'hamsa-dom': p2,
    'emalia-zablocie-1': p3,
    'harris-piano-jazz-bar-2': p4,
    'alchemia-1': p5,
    'lokator-1': p6,
    'mocak-gmach': p7,
    'kino-pod-baranami-brama': p8,
  },
};
