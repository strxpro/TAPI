import type { ReactNode } from 'react';
import s from '@/styles/site.module.css';
import { Route } from './Drawings';

/** The top of a page that has one thing to say: a calm headline on paper, then what can be done. */
export const Lead = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className={s.front}>
    <h1>{title}</h1>
    {children && <div className={s.frontLow}>{children}</div>}
  </div>
);

/** A whole page that says one thing: empty, wrong code, no connection. */
export const Note = ({ title, body, children }: { title: string; body: string; children?: ReactNode }) => (
  <div className={s.page}>
    <div className={s.sketch} aria-hidden="true"><Route /></div>
    <Lead title={title}>
      <p className={s.lead}>{body}</p>
      {children && <p className={s.row}>{children}</p>}
    </Lead>
  </div>
);
