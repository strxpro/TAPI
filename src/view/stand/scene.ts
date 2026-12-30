import glb from '../../../assets/stojak.glb';
import { drawLabel } from './label';
import { readModel } from './model';
import { Spin, type Autoplay } from './motion';
import { makePhone } from './phone';
import { Governor } from './quality';
import { makeShadow, makeStudio, SHADOW_SIZE } from './studio';
import {
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from './three';
import type { StandColor, StandFinish, StandPrint } from './types';

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  autoplay: Autoplay;
  reducedMotion: boolean;
  maxPixelRatio: number;
  /** The graphics card took the context away and it did not come back. */
  onLost(): void;
  /** Slow even at the lowest resolution. */
  onTooSlow(): void;
}

export interface StandScene {
  readonly spin: Spin;
  /** The phone is at the stand: leave the stand alone. */
  readonly busy: boolean;
  setPrint(print: StandPrint): Promise<void>;
  /** Puts a ready drawing on the label. The canvas is emptied afterwards. */
  setLabel(canvas: HTMLCanvasElement, color: StandColor, accent: string): void;
  /** Label corners on the canvas, as shares of its size: top left, top right, bottom right, bottom left. */
  corners(): [x: number, y: number][];
  setFinish(finish: StandFinish): void;
  setAutoplay(autoplay: Autoplay): void;
  setReducedMotion(reduced: boolean): void;
  resize(width: number, height: number, pixelRatio: number): void;
  /** Starts the frame loop if it sleeps. Call after every change to `spin`. */
  wake(): void;
  setPaused(paused: boolean): void;
  /** Resolves `true` when the phone has left, `false` when the animation did not run. */
  tap(onTouch: () => void): Promise<boolean>;
  stats(): StandStats;
  dispose(): void;
}

