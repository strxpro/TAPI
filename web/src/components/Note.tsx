import type { CSSProperties, ReactNode } from 'react';
import s from '@/styles/site.module.css';
import { barwa } from '@/lib/barwa';
import { longest, type RzeczId } from '@/lib/rzeczy';
import { Rzecz } from './Rzecz';

/** The top of a page: its title in ink on paint from edge to edge, and one thing that stands on the edge of it. */
export const Lead = ({ title, thing, long, children }: { title: string; thing?: RzeczId; long?: boolean; children?: ReactNode }) => (
  <div className={s.front}>
    <h1 data-long={long || title.length > 34 || undefined} style={{ '--em': longest(title) } as CSSProperties}>{title}</h1>
    {children && <div className={s.frontLow}>{children}</div>}
    {thing && <div className={s.thing} aria-hidden="true"><Rzecz id={thing} sizes="(min-width: 60rem) 320px, 36vw" first /></div>}
  </div>
);

/** A whole page that says one thing: empty, wrong code, no connection. */
export const Note = ({ title, body, thing = 'rower', hue, children }: { title: string; body: string; thing?: RzeczId; hue?: number; children?: ReactNode }) => (
  <div className={`${s.page} ${s.note}`} {...(hue === undefined ? {} : barwa(hue))}>
    <Lead title={title} thing={thing}>
      <p className={s.lead}>{body}</p>
      {children && <p className={s.row}>{children}</p>}
    </Lead>
  </div>
);
