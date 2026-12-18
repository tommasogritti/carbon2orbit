// The hover level's pictures for SD and HD: the land painted from above, and the things that stand on it drawn as sprites
// (oak crowns and their shadows, the aircraft, the cattle, the camp). The scene (scenes/Hover.ts) lays them out each frame
// in a view that looks down and a little forward from behind the aircraft. Every sprite is drawn with north up and lit by
// the model's one sun (model.ts SUN), so it is never turned: the camera turns instead, and the light stays where it is.
import type { C2 } from '../art';
import { el, rg, lg, rng } from '../art';
import { texAt } from '../hifi';
import type { Land } from './land';
import { vnoise, hillShadow } from './land';
import { SUN } from './model';

const SX = -SUN[0], SZ = -SUN[2];   // the way shadows fall, on the ground (unit-ish, east and south)
const SH = Math.hypot(SX, SZ), LX = SUN[0] / SH, LZ = SUN[2] / SH;   // towards the sun, on the ground, as a unit
/** A thing h metres up casts its shadow this many times h away. The sun is low (16°), which would put a shadow three and a
 *  half times its height away, off the screen from 20 m up: the 2D tiers draw shadows as from a higher sun the same way. */
export const SHADOW_K = Math.min(SH / SUN[1], 1.5);
/** Where the shadow of a thing 1 m up falls, from its foot (m east, m south). */
export const SHADOW: [number, number] = [(SX / SH) * SHADOW_K, (SZ / SH) * SHADOW_K];

/** The crowns' colours by kind: blue oak (grey-green), valley oak (dusty olive), live oak (dark and glossy), the giant valley oak. */
const CROWN = [
  { lo: [54, 64, 46], mid: [104, 116, 84], hi: [170, 174, 132] },
  { lo: [38, 50, 24], mid: [80, 98, 46], hi: [158, 168, 96] },
  { lo: [22, 38, 20], mid: [48, 74, 36], hi: [112, 136, 70] },
  { lo: [36, 48, 22], mid: [82, 100, 46], hi: [166, 172, 100] },
];
export const CROWN_VARIANTS = 4;
const rgb = (c: number[], k = 1, a = 1) => `rgba(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)},${a})`;

/** One crown from above: a mass of leafy lumps, lit from the sun's side, darker in its gaps; unit radius 1 on a 2.4 square. */
function crown(c: C2, kind: number, seed: number, shadow: boolean) {
  const r = rng(seed * 977 + kind * 131 + 7), C = CROWN[kind], lumps: [number, number, number][] = [], giant = kind === 3;
  const n = kind === 0 ? 9 : kind === 1 ? 14 : giant ? 26 : 11;
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (kind === 2 ? 0.5 : giant ? 0.74 : 0.62), rr = (kind === 0 ? 0.34 : giant ? 0.2 : 0.3) + r() * 0.22; lumps.push([1.2 + Math.cos(a) * d, 1.2 + Math.sin(a) * d * (kind === 1 ? 0.9 : 1), rr]); }
  if (!giant) lumps.push([1.2, 1.2, kind === 2 ? 0.72 : 0.55]);
  // the giant's limbs, seen through the gaps in its crown
  if (giant && !shadow) { c.strokeStyle = 'rgba(46,36,26,1)'; c.lineCap = 'round'; for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * 0.5; c.lineWidth = 0.09 - i * 0.008; c.beginPath(); c.moveTo(1.2, 1.2); c.quadraticCurveTo(1.2 + Math.cos(a + 0.3) * 0.45, 1.2 + Math.sin(a + 0.3) * 0.45, 1.2 + Math.cos(a) * 0.95, 1.2 + Math.sin(a) * 0.95); c.stroke(); } }
  if (shadow) { for (const [x, y, rr] of lumps) el(c, x, y, rr * 1.05, rr * 1.05, 'rgba(0,0,0,1)'); return; }
  // the mass: dark underneath, each lump lit on its sunward side, then leaf clusters speckled over it
  for (const [x, y, rr] of lumps) el(c, x, y, rr * 1.06, rr * 1.06, rgb(C.lo, 0.9));
  lumps.sort((a, b) => (a[0] - 1.2) * LX + (a[1] - 1.2) * LZ - ((b[0] - 1.2) * LX + (b[1] - 1.2) * LZ));   // the far side from the sun first
  for (const [x, y, rr] of lumps) {
    c.fillStyle = rg(c, x + LX * rr * 0.45, y + LZ * rr * 0.45, rr * 0.05, rr * 1.05, [0, rgb(C.hi, 1)], [0.45, rgb(C.mid, 1)], [0.85, rgb(C.lo, 1)], [1, rgb(C.lo, 0.6)]);
    c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill();
  }
  const N = vnoise(seed * 13 + kind);
  for (let i = 0; i < (kind === 0 ? 260 : giant ? 700 : 420); i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 1.05, x = 1.2 + Math.cos(a) * d, y = 1.2 + Math.sin(a) * d;
    if (!lumps.some((l) => Math.hypot(x - l[0], y - l[1]) < l[2] * 0.98)) continue;
    const lit = (x - 1.2) * LX + (y - 1.2) * LZ, k = 0.55 + 0.5 * lit + 0.35 * N(x * 6, y * 6), s = 0.035 + r() * 0.05;
    c.fillStyle = rgb(k > 0.9 ? C.hi : k > 0.55 ? C.mid : C.lo, 0.75 + 0.35 * r(), 0.85);
    c.beginPath(); c.arc(x, y, s, 0, Math.PI * 2); c.fill();
  }
  // the holes in it, where the sky shows the ground through: blue oaks are open, live oaks dense
  for (let i = 0; i < (kind === 0 ? 10 : kind === 1 ? 6 : giant ? 14 : 2); i++) { const a = r() * 6.28, d = 0.3 + r() * 0.6; el(c, 1.2 + Math.cos(a) * d, 1.2 + Math.sin(a) * d, 0.05 + r() * 0.05, 0.04 + r() * 0.04, 'rgba(20,24,12,.55)'); }
}