export interface StandStats {
  running: boolean;
  frames: number;
  /** Mean time between frames over the last second of movement. */
  frameMs: number;
  scale: number;
  width: number;
  height: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

const BODY: Record<StandColor, number> = { black: 0x0d0d0f, white: 0xe4e4e2 };
/** Black plastic lives from what it reflects, white from its own colour. */
const REFLECT: Record<StandColor, number> = { black: 1.5, white: 0.8 };
const REFLECT_LABEL: Record<StandColor, number> = { black: 0.95, white: 0.82 };
const ROUGHNESS: Record<StandFinish, number> = { matte: 0.42, gloss: 0.16 };

/** Long lens, as for a product photograph. */
const LENS = 21;
/** Radius around the middle of the stand that always stays in the picture. */
const REACH = 0.088;
const MIDDLE = 0.064;

/** Where the phone touches, in label coordinates (0,0 = bottom left). */
const TOUCH = [0.8, 0.5] as const;

export function createScene(options: SceneOptions): StandScene {
  const renderer = new WebGLRenderer({
    canvas: options.canvas,
    alpha: true,
    antialias: true,
    stencil: false,
    powerPreference: 'low-power',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;

  const scene = new Scene();
  const camera = new PerspectiveCamera(LENS, 1, 0.1, 3);
  const studio = makeStudio(renderer);
  scene.environment = studio.texture;

  const { body, label } = readModel(glb);
  const shadow = makeShadow(body);
  const stand = new Group();
  scene.add(stand);

  const bodyMaterial = new MeshStandardMaterial({ color: BODY.black, roughness: ROUGHNESS.matte, side: DoubleSide, vertexColors: true });
  stand.add(new Mesh(body, bodyMaterial));

  // The film lies a hair above the plastic; the offset keeps the two from fighting for the pixel.
  const labelMaterial = new MeshStandardMaterial({
    roughness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const labelMesh = new Mesh(label, labelMaterial);
  labelMesh.visible = false;
  stand.add(labelMesh);

  const ring = makeRing();
  const ringMesh = new Mesh(label, ring);
  ringMesh.renderOrder = 2;
  ringMesh.visible = false;
  stand.add(ringMesh);

  const table = new PlaneGeometry(SHADOW_SIZE, SHADOW_SIZE);
  table.rotateX(-Math.PI / 2);
  // The plane's top edge is -z, the first row of the shadow too.
  const shadowMaterial = new MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, color: 0x000000 });
  const uv = table.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  stand.add(new Mesh(table, shadowMaterial));

  const phone = makePhone();
  scene.add(phone.group);

  const spin = new Spin();
  const governor = new Governor();
  const reduced = { motion: options.reducedMotion };
  let autoplay = options.autoplay;
  let texture: CanvasTexture | null = null;
  let size = { width: 0, height: 0, ratio: 1 };
  let paused = false;
  let disposed = false;
  let frame = 0;
  let last = 0;
  let frames = 0;
  let recent: number[] = [];
  let zoom = 1;
  let turn = 0;
  let tapping: { time: number; touched: boolean; onTouch: () => void; done: (finished: boolean) => void } | null = null;

  const applyAutoplay = () => (spin.autoplay = reduced.motion ? false : autoplay);
  applyAutoplay();

  const applySize = () => {
    const ratio = Math.min(size.ratio, options.maxPixelRatio) * governor.scale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.width, size.height, false);
  };

  const place = () => {
    // The square in the middle of the canvas always shows the same picture, whatever the shape
    // of the canvas: that is also the square the still image is cut to.
    const aspect = size.width / size.height || 1;
    const half = Math.tan((LENS * Math.PI) / 360);
    camera.fov = (Math.atan(aspect < 1 ? half / aspect : half) * 360) / Math.PI;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const distance = (REACH / Math.sin((LENS * Math.PI) / 360)) * zoom;
    camera.position.set(0, MIDDLE + Math.sin(spin.pitch) * distance, Math.cos(spin.pitch) * distance);
    camera.lookAt(0, MIDDLE, 0);
    stand.rotation.y = spin.yaw + turn;
  };

  const draw = () => {
    if (disposed || !size.width || !size.height || !labelMesh.visible) return;
    place();
    renderer.render(scene, camera);
    frames++;
  };

  const loop = (now: number) => {
    frame = 0;
    if (paused || disposed) return;
    const elapsed = last ? now - last : 0;
    last = now;
    const dt = Math.min(elapsed, 64) / 1000;
    const tapGoesOn = tapping ? advanceTap(dt) : false;
    if (tapping) spin.hold();
    const moving = spin.step(dt) || tapGoesOn;
    draw();
    if (elapsed) {
      recent.push(elapsed);
      if (recent.length > 60) recent.shift();
      if (governor.push(elapsed)) applySize();
      if (governor.exhausted) return options.onTooSlow();
    }
    if (moving) frame = requestAnimationFrame(loop);
    else sleep();
  };
  const sleep = () => {
    last = 0;
    governor.rest();
  };
  const wake = () => {
    if (!frame && !paused && !disposed) frame = requestAnimationFrame(loop);
  };

  /** in 0.55 s → touch → rest 0.75 s → out 0.5 s */
  const advanceTap = (dt: number): boolean => {
    if (!tapping) return false;
    // The phone waits until the label faces it.
    if (tapping.time === 0 && !spin.facing) {
      if (!spin.heading) endTap(false);
      return true;
    }
    tapping.time += dt;
    const { time } = tapping;
    const still = reduced.motion;
    const enter = easeOut(clamp01(time / 0.55));
    const leave = easeIn(clamp01((time - 1.35) / 0.45));
    const away = still ? 0 : 1 - enter + leave;
    const since = time - 0.55;

    phone.group.position.set(0.079 + away * 0.06, 0.081 + away * 0.022, 0.0235 + away * 0.085);
    phone.group.rotation.set(-0.24 + away * 0.3, -away * 0.5, 0.3 - away * 0.22);
    phone.opacity(clamp01(time / 0.22) * (1 - clamp01((time - 1.5) / 0.28)));
    phone.light(since < 0 ? 0 : Math.min(1, since / 0.12) * (1 - leave) * 0.85);
    zoom = 1 + 0.24 * (still ? 1 : ease(clamp01(time / 0.6)) * (1 - ease(clamp01((time - 1.4) / 0.6))));

    if (since >= 0) {
      if (!tapping.touched) {
        tapping.touched = true;
        tapping.onTouch();
      }
      ringMesh.visible = since < 1.1;
      ring.uniforms['time']!.value = still ? 0.35 : since;
      ring.uniforms['strength']!.value = 1 - clamp01((since - 0.7) / 0.4);
      // The stand gives way a little and comes back.
      turn = still ? 0 : -0.07 * Math.exp(-since * 6) * Math.sin(since * 19);
    }
    if (time < 2) return true;
    endTap(true);
    return true;
  };

  const endTap = (finished: boolean) => {
    const { done } = tapping ?? {};
    tapping = null;
    turn = 0;
    zoom = 1;
    ringMesh.visible = false;
    phone.opacity(0);
    done?.(finished);
  };

  const lost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(frame);
    frame = 0;
    endTap(false);
    options.onLost();
  };
  options.canvas.addEventListener('webglcontextlost', lost);

  const setLabel = (canvas: HTMLCanvasElement, color: StandColor, accent: string) => {
    const next = new CanvasTexture(canvas);
    next.colorSpace = SRGBColorSpace;
    next.minFilter = LinearMipmapLinearFilter;
    next.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture?.dispose();
    texture = next;
    labelMaterial.map = next;
    labelMaterial.needsUpdate = true;
    bodyMaterial.color.set(BODY[color]);
    labelMaterial.envMapIntensity = REFLECT_LABEL[color];
    bodyMaterial.envMapIntensity = REFLECT[color];
    const tint = cssColor(accent);
    (ring.uniforms['tint']!.value as Color).setStyle(tint).lerp(new Color(1, 1, 1), 0.35);
    phone.setAccent(tint);
    labelMesh.visible = true;
    // Upload now, not in the middle of the first movement.
    renderer.initTexture(next);
    draw();
    // The picture lives on the graphics card from here on.
    canvas.width = canvas.height = 0;
    wake();
  };

  let printing = 0;
  return {
    spin,
    get busy() {
      return tapping !== null && tapping.time > 0;
    },
    async setPrint(print) {
      const turnOf = ++printing;
      const canvas = await drawLabel(print);
      // A newer print has been asked for, or nobody is looking any more.
      if (turnOf !== printing || disposed) return;
      setLabel(canvas, print.color, print.accent);
    },
    setLabel,
    corners() {
      place();
      camera.updateMatrixWorld();
      stand.updateMatrixWorld();
      return [[0, 1], [1, 1], [1, 0], [0, 0]].map(([u = 0, v = 0]) => {
        const box = label.boundingBox!;
        const point = new Vector3(
          u ? box.max.x : box.min.x,
          v ? box.max.y : box.min.y,
          // The sheet leans back: its top edge is the far one.
          v ? box.min.z : box.max.z,
        );
        point.applyMatrix4(stand.matrixWorld).project(camera);
        return [(point.x + 1) / 2, (1 - point.y) / 2];
      });
    },
    setFinish(finish) {
      bodyMaterial.roughness = ROUGHNESS[finish];
      draw();
    },
    setAutoplay(next) {
      autoplay = next;
      applyAutoplay();
      wake();
    },
    setReducedMotion(next) {
      reduced.motion = next;
      applyAutoplay();
      wake();
    },
    resize(width, height, ratio) {
      if (width === size.width && height === size.height && ratio === size.ratio) return;
      size = { width, height, ratio };
      applySize();
      draw();
    },
    wake,
    setPaused(next) {
      if (paused === next) return;
      paused = next;
      if (paused) {
        cancelAnimationFrame(frame);
        frame = 0;
        sleep();
      } else wake();
    },
    tap(onTouch) {
      if (disposed || paused || !labelMesh.visible) return Promise.resolve(false);
      if (tapping) endTap(false);
      spin.faceFront();
      return new Promise((done) => {
        tapping = { time: 0, touched: false, onTouch, done };
        wake();
      });
    },
    stats() {
      const { render, memory } = renderer.info;
      return {
        running: frame !== 0,
        frames,
        frameMs: recent.reduce((sum, ms) => sum + ms, 0) / (recent.length || 1),
        scale: governor.scale,
        width: options.canvas.width,
        height: options.canvas.height,
        calls: render.calls,
        triangles: render.triangles,
        geometries: memory.geometries,
        textures: memory.textures,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      endTap(false);
      options.canvas.removeEventListener('webglcontextlost', lost);
      recent = [];
      [body, label, table].forEach((geometry) => geometry.dispose());
      [bodyMaterial, labelMaterial, shadowMaterial, ring].forEach((material) => material.dispose());
      texture?.dispose();
      shadow.dispose();
      studio.dispose();
      phone.dispose();
      renderer.dispose();
      // Browsers keep only about sixteen contexts; this one is given back at once.
      renderer.forceContextLoss();
    },
  };
}

/** Three rings that run out over the label from the place the phone touched. */
function makeRing(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    uniforms: {
      tint: { value: new Color(1, 1, 1) },
      time: { value: 0 },
      strength: { value: 0 },
      touch: { value: [...TOUCH] },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float time;
      uniform float strength;
      uniform vec2 touch;
      varying vec2 vUv;
      void main() {
        float far = length((vUv - touch) * vec2(1.0, 1.255));
        float light = 0.0;
        for (int i = 0; i < 3; i++) {
          float age = time - float(i) * 0.16;
          if (age < 0.0) continue;
          float radius = 1.35 * (1.0 - exp(-age * 2.6));
          float width = 0.018 + age * 0.03;
          light += exp(-pow((far - radius) / width, 2.0)) * exp(-age * 1.9);
        }
        light += 0.5 * exp(-far * 5.0) * exp(-time * 3.5);
        gl_FragColor = vec4(tint, min(light, 1.0) * strength);
        #include <colorspace_fragment>
      }`,
  });
}

/** three.js reads hex, rgb() and hsl(); the browser reads every CSS colour. */
function cssColor(color: string): string {
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!pen) return color;
  pen.fillStyle = color;
  pen.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0] = pen.getImageData(0, 0, 1, 1).data;
  return `rgb(${r},${g},${b})`;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const easeOut = (x: number) => 1 - (1 - x) ** 4;
const easeIn = (x: number) => x * x * x;
