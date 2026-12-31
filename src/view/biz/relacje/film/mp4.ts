/**
 * Reads the film a phone made and writes it anew. Written anew it starts at once (the index stands in front), what was cut away
 * is really not in it, and neither are the place, the date and the extra tracks the camera of the phone adds.
 * Pictures: H.264 and HEVC. Sound: AAC. Everything a phone records.
 */
export interface Sample {
  at: number;
  size: number;
  /** In the clock of the track. `show` can stand before `start` of an earlier one: pictures lie in the order they are decoded. */
  start: number;
  length: number;
  show: number;
  key: boolean;
}
interface Track {
  clock: number;
  samples: Sample[];
}
export interface Pictures extends Track {
  /** What a decoder wants to hear. */
  codec: string;
  /** `avcC` or `hvcC`, without its header. */
  setup: Uint8Array;
  width: number;
  height: number;
  turn: 0 | 90 | 180 | 270;
  /** The entry of the codec as it was, for a film that is only cut. */
  entry: Uint8Array;
}
export interface Sound extends Track {
  setup: Uint8Array;
  channels: number;
  rate: number;
}
export interface Movie {
  bytes: Uint8Array;
  seconds: number;
  pictures: Pictures;
  sound: Sound | null;
}

interface Box {
  type: string;
  from: number;
  to: number;
}

const four = (view: DataView, at: number) => String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));

function* boxes(view: DataView, from: number, to: number): Generator<Box> {
  let at = from;
  while (at + 8 <= to) {
    let size = view.getUint32(at);
    let head = 8;
    if (size === 1 && at + 16 <= to) {
      size = Number(view.getBigUint64(at + 8));
      head = 16;
    } else if (size === 0) size = to - at;
    if (size < head) return;
    yield { type: four(view, at + 4), from: at + head, to: Math.min(to, at + size) };
    at += size;
  }
}
const box = (view: DataView, inside: { from: number; to: number } | null, ...path: string[]): Box | null => {
  let now = inside as Box | null;
  for (const type of path) {
    if (!now) return null;
    now = [...boxes(view, now.from, now.to)].find((one) => one.type === type) ?? null;
  }
  return now;
};

/** `[count, value]` runs, unrolled. */
function runs(view: DataView, table: Box | null, signed = false): number[] {
  if (!table) return [];
  const all: number[] = [];
  for (let i = 0, n = view.getUint32(table.from + 4); i < n; i++) {
    const at = table.from + 8 + i * 8;
    const value = signed ? view.getInt32(at + 4) : view.getUint32(at + 4);
    for (let left = view.getUint32(at); left > 0; left--) all.push(value);
  }
  return all;
}

function samplesOf(view: DataView, table: Box): Sample[] {
  const inTable = (type: string) => box(view, table, type);
  const [stsz, stsc] = [inTable('stsz'), inTable('stsc')];
  const [stco, co64] = [inTable('stco'), inTable('co64')];
  const chunks = stco ?? co64;
  if (!stsz || !stsc || !chunks) return [];
  const same = view.getUint32(stsz.from + 4);
  const count = view.getUint32(stsz.from + 8);
  const lengths = runs(view, inTable('stts'));
  const delays = runs(view, inTable('ctts'), true);
  const stss = inTable('stss');
  const keys = stss ? new Set(Array.from({ length: view.getUint32(stss.from + 4) }, (_, i) => view.getUint32(stss.from + 8 + i * 4) - 1)) : null;
  const all: Sample[] = [];
  let start = 0;
  let group = 0;
  const groups = view.getUint32(stsc.from + 4);
  for (let chunk = 0, chunkCount = view.getUint32(chunks.from + 4); chunk < chunkCount && all.length < count; chunk++) {
    while (group + 1 < groups && view.getUint32(stsc.from + 8 + (group + 1) * 12) <= chunk + 1) group++;
    let at = stco ? view.getUint32(stco.from + 8 + chunk * 4) : Number(view.getBigUint64(chunks.from + 8 + chunk * 8));
    for (let left = view.getUint32(stsc.from + 12 + group * 12); left > 0 && all.length < count; left--) {
      const i = all.length;
      const size = same || view.getUint32(stsz.from + 12 + i * 4);
      const length = lengths[i] ?? lengths.at(-1) ?? 0;
      all.push({ at, size, start, length, show: start + (delays[i] ?? 0), key: !keys || keys.has(i) });
      at += size;
      start += length;
    }
  }
  return all;
}

