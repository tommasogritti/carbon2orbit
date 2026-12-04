import Phaser from 'phaser';
import { tex, rr, el, poly, line, lg, rg, rng, text, parts, cloud, USA, NORTH, SOUTH, proj, OUT, type C2 } from './art';

// The rocket pilgrimage, early 2006 (mechanic `road-trip`, scenes/RoadTrip.ts): everything the level draws, in the plain
// look. The hi-fi looks (looks/roadtrip.ts, looks/prairie.ts, looks/mojave.ts) redraw these with the same functions, in
// parts. What each drawing keeps, and what is the game's own, is on the reference sheet: docs/research/pilgrimage-references.md.
// Nothing here is a real base, building, sign or logo: the base, the house and the cabin are generic, and so is the car.

// ------------------------------------------------------------------ the map of the United States the trip is planned on
/** The level's own projection of the lower 48 onto the 320 × 180 screen (not the world map's `us()`, which is smaller). */
export const rtus = (lon: number, lat: number): [number, number] => [12 + (lon + 125) * 5, 26 + (49 - lat) * 6];
/** The Great Lakes, as ellipses: centre, half-width and half-height in degrees (simplified). */
const LAKES: [number, number, number, number][] = [[-87.6, 47.6, 3.4, 0.85], [-87.0, 43.9, 0.55, 2.2], [-82.3, 44.8, 1.1, 1.3], [-81.2, 42.2, 2.1, 0.45], [-77.8, 43.6, 1.3, 0.4]];
/**
 * The map: the Pacific and the Gulf, Canada and Mexico in a muted tone, and the United States drawn as a satellite might
 * show it in late winter, much simplified: desert in the south-west, the Sierra and the Rockies, the plains, green in the
 * east, and patches of snow across the northern plains and the upper Midwest (the game's picture: January 2006 was an
 * unusually mild one in the Twin Cities, and no source describes the weather of the trip). `part`: 1 the sea and the neighbours, 2 the United States, 4 the labels.
 */
export function usMap(real: C2, part = 7) {
  const pick = parts(real, part), r = rng(41); let c = pick(1);
  c.fillStyle = lg(c, 0, 0, 320, 180, [0, '#1d5a9c'], [0.6, '#17497f'], [1, '#123a68']); c.fillRect(0, 0, 320, 180);
  for (let i = 0; i < 260; i++) { const x = r() * 320, y = r() * 180, l = 2 + r() * 5; line(c, x, y, x + l, y, `rgba(200,230,255,${0.03 + r() * 0.06})`, 0.3); }
  for (let lon = -125; lon <= -65; lon += 10) { const [x] = rtus(lon, 0); line(c, x, 0, x, 180, 'rgba(200,225,255,.06)', 0.3); }
  for (let lat = 25; lat <= 50; lat += 5) { const [, y] = rtus(0, lat); line(c, 0, y, 320, y, 'rgba(200,225,255,.06)', 0.3); }
  for (const p of [NORTH, SOUTH]) poly(c, proj(p, rtus), lg(c, 0, 0, 0, 180, [0, '#a9a58c'], [1, '#9c9478']), 'rgba(30,40,30,.4)', 0.4);
  c = pick(2); const us = proj(USA, rtus);
  c.save(); c.shadowColor = 'rgba(140,210,255,.5)'; c.shadowBlur = 8; poly(c, us, '#3c86c9'); c.restore();
  poly(c, us, '#e6d9a8', '#e6d9a8', 1.2);
  poly(c, us, lg(c, 12, 0, 300, 0, [0, '#c9a874'], [0.22, '#d2b07a'], [0.42, '#b8b27a'], [0.62, '#8fa665'], [1, '#6f9a5a']), 'rgba(20,40,30,.55)', 0.35);
  c.save(); c.beginPath(); for (let i = 0; i < us.length; i += 2) i ? c.lineTo(us[i], us[i + 1]) : c.moveTo(us[i], us[i + 1]); c.closePath(); c.clip();
  const blob = (lon: number, lat: number, rx: number, ry: number, col: string) => { const [x, y] = rtus(lon, lat); c.fillStyle = rg(c, x, y, 0, 1, [0, col], [1, col.replace(/[\d.]+\)$/, '0)')]); c.save(); c.translate(x, y); c.scale(rx * 5, ry * 6); c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill(); c.restore(); };
  blob(-116, 34.8, 4, 2.2, 'rgba(226,196,140,.9)'); blob(-112, 33.4, 4, 2.4, 'rgba(214,176,118,.7)'); blob(-106, 32.6, 4, 2.4, 'rgba(206,178,124,.5)'); // the Mojave and the deserts beyond
  blob(-117, 40.2, 5, 3, 'rgba(180,160,120,.45)'); // the Great Basin
  for (let i = 0; i < 46; i++) { const t = i / 45, lon = -114 + t * 9 + (r() - 0.5) * 3, lat = 48 - t * 13 + (r() - 0.5) * 2, [x, y] = rtus(lon, lat); poly(c, [x - 2.2, y + 1.6, x, y - 2.1, x + 2.2, y + 1.6], '#8f7d5e'); poly(c, [x - 0.8, y - 0.7, x, y - 2.1, x + 0.8, y - 0.7], 'rgba(244,246,250,.9)'); } // the Rockies, snow on the tops
  for (let i = 0; i < 14; i++) { const t = i / 13, [x, y] = rtus(-121.4 + t * 3.2 + (r() - 0.5), 40.4 - t * 5); poly(c, [x - 1.8, y + 1.3, x, y - 1.8, x + 1.8, y + 1.3], '#8a7a60'); poly(c, [x - 0.7, y - 0.6, x, y - 1.8, x + 0.7, y - 0.6], 'rgba(244,246,250,.9)'); } // the Sierra Nevada
  for (let i = 0; i < 12; i++) { const t = i / 11, [x, y] = rtus(-84 + t * 8, 34 + t * 8); poly(c, [x - 1.6, y + 1, x, y - 1.4, x + 1.6, y + 1], 'rgba(70,96,60,.8)'); } // the Appalachians
  c.fillStyle = lg(c, 0, 26, 0, 76, [0, 'rgba(244,247,250,.34)'], [0.7, 'rgba(244,247,250,.18)'], [1, 'rgba(244,247,250,0)']); { const [x0] = rtus(-104, 0), [x1] = rtus(-82, 0); c.fillRect(x0, 26, x1 - x0, 50); } // late-winter snow on the northern plains and the upper Midwest
  for (let i = 0; i < 160; i++) { const [x0] = rtus(-104, 0), x = x0 + r() * 110, y = 28 + r() * 46; el(c, x, y, 0.6 + r() * 1.6, 0.3 + r() * 0.6, `rgba(${r() < 0.5 ? '120,130,110' : '255,255,255'},${0.08 + r() * 0.1})`); }
  c.restore();
  for (const [lon, lat, rx, ry] of LAKES) { const [x, y] = rtus(lon, lat); el(c, x, y, rx * 5, ry * 6, '#2f74b8', 'rgba(230,220,180,.8)', 0.4); }
  c = pick(4);
  text(c, 'PACIFIC OCEAN', 22, 140, 4.4, 'rgba(190,220,255,.55)', 600, 'left'); text(c, 'GULF OF MEXICO', 200, 172, 4, 'rgba(190,220,255,.5)', 600);
  text(c, 'CANADA', 120, 10, 5, 'rgba(60,56,36,.6)', 700); text(c, 'MEXICO', 110, 174, 4.6, 'rgba(60,56,36,.6)', 700);
  text(c, 'MOJAVE DESERT', ...offset(rtus(-115.6, 34.6), 6, 8), 3.4, 'rgba(110,70,30,.8)', 700, 'left');
  text(c, 'GREAT PLAINS', ...rtus(-100, 40), 3.6, 'rgba(70,70,40,.55)', 700); text(c, 'ROCKY MOUNTAINS', ...offset(rtus(-110.5, 42), 0, 0), 3.2, 'rgba(70,56,36,.55)', 700);
}
const offset = (p: [number, number], dx: number, dy: number): [number, number] => [p[0] + dx, p[1] + dy];

