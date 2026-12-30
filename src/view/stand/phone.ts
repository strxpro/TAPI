import { BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshStandardMaterial } from './three';

/** A plain phone, 72 × 148 × 7.6 mm: a silhouette, not anybody's model. */
const WIDTH = 0.072;
const HEIGHT = 0.148;
const DEPTH = 0.0076;
const CORNER = 0.0115;
const EDGE = 0.0022;

export interface Phone {
  group: Group;
  /** 0 = dark screen, 1 = lit in the accent colour. */
  light(amount: number): void;
  /** 0 = invisible. */
  opacity(amount: number): void;
  setAccent(color: string): void;
  dispose(): void;
}

export function makePhone(): Phone {
  const shell = slab(WIDTH, HEIGHT, DEPTH, CORNER, EDGE);
  const glass = slab(WIDTH - 0.0046, HEIGHT - 0.0046, 0.0004, CORNER - 0.0023, 0.0001);
  const shellMaterial = new MeshStandardMaterial({ color: 0x26272b, metalness: 0.75, roughness: 0.34, transparent: true });
  const glassMaterial = new MeshStandardMaterial({ color: 0x060607, roughness: 0.09, transparent: true });
  const accent = new Color(0xffffff);
  const screen = new Mesh(glass, glassMaterial);
  screen.position.z = DEPTH / 2;
  const group = new Group();
  group.add(new Mesh(shell, shellMaterial), screen);
  group.visible = false;

  return {
    group,
    light(amount) {
      glassMaterial.emissive.copy(accent).multiplyScalar(amount);
    },
    opacity(amount) {
      group.visible = amount > 0.002;
      shellMaterial.opacity = amount;
      glassMaterial.opacity = amount;
    },
    setAccent(color) {
      accent.setStyle(color);
    },
    dispose() {
      shell.dispose();
      glass.dispose();
      shellMaterial.dispose();
      glassMaterial.dispose();
    },
  };
}

/** A box with round corners and a rounded edge, standing upright and centred on the origin. */
function slab(width: number, height: number, depth: number, corner: number, edge: number): BufferGeometry {
  const ARC = 10;
  const BEVEL = 4;
  const outline: [x: number, y: number, nx: number, ny: number][] = [];
  const centres = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
  centres.forEach(([sx, sy], q) => {
    for (let i = 0; i <= ARC; i++) {
      const angle = ((q + i / ARC) * Math.PI) / 2;
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      outline.push([sx * (width / 2 - corner) + nx * corner, sy * (height / 2 - corner) + ny * corner, nx, ny]);
    }
  });

  const points: number[] = [];
  const normals: number[] = [];
  const faces: number[] = [];
  const n = outline.length;
  // From the front face over the rounded edge, down the side and round to the back.
  const rings: [inset: number, z: number, out: number, front: number][] = [];
  for (let i = 0; i <= BEVEL; i++) {
    const a = ((i / BEVEL) * Math.PI) / 2;
    rings.push([edge * (1 - Math.sin(a)), depth / 2 - edge * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]);
  }
  for (const [inset, z, out, front] of [...rings].reverse()) rings.push([inset, -z, out, -front]);
  rings.forEach(([inset, z, out, front], r) => {
    for (const [x, y, nx, ny] of outline) {
      points.push(x - nx * inset, y - ny * inset, z);
      normals.push(nx * out, ny * out, front);
    }
    if (!r) return;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      const above = (r - 1) * n;
      const here = r * n;
      faces.push(above + i, here + i, here + next, above + i, here + next, above + next);
    }
  });
  for (const side of [1, -1]) {
    const start = points.length / 3;
    points.push(0, 0, (side * depth) / 2);
    normals.push(0, 0, side);
    for (const [x, y, nx, ny] of outline) {
      points.push(x - nx * edge, y - ny * edge, (side * depth) / 2);
      normals.push(0, 0, side);
    }
    for (let i = 0; i < n; i++) {
      const a = start + 1 + i;
      const b = start + 1 + ((i + 1) % n);
      faces.push(start, side > 0 ? a : b, side > 0 ? b : a);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.setIndex(faces);
  return geometry;
}
