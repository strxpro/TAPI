/**
 * Draws the middle of Kraków in lines for the home page: src/assets/miasto.svg.
 *   node scripts/map.mjs
 * A drawing, not a map: the river, the avenues and the parks come from the outline of the app, the streets
 * below were put down by hand from their corners, the thin lanes between them only fill the picture.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KRAKOW_OUTLINE as K } from '../../src/view/map/outline.ts';

/** The same numbers place the pins: src/lib/city.ts. */
const VIEW = { lat: 50.0535, lng: 19.9455, w: 1600, h: 1200, lngPx: 26_000, latPx: 40_470 };
const at = ([lng, lat]) => [(lng - VIEW.lng) * VIEW.lngPx + VIEW.w / 2, (VIEW.lat - lat) * VIEW.latPx + VIEW.h / 2];
const n = (x) => Number(x.toFixed(1));
/** Corners softened a little, as a hand would draw them. */
const line = (points, close = false) => {
  const p = points.map(at);
  if (p.length < 3) return p.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('');
  let d = `M${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b] = [p[i], p[i + 1]];
    const last = i === p.length - 2;
    d += `Q${n(a[0])} ${n(a[1])} ${n(last ? b[0] : (a[0] + b[0]) / 2)} ${n(last ? b[1] : (a[1] + b[1]) / 2)}`;
  }
  return close ? `${d}Z` : d;
};
const s = (...pairs) => pairs.map(([lat, lng]) => [lng, lat]);

/** Streets by their corners: [lat, lng]. */
const MAIN = [
  s([50.0624, 19.9391], [50.0636, 19.9402], [50.0648, 19.9414]),
  s([50.0606, 19.9385], [50.0585, 19.9384], [50.0565, 19.9381], [50.0548, 19.9386], [50.0538, 19.9396], [50.0514, 19.9424], [50.0488, 19.9438], [50.0462, 19.9453]),
  s([50.0608, 19.9388], [50.0596, 19.9421], [50.0563, 19.9449], [50.0531, 19.9484], [50.0506, 19.9507], [50.0479, 19.9527], [50.0464, 19.9545], [50.0441, 19.9566]),
  s([50.0503, 19.9352], [50.0522, 19.9402], [50.0533, 19.9428], [50.0552, 19.9458], [50.0576, 19.9496], [50.0598, 19.9515]),
  s([50.0462, 19.9453], [50.0443, 19.9444], [50.0410, 19.9430], [50.0370, 19.9415]),
  s([50.0449, 19.9491], [50.0443, 19.9530], [50.0439, 19.9580], [50.0436, 19.9650]),
  s([50.0638, 19.9327], [50.0662, 19.9292], [50.0690, 19.9252]),
  s([50.0660, 19.9384], [50.0692, 19.9372], [50.0740, 19.9350]),
  s([50.0606, 19.9330], [50.0600, 19.9296], [50.0592, 19.9244]),
  s([50.0583, 19.9345], [50.0560, 19.9305], [50.0541, 19.9272]),
  s([50.0654, 19.9432], [50.0650, 19.9480], [50.0645, 19.9545], [50.0650, 19.9620]),
  s([50.0576, 19.9496], [50.0578, 19.9560], [50.0573, 19.9660]),
  s([50.0660, 19.9384], [50.0668, 19.9432], [50.0690, 19.9450], [50.0735, 19.9470]),
  s([50.0650, 19.9480], [50.0625, 19.9493], [50.0598, 19.9515], [50.0560, 19.9560], [50.0522, 19.9588], [50.0490, 19.9612]),
];
const STREETS = [
  s([50.0628, 19.9361], [50.0643, 19.9371], [50.0657, 19.9381]), s([50.0626, 19.9376], [50.0650, 19.9398]),
  s([50.0641, 19.9340], [50.0636, 19.9385], [50.0629, 19.9432]), s([50.0650, 19.9356], [50.0645, 19.9394], [50.0639, 19.9434]),
  s([50.0618, 19.9411], [50.0642, 19.9432]), s([50.0628, 19.9361], [50.0633, 19.9326]), s([50.0609, 19.9355], [50.0606, 19.9330]),
  s([50.0609, 19.9355], [50.0590, 19.9357], [50.0568, 19.9358]), s([50.0593, 19.9330], [50.0590, 19.9357], [50.0586, 19.9384], [50.0589, 19.9420]),
  s([50.0606, 19.9385], [50.0611, 19.9405], [50.0618, 19.9411]), s([50.0568, 19.9358], [50.0565, 19.9381], [50.0560, 19.9410]),
  s([50.0624, 19.9391], [50.0618, 19.9411], [50.0607, 19.9435]), 
  // Kazimierz
  s([50.0498, 19.9432], [50.0503, 19.9449], [50.0509, 19.9466], [50.0513, 19.9484]), s([50.0524, 19.9418], [50.0527, 19.9450], [50.0531, 19.9484]),
  s([50.0533, 19.9481], [50.0522, 19.9486], [50.0512, 19.9484]), s([50.0507, 19.9430], [50.0512, 19.9452], [50.0517, 19.9468]),
  s([50.0490, 19.9437], [50.0492, 19.9470], [50.0496, 19.9508]), s([50.0530, 19.9436], [50.0507, 19.9444], [50.0482, 19.9453]),
  s([50.0526, 19.9449], [50.0511, 19.9455]), s([50.0525, 19.9461], [50.0509, 19.9466], [50.0494, 19.9474]), s([50.0530, 19.9511], [50.0512, 19.9507], [50.0495, 19.9508]),
  s([50.0488, 19.9438], [50.0484, 19.9420], [50.0497, 19.9386]), s([50.0482, 19.9453], [50.0478, 19.9480], [50.0479, 19.9527]), s([50.0514, 19.9424], [50.0506, 19.9396], [50.0497, 19.9386]),
  s([50.0522, 19.9486], [50.0520, 19.9507]), s([50.0542, 19.9443], [50.0531, 19.9449]),
  // Podgórze
  s([50.0449, 19.9491], [50.0464, 19.9481], [50.0471, 19.9478]), s([50.0461, 19.9453], [50.0464, 19.9481], [50.0463, 19.9510], [50.0464, 19.9545]),
  s([50.0449, 19.9491], [50.0445, 19.9468], [50.0443, 19.9444]), s([50.0458, 19.9512], [50.0443, 19.9508], [50.0420, 19.9494]),
  s([50.0464, 19.9545], [50.0459, 19.9590], [50.0452, 19.9640]), s([50.0443, 19.9530], [50.0425, 19.9535], [50.0405, 19.9545]), s([50.0443, 19.9444], [50.0432, 19.9478], [50.0420, 19.9494], [50.0405, 19.9545]),
  s([50.0410, 19.9430], [50.0403, 19.9470], [50.0405, 19.9545]), s([50.0463, 19.9510], [50.0443, 19.9530]),
  // around the old town
  s([50.0690, 19.9252], [50.0675, 19.9320], [50.0668, 19.9378]), s([50.0662, 19.9292], [50.0640, 19.9270], [50.0598, 19.9280]), s([50.0560, 19.9305], [50.0580, 19.9290], [50.0600, 19.9296]),
  s([50.0650, 19.9480], [50.0668, 19.9432]), s([50.0645, 19.9545], [50.0620, 19.9560], [50.0578, 19.9560]), s([50.0607, 19.9435], [50.0600, 19.9470], [50.0598, 19.9515]), s([50.0596, 19.9421], [50.0585, 19.9455], [50.0576, 19.9496]),
  s([50.0692, 19.9372], [50.0690, 19.9450]), s([50.0563, 19.9449], [50.0552, 19.9458]), s([50.0560, 19.9560], [50.0540, 19.9530], [50.0531, 19.9484]), s([50.0506, 19.9507], [50.0530, 19.9511], [50.0540, 19.9530]),
  s([50.0503, 19.9352], [50.0535, 19.9348], [50.0560, 19.9330], [50.0583, 19.9345]),
  s([50.0480, 19.9300], [50.0455, 19.9345], [50.0443, 19.9400], [50.0443, 19.9444]), s([50.0520, 19.9270], [50.0480, 19.9300], [50.0440, 19.9290]), s([50.0410, 19.9430], [50.0425, 19.9370], [50.0440, 19.9290]),
  s([50.0495, 19.9290], [50.0520, 19.9225], [50.0540, 19.9170]), s([50.0470, 19.9320], [50.0480, 19.9240], [50.0490, 19.9170]),
];

/** Lanes: a grid per quarter, turned the way the quarter lies, broken here and there. */
const QUARTERS = [
  { c: [50.0635, 19.9384], r: [0.0028, 0.0052], turn: 0.16, step: 38 }, { c: [50.0512, 19.9462], r: [0.0026, 0.0052], turn: -0.2, step: 36 },
  { c: [50.0440, 19.9520], r: [0.0030, 0.0085], turn: 0.1, step: 46 }, { c: [50.0680, 19.9440], r: [0.0038, 0.0110], turn: -0.12, step: 48 },
  { c: [50.0610, 19.9545], r: [0.0052, 0.0052], turn: 0.3, step: 50 }, { c: [50.0660, 19.9270], r: [0.0045, 0.0060], turn: 0.62, step: 47 },
  { c: [50.0578, 19.9275], r: [0.0030, 0.0050], turn: 0.35, step: 47 }, { c: [50.0480, 19.9590], r: [0.0042, 0.0050], turn: 0.24, step: 51 },
  { c: [50.0418, 19.9360], r: [0.0036, 0.0070], turn: -0.18, step: 52 }, { c: [50.0540, 19.9620], r: [0.0036, 0.0060], turn: 0.1, step: 52 },
  { c: [50.0465, 19.9225], r: [0.0060, 0.0070], turn: 0.4, step: 57 }, { c: [50.0400, 19.9620], r: [0.0030, 0.0080], turn: 0.05, step: 56 },
];
let seed = 7;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const river = K.river.map(at);
const toRiver = ([x, y]) => {
  let best = 1e9;
  for (let i = 1; i < river.length; i++) {
    const [[ax, ay], [bx, by]] = [river[i - 1], river[i]];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return best;
};
const lanes = [];
for (const { c: [lat, lng], r: [dLat, dLng], turn, step } of QUARTERS) {
  const [cx, cy] = at([lng, lat]);
  const [rx, ry] = [dLng * VIEW.lngPx, dLat * VIEW.latPx];
  for (const across of [0, 1]) {
    const reach = Math.max(rx, ry) * 1.2;
    for (let off = -reach; off < reach; off += step * (0.72 + random() * 0.6)) {
      let open = null;
      for (let along = -reach; along <= reach; along += step) {
        const [u, v] = across ? [off, along] : [along, off];
        const x = cx + u * Math.cos(turn) - v * Math.sin(turn);
        const y = cy + u * Math.sin(turn) + v * Math.cos(turn);
        const inside = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1 && toRiver([x, y]) > 40 && random() > 0.045;
        if (inside) open = open ? [open[0], [x, y]] : [[x, y], null];
        if ((!inside || along + step > reach) && open) { if (open[1]) lanes.push(open); open = null; }
      }
    }
  }
}
const lanePath = lanes.map(([[ax, ay], [bx, by]]) => `M${Math.round(ax)} ${Math.round(ay)}L${Math.round(bx)} ${Math.round(by)}`).join('');
const riverPath = line(K.river);
const roads = (list) => list.map((street) => line(street)).join('');
const wide = [...K.borders.map((border) => line(border)), roads(MAIN)].join('');
const ring = [...K.ring, K.ring[0]];
const square = [[50.0628, 19.9361], [50.0624, 19.9391], [50.0606, 19.9385], [50.0609, 19.9355]].map(([lat, lng]) => at([lng, lat]).map(n).join(' ')).join('L');
/** Three landmarks in the line of the old splash drawing, standing on their places. */
const put = (lat, lng, d, scale = 1) => { const [x, y] = at([lng, lat]); return `<path transform="translate(${n(x)} ${n(y)}) scale(${scale})" d="${d}"/>`; };
const HALL = 'M-26 12V-4h52v16zM-26 -4l5-7h42l5 7M-17 12V4a4 4 0 018 0v8M-4 12V4a4 4 0 018 0v8M9 12V4a4 4 0 018 0v8';
const CHURCH = 'M-13 22V-22h12v44M-13 -22l2-9h2l2-15 2 15h2l2 9M1 22V-12h11v34M1 -12c0-6 3-6 3-10h5c0 4 3 4 3 10M-1 4h2M-18 22h36M-9 -14v5M-5 -14v5M6 -4v5';
const CASTLE = 'M-46 20h92M-40 20V-12h13v32M-40 -12l6.5-14 6.5 14M-27 0h30v20M3 20V-20h12v40M3 -20c0-7 4-8 6-14 2 6 6 7 6 14M15 2h24v18M39 20V-8h-10v10M29 -8l5-9 5 9M-19 20v-8a4 4 0 018 0v8M21 9v4M27 9v4M-34 -4v5M9 -11v6';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW.w} ${VIEW.h}" width="${VIEW.w}" height="${VIEW.h}" fill="none" stroke-linecap="round" stroke-linejoin="round">
<style>
.l{fill:#F6F3FF}.g{fill:#CDF3A0}.gs{stroke:#CDF3A0}.w{stroke:#8FDCFF}.b{stroke:#4FC3FF}.e{stroke:#DDD6F2}.r{stroke:#FFF}.q{fill:#FFF;stroke:#DDD6F2}.d path{fill:#FBFAF7;stroke:#FF6A95}
@media(prefers-color-scheme:dark){.l{fill:#251F45}.g{fill:#2F4F8A}.gs{stroke:#2F4F8A}.w{stroke:#1A5FA8}.b{stroke:#2A75BE}.e{stroke:#1C1836}.r{stroke:#4A4A7C}.q{fill:#4A4A7C;stroke:#1C1836}.d path{fill:#14161A;stroke:#FF9EC4}}
</style>
<rect class="l" width="${VIEW.w}" height="${VIEW.h}"/>
${K.parks.map((park) => `<path class="g" d="${line(park, true)}"/>`).join('')}
<path class="r" stroke-width="4" d="${lanePath}"/>
<path class="gs" stroke-width="26" d="${line(ring)}"/>
<path class="b" stroke-width="62" d="${riverPath}"/><path class="w" stroke-width="56" d="${riverPath}"/>
<path class="e" stroke-width="13" d="${roads(STREETS)}"/><path class="r" stroke-width="9" d="${roads(STREETS)}"/>
<path class="e" stroke-width="20" d="${wide}"/><path class="r" stroke-width="15" d="${wide}"/>
<path class="q" stroke-width="2" d="M${square}Z"/>
<g class="d" stroke-width="2">${put(50.0617, 19.9371, HALL)}${put(50.0622, 19.9397, CHURCH)}${put(50.0541, 19.9354, CASTLE, 1.1)}</g>
</svg>
`;
const out = join(import.meta.dirname, '../src/assets');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'miasto.svg'), svg);
console.log(`miasto.svg ${Math.round(svg.length / 1024)} kB, ${lanes.length} lanes`);
