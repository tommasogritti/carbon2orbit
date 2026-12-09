// The `resonance` mechanic's pictures in 2D (SD and HD), drawn with the canvas helpers from the level's reference sheet
// (docs/research/quiet-the-hull.md): the yard's build shed and the aft half of a bare aluminium hull, cut away along its
// centre line; the turn, a corridor at Industrial Research with its noticeboard; and the lab bench of act two. All three
// are 320 × 180 units, the scene's screen. The cut-away's metres map to the screen by `CUT` (x from the transom, y up from
// the keel), the same mapping the 3D set (gfx3d/hull.ts) is laid out on, so the HUD's labels and hit boxes fit both.
//
// Nothing here names the yacht, her owner or the yard: no source does (the research notes, Q5). No mast is drawn, which is
// true of a motor yacht and of a sailing yacht before her rig is stepped.
import { C2, line, poly, lg, rg, el, rr, rng, text } from '../art';
import type { HullSpec } from './model';

/** Metres in the cut-away to screen units: x from the transom, y up from the keel. */
export const CUT = { x0: 8, y0: 101, k: 10.6 };
export const sx = (X: number) => CUT.x0 + X * CUT.k;
export const sy = (Y: number) => CUT.y0 - Y * CUT.k;
/** The hull's outline (metres): the keel and bottom from the bow end of the cut to the transom, then the deck back. */
export const HULL_BOTTOM: [number, number][] = [[18, 0], [7, 0], [5.5, 0.12], [4.2, 0.45], [3, 0.95], [1.6, 1.45], [0.3, 1.75]];
export const DECK = (X: number) => 4.4 + 0.018 * X;
export const ROOMS = { laz: [0.4, 4.6], er: [4.6, 10.6], bh: [10.6, 10.95], cabin: [10.95, 17.7] };
export const FLOOR = 1.0;

const steel = '#8f989f', alu = '#b9c1c6', aluD = '#7f888e', aluL = '#d9dfe2';

