/** What the points and the stamps share: the coloured ground with the big thing, the white paper under it, a line that leads on. */
import type { ReactNode, Ref } from 'react';
import { feel, Icon, PinShape, pressOf, Screen, type IconName, type Press } from '../../kit';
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

export function Way({ icon, hue, sub, onPress, children }: { icon: IconName; hue: Barwa; sub?: string; onPress(press: Press): void; children: string }) {
  return (
    <button type="button" className="pt-way" {...barwa(hue)} onPointerDown={() => feel('dotyk')} onClick={(event) => onPress(pressOf(event, event.currentTarget))}>
      <span className="pt-way-pin"><PinShape size={46} /><Icon name={icon} size={21} weight={2.1} /></span>
      <span><b>{children}</b>{sub ? <small>{sub}</small> : null}</span>
      <Icon name="next" size={19} weight={2.3} />
    </button>
  );
}
