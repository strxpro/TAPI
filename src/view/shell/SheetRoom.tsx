/** Sheets over the screen: paper pulled out of whatever was touched, a scrim that closes it, the focus kept inside. `stage.ts` moves them. */
import { createElement, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { NotReady, Stuck, Waiting } from './Placeholder';
import type { SheetEntry } from './router';
import { sheetOf } from './routes';
import type { SheetName } from './sheets';
import { router, sheets } from './app';
import { stage } from './Transitions';
import { useLocale } from '../i18n/core';
import { glossary } from '../i18n/glossary';
import { app } from '../feel/bridge';
import './sheets.css';

/** The handle, the scrim and Escape: one step back, so a sheet with unsaved changes can still ask. */
const dismiss = (key: string) => {
  if (router.nav.sheets.at(-1)?.key === key) router.back();
  else sheets.close(key);
};

/** The second tap of an eager double tap falls on the scrim of the sheet the first one has just opened: not a wish to close it. */
const EAGER_MS = 350;

/** Speaks when the content of the sheet is really there, not its placeholder. */
function Arrived({ tell }: { tell: () => void }) {
  useEffect(tell, [tell]);
  return null;
}

export const SheetRoom = memo(function SheetRoom({ entry, active, leaving, asks, below }: { entry: SheetEntry; /** It has the corner of search as well. */ asks: boolean; active: boolean; /** Closed already, only still on its way out. */ leaving: boolean; /** A screen is being pushed aside over it. */ below: boolean }) {
  const box = useRef<HTMLElement | null>(null);
  const opened = useRef(0);
  /** A sheet that gets shorter under the finger leaves the scrim there, and the click falls on it. Only a press that began on the scrim closes. */
  const pressed = useRef<EventTarget | null>(null);
  const words = glossary[useLocale()];
  const name = entry.sheet as SheetName;
  const Screen = sheetOf(name) as ComponentType<Record<string, unknown>> | null;

  /** Where the focus was. Read before anything of the sheet is there: a field with `autoFocus` takes it before any effect runs. */
  const [before] = useState(() => document.activeElement);
  /** Back to it in the end. Before `Arrived` below, which runs in the same turn when the sheet is already loaded. */
  useLayoutEffect(() => {
    opened.current = performance.now();
    if (!box.current?.contains(document.activeElement)) box.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  const arrived = useCallback(() => {
    const sheet = box.current;
    if (!sheet) return;
    sheet.setAttribute('aria-label', sheet.querySelector('h1, h2, [role=heading]')?.textContent ?? '');
    const first = sheet.querySelector<HTMLElement>('[data-autofocus]');
    if (first && document.activeElement === sheet) first.focus({ preventScroll: true });
  }, []);

  return (
    <div className="sheet-room" onPointerDownCapture={(event) => { pressed.current = event.target; }} data-leaving={leaving || undefined} data-asks={asks || undefined} data-below={below || undefined}>
      <div className="scrim" onClick={(event) => pressed.current === event.target && performance.now() - opened.current > EAGER_MS && dismiss(entry.key)} aria-hidden="true" />
      <div className="sheet-lift">
        <section
          ref={(element) => {
            box.current = element;
            stage.layer(entry.key)(element);
          }}
          className="sheet"
          data-sheet={name}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          onKeyDown={(event) => event.key === 'Escape' && dismiss(entry.key)}
        >
          <div className="layer-body sheet-body">
            <ErrorBoundary resetKey={entry.key} onBack={() => dismiss(entry.key)} onRestart={app.restart} render={(props) => <Stuck {...props} />}>
              <Suspense fallback={<Waiting rows={2} />}>
                {Screen ? (
                  createElement(Screen, { params: entry.params, entryKey: entry.key, active, close: (result?: unknown) => sheets.close(entry.key, result) })
                ) : (
                  <NotReady onBack={() => dismiss(entry.key)} />
                )}
                <Arrived tell={arrived} />
              </Suspense>
            </ErrorBoundary>
          </div>
          <button type="button" className="sheet-x" aria-label={words.buttons.close} onClick={() => dismiss(entry.key)} />
        </section>
      </div>
    </div>
  );
});