/** The shed and the hull, act one. `hd`: a finer grain and the lamps' pools of light. */
export function shedBg(c: C2, _sp: HullSpec, hd: boolean) {
  const r = rng(17);
  // the shed: a tall steel-framed hall, sheet cladding, the roller door open at the far end onto a grey day over the port
  c.fillStyle = lg(c, 0, 0, 0, 180, [0, '#2a2f36'], [0.55, '#3a4047'], [1, '#30343a']); c.fillRect(0, 0, 320, 180);
  for (let x = -4; x < 320; x += 9) { c.fillStyle = (x / 9) % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)'; c.fillRect(x, 0, 4.5, 132); } // cladding ribs
  // the door: a wide bright opening on the right, a grey sea beyond, cloud (a port, but none in particular)
  rr(c, 214, 18, 100, 92, 0, lg(c, 0, 18, 0, 110, [0, '#aeb9c2'], [0.55, '#c8d0d4'], [0.62, '#7f8c93'], [1, '#5a6066']));
  poly(c, [214, 72, 250, 69, 282, 71, 314, 68, 314, 78, 214, 78], '#6c7a82');                                  // the sea
  for (let i = 0; i < 5; i++) el(c, 226 + i * 20 + r() * 8, 30 + r() * 14, 16 + r() * 10, 4 + r() * 3, 'rgba(240,244,246,0.35)');
  for (let x = 214; x < 314; x += 2.6) line(c, x, 18, x, 22, 'rgba(40,44,48,0.8)', 0.5);                       // the roller door rolled up at the head
  rr(c, 212, 16, 104, 4, 0.5, '#4b5157');
  // the clerestory: a band of windows high along the wall, the day through it (the door is under the HUD's plot); well clear
  // of the superstructure's rail (y ≈ 30), so it reads as the shed's wall, not a deckhouse
  c.fillStyle = lg(c, 0, 13, 0, 23, [0, '#b4bfc7'], [1, '#9ba7b1']); c.fillRect(0, 13, 205, 10);
  for (let x = 0; x <= 205; x += 23) rr(c, x - 0.8, 13, 1.6, 10, 0, '#3e444a');
  line(c, 0, 13, 205, 13, '#3e444a', 0.8); line(c, 0, 23, 205, 23, '#3e444a', 0.8); line(c, 0, 18, 205, 18, 'rgba(62,68,74,0.6)', 0.4);
  // roof trusses and the crane rail
  c.strokeStyle = '#555c63'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 11); c.lineTo(320, 11); c.stroke();
  for (let x = 0; x < 320; x += 32) { line(c, x, 2, x + 16, 11, '#4a5056', 0.7); line(c, x + 32, 2, x + 16, 11, '#4a5056', 0.7); }
  line(c, 0, 2, 320, 2, '#4a5056', 1);
  // work lamps hung from the trusses
  for (const x of [40, 110, 180]) { line(c, x, 11, x, 15, '#33373b', 0.5); poly(c, [x - 4, 18, x + 4, 18, x + 2.6, 15, x - 2.6, 15], '#2b2e31'); el(c, x, 18.2, 3.4, 0.9, '#fff1c8'); }   // (their pools of light: `poolsArt`, added over the hull in HD)
  // the floor: concrete, stained, with the cradle's shadow
  c.fillStyle = lg(c, 0, 124, 0, 180, [0, '#4a4b4c'], [1, '#323334']); c.fillRect(0, 124, 320, 56);
  for (let i = 0; i < 40; i++) el(c, r() * 320, 128 + r() * 50, 4 + r() * 12, 0.6 + r(), 'rgba(0,0,0,0.12)');
  // the hull outside the cut: the far side's silhouette under the bottom, on cradles
  for (const X of [2.5, 7.5, 12.5, 17]) { const x = sx(X); poly(c, [x - 7, 126, x + 7, 126, x + 4, sy(-0.1), x - 4, sy(-0.1)], '#5a4632'); rr(c, x - 8, 124, 16, 3, 0.4, '#3f3328'); }
  // staging along the hull
  for (const X of [1, 6, 11, 16]) line(c, sx(X), sy(DECK(X)) - 4, sx(X), 124, '#7b5a2a', 0.8);
  line(c, sx(0), sy(DECK(0)) - 4, sx(18), sy(DECK(18)) - 4, '#7b5a2a', 0.8);

  // ---- the hull, cut away along its centre line: inside it the far side's plating, frames and stringers
  const bottom = HULL_BOTTOM.map(([X, Y]) => [sx(X), sy(Y)]).flat();
  const inside = [...bottom, sx(0.15), sy(DECK(0.15)), sx(18), sy(DECK(18))];
  poly(c, inside, lg(c, 0, sy(4.6), 0, sy(0), [0, '#a9b2b8'], [0.5, '#98a1a7'], [1, '#7c858b']));                 // the far side's shell plate, seen from inside
  c.save(); c.beginPath(); for (let i = 0; i < inside.length; i += 2) (i ? c.lineTo : c.moveTo).call(c, inside[i], inside[i + 1]); c.closePath(); c.clip();
  // a patchwork of plates, each its own grey (a touch lighter, darker, warmer or bluer), as unpainted hulls in build show (R1a, R1b)
  { const rp = rng(41); for (let X = -1.6; X < 18; X += 3.1) for (let Y = -0.4; Y < 4.6; Y += 1.2) { const v = rp(), tint = rp();
    c.fillStyle = v > 0.5 ? `rgba(255,255,255,${((v - 0.5) * 0.16).toFixed(3)})` : `rgba(20,26,30,${((0.5 - v) * 0.16).toFixed(3)})`; c.fillRect(sx(X), sy(Y + 1.2), sx(X + 3.1) - sx(X), sy(Y) - sy(Y + 1.2));
    if (tint > 0.75) { c.fillStyle = tint > 0.88 ? 'rgba(200,170,120,0.05)' : 'rgba(120,150,200,0.05)'; c.fillRect(sx(X), sy(Y + 1.2), sx(X + 3.1) - sx(X), sy(Y) - sy(Y + 1.2)); } } }
  // the welds between plates: a dark bead with a bright ground band either side
  for (let Y = 0.8; Y < 4.4; Y += 1.2) { line(c, 0, sy(Y) - 0.45, 320, sy(Y) - 0.45, 'rgba(235,240,244,0.3)', 0.4); line(c, 0, sy(Y) + 0.45, 320, sy(Y) + 0.45, 'rgba(235,240,244,0.3)', 0.4); line(c, 0, sy(Y), 320, sy(Y), 'rgba(70,78,84,0.7)', 0.35); }
  for (let X = 1.5; X < 18; X += 3.1) { line(c, sx(X) - 0.45, sy(0), sx(X) - 0.45, sy(4.6), 'rgba(235,240,244,0.28)', 0.4); line(c, sx(X) + 0.45, sy(0), sx(X) + 0.45, sy(4.6), 'rgba(235,240,244,0.28)', 0.4); line(c, sx(X), sy(0), sx(X), sy(4.6), 'rgba(70,78,84,0.6)', 0.35); }
  // the frames show through: the plate dishes between them, a faint shade either side of each
  for (let X = 0.25; X < 18; X += 0.5) { c.fillStyle = lg(c, sx(X) - 2.6, 0, sx(X) + 2.6, 0, [0, 'rgba(255,255,255,0)'], [0.5, 'rgba(40,46,50,0.06)'], [1, 'rgba(255,255,255,0)']); c.fillRect(sx(X) - 2.6, sy(4.6), 5.2, sy(0) - sy(4.6)); }
  for (let i = 0; i < (hd ? 260 : 120); i++) { const x = sx(r() * 18), y = sy(r() * 4.4); c.strokeStyle = `rgba(230,236,240,${0.05 + r() * 0.08})`; c.lineWidth = 0.25; c.beginPath(); c.arc(x, y, 0.6 + r() * 1.4, r() * 6, r() * 6 + 2); c.stroke(); }
  // stringers (longitudinal) and frames (transverse, every half metre, with lightening holes)
  for (const Y of [1.6, 2.5, 3.4]) { rr(c, 0, sy(Y) - 0.7, 320, 1.4, 0, aluD); line(c, 0, sy(Y) - 0.7, 320, sy(Y) - 0.7, aluL, 0.25); }
  for (let X = 0.5; X < 18; X += 0.5) { const x = sx(X), deep = Math.abs(X % 2.5) < 0.01; rr(c, x - (deep ? 1.1 : 0.6), sy(DECK(X)), deep ? 2.2 : 1.2, sy(0) - sy(DECK(X)), 0, deep ? '#8c959b' : '#9aa3a9'); line(c, x - 0.6, sy(DECK(X)), x - 0.6, sy(0), aluL, 0.2);
    for (const Y of [2.05, 2.95]) el(c, x, sy(Y), deep ? 0.6 : 0.35, 0.8, '#6f787e'); }
  // floors across the bottom (deep plates on every frame, with limber holes)
  for (let X = 4.5; X < 18; X += 0.5) { rr(c, sx(X) - 0.6, sy(0.9), 1.2, sy(0.02) - sy(0.9), 0, '#868f95'); el(c, sx(X), sy(0.12), 0.5, 0.4, '#565e63'); }
  c.restore();
  // the edge of the cut: the near side's plating, sawn off, and the deck in section
  c.strokeStyle = aluL; c.lineWidth = 1.1; c.beginPath(); for (let i = 0; i < bottom.length; i += 2) (i ? c.lineTo : c.moveTo).call(c, bottom[i], bottom[i + 1]); c.stroke();
  c.strokeStyle = '#5d666c'; c.lineWidth = 0.4; c.stroke();
  rr(c, sx(0.15), sy(DECK(0)) - 0.6, sx(18) - sx(0.15), 1.6, 0, aluL); line(c, sx(0.15), sy(DECK(0)) + 1, sx(18), sy(DECK(18)) + 1, '#6c757b', 0.4);
  line(c, sx(0.3), sy(1.75), sx(0.15), sy(DECK(0)), aluL, 1.1);                                                    // the transom
  // the superstructure over the cabin, only begun: frames standing up from the deck
  for (let X = 6; X <= 18; X += 1.5) line(c, sx(X), sy(DECK(X)), sx(X - 0.15), sy(DECK(X) + 2.0), alu, 0.8);
  line(c, sx(6), sy(DECK(6) + 2.0), sx(18), sy(DECK(18) + 2.0), alu, 0.8);
  // the shaft and the rudder, under the stern (the propeller turns: the scene draws it)
  line(c, sx(7.2), sy(1.2), sx(3.3), sy(-0.15), steel, 1);
  poly(c, [sx(1.9), sy(1.4), sx(2.4), sy(1.2), sx(2.3), sy(-0.6), sx(1.7), sy(-0.5)], '#99a2a8', '#6d767c');
  // the engine room: floor plates, the main engine on its bearers, the gearbox, the generator set behind it, exhaust
  rr(c, sx(4.6), sy(FLOOR) - 0.8, sx(10.6) - sx(4.6), 1.2, 0, '#5d6469'); for (let X = 4.9; X < 10.6; X += 0.6) line(c, sx(X), sy(FLOOR) - 0.8, sx(X), sy(FLOOR) + 0.4, '#454b50', 0.25);
  rr(c, sx(8.9), sy(2.25), sx(9.95) - sx(8.9), sy(FLOOR) - sy(2.25), 0.6, '#86ad97', '#4f6b5c', 0.4);              // the generator set: an old pale-green engine
  rr(c, sx(9.95), sy(2.05), sx(10.45) - sx(9.95), sy(FLOOR) - sy(2.05) - 0.4, 2.4, '#7aa08b', '#4f6b5c', 0.4); for (let i = 1; i < 4; i++) line(c, sx(9.95) + i * 1.3, sy(2.05) + 1.4, sx(9.95) + i * 1.3, sy(FLOOR) - 1.8, 'rgba(40,60,50,0.5)', 0.3);   // its alternator, ribbed
  el(c, sx(9.2), sy(2.25) - 0.9, 2.2, 1.1, '#3a6fb0', '#22446e', 0.3);                                               // its round air filter
  rr(c, sx(9.0), sy(2.1), 5, 4, 0.4, '#d8d2c0'); text(c, 'GEN', sx(9.0) + 2.5, sy(2.1) + 2.2, 2, '#333', 700);
  // (the main engine and its gearbox: `engineArt`, a layer of its own, so it can shake)
  line(c, sx(8.8), sy(3.0), sx(8.8), sy(DECK(8.8)), '#aeb3b8', 2.4); for (let Y = 3.15; Y < DECK(8.8); Y += 0.17) line(c, sx(8.8) - 1.2, sy(Y), sx(8.8) + 1.2, sy(Y), 'rgba(70,76,82,0.6)', 0.3); // the exhaust in quilted grey lagging
  // the watertight bulkhead with its door, and the owner's cabin, bare, its sole laid
  rr(c, sx(10.6), sy(DECK(10.6)), sx(10.95) - sx(10.6), sy(0.15) - sy(DECK(10.6)), 0, '#a3acb2', '#6d767c', 0.4);
  rr(c, sx(10.62), sy(2.6), sx(10.93) - sx(10.62), sy(FLOOR) - sy(2.6), 0.5, '#7c858b');
  rr(c, sx(10.95), sy(FLOOR) - 0.9, sx(17.7) - sx(10.95), 1.4, 0, '#a99a80'); for (let X = 11.3; X < 17.7; X += 0.6) line(c, sx(X), sy(FLOOR) - 0.9, sx(X), sy(FLOOR) + 0.5, '#8a7c64', 0.25); // the sole, plywood
  rr(c, sx(10.95), sy(4.12), sx(17.7) - sx(10.95), 1.1, 0, '#9aa3a9');                                                // deckhead beams
  // the lazarette: steering gear over the rudder stock
  rr(c, sx(1.5), sy(2.1), 7, 5, 0.5, '#6a7177'); line(c, sx(2.1), sy(1.45), sx(2.1), sy(1.9), '#4f565b', 0.8);
  // chalk on the plate: the rooms
  text(c, 'LAZARETTE (STERN STORE)', sx(2.3), sy(3.8), 2.6, 'rgba(250,250,240,0.75)', 700); text(c, 'ENGINE ROOM', sx(7.6), sy(3.8), 2.6, 'rgba(250,250,240,0.75)', 700); text(c, "OWNER'S CABIN", sx(14.3), sy(3.5), 2.6, 'rgba(250,250,240,0.75)', 700);
  text(c, 'FR 21', sx(10.4), sy(4.0), 1.8, 'rgba(250,250,240,0.6)', 600);
  // a portable lamp on a stand inside, and its pool of light
  line(c, sx(13.2), sy(FLOOR), sx(13.2), sy(2.7), '#2b2e31', 0.5); rr(c, sx(13.2) - 2, sy(2.95), 4, 2.6, 0.4, '#e0b040'); el(c, sx(13.2), sy(2.95) + 1.3, 1.4, 0.9, '#fff4d0');
  void hd;
  // the rest of the boat, forward of the cut: a darker suggestion, its edge faded, then the shed
  c.fillStyle = lg(c, sx(17.7), 0, sx(17.7) + 8, 0, [0, 'rgba(20,24,28,0)'], [1, 'rgba(20,24,28,0.35)']); c.fillRect(sx(17.7), sy(DECK(18)) - 22, 320, 70);
}

