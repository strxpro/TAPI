/**
 * The ice (ice.ts) inside the canvas of the live map, so it can never lag behind it, and the moment it breaks: cracks run out from the
 * place, the plates fall to pieces one after another and drop out of the picture, and the town under them has its colours.
 *
 * Plates stand still in the memory of the graphics; a small table says which of them are gone. Only the pieces that fall now are sent anew,
 * once, and move by themselves: the shader knows when each of them cracks and when it lets go.
 *
 * Works on a flat map with north up, which is the only view CityMap allows.
 */
import type { CustomLayerInterface, Map as MapLibre } from 'maplibre-gl';
import type { LatLng } from '../api/contract';
import { bevelAt, cellOf, edges, gapAt, iceScale, keyOf, lightOn, linesAt, LINES_FROM, LOOK, metresFrom, PLATE_M, plateAt, REPEAT, thickness, toneOf, TOOTH } from './ice';

export interface IcePaint {
  color: string;
  crack: string;
  side: string;
  /** 0–1. How much of the town the ice hides. */
  opacity: number;
}

/** Any CSS colour as 0–1 numbers. */
export function rgb(css: string): [number, number, number] {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  if (!pen) return [0.5, 0.5, 0.5];
  pen.fillStyle = css;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/** The table of plates: so many on a side, moved along with the view. */
const TABLE = 256;
/** Of the whole time of a break: how far the cracks and the falling are at the edge, and how long one piece falls. */
const WAVE = { crack: 0.17, first: 0.17, last: 0.6, luck: 0.09, fall: 0.31 } as const;
/** Numbers of one corner of a piece: place, middle of the piece, way out, crack, fall, luck, which corner, tone of the plate, light on its side. */
const PIECE = 12;
const RIM = 5;

const PLACE = `
uniform vec2 origin; uniform vec2 size; uniform float scale;
vec4 put(vec2 metres, vec2 px) { return vec4((origin + metres * scale + px) / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.); }`;
/** The middle of a plate is the first corner of each of its pieces, the other two lie on its rim. */
const PLATE_VS = `#version 300 es
in vec2 at; in vec4 cell; ${PLACE}
uniform vec2 shift; uniform ivec2 table; uniform highp sampler2D gone;
out vec3 way; out vec3 state; flat out vec2 own;
void main() {
  own = (cell.zw - 128.) / 127.;
  ivec2 here = ivec2(cell.xy + shift) - table;
  float open = any(lessThan(here, ivec2(0))) || any(greaterThanEqual(here, ivec2(${TABLE}))) ? 0. : texelFetch(gone, here, 0).r;
  int corner = gl_VertexID % 3;
  way = vec3(corner == 0, corner == 1, corner == 2); state = vec3(0.);
  gl_Position = open > .5 ? vec4(2., 2., 2., 1.) : put(at * .1 + shift * ${PLATE_M.toFixed(1)}, vec2(0.));
}`;
const PIECE_VS = `#version 300 es
in vec2 at; in vec2 middle; in vec2 out_; in vec4 when; in vec2 looks; ${PLACE}
uniform float now; uniform float fall; uniform float calm; uniform float plate;
out vec3 way; out vec3 state; flat out vec2 own;
void main() {
  own = looks;
  float cracked = clamp((now - when.x) / .09, 0., 1.);
  float t = clamp((now - when.y) / fall, 0., 1.);
  float luck = when.z;
  int corner = int(when.w + .5);
  way = vec3(corner == 0, corner == 1, corner == 2);
  // It has cracked, so it holds a little less.
  vec2 arm = (at - middle) * (1. - .045 * cracked) * mix(1. - .4 * t, 1., calm);
  float turn = (luck - .5) * 3.2 * t * (1. - calm);
  arm = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * arm;
  // Tips over while it falls.
  float tip = (luck * 7.) * 6.28;
  vec2 axis = vec2(cos(tip), sin(tip));
  arm -= axis * dot(arm, axis) * (1. - cos(t * 1.9)) * (1. - calm);
  vec2 away = out_ * (3. * cracked + 26. * t) * (1. - calm);
  vec2 px = vec2(0., plate * (.95 * t * t - .22 * sin(3.14 * min(1., t * 2.2)) * luck)) * (1. - calm);
  state = vec3(cracked, t, exp(-pow((t - .1 - .16 * luck) / .085, 2.)) * step(.001, t) * (1. - calm));
  gl_Position = put(middle + arm + away, px);
}`;
const n = (value: number): string => value.toFixed(3);
const ICE_FS = `#version 300 es
precision highp float;
in vec3 way; in vec3 state; flat in vec2 own; out vec4 color;
uniform vec3 paint; uniform vec3 crack; uniform vec3 under; uniform float opacity; uniform float lines; uniform float gap; uniform float bevel; uniform float ratio;
void lay(vec3 top, float strength) { color = vec4(mix(color.rgb, top, strength), mix(color.a, 1., strength)); }
void main() {
  vec3 far = way / max(fwidth(way), vec3(1e-5)) / ratio;
  float soft = .5 / ratio;
  float seen = lines * (1. - state.y);
  float alpha = min(1., opacity * (1. + .25 * state.x) * (1. - state.y * state.y));
  color = vec4(paint * alpha, alpha);
  lay(own.x > 0. ? crack : under, seen * abs(own.x) * (own.x > 0. ? ${n(LOOK.lighter)} : ${n(LOOK.darker)}));
  float side = 1. - smoothstep(bevel - soft, bevel + soft, far.x);
  lay(own.y > 0. ? crack : under, seen * side * abs(own.y) * (own.y > 0. ? ${n(LOOK.light)} : ${n(LOOK.shade)}));
  lay(under, seen * (1. - smoothstep(gap - soft, gap + soft, far.x)) * ${n(LOOK.gap)});
  float inside = 1. - smoothstep(.7 - soft, .7 + soft, min(far.y, far.z));
  lay(crack, inside * state.x * (1. - state.y));
  lay(crack, state.z * .75);
}`;
/** 0: the bright rim, 1: the side of the ice, 2: its shadow on the town, 3: a tooth of a broken plate. */
const RIM_VS = `#version 300 es
in vec2 at; in vec2 push; in float side; ${PLACE}
uniform float thick; out float tone;
void main() { tone = side; gl_Position = put(at, side > .5 ? push * thick : push); }`;
const RIM_FS = `#version 300 es
precision highp float;
in float tone; out vec4 color; uniform vec3 crack; uniform vec3 under; uniform vec3 paint;
void main() {
  vec3 what = tone < .5 ? crack : tone < 2.5 ? under : paint;
  float alpha = tone < 1.5 ? 1. : tone < 2.5 ? ${n(LOOK.drop)} : ${n(TOOTH)};
  color = vec4(what * alpha, alpha);
}`;
/** From high above: no plates, only what is open and what is not. */
const FAR_VS = `#version 300 es
in vec2 corner; out vec2 uv;
void main() { uv = corner * vec2(.5, -.5) + .5; gl_Position = vec4(corner, 0., 1.); }`;
const FAR_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
uniform vec2 origin; uniform vec2 size; uniform float scale; uniform ivec2 table; uniform highp sampler2D gone;
uniform vec3 paint; uniform float opacity;
void main() {
  vec2 cell = (uv * size - origin) / scale / ${PLATE_M.toFixed(1)} - vec2(table);
  float open = smoothstep(.35, .65, texture(gone, cell / ${TABLE.toFixed(1)}).r);
  float alpha = opacity * (1. - open);
  color = vec4(paint * alpha, alpha);
}`;

type Uniform = (name: string) => WebGLUniformLocation | null;
interface Tool {
  use: WebGLProgram;
  array: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
  uniform: Uniform;
}
type Attribute = [name: string, size: number, type: 'FLOAT' | 'SHORT' | 'UNSIGNED_BYTE', stride: number, offset: number];

function tool(gl: WebGL2RenderingContext, vs: string, fs: string, attributes: readonly Attribute[]): Tool {
  const use = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('ice: no shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(use, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(use);
  if (!gl.getProgramParameter(use, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`ice: ${gl.getProgramInfoLog(use) ?? ''}`);
  const array = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (const [name, size, type, stride, offset] of attributes) {
    const where = gl.getAttribLocation(use, name);
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, size, gl[type], false, stride, offset);
  }
  gl.bindVertexArray(null);
  const known = new Map<string, WebGLUniformLocation | null>();
  const uniform: Uniform = (name) => {
    if (!known.has(name)) known.set(name, gl.getUniformLocation(use, name));
    return known.get(name) ?? null;
  };
  return { use, array, buffer, uniform };
}

/** −1…1 in one byte. */
const byte = (value: number): number => Math.round(128 + 127 * value);
/** All plates of the pattern: x and y in decimetres, the square of the plate, its tone and the light on this side. Eight bytes for a corner. */
function pattern(): { data: ArrayBuffer; count: number } {
  const plates = Array.from({ length: REPEAT * REPEAT }, (_, id) => ({ i: id % REPEAT, j: Math.floor(id / REPEAT), plate: plateAt(id % REPEAT, Math.floor(id / REPEAT)) }));
  const count = plates.reduce((sum, { plate }) => sum + (plate.rim.length / 2) * 3, 0);
  const data = new ArrayBuffer(count * 8);
  const [places, bytes] = [new Int16Array(data), new Uint8Array(data)];
  let n = 0;
  for (const { i, j, plate } of plates) {
    const tone = byte(toneOf(plate.luck));
    const corner = (x: number, y: number, light: number) => {
      places[n * 4] = Math.round((i * PLATE_M + x) * 10);
      places[n * 4 + 1] = Math.round((j * PLATE_M + y) * 10);
      bytes[n * 8 + 4] = i;
      bytes[n * 8 + 5] = j;
      bytes[n * 8 + 6] = tone;
      bytes[n * 8 + 7] = light;
      n += 1;
    };
    for (let k = 0; k < plate.rim.length; k += 2) {
      const next = (k + 2) % plate.rim.length;
      const side = [plate.rim[k]!, plate.rim[k + 1]!, plate.rim[next]!, plate.rim[next + 1]!] as const;
      const light = byte(lightOn(...side));
      corner(plate.x, plate.y, light);
      corner(side[0], side[1], light);
      corner(side[2], side[3], light);
    }
  }
  return { data, count };
}

interface Break {
  keys: Set<number>;
  start: number;
  ms: number;
  calm: boolean;
  /** When each plate lets go, 0–1 of the time. */
  falls: Map<number, number>;
  done: () => void;
  data: Float32Array;
}

interface Kit {
  gl: WebGL2RenderingContext;
  plate: Tool;
  piece: Tool;
  rim: Tool;
  far: Tool;
  corners: number;
  table: WebGLTexture;
}

export class IceLayer implements CustomLayerInterface {
  readonly id = 'fog';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;

  private map: MapLibre | null = null;
  private kit: Kit | null = null;
  private paint: { color: number[]; crack: number[]; side: number[]; opacity: number };
  private readonly anchor: LatLng;
  private open: ReadonlySet<number> = new Set();
  private breaks: Break[] = [];
  /** The corner of the table, in plates from the anchor. */
  private table: [number, number] | null = null;
  private stale = true;
  private rims = 0;

  constructor(anchor: LatLng, paint: IcePaint) {
    this.anchor = anchor;
    this.paint = this.readPaint(paint);
  }

  private readPaint = ({ color, crack, side, opacity }: IcePaint) => ({ color: rgb(color), crack: rgb(crack), side: rgb(side), opacity });

  setPaint(paint: IcePaint): void {
    this.paint = this.readPaint(paint);
    this.map?.triggerRepaint();
  }

  setOpen(open: ReadonlySet<number>): void {
    if (open === this.open) return;
    this.open = open;
    this.changed();
  }

  /** Those plates that are still whole crack and fall, the nearest to `from` first. Resolves when the last one is gone; they stay open. */
  breakUp(plates: ReadonlySet<number>, from: LatLng, ms: number, calm: boolean): Promise<void> {
    const keys = new Set([...plates].filter((key) => !this.isGone(key)));
    if (!keys.size) return Promise.resolve();
    const { x, y } = metresFrom(this.anchor)(from);
    const all = [...keys].map((key) => {
      const [i, j] = cellOf(key);
      const plate = plateAt(i, j);
      return { key, i, j, plate, far: Math.hypot(i * PLATE_M + plate.x - x, j * PLATE_M + plate.y - y) };
    });
    const reach = Math.max(PLATE_M, ...all.map(({ far }) => far));
    const falls = new Map<number, number>();
    const numbers: number[] = [];
    for (const { key, i, j, plate, far } of all) {
      const cracks = calm ? 0 : (far / reach) * WAVE.crack;
      const lets = calm ? 0 : WAVE.first + (far / reach) * (WAVE.last - WAVE.first - WAVE.luck) + plate.luck * WAVE.luck;
      falls.set(key, lets);
      const [ox, oy] = [i * PLATE_M, j * PLATE_M];
      for (let k = 0; k < plate.rim.length; k += 2) {
        const next = (k + 2) % plate.rim.length;
        const corners = [plate.x, plate.y, plate.rim[k]!, plate.rim[k + 1]!, plate.rim[next]!, plate.rim[next + 1]!];
        const [mx, my] = [ox + (corners[0]! + corners[2]! + corners[4]!) / 3, oy + (corners[1]! + corners[3]! + corners[5]!) / 3];
        const away = Math.hypot(mx - x, my - y) || 1;
        const luck = (plate.luck * 7 + k * 0.37) % 1;
        const light = lightOn(corners[2]!, corners[3]!, corners[4]!, corners[5]!);
        for (let c = 0; c < 3; c++) numbers.push(ox + corners[c * 2]!, oy + corners[c * 2 + 1]!, mx, my, (mx - x) / away, (my - y) / away, cracks, lets + luck * 0.05, luck, c, toneOf(plate.luck), light);
      }
    }
    return new Promise((done) => {
      this.breaks.push({ keys, start: performance.now(), ms, calm, falls, done, data: new Float32Array(numbers) });
      this.changed();
    });
  }

  private isGone = (key: number): boolean => this.open.has(key) || this.breaks.some(({ keys }) => keys.has(key));

  private changed(): void {
    this.stale = true;
    this.map?.triggerRepaint();
  }

  onAdd(map: MapLibre, gl: WebGL2RenderingContext): void {
    this.map = map;
    const { data, count } = pattern();
    const plate = tool(gl, PLATE_VS, ICE_FS, [['at', 2, 'SHORT', 8, 0], ['cell', 4, 'UNSIGNED_BYTE', 8, 4]]);
    gl.bindBuffer(gl.ARRAY_BUFFER, plate.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const piece = tool(gl, PIECE_VS, ICE_FS, [['at', 2, 'FLOAT', PIECE * 4, 0], ['middle', 2, 'FLOAT', PIECE * 4, 8], ['out_', 2, 'FLOAT', PIECE * 4, 16], ['when', 4, 'FLOAT', PIECE * 4, 24], ['looks', 2, 'FLOAT', PIECE * 4, 40]]);
    const rim = tool(gl, RIM_VS, RIM_FS, [['at', 2, 'FLOAT', RIM * 4, 0], ['push', 2, 'FLOAT', RIM * 4, 8], ['side', 1, 'FLOAT', RIM * 4, 16]]);
    const far = tool(gl, FAR_VS, FAR_FS, [['corner', 2, 'FLOAT', 0, 0]]);
    gl.bindBuffer(gl.ARRAY_BUFFER, far.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const table = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, table);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, TABLE, TABLE);
    for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, name, value);
    this.kit = { gl, plate, piece, rim, far, corners: count, table };
    this.table = null;
    this.stale = true;
  }

  onRemove(): void {
    const kit = this.kit;
    this.kit = null;
    this.map = null;
    for (const { done } of this.breaks.splice(0)) done();
    if (!kit) return;
    const { gl } = kit;
    for (const { use, array, buffer } of [kit.plate, kit.piece, kit.rim, kit.far]) {
      gl.deleteProgram(use);
      gl.deleteVertexArray(array);
      gl.deleteBuffer(buffer);
    }
    gl.deleteTexture(kit.table);
  }

  /** The picture in CSS pixels, where the anchor stands on it, and a metre. */
  private view(map: MapLibre) {
    const canvas = map.getCanvas();
    const ratio = map.getPixelRatio();
    const { x, y } = map.project([this.anchor.lng, this.anchor.lat]);
    return { w: canvas.width / ratio, h: canvas.height / ratio, x, y, ratio, scale: iceScale(this.anchor, map.getZoom()) };
  }

  /** Ends the breaks whose time is over; says whether a plate has let go since the last frame. */
  private step(now: number): void {
    const over = this.breaks.filter(({ start, ms }) => now - start >= ms);
    if (over.length) {
      const open = new Set(this.open);
      for (const { keys } of over) for (const key of keys) open.add(key);
      this.open = open;
      this.breaks = this.breaks.filter((one) => !over.includes(one));
      for (const { done } of over) done();
      this.stale = true;
    }
  }

  /** The table and the edges, when something is gone or the view went far. */
  private refresh(kit: Kit, now: number, { x, y, w, h, scale }: { x: number; y: number; w: number; h: number; scale: number }): void {
    const { gl } = kit;
    const [ci, cj] = [Math.floor((w / 2 - x) / scale / PLATE_M), Math.floor((h / 2 - y) / scale / PLATE_M)];
    const half = TABLE / 2;
    const moved = !this.table || Math.max(Math.abs(ci - this.table[0] - half), Math.abs(cj - this.table[1] - half)) > TABLE / 8;
    if (moved) this.table = [ci - half, cj - half];
    if (!moved && !this.stale && !this.breaks.length) return;
    const [ti, tj] = this.table!;
    if (moved || this.stale) {
      const cells = new Uint8Array(TABLE * TABLE);
      const mark = (key: number) => {
        const [i, j] = cellOf(key);
        if (i > ti && j > tj && i < ti + TABLE - 1 && j < tj + TABLE - 1) cells[(j - tj) * TABLE + i - ti] = 255;
      };
      this.open.forEach(mark);
      for (const { keys } of this.breaks) keys.forEach(mark);
      gl.bindTexture(gl.TEXTURE_2D, kit.table);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TABLE, TABLE, gl.RED, gl.UNSIGNED_BYTE, cells);
    }
    this.stale = false;
    // A plate that has let go is a hole with an edge; one that waits for its turn is not.
    const away = new Set<number>();
    for (const { keys, falls, start, ms } of this.breaks) for (const key of keys) if ((now - start) / ms > falls.get(key)!) away.add(key);
    const isOpen = (key: number) => this.open.has(key) || away.has(key);
    const [drops, sides, teeth, rims]: [number[], number[], number[], number[]] = [[], [], [], []];
    const quad = (into: number[], ax: number, ay: number, bx: number, by: number, from: [number, number], to: [number, number], what: number) => {
      for (const [px, py, push] of [[ax, ay, from], [bx, by, from], [ax, ay, to], [ax, ay, to], [bx, by, from], [bx, by, to]] as const) into.push(px, py, push[0], push[1], what);
    };
    const near = (keys: Iterable<number>) => [...keys].filter((key) => {
      const [i, j] = cellOf(key);
      return i >= ti && j >= tj && i < ti + TABLE && j < tj + TABLE;
    });
    const wide = LOOK.rim / 2;
    edges([...near(this.open), ...near(away)], (i, j) => isOpen(keyOf(i, j)), (...points) => {
      for (let k = 0; k < 6; k += 2) teeth.push(points[k]!, points[k + 1]!, 0, 0, 3);
    }, (ax, ay, bx, by, south) => {
      if (south) {
        quad(drops, ax, ay, bx, by, [0, 0], [0, 2], 2);
        quad(sides, ax, ay, bx, by, [0, 0], [0, 1], 1);
      }
      const long = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [(-(by - ay) / long) * wide, ((bx - ax) / long) * wide];
      quad(rims, ax, ay, bx, by, [-nx, -ny], [nx, ny], 0);
    });
    const numbers = [...drops, ...sides, ...teeth, ...rims];
    this.rims = numbers.length / RIM;
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.rim.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(numbers), gl.DYNAMIC_DRAW);
  }

  render(): void {
    const { map, kit } = this;
    if (!map || !kit) return;
    const { gl } = kit;
    const now = performance.now();
    this.step(now);
    if (this.breaks.length) map.triggerRepaint();
    const { color, crack, side, opacity } = this.paint;
    if (opacity <= 0) return;
    const view = this.view(map);
    const { w, h, x, y, scale, ratio } = view;
    gl.activeTexture(gl.TEXTURE0);
    this.refresh(kit, now, view);
    gl.bindTexture(gl.TEXTURE_2D, kit.table);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    const size = PLATE_M * scale;
    const start = ({ use, array, uniform }: Tool): Uniform => {
      gl.useProgram(use);
      gl.bindVertexArray(array);
      gl.uniform2f(uniform('origin'), x, y);
      gl.uniform2f(uniform('size'), w, h);
      gl.uniform1f(uniform('scale'), scale);
      gl.uniform3f(uniform('paint'), color[0]!, color[1]!, color[2]!);
      gl.uniform3f(uniform('crack'), crack[0]!, crack[1]!, crack[2]!);
      gl.uniform1f(uniform('opacity'), opacity);
      gl.uniform1f(uniform('lines'), linesAt(size));
      gl.uniform3f(uniform('under'), side[0]!, side[1]!, side[2]!);
      gl.uniform1f(uniform('gap'), gapAt(size));
      gl.uniform1f(uniform('bevel'), bevelAt(size));
      gl.uniform1f(uniform('ratio'), ratio);
      gl.uniform1i(uniform('gone'), 0);
      gl.uniform2i(uniform('table'), ...this.table!);
      return uniform;
    };

    if (size < LINES_FROM || Math.max(w, h) / size > TABLE * 0.7) {
      start(kit.far);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      const uniform = start(kit.plate);
      const block = size * REPEAT;
      // A plate may stick out of its square, so one block more on each side when it is close.
      const slack = size * 1.5;
      for (let bj = Math.floor((-y - slack) / block); bj * block + y < h + slack; bj++) {
        for (let bi = Math.floor((-x - slack) / block); bi * block + x < w + slack; bi++) {
          gl.uniform2f(uniform('shift'), bi * REPEAT, bj * REPEAT);
          gl.drawArrays(gl.TRIANGLES, 0, kit.corners);
        }
      }
    }
    if (this.rims) {
      const uniform = start(kit.rim);
      gl.uniform1f(uniform('thick'), thickness(size));
      gl.drawArrays(gl.TRIANGLES, 0, this.rims);
    }
    for (const { data, start: began, ms, calm } of this.breaks) {
      const uniform = start(kit.piece);
      gl.bindBuffer(gl.ARRAY_BUFFER, kit.piece.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.uniform1f(uniform('now'), (now - began) / ms);
      gl.uniform1f(uniform('fall'), calm ? 1 : WAVE.fall);
      gl.uniform1f(uniform('calm'), calm ? 1 : 0);
      gl.uniform1f(uniform('plate'), size);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / PIECE);
    }
    gl.bindVertexArray(null);
  }
}