/** Where the picture of the track really starts, in its own clock. */
function shift(view: DataView, trak: Box): number {
  const list = box(view, trak, 'edts', 'elst');
  if (!list) return 0;
  const wide = view.getUint8(list.from) === 1;
  for (let i = 0, n = view.getUint32(list.from + 4); i < n; i++) {
    const at = list.from + 8 + i * (wide ? 20 : 12);
    const media = wide ? Number(view.getBigInt64(at + 8)) : view.getInt32(at + 4);
    if (media >= 0) return media;
  }
  return 0;
}

const hex = (n: number) => n.toString(16).padStart(2, '0');

function codecOf(type: string, setup: Uint8Array): string {
  const [, a = 0, b = 0, c = 0] = setup;
  if (type.startsWith('avc')) return `avc1.${hex(a)}${hex(b)}${hex(c)}`;
  let marks = 0;
  for (let i = 0; i < 32; i++) if ((((setup[2 + (i >> 3)] ?? 0) >> (7 - (i & 7))) & 1) === 1) marks |= 1 << i;
  const rest = [...setup.subarray(6, 12)];
  while (rest.length && rest.at(-1) === 0) rest.pop();
  return [`${type}.${['', 'A', 'B', 'C'][a >> 6]}${a & 31}`, (marks >>> 0).toString(16), `${a & 32 ? 'H' : 'L'}${setup[12] ?? 93}`, ...rest.map((n) => n.toString(16).toUpperCase())].join('.');
}

/** The few bytes that say how the sound is coded, out of `esds`. */
function soundSetup(bytes: Uint8Array, from: number, to: number): Uint8Array | null {
  let at = from + 4;
  while (at < to) {
    const tag = bytes[at++];
    let size = 0;
    for (let more = true; more && at < to;) {
      const byte = bytes[at++] ?? 0;
      size = (size << 7) | (byte & 127);
      more = byte > 127;
    }
    if (tag === 5) return bytes.slice(at, at + size);
    // Into the one that describes the stream and the one that describes its decoder, over anything else.
    if (tag === 3) at += 3;
    else if (tag === 4) at += 13;
    else at += size;
  }
  return null;
}

/** `null` = not a film this app can take. Throws nothing: a broken file is the same answer. */
export function readMovie(bytes: Uint8Array): Movie | null {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const moov = box(view, { from: 0, to: bytes.length }, 'moov');
    if (!moov) return null;
    let pictures: Pictures | null = null;
    let sound: Sound | null = null;
    for (const trak of boxes(view, moov.from, moov.to)) {
      if (trak.type !== 'trak') continue;
      const media = box(view, trak, 'mdia');
      const handler = box(view, media, 'hdlr');
      const head = box(view, media, 'mdhd');
      const table = box(view, media, 'minf', 'stbl');
      const list = box(view, table, 'stsd');
      const track = box(view, trak, 'tkhd');
      if (!handler || !head || !table || !list || !track) continue;
      const kind = four(view, handler.from + 8);
      const clock = view.getUint32(head.from + (view.getUint8(head.from) === 1 ? 20 : 12));
      const entry = [...boxes(view, list.from + 8, list.to)][0];
      if (!entry || !clock) continue;
      const read = () => {
        const off = shift(view, trak);
        return samplesOf(view, table).map((one) => ({ ...one, start: one.start - off, show: one.show - off }));
      };
      if (kind === 'vide' && !pictures && /^(avc1|avc3|hvc1|hev1)$/.test(entry.type)) {
        const inside = { from: entry.from + 78, to: entry.to };
        const setup = box(view, inside, entry.type.startsWith('avc') ? 'avcC' : 'hvcC');
        if (!setup) continue;
        const sheet = track.from + (view.getUint8(track.from) === 1 ? 52 : 40);
        const [a, b] = [view.getInt32(sheet), view.getInt32(sheet + 4)];
        const held = bytes.slice(setup.from, setup.to);
        pictures = {
          clock, samples: read(), codec: codecOf(entry.type, held), setup: held, entry: bytes.slice(entry.from - 8, entry.to),
          width: view.getUint16(entry.from + 24), height: view.getUint16(entry.from + 26), turn: b > 0 ? 90 : b < 0 ? 270 : a < 0 ? 180 : 0,
        };
      } else if (kind === 'soun' && !sound && entry.type === 'mp4a') {
        // The camera of the iPhone writes the older form of the entry, with the setup one box deeper.
        const old = view.getUint16(entry.from + 8);
        const inside = { from: entry.from + 28 + (old === 1 ? 16 : old === 2 ? 36 : 0), to: entry.to };
        const esds = box(view, inside, 'esds') ?? box(view, inside, 'wave', 'esds');
        const setup = esds && soundSetup(bytes, esds.from, esds.to);
        if (setup?.length) sound = { clock, samples: read(), setup, channels: view.getUint16(entry.from + 16), rate: clock };
      }
    }
    if (!pictures?.samples.length || !pictures.width || !pictures.height) return null;
    const last = pictures.samples.reduce((end, { show, length }) => Math.max(end, show + length), 0);
    return { bytes, seconds: last / pictures.clock, pictures, sound: sound?.samples.length ? sound : null };
  } catch {
    return null;
  }
}

