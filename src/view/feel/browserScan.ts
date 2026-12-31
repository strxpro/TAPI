/** The QR scanner of the browser version: the same camera screen as `src/native/Scanner.tsx`, in the DOM. */
import { decodeQR } from 'qr/decode.js';
import { COPY } from '../../bridge/copy';
import type { Step } from '../../bridge/pattern';
import type { Locale, ScanRequest, ScanResult } from '../../bridge/protocol';

/** Longest side given to the decoder. Enough for a code held at arm's length, cheap for an old phone. */
const EDGE = 720;
const PAUSE = 90;
const WRONG = 2200;

/** How long the window hugs a read code before the scanner leaves. */
const HOLD = 420;
/** The papers of the city: the trail of the ball and the rings that run out of a read code. */
const TRAIL = ['#FF6F43', '#FF9CC9', '#AB9BFF', '#5CC3F8', '#4FD795'];

/* The camera fills the phone. Round the window lies coloured glass: the shadow of the window, so both move as one thing. */
const STYLE = `
.tp-scan{position:fixed;inset:0;z-index:2147483000;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;background:#10241F;color:#10241F;opacity:0;transition:opacity .18s ease-out;font:560 17px/1.3 "TAPI Sans",system-ui,sans-serif}
.tp-scan.on{opacity:1}
.tp-scan.none{background:var(--tp-paper)}
.tp-scan video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tp-scan header,.tp-scan footer{position:relative;display:flex;gap:10px;padding:16px;transition:opacity .16s ease-out}
.tp-scan header{padding-top:calc(var(--safe-top,0px) + 10px);align-items:flex-start;justify-content:space-between}
.tp-scan footer{padding-bottom:calc(var(--safe-bottom,0px) + 18px);justify-content:center}
.tp-scan header div{max-width:300px;padding:15px 20px 17px;border-radius:28px;background:#fff}
.tp-scan.none header div{background:none;padding:6px 4px}
.tp-scan h2{margin:0;font-size:30px;line-height:1;font-weight:900;letter-spacing:-.03em;text-wrap:balance}
.tp-scan p{margin:5px 0 0}
.tp-scan button{appearance:none;border:0;color:#10241F;font:800 17px/1 "TAPI Sans",system-ui,sans-serif;background:#fff;min-height:56px;padding:0 24px;border-radius:28px;transition:transform .12s ease-out;-webkit-tap-highlight-color:transparent}
.tp-scan button:active{transform:scale(.96)}
.tp-scan button[aria-pressed=true]{background:#10241F;color:#fff}
.tp-scan header button{flex:0 0 52px;padding:0;min-height:52px;border-radius:26px;font-size:0;background:linear-gradient(#fff,#fff) center/20px 3px no-repeat,linear-gradient(#fff,#fff) center/3px 20px no-repeat #10241F;rotate:45deg}
.tp-scan section{position:absolute;left:50%;top:52%;width:min(320px,100vw - 80px,40vh);aspect-ratio:1;margin:0;translate:-50% -50%;transition:transform .34s cubic-bezier(.2,1.5,.4,1)}
.tp-scan section::before{content:"";position:absolute;inset:0;border-radius:22%;box-shadow:0 0 0 200vmax var(--tp-paper);opacity:.3;transition:opacity .2s}
.tp-scan svg{position:absolute;inset:-8%;width:116%;height:116%;overflow:visible;fill:none;stroke-linecap:round}
.tp-scan svg .c{stroke:#fff;stroke-width:9}
.tp-scan svg .r{stroke-width:9;opacity:0}
.tp-scan svg .t{stroke-width:9;stroke-dasharray:var(--l) 100;stroke-dashoffset:var(--o)}
.tp-scan.got header,.tp-scan.got footer{opacity:0}
.tp-scan.got svg .t{opacity:0}
.tp-scan [hidden]{display:none}
@media (prefers-reduced-motion:no-preference){.tp-scan svg .t{animation:tp-run 2.8s linear infinite}.tp-scan svg .c{animation:tp-breath 1.4s ease-in-out infinite alternate;transform-origin:50% 50%}.tp-scan section.no{animation:tp-no .35s ease-out}.tp-scan.got svg .r{animation:tp-ring .5s cubic-bezier(.2,.7,.3,1) calc(var(--n) * 45ms) both;transform-origin:50% 50%}}
@media (prefers-reduced-motion:reduce){.tp-scan svg .t{display:none}.tp-scan section{transition:none}}
@keyframes tp-run{from{stroke-dashoffset:var(--o)}to{stroke-dashoffset:calc(var(--o) - 100)}}
@keyframes tp-breath{to{transform:scale(1.03)}}
@keyframes tp-ring{0%{transform:scale(1);opacity:1}70%{opacity:1}to{transform:scale(calc(1.5 + var(--n) * .42));opacity:0}}
@keyframes tp-no{25%{translate:calc(-50% + 14px) -50%}50%{translate:calc(-50% - 10px) -50%}75%{translate:calc(-50% + 5px) -50%}}
`;
/** The way round the window, corners of 22 %, and the four corners alone. */
const EDGE_PATH = '<rect x="8" y="8" width="184" height="184" rx="44" pathLength="100"';
const marks = (): string => [
  ...TRAIL.map((colour, n) => `${EDGE_PATH} class="r" stroke="${colour}" style="--n:${n}"/>`),
  '<path class="c" d="M8 70V52A44 44 0 0 1 52 8H70M130 8h18a44 44 0 0 1 44 44v18M192 130v18a44 44 0 0 1-44 44h-18M70 192H52A44 44 0 0 1 8 148v-18"/>',
  // The ball of the welcome runs round the window; behind it every paper of the city leaves its trace.
  ...[0, 50].flatMap((from) => [
    ...[...TRAIL].reverse().map((colour, n) => `${EDGE_PATH} class="t" stroke="${colour}" style="--l:3;--o:${-(from + n * 3.4)}"/>`),
    `${EDGE_PATH} class="t" stroke="#10241F" style="--l:.01;--o:${-(from + TRAIL.length * 3.4 + 1.4)};stroke-width:19"/>`,
  ]),
].join('');

