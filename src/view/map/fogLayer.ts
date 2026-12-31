/**
 * The mist over the city, drawn inside the map's own canvas so it can never lag behind it.
 *
 * Three cheap steps per frame. Into a picture sixteen times smaller than the screen go: every hole as one soft round
 * square, multiplied, so that neighbours flow into one clearing, and the billows of the mist, which stand still over
 * the ground. Then one rectangle paints the mist wherever that picture says so.
 *
 * Works on a flat map with north up, which is the only view CityMap allows.
 */
import type { CustomLayerInterface, Map as MapLibre } from 'maplibre-gl';
import type { LatLng } from '../api/contract';
import { toWorld, worldPerMetre, worldPx } from './geo';

export interface FogPaint {
  color: string;
  /** 0–1. How much of the city the mist hides. */
  opacity: number;
}

export interface Hole extends LatLng {
  radiusM: number;
  /** Appears by fading (see `setHoles`) and not by growing. */
  fading?: boolean;
}

const SHRINK = 4;
const FLOATS = 4;

const HOLE_VS = `#version 300 es
in vec2 corner; in vec4 hole;
uniform vec2 origin; uniform vec2 size; uniform float scale;
out vec2 at; out float settled;
void main() {
  at = corner * 1.35; settled = hole.w;
  vec2 px = origin + hole.xy * scale + at * hole.z * scale;
  gl_Position = vec4(px / size * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
// Red: every hole. Green: only those that do not fade.
const HOLE_FS = `#version 300 es
precision mediump float;
in vec2 at; in float settled; out vec4 color;
void main() {
  float cut = 1. - smoothstep(.42, 1.3, length(at));
  color = vec4(cut, cut * settled, 0., 0.);
}`;
const CLOUD_VS = `#version 300 es
in vec2 corner; out vec2 uv;
void main() { uv = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;
/** Blue: how thick the mist is here. Metres of the ground, so it moves with the streets. */
const BILLOW_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
uniform vec2 origin; uniform vec2 size; uniform float scale;
float dot2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float soft(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(dot2(i), dot2(i + vec2(1., 0.)), f.x), mix(dot2(i + vec2(0., 1.)), dot2(i + vec2(1.)), f.x), f.y);
}
void main() {
  vec2 m = (vec2(uv.x, 1. - uv.y) * size - origin) / scale + 40000.;
  color = vec4(0., 0., soft(m / 620.) * .66 + soft(m / 210.) * .34, 0.);
}`;
const CLOUD_FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 color;
uniform sampler2D mask; uniform vec3 paint; uniform float opacity; uniform float fade; uniform float billows;
void main() {
  vec3 m = texture(mask, uv).rgb;
  float n = (m.b - .5) * billows;
  float left = mix(m.g, m.r, fade);
  // The edge is wide and uneven, as mist is; the middle of a clearing stays quite clear.
  float a = smoothstep(.08, .92, left + n * .7 * (1. - abs(left * 2. - 1.)));
  float alpha = a * clamp(opacity * (1. + n * .34), 0., 1.);
  color = vec4(paint * alpha, alpha);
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
  billowProgram: WebGLProgram;
  billowArray: WebGLVertexArrayObject;
  holeArray: WebGLVertexArrayObject;
  cloudArray: WebGLVertexArrayObject;
  corners: WebGLBuffer;
  instances: WebGLBuffer;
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
  private paint: { color: number[]; opacity: number };
  private fade = 1;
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

  private readPaint = (p: FogPaint) => ({ color: rgb(p.color), opacity: p.opacity });

  setPaint(paint: FogPaint): void {
    this.paint = this.readPaint(paint);
    this.map?.triggerRepaint();
  }

  /** `fade` 0–1: how far the fading ones are. */
  setHoles(holes: readonly Hole[], fade = 1): void {
    if (this.data.length < holes.length * FLOATS) this.data = new Float32Array(Math.max(32, holes.length * 2) * FLOATS);
    holes.forEach((hole, i) => {
      const world = toWorld(hole);
      this.data.set(
        [(world.x - this.anchorWorld.x) / this.perMetre, (world.y - this.anchorWorld.y) / this.perMetre, hole.radiusM, hole.fading ? 0 : 1],
        i * FLOATS,
      );
    });
    this.count = holes.length;
    this.fade = fade;
    this.dirty = true;
    this.map?.triggerRepaint();
  }

  onAdd(map: MapLibre, gl: WebGL2RenderingContext): void {
    this.map = map;
    const locations = new Map<string, WebGLUniformLocation | null>();
    const holeProgram = program(gl, HOLE_VS, HOLE_FS);
    const cloudProgram = program(gl, CLOUD_VS, CLOUD_FS);
    const billowProgram = program(gl, CLOUD_VS, BILLOW_FS);
    const kit: Kit = {
      gl,
      holeProgram,
      cloudProgram,
      billowProgram,
      billowArray: gl.createVertexArray(),
      holeArray: gl.createVertexArray(),
      cloudArray: gl.createVertexArray(),
      corners: gl.createBuffer(),
      instances: gl.createBuffer(),
      mask: gl.createTexture(),
      target: gl.createFramebuffer(),
      width: 0,
      height: 0,
      uniform: (p, name) => {
        const key = `${p === holeProgram ? 'h' : p === cloudProgram ? 'c' : 'b'}${name}`;
        if (!locations.has(key)) locations.set(key, gl.getUniformLocation(p, name));
        return locations.get(key) ?? null;
      },
    };

    gl.bindBuffer(gl.ARRAY_BUFFER, kit.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const [array, p] of [[kit.holeArray, holeProgram], [kit.cloudArray, cloudProgram], [kit.billowArray, billowProgram]] as const) {
      gl.bindVertexArray(array);
      const corner = gl.getAttribLocation(p, 'corner');
      gl.enableVertexAttribArray(corner);
      gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(kit.holeArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, kit.instances);
    const hole = gl.getAttribLocation(holeProgram, 'hole');
    gl.enableVertexAttribArray(hole);
    gl.vertexAttribPointer(hole, FLOATS, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(hole, 1);
    gl.bindVertexArray(null);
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
    gl.deleteProgram(kit.billowProgram);
    gl.deleteVertexArray(kit.billowArray);
    gl.deleteVertexArray(kit.holeArray);
    gl.deleteVertexArray(kit.cloudArray);
    gl.deleteBuffer(kit.corners);
    gl.deleteBuffer(kit.instances);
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
    gl.clearColor(1, 1, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const scale = worldPx(map.getZoom()) * this.perMetre;

    gl.disable(gl.BLEND);
    gl.colorMask(false, false, true, false);
    gl.useProgram(kit.billowProgram);
    gl.bindVertexArray(kit.billowArray);
    gl.uniform2f(kit.uniform(kit.billowProgram, 'origin'), x, y);
    gl.uniform2f(kit.uniform(kit.billowProgram, 'size'), w, h);
    gl.uniform1f(kit.uniform(kit.billowProgram, 'scale'), scale);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    gl.colorMask(true, true, false, false);
    if (!this.count) return void gl.colorMask(true, true, true, true);

    gl.useProgram(kit.holeProgram);
    gl.bindVertexArray(kit.holeArray);
    if (this.dirty) {
      gl.bindBuffer(gl.ARRAY_BUFFER, kit.instances);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.count * FLOATS), gl.DYNAMIC_DRAW);
      this.dirty = false;
    }
    gl.uniform2f(kit.uniform(kit.holeProgram, 'origin'), x, y);
    gl.uniform2f(kit.uniform(kit.holeProgram, 'size'), w, h);
    gl.uniform1f(kit.uniform(kit.holeProgram, 'scale'), scale);
    // Two half-clear holes are clearer together.
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_COLOR);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.bindVertexArray(null);
    gl.colorMask(true, true, true, true);
  }

  render(): void {
    const { map, kit, paint } = this;
    if (!map || !kit || paint.opacity <= 0) return;
    const { gl, cloudProgram: p } = kit;
    gl.useProgram(p);
    gl.bindVertexArray(kit.cloudArray);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, kit.mask);
    gl.uniform1i(kit.uniform(p, 'mask'), 0);
    const [r, g, b] = paint.color;
    gl.uniform3f(kit.uniform(p, 'paint'), r, g, b);
    gl.uniform1f(kit.uniform(p, 'fade'), this.fade);
    gl.uniform1f(kit.uniform(p, 'opacity'), paint.opacity);
    // From high above the billows would be smaller than a point and flicker.
    gl.uniform1f(kit.uniform(p, 'billows'), Math.min(1, Math.max(0, map.getZoom() - 11.2)));
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