// ------------------------------------------------------------------ the drives
/** Far layer of the long drive: a late-winter sky over the plains, bare fields with patches of old snow, and the farm country's landmarks far off (generic, none of them a real place). `part`: 1 sky and fields, 4 clouds, 2 what stands. */
export function prairieFar(real: C2, part = 7) {
  const pick = parts(real, part), W = 520, r = rng(17); let c = pick(1);
  c.fillStyle = lg(c, 0, 0, 0, 100, [0, '#7fa6cc'], [0.6, '#bcd0e2'], [1, '#e6ecf1']); c.fillRect(0, 0, W, 100);
  c.fillStyle = lg(c, 0, 99, 0, 180, [0, '#c9c0a6'], [0.4, '#b9ae92'], [1, '#a69a80']); c.fillRect(0, 99, W, 81); for (let i = 0; i < 90; i++) { const x = r() * W, y = 101 + r() * r() * 72; el(c, x, y, 3 + r() * 12 * (1 + (y - 100) / 40), 0.5 + r() * (y - 96) / 30, 'rgba(238,242,246,.8)'); } // old snow lying in patches: the winter was a mild one
  for (let i = 0; i < 140; i++) { const x = r() * W, y = 102 + r() * 70; line(c, x, y, x + 6 + r() * 20, y, `rgba(120,110,90,${0.06 + r() * 0.08})`, 0.3); } // stubble showing through the snow
  c = pick(4); for (const [x, y, w, k] of [[30, 24, 150, 3], [230, 14, 120, 6], [380, 30, 160, 9]]) { c.save(); c.translate(x, y); cloud(c, w, w * 0.2, k, '#c8d4e0'); c.restore(); }
  c = pick(2);
  for (let x = 0; x < W; x += 3) { if (Math.sin(x * 0.02) + Math.sin(x * 0.051) < -0.4) continue; el(c, x, 98.8, 1.6 + r() * 1.4, 1.2 + r() * 1.4, `rgba(${70 + r() * 20},${66 + r() * 16},${60},.7)`); } // shelterbelts of bare trees along the field edges
  const elevator = (x: number) => { for (let i = 0; i < 4; i++) rr(c, x + i * 4.2, 74, 4, 26, 1.8, lg(c, x + i * 4.2, 0, x + i * 4.2 + 4, 0, [0, '#e8e6e0'], [1, '#b6b4ae']), 'rgba(60,60,60,.3)', 0.2); rr(c, x + 4, 64, 8, 10, 0.3, '#d6d4ce', 'rgba(60,60,60,.3)', 0.2); poly(c, [x + 4, 64, x + 8, 60, x + 12, 64], '#9a9890'); }; // a grain elevator, white concrete
  elevator(150);
  { const x = 384; for (const dx of [-3, 3]) line(c, x + dx * 0.4, 82, x + dx, 99, '#8a909a', 0.5); line(c, x, 80, x, 99, '#8a909a', 0.6); el(c, x, 78, 5, 4.2, lg(c, x - 5, 0, x + 5, 0, [0, '#eef1f4'], [1, '#aeb6c0']), 'rgba(60,60,70,.4)', 0.25); } // a water tower, no name on it
  const farm = (x: number, s: number) => { rr(c, x, 99 - 6 * s, 8 * s, 6 * s, 0.2, '#a8382c'); poly(c, [x - 0.4, 99 - 6 * s, x + 4 * s, 99 - 9 * s, x + 8 * s + 0.4, 99 - 6 * s], '#e8ecf0'); rr(c, x + 9 * s, 99 - 9 * s, 2.4 * s, 9 * s, 1.2 * s, '#cfd2d6'); rr(c, x - 7 * s, 99 - 4 * s, 5 * s, 4 * s, 0.2, '#f0eee8'); poly(c, [x - 7.4 * s, 99 - 4 * s, x - 4.5 * s, 99 - 6 * s, x - 1.6 * s, 99 - 4 * s], '#7a7068'); };
  farm(262, 1); farm(470, 0.8); farm(70, 0.7);
  for (let x = 0; x < W; x += 26) line(c, x, 99, x, 92, '#6a6660', 0.3); line(c, 0, 93, W, 93, 'rgba(70,70,70,.35)', 0.2); // a power line on the horizon
}
/** Middle layer of the long drive: nearer fields with patches of old snow, fence posts, power poles, bare trees, bales and a billboard (lettering the game's). */
export function prairieMid(c: C2) {
  const W = 760, r = rng(29), ridge = (x: number) => 116 + 5 * Math.sin(x * 0.009 + 0.5) + 3 * Math.sin(x * 0.027);
  c.beginPath(); c.moveTo(0, 180); for (let x = 0; x <= W; x += 4) c.lineTo(x, ridge(x)); c.lineTo(W, 180); c.closePath(); c.fillStyle = lg(c, 0, 108, 0, 180, [0, '#c4b99c'], [0.5, '#b2a688'], [1, '#9c9074']); c.fill(); for (let i = 0; i < 60; i++) { const x = r() * W, y = ridge(x) + 4 + r() * 56; el(c, x, y, 6 + r() * 20, 1 + r() * 3, 'rgba(238,242,246,.85)'); } // patches of old snow on bare fields
  for (let i = 0; i < 220; i++) { const x = r() * W, y = ridge(x) + 3 + r() * 50; line(c, x, y, x + 2 + r() * 8, y + 0.3, `rgba(130,110,80,${0.12 + r() * 0.16})`, 0.35); } // corn stubble in rows
  for (let i = 0; i < 18; i++) { const x = r() * W, y = ridge(x) + 6 + r() * 30; el(c, x, y, 8 + r() * 14, 1.2 + r(), 'rgba(140,120,90,.18)'); } // bare earth where the wind took the snow
  for (let x = 8; x < W; x += 9) { const y = ridge(x) + 1; line(c, x, y + 1, x, y - 4, '#6b5a48', 0.6); if (x + 9 < W) { line(c, x, y - 3, x + 9, ridge(x + 9) - 2, 'rgba(80,70,60,.6)', 0.2); line(c, x, y - 1.6, x + 9, ridge(x + 9) - 0.6, 'rgba(80,70,60,.6)', 0.2); } }
  for (let x = 20; x < W; x += 64) { const y = ridge(x) + 2; line(c, x, y, x, y - 24, '#5e4a38', 0.9); line(c, x - 3.4, y - 22, x + 3.4, y - 22, '#5e4a38', 0.6); if (x + 64 < W) for (const dx of [-3, 0, 3]) { c.beginPath(); c.moveTo(x + dx, y - 22); c.quadraticCurveTo(x + 32 + dx, y - 17, x + 64 + dx, ridge(x + 64) - 20); c.strokeStyle = 'rgba(40,40,46,.55)'; c.lineWidth = 0.2; c.stroke(); } }
  const tree = (x: number, s: number) => { const y = ridge(x) + 1; line(c, x, y, x, y - 14 * s, '#4f4238', 0.9 * s); for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + (i - 4) * 0.28, l = (6 + r() * 6) * s, bx = x, by = y - (6 + (i % 4) * 2) * s; line(c, bx, by, bx + Math.cos(a) * l, by + Math.sin(a) * l, 'rgba(70,58,50,.85)', 0.4 * s); for (let k = 0; k < 3; k++) { const t = 0.5 + k * 0.2; line(c, bx + Math.cos(a) * l * t, by + Math.sin(a) * l * t, bx + Math.cos(a + 0.5 - k * 0.4) * l * (t + 0.3), by + Math.sin(a + 0.5 - k * 0.4) * l * (t + 0.3), 'rgba(90,76,66,.6)', 0.2 * s); } } };
  for (const [x, s] of [[110, 1.1], [124, 0.9], [138, 1], [300, 1.2], [318, 1], [600, 0.9], [612, 1.1], [626, 0.8]]) tree(x, s);
  for (const x of [190, 204, 420, 440, 455]) { const y = ridge(x) + 4; el(c, x, y - 2.6, 3, 2.8, lg(c, x - 3, 0, x + 3, 0, [0, '#b89a62'], [1, '#8a7046']), 'rgba(60,40,20,.5)', 0.3); el(c, x, y - 4.6, 2.4, 0.9, '#f4f7fa'); } // round bales, snow on top
  { const x = 520, y = ridge(x) + 2; rr(c, x, y - 14, 20, 14, 0.3, lg(c, x, 0, x + 20, 0, [0, '#b8402e'], [1, '#8e2e22']), OUT, 0.3); poly(c, [x - 1, y - 14, x + 3, y - 19, x + 17, y - 19, x + 21, y - 14], '#e8ecf0', OUT, 0.3); rr(c, x + 7, y - 9, 6, 9, 0.2, '#f0ece4'); line(c, x + 7, y - 9, x + 13, y, '#b8402e', 0.4); line(c, x + 13, y - 9, x + 7, y, '#b8402e', 0.4); rr(c, x + 23, y - 22, 5, 22, 2.4, lg(c, x + 23, 0, x + 28, 0, [0, '#dfe2e6'], [1, '#9aa0a8']), OUT, 0.3); el(c, x + 25.5, y - 22, 2.5, 1.2, '#7a8088'); } // a barn and its silo
  { const x = 360, y = ridge(x) + 2; line(c, x + 4, y, x + 4, y - 12, '#5e4a38', 0.8); line(c, x + 30, y, x + 30, y - 12, '#5e4a38', 0.8); rr(c, x, y - 26, 34, 14, 0.4, '#f2efe6', OUT, 0.35); rr(c, x + 1, y - 25, 32, 4, 0, '#2f5d9a'); text(c, 'MOTEL', x + 17, y - 23, 3, '#ffffff', 700); text(c, 'CABLE TV · NEXT EXIT', x + 17, y - 17.6, 2.3, '#2f3440', 700); } // a billboard, the game's own words
}
/** Far layer of the desert drive: a clear sky, a dry lake and three ranges of bare mountains (generic shapes). `part`: 1 sky and floor, 4 high cloud, 2 mountains and pylons. */
export function mojaveFar(real: C2, part = 7) {
  const pick = parts(real, part), W = 520, r = rng(23); let c = pick(1);
  c.fillStyle = lg(c, 0, 0, 0, 104, [0, '#2a68b8'], [0.55, '#7fb0dc'], [1, '#e9e2d2']); c.fillRect(0, 0, W, 104);
  c.fillStyle = lg(c, 0, 100, 0, 180, [0, '#e6d2ac'], [1, '#d2b07e']); c.fillRect(0, 100, W, 80);
  c = pick(4); for (let i = 0; i < 9; i++) { const x = r() * W, y = 10 + r() * 30, l = 40 + r() * 70; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - 3, x + l, y - 1 - r() * 4); c.strokeStyle = `rgba(255,255,255,${0.18 + r() * 0.2})`; c.lineWidth = 0.6 + r(); c.stroke(); } // cirrus
  c = pick(2);
  const range = (y0: number, amp: number, seed: number, col: string | CanvasGradient) => { const q = rng(seed); c.beginPath(); c.moveTo(0, 104); let h = 0; for (let x = 0; x <= W; x += 3) { h += (q() - 0.5) * 1.8; h *= 0.96; c.lineTo(x, y0 - amp * (0.5 + 0.5 * Math.sin(x * 0.012 + seed)) - Math.abs(Math.sin(x * 0.05 + seed)) * amp * 0.4 + h); } c.lineTo(W, 104); c.closePath(); c.fillStyle = col; c.fill(); };
  range(92, 16, 3, '#b8a8b8'); range(98, 12, 7, lg(c, 0, 80, 0, 104, [0, '#a98a7a'], [1, '#bf9f84'])); range(102, 7, 11, '#c9a07a');
  el(c, 170, 101.2, 100, 1.3, 'rgba(246,238,220,.45)'); el(c, 390, 101.4, 54, 0.9, 'rgba(246,238,220,.38)'); // dry lake beds, pale in the haze
  for (let x = 20; x < W; x += 70) { const y = 101; line(c, x - 3, y, x, y - 12, '#7a7680', 0.4); line(c, x + 3, y, x, y - 12, '#7a7680', 0.4); line(c, x - 2.4, y - 9, x + 2.4, y - 9, '#7a7680', 0.35); line(c, x, y - 12, x + 70, y - 12 + Math.sin(x) * 0.5, 'rgba(90,90,100,.3)', 0.2); } // a line of pylons crossing the desert
}
/** Middle layer of the desert drive: the desert floor, creosote, Joshua trees, a rocky butte and the road's power poles. */
export function mojaveMid(c: C2) {
  const W = 760, r = rng(31), ridge = (x: number) => 118 + 4 * Math.sin(x * 0.008 + 1) + 2 * Math.sin(x * 0.031);
  { const x = 430, y = ridge(x); poly(c, [x - 40, y + 2, x - 30, y - 16, x - 10, y - 20, x + 14, y - 22, x + 30, y - 14, x + 44, y + 2], lg(c, 0, y - 22, 0, y, [0, '#b0714c'], [1, '#8a5a3e']), 'rgba(60,30,20,.4)', 0.3); for (let k = 0; k < 4; k++) line(c, x - 30 + k * 4, y - 14 + k * 3.4, x + 30 - k * 3, y - 14 + k * 3.4, 'rgba(70,40,25,.3)', 0.4); } // a rocky butte
  c.beginPath(); c.moveTo(0, 180); for (let x = 0; x <= W; x += 4) c.lineTo(x, ridge(x)); c.lineTo(W, 180); c.closePath(); c.fillStyle = lg(c, 0, 110, 0, 180, [0, '#e2c69a'], [0.5, '#d4b080'], [1, '#c09a6a']); c.fill();
  for (let i = 0; i < 260; i++) { const x = r() * W, y = ridge(x) + 2 + r() * 56, s = 0.6 + r() * 1.4; el(c, x, y, s * 1.4, s * 0.8, `rgba(${80 + r() * 30},${96 + r() * 20},${60},.75)`); } // creosote bushes
  const joshua = (x: number, s: number) => { const y = ridge(x) + 1; line(c, x, y, x, y - 10 * s, '#6b5a44', 1.2 * s); const tip = (tx: number, ty: number) => { for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; line(c, tx, ty, tx + Math.cos(a) * 1.6 * s, ty + Math.sin(a) * 1.6 * s, '#5f7a3c', 0.35 * s); } el(c, tx, ty, 0.9 * s, 0.9 * s, '#6f8a44'); };
    for (const [dx, h, k] of [[-1, 4, -1], [1, 6, 1], [0, 2, 0]] as number[][]) { const bx = x, by = y - (6 + h * 0.6) * s, ex = bx + k * 4 * s, ey = by - h * s; line(c, bx, by, ex, ey + 1.4 * s, '#6b5a44', 0.8 * s); tip(ex + dx * 0.3, ey); } }; // Joshua trees: a trunk, a few arms, a spiky tuft at each end
  for (const [x, s] of [[60, 1], [150, 1.2], [176, 0.8], [270, 1.1], [520, 1], [560, 1.3], [640, 0.9], [720, 1.1]]) joshua(x, s);
  for (let x = 30; x < W; x += 72) { const y = ridge(x) + 2; line(c, x, y, x, y - 22, '#6a5038', 0.8); line(c, x - 3, y - 20, x + 3, y - 20, '#6a5038', 0.5); if (x + 72 < W) { c.beginPath(); c.moveTo(x, y - 20); c.quadraticCurveTo(x + 36, y - 15, x + 72, ridge(x + 72) - 18); c.strokeStyle = 'rgba(40,40,46,.5)'; c.lineWidth = 0.2; c.stroke(); } }
}

