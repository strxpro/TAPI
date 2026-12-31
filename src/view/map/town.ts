/**
 * The middle of Kraków drawn from memory: named streets by hand, quiet streets and houses between them made up by
 * a seeded hand, so the town is the same every time. It is shown only when the real tiles cannot come, and the map
 * says so. Nothing may be measured on it.
 *
 * Making it takes a few hundred milliseconds on an old phone, so it is made in slices between other work.
 */
import { KRAKOW_OUTLINE } from './outline';

interface P {
  /** Metres east and south of the middle. */
  x: number;
  y: number;
}
interface Street {
  /** Width in metres. */
  w: number;
  name: string;
  pts: P[];
}
type Ring = [number, number][];
type Geometry =
  | { type: 'LineString'; coordinates: Ring }
  | { type: 'MultiLineString'; coordinates: Ring[] }
  | { type: 'Polygon'; coordinates: Ring[] }
  | { type: 'MultiPolygon'; coordinates: Ring[][] };
export interface Town {
  type: 'FeatureCollection';
  features: { type: 'Feature'; id: number; properties: Record<string, string | number>; geometry: Geometry }[];
}

const LAT0 = 50.053;
const LNG0 = 19.945;
const M_LNG = 71_480;
const M_LAT = 111_195;
const toM = (lat: number, lng: number): P => ({ x: (lng - LNG0) * M_LNG, y: (LAT0 - lat) * M_LAT });
const toDeg = ({ x, y }: P): [number, number] => [Number((LNG0 + x / M_LNG).toFixed(6)), Number((LAT0 - y / M_LAT).toFixed(6))];
/** 50.0xxx, 19.9xxx: the digits after them, to keep the list readable. */
const short = (lat: number, lng: number): P => toM(50 + lat / (lat > 999 ? 1e5 : 1e4), 19 + lng / 1e4);