/** The aircraft from above, nose up (north), 3.2 m square: the white tub, the black roll hoops over the pilot, four arms to the motors. Props are separate. */
function craftTop(c: C2, shadow: boolean) {
  c.save(); c.translate(1.6, 1.6);
  const ink = shadow ? 'rgba(0,0,0,1)' : '#15171b', arm = shadow ? ink : lg(c, 0, -0.1, 0, 0.1, [0, '#2b2e33'], [1, '#0d0e10']);
  // the arms: forward pair and rear pair, out to the motors at (±1.02, -0.55) and (±1.02, 0.6)
  for (const [x, y] of [[-1.02, -0.55], [1.02, -0.55], [-1.02, 0.6], [1.02, 0.6]]) {
    c.strokeStyle = arm; c.lineWidth = 0.11; c.beginPath(); c.moveTo(x * 0.3, y * 0.75); c.lineTo(x, y); c.stroke();
    el(c, x, y, 0.13, 0.13, shadow ? ink : rg(c, x - 0.04, y - 0.04, 0, 0.14, [0, '#4a4e55'], [1, '#101114']));
  }
  // the tub: rounded at the nose, broad behind the seat
  const hull = () => { c.beginPath(); c.moveTo(0, -0.95); c.bezierCurveTo(0.42, -0.9, 0.5, -0.3, 0.46, 0.25); c.bezierCurveTo(0.44, 0.7, 0.28, 0.86, 0, 0.88); c.bezierCurveTo(-0.28, 0.86, -0.44, 0.7, -0.46, 0.25); c.bezierCurveTo(-0.5, -0.3, -0.42, -0.9, 0, -0.95); c.closePath(); };
  hull(); c.fillStyle = shadow ? ink : lg(c, -0.5, 0, 0.5, 0, [0, '#d9dde2'], [0.3, '#fbfcfd'], [0.7, '#eef1f4'], [1, '#b7bcc4']); c.fill();
  if (!shadow) {
    c.strokeStyle = 'rgba(40,44,52,.6)'; c.lineWidth = 0.025; c.stroke();
    // the cockpit opening, the seat and the pilot: a black helmet, shoulders in a navy tee
    el(c, 0, 0.08, 0.3, 0.46, '#1c1f25');
    el(c, 0, 0.2, 0.24, 0.16, '#262c3c'); el(c, 0, 0.06, 0.15, 0.17, rg(c, -0.05, 0.01, 0, 0.18, [0, '#5a5f68'], [0.4, '#1b1d22'], [1, '#08090b']));
    el(c, -0.04, -0.02, 0.05, 0.03, 'rgba(255,255,255,.35)');
    // the two hoops over the cockpit: black tubes from the nose round to the back
    c.strokeStyle = '#0c0d0f'; c.lineWidth = 0.055;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 0.12, -0.78); c.bezierCurveTo(s * 0.4, -0.35, s * 0.38, 0.35, s * 0.18, 0.72); c.stroke(); }
    c.beginPath(); c.moveTo(-0.3, -0.1); c.quadraticCurveTo(0, -0.18, 0.3, -0.1); c.stroke();
    // a red stripe low on the nose, as the real one has
    c.strokeStyle = '#c8302c'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(-0.2, -0.86); c.quadraticCurveTo(0, -0.93, 0.2, -0.86); c.stroke();
  }
  c.restore();
}
/** A prop from above: two thin blades, or a blurred disc of them once it spins. 1 m square, the motor at the middle. */
function prop(c: C2, blur: boolean) {
  c.save(); c.translate(0.5, 0.5);
  if (blur) {
    c.fillStyle = rg(c, 0, 0, 0.05, 0.46, [0, 'rgba(30,32,36,.25)'], [0.7, 'rgba(30,32,36,.16)'], [0.96, 'rgba(50,52,56,.24)'], [1, 'rgba(50,52,56,0)']); c.beginPath(); c.arc(0, 0, 0.46, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 0.012; c.beginPath(); c.arc(0, 0, 0.44, -0.4, 0.5); c.stroke();
  } else { c.fillStyle = '#111215'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.23, 0, 0.23, 0.028, 0, 0, Math.PI * 2); c.fill(); } }
  el(c, 0, 0, 0.06, 0.06, '#2a2d33'); c.restore();
}
/** A cow from above, nose up: black Angus or red; 2.6 m square. */
function cow(c: C2, red: boolean) {
  c.save(); c.translate(1.3, 1.3);
  const hide = red ? ['#7a3b1e', '#4c2412'] : ['#2a2522', '#0f0d0c'];
  el(c, 0, 0.12, 0.36, 0.78, lg(c, -0.4, 0, 0.4, 0, [0, hide[1]], [0.35, hide[0]], [1, hide[1]]));
  el(c, 0, -0.78, 0.2, 0.26, hide[0]); el(c, -0.17, -0.86, 0.09, 0.05, hide[1]); el(c, 0.17, -0.86, 0.09, 0.05, hide[1]);
  if (red) el(c, 0, -0.96, 0.1, 0.07, '#e8d8c6');
  c.restore();
}
function trailer(c: C2, w: number, l: number) {
  c.fillStyle = lg(c, 0, 0, w, 0, [0, '#c9ced4'], [0.15, '#f3f5f7'], [0.85, '#e9ecef'], [1, '#aeb4bc']); c.fillRect(0, 0, w, l);
  c.strokeStyle = 'rgba(60,66,76,.5)'; c.lineWidth = 0.05; c.strokeRect(0, 0, w, l);
  for (let y = 0.6; y < l - 0.3; y += 0.6) { c.strokeStyle = 'rgba(120,126,136,.35)'; c.beginPath(); c.moveTo(0.1, y); c.lineTo(w - 0.1, y); c.stroke(); }
  c.fillStyle = '#7d848e'; c.fillRect(w * 0.3, l * 0.3, w * 0.4, 0.5);
}
function pickup(c: C2) {
  c.fillStyle = '#e8eaec'; c.beginPath(); c.roundRect(0.1, 0.2, 1.9, 5.4, 0.35); c.fill();
  c.fillStyle = '#25292f'; c.fillRect(0.3, 1.5, 1.5, 0.6);   // the windscreen
  c.fillStyle = '#d4d7db'; c.fillRect(0.25, 2.1, 1.6, 1.3);
  c.fillStyle = '#6f757e'; c.fillRect(0.3, 3.6, 1.5, 1.9);    // the bed
  c.fillStyle = '#5a6068'; c.fillRect(0.45, 3.8, 0.6, 0.5);
}
/** The water tank from above: a corrugated grey drum, 8 m across, its lid and a ladder. */
function tank(c: C2) {
  c.save(); c.translate(5, 5);
  el(c, 0, 0, 4, 4, rg(c, LX * 1.6, LZ * 1.6, 0.4, 4.1, [0, '#c9ccd0'], [0.6, '#9aa0a8'], [1, '#626870']));
  c.strokeStyle = 'rgba(70,76,84,.45)'; c.lineWidth = 0.08; for (let r = 1; r < 4; r += 0.8) { c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); }
  el(c, 0, 0, 0.5, 0.5, '#7a8088'); c.fillStyle = '#4c5158'; c.fillRect(3.5, -0.3, 0.9, 0.6);
  c.restore();
}
/** A round bale from above, lying on its side: 1.5 m across, 1.2 m long (its axis across the picture), rounded in the light, the net wrap showing. */
function bale(c: C2) {
  c.fillStyle = lg(c, 0, 0, 0, 1.5, [0, '#8a7442'], [0.25 - LZ * 0.12, '#d9c48a'], [0.5, '#c8b070'], [0.85, '#8f7845'], [1, '#6b5631']); c.beginPath(); c.roundRect(0.02, 0, 1.16, 1.5, 0.12); c.fill();
  c.strokeStyle = 'rgba(240,236,220,.35)'; c.lineWidth = 0.025; for (let x = 0.15; x < 1.15; x += 0.14) { c.beginPath(); c.moveTo(x, 0.05); c.lineTo(x, 1.45); c.stroke(); }
  c.strokeStyle = 'rgba(80,60,30,.35)'; c.lineWidth = 0.05; c.strokeRect(0.03, 0.02, 1.14, 1.46);
}
function present(c: C2) {
  c.fillStyle = '#b3171d'; c.fillRect(0.1, 0.1, 1, 1); c.fillStyle = '#f0c24a'; c.fillRect(0.52, 0.1, 0.16, 1); c.fillRect(0.1, 0.52, 1, 0.16);
  el(c, 0.45, 0.5, 0.16, 0.1, '#f7d56a'); el(c, 0.75, 0.5, 0.16, 0.1, '#f7d56a');
}
/** A tuft field to lay over the painted grass near the eye: dry stalks and seed heads, transparent between, 16 m square. */
function grass(c: C2, hd: boolean, v: number) {
  // tileable: the patches are waves whose periods divide the tile, and a blade over an edge is drawn again on the other side
  const r = rng(41 * v), T = (2 * Math.PI) / 16, ph = v * 1.7;
  const patch = (x: number, y: number) => 0.5 + 0.28 * Math.sin(x * T * 2 + ph + 1.1 * Math.sin(y * T * 1)) * Math.cos(y * T * 3 - ph * 0.6 + 0.9 * Math.sin(x * T * 2)) + 0.18 * Math.sin((x + y) * T * 5 + ph);
  for (let i = 0; i < (hd ? 5200 : 2600); i++) {
    const x = r() * 16, y = r() * 16, k = patch(x, y), a = r() * 6.28, l = 0.12 + r() * 0.3;
    const lit = Math.cos(a) * LX + Math.sin(a) * LZ;
    c.strokeStyle = k > 0.55 ? `rgba(${236 + 18 * lit | 0},${210 + 14 * lit | 0},${150 + 10 * lit | 0},${0.35 + 0.3 * r()})` : `rgba(${118 + 20 * k | 0},${96 + 16 * k | 0},${52 | 0},${0.3 + 0.3 * r()})`;
    c.lineWidth = 0.03 + r() * 0.03;
    const xs = x > 15.5 ? [0, -16] : x < 0.5 ? [0, 16] : [0], ys = y > 15.5 ? [0, -16] : y < 0.5 ? [0, 16] : [0];
    for (const ox of xs) for (const oy of ys) { c.beginPath(); c.moveTo(x + ox, y + oy); c.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); c.stroke(); }
  }
}

