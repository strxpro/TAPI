/** The whole document into the clipboard. */
import { copyText } from '../../feel/bridge';

/** What the bridge takes in one text; the clipboard of the web view itself takes any length. */
const BRIDGE_TEXT = 5_000;

export async function copyLong(text: string): Promise<boolean> {
  try {
    if (text.length <= BRIDGE_TEXT) await copyText(text);
    else await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyByHand(text);
  }
}

function copyByHand(text: string): boolean {
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.append(field);
  field.select();
  const done = document.execCommand('copy');
  field.remove();
  return done;
}