/** width | name | lat lng, lat lng, … */
const STREETS = `15|Starowiślna|602 9425,595 9442,570 9460,5369 9482,515 9516,500 9531
18||500 9531,478 9546,462 9546,448 9540
20|Dietla|497 9366,516 9412,535 9450,555 9492,571 9532,580 9600,584 9680
13|Krakowska|519 9421,505 9433,490 9441,466 9453
13|Stradomska|543 9388,519 9421
15||466 9453,452 9459,444 9471
9|Józefa|498 9434,5055 9455,5095 9466,516 9487
16|Szeroka|515 9486,531 9491
9|Miodowa|517 9420,526 9450,531 9480,530 9512
9|Dajwór|497 9497,5042 9502,523 9504,531 9508
8|Meiselsa|504 9426,512 9447,517 9460
9|Bożego Ciała|524 9438,505 9445,489 9451,479 9460
9|św. Wawrzyńca|487 9449,494 9475,499 9500,501 9522
8|Gazowa|473 9460,487 9478,497 9492
8|Mostowa|490 9452,478 9465,470 9474
8|Estery|521 9450,513 9455
8|Kupa|527 9466,513 9475
8|Brzozowa|543 9428,530 9437,524 9438
8|Sebastiana|562 9396,545 9432,541 9455
8|Przemyska|508 9516,497 9515
8|Podbrzezie|536 9462,527 9466
8|Skawińska|493 9408,484 9432,483 9449
8|Wietora|505 9408,487 9425
8|Paulińska|511 9400,499 9426
12|Limanowskiego|449 9490,4437 9531,432 9581,416 9614
16|Wielicka|416 9614,396 9650,360 9703
9|Józefińska|452 9482,4634 9510,468 9534
8|Brodzińskiego|447 9489,4581 9484,466 9480
9|Węgierska|447 9497,4312 9495,417 9490
14|Kalwaryjska|447 9474,430 9451,4087 9424,384 9396
9|Rejtana|420 9440,404 9465
8|Parkowa|436 9478,420 9489,404 9500
8|Zamoyskiego|444 9468,427 9441,414 9405
9|Nadwiślańska|466 9480,472 9510,478 9546
8|Krakusa|471 9502,455 9512,441 9518
8|Lwowska|460 9546,441 9560,432 9581
9|Na Zjeździe|478 9546,462 9560
8|Czarnieckiego|438 9486,429 9462
8|Rękawka|441 9500,437 9540,425 9560
8|Dąbrówki|453 9560,441 9575
12|Zabłocie|470 9558,486 9610,476 9668
9|Lipowa|476 9590,462 9620,452 9658
9|Przemysłowa|478 9576,466 9594
9|Romanowicza|482 9600,468 9630
18||531 9621,500 9634,470 9650,440 9672,404 9676
9|Floriańska|6215 9391,6412 9410,650 9417
9|Szpitalna|616 9404,632 9416,646 9428
9|Sławkowska|627 9367,645 9379,657 9388
8|św. Jana|627 9379,640 9390,650 9400
9|św. Tomasza|640 9348,634 9377,6268 9399,620 9430
9|św. Marka|651 9357,643 9388,634 9430
9|Szewska|622 9356,632 9324
8|św. Anny|613 9354,620 9322
9|Szczepańska|629 9361,638 9333
8|Wiślna|607 9357,592 9326
8|Bracka|606 9366,595 9361,592 9330
10|Grodzka|607 9382,591 9381,573 9379,556 9377,544 9388
8|Kanonicza|574 9372,553 9366
9|Sienna|611 9386,602 9425
8|Stolarska|607 9392,592 9396
8|Poselska|583 9348,582 9379,581 9406
8|Gołębia|609 9356,606 9330
8|Jagiellońska|632 9343,606 9338
8|Mikołajska|616 9404,615 9440
8|św. Krzyża|632 9416,605 9420
8|Reformacka|642 9352,634 9350
8|Senacka|575 9379,577 9352
14|Zwierzyniecka|588 9320,566 9282,552 9264
13|Piłsudskiego|606 9316,601 9243
14|Karmelicka|640 9322,662 9282,692 9238
12|Długa|662 9384,700 9375,738 9364
14|Warszawska|664 9422,710 9432,742 9437
15|Lubicz|648 9446,650 9520,656 9605
10|Kopernika|619 9446,622 9535,624 9590
8|Krowoderska|660 9365,690 9330,712 9312
9|Garbarska|652 9322,668 9348
8|Batorego|670 9302,650 9262
9|Łobzowska|657 9332,690 9292,708 9270
9|Krupnicza|628 9316,630 9246
8|Studencka|618 9312,621 9244
8|Smoleńsk|590 9312,582 9252
8|Felicjanek|578 9302,570 9258
8|Retoryka|602 9282,582 9284,560 9290
10|Pawia|652 9446,690 9462
9|Rakowicka|652 9526,700 9520,740 9530
9|Westerplatte|640 9443,605 9436
9|Zyblikiewicza|612 9454,590 9475
9|Blich|610 9510,590 9490,575 9478
9|Grzegórzecka|571 9532,582 9640,590 9720
8|Wielopole|602 9425,592 9462,594 9490
9|Bonerowska|608 9455,578 9470
8|Szlak|716 9320,706 9378,702 9430
8|Helclów|712 9345,726 9372
8|Czysta|640 9250,652 9285
24|Aleja Krasińskiego|541 9281,556 9264,600 9243,640 9233,690 9244
24|Aleja Słowackiego|690 9244,720 9310,740 9400,742 9437
20||541 9281,522 9272,480 9344,440 9367,390 9352
18|Powstania Warszawskiego|656 9605,590 9602,531 9621
13|Monte Cassino|480 9344,470 9290,452 9240
9|Barska|500 9310,484 9280
9|Madalińskiego|512 9330,496 9300
8|Rozdroże|466 9330,452 9290
11|Konopnickiej|440 9367,452 9400`;

