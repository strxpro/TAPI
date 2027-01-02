import { useRef, type CSSProperties, type ReactNode, type Ref, type UIEvent } from 'react';
import type { Tone } from '../theme/tokens';
import { useT } from '../i18n/core';
import { IconButton } from './Button';
import { InsideContext, ScrollContext } from './context';
import { copy } from './copy';

export interface ScreenProps {
  children: ReactNode;
  /** One line at the top left. It is the name of the screen for a screen reader too. */
  left?: ReactNode;
  /** At the top right: a word that does something. */
  right?: ReactNode;
  /** A screen that was opened from another one: shows the arrow back at the left. The × belongs to sheets. */
  onClose?(): void;
  /** The whole screen says yes, no or is a door to another world. Any other tone lies on paper. */
  tone?: Tone;
  /** What it lies on: `white` for reading and lists, `glow` or `full` for the colour of a place or a floor (wrap it in `barwa(…)`), `dusk` for the same colour that goes dark with the night. Default: the quiet ground of the world. */
  ground?: 'white' | 'glow' | 'full' | 'dusk';
  /** `true`: longer than the phone, with a finger that may only be passing over the cards. */
  scroll?: boolean;
  /** Room for the bottom bar. Default: yes, unless the screen can be closed. */
  nav?: boolean;
  /** Stands still over the content at the bottom, above the keyboard. */
  footer?: ReactNode;
  onScroll?(event: UIEvent<HTMLDivElement>): void;
  /** The element that scrolls: `useScrollMemory` of the shell takes it. */
  scrollRef?: Ref<HTMLDivElement>;
  className?: string;
  style?: CSSProperties;
}

const WHOLE = new Set<Tone>(['yes', 'action', 'active', 'biz', 'admin']);

/** The frame of a screen: safe edges, one line at the top, room for the bar. */
export function Screen({ children, left, right, onClose, tone, ground, scroll = false, nav = !onClose, footer, onScroll, scrollRef, className, style }: ScreenProps) {
  const t = useT(copy);
  const own = useRef<HTMLDivElement>(null);
  const head = left !== undefined || right !== undefined || onClose;
  return (
    <section className={`k-screen ${className ?? ''}`} data-tone={tone && WHOLE.has(tone) ? tone : undefined} data-ground={ground === 'dusk' ? 'full' : ground} data-dusk={ground === 'dusk' || undefined} data-scroll={scroll || undefined} data-nav={nav || undefined} style={style}>
      <ScrollContext value={scroll}>
        <InsideContext value={false}>
            <div ref={scrollRef ?? own} className="k-view" onScroll={onScroll}>
              {head ? (
                <header className="k-head">
                  {onClose ? <IconButton icon="back" look="ink" label={t('goBack')} onPress={onClose} className="k-back" /> : null}
                  <div className="k-head-left">{left}</div>
                  <div className="k-head-right">{right}</div>
                </header>
              ) : null}
              <div className="k-main">{children}</div>
            </div>
            {footer ? <div className="k-footer">{footer}</div> : null}
        </InsideContext>
      </ScrollContext>
    </section>
  );
}
