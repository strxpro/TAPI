/** The screens as layers. React says which ones exist, `stage` decides who is seen, touched and moved. */
import { createElement, memo, Suspense, useDeferredValue, useEffect, type ComponentType } from 'react';
import { app } from '../feel/bridge';
import { locale as currentLocale } from '../i18n/core';
import { ErrorBoundary } from './ErrorBoundary';
import { NotReady, Stuck, Waiting } from './Placeholder';
import { screenOf, TABS, type Tab, type World } from './routes';
import type { Entry, Nav, Rect, Snapshot } from './router';
import { router, worlds } from './app';
import { navStands } from './bar';
import { hueOfTab, Light } from './light';
import { tabWord } from './Nav';
import { barwa } from '../theme';
import { Stage } from './stage';

/** A neighbour that a finger pulls in before it was ever opened: its sign, its name and the shape of a list in its own colour, made by hand because React is not asked during a pull. */
function peek(tab: Tab): HTMLElement {
  const box = document.createElement('div');
  box.className = 'peek';
  box.ariaHidden = 'true';
  const colour = barwa(hueOfTab(tab));
  if ('data-hue' in colour) box.dataset.hue = String(colour['data-hue']);
  else box.dataset.world = colour['data-world'];
  const name = document.createElement('h2');
  const sign = document.querySelector(`[data-tab="${tab}"] .nav-icon svg`)?.cloneNode(true);
  name.append(...(sign ? [sign] : []), tabWord(currentLocale(), tab));
  box.append(name);
  for (let i = 0; i < 5; i++) {
    const row = document.createElement('div');
    row.className = 'peek-row';
    row.style.opacity = String(1 - i * 0.17);
    row.innerHTML = '<i></i><span><b></b><small></small></span>';
    box.append(row);
  }
  return box;
}

/** The screen under a finger that slides along the bar, seen before it is chosen. `null` takes it away; `chosen` leaves it there for the real one to grow over it. */
let glimpse: { tab: Tab; box: HTMLElement } | null = null;
export function glance(tab: Tab | null, chosen = false): void {
  if (glimpse?.tab === tab) return;
  const old = glimpse?.box;
  glimpse = null;
  if (tab) {
    const box = peek(tab);
    box.dataset.held = '';
    glimpse = { tab, box };
    document.querySelector('.layer')?.parentElement?.append(box);
  }
  if (!old) return;
  // Under the next one there is no need to see it go.
  if (tab) return void setTimeout(() => old.remove(), 160);
  old.dataset[chosen ? 'under' : 'gone'] = '';
  setTimeout(() => old.remove(), chosen ? 600 : 220);
}

export const stage = new Stage(router, (nav) => navStands(nav, worlds.starting()), peek);
stage.hueOf = hueOfTab;

/** Screens kept alive under the top one, in each tab. Deeper ones are built again when they come back. */
const KEEP = 3;

/**
 * Everything to be drawn for one world: the open tab, tabs visited before (their state and scroll stay),
 * and the screen that is just leaving.
 */
export function layersOf({ nav, transition }: Snapshot, world: World, visited: ReadonlySet<Tab>): Entry[] {
  const found = new Map<string, Entry>();
  for (const tab of TABS[world]) {
    if (tab !== nav.tabs[world] && !visited.has(tab)) continue;
    const stack = nav.stacks[tab];
    for (const [i, entry] of stack.entries()) if (i === 0 || i >= stack.length - KEEP) found.set(entry.key, entry);
    if (transition && transition.before.world === world) {
      for (const entry of transition.before.stacks[tab].slice(-1)) if (!found.has(entry.key)) found.set(entry.key, entry);
    }
    if (transition && transition.after.world === world) {
      for (const entry of transition.after.stacks[tab].slice(-1)) if (!found.has(entry.key)) found.set(entry.key, entry);
    }
  }
  return [...found.values()];
}

interface LayerProps {
  entry: Entry;
  active: boolean;
  deep: boolean;
  /** The face stands beside search in its corner. */
  face: boolean;
  /** Nothing of the frame lies over it, not even the menu. */
  full: boolean;
}
/** The first screen of all is wanted at once. */
let started = false;
export const Layer = memo(function Layer({ entry, active, deep, face, full }: LayerProps) {
  const Screen = screenOf(entry.name) as ComponentType<Record<string, unknown>> | null;
  // A tab opened for the first time is built between the frames of its own door, not in place of them.
  const built = useDeferredValue(true, deep || !started);
  // First the menu and the door, then the two screens hear that one has come and the other has gone.
  const lively = useDeferredValue(active);
  useEffect(() => void (started = true), []);
  return (
    <section ref={stage.layer(entry.key)} className={deep ? 'layer deep' : 'layer'} data-screen={entry.name} data-key={entry.key} data-face={(!deep && face) || undefined} data-full={full || undefined} data-bare={!face || undefined}>
      <Light entryKey={entry.key} />
      <div className="layer-body">
        <ErrorBoundary resetKey={entry.key} {...(deep ? { onBack: () => router.back() } : {})} onRestart={app.restart} render={(props) => <Stuck {...props} />}>
          <Suspense fallback={<Waiting {...(deep && { light: hueOfTab(router.tab) })} />}>
            {!built ? null : Screen ? createElement(Screen, { params: entry.params, entryKey: entry.key, active: lively }) : <NotReady name={entry.name} {...(deep ? { onBack: () => router.back() } : {})} />}
          </Suspense>
        </ErrorBoundary>
      </div>
    </section>
  );
});

/* ─────────────────────────────────────────────────────────── for screens ── */

/**
 * The touched block as `router.push` wants it:
 *
 *   <Block morph={`venue-${id}`} onPress={(event) => router.push('guest.venue', { venueId: id }, morphFrom(event))}>
 *
 * The element (or one around it) carries `data-morph`; without it the screen is pushed from the side.
 */
export function morphFrom(event: { currentTarget: EventTarget | null }): { morph?: { id: string; rect: Rect } } {
  const block = event.currentTarget instanceof Element ? event.currentTarget.closest<HTMLElement>('[data-morph]') : null;
  if (!block?.dataset.morph) return {};
  const { x, y, width, height } = block.getBoundingClientRect();
  return { morph: { id: block.dataset.morph, rect: { x, y, width, height } } };
}

export type { Nav };
