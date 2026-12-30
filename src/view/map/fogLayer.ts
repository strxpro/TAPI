/**
 * The cloud over the city, drawn inside the map's own canvas so it can never lag behind it.
 *
 * Two cheap steps per frame: every hole is one soft square multiplied into a picture sixteen times
 * smaller than the screen, then one rectangle paints the cloud through that picture and frays the
 * edge with a small noise texture. The cost does not grow with the size of the city.
 *
 * Works on a flat map with north up, which is the only view CityMap allows.
 */
import type { CustomLayerInterface, Map as MapLibre } from 'maplibre-gl';
import type { LatLng } from '../api/contract';
import { toWorld, worldPerMetre, worldPx } from './geo';

export interface FogPaint {
  color: string;
  light: string;
  reveal: string;
  /** 0–1. How much of the city the cloud hides. */
  opacity: number;
}

export interface Hole extends LatLng {
  radiusM: number;
  /** 0–1: how clear the inside is, and how bright the ring on its edge. */
  clear: number;
  glow: number;
}

const SHRINK = 4;
const NOISE = 128;
/** Metres covered by one repeat of the noise at whole zoom 0; halves with every zoom. */
const NOISE_PX = 420;

const HOLE_VS = `#version 300 es
in vec2 corner; in vec4 hole; in vec2 power;
uniform vec2 origin; uniform vec2 size; uniform float scale;
out vec2 at; out vec2 how;
void main() {
  at = corner * 1.35; how = power;
  vec2 px = origin + hole.xy * scale + at * hole.z * scale;
  gl_Position = vec4(px / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const HOLE_FS = `#version 300 es
