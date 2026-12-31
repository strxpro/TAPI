"""
Cuts the maps of the example towns out of OpenStreetMap. Once a year is plenty: streets change slowly.

    python3 -m venv /tmp/mapy && /tmp/mapy/bin/pip install pmtiles shapely mapbox-vector-tile numpy
    /tmp/mapy/bin/python tools/mapy/wytnij.py pl-skoczow --source=<file.pmtiles or address>

It writes src/view/assets/mapy/<town>.ts: the middle of the town as short numbers. The app draws it in the first frame, before
any map library is awake, and shows it instead of tiles when there is no network.

The source is a build of Protomaps (basemap 4.x), a local file or an address that answers `Range`. See README.md here.
"""
import argparse, collections, gzip, json, math, pathlib, sys, urllib.request, zlib
import mapbox_vector_tile as mvt
import numpy as np
import shapely
from concurrent.futures import ThreadPoolExecutor
from pmtiles.reader import MmapSource, Reader
from shapely import affinity
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, unary_union

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from miejscowosci import TOWNS  # noqa: E402

E = 4096          # units in a tile; at zoom 14 one unit is about 0.38 m in Poland
TOP = 14          # the last zoom of the pack, the same as in OpenMapTiles; the map enlarges it further
BUFFER = 80       # what a tile knows of its neighbours, or a wide street would end at the edge

# ───────────────────────────────────────────────────────────── reading ──


class Web:
    """Range requests, the same block never twice, also in the next run when there is a folder to keep them."""

    def __init__(self, url, keep=None):
        self.url, self.sum, self.asked, self.known = url, 0, 0, {}
        self.keep = pathlib.Path(keep) if keep else None
        if self.keep:
            self.keep.mkdir(parents=True, exist_ok=True)

    def __call__(self, offset, length):
        if (offset, length) not in self.known:
            file = self.keep and self.keep / f'{self.url.rsplit("/", 1)[-1]}-{offset}-{length}'
            if file and file.exists():
                self.known[offset, length] = file.read_bytes()
            else:
                self.known[offset, length] = self.ask(offset, length)
                if file:
                    file.write_bytes(self.known[offset, length])
        return self.known[offset, length]

    def ask(self, offset, length):
        head = {'Range': f'bytes={offset}-{offset + length - 1}', 'User-Agent': 'map-cutter/1'}
        with urllib.request.urlopen(urllib.request.Request(self.url, headers=head), timeout=60) as answer:
            if answer.status != 206:
                raise SystemExit(f'{self.url} does not answer Range ({answer.status})')
            data = answer.read()
        self.sum += len(data)
        self.asked += 1
        return data