// ------------------------------------------------------------------ the base: kept walking to the gate
/** The gate scene's layout, in its units: where the walk starts and ends, the fence's foot, the path the two walk on. */
export const YARD = { start: 296, gate: 52, fence: 128, feet: 162 };
/**
 * A military base in the Mojave, as the game draws one: none is named by any source, so nothing here is a real base, and
 * there is no insignia, no name and no real hardware. Desert under a high sun, bare ranges, a chain-link fence topped
 * with wire along the back of the access road, a gate with a guard booth on the left, and beyond the fence a hangar and
 * open ground. The things to be spotted are the scene's own sprites (`SPOTS`), drawn behind the fence.
 * `part`: 1 sky and ranges, 2 the ground and the hangar beyond the fence, 4 the fence, the gate and the booth, 8 the road in front.
 */
export function gateYard(real: C2, part = 15) {
  const pick = parts(real, part), r = rng(53); let c = pick(1);
  c.fillStyle = lg(c, 0, 0, 0, 96, [0, '#3a78c4'], [0.6, '#8fbde2'], [1, '#eae2cf']); c.fillRect(0, 0, 320, 100);
  const range = (y0: number, amp: number, seed: number, col: string) => { const q = rng(seed); c.beginPath(); c.moveTo(0, 100); let h = 0; for (let x = 0; x <= 320; x += 3) { h += (q() - 0.5) * 2; h *= 0.95; c.lineTo(x, y0 - amp * (0.5 + 0.5 * Math.sin(x * 0.018 + seed)) + h); } c.lineTo(320, 100); c.closePath(); c.fillStyle = col; c.fill(); };
  range(78, 18, 5, '#b9a8b6'); range(88, 12, 9, '#b49078');
  c = pick(2);
  c.fillStyle = lg(c, 0, 88, 0, 132, [0, '#e2cba0'], [1, '#d0ad7c']); c.fillRect(0, 88, 320, 44);
  poly(c, [250, 92, 262, 78, 280, 74, 300, 80, 320, 84, 320, 96, 250, 96], '#c09a74'); // a low ridge on the right, where the stand is
  for (let i = 0; i < 90; i++) el(c, r() * 320, 92 + r() * 36, 0.6 + r(), 0.3 + r() * 0.4, 'rgba(110,110,70,.5)');
  { const x = 200, y = 120; rr(c, x, y - 34, 92, 34, 0.4, lg(c, 0, y - 34, 0, y, [0, '#d6d8d4'], [1, '#aeb0ac']), OUT, 0.35); c.beginPath(); c.moveTo(x - 2, y - 34); c.quadraticCurveTo(x + 46, y - 50, x + 94, y - 34); c.closePath(); c.fillStyle = '#c4c6c2'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke(); // a hangar, plain, no markings
    for (let k = 1; k < 9; k++) line(c, x + k * 10.2, y - 34, x + k * 10.2, y, 'rgba(80,84,90,.25)', 0.3); rr(c, x + 26, y - 26, 38, 26, 0, '#2a2c30'); rr(c, x + 26, y - 26, 13, 26, 0, lg(c, 0, y - 26, 0, y, [0, '#c8cac6'], [1, '#a0a29e']), OUT, 0.3); rr(c, x + 51, y - 26, 13, 26, 0, lg(c, 0, y - 26, 0, y, [0, '#c8cac6'], [1, '#a0a29e']), OUT, 0.3); } // its door half open
  { const x = 120; rr(c, x, 108, 22, 12, 0.3, '#cfc8b8', OUT, 0.3); rr(c, x + 3, 111, 4, 3, 0.2, '#5a6a7a'); rr(c, x + 14, 111, 4, 3, 0.2, '#5a6a7a'); } // a low block building
  c = pick(4);
  const F = YARD.fence;
  rr(c, 0, F - 0.6, 320, 1.4, 0, '#8a8478');
  for (let x = 60; x < 320; x += 20) { line(c, x, F, x, F - 30, '#8c9096', 0.8); line(c, x, F - 30, x - 3, F - 33, '#8c9096', 0.5); }
  c.save(); c.beginPath(); c.rect(60, F - 30, 260, 30); c.clip(); for (let x = 40; x < 340; x += 2.2) { line(c, x, F, x + 30, F - 30, 'rgba(150,154,160,.45)', 0.18); line(c, x, F - 30, x + 30, F, 'rgba(150,154,160,.45)', 0.18); } c.restore(); // chain link
  line(c, 60, F - 30, 320, F - 30, '#8c9096', 0.5);
  for (let x = 58; x < 320; x += 3) { el(c, x, F - 32 + Math.sin(x * 0.9) * 0.6, 1.2, 1.2, undefined, 'rgba(150,154,160,.7)', 0.2); } // coiled wire along the top
  for (const x of [34, 122, 198, 300]) { rr(c, x, F - 18, 16, 9, 0.3, '#f4f2ea', OUT, 0.3); text(c, 'RESTRICTED', x + 8, F - 15.6, 2.2, '#b8342a', 700); text(c, 'NO ENTRY', x + 8, F - 12, 2, '#2a2c30', 700); } // the warning signs: generic words
  { const g0 = 22, g1 = 58; line(c, g0, F, g0, F - 30, '#8c9096', 1); line(c, g1, F, g1, F - 30, '#8c9096', 1); rr(c, g0, F - 30, g1 - g0, 30, 0, undefined, '#8c9096', 0.5); c.save(); c.beginPath(); c.rect(g0, F - 30, g1 - g0, 30); c.clip(); for (let x = g0 - 30; x < g1; x += 2.2) { line(c, x, F, x + 30, F - 30, 'rgba(150,154,160,.45)', 0.18); line(c, x, F - 30, x + 30, F, 'rgba(150,154,160,.45)', 0.18); } c.restore(); line(c, g0, F - 15, g1, F - 15, '#8c9096', 0.5); } // the gate
  { const x = 2, y = F + 6; rr(c, x, y - 26, 18, 26, 0.4, lg(c, x, 0, x + 18, 0, [0, '#e6e0d2'], [1, '#bdb6a6']), OUT, 0.35); rr(c, x + 3, y - 22, 12, 7, 0.3, '#6a8aa8', OUT, 0.25); rr(c, x - 1, y - 28, 20, 2.4, 0.4, '#8c8478', OUT, 0.3); poly(c, [22, F + 4, 70, F + 4, 70, F + 5.2, 22, F + 5.2], '#d8452e'); for (let k = 0; k < 6; k++) rr(c, 24 + k * 8, F + 4, 4, 1.2, 0, '#f4f2ea'); } // the guard booth and a lowered barrier arm
  c = pick(8);
  c.fillStyle = lg(c, 0, 132, 0, 180, [0, '#d8b888'], [1, '#c29e6e']); c.fillRect(0, F, 320, 180 - F);
  rr(c, 0, 146, 320, 26, 0, lg(c, 0, 146, 0, 172, [0, '#6a6660'], [1, '#55524e'])); line(c, 0, 146.4, 320, 146.4, '#8a847a', 0.5); line(c, 0, 171.6, 320, 171.6, '#8a847a', 0.5); // the access road
  for (let x = 4; x < 320; x += 18) rr(c, x, 158.6, 9, 0.8, 0, 'rgba(240,210,90,.8)');
  rr(c, 60, 147, 1.6, 24, 0, '#f4f2ea'); text(c, 'STOP', 70, 168.6, 4, 'rgba(244,242,234,.85)', 700); // the stop line at the gate
  for (let i = 0; i < 40; i++) el(c, r() * 320, 174 + r() * 6, 1 + r() * 2, 0.6 + r(), 'rgba(110,110,70,.6)');
}
/** What he can take in, in plain sight, on the way to the gate: generic, everyday things of the game's own, nothing rocket-like. [texture, x, y (its foot), what the caption says]. */
export const SPOTS: [string, number, number, string][] = [
  ['rt_spot_tanks', 84, 120, 'A row of white tanks'],
  ['rt_spot_dish', 112, 104, 'A satellite dish, pointed at the sky'],
  ['rt_spot_motor', 166, 124, 'A long white tank on a trailer'],
  ['rt_spot_tarp', 245, 120, 'Crates under a tarp, by the hangar door'],
  ['rt_spot_stand', 286, 84, 'A water tower on the ridge'],
];

