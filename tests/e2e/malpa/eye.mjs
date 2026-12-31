/**
 * What a careful person would notice on any screen, whatever it is: nothing on it, a button under something else,
 * a field behind the edge, a page that slides sideways, a word that was never filled in. Runs inside the page.
 */

/** Installs `globalThis.__eye` in the page. */
export function install() {
  const pressed = 'button, a[href], input, textarea, select, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=slider], [role=option], [role=link], [role=menuitem]';
  const seen = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  const nameOf = (el) => (el.getAttribute('aria-label') || el.labels?.[0]?.innerText || el.placeholder || el.innerText || el.className?.baseVal || el.className || el.tagName).toString().replace(/\s+/g, ' ').trim().slice(0, 60);
  const wayTo = (el) => {
    const parts = [];
    for (let at = el; at && at !== document.body && parts.length < 4; at = at.parentElement) {
      const first = at.getAttribute('class')?.split(/\s+/)[0];
      parts.unshift(`${at.tagName.toLowerCase()}${first ? `.${first}` : ''}`);
      if (at.dataset?.screen || at.dataset?.sheet) break;
    }
    return parts.join('>');
  };
  /** The part of the page that belongs to the person now: the sheet on top, otherwise the screen. */
  const stage = () => {
    const sheets = [...document.querySelectorAll('.sheet-room:not([data-leaving])')];
    const layers = [...document.querySelectorAll('.layer:not([data-away])')].filter((el) => !el.closest('[inert]'));
    return { sheet: sheets.at(-1) ?? null, layer: layers.at(-1) ?? null };
  };
  const scrollerOf = (el) => {
    for (let at = el.parentElement; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (/auto|scroll/.test(style.overflowY) && at.scrollHeight > at.clientHeight + 1) return at;
      if (style.position === 'fixed') return null;
    }
    return null;
  };
  const sidewaysIn = (el) => {
    for (let at = el.parentElement; at; at = at.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(at).overflowX) && at.scrollWidth > at.clientWidth + 1) return at;
    }
    return null;
  };
  /** Cut off by a parent on purpose: a strip that is dragged, a pile, a drum. */
  const clipped = (el, x, y) => {
    for (let at = el.parentElement; at; at = at.parentElement) {
      if (getComputedStyle(at).overflow === 'visible' && getComputedStyle(at).clipPath === 'none') continue;
      const box = at.getBoundingClientRect();
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) return true;
    }
    return false;
  };

  const all = () => {
    const { sheet, layer } = stage();
    const roots = sheet ? [sheet] : [layer, ...document.querySelectorAll('.nav, .corner, .find, .near-card, .demo-mark, .quick')].filter(Boolean);
    const list = [];
    for (const root of roots) {
      for (const el of [...(root.matches(pressed) ? [root] : []), ...root.querySelectorAll(pressed)]) {
        if (el.closest('[inert], [aria-hidden=true], [data-away], [hidden]') || !seen(el)) continue;
        const style = getComputedStyle(el);
        if (style.pointerEvents === 'none') continue;
        const box = el.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) continue;
        list.push({ el, box });
      }
    }
    return list;
  };

  /** Everything a finger could touch now. `index` is good only until the next look. */
  let last = [];
  const hands = () => {
    last = all().filter(({ box }) => box.right > 0 && box.left < innerWidth && box.bottom > 0 && box.top < innerHeight).map(({ el, box }) => {
      const x = Math.min(innerWidth - 2, Math.max(2, (Math.max(0, box.left) + Math.min(innerWidth, box.right)) / 2));
      const y = Math.min(innerHeight - 2, Math.max(2, (Math.max(0, box.top) + Math.min(innerHeight, box.bottom)) / 2));
      const hit = document.elementFromPoint(x, y);
      const free = Boolean(hit && (el === hit || el.contains(hit) || hit.closest('label')?.control === el));
      return { el, x, y, free, name: nameOf(el), at: wayTo(el), kind: el.type === 'checkbox' || el.type === 'radio' ? 'box' : /^(INPUT|TEXTAREA)$/.test(el.tagName) ? 'field' : 'button', off: el.matches(':disabled, [aria-disabled=true]'), on: el.matches('[aria-checked=true], [aria-selected=true], [aria-pressed=true], [aria-current]') };
    });
    return last.map(({ el: _, ...rest }, index) => ({ index, ...rest }));
  };

  const problems = () => {
    const found = [];
    const say = (what, where, detail = '') => found.push({ what, where, detail });
    const { sheet, layer } = stage();
    const top = sheet ?? layer;
    if (!top) return [{ what: 'pusty ekran', where: 'brak warstwy', detail: '' }];
    const text = top.innerText.trim();
    if (/zaciął|got stuck|si è bloccata/.test(text)) say('zacięty ekran', wayTo(top), text.slice(0, 200));
    if (!text && ![...top.querySelectorAll('img, svg, canvas, input')].some(seen)) say('pusty ekran', wayTo(top));
    for (const [, bad] of text.matchAll(/(undefined|\bNaN\b|\[object |Invalid Date|\{[a-zA-Z]+\}|\bnull\b)/g)) say('nieuzupełnione słowo', wayTo(top), `${bad}: ${text.slice(Math.max(0, text.indexOf(bad) - 40), text.indexOf(bad) + 40).replace(/\s+/g, ' ')}`);

    const page = document.scrollingElement;
    if (page.scrollWidth > innerWidth + 1) say('przewijanie w bok', 'cała strona', `${page.scrollWidth} w ${innerWidth}`);
    for (const el of [top, ...top.querySelectorAll('*')]) {
      if (el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1) continue;
      const style = getComputedStyle(el);
      if (!/auto|scroll/.test(style.overflowY) || !/auto|scroll/.test(style.overflowX) || !seen(el)) continue;
      if (el.scrollWidth > el.clientWidth + 1 && el.scrollHeight > el.clientHeight + 1) say('przewijanie w bok', wayTo(el), `${el.scrollWidth} w ${el.clientWidth}`);
    }

    for (const { el, box } of all()) {
      const words = `„${nameOf(el)}”`;
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const scroller = scrollerOf(el);
      if (!sidewaysIn(el) && !clipped(el, x, y) && (box.left < -3 || box.right > innerWidth + 3) && (x < 0 || x > innerWidth || /^(INPUT|TEXTAREA)$/.test(el.tagName))) say('poza ekranem', wayTo(el), `${words} ${Math.round(box.left)}…${Math.round(box.right)}`);
      if (!scroller && !sidewaysIn(el) && !clipped(el, x, y) && (y < 0 || y > innerHeight)) say('poza ekranem', wayTo(el), `${words} y ${Math.round(y)} z ${innerHeight}`);
      if (x < 1 || x > innerWidth - 1 || y < 1 || y > innerHeight - 1 || clipped(el, x, y)) continue;
      const hit = document.elementFromPoint(x, y);
      if (!hit || el.contains(hit) || hit.contains(el) || hit.closest('label')?.control === el || hit.closest('label')?.contains(el)) continue;
      // A big thing may be crossed by a small one and still be easy to touch.
      const free = [[0.25, 0.5], [0.75, 0.5], [0.5, 0.2], [0.5, 0.8], [0.2, 0.2], [0.8, 0.8]].filter(([a, b]) => el.contains(document.elementFromPoint(box.left + box.width * a, box.top + box.height * b))).length;
      if (free >= 2) continue;
      // A word that comes for two seconds ("Skopiowane") goes away by itself.
      if (hit.closest('.k-say')) continue;
      // On a map things lie on each other until it is moved or brought closer.
      if (el.closest('.tmap-room')) continue;
      // Half of a story is one place to tap: what stands on it is meant to be there.
      if (box.width * box.height > (innerWidth * innerHeight) / 5) continue;
      // Under a bar, and the page can still be moved: nothing is lost.
      if (scroller) {
        const before = scroller.scrollTop;
        const room = scroller.getBoundingClientRect();
        const reached = [0.5, 0.35, 0.65].some((part) => {
          scroller.scrollTop = before + y - (room.top + room.height * part);
          const now = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(now.left + now.width / 2, now.top + now.height / 2));
        });
        scroller.scrollTop = before;
        if (reached) continue;
      }
      say('zasłonięte', wayTo(el), `${words} przez ${wayTo(hit)} „${nameOf(hit).slice(0, 30)}”`);
    }
    return found;
  };

  /** How much of the page has changed since the last question: nodes, marks, places, running animations. */
  let changes = 0;
  new MutationObserver((list) => {
    for (const { type, attributeName, target } of list) if (type !== 'attributes' || !/^(data-pressed|data-hot|data-press)$/.test(attributeName ?? '') || target === document.documentElement) changes++;
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  let scrolls = 0;
  addEventListener('scroll', () => scrolls++, { capture: true, passive: true });
  // What is drawn on a canvas changes nothing in the document.
  let paints = 0;
  const { clearRect } = CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.clearRect = function (...box) {
    paints++;
    return clearRect.apply(this, box);
  };
  const pulse = () => ({ changes, scrolls, paints, focus: nameOf(document.activeElement ?? document.body) });
  globalThis.__eye = { hands, problems, pulse, reach: (index) => last[index]?.el };
}
