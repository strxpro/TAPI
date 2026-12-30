/** The QR scanner of the browser version: the same camera screen as `src/native/Scanner.tsx`, in the DOM. */
import { decodeQR } from 'qr/decode.js';
import { COPY } from '../../bridge/copy';
import type { Step } from '../../bridge/pattern';
import type { Locale, ScanRequest, ScanResult } from '../../bridge/protocol';

/** Longest side given to the decoder. Enough for a code held at arm's length, cheap for an old phone. */
const EDGE = 720;
const PAUSE = 90;
const WRONG = 2200;

const STYLE = `
.tp-scan{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;justify-content:space-between;background:#14161A;color:#F4F2ED;opacity:0;transition:opacity .18s ease-out;font:400 16px/1.4 system-ui,sans-serif}
.tp-scan.on{opacity:1}
.tp-scan video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tp-scan header,.tp-scan footer{position:relative;display:flex;gap:12px;padding:20px;background:rgb(20 22 26/.55)}
.tp-scan header{padding-top:calc(var(--safe-top,0px) + 12px);align-items:flex-start;gap:16px}
.tp-scan footer{padding-bottom:calc(var(--safe-bottom,0px) + 16px)}
.tp-scan h2{margin:0;font-size:26px;line-height:1.2;font-weight:800;letter-spacing:-.015em}
.tp-scan p{margin:4px 0 0;opacity:.85}
.tp-scan header div{flex:1}
.tp-scan button{appearance:none;border:0;color:inherit;font:700 17px/1 system-ui,sans-serif;background:rgb(244 242 237/.16);min-height:56px;border-radius:28px;flex:1;transition:transform .12s ease-out}
.tp-scan button:active{transform:scale(.96)}
.tp-scan button[aria-pressed=true]{background:#F4F2ED;color:#14161A}
.tp-scan header button{flex:0 0 44px;min-height:44px;border-radius:22px;font-size:0;background-image:linear-gradient(currentColor,currentColor),linear-gradient(currentColor,currentColor);background-size:18px 2.5px,2.5px 18px;background-position:center;background-repeat:no-repeat;rotate:45deg}
.tp-scan svg{position:absolute;left:50%;top:50%;width:min(300px,100vw - 96px,40vh);translate:-50% -50%;fill:none;stroke:var(--tp-accent);stroke-width:5;stroke-linecap:round}
.tp-scan [hidden]{display:none}
@media (prefers-reduced-motion:no-preference){.tp-scan svg{animation:tp-breath 2.2s ease-in-out infinite alternate}.tp-scan svg.no{animation:tp-no .35s ease-out}}
@keyframes tp-breath{to{scale:1.035}}
@keyframes tp-no{25%{translate:calc(-50% + 14px) -50%}50%{translate:calc(-50% - 10px) -50%}75%{translate:calc(-50% + 5px) -50%}}
`;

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
  root.style.setProperty('--tp-accent', request.accent ?? '#F4F2ED');

  const style = make('style', STYLE);
  const video = make('video');
  video.muted = true;
  video.playsInline = true;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 200 200');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M4 38V22A18 18 0 0 1 22 4H38M162 4h16a18 18 0 0 1 18 18v16M196 162v16a18 18 0 0 1-18 18h-16M38 196H22a18 18 0 0 1-18-18v-16');
  svg.append(path);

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
  root.append(style, video, svg, header, footer);

  return new Promise((resolve) => {
    const focusBefore = document.activeElement;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wrongTimer: ReturnType<typeof setTimeout> | undefined;
    let refused = { text: '', at: 0 };
    let over = false;

    const finish = (result: ScanResult) => {
      if (over) return;
      over = true;
      cancel = undefined;
      clearTimeout(timer);
      clearTimeout(wrongTimer);
      stream?.getTracks().forEach((track) => track.stop());
      document.removeEventListener('keydown', onKey, true);
      root.classList.remove('on');
      setTimeout(() => root.remove(), 200);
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

    const found = (code: string) => {
      const { accept } = request;
      if (!accept || accept.some((start) => code.toLowerCase().startsWith(start.toLowerCase()))) {
        feel([{ t: 0, type: 'rigid' }, { t: 70, type: 'soft' }]);
        finish({ status: 'code', text: code });
        return;
      }
      if (refused.text === code && Date.now() - refused.at < WRONG) return;
      refused = { text: code, at: Date.now() };
      feel([{ t: 0, type: 'warning' }]);
      hint.textContent = request.wrong ?? text.wrongCode;
      svg.classList.add('no');
      clearTimeout(wrongTimer);
      wrongTimer = setTimeout(() => {
        svg.classList.remove('no');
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
          found(decodeQR(paint.getImageData(0, 0, canvas.width, canvas.height)));
        } catch {
          // The decoder throws when there is no code in the picture: the usual case.
        }
      }
      if (!over) timer = setTimeout(look, PAUSE);
    };

    const noCamera = (blocked: boolean) => {
      svg.remove();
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