/** Quiet streets between the known ones: a corner, the opposite corner, the angle in degrees, two steps in metres. */
const GRIDS: readonly (readonly [number, number, number, number, number, number, number])[] = [
  [700, 9240, 745, 9430, 12, 118, 150], [655, 9455, 740, 9600, 4, 120, 165], [560, 9500, 645, 9600, 8, 118, 150], [540, 9540, 578, 9620, 14, 110, 130],
  [470, 9200, 535, 9330, 24, 120, 140], [380, 9400, 440, 9500, 38, 112, 140], [375, 9500, 440, 9620, 18, 116, 150], [440, 9560, 482, 9660, 20, 104, 140],
  [545, 9238, 640, 9318, 6, 104, 150], [640, 9240, 700, 9330, 40, 112, 150], [490, 9400, 530, 9520, 26, 96, 120], [545, 9395, 600, 9440, 10, 92, 120],
];
const BRIDGES = [[541, 9281, 522, 9272], [497, 9366, 484, 9340], [4672, 9476, 4655, 9484], [466, 9453, 452, 9459], [500, 9531, 478, 9546], [531, 9621, 500, 9634]] as const;

const RYNEK = { ...toM(50.0617, 19.9373), turn: -0.14 };
const WAWEL = toM(50.0541, 19.9354);
/** Middle, half of the width, half of the height, turn. */
const SQUARES: readonly (readonly [P, number, number, number])[] = [
  [RYNEK, 100, 100, RYNEK.turn], [toM(50.0517, 19.9449), 34, 40, 0.3], [toM(50.0463, 19.9541), 46, 24, 0.5],
  [toM(50.0449, 19.9484), 34, 26, 0.4], [toM(50.0637, 19.9343), 26, 32, 0.2], [toM(50.0617, 19.9403), 24, 38, -0.14],
];
/** Middle, width, depth, turn, height. The Cloth Hall, St Mary's with its two towers, the Town Hall Tower, the castle. */
const LANDMARKS: readonly (readonly [number, number, number, number, number, number])[] = [
  [RYNEK.x - 4, RYNEK.y, 24, 106, RYNEK.turn, 14], [RYNEK.x + 122, RYNEK.y - 62, 74, 30, RYNEK.turn, 20], [RYNEK.x + 92, RYNEK.y - 72, 14, 14, RYNEK.turn, 52],
  [RYNEK.x + 92, RYNEK.y - 48, 14, 14, RYNEK.turn, 40], [RYNEK.x - 46, RYNEK.y + 34, 14, 14, RYNEK.turn, 40],
  [WAWEL.x - 40, WAWEL.y - 20, 90, 34, -0.4, 20], [WAWEL.x + 50, WAWEL.y - 44, 84, 74, -0.3, 16], [WAWEL.x - 60, WAWEL.y - 42, 14, 14, -0.4, 50], [WAWEL.x - 88, WAWEL.y + 4, 14, 14, -0.4, 42],
];

const segment = (p: P, a: P, b: P): number => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
};
const toLine = (p: P, line: readonly P[]): number => line.reduce((near, b, i) => (i ? Math.min(near, segment(p, line[i - 1]!, b)) : near), Infinity);

