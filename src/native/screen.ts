import * as Brightness from 'expo-brightness';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { PLATFORM } from './phone';

const TAG = 'tapi-code';
let wanted = { awake: false, bright: false };
let active = true;

let awake = false;
/** Brightness to go back to. `null` = we did not touch it. */
let before: number | null = null;

async function apply(): Promise<void> {
  const next = { awake: active && wanted.awake, bright: active && wanted.bright };
  if (next.awake !== awake) {
    awake = next.awake;
    await (awake ? activateKeepAwakeAsync(TAG) : deactivateKeepAwake(TAG));
  }
  if (next.bright && before === null) {
    before = await Brightness.getBrightnessAsync();
    await Brightness.setBrightnessAsync(1);
  } else if (!next.bright && before !== null) {
    const value = before;
    before = null;
    // Android sets it for this window only and can simply let go. The iPhone changes the whole screen.
    await (PLATFORM === 'android' ? Brightness.restoreSystemBrightnessAsync() : Brightness.setBrightnessAsync(value));
  }
}

// One change at a time, otherwise a quick on-off would remember full brightness as the old one.
let queue = Promise.resolve();
const run = () => (queue = queue.then(apply).catch(() => {}));

export function holdScreen(change: { awake?: boolean; bright?: boolean }): Promise<void> {
  wanted = { ...wanted, ...change };
  return run();
}

/** Nobody gets a glaring phone in the pocket: everything is undone in the background and comes back. */
export function screenActive(value: boolean): void {
  active = value;
  void run();
}
