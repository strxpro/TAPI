/** The coloured ground with the big thing and the white paper under it. */
import type { ReactNode, Ref } from 'react';
import { Screen } from '../../kit';
import { barwa, type Barwa } from '../../theme';
import './nagrody.css';

/** The light of the points, the same as the door of the profile (shell/light.tsx). */
export const POINTS_HUE = 172;

export function Room({ hue, title, top, scrollRef, onClose, children }: { hue: Barwa; title: string; top: ReactNode; scrollRef?: Ref<HTMLDivElement>; onClose(): void; children?: ReactNode }) {
  return (
    <div className="pt-room" {...barwa(hue)}>
      <Screen ground="full" scroll onClose={onClose} left={<span className="pt-title">{title}</span>} {...(scrollRef && { scrollRef })}>
        <div className="pt-top">{top}</div>
        {children ? <div className="pt-paper">{children}</div> : null}
      </Screen>
    </div>
  );
}

export function Part({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="pt-part">
      <div className="pt-head"><h2>{title}</h2>{aside ? <span>{aside}</span> : null}</div>
      {children}
    </section>
  );
}
