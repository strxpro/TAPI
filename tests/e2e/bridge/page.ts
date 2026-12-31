/** A bare page with the bridge on `window`, so its tests do not depend on any screen of the app. */
import * as bridge from '../../../src/view/feel/bridge';
import { feel } from '../../../src/view/feel/feel';
import * as paper from '../../../src/view/feel/paper';
import * as voice from '../../../src/view/feel/voice';

Object.assign(window, { bridge, voice, feel, paper });
const root = document.getElementById('root');
if (root) {
  root.innerHTML = `
    <div id="list" style="height:100vh;overflow-y:auto">
      <div style="height:80vh"></div>
      <input id="field" style="font-size:16px">
      <a id="link" href="https://www.instagram.com/tapi">Instagram</a>
      <a id="bad" href="http://example.com">http</a>
      <div style="height:80vh"></div>
    </div>`;
}
