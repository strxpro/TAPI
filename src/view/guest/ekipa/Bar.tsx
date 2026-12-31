/** The top of a page with a face or a capsule instead of a title: it stays when the page goes up, and then says whose page it is. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import './ekipa.css';

export function Bar({ title, after = 240, start, end }: { title: string; after?: number; start: ReactNode; end?: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);
  const [up, setUp] = useState(false);
  useEffect(() => {
    const view = box.current?.closest('.k-view');
    if (!view) return;
    const look = () => {
      setOn(view.scrollTop > after);
      setUp(view.scrollTop > 6);
    };
    look();
    view.addEventListener('scroll', look, { passive: true });
    return () => view.removeEventListener('scroll', look);
  }, [after]);
  return <header ref={box} className="zn-fbar" data-stays="" data-up={up || undefined}>{start}<b aria-hidden="true" data-on={on || undefined} data-long={title.length > 11 || undefined}>{title}</b>{end}</header>;
}
