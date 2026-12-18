import Phaser from 'phaser';
import { LoadCard, type G, type Pin, type Route } from './loadCard';
import type { LevelDef } from '../content';
import type { Land } from '../hover/land';
import { coursePath, gateN, type Scenario } from '../hover/model';
import { TOUCH } from './guide';

/** The stages of the wait, in order: what the card says, and the share of the bar each ends at. */
const STAGES: [string, number][] = [['Laying out the valley', 0.4], ['Shading the hills', 0.82], ['Building the 3D picture', 0.96], ['Starting the flight', 1]];
/** The level's own advice (its brief and its help), one at a time while it loads. */
const TIPS = [
  'Let go of everything and the aircraft stops and hovers where it is.',
  `${TOUCH ? 'A' : 'Space'} starts the motors and lifts off; hold it to climb. ${TOUCH ? 'B' : 'Enter'} descends; let go of both and it holds its height.`,
  'First the hover check: hold it between 2 and 4 m for three seconds.',
  'Fly through the gates in order, each at the height its band asks for: the tape on the right shows it, and the arrows on the ground point to the next gate.',
  'A power line crosses the course: pass under its wires low, or well over them. Touching them ends the flight.',
  `${TOUCH ? 'C' : 'Shift'} lands it where it is: its radar brings it down gently, and any stick takes it back.`,
  TOUCH ? 'The pad flies it: up is ahead. Hold it up for more speed, up to 102 km/h.' : '↑ flies ahead: hold it for more speed, up to 102 km/h. ↓ slows it and backs it up.',
  'Three stars: touch nothing, land soft and square on the mat, and beat the par. Two of the three give two stars.',
];
const ORANGE = 0xff8a3d;

/** The flight's loading card (loadCard.ts). */
export function hoverCard(s: Phaser.Scene, def: LevelDef) {
  return new LoadCard(s, def, {
    job: 'Lift off, hold a steady hover, fly the gates round the field in order, and put the aircraft back down softly on its mat.',
    tips: TIPS, stages: STAGES, credit: '',
    key: [['a gate, in order', (g, x, y) => gate(g, x, y, 0, 1)], ['the course', (g, x, y) => g.lineStyle(0.6, 0xffffff, 0.55).lineBetween(x - 2.5, y, x + 2.5, y)], ['the mat', (g, x, y) => mat(g, x, y, 1)]],
  });
}

/** The land is laid out: the valley round the course goes on the card (gold grass, the oaks dark on it, lit from the north-west), with the gates, the course's line and the mat. */
export function hoverMap(card: LoadCard, L: Land, sc: Scenario) {
  const path = coursePath(sc), m = 150;
  let x0 = Math.min(...path.map((p) => p[0])) - m, x1 = Math.max(...path.map((p) => p[0])) + m, z0 = Math.min(...path.map((p) => p[1])) - m, z1 = Math.max(...path.map((p) => p[1])) + m;
  const side = Math.max(x1 - x0, z1 - z0); x0 = (x0 + x1 - side) / 2; x1 = x0 + side; z0 = (z0 + z1 - side) / 2; z1 = z0 + side;
  const N = 400, mpp = side / N, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d')!, img = g.createImageData(N, N), px = img.data;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + (i + 0.5) * mpp, z = z0 + (j + 0.5) * mpp, o = (j * N + i) * 4;
    const sx = L.h(x + 2, z) - L.h(x - 2, z), sz = L.h(x, z + 2) - L.h(x, z - 2), lit = Math.min(1.3, Math.max(0.5, 0.95 - (sx + sz) * 0.09));
    const chap = L.c(x, z, 0), mown = L.c(x, z, 1), green = L.c(x, z, 2), bare = L.c(x, z, 3);
    let r = 176 - 30 * mown, gg = 150 - 18 * mown, b = 82 - 10 * mown;                     // dry golden grass, paler where it is cut
    r += (88 - r) * green * 0.7; gg += (116 - gg) * green * 0.7; b += (58 - b) * green * 0.7;
    r += (70 - r) * chap; gg += (78 - gg) * chap; b += (46 - b) * chap;
    r += (150 - r) * Math.min(1, bare); gg += (124 - gg) * Math.min(1, bare); b += (96 - b) * Math.min(1, bare);
    px[o] = r * lit; px[o + 1] = gg * lit; px[o + 2] = b * lit; px[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  for (const o of L.oaks) {   // the crowns, with their shadows to the south-east
    if (o.x + o.r < x0 || o.x - o.r > x1 || o.z + o.r < z0 || o.z - o.r > z1) continue;
    const cx = (o.x - x0) / mpp, cz = (o.z - z0) / mpp, r = o.r / mpp;
    g.fillStyle = 'rgba(20,24,10,0.35)'; g.beginPath(); g.arc(cx + r * 0.5, cz + r * 0.5, r, 0, 7); g.fill();
    g.fillStyle = o.kind === 2 ? '#2f3b1c' : '#4a5a28'; g.beginPath(); g.arc(cx, cz, r, 0, 7); g.fill();
  }
  const uv = (x: number, z: number): [number, number] => [(x - x0) / side, (z - z0) / side];
  const course: Route = { pts: path.map(([x, z]) => uv(x, z)), col: 0xffffff, w: 0.6, a: 0.55 };
  const pins: Pin[] = [
    ...sc.gates.map((gt) => { const [u, v] = uv(gt.at[0], gt.at[1]), [nx, nz] = gateN(gt), a = Math.atan2(nz, nx); return { u, v, draw: (g: G, x: number, y: number, pop: number) => gate(g, x, y, a, pop) }; }),
    { u: uv(sc.mat[0], sc.mat[1])[0], v: uv(sc.mat[0], sc.mat[1])[1], draw: (g: G, x: number, y: number, pop: number) => mat(g, x, y, pop) },
  ];
  card.map(cv, pins, [course]);
}
/** A gate seen from above: a bar across the way through it (`a`, the way through, from east), orange with dark ends. */
function gate(g: G, x: number, y: number, a: number, sc: number) {
  const ca = Math.cos(a + Math.PI / 2) * 2.4 * sc, sa = Math.sin(a + Math.PI / 2) * 2.4 * sc;
  g.lineStyle(1.3, ORANGE, 1).lineBetween(x - ca, y - sa, x + ca, y + sa).fillStyle(0x222222, 1).fillCircle(x - ca, y - sa, 0.55).fillCircle(x + ca, y + sa, 0.55);
}
/** The mat: a white ring with a dot in it. */
function mat(g: G, x: number, y: number, sc: number) { g.lineStyle(0.7, 0xffffff, 1).strokeCircle(x, y, 1.9 * sc).fillStyle(0xffffff, 1).fillCircle(x, y, 0.65 * sc); }