/** Where the engine layer sits on the screen (units): the main engine and its gearbox. */
export const ENGINE_BOX = { x: 60, y: 66, w: 46, h: 26 };
/** The main engine on its bearers and its gearbox, in screen units (the scene shifts the layer to shake it). */
export function engineArt(c: C2) {
  rr(c, sx(5.9), sy(2.75), sx(9.0) - sx(5.9), sy(FLOOR) - sy(2.75), 1.2, '#c9c2b0', '#7d776a', 0.5);              // the main engine
  rr(c, sx(6.2), sy(3.05), sx(8.6) - sx(6.2), 4, 1, '#bdb5a1', '#7d776a', 0.4);                                     // its rocker covers
  for (let X = 6.4; X < 8.6; X += 0.38) el(c, sx(X), sy(2.2), 0.9, 0.9, '#8f887a');
  rr(c, sx(5.1), sy(2.1), sx(5.9) - sx(5.1), sy(FLOOR) - sy(2.1), 0.6, '#8a8f93', '#5f6468', 0.4);                // the gearbox
}
/** HD: the lamps' pools of light, added over the hull (a layer drawn with ADD). */
export function poolsArt(c: C2) {
  // each cone a soft wedge: row by row, brightest down its middle (alpha 0.10) and nothing at its sides, fading with the drop
  for (const x of [40, 110, 180]) for (let y = 19; y < 122; y += 0.5) {
    const half = 3 + (y - 19) * 0.29, k = 1 - (y - 19) / 103, a = 0.1 * k * (0.6 + 0.4 * Math.min(1, (y - 19) / 6));
    c.fillStyle = lg(c, x - half, 0, x + half, 0, [0, 'rgba(255,226,170,0)'], [0.5, `rgba(255,226,170,${a.toFixed(3)})`], [1, 'rgba(255,226,170,0)']); c.fillRect(x - half, y, half * 2, 0.5);
  }
  c.fillStyle = rg(c, sx(13.2), sy(2.8), 0, 30, [0, 'rgba(255,236,190,0.3)'], [1, 'rgba(255,236,190,0)']); c.fillRect(sx(13.2) - 30, sy(2.8) - 30, 60, 60);
}
/** HD: the hull's and the cradles' shadow on the shed floor (a layer drawn with MULTIPLY: white leaves the picture as it is). */
export function shadeArt(c: C2) {
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, 320, 180);
  // one soft ellipse under the keel (multiplied: 0.35 darker at its middle), and one under each cradle's foot
  c.save(); c.translate((sx(0) + sx(18)) / 2, 127); c.scale(1, 10 / 185); c.fillStyle = rg(c, 0, 0, 0, 92.5, [0, 'rgb(166,166,170)'], [0.6, 'rgb(205,205,208)'], [1, 'rgb(255,255,255)']); c.fillRect(-92.5, -92.5, 185, 185); c.restore();
  for (const X of [2.5, 7.5, 12.5, 17]) { c.save(); c.translate(sx(X), 127); c.scale(1, 0.2); c.fillStyle = rg(c, 0, 0, 0, 12, [0, 'rgba(60,60,64,0.8)'], [1, 'rgba(255,255,255,0)']); c.fillRect(-12, -12, 24, 24); c.restore(); }
}