/* ── writing ── */

type Part = number[] | Uint8Array;
const u16 = (n: number) => [(n >> 8) & 255, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const zeros = (n: number): number[] => Array<number>(n).fill(0);
const join = (parts: readonly Part[]): Uint8Array => {
  const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
};
const put = (type: string, ...parts: Part[]): Uint8Array => {
  const body = join(parts);
  return join([u32(body.length + 8), [...type].map((c) => c.charCodeAt(0)), body]);
};
const TURNED = {
  0: [0x10000, 0, 0, 0x10000], 90: [0, 0x10000, -0x10000, 0], 180: [-0x10000, 0, 0, -0x10000], 270: [0, -0x10000, 0x10000, 0],
} as const;
const sheetOf = (turn: Pictures['turn']) => {
  const [a, b, c, d] = TURNED[turn];
  return [...u32(a), ...u32(b), ...u32(0), ...u32(c), ...u32(d), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];
};

/** Packs equal neighbours: `[count, value]`. */
function packed(values: readonly number[]): number[] {
  const all: [number, number][] = [];
  for (const value of values) {
    const last = all.at(-1);
    if (last?.[1] === value) last[0]++;
    else all.push([1, value]);
  }
  return [...u32(all.length), ...all.flatMap(([count, value]) => [...u32(count), ...u32(value)])];
}

export interface Piece {
  data: Uint8Array;
  start: number;
  length: number;
  show: number;
  key: boolean;
}
export interface PictureTrack {
  entry: Uint8Array;
  clock: number;
  pieces: Piece[];
  width: number;
  height: number;
  turn: Pictures['turn'];
}
export type SoundTrack = Pick<Sound, 'setup' | 'channels' | 'rate' | 'clock'> & { pieces: Piece[] };

/** The entry of H.264 pictures that were made here. */
export const avcEntry = (setup: Uint8Array, width: number, height: number) =>
  put('avc1', zeros(6), u16(1), zeros(16), u16(width), u16(height), u32(0x480000), u32(0x480000), zeros(4), u16(1), zeros(32), u16(24), u16(0xffff), put('avcC', setup));

const soundEntry = ({ setup, channels, rate }: SoundTrack) => {
  const told = (tag: number, ...parts: Part[]) => {
    const body = join(parts);
    return join([[tag, body.length], body]);
  };
  return put('mp4a', zeros(6), u16(1), zeros(8), u16(channels), u16(16), zeros(4), u32((rate & 0xffff) * 65536),
    put('esds', zeros(4), told(3, u16(1), [0], told(4, [0x40, 0x15], zeros(11), told(5, setup)), told(6, [2]))));
};

const MOVIE_CLOCK = 1000;

export function writeMovie(pictures: PictureTrack, sound: SoundTrack | null): Blob {
  const tracks = [pictures, ...(sound ? [sound] : [])];
  const long = tracks.map(({ clock, pieces }) => pieces.reduce((end, { show, length }) => Math.max(end, show + length), 0) / clock);
  const make = (offsets: readonly number[]) => put('moov',
    put('mvhd', zeros(12), u32(MOVIE_CLOCK), u32(Math.round(Math.max(...long) * MOVIE_CLOCK)), u32(0x10000), u16(0x100), zeros(10), sheetOf(0), zeros(24), u32(tracks.length + 1)),
    ...tracks.map((track, i) => {
      const { clock, pieces } = track;
      const seen = 'entry' in track;
      const lasts = pieces.reduce((sum, { length }) => sum + length, 0);
      const first = pieces[0]?.start ?? 0;
      let at = first;
      // Never before zero: older players read the delay as a number without a sign.
      const waits = pieces.map(({ show, length }) => {
        const wait = show - at;
        at += length;
        return wait;
      });
      const least = Math.min(...waits);
      const delays = waits.map((wait) => wait - least);
      const skipped = -(first + least);
      return put('trak',
        put('tkhd', [0, 0, 0, 3], zeros(8), u32(i + 1), zeros(4), u32(Math.round((long[i] ?? 0) * MOVIE_CLOCK)), zeros(12), u16(seen ? 0 : 0x100), zeros(2), sheetOf(seen ? track.turn : 0),
          u32(seen ? track.width * 65536 : 0), u32(seen ? track.height * 65536 : 0)),
        put('edts', put('elst', zeros(4), u32(1), u32(Math.round((long[i] ?? 0) * MOVIE_CLOCK)), u32(Math.max(0, skipped)), u32(0x10000))),
        put('mdia',
          put('mdhd', zeros(12), u32(clock), u32(lasts), u16(0x55c4), zeros(2)),
          put('hdlr', zeros(8), [...(seen ? 'vide' : 'soun')].map((c) => c.charCodeAt(0)), zeros(13)),
          put('minf',
            seen ? put('vmhd', [0, 0, 0, 1], zeros(8)) : put('smhd', zeros(8)),
            put('dinf', put('dref', zeros(4), u32(1), put('url ', [0, 0, 0, 1]))),
            put('stbl',
              put('stsd', zeros(4), u32(1), seen ? track.entry : soundEntry(track)),
              put('stts', zeros(4), packed(pieces.map(({ length }) => length))),
              ...(delays.some(Boolean) ? [put('ctts', zeros(4), packed(delays))] : []),
              ...(seen ? [put('stss', zeros(4), u32(pieces.filter(({ key }) => key).length), pieces.flatMap(({ key }, n) => (key ? u32(n + 1) : [])))] : []),
              put('stsc', zeros(4), u32(1), u32(1), u32(pieces.length), u32(1)),
              put('stsz', zeros(8), u32(pieces.length), pieces.flatMap(({ data }) => u32(data.length))),
              put('stco', zeros(4), u32(1), u32(offsets[i] ?? 0))))));
    }));
  const head = put('ftyp', [...'isom'].map((c) => c.charCodeAt(0)), u32(0x200), [...'isomiso2avc1mp41'].map((c) => c.charCodeAt(0)));
  const sizes = tracks.map(({ pieces }) => pieces.reduce((sum, { data }) => sum + data.length, 0));
  const start = head.length + make([0, 0]).length + 8;
  const index = make([start, start + (sizes[0] ?? 0)]);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  const parts = [head, index, new Uint8Array([...u32(total + 8), ...[...'mdat'].map((c) => c.charCodeAt(0))]), ...tracks.flatMap(({ pieces }) => pieces.map(({ data }) => data))];
  return new Blob(parts as BlobPart[], { type: 'video/mp4' });
}

const pieceOf = (bytes: Uint8Array, zero: number) => ({ at, size, start, length, show, key }: Sample): Piece =>
  ({ data: bytes.subarray(at, at + size), start: start - zero, length, show: show - zero, key });

/** The sound between two moments, moved so that the first moment is zero, to a hundredth of a second. */
export function soundBetween({ clock, samples }: Sound, bytes: Uint8Array, from: number, to: number): Piece[] {
  const [zero, end] = [Math.round(from * clock), Math.round(to * clock)];
  return samples.filter(({ show, length }) => show + length / 2 >= zero && show < end).map(pieceOf(bytes, zero));
}

/** The pictures a decoder needs to show everything between two moments: from the key before, and with the ones the last leans on. */
export function picturesBetween({ clock, samples }: Pictures, from: number, to: number): Sample[] {
  const [zero, end] = [Math.round(from * clock), Math.round(to * clock)];
  const first = samples.findLastIndex(({ key, show }) => key && show <= zero);
  const last = samples.findLastIndex(({ show }) => show < end);
  return samples.slice(Math.max(0, first), last + 1);
}

/** Cuts without touching a picture. Starts at the key at or before `from`. */
export function cut({ bytes, pictures, sound }: Movie, from: number, to: number): { file: Blob; seconds: number } {
  const taken = picturesBetween(pictures, from, to);
  const zero = taken[0]?.show ?? 0;
  const pieces = taken.filter(({ show }) => show >= zero).map(pieceOf(bytes, zero));
  const seconds = pieces.reduce((end, { show, length }) => Math.max(end, show + length), 0) / pictures.clock;
  const heard = sound && { ...sound, pieces: soundBetween(sound, bytes, zero / pictures.clock, zero / pictures.clock + seconds) };
  return { file: writeMovie({ ...pictures, pieces }, heard?.pieces.length ? heard : null), seconds };
}
