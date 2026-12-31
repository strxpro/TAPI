/** What stays at hand over a menu: the field of the search with the sign of the filters, and under it the row of sections that goes with the list. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Id, L10n } from '../../api/contract';
import { onBack } from '../../feel/bridge';
import { useFormat, useT } from '../../i18n/core';
import { feel, Icon, IconButton, type Press } from '../../kit';
import { watchSize } from '../../kit/okno/watch';
import { calm, clamp, lerp, onDraw, smooth, Spring, SPRINGS } from '../../motion';
import { menuCopy } from './menu-copy';

export interface Section { id: Id; name: L10n }
export interface Tag { id: string; name: string; onDrop(): void }
export interface ToolsProps {
  view: RefObject<HTMLDivElement | null>;
  sections: readonly Section[];
  query: string;
  onQuery(query: string): void;
  /** Somebody came here to look for something: the keyboard is up from the beginning. */
  find: boolean;
  /** `null`: there is nothing to filter by. */
  chosen: number | null;
  onFilter(press: Press): void;
  tags: readonly Tag[];
}

export function Tools({ view, sections, query, onQuery, find, chosen, onFilter, tags }: ToolsProps) {
  const m = useT(menuCopy);
  const input = useRef<HTMLInputElement>(null);
  const [writing, setWriting] = useState(find);
  const close = useCallback(() => {
    onQuery('');
    input.current?.blur();
  }, [onQuery]);
  useEffect(() => {
    if (find) input.current?.focus({ preventScroll: true });
  }, [find]);
  useEffect(() => (writing || query ? onBack(close) : undefined), [writing || query !== '', close]);
  return (
    <div className="m-tools">
      <div className="m-row">
        <form className="m-find" role="search" onSubmit={(event) => { event.preventDefault(); input.current?.blur(); }}>
          <Icon name="search" size={22} weight={2.5} />
          <input
            ref={input} type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={m('find')} aria-label={m('find')}
            value={query} onChange={(event) => onQuery(event.target.value)} onFocus={() => setWriting(true)} onBlur={() => setWriting(false)}
          />
          {query ? (
            <button type="button" className="m-shut" aria-label={m('clear')} onClick={() => { feel('cofnij'); onQuery(''); input.current?.focus({ preventScroll: true }); }}><Icon name="close" size={20} weight={2.6} /></button>
          ) : null}
        </form>
        {chosen === null ? null : <IconButton icon="filter" label={m('filters')} look={chosen ? 'ink' : 'glass'} onPress={onFilter} {...(chosen && { badge: chosen })} />}
      </div>
      {sections.length > 1 ? <Strip view={view} sections={sections} /> : null}
      {tags.length ? (
        <div className="m-tags">
          {tags.map((tag) => <button key={tag.id} type="button" data-press="" aria-label={m('drop', { name: tag.name })} onClick={() => { feel('cofnij'); tag.onDrop(); }}>{tag.name}<Icon name="close" size={16} weight={2.8} /></button>)}
        </div>
      ) : null}
    </div>
  );
}

/** The row of sections. The dark field flows from word to word as the list goes under it: it always says where one is. */
function Strip({ view, sections }: { view: RefObject<HTMLDivElement | null>; sections: readonly Section[] }) {
  const m = useT(menuCopy);
  const f = useFormat();
  const row = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLDivElement>(null);
  const places = useRef<{ x: number; w: number }[]>([]);
  const [now, setNow] = useState(0);
  const [at] = useState(() => new Spring(0, SPRINGS.choose));
  /** The section somebody has touched: the list goes there, the field must not stop on the way. */
  const aimed = useRef<number | null>(null);
  const ids = sections.map(({ id }) => id).join();

  useLayoutEffect(() => {
    const line = row.current;
    // Not `view`: with a menu already known this runs in the first commit, before the ref of the screen is set.
    const box = line?.closest<HTMLElement>('.k-view');
    if (!box || !line) return;
    let drawn = NaN;
    // More words wait past an edge: there the row melts away instead of being cut.
    const edges = () => {
      line.toggleAttribute('data-left', line.scrollLeft > 4);
      line.toggleAttribute('data-right', line.scrollLeft < line.scrollWidth - line.clientWidth - 4);
    };
    const draw = () => {
      if (at.p === drawn || !places.current.length) return;
      drawn = at.p;
      const last = places.current.length - 1;
      const i = clamp(Math.floor(at.p), 0, last);
      const a = places.current[i]!;
      const b = places.current[Math.min(last, i + 1)]!;
      // The front goes first and the back follows: it stretches between two words.
      const part = clamp(at.p - i, 0, 1);
      const left = lerp(a.x, b.x, part * part);
      const right = lerp(a.x + a.w, b.x + b.w, 1 - (1 - part) * (1 - part));
      if (over.current) over.current.style.clipPath = `inset(0 calc(100% - ${right.toFixed(1)}px) 0 ${left.toFixed(1)}px round var(--m-round))`;
      line.scrollLeft = (left + right) / 2 - line.clientWidth / 2;
      edges();
    };
    const measure = () => {
      places.current = [...line.querySelectorAll('button')].map((el) => ({ x: el.offsetLeft, w: el.offsetWidth }));
      drawn = NaN;
      draw();
    };
    const look = () => {
      const heads = [...box.querySelectorAll<HTMLElement>('[data-section]')].map((el) => el.getBoundingClientRect().top);
      if (heads.length < 2) return;
      const top = box.getBoundingClientRect().top;
      const under = line.getBoundingClientRect().bottom + 40;
      // Near the end the last sections never come up to the row: the line goes down to meet them.
      const end = box.scrollHeight - box.clientHeight;
      const edge = lerp(under, top + box.clientHeight, smooth(box.scrollTop, end - box.clientHeight * 0.6, end));
      let i = heads.length - 1;
      while (i > 0 && heads[i]! > edge) i--;
      const next = heads[i + 1];
      const where = next === undefined ? i : i + clamp((edge + 90 - next) / 90, 0, 1);
      if (aimed.current !== null) return;
      at.to(where);
      setNow(Math.round(where));
    };
    measure();
    look();
    const off = onDraw(draw);
    const stop = watchSize(line, () => { measure(); look(); });
    const free = () => { aimed.current = null; };
    line.addEventListener('scroll', edges, { passive: true });
    box.addEventListener('scroll', look, { passive: true });
    box.addEventListener('pointerdown', free, { passive: true });
    box.addEventListener('wheel', free, { passive: true });
    return () => {
      off();
      stop();
      line.removeEventListener('scroll', edges);
      box.removeEventListener('scroll', look);
      box.removeEventListener('pointerdown', free);
      box.removeEventListener('wheel', free);
    };
  }, [view, at, ids]);

  const go = (i: number) => {
    feel('przeskok');
    aimed.current = i;
    at.to(i);
    setNow(i);
    view.current?.querySelector(`[data-section="${CSS.escape(sections[i]!.id)}"]`)?.scrollIntoView({ block: 'start', behavior: calm() ? 'instant' : 'smooth' });
  };
  return (
    <div ref={row} className="m-strip" role="group" aria-label={m('sections')}>
      <div>
        {sections.map(({ id, name }, i) => <button key={id} type="button" aria-current={i === now || undefined} onClick={() => go(i)}>{f.pick(name)}</button>)}
        <div ref={over} className="m-strip-on" aria-hidden="true">{sections.map(({ id, name }) => <span key={id}>{f.pick(name)}</span>)}</div>
      </div>
    </div>
  );
}
