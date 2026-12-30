import { BufferAttribute, BufferGeometry } from './three';

/**
 * Reads assets/stojak.glb without GLTFLoader: the file is three uncompressed meshes and we need two.
 * The third one ("Cube") is a flat plate left over from modelling, lying through the floor of the
 * stand; it is skipped on purpose.
 */

interface Gltf {
  nodes: { name?: string; mesh?: number }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[];
  bufferViews: { byteOffset?: number }[];
}

const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3 } as const;

export interface StandModel {
  body: BufferGeometry;
  label: BufferGeometry;
  /** Size of the label laid flat, in metres. */
  labelSize: { width: number; height: number };
}

export function readModel(glb: Uint8Array<ArrayBuffer>): StandModel {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('stojak.glb: not a GLB file');
  const jsonLength = view.getUint32(12, true);
  const gltf = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLength))) as Gltf;
  const bin = glb.byteOffset + 28 + jsonLength;

  const read = (index: number) => {
    const accessor = gltf.accessors[index];
    const bufferView = accessor && gltf.bufferViews[accessor.bufferView];
    if (!accessor || !bufferView) throw new Error(`stojak.glb: accessor ${index} is missing`);
    const width = WIDTH[accessor.type as keyof typeof WIDTH];
    const start = bin + (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
    const Numbers = accessor.componentType === 5126 ? Float32Array : Uint16Array;
    const end = start + accessor.count * width * Numbers.BYTES_PER_ELEMENT;
    return new BufferAttribute(new Numbers(glb.buffer.slice(start, end)), width);
  };

  const geometry = (name: string) => {
    const mesh = gltf.nodes.find((node) => node.name === name)?.mesh;
    const primitive = mesh === undefined ? undefined : gltf.meshes[mesh]?.primitives[0];
    if (!primitive) throw new Error(`stojak.glb: ${name} is missing`);
    const result = new BufferGeometry();
    result.setAttribute('position', read(primitive.attributes['POSITION'] ?? -1));
    result.setAttribute('normal', read(primitive.attributes['NORMAL'] ?? -1));
    result.setIndex(read(primitive.indices));
    return result;
  };

  const body = geometry('Stojak_Obudowa');
  const label = geometry('Stojak_Naklejka');
  body.setAttribute('color', shadeInside(body));
  return { body, label, labelSize: unroll(label) };
}

/**
 * The file's own label coordinates are turned by about 35 degrees and stretched, so nothing printed
 * through them can be read or scanned. New ones: across = x, down = the way along the bent sheet.
 */
function unroll(label: BufferGeometry): { width: number; height: number } {
  const position = label.getAttribute('position');
  // Way travelled along the sheet from its top edge, for every height that has a vertex.
  const way = new Map<number, number>();
  const down = Array.from({ length: position.count }, (_, i) => [position.getY(i), position.getZ(i)] as const);
  let length = 0;
  down
    .sort((a, b) => b[0] - a[0])
    .forEach(([y, z], i, all) => {
      const above = all[i - 1];
      if (above) length += Math.hypot(y - above[0], z - above[1]);
      way.set(y, length);
    });

  label.computeBoundingBox();
  const box = label.boundingBox;
  if (!box) throw new Error('stojak.glb: empty label');
  const width = box.max.x - box.min.x;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    uv[i * 2] = (position.getX(i) - box.min.x) / width;
    uv[i * 2 + 1] = 1 - (way.get(position.getY(i)) ?? 0) / length;
  }
  label.setAttribute('uv', new BufferAttribute(uv, 2));
  return { width, height: length };
}

/**
 * Less light reaches the fold behind the label. For a bent sheet that is plain geometry: how much of
 * the sky above a point is covered by the other half of the sheet. Kept as vertex colours.
 */
function shadeInside(body: BufferGeometry): BufferAttribute {
  const position = body.getAttribute('position');
  const normal = body.getAttribute('normal');
  body.computeBoundingBox();
  const box = body.boundingBox;
  if (!box) throw new Error('stojak.glb: empty body');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const z = position.getZ(i);
    const ny = normal.getY(i);
    const nz = normal.getZ(i);
    // The far end of the other half: from the upright the edge of the foot, from the foot the top edge.
    const upright = -nz > ny;
    const dy = (upright ? box.min.y : box.max.y) - y;
    const dz = (upright ? box.min.z : 0) - z;
    const inside = upright ? -nz > 0.5 : ny > 0.5 && y < 0.03;
    const distance = Math.hypot(dy, dz) || 1;
    const sine = Math.max(0, (dy * ny + dz * nz) / distance);
    // The way along the sheet towards the fold is down for the upright and forward for the foot.
    const along = (upright ? dy * nz - dz * ny : dz * ny - dy * nz) / distance;
    const covered = inside ? (1 - Math.cos(Math.atan2(sine, Math.abs(along) * Math.sign(along || 1)))) / 2 : 0;
    colors.fill(1 - 0.85 * Math.min(1, covered), i * 3, i * 3 + 3);
  }
  return new BufferAttribute(colors, 3);
}