/** Makes every texture the 2D tiers use (once per game). `hd` draws them finer. */
export function makeTextures(s: Phaser.Scene, hd: boolean) {
  const res = hd ? 64 : 36, tag = hd ? 'hv_hd_' : 'hv_sd_';
  if (s.textures.exists(tag + 'craft')) return tag;
  for (let k = 0; k < 4; k++) for (let v = 0; v < (k === 3 ? 1 : CROWN_VARIANTS); v++) {
    texAt(s, `${tag}crown${k}_${v}`, 2.4, 2.4, res, (c) => crown(c, k, v + 1, false));
    texAt(s, `${tag}shade${k}_${v}`, 2.4, 2.4, res / 3, (c) => { if ('filter' in c) c.filter = `blur(${res / 18}px)`; crown(c, k, v + 1, true); });
  }
  texAt(s, tag + 'craft', 3.2, 3.2, hd ? 120 : 70, (c) => craftTop(c, false));
  texAt(s, tag + 'craftsh', 3.2, 3.2, 30, (c) => { if ('filter' in c) c.filter = 'blur(2px)'; craftTop(c, true); for (const [x, y] of [[-1.02, -0.55], [1.02, -0.55], [-1.02, 0.6], [1.02, 0.6]]) el(c, 1.6 + x, 1.6 + y, 0.4, 0.4, 'rgba(0,0,0,.45)'); });
  texAt(s, tag + 'prop', 1, 1, hd ? 160 : 90, (c) => prop(c, true));
  texAt(s, tag + 'blade', 1, 1, hd ? 160 : 90, (c) => prop(c, false));
  texAt(s, tag + 'cow0', 2.6, 2.6, res, (c) => cow(c, false)); texAt(s, tag + 'cow1', 2.6, 2.6, res, (c) => cow(c, true));
  texAt(s, tag + 'trailer', 2.6, 9, res / 2, (c) => trailer(c, 2.6, 9)); texAt(s, tag + 'van', 2.4, 6, res / 2, (c) => trailer(c, 2.4, 6));
  texAt(s, tag + 'pickup', 2.1, 5.8, res / 2, (c) => pickup(c));
  texAt(s, tag + 'tank', 10, 10, res / 3, (c) => tank(c));
  texAt(s, tag + 'present', 1.2, 1.2, res, (c) => present(c));
  texAt(s, tag + 'bale', 1.2, 1.5, res, (c) => bale(c));
  texAt(s, tag + 'grass', 16, 16, hd ? 32 : 18, (c) => grass(c, hd, 1));
  texAt(s, tag + 'grass2', 16, 16, hd ? 32 : 18, (c) => grass(c, hd, 2));
  texAt(s, tag + 'blob', 2, 2, 24, (c) => el(c, 1, 1, 0.95, 0.95, rg(c, 1, 1, 0, 0.95, [0, 'rgba(0,0,0,.8)'], [0.6, 'rgba(0,0,0,.4)'], [1, 'rgba(0,0,0,0)'])));
  // a cloud's shadow: white, soft and ragged (overlapping lobes), to be multiplied over the land in a cool grey
  texAt(s, tag + 'cloudsh', 4, 4, 32, (c) => { for (const [x, y, r] of [[2, 2, 1.3], [1.3, 1.6, 0.9], [2.8, 1.5, 0.85], [2.4, 2.8, 0.9], [1.4, 2.6, 0.7], [3.1, 2.4, 0.6], [2.0, 1.1, 0.6]]) el(c, x, y, r, r, rg(c, x, y, 0, r, [0, 'rgba(255,255,255,.75)'], [0.55, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)'])); });
  texAt(s, tag + 'puff', 2, 2, 24, (c) => el(c, 1, 1, 0.95, 0.95, rg(c, 1, 1, 0, 0.95, [0, 'rgba(255,248,232,.9)'], [0.5, 'rgba(255,244,224,.4)'], [1, 'rgba(255,240,220,0)'])));
  for (const [k, a, b, d] of [['balloon', '#ffd08a', '#ff7a1a', '#a63a08'], ['balloonG', '#c8ffb0', '#4cc85a', '#1d6a26']]) texAt(s, tag + k, 3, 3, res / 2, (c) => { el(c, 1.5, 1.5, 1.3, 1.3, rg(c, 1.5 + LX * 0.6, 1.5 + LZ * 0.6, 0.1, 1.35, [0, a], [0.4, b], [1, d])); el(c, 1.5 + LX * 0.55, 1.5 + LZ * 0.55, 0.25, 0.18, 'rgba(255,255,255,.7)'); });
  return tag;
}

/**
 * The land from above, `px` pixels square over `box` (x, z, size, in metres): dry gold grass, greener by the creek, the
 * mown part of the field round the mat, chaparral on the steep south-facing slopes, dirt for the road and the fire break,
 * the creek, and the hills shaded by the sun.
 */
export function paintLand(L: Land, px: number, box: [number, number, number]): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = cv.height = px; const c = cv.getContext('2d')!, img = c.createImageData(px, px), d = img.data;
  const mpp = box[2] / px, N1 = vnoise(L.spec.seed + 21), N2 = vnoise(L.spec.seed + 22), N3 = vnoise(L.spec.seed + 23), vis = hillShadow(L, SUN), cs = (2 * L.half) / (L.n - 1);
  const visAt = (x: number, z: number) => { const i = Math.round((x + L.half) / cs), j = Math.round((z + L.half) / cs); return i < 0 || j < 0 || i >= L.n || j >= L.n ? 1 : vis[j * L.n + i]; };
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const x = box[0] + (i + 0.5) * mpp, z = box[1] + (j + 0.5) * mpp, o = (j * px + i) * 4;
    const e = Math.max(mpp, 2.5), hx = (L.h(x + e, z) - L.h(x - e, z)) / (2 * e), hz = (L.h(x, z + e) - L.h(x, z - e)) / (2 * e);
    // the low sun: flat ground in its light about as bright as it was, slopes towards it brighter, slopes away and the hills' shadows dark
    const nl = Math.hypot(hx, 1, hz), lit = Math.max(0, (-hx * SUN[0] + SUN[1] - hz * SUN[2]) / nl), sh = (0.6 + 0.35 * Math.min(2.2, lit / SUN[1]) * (0.35 + 0.65 * visAt(x, z)));
    const n1 = N1(x / 7, z / 7), n2 = N2(x / 31, z / 31), n3 = N3(x / 1.7 + 40, z / 1.7), n4 = N1(x / 90 + 7, z / 90);
    // summer grass: gold, paler on the tops, browner in streaks; patches of oat and wild barley
    let r = 204 + 34 * n2 - 10 * n4 + 12 * n3, g = 178 + 26 * n2 - 9 * n4 + 8 * n3, b = 118 + 14 * n2 + 8 * n1 - 5 * n4;
    const pale = Math.max(0, Math.min(1, (N3(x / 46 + 11, z / 46) - 0.62) / 0.15)), brown = Math.max(0, Math.min(1, (N2(x / 23 + 5, z / 23 + 8) - 0.6) / 0.15));
    r += (228 - r) * pale * 0.5; g += (212 - g) * pale * 0.5; b += (170 - b) * pale * 0.5;   // bleached oats
    r += (150 - r) * brown * 0.4; g += (122 - g) * brown * 0.4; b += (80 - b) * brown * 0.4;   // brown, trodden patches
    const ch = L.c(x, z, 0), mown = L.c(x, z, 1), green = L.c(x, z, 2), bare = L.c(x, z, 3);
    if (green > 0) { const k = Math.min(1, green); r += (128 + 20 * n1 - r) * k * 0.8; g += (136 + 14 * n1 - g) * k * 0.8; b += (70 - b) * k * 0.8; }
    // the mower's swaths, 3 m wide and crisp, as in XG
    if (mown > 0) { const row = Math.floor((x * 0.9 + z * 0.43) / 3) % 2 ? 0.95 : 1.03; r += (196 * row - r) * mown; g += (176 * row - g) * mown; b += (118 * row - b) * mown; }
    if (ch > 0) { const q = Math.max(0, Math.min(1, (n1 * 0.6 + n3 * 0.4 - 0.32) / 0.2)), k = Math.min(1, ch * 1.4) * (0.55 + 0.45 * q); r += (82 + 14 * n3 - r) * k; g += (92 + 12 * n3 - g) * k; b += (52 - b) * k; }
    if (bare > 0) { const k = Math.min(1, bare); r += (184 + 14 * n3 - r) * k; g += (156 + 12 * n3 - g) * k; b += (118 + 8 * n3 - b) * k; }
    // the creek: a bed of cobbles and sand, with pools along most of it; a fringe of rushes
    const dc = L.d(x, z, 1), rk = Math.max(0, Math.min(1, (6 - dc) / 3)) * Math.max(0, Math.min(1, (dc - 2.6) / 0.8)), bk = Math.max(0, Math.min(1, (3.6 - dc) / 0.8));
    const pool = Math.max(0, Math.min(1, (N2(x / 70 + 3, z / 70) - 0.38) / 0.12)), wk = Math.max(0, Math.min(1, (2.2 - dc) / 1.0)) * pool;
    r += (96 - r) * rk; g += (110 - g) * rk; b += (52 - b) * rk;
    r += (108 + 26 * n3 - r) * bk; g += (100 + 22 * n3 - g) * bk; b += (86 + 16 * n3 - b) * bk;
    r += (42 - r) * wk; g += (60 - g) * wk; b += (58 - b) * wk;
    const shade = wk > 0.5 ? 0.95 + 0.1 * n3 : sh;
    d[o] = Math.min(255, r * shade); d[o + 1] = Math.min(255, g * shade); d[o + 2] = Math.min(255, b * shade); d[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  // the dirt road's two wheel tracks, and the fence's posts are drawn as sprites by the scene
  return cv;
}
