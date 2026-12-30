/** The scanner and everything that follows it is dark in every theme, with the mint of the first drawing. */
import type { ReactNode } from 'react';
import { ScanFrame } from '../../kit';
import './stuknij.css';

export const Night = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={`night ${className ?? ''}`} data-world="guest" data-theme="dark">{children}</div>
);

/** A stand has been touched and the server has not answered yet: the frame goes on reading. */
export function Reading({ label }: { label: string }) {
  return (
    <Night className="tap-reading">
      <div className="tap-top" />
      <div className="tap-frame"><ScanFrame /></div>
      <div className="tap-says"><i className="tap-spin" /><p className="k-eyebrow">{label}</p></div>
    </Night>
  );
}
