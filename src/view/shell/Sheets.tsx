/** Sheets over the screen: a block that rises, a scrim that closes it, the focus kept inside. `stage.ts` moves them. */
import { createElement, memo, Suspense, useEffect, useRef, type ComponentType } from 'react';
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

/** The × , the scrim and Escape: one step back, so a sheet with unsaved changes can still ask. */
const dismiss = (key: string) => {
  if (router.nav.sheets.at(-1)?.key === key) router.back();
  else sheets.close(key);
};

export const SheetRoom = memo(function SheetRoom({ entry, active }: { entry: SheetEntry; active: boolean }) {
  const box = useRef<HTMLElement | null>(null);
  const words = glossary[useLocale()];
  const name = entry.sheet as SheetName;
  const Screen = sheetOf(name) as ComponentType<Record<string, unknown>> | null;

  useEffect(() => {
    const sheet = box.current;
    if (!sheet) return;
    const before = document.activeElement;
    const heading = sheet.querySelector('h1, h2');
    if (heading) sheet.setAttribute('aria-label', heading.textContent ?? '');
    if (!sheet.contains(before)) (sheet.querySelector<HTMLElement>('[data-autofocus]') ?? sheet).focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div className="sheet-room">
      <div className="scrim" onClick={() => dismiss(entry.key)} aria-hidden="true" />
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
              </Suspense>
            </ErrorBoundary>
          </div>
          <button type="button" className="sheet-x" data-tone="active" aria-label={words.buttons.close} onClick={() => dismiss(entry.key)} />
        </section>
      </div>
    </div>
  );
});
