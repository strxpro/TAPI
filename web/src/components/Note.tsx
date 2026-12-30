import type { ReactNode } from 'react';
import s from '@/styles/site.module.css';

/** A whole page that says one thing: empty, wrong code, no connection. */
export const Note = ({ title, body, children }: { title: string; body: string; children?: ReactNode }) => (
  <div className={`${s.stack} ${s.prose}`}>
    <h1>{title}</h1>
    <p>{body}</p>
    {children && <p className={s.row}>{children}</p>}
  </div>
);