// ------------------------------------------------------------------ Minnesota: the welcome
/** The street in front of the house: where the car must stop (its centre), and the driveway stakes either side of it. */
export const STREET = { stop: 186, stakes: [174, 198], bank: 238, road: 160 };
/**
 * A street in Minnesota at dusk in late winter, as the game draws one: no source says where Beck met Ky Michaelson, so the
 * house, the street and the snow are the game's. A one-storey house with snow on its roof and lit windows, an attached
 * garage, bare trees, a street lamp, orange-topped stakes marking the driveway, and a snowbank left by the plough past it.
 * `part`: 1 sky and trees, 2 the house and the lawn, 4 what gives off light (windows, porch light, lamp), 8 the street and the snowbanks.
 */
export function kyStreet(real: C2, part = 15) {
  const pick = parts(real, part), r = rng(61); let c = pick(1);
  c.fillStyle = lg(c, 0, 0, 0, 130, [0, '#0e1838'], [0.5, '#24396a'], [0.85, '#5a6e98'], [1, '#8e8eaa']); c.fillRect(0, 0, 320, 130);
  for (let i = 0; i < 50; i++) el(c, r() * 320, r() * 60, 0.25, 0.25, `rgba(255,255,255,${0.3 + r() * 0.5})`);
  const bare = (x: number, h: number) => { line(c, x, 128, x, 128 - h, '#141826', 1.4); for (let i = 0; i < 12; i++) { const y = 128 - h * (0.35 + (i % 6) * 0.11), a = -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.5 + r() * 0.6), l = h * (0.25 + r() * 0.25); line(c, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, '#141826', 0.5); line(c, x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, x + Math.cos(a - 0.5) * l, y + Math.sin(a - 0.5) * l - 3, '#141826', 0.25); } };
  for (const [x, h] of [[24, 70], [70, 56], [280, 74], [308, 60]]) bare(x, h);
  c = pick(2);
  c.fillStyle = lg(c, 0, 126, 0, 152, [0, '#c8d2e4'], [1, '#aab6cc']); c.fillRect(0, 126, 320, 26); // the snowy lawn
  { const x = 120, y = 134, w = 96; rr(c, x, y - 28, w, 28, 0.3, lg(c, 0, y - 28, 0, y, [0, '#8a96a8'], [1, '#6e7a8e']), OUT, 0.35); for (let k = 1; k < 9; k++) line(c, x, y - 28 + k * 3.1, x + w, y - 28 + k * 3.1, 'rgba(40,46,60,.3)', 0.25); // siding
    poly(c, [x - 6, y - 28, x + w / 2, y - 48, x + w + 6, y - 28], '#4a4e5c', OUT, 0.35); poly(c, [x - 6, y - 28, x + w / 2, y - 48, x + w + 6, y - 28, x + w + 4, y - 30, x + w / 2, y - 45.6, x - 4, y - 30], '#eef2f8'); // a snowy roof
    rr(c, x + 70, y - 54, 6, 12, 0.2, '#6a4a3e', OUT, 0.3); rr(c, x + 69, y - 55.4, 8, 1.8, 0.4, '#eef2f8');
    rr(c, x + 80, y - 26, 2, 26, 0, '#5a6274'); // the corner
    { const gx = 216, gw = 44; rr(c, gx, y - 24, gw, 24, 0.3, lg(c, 0, y - 24, 0, y, [0, '#8a96a8'], [1, '#6e7a8e']), OUT, 0.35); poly(c, [gx - 3, y - 24, gx + gw / 2, y - 34, gx + gw + 3, y - 24], '#eef2f8', OUT, 0.3); rr(c, gx + 6, y - 18, gw - 12, 18, 0.4, '#c6ccd6', OUT, 0.3); for (let k = 1; k < 5; k++) line(c, gx + 6, y - 18 + k * 3.6, gx + gw - 6, y - 18 + k * 3.6, 'rgba(60,66,80,.35)', 0.3); } // the attached garage
    rr(c, x + 56, y - 20, 9, 20, 0.3, '#3c2a24', OUT, 0.3); rr(c, x + 54, y, 13, 1.6, 0.3, '#9aa2b0'); // the front door
    for (const [wx, wy] of [[x + 10, y - 20], [x + 30, y - 20]]) { rr(c, wx, wy, 14, 10, 0.3, '#2a3048', OUT, 0.3); line(c, wx + 7, wy, wx + 7, wy + 10, '#eef2f8', 0.5); }
    for (const sx of [x - 4, x + w + 4]) el(c, sx, y - 2, 8, 3.4, '#4a5a48'); // shrubs under snow
  }
  c = pick(4);
  { const x = 120, y = 134; for (const [wx, wy] of [[x + 10, y - 20], [x + 30, y - 20]]) { rr(c, wx + 0.6, wy + 0.6, 12.8, 8.8, 0.2, lg(c, 0, wy, 0, wy + 10, [0, '#ffd690'], [1, '#f0a860'])); line(c, wx + 7, wy, wx + 7, wy + 10, '#6a4a30', 0.5); } el(c, x + 68, y - 18, 1, 1, '#fff2c8'); } // lit windows, the porch light
  { const x = 296; line(c, x, 152, x, 112, '#2a2e3c', 1); line(c, x, 112, x - 8, 110, '#2a2e3c', 0.8); el(c, x - 8, 111, 2.4, 1, '#ffe6b0'); } // a street lamp
  c = pick(8);
  c.fillStyle = lg(c, 0, 150, 0, 180, [0, '#5a6274'], [1, '#3c4252']); c.fillRect(0, 150, 320, 30); // the ploughed street, wet
  for (let x = 0; x < 320; x += 2) { const h = 3 + 1.6 * Math.sin(x * 0.11) + r(); el(c, x, 151 - h * 0.3, 2.4, h * 0.6, '#d8e0ec'); } // the bank left along the kerb
  { const [a, b] = STREET.stakes; poly(c, [a + 2, 150, b - 2, 150, b, 152, a, 152], '#6a7284'); } // the driveway's mouth, cleared
  for (let x = STREET.bank; x < 320; x += 2) { const h = 10 + 4 * Math.sin((x - STREET.bank) * 0.08) + r() * 2; el(c, x + 6, STREET.road - h * 0.4, 3.4, h * 0.6, lg(c, 0, STREET.road - h, 0, STREET.road, [0, '#f2f6fb'], [1, '#c4cede'])); } // the snowbank past the driveway, where the plough turned
  for (const x of STREET.stakes) { line(c, x, 152, x, 136, '#2a2e3c', 0.6); rr(c, x - 0.6, 136, 1.2, 4, 0.3, '#ff7a1a'); } // orange-topped driveway stakes
  for (let i = 0; i < 70; i++) el(c, r() * 320, 166 + r() * 14, 0.6 + r() * 3, 0.2 + r() * 0.4, 'rgba(200,210,230,.25)');
}