precision mediump float;
in vec2 at; in vec2 how; out vec4 color;
void main() {
  float d = length(at);
  float ring = smoothstep(.62, .95, d) * (1. - smoothstep(.95, 1.3, d));
  color = vec4(how.x * (1. - smoothstep(.5, 1.33, d)), 0., 0., how.y * ring);
}`;
const CLOUD_VS = `#version 300 es
in vec2 corner; out vec2 uv; out vec2 px; uniform vec2 size;
void main() { uv = corner * .5 + .5; px = vec2(uv.x, 1. - uv.y) * size; gl_Position = vec4(corner, 0., 1.); }`;
const CLOUD_FS = `#version 300 es
precision highp float;
in vec2 uv; in vec2 px; out vec4 color;
uniform sampler2D mask; uniform sampler2D noise;
uniform vec3 near; uniform vec3 far; uniform float blend;
uniform vec3 dark; uniform vec3 light; uniform vec3 shine; uniform float opacity;
void main() {
  vec4 m = texture(mask, uv);
  float n = mix(texture(noise, near.xy + px * near.z).r, texture(noise, far.xy + px * far.z).r, blend);
  float edge = 4. * m.r * (1. - m.r);
  float a = smoothstep(.3, .7, m.r + (n - .5) * edge * 1.5);
  float body = clamp(n * .75 + (1. - m.r) * .8, 0., 1.);
  vec3 c = mix(dark, light, body);
  float alpha = a * opacity * (.93 + .07 * n);
  float s = clamp(m.a, 0., 1.) * (.45 + .55 * n);
  color = vec4(c * alpha * (1. - s) + shine * s, alpha * (1. - s) + s);
}`;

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

/** Soft lumps that repeat without a seam. Always the same, so the cloud is the same every time. */
function noisePixels(): Uint8Array {
  let seed = 20_051;
  const random = () => ((seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647);
  const sum = new Float32Array(NOISE * NOISE);
  for (let cells = 4, power = 1; cells <= 32; cells *= 2, power *= 0.5) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)];
    const step = NOISE / cells;
    for (let y = 0; y < NOISE; y++) {
      for (let x = 0; x < NOISE; x++) {
        const gx = Math.floor(x / step);
        const gy = Math.floor(y / step);
        const fx = x / step - gx;
        const fy = y / step - gy;
        const sx = fx * fx * (3 - 2 * fx);
        const sy = fy * fy * (3 - 2 * fy);
        const top = at(gx, gy) + (at(gx + 1, gy) - at(gx, gy)) * sx;
        const low = at(gx, gy + 1) + (at(gx + 1, gy + 1) - at(gx, gy + 1)) * sx;
        sum[y * NOISE + x] += (top + (low - top) * sy) * power;
      }
    }
  }
  let min = Infinity;
  let max = -Infinity;
  for (const v of sum) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  return Uint8Array.from(sum, (v) => ((v - min) / (max - min)) * 255);
}

function program(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('fog: no shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`fog: ${gl.getProgramInfoLog(made) ?? ''}`);
  }
  return made;
}

interface Kit {
  gl: WebGL2RenderingContext;
  holeProgram: WebGLProgram;
  cloudProgram: WebGLProgram;
  holeArray: WebGLVertexArrayObject;
  cloudArray: WebGLVertexArrayObject;
  corners: WebGLBuffer;
  instances: WebGLBuffer;
  noise: WebGLTexture;
  mask: WebGLTexture;
  target: WebGLFramebuffer;
  width: number;
  height: number;
  uniform: (program: WebGLProgram, name: string) => WebGLUniformLocation | null;
}

export class FogLayer implements CustomLayerInterface {
  readonly id = 'fog';
  readonly type = 'custom' as const;
  readonly renderingMode = '2d' as const;

  private map: MapLibre | null = null;
  private kit: Kit | null = null;
  private paint: { dark: number[]; light: number[]; reveal: number[]; opacity: number };
  private data = new Float32Array(0);
  private count = 0;
  private dirty = true;
  /** Positions are metres from here, small enough for a 32-bit float. */
  private readonly anchor: LatLng;
  private readonly anchorWorld: { x: number; y: number };
  private readonly perMetre: number;

  constructor(anchor: LatLng, paint: FogPaint) {
    this.anchor = anchor;
    this.anchorWorld = toWorld(anchor);
    this.perMetre = worldPerMetre(anchor.lat);
    this.paint = this.readPaint(paint);
  }

  private readPaint = (p: FogPaint) => ({ dark: rgb(p.color), light: rgb(p.light), reveal: rgb(p.reveal), opacity: p.opacity });

  setPaint(paint: FogPaint): void {
    this.paint = this.readPaint(paint);
    this.map?.triggerRepaint();
  }

  setHoles(holes: readonly Hole[]): void {
    if (this.data.length < holes.length * 6) this.data = new Float32Array(Math.max(32, holes.length * 2) * 6);
    holes.forEach((hole, i) => {
      const world = toWorld(hole);
      this.data.set(
        [(world.x - this.anchorWorld.x) / this.perMetre, (world.y - this.anchorWorld.y) / this.perMetre, hole.radiusM, 0, hole.clear, hole.glow],
        i * 6,
      );
    });
    this.count = holes.length;
    this.dirty = true;
    this.map?.triggerRepaint();
  }

  onAdd(map: MapLibre, gl: WebGL2RenderingContext): void {
    this.map = map;
    const locations = new Map<string, WebGLUniformLocation | null>();
    const holeProgram = program(gl, HOLE_VS, HOLE_FS);
    const cloudProgram = program(gl, CLOUD_VS, CLOUD_FS);
    const kit: Kit = {
      gl,
      holeProgram,
      cloudProgram,
      holeArray: gl.createVertexArray(),
      cloudArray: gl.createVertexArray(),
      corners: gl.createBuffer(),
      instances: gl.createBuffer(),
      noise: gl.createTexture(),
      mask: gl.createTexture(),
      target: gl.createFramebuffer(),
      width: 0,
      height: 0,
      uniform: (p, name) => {
        const key = `${p === holeProgram ? 'h' : 'c'}${name}`;
        if (!locations.has(key)) locations.set(key, gl.getUniformLocation(p, name));
        return locations.get(key) ?? null;
      },
    };

    gl.bindBuffer(gl.ARRAY_BUFFER, kit.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const [array, p] of [[kit.holeArray, holeProgram], [kit.cloudArray, cloudProgram]] as const) {
      gl.bindVertexArray(array);
      const corner = gl.getAttribLocation(p, 'corner');
      gl.enableVertexAttribArray(corner);
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(kit.holeArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.instances);
    for (const [name, size, offset] of [['hole', 4, 0], ['power', 2, 16]] as const) {
      const location = gl.getAttribLocation(holeProgram, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 24, offset);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(null);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, kit.noise);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NOISE, NOISE, 0, gl.RED, gl.UNSIGNED_BYTE, noisePixels());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.kit = kit;
    this.dirty = true;
  }

  onRemove(): void {
    const kit = this.kit;
    this.kit = null;
    this.map = null;
    if (!kit) return;
    const { gl } = kit;
    gl.deleteProgram(kit.holeProgram);
    gl.deleteProgram(kit.cloudProgram);
    gl.deleteVertexArray(kit.holeArray);
    gl.deleteVertexArray(kit.cloudArray);
    gl.deleteBuffer(kit.corners);
    gl.deleteBuffer(kit.instances);
    gl.deleteTexture(kit.noise);
    gl.deleteTexture(kit.mask);
    gl.deleteFramebuffer(kit.target);
  }

  /** Screen size and the anchor on it, in CSS pixels. */
  private view(map: MapLibre) {
    const canvas = map.getCanvas();
    const ratio = map.getPixelRatio();
    const { x, y } = map.project([this.anchor.lng, this.anchor.lat]);
    return { w: canvas.width / ratio, h: canvas.height / ratio, x, y };
  }

  prerender(): void {
    const { map, kit } = this;
    if (!map || !kit) return;
    const { gl } = kit;
    const { w, h, x, y } = this.view(map);
    const width = Math.max(1, Math.ceil(w / SHRINK));
    const height = Math.max(1, Math.ceil(h / SHRINK));

    gl.bindFramebuffer(gl.FRAMEBUFFER, kit.target);
    if (width !== kit.width || height !== kit.height) {
      kit.width = width;
      kit.height = height;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, kit.mask);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, kit.mask, 0);
    }
    gl.viewport(0, 0, width, height);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.colorMask(true, true, true, true);
    gl.clearColor(1, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.count) return;

    gl.useProgram(kit.holeProgram);
    gl.bindVertexArray(kit.holeArray);
    if (this.dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, kit.instances);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.count * 6), gl.DYNAMIC_DRAW);
      this.dirty = false;
    }
    gl.uniform2f(kit.uniform(kit.holeProgram, 'origin'), x, y);
    gl.uniform2f(kit.uniform(kit.holeProgram, 'size'), w, h);
    gl.uniform1f(kit.uniform(kit.holeProgram, 'scale'), worldPx(map.getZoom()) * this.perMetre);
    // Fog multiplies (two half-clear holes are clearer together), light adds up.
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_COLOR, gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.bindVertexArray(null);
  }

  render(): void {
    const { map, kit, paint } = this;
    if (!map || !kit || paint.opacity <= 0) return;
    const { gl, cloudProgram: p } = kit;
    const { w, h, x, y } = this.view(map);

    gl.useProgram(p);
    gl.bindVertexArray(kit.cloudArray);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, kit.mask);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, kit.noise);
    gl.uniform1i(kit.uniform(p, 'mask'), 0);
    gl.uniform1i(kit.uniform(p, 'noise'), 1);
    gl.uniform2f(kit.uniform(p, 'size'), w, h);

    // The cloud is fixed to the ground. Lumps change size with every whole zoom, blended in between.
    const zoom = map.getZoom();
    const whole = Math.floor(zoom);
    const octave = (level: number, name: string) => {
      const perPx = 2 ** (level - zoom) / NOISE_PX;
      const wrap = (v: number) => v - Math.floor(v);
      gl.uniform3f(kit.uniform(p, name), wrap(-x * perPx), wrap(-y * perPx), perPx);
    };
    octave(whole, 'near');
    octave(whole + 1, 'far');
    gl.uniform1f(kit.uniform(p, 'blend'), zoom - whole);

    const [dr, dg, db] = paint.dark;
    const [lr, lg, lb] = paint.light;
    const [rr, rg, rb] = paint.reveal;
    gl.uniform3f(kit.uniform(p, 'dark'), dr, dg, db);
    gl.uniform3f(kit.uniform(p, 'light'), lr, lg, lb);
    gl.uniform3f(kit.uniform(p, 'shine'), rr, rg, rb);
    gl.uniform1f(kit.uniform(p, 'opacity'), paint.opacity);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
