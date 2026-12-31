/** Made by tools/lokale.py. Never edited by hand. */
import places from './cieszyn.json';
import p0 from './cieszyn/pod-merkurym-1.avif';
import p1 from './cieszyn/pod-merkurym-4-cut.avif';
import p2 from './cieszyn/czeska-po-mojemu-1.avif';
import p3 from './cieszyn/kornel-i-przyjaciele-2.avif';
import p4 from './cieszyn/kornel-i-przyjaciele-1-cut.avif';
import p5 from './cieszyn/cukiernia-bajka-cieszyn-1.avif';
import p6 from './cieszyn/cukiernia-bajka-cieszyn-1-cut.avif';
import p7 from './cieszyn/herbaciarnia-laja-1.avif';
import p8 from './cieszyn/herbaciarnia-laja-1-cut.avif';
import p9 from './cieszyn/wieza-piastowska-3.avif';
import p10 from './cieszyn/wieza-piastowska-3-cut.avif';
import type { ListedPlace } from '../../api/demo/seed/listed';

export default {
  // JSON knows no closed lists.
  places: places as unknown as ListedPlace[],
  files: {
    'pod-merkurym-1': p0,
    'pod-merkurym-4-cut': p1,
    'czeska-po-mojemu-1': p2,
    'kornel-i-przyjaciele-2': p3,
    'kornel-i-przyjaciele-1-cut': p4,
    'cukiernia-bajka-cieszyn-1': p5,
    'cukiernia-bajka-cieszyn-1-cut': p6,
    'herbaciarnia-laja-1': p7,
    'herbaciarnia-laja-1-cut': p8,
    'wieza-piastowska-3': p9,
    'wieza-piastowska-3-cut': p10,
  },
};