let cancel: (() => void) | undefined;
export const closeScan = (): void => cancel?.();

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
};

export function scan(request: ScanRequest, locale: Locale, feel: (steps: Step[]) => void): Promise<ScanResult> {
  cancel?.();
  const text = COPY[locale];
  const root = make('div');
  root.className = 'tp-scan';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', request.title ?? text.scanTitle);
  root.style.setProperty('--tp-paper', request.accent ?? '#FFCB1F');

  const style = make('style', STYLE);
  const video = make('video');
  video.muted = true;
  video.playsInline = true;
  const hole = make('section');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  svg.innerHTML = marks();
  hole.append(svg);

  const header = make('header');
  const titles = make('div');
  const title = make('h2', request.title ?? text.scanTitle);
  const hint = make('p', request.hint ?? text.scanHint);
  hint.setAttribute('aria-live', 'polite');
  titles.append(title, hint);
  const close = make('button', text.close);
  close.type = 'button';
  close.setAttribute('aria-label', text.close);
  header.append(titles, close);

  const footer = make('footer');
  const torch = make('button', text.torch);
  torch.type = 'button';
  torch.hidden = true;
  const manual = make('button', text.typeCode);
  manual.type = 'button';
  manual.hidden = request.manual === false;
  footer.append(torch, manual);
  root.append(style, video, hole, header, footer);

  return new Promise((resolve) => {
    const focusBefore = document.activeElement;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wrongTimer: ReturnType<typeof setTimeout> | undefined;
    let refused = { text: '', at: 0 };
    let over = false;

    const finish = (result: ScanResult, wait = 0) => {
      if (over) return;
      over = true;
      cancel = undefined;
      clearTimeout(timer);
      clearTimeout(wrongTimer);
      stream?.getTracks().forEach((track) => track.stop());
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => root.classList.remove('on'), wait);
      setTimeout(() => root.remove(), wait + 200);
      if (focusBefore instanceof HTMLElement) focusBefore.focus({ preventScroll: true });
      resolve(result);
    };
    cancel = () => finish({ status: 'cancelled' });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      cancel?.();
    };
    document.addEventListener('keydown', onKey, true);
    close.onclick = () => cancel?.();
    manual.onclick = () => finish({ status: 'manual' });

    /** The window jumps onto the code, wherever on the screen it is. */
    const hug = (points: readonly { x: number; y: number }[], scale: number) => {
      const box = hole.getBoundingClientRect();
      const cover = Math.max(innerWidth / video.videoWidth, innerHeight / video.videoHeight);
      const at = (value: number, size: number, screen: number) => (value / scale) * cover + (screen - size * cover) / 2;
      const xs = points.map(({ x }) => at(x, video.videoWidth, innerWidth));
      const ys = points.map(({ y }) => at(y, video.videoHeight, innerHeight));
      const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      // The points are the middles of the three eyes: the code itself is a third wider.
      const size = Math.min(1.1, Math.max(0.3, (Math.max(right - left, bottom - top) * 1.62) / box.width));
      hole.style.transform = `translate(${(left + right) / 2 - box.left - box.width / 2}px, ${(top + bottom) / 2 - box.top - box.height / 2}px) scale(${size})`;
    };
    const found = (code: string, points: readonly { x: number; y: number }[], scale: number) => {
      const { accept } = request;
      if (!accept || accept.some((start) => code.toLowerCase().startsWith(start.toLowerCase()))) {
        feel([{ t: 0, type: 'rigid' }, { t: 70, type: 'soft' }]);
        root.classList.add('got');
        hug(points, scale);
        video.pause();
        finish({ status: 'code', text: code }, HOLD);
        return;
      }
      if (refused.text === code && Date.now() - refused.at < WRONG) return;
      refused = { text: code, at: Date.now() };
      feel([{ t: 0, type: 'warning' }]);
      hint.textContent = request.wrong ?? text.wrongCode;
      hole.classList.add('no');
      clearTimeout(wrongTimer);
      wrongTimer = setTimeout(() => {
        hole.classList.remove('no');
        hint.textContent = request.hint ?? text.scanHint;
      }, WRONG);
    };

    const canvas = make('canvas');
    const paint = canvas.getContext('2d', { willReadFrequently: true });
    const look = () => {
      if (over) return;
      if (paint && video.videoWidth) {
        const scale = Math.min(1, EDGE / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        paint.drawImage(video, 0, 0, canvas.width, canvas.height);
        try {
          let points: { x: number; y: number }[] = [];
          const code = decodeQR(paint.getImageData(0, 0, canvas.width, canvas.height), { pointsOnDetect: ({ tl, tr, br, bl }) => (points = [tl, tr, br, bl]) });
          found(code, points, scale);
        } catch {
          // The decoder throws when there is no code in the picture: the usual case.
        }
      }
      if (!over) timer = setTimeout(look, PAUSE);
    };

    const noCamera = (blocked: boolean) => {
      hole.remove();
      root.classList.add('none');
      if (blocked) title.textContent = text.noCamera;
      hint.textContent = blocked ? text.noCameraWhy : text.cameraFailed;
    };

    document.body.append(root);
    requestAnimationFrame(() => root.classList.add('on'));
    close.focus({ preventScroll: true });

    void (async () => {
      try {
        if (!navigator.mediaDevices) return noCamera(false);
        const camera = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
        });
        if (over) return camera.getTracks().forEach((track) => track.stop());
        stream = camera;
        const [track] = camera.getVideoTracks();
        // `torch` works in Chrome on Android; the TypeScript library does not know it.
        const abilities = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
        if (track && abilities?.torch) {
          torch.hidden = false;
          torch.setAttribute('aria-pressed', 'false');
          torch.onclick = () => {
            const on = torch.getAttribute('aria-pressed') !== 'true';
            torch.setAttribute('aria-pressed', String(on));
            void track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {});
          };
        }
        video.srcObject = camera;
        await video.play();
        look();
      } catch (error) {
        if (!over) noCamera(error instanceof DOMException && error.name === 'NotAllowedError');
      }
    })();
  });
}
