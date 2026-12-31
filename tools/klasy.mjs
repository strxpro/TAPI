/**
 * One class, one owner. All stylesheets end up in one document and stay there once a screen has been open, so the same
 * name described in two folders that know nothing of each other breaks the screen opened second: the notification
 * preview of the panel once took the width and the place of a phone drawn in the greeting.
 *
 * A folder may add to a class of another one when its screens load that stylesheet too: then it is meant.
 * `kit`, `shell`, `theme` and the like are everybody's; there only a bare second description counts.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const FEATURE = /^src\/view\/(guest|biz|admin)\//;

/** A list of selectors cut at its own commas, not at those inside `:is(…)`. */
function selectorsOf(list) {
  const flat = [];
  let depth = 0;
  let one = '';
  for (const sign of list) {
    if (sign === '(') depth += 1;
    if (sign === ')') depth -= 1;
    if (sign === ',' && !depth) {
      flat.push(one);
      one = '';
    } else one += sign;
  }
  return [...flat, one].map((text) => text.trim()).filter(Boolean);
}

/**
 * The classes a stylesheet speaks about as its own: the ones a selector begins with (`.a`, `.a > b`, not `.mine .a`).
 * The value says whether a rule describes the class alone (`.a { }`).
 */
export function classesOf(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)|"[^"]*"|'[^']*'/g, '');
  const found = new Map();
  for (const [, list] of text.matchAll(/([^{};]+)\{/g)) {
    if (list.trim().startsWith('@')) continue;
    for (const one of selectorsOf(list)) {
      const [, name, rest] = /^\.(-?[a-z_][\w-]*)([\s\S]*)$/i.exec(one) ?? [];
      // `.a.b` is one element that carries both: a guest in somebody's class, not its owner.
      if (name && !/^(\[[^\]]*\]|:[\w-]+(\([^)]*\))?)*\./.test(rest)) found.set(name, found.get(name) || !rest);
    }
  }
  return found;
}

/** @returns {{ name: string, files: [string, string] }[]} names described twice by people who did not know it */
export function sharedNames(metafile, read) {
  const imports = (file) => (metafile.inputs[file]?.imports ?? []).filter(({ kind, external }) => !external && kind !== 'dynamic-import').map(({ path }) => path);
  const reach = new Map();
  const below = (file) => {
    if (reach.has(file)) return reach.get(file);
    const seen = new Set([file]);
    for (const one of seen) for (const next of imports(one)) seen.add(next);
    reach.set(file, seen);
    return seen;
  };
  const loaders = new Map();
  for (const file of Object.keys(metafile.inputs)) {
    for (const path of imports(file)) if (path.endsWith('.css')) loaders.set(path, [...(loaders.get(path) ?? []), file]);
  }
  const sheets = [...loaders.keys()].filter((file) => file.startsWith('src/view/')).sort();
  const known = (a, b) => [[a, b], [b, a]].some(([one, other]) => loaders.get(one).some((file) => below(file).has(other)));

  const owners = new Map();
  for (const file of sheets) for (const [name, bare] of classesOf(read(file))) owners.set(name, [...(owners.get(name) ?? []), { file, bare }]);
  const found = [];
  for (const [name, list] of owners) {
    for (const [i, a] of list.entries()) {
      for (const b of list.slice(i + 1)) {
        if (dirname(a.file) === dirname(b.file)) continue;
        if (!FEATURE.test(a.file) || !FEATURE.test(b.file)) {
          if (a.bare && b.bare) found.push({ name, files: [a.file, b.file] });
          continue;
        }
        // Both add to a class of a third one, which both have: neither is its owner.
        const owned = list.some(({ file, bare }) => bare && file !== a.file && file !== b.file && [a, b].every((one) => !FEATURE.test(file) || known(one.file, file)));
        if (!owned && !known(a.file, b.file)) found.push({ name, files: [a.file, b.file] });
      }
    }
  }
  return found;
}

export const readFrom = (root) => (file) => readFileSync(join(root, file), 'utf8');
