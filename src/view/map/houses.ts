/**
 * Houses one by one. The tiles glue all the houses of a quarter into one shape, so they could only be painted together. Here each gets
 * its own colour before MapLibre sees them: the bytes of a tile are rewritten, nothing is drawn or parsed twice. What the map never
 * shows (shops, numbers of houses, peaks) is thrown away on the way.
 *
 * Format: https://github.com/mapbox/vector-tile-spec, version 2.
 */
import type { LatLng } from '../api/contract';
import { tilesOf } from './geo';
import { paintedFrom, perMetre, STRIPE_M } from './style';

/** Which of the six colours a house has: counted from how far it is from a point outside the town. */
export function hueFrom(town: LatLng): (corners: Iterable<readonly [x: number, y: number]>) => number {
  const { x: fx, y: fy } = tilesOf(paintedFrom(town));
  const stripe = (STRIPE_M * perMetre(14, town.lat)) / 512;
  return (corners) => {
    let far = Infinity;
    for (const [x, y] of corners) far = Math.min(far, (x - fx) ** 2 + (y - fy) ** 2);
    return Math.floor(Math.sqrt(far) / stripe) % 6;
  };
}

const [VARINT, LENGTH] = [0, 2];
const USELESS = new Set(['poi', 'housenumber', 'mountain_peak', 'aerodrome_label', 'aeroway', 'boundary', 'landcover_grass', 'water_name_line']);

class Out {
  bytes: Uint8Array;
  at = 0;
  constructor(size: number) {
    this.bytes = new Uint8Array(size);
  }
  #room(more: number): void {
    if (this.at + more <= this.bytes.length) return;
    const bigger = new Uint8Array(Math.max(this.bytes.length * 2, this.at + more));
    bigger.set(this.bytes.subarray(0, this.at));
    this.bytes = bigger;
  }
  varint(value: number): void {
    this.#room(10);
    let v = value;
    while (v > 127) {
      this.bytes[this.at++] = (v % 128) | 128;
      v = Math.floor(v / 128);
    }
    this.bytes[this.at++] = v;
  }
  raw(some: Uint8Array): void {
    this.#room(some.length);
    this.bytes.set(some, this.at);
    this.at += some.length;
  }
  field(number: number, some: Uint8Array): void {
    this.varint(number * 8 + LENGTH);
    this.varint(some.length);
    this.raw(some);
  }
  get done(): Uint8Array {
    return this.bytes.subarray(0, this.at);
  }
}

/** Every field of a message: its number, its number value or its bytes, and where it stands with its head. */
function eachField(bytes: Uint8Array, take: (number: number, value: number, body: Uint8Array | null, whole: Uint8Array) => void): void {
  let at = 0;
  const varint = (): number => {
    let [value, shift] = [0, 1];
    for (;;) {
      const byte = bytes[at++]!;
      value += (byte & 127) * shift;
      if (byte < 128) return value;
      shift *= 128;
    }
  };
  while (at < bytes.length) {
    const start = at;
    const key = varint();
    const kind = key & 7;
    if (kind === VARINT) {
      const value = varint();
      take(key >> 3, value, null, bytes.subarray(start, at));
    } else {
      const length = kind === LENGTH ? varint() : kind === 1 ? 8 : 4;
      const body = bytes.subarray(at, at + length);
      at += length;
      take(key >> 3, 0, body, bytes.subarray(start, at));
    }
  }
}

const words = new TextDecoder();
const zigzag = (n: number): number => (n < 0 ? -2 * n - 1 : 2 * n);

/** One glued shape as the houses it is made of. */
function* housesOf(geometry: Uint8Array): Generator<{ corners: [number, number][]; code: number[] }> {
  const code: number[] = [];
  let value = 0;
  let shift = 0;
  for (const byte of geometry) {
    value |= (byte & 127) << shift;
    if (byte < 128) {
      code.push(value >>> 0);
      value = shift = 0;
    } else shift += 7;
  }
  let [x, y] = [0, 0];
  let house: { corners: [number, number][]; code: number[] } | null = null;
  for (let i = 0; i < code.length; ) {
    // One ring: „go there”, „draw so many lines”, „close”.
    const start = i;
    i += 1;
    const step = (): [number, number] => {
      const [a, b] = [code[i++]!, code[i++]!];
      x += (a >> 1) ^ -(a & 1);
      y += (b >> 1) ^ -(b & 1);
      return [x, y];
    };
    const corners = [step()];
    if ((code[i]! & 7) !== 2) return;
    for (let lines = code[i++]! >> 3; lines > 0; lines--) corners.push(step());
    i += 1;
    let area = 0;
    for (let k = 0; k < corners.length; k++) {
      const [a, b] = [corners[k]!, corners[(k + 1) % corners.length]!];
      area += a[0] * b[1] - b[0] * a[1];
    }
    if (area > 0 || !house) {
      if (house) yield house;
      const [first] = corners;
      house = { corners, code: [code[start]!, zigzag(first![0]), zigzag(first![1]), ...code.slice(start + 3, i)] };
    } else for (let k = start; k < i; k++) house.code.push(code[k]!);
  }
  if (house) yield house;
}

/** The number of a house in the new tile says its colour: 0–5. */
export function paintHouses(tile: Uint8Array, at: { z: number; x: number; y: number }, hue: ReturnType<typeof hueFrom>): Uint8Array {
  const out = new Out(tile.length * 2);
  const size = 2 ** (14 - at.z);
  eachField(tile, (number, _, layer, whole) => {
    if (number !== 3 || !layer) return out.raw(whole);
    let name = '';
    let extent = 4096;
    eachField(layer, (n, value, body) => {
      if (n === 1 && body) name = words.decode(body);
      if (n === 5) extent = value;
    });
    if (USELESS.has(name)) return;
    if (name !== 'building') return out.raw(whole);
    const next = new Out(layer.length * 2);
    eachField(layer, (n, _value, feature, field) => {
      if (n !== 2 || !feature) return next.raw(field);
      let tags: Uint8Array | null = null;
      let geometry: Uint8Array | null = null;
      let type = 0;
      eachField(feature, (f, value, body) => {
        if (f === 2) tags = body;
        if (f === 3) type = value;
        if (f === 4) geometry = body;
      });
      if (type !== 3 || !geometry) return next.raw(field);
      for (const { corners, code } of housesOf(geometry)) {
        const one = new Out(code.length * 3 + 24);
        one.varint(8);
        one.varint(hue(corners.map(([x, y]) => [(at.x + x / extent) * size, (at.y + y / extent) * size] as const)));
        if (tags) one.field(2, tags);
        one.varint(24);
        one.varint(3);
        const shape = new Out(code.length * 3);
        for (const word of code) shape.varint(word);
        one.field(4, shape.done);
        next.field(2, one.done);
      }
    });
    out.field(3, next.done);
  });
  return out.done;
}