/** A corridor at Industrial Research, the turn: a noticeboard with a vacancy pinned on it, the visitors' trolley with the analyser. */
export function turnBg(c: C2) {
  const r = rng(5);
  c.fillStyle = lg(c, 0, 0, 0, 180, [0, '#c8cbbf'], [0.7, '#b6baae'], [1, '#8d8f86']); c.fillRect(0, 0, 320, 180);
  c.fillStyle = '#6d6f6a'; c.fillRect(0, 132, 320, 48); for (let x = 0; x < 320; x += 16) line(c, x, 132, x - 30, 180, 'rgba(0,0,0,0.12)', 0.4); // vinyl floor
  rr(c, 0, 126, 320, 6, 0, '#7a7c74');                                                                                         // skirting
  for (const x of [60, 160, 260]) { rr(c, x - 18, 3, 36, 3, 0.5, '#e8eadf'); c.fillStyle = rg(c, x, 6, 0, 40, [0, 'rgba(255,255,240,0.35)'], [1, 'rgba(255,255,240,0)']); c.fillRect(x - 40, 6, 80, 40); } // tubes
  // a door to a lab, with a wired-glass light
  rr(c, 18, 40, 44, 92, 0.5, '#9a7f5c', '#6c573d', 0.6); rr(c, 26, 50, 28, 26, 0.5, '#2c3a44'); for (let i = 0; i < 6; i++) { line(c, 26 + i * 5.6, 50, 26 + i * 5.6, 76, 'rgba(200,210,220,0.3)', 0.25); line(c, 26, 50 + i * 5.2, 54, 50 + i * 5.2, 'rgba(200,210,220,0.3)', 0.25); }
  el(c, 56, 92, 1.6, 1.6, '#c8b070');
  // the sign: plain lettering, no logo
  rr(c, 78, 26, 92, 12, 1, '#29404f'); text(c, 'INDUSTRIAL RESEARCH', 124, 32.4, 5.2, '#f2f0e6', 700);
  // the noticeboard: cork, papers, one of them a vacancy
  rr(c, 176, 34, 120, 78, 1, '#b4874f', '#6f5230', 1.2);
  for (let i = 0; i < 70; i++) el(c, 178 + r() * 116, 36 + r() * 74, 0.5, 0.4, 'rgba(90,60,30,0.4)');
  const paper = (x: number, y: number, w: number, h: number, rot: number, col: string) => { c.save(); c.translate(x, y); c.rotate(rot); rr(c, -w / 2, -h / 2, w, h, 0, col); for (let k = -h / 2 + 4; k < h / 2 - 2; k += 2.6) line(c, -w / 2 + 3, k, w / 2 - 3 - (k * 7) % 6, k, 'rgba(60,60,60,0.45)', 0.4); el(c, 0, -h / 2 + 1.5, 0.9, 0.9, '#d33'); c.restore(); };
  paper(196, 56, 26, 34, -0.05, '#f4f1e6'); paper(270, 54, 28, 22, 0.06, '#e9edf2'); paper(268, 88, 24, 30, -0.03, '#f6efd4'); paper(200, 94, 22, 18, 0.08, '#f1e3e3');
  // the vacancy, in front: its heading is the only legible line
  c.save(); c.translate(234, 74); c.rotate(0.02); rr(c, -19, -26, 38, 52, 0, '#fbfaf4', '#b9b6aa', 0.3); text(c, 'VACANCY', 0, -19, 4.6, '#20262c', 800);
  for (let k = -12; k < 22; k += 2.8) line(c, -15, k, 15 - (Math.abs(k * 13) % 9), k, 'rgba(40,40,40,0.5)', 0.45); el(c, 0, -24.5, 1.1, 1.1, '#2a6fd6'); c.restore();
  // the trolley he brought: the analyser on it, the accelerometer's cable coiled
  rr(c, 96, 96, 50, 4, 0.8, '#c99b62', '#8a6638', 0.4); rr(c, 98, 100, 46, 20, 0.5, '#e8e6de', '#a9a79e', 0.4); rr(c, 101, 104, 40, 2.2, 0.4, '#2a2c30'); rr(c, 101, 112, 40, 2.2, 0.4, '#2a2c30');   // beech top, white drawers
  line(c, 99, 120, 99, 128, '#cfcdc4', 1.2); line(c, 143, 120, 143, 128, '#cfcdc4', 1.2); el(c, 99, 129, 2, 2, '#222'); el(c, 143, 129, 2, 2, '#222');
  analyserArt(c, 100, 79, 42, 17);
  c.strokeStyle = '#151515'; c.lineWidth = 0.6; c.beginPath(); for (let a = 0; a < 18; a += 0.3) c.lineTo(122 + Math.cos(a) * (4 + a * 0.15), 99 + Math.sin(a) * 1.4); c.stroke();
}

