import { useRef, type CSSProperties, type ReactNode, type Ref, type UIEvent } from 'react';
import type { Tone } from '../theme/tokens';
import { CloseButton } from './Button';
import { FillContext, PackContext, ScrollContext } from './context';

export interface ScreenProps {
  children: ReactNode;
  /** One line at the top left. It is the name of the screen for a screen reader too. */
  left?: ReactNode;
  /** At the top right: a word that does something, or nothing when `onClose` is given. */
  right?: ReactNode;
  /** Shows the ×. */
  onClose?(): void;
  /** Colour of the whole screen, for one that has grown out of a block. */
  tone?: Tone;
  /** `true`: longer than the phone. Otherwise the blocks divide the height between them. */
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

/** The frame of a screen: safe edges, one line at the top, room for the bar. */
export function Screen({ children, left, right, onClose, tone, scroll = false, nav = !onClose, footer, onScroll, scrollRef, className, style }: ScreenProps) {
  const own = useRef<HTMLDivElement>(null);
  const head = left !== undefined || right !== undefined || onClose;
  return (
    <section className={`k-screen ${className ?? ''}`} data-tone={tone} data-scroll={scroll || undefined} data-nav={nav || undefined} style={style}>
      <ScrollContext value={scroll}>
        <PackContext value={null}>
          <FillContext value={!scroll}>
            <div ref={scrollRef ?? own} className="k-view" onScroll={onScroll}>
              {head ? (
                <header className="k-head k-text k-sub">
                  <div className="k-head-left">{left}</div>
                  <div className="k-head-right">{right}</div>
                  {onClose ? <CloseButton onPress={onClose} /> : null}
                </header>
              ) : null}
              <div className="k-main">{children}</div>
            </div>
            {footer ? <FillContext value={false}><div className="k-footer">{footer}</div></FillContext> : null}
          </FillContext>
        </PackContext>
      </ScrollContext>
    </section>
  );
}
