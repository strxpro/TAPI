/** One photo from the camera or the library, with an honest word when the phone does not allow it. Stories and capsules use it. */
import { useRef, useState } from 'react';
import { getPhoto, open } from '../../feel/bridge';
import { useT } from '../../i18n/core';
import { say } from '../../kit';
import { copy } from './copy';

export interface Shot { file: Blob; width: number; height: number }

export function useShot(onShot: (shot: Shot) => void): { busy: boolean; take(from: 'camera' | 'library'): Promise<void> } {
  const t = useT(copy);
  const [busy, setBusy] = useState(false);
  const on = useRef(false);
  return {
    busy,
    async take(from) {
      if (on.current) return;
      on.current = true;
      setBusy(true);
      try {
        const got = await getPhoto({ from });
        if (got.status === 'denied') say(t(from === 'camera' ? 'cameraOff' : 'libraryOff'), { action: t('settings'), undo: () => void open.settings() });
        if (got.status === 'photo') onShot({ file: got.file, width: got.width, height: got.height });
      } catch {
        say(t('photoBroken'), { urgent: true });
      } finally {
        on.current = false;
        setBusy(false);
      }
    },
  };
}
