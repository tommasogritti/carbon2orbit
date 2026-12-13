import Phaser from 'phaser';
import { LoadCard, type G, type Pin } from './loadCard';
import type { LevelDef } from '../content';
import type { Land } from '../survey/land';
import type { Params } from '../survey/model';
import { mapPixels, landBox } from '../survey/minimap';
import { TOUCH } from './guide';

/** The stages of the wait, in order: what the card says, and the share of the bar each ends at. */
const STAGES: [string, number][] = [['Fetching the land', 0.1], ['Laying out the land', 0.38], ['Building the 3D picture', 0.93], ['Starting the ride', 1]];
/** The game's own advice, one at a time while it loads. */
const TIPS = [
  'Sheep and cattle move off as the bike comes. Slow right down near stock: ride into one and you are off.',
  'Keep back from the cliff edges. The shore under them can be ridden where it lies dry.',
  'Water slows the bike, the deeper the slower. Past the seat it drowns the engine.',
  TOUCH ? 'Hold C and steer to swing the back wheel round, for a tight turn at speed.' : 'Hold Shift (or C) and steer to swing the back wheel round, for a tight turn at speed.',
  'The humps with bare, worn tops throw the bike into the air when it is going fast.',
  `To jump higher, hold ${TOUCH ? 'A' : 'Space'} before the top of a hump and let go as you reach it.`,
  `In the air, hold ${TOUCH ? 'C and ▼' : 'Shift and ↓'} for a backflip. Let go past halfway and the bike comes round straight.`,
  'Purple rock crabs live on the shore. They come out over the sand to feed, and run for the rocks when a bike comes.',
  `The map ${TOUCH ? 'at the top' : 'at the bottom'} right shows the marks still to find. The red line round it is where the ride ends.`,
];
/** The whole land at one pixel a cell, as the rules read it (survey/minimap.ts): the card and the map in the corner are both drawn from it. */
export function fullMap(L: Land) {
  const c = document.createElement('canvas'); c.width = c.height = L.n;
  const g = c.getContext('2d')!, img = g.createImageData(L.n, L.n); img.data.set(mapPixels(L)); g.putImageData(img, 0, 0);
  return c;
}

/** The open ride's loading card (loadCard.ts): its job, its tips, the stages of its wait, and a key to the marks on the land's map. */
export function surveyCard(s: Phaser.Scene, def: LevelDef, credit: string, job: string) {
  return new LoadCard(s, def, { job, tips: TIPS, stages: STAGES, credit, key: [['survey mark', (g, x, y) => flag(g, x - 1, y + 2, 0xffcf6b, 1, 0.8)], ['the site', (g, x, y) => site(g, x, y)], ['you start here', (g, x, y) => start(g, x, y, 0)]] });
}
/** The land is laid out: its map goes on the card, the marks, the site and the start on it. */
export function surveyMap(card: LoadCard, L: Land, p: Params, full: HTMLCanvasElement) {
  const [i0, j0, i1, j1] = landBox(L, 24), uv = (px: number, pz: number) => ({ u: ((px - L.x0) / L.step + 0.5 - i0) / (i1 - i0), v: ((pz - L.z0) / L.step + 0.5 - j0) / (j1 - j0) });
  const pins: Pin[] = [...p.marks.map(([mx, mz]) => ({ ...uv(mx, mz), draw: (g: G, x: number, y: number, pop: number) => flag(g, x, y, 0xffcf6b, 1, 0.9 * pop) })),
    { ...uv(p.site[0], p.site[1]), draw: (g: G, x: number, y: number, pop: number) => site(g, x, y, pop) },
    { ...uv(p.start[0], p.start[1]), draw: (g: G, x: number, y: number, pop: number) => start(g, x, y, (p.start[2] * Math.PI) / 180, pop) }];
  card.map(full, pins, [], [i0, j0, i1 - i0, j1 - j0]);
}
/** The marks of the map in the corner (Survey.drawMap): a flag on its pole, the site's ring, and the bike as an arrow. */
function flag(g: G, x: number, y: number, col: number, a: number, sc: number) {
  g.lineStyle(0.55, col, a).lineBetween(x, y, x, y - 4.2 * sc); g.fillStyle(col, a).fillTriangle(x, y - 4.2 * sc, x + 2.8 * sc, y - 3.3 * sc, x, y - 2.4 * sc).fillCircle(x, y, 0.45);
}
function site(g: G, x: number, y: number, sc = 1) { g.lineStyle(0.7, 0xffffff, 1).strokeCircle(x, y, 1.9 * sc).fillStyle(0xffffff, 1).fillCircle(x, y, 0.65 * sc); }
function start(g: G, x: number, y: number, hd: number, sc = 1) {
  const ca = Math.cos(hd), sa = Math.sin(hd), P = (px: number, py: number) => ({ x: x + (px * ca - py * sa) * sc, y: y + (px * sa + py * ca) * sc });
  const pts = [P(0, -2.6), P(1.7, 1.9), P(0, 0.9), P(-1.7, 1.9)]; g.fillStyle(0xffffff, 1).fillPoints(pts, true).lineStyle(0.4, 0x000000, 0.8).strokePoints(pts, true);
}