/** A box seen a little from the south: its roof stands `h` metres further north, and below it one sees the wall. */
function box(corners: P[], h: number): { wall: Ring; roof: Ring } {
  const roof = corners.map((c) => ({ x: c.x, y: c.y - h }));
  // The hull of both squares, walked around once.
  const all = [...corners, ...roof].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (points: P[]) => {
    const out: P[] = [];
    for (const p of points) {
      while (out.length > 1 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return { wall: closed([...half(all), ...half([...all].reverse())]), roof: closed(roof) };
}
const closed = (points: readonly P[]): Ring => {
  const ring = points.map(toDeg);
  return [...ring, ring[0]!];
};
const turned = (x: number, y: number, w: number, d: number, turn: number): P[] =>
  ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => {
    const a = (u * w) / 2;
    const b = (v * d) / 2;
    return { x: x + a * Math.cos(turn) - b * Math.sin(turn), y: y + a * Math.sin(turn) + b * Math.cos(turn) };
  });

/** Yields between two pieces of work; the last value is the town. */
export function* buildTown(): Generator<undefined, Town> {
  let seed = 7;
  const random = (): number => ((seed = (seed * 16_807) % 2_147_483_647) - 1) / 2_147_483_646;
  const line = (points: readonly (readonly [number, number])[]) => points.map(([lng, lat]) => toM(lat, lng));
  const river = line(KRAKOW_OUTLINE.river).filter((p) => Math.abs(p.x) < 4000);
  const ring = line(KRAKOW_OUTLINE.ring);
  const taken = (p: P, more = 0): boolean =>
    toLine(p, river) < 78 + more || toLine(p, ring) < 38 + more || Math.hypot(p.x - RYNEK.x, p.y - RYNEK.y) < 128 + more || Math.hypot(p.x - WAWEL.x, p.y - WAWEL.y) < 165 + more ||
    SQUARES.some(([c, w, h]) => Math.hypot(p.x - c.x, p.y - c.y) < Math.max(w, h) + 4 + more);

  const streets: Street[] = STREETS.split('\n').map((row) => {
    const [w, name = '', points = ''] = row.split('|');
    return { w: Number(w), name, pts: points.split(',').map((pair) => { const [lat, lng] = pair.split(' ').map(Number); return short(lat!, lng!); }) };
  });

  const quiet: Street[] = [];
  for (const [la, ln, lb, le, degrees, stepA, stepB] of GRIDS) {
    const a = short(la, ln);
    const b = short(lb, le);
    const [x0, x1, y0, y1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const middle = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
    const reach = Math.hypot(x1 - x0, y1 - y0) / 2;
    const turn = (degrees * Math.PI) / 180;
    for (const [angle, step] of [[turn, stepA], [turn + Math.PI / 2, stepB]] as const) {
      for (let off = -reach; off < reach; off += step * (0.85 + random() * 0.3)) {
        let run: P[] = [];
        const flush = () => {
          if (run.length > 4) quiet.push({ w: 7, name: '', pts: [run[0]!, run[run.length - 1]!] });
          run = [];
        };
        for (let s = -reach; s < reach; s += 16) {
          const p = { x: middle.x + Math.cos(angle) * s - Math.sin(angle) * off, y: middle.y + Math.sin(angle) * s + Math.cos(angle) * off };
          if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1 || taken(p, 14)) flush();
          else run.push(p);
        }
        flush();
      }
    }
    yield;
  }

  // What is already built on, in squares of four metres.
  const G = 4;
  const [X0, Y0, NX, NY] = [-2100, -2700, 1150, 1250];
  const busy = new Uint8Array(NX * NY);
  const mark = (x: number, y: number, r: number): void => {
    const n = Math.ceil(r / G);
    const cx = Math.round((x - X0) / G);
    const cy = Math.round((y - Y0) / G);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      if (i * i + j * j <= n * n && cx + i >= 0 && cy + j >= 0 && cx + i < NX && cy + j < NY) busy[(cy + j) * NX + cx + i] = 1;
    }
  };
  const free = (x: number, y: number): boolean => {
    const cx = Math.round((x - X0) / G);
    const cy = Math.round((y - Y0) / G);
    return cx >= 0 && cy >= 0 && cx < NX && cy < NY && !busy[cy * NX + cx];
  };
  const all = [...streets, ...quiet];
  for (const { pts, w } of all) for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1]!, pts[i]!];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    for (let t = 0; t < d; t += 4) mark(a.x + ((b.x - a.x) * t) / d, a.y + ((b.y - a.y) * t) / d, w / 2 + 1);
  }
  yield;

  // Houses of one 220 m square make one feature: hundreds of things for the map to carry and not thousands.
  const blocks = new Map<string, { walls: Ring[]; roofs: [Ring[], Ring[], Ring[]] }>();
  const blockAt = (x: number, y: number) => {
    const key = `${Math.floor(x / 220)}:${Math.floor(y / 220)}`;
    let block = blocks.get(key);
    if (!block) blocks.set(key, (block = { walls: [], roofs: [[], [], []] }));
    return block;
  };
  let turn = 0;
  for (const { pts, w: width } of all) {
    if (++turn % 8 === 0) yield;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1]!, pts[i]!];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const [ux, uy] = [(b.x - a.x) / d, (b.y - a.y) / d];
      for (const side of [-1, 1]) for (let t = 6; t < d - 8; ) {
        const w = 10 + random() * 11;
        const deep = 12 + random() * 8;
        const off = width / 2 + 3.5;
        const [nx, ny] = [-uy * side, ux * side];
        const x = a.x + ux * (t + w / 2) + nx * (off + deep / 2);
        const y = a.y + uy * (t + w / 2) + ny * (off + deep / 2);
        const back = (sign: number) => free(x + sign * ux * w * 0.32 + nx * deep * 0.36, y + sign * uy * w * 0.32 + ny * deep * 0.36);
        if (free(x, y) && back(1) && back(-1) && !taken({ x, y })) {
          const house = box(turned(x, y, w, deep, Math.atan2(uy, ux)), 8 + random() * 3);
          const block = blockAt(x, y);
          block.walls.push(house.wall);
          block.roofs[Math.floor(random() * 3) as 0 | 1 | 2].push(house.roof);
          mark(x, y, Math.min(w, deep) * 0.42);
        }
        t += w + (random() < 0.1 ? 7 : 0.4);
      }
    }
  }
  yield;

  const features: Town['features'] = [];
  const add = (properties: Record<string, string | number>, geometry: Geometry) => void features.push({ type: 'Feature', id: features.length, properties, geometry });
  for (const { w, name, pts } of streets) add({ kind: w < 12 ? 'street' : 'avenue', w, name }, { type: 'LineString', coordinates: pts.map(toDeg) });
  add({ kind: 'quiet', w: 7 }, { type: 'MultiLineString', coordinates: quiet.map(({ pts }) => pts.map(toDeg)) });
  add({ kind: 'bridge', w: 20 }, { type: 'MultiLineString', coordinates: BRIDGES.map(([a, b, c, d]) => [toDeg(short(a, b)), toDeg(short(c, d))]) });
  add({ kind: 'square' }, { type: 'MultiPolygon', coordinates: SQUARES.map(([c, w, h, t]) => [closed(turned(c.x, c.y, w * 2, h * 2, t))]) });
  add({ kind: 'hill' }, { type: 'Polygon', coordinates: [closed(Array.from({ length: 28 }, (_, i) => { const a = (i / 14) * Math.PI; const [u, v] = [Math.cos(a) * 180, Math.sin(a) * 120]; return { x: WAWEL.x + u * Math.cos(-0.5) - v * Math.sin(-0.5), y: WAWEL.y + u * Math.sin(-0.5) + v * Math.cos(-0.5) }; }))] });
  for (const { walls, roofs } of blocks.values()) {
    add({ kind: 'wall' }, { type: 'MultiPolygon', coordinates: walls.map((r) => [r]) });
    roofs.forEach((some, roof) => some.length && add({ kind: 'roof', roof }, { type: 'MultiPolygon', coordinates: some.map((r) => [r]) }));
  }
  for (const [x, y, w, d, t, h] of LANDMARKS) {
    const { wall, roof } = box(turned(x, y, w, d, t), h);
    add({ kind: 'wall' }, { type: 'Polygon', coordinates: [wall] });
    add({ kind: 'roof', roof: 3 }, { type: 'Polygon', coordinates: [roof] });
  }
  return { type: 'FeatureCollection', features };
}

let made: Promise<Town> | null = null;
/** One piece at a time, no longer than a few milliseconds, with room for a finger between them. */
export function town(): Promise<Town> {
  return (made ??= new Promise((resolve) => {
    const work = buildTown();
    const slice = () => {
      const end = performance.now() + 7;
      for (;;) {
        const step = work.next();
        if (step.done) return resolve(step.value);
        if (performance.now() > end) break;
      }
      setTimeout(slice, 0);
    };
    slice();
  }));
}

/** Corners in one portion: handing them over takes a phone a few hundredths of a second. */
const AT_ONCE = 4200;
const count = (line: readonly unknown[]): number => (typeof line[0] === 'number' ? 1 : line.reduce<number>((sum, part) => sum + count(part as readonly unknown[]), 0));
/** The town in portions. All of it at once would hold the main thread for a third of a second on a slow phone. */
export function* portions({ features }: Town): Generator<Town['features'], void> {
  let some: Town['features'] = [];
  let corners = 0;
  for (const feature of features) {
    some.push(feature);
    corners += count(feature.geometry.coordinates);
    if (corners < AT_ONCE) continue;
    yield some;
    some = [];
    corners = 0;
  }
  if (some.length) yield some;
}