/** The lab bench at Industrial Research, act two, in the evening: the plate in its frame over a shaker, the analyser, the amplifier. `drawPanel` adds the plate itself each frame (the scene's). */
export function benchBg(c: C2, hd: boolean) {
  const r = rng(23);
  c.fillStyle = lg(c, 0, 0, 0, 180, [0, '#3c4440'], [0.6, '#4a524c'], [1, '#2e3330']); c.fillRect(0, 0, 320, 180);
  // louvred windows on the back wall, dark blue evening outside, Auckland's lights
  for (const x of [20, 200]) { rr(c, x, 14, 90, 48, 0.5, lg(c, 0, 14, 0, 62, [0, '#16243a'], [1, '#2c3c56']), '#7e8580', 1.2);
    for (let i = 0; i < 24; i++) el(c, x + 4 + r() * 82, 46 + r() * 14, 0.4, 0.4, r() > 0.5 ? '#ffd59a' : '#cfe0ff');
    for (let y = 18; y < 62; y += 5) line(c, x + 1, y, x + 89, y + 1.2, 'rgba(180,190,200,0.35)', 0.4); }
  for (const x of [60, 160, 260]) { rr(c, x - 22, 2, 44, 3, 0.5, '#e9ecdf'); if (hd) { c.fillStyle = rg(c, x, 5, 0, 70, [0, 'rgba(240,250,235,0.18)'], [1, 'rgba(240,250,235,0)']); c.fillRect(x - 70, 5, 140, 80); } }
  // a whiteboard between the windows: a sketch of a plate's mode shapes, and of a magnet over a superconductor
  rr(c, 116, 14, 78, 44, 1, '#eef0ea', '#9aa09a', 0.8);
  c.strokeStyle = '#2c55a8'; c.lineWidth = 0.5; c.beginPath(); for (let x = 0; x <= 30; x++) c.lineTo(122 + x, 30 - Math.sin((x / 30) * Math.PI) * 8); c.stroke();
  c.beginPath(); for (let x = 0; x <= 30; x++) c.lineTo(122 + x, 44 - Math.sin((x / 30) * Math.PI * 2) * 6); c.stroke();
  text(c, 'f₁₁', 158, 26, 3, '#2c55a8', 600); text(c, 'f₂₁', 158, 42, 3, '#2c55a8', 600);
  rr(c, 168, 40, 18, 6, 0.5, undefined, '#a8332c', 0.5); rr(c, 172, 32, 10, 3, 0.4, undefined, '#a8332c', 0.5); text(c, 'YBCO', 177, 50.5, 2.4, '#a8332c', 600);
  // the bench: a heavy top across the picture
  rr(c, 0, 118, 320, 6, 0, '#8a7a5e'); c.fillStyle = lg(c, 0, 124, 0, 180, [0, '#3a3834'], [1, '#262522']); c.fillRect(0, 124, 320, 56);
  // the test frame on its seismic block, and the shaker under the plate
  rr(c, 116, 104, 92, 14, 0.5, '#5a5f62', '#3c4042', 0.5);
  rr(c, 152, 92, 20, 12, 1.5, '#2f5f8a', '#1d3c58', 0.5); line(c, 162, 92, 162, 84, '#b9bfc4', 1.2); text(c, 'SHAKER', 162, 99, 2.2, '#dce6ee', 700);
  for (const x of [120, 204]) rr(c, x - 2, 40, 4, 64, 0.4, '#24262a', '#0e0f11', 0.4);
  rr(c, 118, 38, 88, 4, 0.4, '#24262a', '#0e0f11', 0.4);
  for (const [x, y] of [[121, 42], [203, 42], [121, 98], [203, 98]]) { rr(c, x - 3, y - 2.2, 6, 4.4, 0.5, lg(c, x - 3, 0, x + 3, 0, [0, '#e4e8ec'], [0.5, '#b4bac0'], [1, '#7c848c']), '#5a6066', 0.3); el(c, x, y, 0.9, 0.9, '#8a9098', '#4a5056', 0.2); }   // steel clamps at the plate's corners
  // the analyser and the power amplifier on the bench
  analyserArt(c, 18, 92, 56, 26);
  rr(c, 238, 98, 46, 20, 1.5, '#2c2f33', '#16181a', 0.6); for (let i = 0; i < 2; i++) el(c, 250 + i * 12, 106, 3, 3, '#4a4e53', '#888', 0.4); rr(c, 270, 103, 10, 4, 0.5, '#0c1a10'); text(c, 'AMP', 276, 114, 2.2, '#c8ccd0', 700);
  // leads from the amplifier to the patch, and the accelerometer's cable
  c.strokeStyle = '#141414'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(240, 108); c.bezierCurveTo(222, 120, 214, 96, 196, 80); c.stroke();
  c.strokeStyle = '#a8261e'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(242, 110); c.bezierCurveTo(224, 124, 212, 98, 194, 82); c.stroke();
  // a modal hammer on the bench: a black grip, a steel head with its force sensor and tip
  rr(c, 210, 114.6, 18, 2.6, 1.2, '#18191c', '#000000', 0.3); for (let x = 212; x < 222; x += 1.4) line(c, x, 114.8, x, 117, 'rgba(90,94,100,0.5)', 0.3); rr(c, 227, 112.4, 3, 7, 1, lg(c, 227, 0, 230, 0, [0, '#e2e6ea'], [1, '#8a9096']), '#5a6066', 0.3); el(c, 228.5, 119.6, 0.8, 0.5, '#d33');
  // a demonstration of a superconductor under the shelf: a glass dish of liquid nitrogen, a dark disc, a small magnet floating over it
  el(c, 302, 117, 12, 2.4, 'rgba(200,225,240,0.18)', 'rgba(220,240,255,0.7)', 0.4); rr(c, 290, 112.6, 24, 4.4, 1.2, 'rgba(200,225,240,0.12)', 'rgba(220,240,255,0.55)', 0.35);
  el(c, 302, 115.4, 6, 1.2, '#2a2c30', '#111', 0.3); rr(c, 299.6, 110.4, 4.8, 1.4, 0.3, lg(c, 0, 110.4, 0, 111.8, [0, '#f0f2f4'], [1, '#9aa0a6']), '#5a6066', 0.25);
  for (let i = 0; i < 5; i++) el(c, 293 + i * 4.6, 112.6 - (i % 2), 3, 1.2, 'rgba(235,245,255,0.18)');
  // the back bench at night: a rocket motor casing and a nozzle under a cloth (the night shift, in his own time)
  rr(c, 286, 74, 30, 3, 0.4, '#6a5d48'); rr(c, 290, 64, 22, 10, 3, '#3f4a55', '#28303a', 0.4); poly(c, [312, 66, 318, 63, 318, 75, 312, 72], '#8a9096');
  poly(c, [288, 62, 300, 58, 314, 62, 312, 66, 290, 66], 'rgba(200,190,170,0.85)');
}

