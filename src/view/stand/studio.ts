import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RGBAFormat,
  Scene,
  type Texture,
  type WebGLRenderer,
} from './three';

/** A light panel of the photo studio: where it hangs, how large it is, how bright. */
type Panel = readonly [x: number, y: number, z: number, width: number, height: number, light: number];

/**
 * The studio the stand is photographed in: dark walls, a large softbox above, a tall strip on each
 * side for the edges and a weak card behind the camera so the front is not a mirror of the lens.
 * Rendered once into a small reflection map; nothing is downloaded.
 */
const PANELS: readonly Panel[] = [
  [0, 4.4, 1.4, 5.0, 3.2, 5.2],
  [-4.2, 1.5, 1.9, 0.9, 5.4, 10],
  [4.8, 1.2, 0.2, 0.55, 5.4, 17],
  [-2.4, 2.2, -4.4, 1.3, 4.6, 9],
  [3.2, 1.8, -4.0, 0.6, 4.6, 13],
  [1.9, 2.6, 4.8, 3.4, 2.0, 1.7],
  [-1.5, -2.3, 2.9, 3.4, 1.7, 3.4],
];

export function makeStudio(renderer: WebGLRenderer): { texture: Texture; dispose(): void } {
  const room = new Scene();
  room.background = new Color(0.11, 0.113, 0.12);
  const plane = new PlaneGeometry(1, 1);
  const materials: MeshBasicMaterial[] = [];
  const add = ([x, y, z, width, height, light]: Panel) => {
    const material = new MeshBasicMaterial({ side: DoubleSide });
    material.color.setScalar(light);
    materials.push(material);
    const mesh = new Mesh(plane, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, 1);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  PANELS.forEach(add);
  // The table top gives light back from below.
  add([0, -2.4, 0, 9, 9, 0.3]);

  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.035);
  generator.dispose();
  plane.dispose();
  materials.forEach((material) => material.dispose());
  return { texture: target.texture, dispose: () => target.dispose() };
}

/* ───────────────────────────────────────────────────────────────── shadow ─── */

/** Side of the square on the table that carries the shadow, in metres. */
export const SHADOW_SIZE = 0.3;
const CELLS = 128;

/** Parts of the stand up to `height` blur by `blur` cells and darken by `dark`. */
const LAYERS = [
  { height: 0.003, blur: 1, dark: 0.62 },
  { height: 0.012, blur: 3, dark: 0.34 },
  { height: 0.04, blur: 7, dark: 0.3 },
  { height: 0.15, blur: 13, dark: 0.34 },
] as const;

/**
 * The soft shadow of a large light from above, computed once from the model itself: what is close
 * to the table leaves a dark sharp trace, what is high a pale wide one.
 */
export function makeShadow(body: BufferGeometry): DataTexture {
  const position = body.getAttribute('position');
  const index = body.getIndex();
  const light = new Float32Array(CELLS * CELLS).fill(1);
  const toCell = (metres: number) => (metres / SHADOW_SIZE + 0.5) * CELLS;

  let floor = 0;
  for (const { height, blur, dark } of LAYERS) {
    const covered = new Float32Array(CELLS * CELLS);
    const count = index ? index.count : 0;
    for (let i = 0; index && i < count; i += 3) {
      const a = index.getX(i);
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      const middle = (position.getY(a) + position.getY(b) + position.getY(c)) / 3;
      if (middle < floor || middle >= height) continue;
      fillTriangle(
        covered,
        [toCell(position.getX(a)), toCell(position.getZ(a))],
        [toCell(position.getX(b)), toCell(position.getZ(b))],
        [toCell(position.getX(c)), toCell(position.getZ(c))],
      );
    }
    soften(covered, blur);
    covered.forEach((value, i) => (light[i] = (light[i] ?? 1) * (1 - dark * value)));
    floor = height;
  }

  const pixels = new Uint8Array(CELLS * CELLS * 4);
  light.forEach((value, i) => (pixels[i * 4 + 3] = Math.round(255 * (1 - value))));
  const texture = new DataTexture(pixels, CELLS, CELLS, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

type Point = readonly [x: number, y: number];

/** Marks the cells a triangle passes over; thin ones too, so an upright sheet leaves its line. */
function fillTriangle(cells: Float32Array, a: Point, b: Point, c: Point) {
  const longest = Math.max(
    Math.hypot(a[0] - b[0], a[1] - b[1]),
    Math.hypot(b[0] - c[0], b[1] - c[1]),
    Math.hypot(c[0] - a[0], c[1] - a[1]),
  );
  const steps = Math.max(1, Math.ceil(longest * 1.6));
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps - i; j++) {
      const u = i / steps;
      const v = j / steps;
      const x = Math.floor(a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v);
      const y = Math.floor(a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v);
      if (x >= 0 && x < CELLS && y >= 0 && y < CELLS) cells[y * CELLS + x] = 1;
    }
  }
}

/** Three box blurs, which together are as good as a Gaussian. */
function soften(cells: Float32Array, radius: number) {
  const line = new Float32Array(CELLS);
  const pass = (start: number, step: number) => {
    let sum = 0;
    for (let i = -radius; i <= radius; i++) sum += i >= 0 && i < CELLS ? (cells[start + i * step] ?? 0) : 0;
    for (let i = 0; i < CELLS; i++) {
      line[i] = sum / (radius * 2 + 1);
      const enters = i + radius + 1;
      const leaves = i - radius;
      if (enters < CELLS) sum += cells[start + enters * step] ?? 0;
      if (leaves >= 0) sum -= cells[start + leaves * step] ?? 0;
    }
    for (let i = 0; i < CELLS; i++) cells[start + i * step] = line[i] ?? 0;
  };
  for (let round = 0; round < 3; round++) {
    for (let y = 0; y < CELLS; y++) pass(y * CELLS, 1);
    for (let x = 0; x < CELLS; x++) pass(x, CELLS);
  }
}