// ------------------------------------------------------------------ the flight home: the napkin
/** The napkin on the tray table, and the box the pen can move in. */
export const NAPKIN = { x: 100, y: 30, w: 152, h: 128, box: [104, 34, 248, 154] as [number, number, number, number] };
/**
 * An airliner cabin at night, as the game draws one: the seat back in front with its tray table down, a paper napkin on
 * the tray, a cup, the window on the left with the wing, cloud lit by the Moon and the stars, the reading light from above.
 * No airline and no aircraft type is meant. `part`: 1 the cabin and the view out, 2 the seat back, the tray and the napkin, 4 the light.
 */
export function cabin(real: C2, part = 7) {
  const pick = parts(real, part), r = rng(67); let c = pick(1);
  c.fillStyle = lg(c, 0, 0, 0, 180, [0, '#1a1e2a'], [1, '#0e1018']); c.fillRect(0, 0, 320, 180);
  { const x = 8, y = 26, w = 70, h = 92; rr(c, x - 6, y - 6, w + 12, h + 12, 30, lg(c, x, 0, x + w, 0, [0, '#3a3e4a'], [1, '#262a36'])); // the window: its bezel, the night outside
    c.save(); c.beginPath(); c.roundRect(x, y, w, h, 26); c.clip();
    c.fillStyle = lg(c, 0, y, 0, y + h, [0, '#050816'], [0.6, '#0e1a3a'], [1, '#2a3a62']); c.fillRect(x, y, w, h);
    for (let i = 0; i < 70; i++) el(c, x + r() * w, y + r() * h * 0.55, 0.22, 0.22, `rgba(255,255,255,${0.3 + r() * 0.6})`);
    for (let i = 0; i < 14; i++) el(c, x + r() * w, y + h * 0.7 + r() * h * 0.3, 10 + r() * 14, 2 + r() * 3, `rgba(${150 + r() * 40},${170 + r() * 40},${210},.35)`); // cloud below, lit by the Moon
    poly(c, [x - 4, y + h * 0.62, x + w * 0.9, y + h * 0.5, x + w + 4, y + h * 0.52, x + w + 4, y + h * 0.58, x - 4, y + h * 0.74], lg(c, 0, y + h * 0.5, 0, y + h * 0.74, [0, '#5a6276'], [1, '#2a3040'])); // the wing
    c.restore(); rr(c, x, y, w, h, 26, undefined, 'rgba(160,170,190,.4)', 0.8); }
  c.fillStyle = lg(c, 80, 0, 320, 0, [0, '#2a2e3a'], [1, '#1c202a']); c.fillRect(84, 0, 236, 30); // the overhead
  rr(c, 270, 6, 34, 12, 2, '#14161e', '#3a3e4a', 0.4); // the panel where the seatbelt sign lights (the scene lights it)
  c = pick(2);
  rr(c, 86, -10, 180, 168, 14, lg(c, 0, 0, 0, 160, [0, '#3a4256'], [1, '#2a3040']), '#151822', 0.6); // the seat back in front
  rr(c, 136, 4, 80, 20, 3, '#22283a', '#151822', 0.4); // the pocket's screen-less face (2006: a seat-back pocket)
  rr(c, 90, 24, 172, 140, 4, lg(c, 0, 24, 0, 164, [0, '#9aa0ac'], [1, '#7a808c']), '#2a2e3a', 0.6); rr(c, 90, 24, 172, 4, 2, '#b8bec8'); // the tray table
  { const { x, y, w, h } = NAPKIN; c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 6; c.shadowOffsetY = 2; rr(c, x, y, w, h, 1, '#f6f4ee'); c.restore();
    rr(c, x, y, w, h, 1, lg(c, x, y, x + w, y + h, [0, '#fbfaf6'], [0.5, '#f2f0e8'], [1, '#e8e4da'])); line(c, x + w / 2, y + 2, x + w / 2, y + h - 2, 'rgba(160,150,130,.25)', 0.5); line(c, x + 2, y + h / 2, x + w - 2, y + h / 2, 'rgba(160,150,130,.25)', 0.5); // its folds
    for (let i = 0; i < 40; i++) { const a = r() * Math.PI * 2, d = r(); el(c, x + w / 2 + Math.cos(a) * w * 0.45 * d, y + h / 2 + Math.sin(a) * h * 0.45 * d, 0.4, 0.4, 'rgba(170,160,140,.12)'); } // the paper's texture
    for (let k = 0; k < 4; k++) rr(c, x + 2 + k * 0.8, y + h - 2 - k * 0.6, w - 4 - k * 1.6, 0.4, 0, 'rgba(190,180,160,.3)'); }
  { const x = 274, y = 120; el(c, x, y + 20, 13, 3.4, 'rgba(0,0,0,.25)'); poly(c, [x - 11, y - 8, x + 11, y - 8, x + 9, y + 20, x - 9, y + 20], lg(c, x - 11, 0, x + 11, 0, [0, '#e8eef6'], [0.5, '#ffffff'], [1, '#c8d0dc']), '#8a92a2', 0.4); el(c, x, y - 8, 11, 2.4, '#d4a464', '#8a92a2', 0.4); } // a plastic cup of something
  c = pick(4);
  c.fillStyle = rg(c, 176, -20, 10, 190, [0, 'rgba(255,236,190,.34)'], [0.5, 'rgba(255,236,190,.1)'], [1, 'rgba(255,236,190,0)']); c.beginPath(); c.moveTo(160, 0); c.lineTo(192, 0); c.lineTo(270, 170); c.lineTo(82, 170); c.closePath(); c.fill(); // the reading light
}
/**
 * What he draws on the napkin, as the game draws it (no source says what was on it, except a logo, which the game leaves
 * out): a sounding rocket, and its path up past the line where space begins and down again. Each is a figure to trace.
 */