/** An analyser in the manner of the dynamic signal analysers of the time (R7a-c): a warm grey case, a silver front, a dark
 *  screen with a green trace on the left, rows of cream keys (a few orange), two knobs and input sockets along the bottom. */
export function analyserArt(c: C2, x: number, y: number, w: number, h: number) {
  rr(c, x, y, w, h, 1.2, lg(c, 0, y, 0, y + h, [0, '#8e8a80'], [1, '#6f6b62']), '#45433d', 0.5);
  rr(c, x + 1, y + 1, w - 2, h - 2, 0.8, lg(c, x, 0, x + w, 0, [0, '#c9cbc8'], [0.5, '#e2e3e0'], [1, '#b9bbb8']), '#7d7f7c', 0.3);
  const sw = w * 0.36; rr(c, x + 2.2, y + 2.2, sw, h * 0.62, 0.6, '#0b120e', '#30332f', 0.4);
  c.strokeStyle = '#5fe07a'; c.lineWidth = 0.35; c.beginPath(); for (let i = 0; i <= 20; i++) { const u = i / 20; c.lineTo(x + 3 + u * (sw - 1.6), y + 2.2 + h * 0.5 - Math.exp(-((u - 0.35) ** 2) / 0.004) * h * 0.3 - Math.exp(-((u - 0.7) ** 2) / 0.003) * h * 0.18 - 0.4 * Math.sin(u * 40)); } c.stroke();
  const kx = x + sw + 4, kw = w - sw - 7, rows = Math.max(3, Math.round(h / 3.4)), cols = Math.max(6, Math.round(kw / 2.4));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { if ((i === 3 || i === 4) && j < 2) continue; rr(c, kx + (i * kw) / cols + 0.2, y + 2.4 + (j * (h - 6)) / rows, kw / cols - 0.6, (h - 6) / rows - 0.8, 0.2, (i * 7 + j * 3) % 11 === 0 ? '#e08a3a' : '#e8e4d6', '#8a877c', 0.15); }
  for (const u of [0.42, 0.58]) el(c, kx + kw * u, y + 3.6, 1.4, 1.4, '#d8dad6', '#5a5c58', 0.3);
  for (let i = 0; i < 4; i++) el(c, x + 4 + i * 3.2, y + h - 2.6, 0.8, 0.8, '#9aa0a6', '#3a3c3e', 0.25);
}

/** The plate in its frame (act two), seen square on: the top ply's weave, coloured by how hard it rings; the patch. `shake` is 0..1, `top` the top ply's angle. */
export const PLATE = { x: 122, y: 42, w: 80, h: 56 };