def tile_of(lat, lng, z):
    n = 2 ** z
    return (lng + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


class Raw:
    """Features of the source in units of the town: zoom 14 × 4096, counted from `origin`."""

    def __init__(self, reader, origin):
        self.reader, self.origin, self.tiles, self.gone = reader, origin, {}, set()

    def tile(self, z, x, y):
        key = (z, x, y)
        if key not in self.tiles:
            data = self.reader.get(z, x, y)
            if data is None:
                self.gone.add(key)
                self.tiles[key] = {}
            else:
                self.tiles[key] = mvt.decode(gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data, default_options={'y_coord_down': True})
        return self.tiles[key]

    def ahead(self, z, area):
        """The tiles of an area, a few at a time: one after another they take minutes."""
        size = E * 2.0 ** (TOP - z)
        x0, y0, x1, y1 = [math.floor((v + self.origin[i % 2]) / size) for i, v in enumerate(area)]
        with ThreadPoolExecutor(6) as pool:
            list(pool.map(lambda at: self.reader.get(z, *at), [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]))

    def features(self, layer, z, area):
        """Every feature of a layer in `area`, cut to its own tile, so that nothing is there twice."""
        size = E * 2.0 ** (TOP - z)
        ox, oy = self.origin
        x0, y0 = math.floor((area[0] + ox) / size), math.floor((area[1] + oy) / size)
        x1, y1 = math.ceil((area[2] + ox) / size), math.ceil((area[3] + oy) / size)
        for x in range(x0, x1):
            for y in range(y0, y1):
                found = self.tile(z, x, y).get(layer)
                if not found:
                    continue
                k = size / found['extent']
                left, top = x * size - ox, y * size - oy
                own = box(left, top, left + size, top + size)
                for f in found['features']:
                    shape = shapely.geometry.shape(f['geometry'])
                    shape = affinity.affine_transform(shape, [k, 0, 0, k, left, top])
                    if shape.geom_type not in ('Point', 'MultiPoint') and not own.contains(shape):
                        if not shape.is_valid:
                            shape = shapely.make_valid(shape)
                        shape = shape.intersection(own)
                    elif shape.geom_type == 'Point' and not (left <= shape.x < left + size and top <= shape.y < top + size):
                        continue
                    if not shape.is_empty:
                        yield f['properties'], f.get('id', 0), shape


# ──────────────────────────────────────────────── the names of OpenMapTiles ──

WOOD = {'wood', 'forest'}
PARK = {'park', 'garden', 'village_green', 'recreation_ground', 'playground', 'golf_course', 'zoo', 'common', 'dog_park'}
GRASS = {'grassland', 'grass', 'meadow', 'farmland', 'scrub', 'heath', 'orchard', 'vineyard', 'allotments', 'plant_nursery', 'wetland', 'cemetery', 'farmyard'}
SAND = {'beach', 'sand', 'dune'}
ROADS = {
    **dict.fromkeys(['motorway', 'motorway_link'], 'motorway'), **dict.fromkeys(['trunk', 'trunk_link'], 'trunk'),
    **dict.fromkeys(['primary', 'primary_link'], 'primary'), **dict.fromkeys(['secondary', 'secondary_link'], 'secondary'),
    **dict.fromkeys(['tertiary', 'tertiary_link'], 'tertiary'), **dict.fromkeys(['residential', 'unclassified', 'living_street', 'road'], 'minor'),
    'service': 'service', 'busway': 'busway', 'track': 'track',
    **dict.fromkeys(['path', 'footway', 'pedestrian', 'cycleway', 'steps', 'bridleway'], 'path'),
    'rail': 'rail', 'narrow_gauge': 'rail', **dict.fromkeys(['tram', 'subway', 'light_rail', 'funicular'], 'transit'), 'pier': 'pier',
}
#: from which zoom a kind of road is there at all, as in OpenMapTiles
SINCE = {'motorway': 5, 'trunk': 5, 'primary': 7, 'secondary': 9, 'tertiary': 11, 'minor': 12, 'service': 13, 'busway': 13, 'track': 14, 'path': 14, 'rail': 10, 'transit': 13, 'pier': 13}


def polygons(shape):
    if shape.is_empty:
        return []
    if shape.geom_type == 'Polygon':
        return [shape]
    return [p for part in getattr(shape, 'geoms', []) for p in polygons(part)]


def lines(shape):
    if shape.is_empty:
        return []
    if shape.geom_type == 'LineString':
        return [shape]
    return [p for part in getattr(shape, 'geoms', []) for p in lines(part)]


def joined(parts, tolerance, least=0.0):
    """Streets cut by tiles and crossings put back together, straightened by no more than `tolerance`."""
    every = lines(shapely.set_precision(MultiLineString([l for p in parts for l in lines(p)]), 1.0, mode='pointwise'))
    every = [l for l in every if l.length > 0]
    if not every:
        return []
    merged = lines(linemerge(MultiLineString(every)))
    return [l.simplify(tolerance) for l in merged if l.length >= least]


def filled(parts, tolerance, least, grow=0.6):
    """One shape of many: neighbours melt together, crumbs and small holes are gone."""
    every = [p if p.is_valid else shapely.make_valid(p) for part in parts for p in polygons(part)]
    if not every:
        return []
    whole = unary_union([p.buffer(grow, join_style='mitre') for p in every])
    out = []
    for p in polygons(whole):
        if p.area < least:
            continue
        p = Polygon(p.exterior, [hole for hole in p.interiors if Polygon(hole).area >= least]).simplify(tolerance)
        out += [q for q in polygons(p if p.is_valid else shapely.make_valid(p)) if q.area >= least]
    return out


Layers = dict  # name of the layer → [(properties, geometry, id)]


def take(raw, z, area, zoom):
    """Everything the style draws at `zoom`, from the raw tiles of `z`. Lengths below are in units of zoom 14."""
    step = 2.0 ** (TOP - zoom)     # one unit of the tile that is being made
    m2 = 1 / 0.38 ** 2             # a square metre
    out = collections.defaultdict(list)

    land = collections.defaultdict(list)
    squares, piers = [], []
    for p, _, shape in raw.features('landuse', z, area):
        kind = p.get('kind')
        name = 'wood' if kind in WOOD else 'park' if kind in PARK else 'grass' if kind in GRASS else 'sand' if kind in SAND else None
        if name:
            land[name].append(shape)
        elif kind == 'pedestrian':
            squares.append(shape)
        elif kind == 'pier':
            piers.append(shape)
    for name, parts in land.items():
        least = {'park': 250, 'sand': 80}.get(name, 1500) * m2 * step ** 1.6
        shapes = filled(parts, (2.6 if name in ('park', 'sand') else 5) * step, least)
        tags = {'class': 'grass', 'subclass': 'park'} if name == 'park' else {'class': 'sand', 'subclass': 'beach'} if name == 'sand' else {'class': name}
        if shapes:
            out['landcover'].append((tags, MultiPolygon(shapes), None))

    pools, streams = [], collections.defaultdict(list)
    for p, _, shape in raw.features('water', z, area):
        if shape.geom_type in ('Polygon', 'MultiPolygon'):
            pools.append(shape)
        elif 'Line' in shape.geom_type and not p.get('is_tunnel'):
            kind = p.get('kind')
            streams[('river' if kind == 'river' else 'canal' if kind == 'canal' else 'stream', p.get('name') if kind in ('river', 'canal') else None)].append(shape)
    wet = filled(pools, 1.6 * step, 60 * m2 * step ** 1.6)
    if wet:
        out['water'].append(({'class': 'lake'}, MultiPolygon(wet), None))
    for (kind, name), parts in streams.items():
        got = joined(parts, 2 * step, 30 * step)
        if got:
            out['waterway'].append(({'class': kind, **({'name': name} if name else {})}, MultiLineString(got), None))

    ways, names = collections.defaultdict(list), collections.defaultdict(list)
    for p, _, shape in raw.features('roads', z, area):
        kind = ROADS.get(p.get('kind_detail')) or {'highway': 'motorway', 'path': 'path', 'minor_road': 'minor', 'other': None}.get(p.get('kind'))
        if not kind or p.get('is_tunnel') or not lines(shape):
            continue
        if zoom >= SINCE.get(kind, 14):
            ways[kind].append(shape)
        if zoom == TOP and p.get('name') and kind not in ('rail', 'transit', 'service', 'track'):
            names[(p['name'], 'minor' if kind == 'path' else kind)].append(shape)
    for kind, parts in ways.items():
        got = joined(parts, (1.6 if zoom == TOP else 1.2) * step, (14 if kind in ('path', 'service', 'track') else 0) * step)
        if got:
            out['transportation'].append(({'class': kind}, MultiLineString(got), None))
    for (name, kind), parts in names.items():
        # Only letters walk on these lines, so they may be straighter than the street.
        got = joined(parts, 5, 110)
        if got:
            out['transportation_name'].append(({'name': name, 'class': kind}, MultiLineString(got), None))
    if zoom >= 13:
        for kind, parts in (('path', squares), ('pier', piers)):
            got = filled(parts, 2 * step, 120 * m2 * step)
            if got:
                out['transportation'].append(({'class': kind}, MultiPolygon(got), None))

    if zoom >= 13:
        houses = collections.defaultdict(list)
        for p, ident, shape in raw.features('buildings', z, area):
            if p.get('kind') == 'building' and polygons(shape):
                houses[ident].append(shape)
        roofs = [[], [], []]
        for ident, parts in houses.items():
            for p in filled(parts, 1.5 * step, 22 * m2 * step ** 1.3, 0.01):
                # Blocks of the coarser zoom hold many houses in one number: the place chooses the roof then.
                number = ident & 0xFFFFFFFFFFF if zoom == TOP else int(p.centroid.x // 90 + p.centroid.y // 70)
                roofs[number % 3].append(p)
        for roof, some in enumerate(roofs):
            if some:
                out['building'].append(({}, MultiPolygon(some) if zoom == TOP else MultiPolygon([q for p in some for q in polygons(p)]), roof))

    for p, _, shape in raw.features('places', z, area):
        kind = p.get('kind_detail')
        if kind in ('city', 'town', 'village', 'hamlet', 'suburb', 'quarter', 'neighbourhood', 'borough') and p.get('name'):
            out['place'].append(({'class': kind, 'name': p['name'], 'rank': int(p.get('min_zoom', 12))}, shape, None))
    return out


# ───────────────────────────────────────────────────────────── writing ──

LETTERS = ' !#$%&()*+,-./0123456789:;=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{|}~'
BASE, ONE = len(LETTERS), 75


def number(value, out):
    """The other side of `openMini` in src/view/map/mini.ts: small numbers are one letter."""
    n = -2 * value - 1 if value < 0 else 2 * value
    if n < ONE:
        out.append(LETTERS[n])
        return
    n -= ONE
    room = (BASE - 2 - ONE) * BASE
    if n < room:
        out += [LETTERS[ONE + n // BASE], LETTERS[n % BASE]]
    elif n < BASE ** 2:
        out += [LETTERS[BASE - 2], LETTERS[n // BASE], LETTERS[n % BASE]]
    else:
        out += [LETTERS[BASE - 1], LETTERS[n // BASE ** 2], LETTERS[n // BASE % BASE], LETTERS[n % BASE]]


def named(found, frame, x0, y0, q):
    """For every street its longest straight piece in the middle of the town: a name can lie there."""
    best = {}
    order = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3}
    for tags, shape, _ in found.get('transportation_name', []):
        for line in lines(shape.intersection(frame)):
            pts = list(line.simplify(14).coords)
            for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                long = math.hypot(bx - ax, by - ay)
                if long > 120 and long > best.get(tags['name'], (0,))[0]:
                    turn = math.degrees(math.atan2(by - ay, bx - ax))
                    turn = turn - 180 if turn > 90 else turn + 180 if turn <= -90 else turn
                    best[tags['name']] = (long, order.get(tags['class'], 4), [round(((ax + bx) / 2 - x0) / q), round(((ay + by) / 2 - y0) / q), round(turn), round(long / q), tags['name']])
    return [entry for *_, entry in sorted(best.values(), key=lambda b: (b[1], -b[0]))][:70]


#: What lies around the middle, kilometres from it: west, north, east, south. Water, greens and main roads, no houses.
AROUND = (4.5, 6, 4.5, 6)
#: the same order as GROUPS in src/view/map/mini.ts
NAMES = ['green', 'garden', 'sand', 'stream', 'water', 'river', 'square', 'path', 'street', 'avenue', 'motorway', 'rail', 'roof0', 'roof1', 'roof2']


def mini(found, area, q, origin, houses=(2, 25), middle=None):
    """
    A piece of the world as short numbers: src/view/map/mini.ts reads it. One number = `q` units of zoom 14 (0.38 m each).
    For every layer: how many shapes; for every shape: how many corners, then the way from one corner to the next.
    `middle`: this is what lies around that box, which has a map of its own: only what one sees from far away.
    """
    x0, y0, x1, y1 = area
    frame = box(*area)
    out = []
    pen = [0, 0]
    weights = []

    def put(shapes, flat, tolerance, shortest=0, under=60):
        """`under`: how far it goes below the map of the middle, so that no line shows where they meet."""
        frame = around(under) if middle else box(*area)
        rings = []
        for shape in shapes:
            shape = shape if shape.is_valid else shapely.make_valid(shape)
            shape = shape.intersection(frame)
            shape = shape.simplify(tolerance) if tolerance else shape
            for part in polygons(shape) if flat else lines(shape):
                if part.length < shortest:
                    continue
                # The outside turns one way and its holes the other, and they stay together: src/view/map/offline.ts counts on it.
                part = orient(part, 1.0) if flat else part
                whole = []
                for ring in ([part.exterior, *part.interiors] if flat else [part]):
                    pts = []
                    for x, y in ring.coords:
                        p = (round((x - x0) / q), round((y - y0) / q))
                        if not pts or pts[-1] != p:
                            pts.append(p)
                    if flat and pts[0] == pts[-1]:
                        pts.pop()
                    if len(pts) >= (3 if flat else 2):
                        whole.append(pts)
                    elif not whole:
                        break
                if whole:
                    rings.append(whole)
        before = len(out)
        rings = by_way(rings, flat, pen)
        number(len(rings), out)
        for ring in rings:
            number(len(ring), out)
            for x, y in ring:
                number(x - pen[0], out)
                number(y - pen[1], out)
                pen[0], pen[1] = x, y
        weights.append((NAMES[len(weights)], len(zlib.compress(''.join(out[before:]).encode(), 9))))

    def around(under):
        a, b, c, d = middle
        return box(*area).difference(box(a + under, b + under, c - under, d - under))

    def of(layer, test):
        return [g for tags, shape, ident in found.get(layer, []) if test(tags, shape, ident) for g in shape.geoms]

    flat = lambda s: 'Polygon' in s.geom_type  # noqa: E731
    if middle:
        # The greens let the land through: far below the other map they would be darker. 16 is what rounding may take away.
        ha = 1e4 / 0.38 ** 2
        put(large(of('landcover', lambda t, s, i: t['class'] in ('grass', 'wood') and 'subclass' not in t), 12 * ha, 60), True, 90, under=16)
        put(large(of('landcover', lambda t, s, i: t.get('subclass') == 'park'), 4 * ha, 20), True, 50, under=16)
        put(large(of('landcover', lambda t, s, i: t['class'] == 'sand'), ha, 0), True, 30)
        put([], False, 0)
        put(large(of('water', lambda t, s, i: True), ha, 0), True, 24)
        put(of('waterway', lambda t, s, i: t['class'] == 'river'), False, 24)
        put([], True, 0)
        put([], False, 0)
        for kinds in (('tertiary',), ('primary', 'secondary'), ('motorway', 'trunk'), ('rail',)):
            put(of('transportation', lambda t, s, i, kinds=kinds: not flat(s) and t['class'] in kinds), False, 24, 700)
        for _ in range(3):
            put([], True, 0)
        return ready(x0, y0, x1, y1, q, origin, out), weights
    put(of('landcover', lambda t, s, i: t['class'] in ('grass', 'wood') and 'subclass' not in t), True, 8)
    put(of('landcover', lambda t, s, i: t.get('subclass') == 'park'), True, 4)
    put(of('landcover', lambda t, s, i: t['class'] == 'sand'), True, 3)
    put(of('waterway', lambda t, s, i: t['class'] != 'river'), False, 4)
    put(of('water', lambda t, s, i: True), True, 3)
    put(of('waterway', lambda t, s, i: t['class'] == 'river'), False, 4)
    put(of('transportation', lambda t, s, i: flat(s)), True, 3)
    put(of('transportation', lambda t, s, i: not flat(s) and t['class'] in ('path', 'track')), False, 6 if q > 3 else 4, 400 if q > 3 else 90)
    put(of('transportation', lambda t, s, i: not flat(s) and t['class'] in ('tertiary', 'minor', 'service', 'busway')), False, 2.5)
    put(of('transportation', lambda t, s, i: not flat(s) and t['class'] in ('primary', 'secondary')), False, 2.5)
    put(of('transportation', lambda t, s, i: not flat(s) and t['class'] in ('motorway', 'trunk')), False, 2.5)
    put(of('transportation', lambda t, s, i: not flat(s) and t['class'] in ('rail', 'transit')), False, 4)
    # Neighbours under roofs of one colour become one house: nobody sees it, and a dense town weighs half as much.
    coarse, least = houses
    for roof in range(3):
        some = [p for p in of('building', lambda t, s, i, roof=roof: i == roof) if p.intersects(frame) and stays(p.centroid, area)]
        put(filled(some, coarse, least / 0.38 ** 2, 0.8), True, 0)
    return {**ready(x0, y0, x1, y1, q, origin, out), 'names': named(found, frame, x0, y0, q)}, weights


def patchy(x, y):
    """0-1, the same for a whole block of houses, and never by chance: the next cut has the same edge."""
    def corner(i, j):
        v = math.sin(i * 127.1 + j * 311.7) * 43758.5453
        return v - math.floor(v)
    i, j = math.floor(x), math.floor(y)
    u, v = [t * t * (3 - 2 * t) for t in (x - i, y - j)]
    return (corner(i, j) * (1 - u) + corner(i + 1, j) * u) * (1 - v) + (corner(i, j + 1) * (1 - u) + corner(i + 1, j + 1) * u) * v


def stays(at, area, wide=240 / 0.38, block=70 / 0.38):
    """Towards the edge of the map there are fewer and fewer blocks of houses, or the town would end like a cut cake."""
    inside = min(at.x - area[0], at.y - area[1], area[2] - at.x, area[3] - at.y) / wide
    return inside >= 1 or patchy(at.x / block, at.y / block) < inside * 0.9


def by_way(shapes, flat, pen):
    """Always the nearest shape next, and from its nearest corner: the way there is a short number, and there are thousands of them."""
    if not shapes:
        return []
    spots, owner, place = [], [], []
    for i, whole in enumerate(shapes):
        ring = whole[0]
        for k in range(len(ring)) if flat else (0, len(ring) - 1):
            spots.append(ring[k])
            owner.append(i)
            place.append(k)
    spots, owner = np.array(spots, dtype=np.int64), np.array(owner)
    free = np.ones(len(spots), dtype=bool)
    at, out = np.array(pen), []
    turned = lambda ring, k: ring[k:] + ring[:k]  # noqa: E731
    for _ in shapes:
        way = np.abs(spots - at).sum(axis=1)
        way[~free] = 1 << 40
        best = int(way.argmin())
        free[owner == owner[best]] = False
        first, *holes = shapes[owner[best]]
        out.append(turned(first, place[best]) if flat else first if place[best] == 0 else first[::-1])
        for hole in holes:
            x, y = out[-1][-1]
            out.append(turned(hole, min(range(len(hole)), key=lambda k: abs(hole[k][0] - x) + abs(hole[k][1] - y))))
        at = np.array(out[-1][-1])
    return out


def large(shapes, least, near):
    """Fields a road runs through become one; what is small, and small holes, are gone."""
    whole = unary_union([shape.buffer(near, join_style='mitre') for shape in shapes]).buffer(-near, join_style='mitre') if shapes else Polygon()
    return [Polygon(p.exterior, [hole for hole in p.interiors if Polygon(hole).area >= least]) for p in polygons(whole) if p.area >= least]


def ready(x0, y0, x1, y1, q, origin, out):
    return {
        'at': [round((x0 + origin[0]) / E, 6), round((y0 + origin[1]) / E, 6)],
        'size': [round((x1 - x0) / q), round((y1 - y0) / q)], 'grid': q, 'shapes': ''.join(out),
    }


def area_of(center, reach, origin):
    w, n, e, s = reach if isinstance(reach, (tuple, list)) else (reach,) * 4
    lat, lng = center
    dy, dx = 1 / 110.57, 1 / (111.32 * math.cos(math.radians(lat)))
    x0, y0 = tile_of(lat + n * dy, lng - w * dx, TOP)
    x1, y1 = tile_of(lat - s * dy, lng + e * dx, TOP)
    return [round(x0 * E - origin[0]), round(y0 * E - origin[1]), round(x1 * E - origin[0]), round(y1 * E - origin[1])]


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('town', choices=TOWNS)
    args.add_argument('--source', required=True)
    args.add_argument('--cache', help='a folder for what was read from the network')
    args.add_argument('--out', default=str(ROOT))
    options = args.parse_args()
    town = TOWNS[options.town]
    web = Web(options.source, options.cache) if options.source.startswith('http') else None
    reader = Reader(web or MmapSource(open(options.source, 'rb')))
    x, y = tile_of(*town['center'], TOP)
    origin = (math.floor(x) * E, math.floor(y) * E)
    raw = Raw(reader, origin)
    middle = area_of(town['center'], town['reach'], origin)
    far = area_of(town['center'], AROUND, origin)

    def found(z, zoom, area, more=120):
        wide = (area[0] - more, area[1] - more, area[2] + more, area[3] + more)
        if web:
            raw.ahead(z, wide)
        return take(raw, z, wide, zoom)

    data, parts = mini(found(15, TOP, middle), middle, town.get('grid', 2), origin, town.get('houses', (2, 25)))
    around, far_parts = mini(found(12, 12, far), far, 32, origin, middle=middle)
    if raw.gone:
        print(f'  {len(raw.gone)} raw tiles are missing in the source')

    file = pathlib.Path(options.out) / 'src/view/assets/mapy' / f'{options.town}.ts'
    file.parent.mkdir(parents=True, exist_ok=True)
    number_of = lambda key: json.dumps(data[key])  # noqa: E731
    file.write_text(
        "/** Made by tools/mapy/wytnij.py. © OpenStreetMap contributors, ODbL. */\n"
        "import type { MiniData } from '../../map/mini';\n\n"
        "export const DATA: MiniData = {\n"
        f"  at: {number_of('at')},\n  size: {number_of('size')},\n  grid: {data['grid']},\n  riverM: {town['river']},\n"
        f"  names: {json.dumps(data['names'], ensure_ascii=False, separators=(',', ':'))},\n"
        f"  shapes: '{data['shapes']}',\n"
        f"  around: {{ at: {json.dumps(around['at'])}, size: {json.dumps(around['size'])}, grid: {around['grid']}, shapes: '{around['shapes']}' }},\n}};\n", encoding='utf8')
    packed = lambda text: len(zlib.compress(text.encode(), 9)) / 1024  # noqa: E731
    print('  ' + ', '.join(f'{name} {weight / 1024:.1f}' for name, weight in parts))
    print('  around: ' + ', '.join(f'{name} {weight / 1024:.1f}' for name, weight in far_parts))
    print(f"  {options.town}: {packed(data['shapes']):.0f} + {packed(around['shapes']):.0f} kB in a pack, {len(data['names'])} names")
    if web:
        print(f'  read from the network: {web.sum / 1024 / 1024:.1f} MB in {web.asked} requests')


main()
