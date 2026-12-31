import type { CSSProperties, ReactNode } from 'react';
import type { Photo, VenueKind } from '@tapi/api/contract';
import { longest } from '@/lib/rzeczy';
import { Okno } from './Okno';
import o from '@/styles/okno.module.css';
import s from '@/styles/site.module.css';

interface Props {
  name: string;
  photo: Photo | null;
  kind?: VenueKind;
  /** Beside the table: a small window, so that the menu is on the first screen too. */
  slim?: boolean;
  /** Under the name, beside the window. */
  side?: ReactNode;
  children?: ReactNode;
}

/** The top of a page from a link: the window on the left, the name on the right, one paint from edge to edge. */
export function Czolo({ name, photo, kind, slim = false, side, children }: Props) {
  return (
    <header className={o.czolo} data-slim={slim || undefined}>
      <div className={`${s.wrap} ${o.czoloIn}`}>
        <Okno photo={photo} kind={kind} sizes={slim ? '180px' : '(min-width: 60rem) 34rem, 46vw'} first />
        <div className={o.czoloWords}><h1 style={{ '--em': Math.max(2.2, longest(name)), '--many': name.length } as CSSProperties} data-long={name.length > 26 || undefined}>{name}</h1>{side}</div>
        {children && <div className={o.czoloLow}>{children}</div>}
      </div>
    </header>
  );
}

/** Whose photograph it is and what it shows, when the venue has not sent it itself. */
export const Podpis = ({ photo, locale }: { photo: Photo | null | undefined; locale: 'pl' | 'en' | 'it' }) =>
  photo?.source ? <span className={o.podpis}>{[photo.source.label[locale] || photo.source.label.pl, photo.source.author, photo.source.license].filter(Boolean).join(', ')}</span> : null;
