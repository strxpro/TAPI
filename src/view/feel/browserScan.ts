/** The QR scanner of the browser version: the same camera screen as `src/native/Scanner.tsx`, in the DOM. */
import { decodeQR } from 'qr/decode.js';
import { COPY } from '../../bridge/copy';
import type { Step } from '../../bridge/pattern';
import type { Locale, ScanRequest, ScanResult } from '../../bridge/protocol';

/** Longest side given to the decoder. Enough for a code held at arm's length, cheap for an old phone. */
const EDGE = 720;
const PAUSE = 90;
const WRONG = 2200;

/* The paper is the shadow of the window: one coloured sheet over the whole phone with one hole in it. */
const STYLE = `
.tp-scan{position:fixed;inset:0;z-index:2147483000;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;background:#10241F;color:#10241F;opacity:0;transition:opacity .18s ease-out;font:560 17px/1.35 "TAPI Sans",system-ui,sans-serif}
.tp-scan.on{opacity:1}
.tp-scan.none{background:var(--tp-paper)}
.tp-scan video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tp-scan header,.tp-scan footer{position:relative;display:flex;gap:10px;padding:20px}
.tp-scan header{padding-top:calc(var(--safe-top,0px) + 14px);align-items:flex-start;gap:16px}
.tp-scan footer{padding-bottom:calc(var(--safe-bottom,0px) + 20px)}
.tp-scan h2{margin:0;font-size:38px;line-height:1;font-weight:900;letter-spacing:-.03em;text-wrap:balance}
.tp-scan p{margin:8px 0 0}
.tp-scan header div{flex:1}
.tp-scan button{appearance:none;border:0;color:#10241F;font:800 17px/1 "TAPI Sans",system-ui,sans-serif;background:#fff;min-height:60px;border-radius:22px;flex:1;transition:transform .12s ease-out;-webkit-tap-highlight-color:transparent}
.tp-scan button:active{transform:scale(.96)}
.tp-scan button[aria-pressed=true]{background:#10241F;color:#fff}
.tp-scan header button{flex:0 0 48px;min-height:48px;border-radius:24px;font-size:0;background:linear-gradient(#fff,#fff) center/19px 3px no-repeat,linear-gradient(#fff,#fff) center/3px 19px no-repeat #10241F;rotate:45deg}
.tp-scan i{position:absolute;left:50%;top:50%;width:min(340px,100vw - 72px,42vh);aspect-ratio:1;translate:-50% -50%;border-radius:44px;box-shadow:0 0 0 200vmax var(--tp-paper)}
.tp-scan [hidden]{display:none}
@media (prefers-reduced-motion:no-preference){.tp-scan i{animation:tp-breath 1.1s ease-in-out infinite alternate}.tp-scan i.no{animation:tp-no .35s ease-out}}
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
  root.style.setProperty('--tp-paper', request.accent ?? '#FFCB1F');

  const style = make('style', STYLE);
  const video = make('video');
  video.muted = true;
  video.playsInline = true;
  const hole = make('i');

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
          found(decodeQR(paint.getImageData(0, 0, canvas.width, canvas.height)));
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