export const NAPKIN_FIGS: { key: string; pts: [number, number][]; label: string; at: [number, number] }[] = [
  { key: 'rocket', label: 'a rocket', at: [140, 142], pts: [[140, 50], [146, 64], [146, 118], [154, 130], [146, 126], [143, 130], [137, 130], [134, 126], [126, 130], [134, 118], [134, 64], [140, 50]] },
  { key: 'arc', label: 'past 100 km: space', at: [204, 40], pts: Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [(1 - t) ** 2 * 162 + 2 * (1 - t) * t * 204 + t * t * 244, (1 - t) ** 2 * 128 + 2 * (1 - t) * t * -24 + t * t * 128] as [number, number]; }) },
];
/** Where space begins on the napkin: the arc's top clears it. */
export const SPACE_Y = 58;

// ------------------------------------------------------------------ textures
/** A generic figure for the guard: tan uniform, a plain cap, boots; no insignia, no name, no rank. `leg` swings the legs. */
function guard(c: C2, leg: number, look = 0) {
  const limb = (x0: number, y0: number, ang: number, len: number, w: number, col: string) => { const x1 = x0 + Math.sin(ang) * len, y1 = y0 + Math.cos(ang) * len; line(c, x0, y0, x1, y1, OUT, w + 0.7); line(c, x0, y0, x1, y1, col, w); return [x1, y1]; };
  const a = leg * 0.6, skin = '#c98e6a', tan = '#b9a37a', tanD = '#9c8862';
  limb(15.4, 18, a * 0.8, 5.6, 2.5, tanD);
  const [l1x, l1y] = limb(13.2, 25, -a, 6.2, 3, tanD); rr(c, l1x - 1.6, l1y - 0.6, 4.4, 2.4, 1, '#2a2420', OUT, 0.3);
  const [l2x, l2y] = limb(10.8, 25, a, 6.2, 3, tan); rr(c, l2x - 1.6, l2y - 0.6, 4.4, 2.4, 1, '#2a2420', OUT, 0.3);
  rr(c, 7.4, 16.4, 9.2, 9.8, 2, lg(c, 7.4, 0, 16.6, 0, [0, '#c8b288'], [1, tanD]), OUT, 0.4); rr(c, 7.4, 23.6, 9.2, 1.2, 0, '#3a3228'); // shirt, belt
  limb(8.6, 18, -a * 0.8, 5.6, 2.5, tan);
  rr(c, 9.8, 14.6, 4.4, 2.4, 0.8, '#b07e5e');
  c.beginPath(); c.moveTo(7.2, 9.4); c.bezierCurveTo(7.2, 4, 16.8, 4, 16.8, 9.4); c.bezierCurveTo(16.8, 13, 14.6, 15.6, 12, 15.6); c.bezierCurveTo(9.4, 15.6, 7.2, 13, 7.2, 9.4); c.closePath(); c.fillStyle = lg(c, 7, 4, 17, 15, [0, '#d8a07a'], [1, skin]); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.4; c.stroke();
  rr(c, 6.6, 4.4, 10.8, 3.6, 1.6, '#8e7a56', OUT, 0.35); rr(c, look ? 13 : 5, 7, 6.4, 1.2, 0.6, '#7a6848', OUT, 0.25); // a plain cap, its peak turned the way he looks
  el(c, look ? 13.6 : 10, 10.6, 0.5, 0.6, '#1a1410'); el(c, look ? 15.4 : 8.4, 10.6, 0.5, 0.6, '#1a1410');
}
export function makeRoadTrip(scene: Phaser.Scene) {
  tex(scene, 'rt_usmap', 320, 180, (c) => usMap(c));
  tex(scene, 'bg_prairie_far', 520, 180, (c) => prairieFar(c)); tex(scene, 'bg_prairie_mid', 760, 180, prairieMid);
  tex(scene, 'bg_mojave_far', 520, 180, (c) => mojaveFar(c)); tex(scene, 'bg_mojave_mid', 760, 180, mojaveMid);
  tex(scene, 'rt_gate', 320, 180, (c) => gateYard(c)); tex(scene, 'rt_gate_b', 320, 180, (c) => gateYard(c, 3)); tex(scene, 'rt_gate_f', 320, 180, (c) => gateYard(c, 12)); tex(scene, 'rt_street', 320, 180, (c) => kyStreet(c)); tex(scene, 'rt_cabin', 320, 180, (c) => cabin(c));
  // the rental car: a generic mid-size four-door saloon of the mid-2000s, silver, seen from its left (the driver's) side; he is at the wheel
  tex(scene, 'rentalcar', 40, 16, (c) => {
    el(c, 20, 15.2, 18, 0.9, 'rgba(0,0,0,.25)');
    c.beginPath(); c.moveTo(1.6, 11.6); c.lineTo(1.4, 8); c.quadraticCurveTo(2, 6.4, 6, 6.2); c.lineTo(11.6, 5.8); c.quadraticCurveTo(14, 1.6, 18, 1.4); c.lineTo(25.4, 1.4); c.quadraticCurveTo(28, 1.6, 31.4, 5.6); c.lineTo(36.2, 6.4); c.quadraticCurveTo(38.6, 7, 38.8, 9); c.lineTo(38.6, 11.6); c.closePath();
    c.fillStyle = lg(c, 0, 1, 0, 12, [0, '#eef1f5'], [0.45, '#c8ced8'], [0.55, '#aeb6c2'], [1, '#8a92a0']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.4; c.stroke();
    poly(c, [13, 6, 15.4, 2.6, 19.6, 2.4, 19.6, 6], 'rgba(40,56,80,.92)'); poly(c, [20.6, 2.4, 25, 2.4, 29.6, 6, 20.6, 6], 'rgba(40,56,80,.92)'); line(c, 14.6, 3.4, 18, 2.8, 'rgba(255,255,255,.4)', 0.3); line(c, 22, 2.8, 25.4, 3, 'rgba(255,255,255,.35)', 0.3); // the windows
    el(c, 24.2, 4.2, 1.9, 1.7, '#2a1c16'); for (let k = 0; k < 6; k++) el(c, 23 + (k % 3) * 1.2, 3 + Math.floor(k / 3) * 1.1, 0.7, 0.7, '#3a2a20'); // the driver: a mop of dark curls at the wheel
    line(c, 20.1, 2.2, 20.1, 11, 'rgba(40,46,60,.45)', 0.35); line(c, 12.4, 6.2, 12.6, 11, 'rgba(40,46,60,.35)', 0.3); line(c, 29.4, 6, 29.6, 11, 'rgba(40,46,60,.35)', 0.3); rr(c, 16.4, 7.4, 2.2, 0.5, 0.2, '#6a7282'); rr(c, 25.4, 7.4, 2.2, 0.5, 0.2, '#6a7282'); // doors and handles
    rr(c, 29.8, 5, 1.6, 1.2, 0.4, '#8a92a0', OUT, 0.25); // the mirror
    rr(c, 36.4, 7, 2.4, 1.6, 0.6, '#fff4cc', OUT, 0.25); rr(c, 1.4, 7, 1.8, 1.8, 0.4, '#c8202e', OUT, 0.25); rr(c, 0.8, 9.6, 3.6, 1.6, 0.6, '#5a606c'); rr(c, 35.6, 9.6, 3.8, 1.6, 0.6, '#5a606c'); // lamps and bumpers
    line(c, 3, 9.2, 37, 9.2, 'rgba(255,255,255,.35)', 0.3);
    for (const x of [8.6, 31]) { el(c, x, 12.6, 2.6, 2.6, '#16171d', OUT, 0.3); el(c, x, 12.6, 1.5, 1.5, '#b8c0cc'); el(c, x, 12.6, 0.5, 0.5, '#5a606c'); }
  });
  tex(scene, 'deer', 18, 16, (c) => { // a white-tailed deer, a doe, standing on the road
    for (const [x, d] of [[5, 0], [6.6, 0.3], [12.4, 0], [13.6, -0.3]]) line(c, x, 10, x + d, 15.6, '#6a4a30', 0.9);
    el(c, 9.4, 8.6, 5.6, 3, lg(c, 0, 5.6, 0, 11.6, [0, '#a8784c'], [1, '#7a5434']), OUT, 0.35); el(c, 9.4, 10.6, 4, 1, 'rgba(240,232,220,.7)');
    poly(c, [3.6, 7.4, 2.4, 5.6, 3.2, 8.6], '#f4f2ea', OUT, 0.25); line(c, 13.4, 7.6, 15, 3.6, '#8a5e3a', 1.6); el(c, 15.8, 3.2, 1.8, 1.2, '#9a6a42', OUT, 0.3); el(c, 17.2, 3.6, 0.5, 0.4, '#1a1410'); poly(c, [14.8, 2.6, 14.2, 0.6, 15.6, 2.2], '#8a5e3a', OUT, 0.2); el(c, 15.8, 3, 0.3, 0.3, '#1a1410');
  });
  tex(scene, 'tortoise', 12, 7, (c) => { // a desert tortoise
    el(c, 10.2, 5, 1.4, 1, '#7a6a4a', OUT, 0.25); for (const x of [3.4, 8]) rr(c, x - 0.8, 4.4, 1.6, 2.4, 0.6, '#7a6a4a', OUT, 0.25);
    c.beginPath(); c.moveTo(1.6, 5.4); c.quadraticCurveTo(5.4, -0.6, 9.4, 5.4); c.closePath(); c.fillStyle = lg(c, 0, 1, 0, 5.4, [0, '#a08250'], [1, '#6a5232']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.3; c.stroke();
    for (const [x, y] of [[4, 3.4], [6.6, 3.2], [5.4, 1.8]]) el(c, x, y, 1, 0.8, undefined, 'rgba(50,36,20,.6)', 0.2);
  });
  tex(scene, 'milepost', 5, 14, (c) => { line(c, 2.5, 14, 2.5, 4, '#9aa0aa', 0.6); rr(c, 0.4, 0.4, 4.2, 5, 0.5, '#1f7a44', '#f4f4f0', 0.35); rr(c, 1.2, 1.4, 2.6, 0.5, 0.2, '#f4f4f0'); rr(c, 1.2, 2.6, 2.6, 1.6, 0.2, '#f4f4f0'); });
  tex(scene, 'rt_exit', 34, 30, (c) => { // a big green sign at the end of each leg: an arrow and EXIT (generic)
    for (const x of [6, 28]) line(c, x, 30, x, 12, '#8a909a', 1);
    rr(c, 1, 1, 32, 14, 1.2, '#1f6e40', '#f4f4f0', 0.5); text(c, 'EXIT', 13, 8.2, 5.2, '#f4f4f0', 700); poly(c, [22, 5, 28, 8, 22, 11], '#f4f4f0'); rr(c, 19, 7.2, 4, 1.6, 0, '#f4f4f0');
  });
  tex(scene, 'rt_icesign', 12, 20, (c) => { // a yellow diamond warning of ice, and a plate with the speed to cross it at
    line(c, 6, 20, 6, 10, '#8a909a', 0.7); poly(c, [6, 0.6, 11.2, 5.6, 6, 10.6, 0.8, 5.6], '#f2c418', OUT, 0.4);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI; line(c, 6 - Math.cos(a) * 2.4, 5.6 - Math.sin(a) * 2.4, 6 + Math.cos(a) * 2.4, 5.6 + Math.sin(a) * 2.4, '#16171d', 0.5); } // a snowflake
    rr(c, 2.4, 11.6, 7.2, 4.4, 0.4, '#f4f4f0', OUT, 0.3); text(c, '35', 6, 13.4, 2.8, '#16171d', 700); text(c, 'MPH', 6, 15.3, 1.3, '#16171d', 700);
  });
  tex(scene, 'airmail', 16, 12, (c) => { // an airmail envelope: the years of correspondence
    c.fillStyle = rg(c, 8, 6, 1, 8, [0, 'rgba(255,240,180,.55)'], [1, 'rgba(255,240,180,0)']); c.fillRect(0, 0, 16, 12);
    rr(c, 2, 2.4, 12, 7.6, 0.4, '#f8f6ee', OUT, 0.35); c.save(); c.beginPath(); c.roundRect(2, 2.4, 12, 7.6, 0.4); c.clip(); for (let x = -2; x < 16; x += 2) { const col = (x / 2) % 2 ? '#c8202e' : '#2350c8'; poly(c, [x, 2.4, x + 1, 2.4, x + 2, 3.4, x + 1, 3.4], col); poly(c, [x, 9, x + 1, 9, x + 2, 10, x + 1, 10], col); } c.restore();
    line(c, 2.2, 3.4, 8, 6.8, 'rgba(120,110,90,.6)', 0.3); line(c, 13.8, 3.4, 8, 6.8, 'rgba(120,110,90,.6)', 0.3); rr(c, 11, 3.8, 2, 2.2, 0.2, '#3a8a4c');
  });
  tex(scene, 'rt_carpin', 14, 9, (c) => { rr(c, 1, 2.2, 12, 4.6, 1.6, '#e8ecf2', OUT, 0.4); poly(c, [3.6, 2.4, 5, 0.6, 9, 0.6, 10.6, 2.4], '#c8ced8', OUT, 0.3); for (const x of [3.6, 10.4]) el(c, x, 7, 1.4, 1.4, '#16171d'); rr(c, 11.6, 3.4, 1.2, 1, 0.3, '#fff4cc'); });
  tex(scene, 'rt_pin', 10, 10, (c) => { el(c, 5, 5, 3.4, 3.4, '#ffffff', OUT, 0.5); el(c, 5, 5, 1.6, 1.6, '#d8452e'); });
  tex(scene, 'rt_plane', 14, 8, (c) => { poly(c, [1, 4, 12, 3.4, 13.6, 4, 12, 4.6], '#f4f6fa', OUT, 0.3); poly(c, [6, 4, 4, 0.4, 5.4, 0.4, 8.6, 4], '#dfe4ec', OUT, 0.3); poly(c, [6, 4, 4, 7.6, 5.4, 7.6, 8.6, 4], '#dfe4ec', OUT, 0.3); poly(c, [1.4, 4, 0.6, 2, 1.8, 2, 3, 4], '#dfe4ec', OUT, 0.25); });
  for (let i = 0; i < 4; i++) tex(scene, 'rt_guard' + i, 24, 34, (c) => guard(c, [0.9, 0.3, -0.9, -0.3][i]));
  tex(scene, 'rt_guard_look', 24, 34, (c) => guard(c, 0.1, 1));
  // the things in plain sight behind the fence, generic, everyday and the game's own
  tex(scene, 'rt_spot_tanks', 34, 12, (c) => { for (let k = 0; k < 3; k++) { const y = 2 + k * 0; rr(c, 1 + k * 11, y + 3, 10, 6, 3, lg(c, 0, y + 3, 0, y + 9, [0, '#ffffff'], [1, '#b8bec8']), OUT, 0.3); line(c, 3 + k * 11, y + 9, 3 + k * 11, 11.6, '#6a7080', 0.5); line(c, 9 + k * 11, y + 9, 9 + k * 11, 11.6, '#6a7080', 0.5); } line(c, 1, 5, 33, 5, 'rgba(110,116,130,.6)', 0.3); });
  tex(scene, 'rt_spot_dish', 18, 22, (c) => { line(c, 9, 22, 9, 12, '#8a909a', 1.4); rr(c, 5, 19, 8, 3, 0.4, '#a8aeb8', OUT, 0.3); c.save(); c.translate(9, 9); c.rotate(-0.6); el(c, 0, 0, 8, 3, lg(c, -8, 0, 8, 0, [0, '#f4f6fa'], [1, '#b8bec8']), OUT, 0.35); line(c, 0, 0, 0, -6, '#6a7080', 0.4); c.restore(); });
  tex(scene, 'rt_spot_motor', 46, 10, (c) => { rr(c, 2, 6, 42, 1.6, 0.3, '#3a3e48', OUT, 0.3); for (const x of [8, 12, 36, 40]) el(c, x, 8.4, 1.4, 1.4, '#16171d'); rr(c, 5, 0.8, 36, 5.4, 2.7, lg(c, 0, 0.8, 0, 6.2, [0, '#ffffff'], [0.5, '#e2e6ec'], [1, '#aab0ba']), OUT, 0.35); for (const x of [14, 32]) rr(c, x, 0.4, 1.2, 6.2, 0.3, '#8a909a'); line(c, 6, 2.4, 40, 2.4, 'rgba(255,255,255,.7)', 0.3); }); // a plain tank on a trailer: water or fuel, nothing to read on it
  tex(scene, 'rt_spot_tarp', 30, 14, (c) => { c.beginPath(); c.moveTo(1, 13); c.quadraticCurveTo(2, 4, 12, 3); c.lineTo(29, 3.6); c.lineTo(29, 13); c.closePath(); c.fillStyle = lg(c, 0, 3, 0, 13, [0, '#6a7a5a'], [1, '#4a5640']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke(); for (const x of [8, 16, 24]) line(c, x, 3.6, x - 1, 13, 'rgba(20,26,16,.4)', 0.3); });
  tex(scene, 'rt_spot_stand', 16, 34, (c) => { for (const [a, b] of [[3, 5.4], [13, 10.6]]) line(c, a, 34, b, 14, '#7a7e88', 0.8); for (let y = 18; y < 34; y += 5) line(c, 3.4, y, 12.6, y, '#7a7e88', 0.35); line(c, 8, 34, 8, 14, '#7a7e88', 0.5); rr(c, 2, 4, 12, 10, 4, lg(c, 2, 0, 14, 0, [0, '#e8eaee'], [1, '#a8aeb8']), OUT, 0.35); poly(c, [3, 4.6, 8, 0.6, 13, 4.6], '#9aa0aa', OUT, 0.3); line(c, 2.4, 11, 13.6, 11, 'rgba(90,96,106,.5)', 0.3); }); // a water tower
  tex(scene, 'rt_look', 20, 20, (c) => { el(c, 10, 10, 8.4, 8.4, undefined, '#ffffff', 0.7); el(c, 10, 10, 8.4, 8.4, undefined, 'rgba(0,0,0,.35)', 1.8); for (const a of [0, 1, 2, 3]) { const x = 10 + Math.cos((a * Math.PI) / 2) * 8.4, y = 10 + Math.sin((a * Math.PI) / 2) * 8.4; line(c, x, y, 10 + Math.cos((a * Math.PI) / 2) * 5.6, 10 + Math.sin((a * Math.PI) / 2) * 5.6, '#ffffff', 0.6); } });
  tex(scene, 'rt_kysil', 12, 30, (c) => { // whoever opens the door: a silhouette against the light, no likeness
    el(c, 6, 5, 3, 3.4, '#14161e'); rr(c, 1.6, 8.6, 8.8, 13, 2.4, '#14161e'); rr(c, 2.4, 20, 3.2, 9.6, 1, '#14161e'); rr(c, 6.4, 20, 3.2, 9.6, 1, '#14161e');
  });
  tex(scene, 'rt_door', 10, 20, (c) => { c.fillStyle = lg(c, 0, 0, 0, 20, [0, '#ffe2a8'], [1, '#f0b870']); c.fillRect(0.6, 0.6, 8.8, 19.4); });
  tex(scene, 'rt_glow', 16, 16, (c) => { c.fillStyle = rg(c, 8, 8, 0, 8, [0, 'rgba(255,220,160,.9)'], [0.5, 'rgba(255,200,130,.3)'], [1, 'rgba(255,200,130,0)']); c.fillRect(0, 0, 16, 16); });
}
