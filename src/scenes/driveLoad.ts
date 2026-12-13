import Phaser from 'phaser';
import { LoadCard, type G, type Pin, type Route } from './loadCard';
import type { LevelDef } from '../content';
import { Track, i16, type Data } from '../drive/world';
import { TOUCH } from './guide';

/** The stages of the wait, in order: what the card says, and the share of the bar each ends at. */
const STAGES: [string, number][] = [['Fetching the road', 0.06], ['Building the 3D picture', 0.14], ['Laying out the road at Wairoa', 0.96], ['Starting the drive', 1]];
/** The level's own advice (its help and its brief), one at a time while it loads. */
const TIPS = [
  'New Zealand drives on the left. Keep left.',
  'Hard corners, bumps at speed and a fast run along the verge strain the load’s straps. The bar on the right shows how much: past the limit the tank shifts on its saddles and the run is over.',
  'The verge is rough but drivable, and only slows you. The fence line, the water and a real drop are not: a trip off the road costs 6 s.',
  'Slow right down for the cattle stop.',
  `Sheep on the station road move off it for the horn: hold ${TOUCH ? 'A' : 'Space'}.`,
  `${TOUCH ? 'B' : 'Enter'} changes the camera: behind, low, or from the cab.`,
  'Let go of the steering and the truck keeps to the road’s bends and straightens up along it.',
  'Three stars: the whole road in 6:40 or less, with the straps under 35%.',
  'A garden gnome watches State Highway 2 from a fence post, and a blueprint has blown off the deck at Māhia Beach. Slow down to find them.',
];
const AMBER = 0xffcf6b;
/** Launch Complex 1, where the road ends (where the map puts it, as world.ts levels its pad). */
const LC1: [number, number] = [-39.26153, 177.86515];

/** The drive's loading card (loadCard.ts). Its credit comes with the road's data. */
export function driveCard(s: Phaser.Scene, def: LevelDef) {
  return new LoadCard(s, def, {
    job: 'Drive the pad’s liquid-oxygen tank over six stretches of the 83 km road from Wairoa to Launch Complex 1, without shifting the load.',
    tips: TIPS, stages: STAGES, credit: '',
    key: [['a stretch you drive', (g, x, y) => g.lineStyle(1.2, AMBER, 1).lineBetween(x - 2.5, y, x + 2.5, y)],
      ['the road between', (g, x, y) => g.lineStyle(0.6, 0xffffff, 0.45).lineBetween(x - 2.5, y, x + 2.5, y)],
      ['Launch Complex 1', (g, x, y) => pad(g, x, y, 1)]],
  });
}

/** The road's data has come: the country from Wairoa to the tip of the peninsula goes on the card, with the six stretches on it. */
export function driveMap(card: LoadCard, data: Data) {
  card.credit(data.credit);
  const RG = data.region, rh = i16(RG.h), up = 4, w = (RG.nx - 1) * up, h = (RG.nz - 1) * up;
  const at = (x: number, z: number) => { const fx = Math.min(Math.max(x, 0), RG.nx - 1.001), fz = Math.min(Math.max(z, 0), RG.nz - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const q = (a: number, b: number) => { const r = rh[b * RG.nx + a]; return r === -32768 ? -40 : r / 10; };
    return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
  // the picture: the sea dark, the land by its height, lit from the north-west
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d')!, img = g.createImageData(w, h), px = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const fx = x / up, fz = y / up, e = at(fx, fz), o = (y * w + x) * 4;
    if (e < 0.5) { const d = Math.min(1, -e / 40); px[o] = 14 - 6 * d; px[o + 1] = 34 - 12 * d; px[o + 2] = 52 - 14 * d; px[o + 3] = 255; continue; }
    const sx = at(fx + 0.25, fz) - at(fx - 0.25, fz), sz = at(fx, fz + 0.25) - at(fx, fz - 0.25), lit = Math.min(1.25, Math.max(0.45, 0.9 - (sx + sz) * 0.02)), k = Math.min(1, e / 450);
    px[o] = (78 + 80 * k) * lit; px[o + 1] = (98 + 52 * k) * lit; px[o + 2] = (52 + 58 * k) * lit; px[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // the six stretches (world.ts: each in its own frame, at `o` in the region's), and the road between them
  const R = 6371000, RAD = Math.PI / 180, [la0, lo0] = data.origin;
  const toPx = (gx: number, gz: number): [number, number] => [((gx - RG.x0) / RG.step) * up, ((gz - RG.z0) / RG.step) * up];
  const roads = data.stages.map((raw) => { const t = new Track(raw.road, raw.len), out: [number, number][] = []; for (let i = 0; i < t.n; i += 4) out.push(toPx(raw.o[0] + t.x[i], raw.o[1] + t.z[i])); out.push(toPx(raw.o[0] + t.x[t.n - 1], raw.o[1] + t.z[t.n - 1])); return out; });
  const pad0 = toPx((LC1[1] - lo0) * RAD * R * Math.cos(la0 * RAD), -(LC1[0] - la0) * RAD * R);
  // the part of the map the road is in, and a margin, a little wider than tall
  const all = [...roads.flat(), pad0], m = 9 * up;
  let x0 = Math.min(...all.map((p) => p[0])) - m, x1 = Math.max(...all.map((p) => p[0])) + m, y0 = Math.min(...all.map((p) => p[1])) - m, y1 = Math.max(...all.map((p) => p[1])) + m;
  if (x1 - x0 < (y1 - y0) * 1.2) { const c = (x0 + x1) / 2, hw = ((y1 - y0) * 1.2) / 2; x0 = c - hw; x1 = c + hw; }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(w, x1); y1 = Math.min(h, y1);
  const uv = ([x, y]: [number, number]): [number, number] => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)];
  const between: Route[] = roads.slice(1).map((r, i) => ({ pts: [uv(roads[i][roads[i].length - 1]), uv(r[0])], col: 0xffffff, w: 0.6, a: 0.45 }));
  const stretches: Route[] = roads.map((r) => ({ pts: r.map(uv), col: AMBER, w: 1.4 }));
  const [su, sv] = uv(roads[0][0]), [pu, pv] = uv(pad0);
  const pins: Pin[] = [
    ...roads.slice(1).map((r) => { const [u, v] = uv(r[0]); return { u, v, draw: (g: G, x: number, y: number, pop: number) => { g.fillStyle(AMBER, 1).fillCircle(x, y, 0.9 * pop); } }; }),
    { u: su, v: sv, draw: (g: G, x: number, y: number, pop: number) => { g.fillStyle(0xffffff, 1).fillCircle(x, y, 1.3 * pop).lineStyle(0.4, 0x000000, 0.8).strokeCircle(x, y, 1.3 * pop); } },
    { u: pu, v: pv, draw: (g: G, x: number, y: number, pop: number) => pad(g, x, y, pop) },
  ];
  card.map(cv, pins, [...between, ...stretches], [x0, y0, x1 - x0, y1 - y0]);
}
/** The pad's mark: a white ring with a dot in it. */
function pad(g: G, x: number, y: number, sc: number) { g.lineStyle(0.7, 0xffffff, 1).strokeCircle(x, y, 1.9 * sc).fillStyle(0xffffff, 1).fillCircle(x, y, 0.65 * sc); }
