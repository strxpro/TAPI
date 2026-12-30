import type { ReactNode } from 'react';
import s from '@/styles/site.module.css';
import { Word } from './Word';

/** The big coloured block of a page that has one thing to say. The same family as the blocks of the wall. */
export const Lead = ({ title, tone = 'block', short = false, children }: { title: string; tone?: string; /** Long texts follow: the block is only as tall as its words. */ short?: boolean; children?: ReactNode }) => (
  <div className={short ? `${s.front} ${s.frontLess}` : s.front} data-tone={tone}>
    <h1 className={title.length > 12 ? s.frontTitle : s.frontShort}><Word ratio={title.length > 26 ? 1.1 : title.length > 12 ? 1.45 : 2.2} wide={title.length > 26 ? 1.9 : title.length > 12 ? 2.4 : 3}>{title}</Word></h1>
    {children && <div className={s.frontLow}>{children}</div>}
  </div>
);

/** A whole page that says one thing: empty, wrong code, no connection. */
export const Note = ({ title, body, tone, children }: { title: string; body: string; tone?: string; children?: ReactNode }) => (
  <div className={s.page}>
    <Lead title={title} tone={tone}>
      <p className={s.lead}>{body}</p>
      {children && <p className={s.row}>{children}</p>}
    </Lead>
  </div>
);
