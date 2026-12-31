/**
 * Runs inside app.html, before everything else. The code of the app lies in the document in packs: the first
 * one is an ordinary script, the rest is compressed text that the phone does not even read until it is needed.
 *
 *   needs    { pack: [packs it stands on, in the order they must run] }, each as its place in this very list:
 *            it is read at every start, so no name is written twice
 *   __tapi.load(pack, key)   opens a pack and everything below it, then gives one of its modules
 *   __tapi.now(pack, key)    the same at once, for a pack that lies in the document as it is and stands on nothing but the start
 *
 * tools/packs.mjs writes the packs and fills in `needs`.
 */
globalThis.__tapi = ((needs) => {
  const names = Object.keys(needs);
  const makers = {};
  const ready = {};
  const opening = {};

  const run = (id) => {
    if (ready[id]) return ready[id].exports;
    const module = (ready[id] = { exports: {} });
    try {
      makers[id](module, module.exports, (name) => run(name.slice(5)));
    } catch (error) {
      // The next try starts from the beginning, not from half of a module.
      delete ready[id];
      throw error;
    }
    return module.exports;
  };

  /** Styles keep the order they have in the whole app, whichever screen was opened first. */
  const dress = (sheets) => {
    for (const [order, text] of sheets) {
      const style = document.createElement('style');
      style.dataset.css = order;
      style.textContent = text;
      const next = [...document.head.querySelectorAll('style[data-css]')].find((other) => Number(other.dataset.css) > order);
      document.head.insertBefore(style, next ?? null);
    }
  };

  /** The browser reads base64 off the thread that draws. The loop at the end is for one that will not. */
  const bytesOf = async (text) => {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
    try {
      return new Uint8Array(await (await fetch(`data:application/octet-stream;base64,${text}`)).arrayBuffer());
    } catch {
      return Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    }
  };

  const LENGTHS = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  /** What DecompressionStream('deflate') does, by hand (RFC 1950 and 1951): slower, but it needs nothing. */
  const inflate = (data) => {
    let out = new Uint8Array(data.length * 6);
    let size = 0;
    let at = 2;
    let hold = 0;
    let held = 0;
    const need = (count) => {
      for (; held < count; held += 8) hold |= data[at++] << held;
    };
    const drop = (count) => {
      hold >>>= count;
      held -= count;
    };
    const bits = (count) => {
      need(count);
      const value = hold & ((1 << count) - 1);
      drop(count);
      return value;
    };
    /** Every 15 bits that may come → symbol * 16 + the length of its code. */
    const table = (lengths) => {
      const all = new Uint16Array(1 << 15);
      let code = 0;
      for (let length = 1; length < 16; length++, code <<= 1) {
        lengths.forEach((one, symbol) => {
          if (one !== length) return;
          let turned = 0;
          for (let i = 0; i < length; i++) turned |= ((code >> i) & 1) << (length - 1 - i);
          for (; turned < all.length; turned += 1 << length) all[turned] = symbol * 16 + length;
          code++;
        });
      }
      return all;
    };
    const symbol = (codes) => {
      need(15);
      const found = codes[hold & 32767];
      if (!found || at > data.length + 4) throw new Error('a broken pack');
      drop(found & 15);
      return found >> 4;
    };
    const room = (more) => {
      if (size + more <= out.length) return;
      const bigger = new Uint8Array((size + more) * 2);
      bigger.set(out);
      out = bigger;
    };

    for (let last = 0; !last; ) {
      last = bits(1);
      const type = bits(2);
      if (type === 3) throw new Error('a broken pack');
      if (type === 0) {
        // Not compressed: from the next whole byte, its length twice, then the bytes.
        at -= held >> 3;
        hold = held = 0;
        const length = data[at] | (data[at + 1] << 8);
        if (at + 4 + length > data.length) throw new Error('a broken pack');
        room(length);
        out.set(data.subarray(at + 4, at + 4 + length), size);
        at += 4 + length;
        size += length;
        continue;
      }
      let letters = Array.from({ length: 288 }, (_, i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8));
      let steps = Array(30).fill(5);
      if (type === 2) {
        const [many, far, own] = [bits(5) + 257, bits(5) + 1, bits(4) + 4];
        const lengths = Array(19).fill(0);
        for (let i = 0; i < own; i++) lengths[ORDER[i]] = bits(3);
        const codes = table(lengths);
        const all = [];
        while (all.length < many + far) {
          const one = symbol(codes);
          if (one < 16) all.push(one);
          else {
            const again = one === 16 ? all.at(-1) : 0;
            for (let i = one === 16 ? 3 + bits(2) : one === 17 ? 3 + bits(3) : 11 + bits(7); i; i--) all.push(again);
          }
        }
        letters = all.slice(0, many);
        steps = all.slice(many);
      }
      const near = table(letters);
      const back = table(steps);
      for (let one = symbol(near); one !== 256; one = symbol(near)) {
        room(258);
        if (one < 256) out[size++] = one;
        else {
          const length = LENGTHS[one - 257] + (one > 264 && one < 285 ? bits((one - 261) >> 2) : 0);
          const step = symbol(back);
          const extra = step > 3 ? (step >> 1) - 1 : 0;
          const from = size - (extra ? ((2 + (step & 1)) << extra) + bits(extra) : step) - 1;
          if (from < 0) throw new Error('a broken pack');
          for (let i = 0; i < length; i++) out[size++] = out[from + i];
        }
      }
    }
    return out.subarray(0, size);
  };

  const unpack = async (text) => {
    const bytes = await bytesOf(text);
    if (globalThis.DecompressionStream) {
      try {
        return await new Response(new Response(bytes).body.pipeThrough(new DecompressionStream('deflate'))).text();
      } catch {
        // Read by hand below; if the pack itself is broken, that says so.
      }
    }
    return new TextDecoder().decode(inflate(bytes));
  };

  const execute = (id, text) => {
    const script = document.createElement('script');
    script.textContent = text;
    document.head.append(script);
    script.remove();
    if (!makers[id]) throw new Error(`the pack "${id}" did not run`);
  };

  const open = async (id) => {
    const holder = document.getElementById(`pack-${id}`);
    const text = await unpack(holder.textContent);
    if (holder.dataset.kind === 'text') makers[id] = (module) => (module.exports = { __esModule: true, default: text });
    else execute(id, text);
    // Its text is not needed any more.
    holder.remove();
  };

  /** Once per pack; after a failure the next call tries again. */
  const fetchPack = (id) =>
    (opening[id] ??= makers[id]
      ? Promise.resolve()
      : open(id).catch((error) => {
          delete opening[id];
          throw error;
        }));

  /** Whoever asks for a picture turns it into bytes at once: one picture in one task, not a whole screen of them in one long one. */
  let line = Promise.resolve();
  const turn = () => (line = line.then(() => new Promise((go) => setTimeout(go))));

  return {
    define(id, sheets, maker) {
      dress(sheets);
      makers[id] = maker;
    },
    run,
    now(id, key) {
      if (!makers[id]) {
        const holder = document.getElementById(`pack-${id}`);
        execute(id, holder.textContent);
        holder.remove();
      }
      return run(id)[key];
    },
    async load(id, key) {
      if (!ready[id]) await Promise.all([...needs[id].map((place) => names[place]), id].map(fetchPack));
      const module = run(id)[key];
      const { default: main } = module;
      if (typeof main === 'string' && main.startsWith('data:image/')) await turn();
      return module;
    },
  };
})(__NEEDS__);
