/** The frame of a story, of a place and of a friend: the picture from edge to edge, whose it is above, big words and what to do with it below. */
import type { PointerEvent, ReactNode, Ref } from 'react';
import type { Photo as PhotoData } from '../../api/contract';
import { feel, Icon, Nazwa, Photo } from '../../kit';
import { useLocale, useT } from '../../i18n/core';
import { glossary } from '../../i18n/glossary';
import { barwa, type Barwa } from '../../theme';
import { copy } from './copy';

export interface ShowProps {
  hue: Barwa;
  /** Changes with the story, so that a new picture never grows out of the old one. */
  id: string;
  photo: PhotoData | null;
  text: string;
  at: number;
  of: number;
  /** The line of the present story, for whoever counts its time. Without it the line is simply full. */
  line?: Ref<HTMLElement>;
  head: ReactNode;
  held?: boolean;
  onHold?(event: PointerEvent<HTMLElement>): void;
  onStep(by: 1 | -1): void;
  onClose(): void;
  /** Under the words. */
  children: ReactNode;
}

export function Show({ hue, id, photo, text, at, of, line, head, held, onHold, onStep, onClose, children }: ShowProps) {
  const t = useT(copy);
  const w = glossary[useLocale()];
  return (
    <div className="s-show" data-held={held || undefined} data-plain={photo ? undefined : ''} {...barwa(hue)}>
      <div className="s-room" onPointerDown={onHold} onContextMenu={(event) => event.preventDefault()}>
        {photo ? <Photo key={id} photo={photo} alt={text} radius={0} /> : <div key={id} className="s-plain"><Nazwa as="h2" max={64} lines={6}>{text}</Nazwa></div>}
        <button type="button" className="s-tap" data-side="back" aria-label={t('storyBack')} onClick={() => onStep(-1)} />
        <button type="button" className="s-tap" data-side="next" aria-label={t('storyNext')} onClick={() => onStep(1)} />
      </div>
      <header className="s-head">
        <div className="s-bars" role="img" aria-label={t('storyPlace', { index: at + 1, count: of })}>
          {Array.from({ length: of }, (_, i) => <i key={i}><b key={i === at ? 'now' : 'other'} ref={i === at ? line : undefined} style={{ transform: `scaleX(${i < at || (i === at && !line) ? 1 : 0})` }} /></i>)}
        </div>
        <div>{head}<button type="button" className="s-close" data-press="" aria-label={w.buttons.close} onClick={() => { feel('cofnij'); onClose(); }}><Icon name="close" size={20} weight={2.6} /></button></div>
      </header>
      <footer className="s-low">
        {photo && text ? <p className="s-text">{text}</p> : null}
        {children}
      </footer>
    </div>
  );
}
