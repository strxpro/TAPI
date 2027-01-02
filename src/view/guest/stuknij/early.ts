/**
 * The tab is the camera, so the camera is asked for in the touch itself, before React has drawn what lies under it.
 * Loaded together with Tap.tsx, which the menu fetches while the app rests; without it the screen asks by itself.
 */
import type { ScanRequest, ScanResult } from '../../../bridge/protocol';
import { boot, camera } from '../../feel/bridge';
import { router } from '../../shell/app';

let request: (() => ScanRequest) | null = null;
let asked: Promise<ScanResult> | null = null;

let tab = router.tab;
router.subscribe(() => {
  const was = tab;
  tab = router.tab;
  if (tab !== 'guest.tap') {
    // Gone again before the screen was there to close it.
    if (asked) camera.close();
    asked = null;
    return;
  }
  // Only from another tab: a screen of this one that was closed may have been the stamp.
  if (was === tab || !request || !boot.can.camera || router.screen.name !== 'guest.tap') return;
  asked = camera.scan(request());
  // Whoever takes it over hears the error as well.
  asked.catch(() => {});
});

export function askEarly(what: () => ScanRequest): void {
  request = what;
}
/** The scan that has been asked for already, once. */
export function takeEarly(): Promise<ScanResult> | null {
  const taken = asked;
  asked = null;
  return taken;
}
