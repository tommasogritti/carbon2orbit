// The `grain` mechanic's pictures in 2D (SD and HD), drawn with the canvas helpers from the level's reference sheet
// (docs/research/the-grey-bar.md): the laboratory at Parnell, the cast's close-up on the trolley there, the game's own
// test cell, act two's stand, and the turn's close-up of the safe; and the section through the grain, painted from the
// rules' own distance field (model.ts `Geo`), so the picture and the curve cannot disagree. All are 320 × 180 units, the
// scene's screen, but the stand, which is wider: the scene pans along it.
//
// Kept generic: no real laboratory, product or person other than Peter Beck is recognisable; the chemists down the
// hallway are a door, and nobody else is drawn. No words are drawn at all.
import { C2, line, poly, lg, rg, el, rr, rng, OUT } from '../art';
import type { Geo, Void } from './model';

/** Where things are in the lab (units): its bench line and floor, where Peter stands, the safe, the egg on the shelf, the mould on its trolley. */
export const LAB = { floor: 108, bench: 89, peter: 202, safe: [221, 68, 30, 40] as const, pack: { x: 157, y: 49.5, r: 9 }, mould: { x: 169.8, y: 98 }, cal: [225, 30, 21, 24] as const };
/** The cast's close-up: the mould's foot on the trolley and its inside (units across and tall), the beaker's lip, the pot under the bell jar on the bench behind (x, top, width, height), the wall calendar. */
export const POUR = { x: 160, y: 148, w: 21, h: 58, lip: [166.5, 70] as const, pot: [117, 96, 20, 16.8] as const, cal: [240, 22, 62, 72] as const };
/** A day's cell on the close-up's calendar (0..13, two weeks of seven): x, y, width, height. */
export const calCell = (k: number): [number, number, number, number] => [POUR.cal[0] + 2.2 + (k % 7) * 8.28, POUR.cal[1] + 14 + Math.floor(k / 7) * 28.6, 7.3, 26];
/** The test cell, seen with the firing's layout (the picture has the whole width): the motor's axis, where its head end butts on the load cell, units to the metre, the rail and the floor, the lamp. */
export const CELL = { y: 58, x0: 62, k: 300, rail: 73, floor: 100, lamp: [79, 14.6] as const };
/** Act two's stand, a picture `wide` units across that the scene pans along (by `pan` while firing, so the plume has room): the booster's axis, the nozzle's exit plane, units to the metre along the grain (`k`), along the tank (`kt`: it is drawn at two fifths of its length, so the grain keeps its share of the picture) and across (`kr`: drawn nearly twice as wide as it is, so its inside reads). */
export const STAND = { y: 58, x1: 303, k: 90, kt: 36, kr: 165, floor: 98, rail: 71.6, horizon: 80, wide: 430, pan: 108 };
/** The turn's close-up of the safe: the bar's two ends on their blocks, and where the stack that stands for 197 kg is drawn. */
export const SAFE = { bar: [60, 113, 65.3] as const, stack: [214, 46, 88, 78] as const };

const glass = (c: C2, x: number, y: number, w: number, h: number) => { rr(c, x, y, w, h, 0.6, lg(c, x, y, x + w, y + h, [0, 'rgba(210,228,236,0.55)'], [0.5, 'rgba(160,190,205,0.35)'], [1, 'rgba(120,150,170,0.5)'])); line(c, x + w * 0.2, y + 1, x + w * 0.1, y + h - 1, 'rgba(255,255,255,0.35)', 0.5); };
/** A brown reagent bottle with a coloured cap (R3a); nothing is written on it. */
const bottle = (c: C2, x: number, y: number, h: number, cap: string, body = '#5a3418') => { rr(c, x - h * 0.22, y - h * 0.78, h * 0.44, h * 0.78, h * 0.1, lg(c, x - h * 0.22, 0, x + h * 0.22, 0, [0, body], [0.4, '#8a5a2c'], [1, '#3a200e']), OUT, 0.2); rr(c, x - h * 0.1, y - h, h * 0.2, h * 0.24, 0.2, cap, OUT, 0.2); rr(c, x - h * 0.17, y - h * 0.55, h * 0.34, h * 0.3, 0.2, 'rgba(240,238,228,0.9)'); };

/** The five machines on the shelf (Metro, 2008): his first engine, a rocket scooter, a rocket pack, a water rocket, a dragster's engine. In the game's own style (the workshop level's scooter and jet pack). */
export function shelfArt(c: C2, x0: number, y: number) {
  const silver = (x: number, w: number) => lg(c, x, 0, x + w, 0, [0, '#f2f4f8'], [0.5, '#b8c0cc'], [1, '#6f7890']), down = (y0: number, h: number) => lg(c, 0, y0, 0, y0 + h, [0, '#f2f4f8'], [0.5, '#b8c0cc'], [1, '#6f7890']);
  // the first engine: a small steel chamber with a bell, on a wooden block
  { const x = x0 + 4; rr(c, x - 3.5, y - 2, 9, 2, 0.3, '#6b4a2b', OUT, 0.25); rr(c, x - 2.4, y - 7.4, 4.8, 5.4, 1, down(y - 7.4, 5.4), OUT, 0.3); poly(c, [x + 2.4, y - 6.4, x + 5.6, y - 7.6, x + 5.6, y - 2.2, x + 2.4, y - 3.4], '#4a4f5c', OUT, 0.25); rr(c, x - 3.4, y - 6, 1.2, 2.4, 0.3, '#8b93a7', OUT, 0.2); }
  // the rocket scooter: two wheels, a red deck, the stem and bars, a silver tank with a red band and a nozzle behind
  { const x = x0 + 16; el(c, x + 3, y - 2.2, 2.2, 2.2, '#15171f', OUT, 0.25); el(c, x + 19, y - 2.2, 2.2, 2.2, '#15171f', OUT, 0.25); el(c, x + 3, y - 2.2, 0.8, 0.8, '#8b93a7'); el(c, x + 19, y - 2.2, 0.8, 0.8, '#8b93a7');
    rr(c, x + 2, y - 5, 15, 1.5, 0.6, '#d8452e', OUT, 0.25); line(c, x + 18, y - 4.6, x + 20.5, y - 15, '#b8c0cc', 0.9); line(c, x + 18.4, y - 15, x + 23, y - 15, '#15171f', 1);
    rr(c, x, y - 10, 12, 3.8, 1.8, down(y - 10, 3.8), OUT, 0.3); poly(c, [x, y - 9.3, x - 1.6, y - 10.2, x - 1.6, y - 6, x, y - 6.9], '#5b6275', OUT, 0.2); rr(c, x + 5, y - 10, 0.9, 3.8, 0, '#d8452e'); line(c, x + 4, y - 6.2, x + 4, y - 5, '#3a3f4f', 0.6); line(c, x + 9.6, y - 6.2, x + 9.6, y - 5, '#3a3f4f', 0.6); }
  // the rocket pack: twin tanks with a red band, a frame and straps, a nozzle under each
  { const x = x0 + 46; for (const dx of [0, 6.4]) { rr(c, x + dx, y - 15, 4.4, 11.6, 2, silver(x + dx, 4.4), OUT, 0.3); rr(c, x + dx, y - 12.4, 4.4, 1, 0, '#d8452e'); poly(c, [x + dx + 1, y - 3.4, x + dx + 3.4, y - 3.4, x + dx + 4.1, y - 0.3, x + dx + 0.3, y - 0.3], '#3a3c48', OUT, 0.22); }
    rr(c, x + 3.6, y - 13, 3.6, 6.4, 0.8, '#4a5066', OUT, 0.22); line(c, x + 1.4, y - 15, x + 0.2, y - 16.8, '#15171f', 0.6); line(c, x + 9.4, y - 15, x + 10.6, y - 16.8, '#15171f', 0.6);
    c.strokeStyle = '#2a2c36'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(x + 0.4, y - 9); c.quadraticCurveTo(x - 2.6, y - 6, x - 0.6, y - 1); c.stroke(); c.beginPath(); c.moveTo(x + 10.4, y - 9); c.quadraticCurveTo(x + 13.4, y - 6, x + 11.4, y - 1); c.stroke(); }
  // the water rocket: a slim clear-blue tube lying in two cradles, a white nose, three small fins
  { const x = x0 + 63; for (const dx of [5, 19]) rr(c, x + dx, y - 2.6, 1.6, 2.6, 0.2, '#6b4a2b', OUT, 0.2);
    rr(c, x + 3, y - 5.6, 20, 3, 1.4, lg(c, 0, y - 5.6, 0, y - 2.6, [0, '#e6f3fa'], [0.5, '#9cc6dc'], [1, '#5f8fa8']), OUT, 0.25); poly(c, [x + 23, y - 5.6, x + 27.6, y - 4.1, x + 23, y - 2.6], '#f2f4f8', OUT, 0.25);
    poly(c, [x + 3, y - 5.6, x, y - 7.6, x + 5.4, y - 5.6], '#d8452e', OUT, 0.2); poly(c, [x + 3, y - 2.6, x, y - 0.8, x + 5.4, y - 2.6], '#d8452e', OUT, 0.2); line(c, x + 9, y - 5, x + 20, y - 5, 'rgba(255,255,255,0.7)', 0.3); }
  // the dragster's engine: a bigger chamber on a tube frame, a long cone, a feed line
  { const x = x0 + 95; line(c, x - 1, y, x + 3, y - 5, '#4a5066', 0.8); line(c, x + 12, y, x + 9, y - 5, '#4a5066', 0.8); line(c, x - 1, y - 0.4, x + 12, y - 0.4, '#4a5066', 0.8);
    rr(c, x, y - 11, 9, 6.4, 1.6, down(y - 11, 6.4), OUT, 0.3); poly(c, [x + 9, y - 9.6, x + 16, y - 12.4, x + 16, y - 3.2, x + 9, y - 6], lg(c, 0, y - 12.4, 0, y - 3.2, [0, '#8a8f9e'], [1, '#3a3c48']), OUT, 0.25);
    rr(c, x + 2.4, y - 11, 1, 6.4, 0, '#d8452e'); c.strokeStyle = '#c99a52'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x - 0.4, y - 8); c.quadraticCurveTo(x - 4, y - 8, x - 3.4, y - 13); c.stroke(); }
}

/** The laboratory adjoining Rocket Lab's quarters at Parnell (Metro, 2008). The hour and the light are the game's: a working day under fluorescent tubes. */
export function labBg(c: C2, hd: boolean) {
  const r = rng(29), F = LAB.floor, B = LAB.bench;
  // the room: pale walls, a suspended ceiling with tubes, a grey-green vinyl floor
  c.fillStyle = lg(c, 0, 0, 0, F, [0, '#c7cdc9'], [0.25, '#dfe3dd'], [1, '#c9cec6']); c.fillRect(0, 0, 320, F);
  c.fillStyle = lg(c, 0, 0, 0, 16, [0, '#8e9692'], [1, '#b4bbb6']); c.fillRect(0, 0, 320, 14); line(c, 0, 14, 320, 14, '#7b837f', 0.5);
  for (let x = 0; x < 320; x += 40) line(c, x, 0, x - 6, 14, 'rgba(90,98,94,0.5)', 0.3);
  for (const x of [50, 160, 270]) { rr(c, x - 22, 8.6, 44, 3.2, 0.6, '#eef4ee', '#7b837f', 0.3); line(c, x - 20, 10.2, x + 20, 10.2, '#ffffff', 1); }
  c.fillStyle = lg(c, 0, F, 0, 180, [0, '#7f8882'], [1, '#565d58']); c.fillRect(0, F, 320, 180 - F); rr(c, 0, F - 1.6, 320, 1.6, 0, '#9aa29c');
  for (let i = 0; i < (hd ? 70 : 34); i++) el(c, r() * 320, F + 4 + r() * 66, 3 + r() * 9, 0.4 + r() * 0.8, 'rgba(0,0,0,0.07)');
  // the mock-up, lying on brackets high on the wall (5.5 m by 200 mm: Metro): a plain white tube, a grey nose, small fins; unmarked
  { const y = 21.5, x0 = 102, L = 116; for (const x of [118, 160, 200]) { rr(c, x - 0.8, y - 1, 1.6, 6.4, 0.2, '#6c7470'); rr(c, x - 3, y + 2.4, 6, 1.1, 0.2, '#6c7470'); }
    rr(c, x0 + 6, y - 2.1, L - 20, 4.2, 0.6, lg(c, 0, y - 2.1, 0, y + 2.1, [0, '#ffffff'], [0.55, '#dfe3e6'], [1, '#9aa1a8']), OUT, 0.3);
    poly(c, [x0 + L - 14, y - 2.1, x0 + L, y, x0 + L - 14, y + 2.1], lg(c, 0, y - 2.1, 0, y + 2.1, [0, '#d7dbe4'], [1, '#6f7890']), OUT, 0.3);
    poly(c, [x0 + 6, y - 2.1, x0, y - 5.4, x0 + 13, y - 2.1], '#2d3038', OUT, 0.25); poly(c, [x0 + 6, y + 2.1, x0, y + 5.4, x0 + 13, y + 2.1], '#2d3038', OUT, 0.25); rr(c, x0 + 30, y - 2.1, 1.6, 4.2, 0, '#2d3038'); }
  // the opening into the quarters next door: a darker room, his earlier machines on a shelf there
  rr(c, 102, 30, 110, 37, 0.6, lg(c, 0, 30, 0, 67, [0, '#3b3a44'], [1, '#55525a']), '#8b938f', 0.9);
  for (let x = 108; x < 212; x += 13) line(c, x, 30.5, x, 53, 'rgba(255,255,255,0.03)', 3);
  rr(c, 103, 58, 108, 1.6, 0.2, '#9a7a4c', OUT, 0.25); rr(c, 103, 59.6, 108, 0.8, 0, '#6b5230'); shelfArt(c, 105, 58);
  rr(c, 100, 28.6, 114, 1.8, 0.3, '#a9b1ab'); rr(c, 100, 66.4, 114, 1.8, 0.3, '#a9b1ab');
  // left: a fume hood (R3a, R3b, R3d): a white carcass with blue edges, a sash, brown bottles and a wash bottle inside
  rr(c, 6, 28, 62, F - 28, 1, lg(c, 6, 0, 68, 0, [0, '#eef1ee'], [1, '#d5dad6']), '#7f8884', 0.5); rr(c, 6, 28, 2.4, F - 28, 0, '#2f5fb0'); rr(c, 65.6, 28, 2.4, F - 28, 0, '#2f5fb0');
  rr(c, 11, 34, 52, 40, 0.6, lg(c, 0, 34, 0, 74, [0, '#cfc6b0'], [1, '#e2dac6']), '#6f7773', 0.5); rr(c, 11, 71, 52, 3, 0, '#2a2c30');
  bottle(c, 22, 71, 11, '#2f5fb0'); bottle(c, 31, 71, 13, '#c0303a'); bottle(c, 40, 71, 9, '#d6b21e', '#3a2a18');
  rr(c, 47, 62.5, 4.6, 8.5, 1, 'rgba(236,240,244,0.9)', OUT, 0.2); poly(c, [48.4, 62.5, 50.2, 62.5, 50.6, 59.6, 53.4, 58.6, 53.2, 59.4, 50.8, 60.4], '#c0303a', OUT, 0.15);
  glass(c, 11, 34, 52, 22); rr(c, 11, 55.2, 52, 1.6, 0, '#c9cfcb', '#6f7773', 0.3); rr(c, 33, 54.6, 8, 0.9, 0.3, '#2a2c30');
  rr(c, 8.4, 76, 57.2, F - 78, 0.6, '#e4e8e4', '#8b938f', 0.4); line(c, 37, 76, 37, F - 2, '#8b938f', 0.4); for (const x of [14, 22]) el(c, x, 80, 1.3, 1.3, x === 14 ? '#3aa860' : '#d6b21e', OUT, 0.2);
  rr(c, 12, 22, 22, 6, 0.6, '#b9c0bc', '#7f8884', 0.4);   // the duct up to the ceiling
  // a bench with a sink between the hood and the main bench
  rr(c, 70, B, 30, F - B, 0.4, '#e4e8e4', '#8b938f', 0.4); rr(c, 69, B - 1.6, 32, 1.8, 0.3, '#f4f6f4', '#8b938f', 0.3); c.strokeStyle = '#9aa1a8'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(84, B - 1.6); c.lineTo(84, B - 8); c.quadraticCurveTo(84, B - 10.4, 87.6, B - 10); c.stroke();
  // the main bench: white carcass, blue plinth line (R3b), a pale top; on it the mixer, the bell jar and its pump, the casting stand
  rr(c, 100, B, 88, F - B, 0.4, '#e8ebe8', '#8b938f', 0.4); for (let x = 122; x < 188; x += 22) line(c, x, B + 1.6, x, F - 1.6, '#aab1ad', 0.35); rr(c, 100, F - 3, 88, 1.2, 0, '#2f5fb0');
  for (let x = 106; x < 188; x += 22) rr(c, x + 3, B + 3, 6, 0.9, 0.3, '#8b938f');
  rr(c, 98.6, B - 1.8, 91, 2, 0.3, lg(c, 0, B - 1.8, 0, B + 0.2, [0, '#fbfcfa'], [1, '#cfd5d0']), '#8b938f', 0.3);
  // the mixer (R2b): a pale grey box, a dark front panel with a small blue screen and a red stop, a round smoked lid with a black handle
  { const x = 103, y = B - 1.8; rr(c, x, y - 17, 21, 17, 1.4, lg(c, x, 0, x + 21, 0, [0, '#e9e6dc'], [1, '#c4c1b6']), OUT, 0.3); rr(c, x + 1.2, y - 11.6, 7.4, 10.4, 0.6, '#5c6066', OUT, 0.2);
    rr(c, x + 2, y - 10.6, 5.8, 3.8, 0.3, '#3a78c8'); el(c, x + 4.9, y - 3.4, 1.1, 1.1, '#d8322a', OUT, 0.2); el(c, x + 14.6, y - 16.2, 6.2, 1.9, 'rgba(60,66,72,0.85)', OUT, 0.25); rr(c, x + 12.8, y - 18.4, 3.6, 1.6, 0.5, '#1c1d20'); }
  // the bell jar (R2d) on its base plate: thick clear glass, a knob, the pot of grey mix inside; a hose to a small blue pump (R2c's blue)
  { const x = 138, y = B - 1.8; rr(c, x - 12, y - 1.6, 24, 1.6, 0.4, '#9aa1a8', OUT, 0.25); rr(c, x - 4.6, y - 9, 9.2, 7.4, 0.8, lg(c, x - 4.6, 0, x + 4.6, 0, [0, '#e4e8ec'], [1, '#9aa1a8']), OUT, 0.25); rr(c, x - 3.9, y - 7.6, 7.8, 6, 0.4, '#7e7a7c');
    c.beginPath(); c.moveTo(x - 10.4, y - 1.6); c.lineTo(x - 10.4, y - 15); c.quadraticCurveTo(x - 10.4, y - 24, x, y - 24); c.quadraticCurveTo(x + 10.4, y - 24, x + 10.4, y - 15); c.lineTo(x + 10.4, y - 1.6); c.closePath();
    c.fillStyle = lg(c, x - 10.4, 0, x + 10.4, 0, [0, 'rgba(225,240,246,0.5)'], [0.3, 'rgba(200,222,232,0.14)'], [0.8, 'rgba(190,214,226,0.18)'], [1, 'rgba(225,240,246,0.55)']); c.fill(); c.strokeStyle = 'rgba(70,90,100,0.8)'; c.lineWidth = 0.4; c.stroke();
    el(c, x, y - 25.4, 2, 1.5, 'rgba(215,232,240,0.8)', 'rgba(70,90,100,0.8)', 0.3); line(c, x - 7.4, y - 19, x - 7.4, y - 5, 'rgba(255,255,255,0.6)', 0.6);
    c.strokeStyle = '#1c1d20'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(x + 11.6, y - 0.8); c.quadraticCurveTo(x + 17, y + 0.6, x + 19, y - 3); c.stroke(); rr(c, x + 17, y - 8, 9, 6.4, 1, lg(c, 0, y - 8, 0, y - 1.6, [0, '#3f86d6'], [1, '#1f4f96']), OUT, 0.25); rr(c, x + 16, y - 1.8, 11, 1.4, 0.3, '#3a3c48'); el(c, x + 19.4, y - 9.6, 1.7, 1.7, '#e8ece8', OUT, 0.2); line(c, x + 19.4, y - 9.6, x + 20.4, y - 10.6, '#c0303a', 0.3); }
  // the casting stand, on a low steel trolley in front of the bench, at the height of his hands: a retort stand, a clamp, the casting tube upright with the mandrel's rod out of its top
  { const x = LAB.mould.x, y = LAB.mould.y; el(c, x + 0.5, F + 0.6, 12, 1.1, 'rgba(0,0,0,0.16)');
    for (const lx of [x - 8, x + 9]) { line(c, lx, y + 1.4, lx, F - 0.8, OUT, 1.5); line(c, lx, y + 1.4, lx, F - 0.8, '#9aa1a8', 1); el(c, lx, F - 0.4, 0.9, 0.9, '#1c1d20'); }
    rr(c, x - 8.6, F - 4.6, 18.2, 1, 0.2, '#7d848c', OUT, 0.2); rr(c, x - 9.4, y + 0.6, 19.8, 1.4, 0.3, lg(c, 0, y + 0.6, 0, y + 2, [0, '#dfe3e6'], [1, '#8b939b']), OUT, 0.25);
    rr(c, x - 6, y - 0.6, 13, 1.2, 0.3, '#3a3c48', OUT, 0.25); line(c, x + 5.2, y - 0.6, x + 5.2, y - 19, '#8b93a7', 0.9); line(c, x + 5.2, y - 8, x + 1.6, y - 8, '#5b6275', 1);
    rr(c, x - 2.7, y - 11.6, 5.4, 11, 0.5, lg(c, x - 2.7, 0, x + 2.7, 0, [0, '#efe6cf'], [0.5, '#d8cba8'], [1, '#a3966f']), OUT, 0.3); rr(c, x - 2.1, y - 11.2, 4.2, 10.4, 0.2, '#2a2826');
    line(c, x, y - 16, x, y - 0.9, '#b8c0cc', 0.9); rr(c, x - 1, y - 17, 2, 1.4, 0.3, '#3a3c48'); }
  // the safe (Metro: the bar is kept in a safe): grey steel with thick walls, its door open, a handle and a dial; inside on a shelf, on two blocks, the little grey bar
  { const [x, y, w, h] = LAB.safe; if (hd) el(c, x + w / 2 + 3, F + 0.8, w * 0.72, 2.2, 'rgba(0,0,0,0.3)');
    rr(c, x, y, w, h, 0.8, lg(c, x, 0, x + w, 0, [0, '#737a82'], [1, '#4b5158']), OUT, 0.4); rr(c, x + 2.6, y + 2.6, w - 5.2, h - 5.2, 0.4, lg(c, 0, y, 0, y + h, [0, '#2b2f35'], [1, '#17191d']));
    rr(c, x + 2.6, y + 20.4, w - 5.2, 1.1, 0, '#4a5058'); for (const bx of [x + 8, x + w - 9.5]) rr(c, bx, y + 18.9, 1.6, 1.5, 0.2, '#7b5a34');
    c.strokeStyle = OUT; c.lineWidth = 3.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 6.2, y + 17.2); c.quadraticCurveTo(x + w / 2, y + 18.6, x + w - 6.2, y + 17.2); c.stroke(); c.strokeStyle = '#8d8a90'; c.lineWidth = 2.6; c.stroke(); c.strokeStyle = 'rgba(214,210,214,0.7)'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(x + 6.4, y + 16.4); c.quadraticCurveTo(x + w / 2, y + 17.8, x + w - 6.4, y + 16.4); c.stroke(); c.lineCap = 'butt';
    poly(c, [x + w, y, x + w + 9, y + 2.4, x + w + 9, y + h + 1.6, x + w, y + h], lg(c, x + w, 0, x + w + 9, 0, [0, '#59606a'], [1, '#868d96']), OUT, 0.4); el(c, x + w + 5.4, y + 15, 1.9, 2.3, '#c9ced4', OUT, 0.25); el(c, x + w + 5.4, y + 15, 0.6, 0.7, '#3a3f46'); line(c, x + w + 5.4, y + 21, x + w + 5.4, y + 27, '#c9ced4', 1); }
  // right: the door to the corridor (the chemists who helped were down the end of the hallway), a plain cardboard box on the safe, a yellow cabinet (R3c, with no lettering)
  rr(c, 254, 52, 28, F - 52, 0.6, lg(c, 254, 0, 282, 0, [0, '#8f6f46'], [1, '#a98456']), '#5a4428', 0.6); rr(c, 258.5, 57, 8, 20, 0.5, lg(c, 0, 57, 0, 77, [0, '#f3f1df'], [1, '#d9d4b4']), '#5a4428', 0.4);
  line(c, 262.5, 57.5, 262.5, 76.5, 'rgba(120,110,80,0.4)', 0.3); rr(c, 276, 82, 3.6, 1.2, 0.4, '#c9ced4', OUT, 0.2); rr(c, 251.8, 49.8, 32.4, 2.2, 0.3, '#b7beb8'); rr(c, 251.8, 52, 2.2, F - 52, 0, '#b7beb8'); rr(c, 282, 52, 2.2, F - 52, 0, '#b7beb8');
  { const x = 224, y = LAB.safe[1]; rr(c, x, y - 8, 13, 8, 0.4, lg(c, 0, y - 8, 0, y, [0, '#c49a62'], [1, '#9c7646']), OUT, 0.3); line(c, x, y - 5, x + 13, y - 5, 'rgba(90,60,30,0.5)', 0.3); rr(c, x + 5, y - 8, 3, 8, 0, 'rgba(232,214,170,0.75)'); }
  rr(c, 288, 58, 28, F - 58, 0.8, lg(c, 288, 0, 316, 0, [0, '#f0cf3a'], [1, '#c9a51e']), OUT, 0.4); rr(c, 290, 60, 24, F - 62, 0.5, undefined, 'rgba(120,90,10,0.6)', 0.4); rr(c, 293, 74, 7, 4.4, 0.6, '#1c1d20'); rr(c, 291, 88, 22, 9, 0.3, 'rgba(245,238,200,0.9)'); poly(c, [299, 96, 302, 90.6, 305, 96], '#f0cf3a', OUT, 0.25);
  // a wall calendar over the safe: a red strip and two weeks of blank days (the scene crosses them off while a grain cures)
  { const [x, y, w, h] = LAB.cal; rr(c, x + 0.5, y + 0.6, w, h, 0.3, 'rgba(0,0,0,0.18)'); rr(c, x, y, w, h, 0.3, '#f6f5ee', '#6f7773', 0.3); rr(c, x, y, w, 4.6, 0.3, '#c0303a'); el(c, x + w / 2, y - 0.4, 0.7, 0.7, '#3a3c48');
    for (let j = 0; j < 2; j++) for (let i = 0; i < 7; i++) rr(c, x + 1.1 + i * 2.72, y + 6.2 + j * 8.6, 2.3, 7.4, 0.2, i > 4 ? '#e9e3dc' : '#eceee8', 'rgba(110,118,114,0.6)', 0.15); }
  // HD: the tubes' light pools on the vinyl, soft shadows where things stand on it, and the tubes mirrored in the glass
  if (hd) {
    for (const x of [50, 160, 270]) { c.fillStyle = rg(c, x, F + 26, 2, 64, [0, 'rgba(236,246,232,0.2)'], [1, 'rgba(236,246,232,0)']); c.save(); c.translate(x, F + 26); c.scale(1, 0.34); c.translate(-x, -(F + 26)); c.fillRect(x - 70, F - 60, 140, 180); c.restore(); }
    for (const [x0, x1] of [[6, 68], [70, 100], [100, 188], [288, 316]]) { c.fillStyle = lg(c, 0, F - 0.4, 0, F + 5, [0, 'rgba(0,0,0,0.3)'], [1, 'rgba(0,0,0,0)']); c.fillRect(x0 - 1, F - 0.4, x1 - x0 + 2, 5.4); }
    c.fillStyle = lg(c, 0, B - 2, 0, B + 3, [0, 'rgba(0,0,0,0)'], [0.4, 'rgba(0,0,0,0.16)'], [1, 'rgba(0,0,0,0)']); c.fillRect(99, B - 2, 91, 5);
    for (const [x, w] of [[14, 9], [42, 15]] as const) poly(c, [x, 55, x + w, 55, x + w - 7, 34.4, x - 7, 34.4].map((v, i) => (i % 2 ? v : Math.max(11.4, v))), 'rgba(255,255,255,0.16)');
    rr(c, 18, 36, 30, 1.3, 0.5, 'rgba(244,252,240,0.5)');                                                // a tube, in the hood's sash
    { const x = 138, y = B - 1.8; c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 0.9; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 8.6, y - 6); c.quadraticCurveTo(x - 9.2, y - 20, x - 3.4, y - 22.6); c.stroke(); c.lineWidth = 0.5; c.strokeStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(x + 8.4, y - 7); c.quadraticCurveTo(x + 8.8, y - 16, x + 6, y - 20.4); c.stroke(); c.lineCap = 'butt';
      rr(c, x - 5.4, y - 21.6, 8.6, 1.1, 0.5, 'rgba(244,252,240,0.7)'); el(c, x + 1, y - 0.4, 12, 1.2, 'rgba(0,0,0,0.14)'); }
  }
  // shade: the room falls away from the tubes
  c.fillStyle = lg(c, 0, 0, 0, 180, [0, 'rgba(10,14,18,0.0)'], [0.55, 'rgba(10,14,18,0.0)'], [1, 'rgba(10,14,18,0.35)']); c.fillRect(0, 0, 320, 180);
  if (hd) { c.fillStyle = rg(c, 160, 60, 20, 230, [0, 'rgba(0,0,0,0)'], [1, 'rgba(8,12,20,0.4)']); c.fillRect(0, 0, 320, 180); }
}

/** The game's own test cell (no source says where the 2008 firings were held): block walls, a steel rail on a concrete plinth, the thrust block and its load cell (R4e), a deflector, a lamp. The motor, its plume and its wreck are drawn by the scene. */
export function cellBg(c: C2, hd: boolean) {
  const r = rng(53), F = CELL.floor, y = CELL.y, x0 = CELL.x0, ry = CELL.rail;
  c.fillStyle = lg(c, 0, 0, 0, F, [0, '#2c3035'], [1, '#42464b']); c.fillRect(0, 0, 320, F);
  for (let yy = 4; yy < F; yy += 9) { line(c, 0, yy, 320, yy, 'rgba(14,16,20,0.55)', 0.35); for (let x = ((yy / 9) % 2) * 9; x < 320; x += 18) line(c, x, yy, x, yy + 9, 'rgba(14,16,20,0.45)', 0.3); }
  for (let i = 0; i < (hd ? 240 : 90); i++) rr(c, r() * 320, r() * F, 1 + r() * 3, 0.4 + r(), 0, `rgba(${r() < 0.5 ? '0,0,0' : '120,126,132'},0.06)`);
  c.fillStyle = lg(c, 0, 50, 0, F, [0, 'rgba(10,12,16,0)'], [1, 'rgba(10,12,16,0.5)']); c.fillRect(0, 50, 320, F - 50);
  // soot fanned out on the wall downrange, and the deflector plate
  for (let i = 0; i < 26; i++) el(c, 236 + r() * 84, 40 + r() * 40, 8 + r() * 16, 5 + r() * 9, 'rgba(8,8,10,0.08)');
  poly(c, [296, 26, 320, 18, 320, F + 4, 304, F + 4], lg(c, 296, 0, 320, 0, [0, '#646a72'], [0.5, '#474d54'], [1, '#30343a']), OUT, 0.4); for (let i = 0; i < 8; i++) line(c, 300 + i * 2.6, 40 + r() * 20, 302 + i * 2.6, 84 + r() * 12, 'rgba(10,10,12,0.4)', 1.7);
  c.fillStyle = lg(c, 0, F, 0, 180, [0, '#3f4041'], [1, '#232425']); c.fillRect(0, F, 320, 180 - F);
  for (let i = 0; i < 24; i++) el(c, r() * 320, F + 6 + r() * 70, 5 + r() * 14, 0.6 + r() * 1.4, 'rgba(0,0,0,0.12)');
  // the plinth and the rail on it
  rr(c, x0 - 30, ry + 6, 264, F - ry + 6, 0.6, lg(c, 0, ry + 6, 0, F + 12, [0, '#8a8c89'], [1, '#585a58']), OUT, 0.4); for (let i = 0; i < 26; i++) el(c, x0 - 20 + r() * 240, ry + 10 + r() * 22, 3 + r() * 7, 0.5 + r(), 'rgba(0,0,0,0.12)');
  rr(c, x0 - 24, ry, 252, 3.4, 0.2, lg(c, 0, ry, 0, ry + 3.4, [0, '#b0b6bc'], [1, '#6b7178']), OUT, 0.3); rr(c, x0 - 20, ry + 3.4, 244, 2.8, 0, '#4b5158'); for (let x = x0 - 14; x < x0 + 222; x += 22) el(c, x, ry + 1.7, 0.9, 0.9, '#1c1d20');
  // the thrust block: a thick steel plate, braced, and the load cell on its face
  rr(c, x0 - 22, y - 22, 9, ry - y + 22, 0.4, lg(c, x0 - 22, 0, x0 - 13, 0, [0, '#59606a'], [1, '#7f8690']), OUT, 0.4); poly(c, [x0 - 22, y - 16, x0 - 34, ry, x0 - 22, ry], '#4b5158', OUT, 0.3);
  rr(c, x0 - 13, y - 4.6, 12.4, 9.2, 0.7, lg(c, 0, y - 4.6, 0, y + 4.6, [0, '#e2e6ea'], [1, '#8a9098']), OUT, 0.3); line(c, x0 - 9, y + 4.6, x0 - 15, ry, '#1c1d20', 0.6);
  // a warning lamp on the wall (the scene lights it), a cable tray
  rr(c, CELL.lamp[0] - 3, 17, 6, 2.2, 0.3, '#2a2c30'); el(c, CELL.lamp[0], CELL.lamp[1], 3, 3, '#5a1c18', OUT, 0.3); rr(c, 0, 30, 236, 1.8, 0, '#22242a'); for (let x = 6; x < 236; x += 14) line(c, x, 31.8, x, 34.4, '#22242a', 0.4);
  c.strokeStyle = '#141518'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(x0 - 15, ry); c.bezierCurveTo(x0 - 50, ry + 14, x0 - 46, 60, x0 - 54, 32); c.stroke();
  if (hd) { c.fillStyle = rg(c, 150, y + 6, 20, 230, [0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.55)']); c.fillRect(0, 0, 320, 180); c.fillStyle = lg(c, 0, ry + 3, 0, ry + 9, [0, 'rgba(0,0,0,0.3)'], [1, 'rgba(0,0,0,0)']); c.fillRect(x0 - 30, ry + 6, 264, 6); }
}

/** The cast's close-up: the casting stand on its steel trolley in front of the bench, the bell jar on the bench behind it, a wall calendar of two blank weeks. The mould's inside, the mix, the pot, the gloved hand and the days crossed off are the scene's. */
export function castBg(c: C2, hd: boolean) {
  const r = rng(41), P = POUR, B = 118, T0 = P.y + 2;      // the bench's top behind, the trolley's top
  c.fillStyle = lg(c, 0, 0, 0, B, [0, '#cdd3ce'], [0.3, '#e0e4de'], [1, '#c5cac3']); c.fillRect(0, 0, 320, B);
  for (let x = 22; x < 320; x += 66) line(c, x, 0, x, B, 'rgba(120,128,122,0.2)', 0.4);
  for (let i = 0; i < (hd ? 160 : 50); i++) rr(c, r() * 320, r() * B, 1 + r() * 4, 0.3, 0, 'rgba(90,98,94,0.05)');
  // the bench behind: its top, its doors
  c.fillStyle = lg(c, 0, B, 0, 180, [0, '#d9ded9'], [1, '#a4aaa5']); c.fillRect(0, B, 320, 180 - B);
  for (let x = 34; x < 320; x += 62) { line(c, x, B + 3, x, 180, '#959d97', 0.5); rr(c, x + 9, B + 9, 15, 1.8, 0.6, '#858d88'); }
  rr(c, 0, B - 2.4, 320, 3.6, 0, lg(c, 0, B - 2.4, 0, B + 1.2, [0, '#fbfcfa'], [1, '#c4cac5']), '#8b938f', 0.3); c.fillStyle = lg(c, 0, B + 1.2, 0, B + 7, [0, 'rgba(0,0,0,0.2)'], [1, 'rgba(0,0,0,0)']); c.fillRect(0, B + 1.2, 320, 6);
  // the bell jar on the bench: its base plate, the glass, its knob, the hose away to the pump
  { const x = 127, y = B - 2.4; rr(c, x - 24, y - 3, 48, 3, 0.6, lg(c, 0, y - 3, 0, y, [0, '#b4bbc2'], [1, '#7d848c']), OUT, 0.35);
    c.strokeStyle = '#1c1d20'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 24, y - 1.4); c.bezierCurveTo(x - 40, y - 1, x - 30, y - 12, x - 60, y - 8); c.stroke();
    c.beginPath(); c.moveTo(x - 20, y - 3); c.lineTo(x - 20, y - 32); c.quadraticCurveTo(x - 20, y - 52, x, y - 52); c.quadraticCurveTo(x + 20, y - 52, x + 20, y - 32); c.lineTo(x + 20, y - 3); c.closePath();
    c.fillStyle = lg(c, x - 20, 0, x + 20, 0, [0, 'rgba(225,240,246,0.55)'], [0.3, 'rgba(200,222,232,0.12)'], [0.8, 'rgba(190,214,226,0.16)'], [1, 'rgba(225,240,246,0.6)']); c.fill(); c.strokeStyle = 'rgba(70,90,100,0.85)'; c.lineWidth = 0.6; c.stroke();
    el(c, x, y - 55, 4, 3, 'rgba(215,232,240,0.85)', 'rgba(70,90,100,0.85)', 0.4); line(c, x - 15, y - 42, x - 15, y - 9, 'rgba(255,255,255,0.6)', 1.2);
    if (hd) { c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1.6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 16.4, y - 12); c.quadraticCurveTo(x - 18, y - 42, x - 6, y - 48.6); c.stroke(); c.lineCap = 'butt'; rr(c, x - 9, y - 46, 15, 1.8, 0.8, 'rgba(244,252,240,0.6)'); } }
  // the wall calendar: a red strip, two weeks of blank days
  { const [x, y, w, h] = P.cal; rr(c, x + 1, y + 1.2, w, h, 0.6, 'rgba(0,0,0,0.2)'); rr(c, x, y, w, h, 0.6, '#f6f5ee', '#6f7773', 0.4); rr(c, x, y, w, 11, 0.6, '#c0303a'); el(c, x + w / 2, y - 1, 1.3, 1.3, '#3a3c48');
    for (let i = 8; i < w - 4; i += 7.6) el(c, x + i, y + 1.6, 0.9, 1.1, '#f6f5ee');
    for (let k = 0; k < 14; k++) { const [cx, cy, cw, ch] = calCell(k); rr(c, cx, cy, cw, ch, 0.4, k % 7 > 4 ? '#e9e3dc' : '#eceee8', 'rgba(110,118,114,0.7)', 0.25); } }
  // the trolley: a steel top, its legs, a lower shelf
  rr(c, 96, T0 + 22, 152, 2.4, 0.4, '#7d848c', OUT, 0.3); for (const x of [102, 240]) { line(c, x, T0 + 3, x, 180, OUT, 3.6); line(c, x, T0 + 3, x, 180, '#aab1b8', 2.6); }
  rr(c, 92, T0, 160, 4.2, 0.8, lg(c, 0, T0, 0, T0 + 4.2, [0, '#e4e8ec'], [0.4, '#b4bbc2'], [1, '#7d848c']), OUT, 0.4); c.fillStyle = lg(c, 0, T0 + 4.2, 0, T0 + 12, [0, 'rgba(0,0,0,0.3)'], [1, 'rgba(0,0,0,0)']); c.fillRect(94, T0 + 4.2, 156, 8);
  // the casting stand on it: a base, a rod, a boss and its arm; the casting tube, cut away, dark inside until the mix is in it
  { const x = P.x, y = P.y, w = P.w, h = P.h; if (hd) el(c, x + 12, T0 + 0.6, 38, 1.6, 'rgba(0,0,0,0.25)');
    rr(c, x - 22, y - 0.6, 62, 2.8, 0.6, lg(c, 0, y - 0.6, 0, y + 2.2, [0, '#565c66'], [1, '#2c3038']), OUT, 0.35);
    line(c, x + 30, y - 0.6, x + 30, y - 96, OUT, 3); line(c, x + 30, y - 0.6, x + 30, y - 96, '#aab1b8', 2); line(c, x + 29.4, y - 2, x + 29.4, y - 95, 'rgba(255,255,255,0.5)', 0.4);
    rr(c, x + 26.6, y - 40, 6.8, 7, 1, '#3a3f4a', OUT, 0.3); rr(c, x + w / 2 + 2.4, y - 38, 16, 3, 0.6, '#565c66', OUT, 0.3); el(c, x + 35.4, y - 36.5, 2, 2, '#1c1d20', OUT, 0.25);
    rr(c, x - w / 2 - 2.6, y - h - 1, w + 5.2, h + 1, 1, lg(c, x - w / 2 - 2.6, 0, x + w / 2 + 2.6, 0, [0, '#efe6cf'], [0.5, '#d8cba8'], [1, '#a3966f']), OUT, 0.4);
    rr(c, x - w / 2, y - h, w, h - 2.4, 0.3, lg(c, 0, y - h, 0, y, [0, '#34312e'], [1, '#1c1a18'])); rr(c, x - w / 2, y - 2.4, w, 2.4, 0, '#8a7f60');
    rr(c, x - w / 2 - 3.6, y - 40.4, w + 7.2, 5, 1, lg(c, 0, y - 40.4, 0, y - 35.4, [0, '#6a707a'], [1, '#3a3f4a']), OUT, 0.3); }
  c.fillStyle = rg(c, 165, 100, 40, 240, [0, 'rgba(0,0,0,0)'], [1, hd ? 'rgba(8,12,20,0.45)' : 'rgba(8,12,20,0.28)']); c.fillRect(0, 0, 320, 180);
}

/** Act two's stand, the game's own, `STAND.wide` units across: a concrete apron under a grey sky, a dark shed wall behind it (so the plume reads), blue steel trestles (R4b, R4d) and the rail the booster lies on; the booster, its plume and its cut-away are drawn by the scene. */
export function standBg(c: C2, hd: boolean) {
  const r = rng(71), F = STAND.floor, HZ = STAND.horizon, Wd = STAND.wide, ry = STAND.rail;
  c.fillStyle = lg(c, 0, 0, 0, 30, [0, '#8fa0ae'], [1, '#c6cfd2']); c.fillRect(0, 0, Wd, 30);
  for (let i = 0; i < 8; i++) el(c, r() * Wd, 4 + r() * 16, 30 + r() * 40, 3 + r() * 5, 'rgba(240,243,244,0.3)');
  // the shed: a long dark wall of ribbed sheet, a gutter, a big sliding door shut, a personnel door
  c.fillStyle = lg(c, 0, 16, 0, HZ, [0, '#2f3d39'], [1, '#1d2623']); c.fillRect(0, 16, Wd, HZ - 16); rr(c, 0, 14.6, Wd, 2, 0, '#56635f');
  for (let x = 0; x < Wd; x += 2.6) line(c, x, 17, x, HZ, 'rgba(8,12,10,0.33)', 0.5); for (let x = 1.3; x < Wd; x += 2.6) line(c, x, 17, x, HZ, 'rgba(150,170,162,0.06)', 0.4);
  rr(c, 18, 30, 70, HZ - 30, 0.3, 'rgba(18,24,22,0.5)', 'rgba(8,10,10,0.6)', 0.4); line(c, 53, 30, 53, HZ, 'rgba(8,10,10,0.6)', 0.4); rr(c, 14, 28.4, 78, 1.6, 0, '#3d4a46');
  rr(c, 398, 56, 12, HZ - 56, 0.3, '#34434a', 'rgba(8,10,10,0.6)', 0.3);
  for (let i = 0; i < 20; i++) rr(c, r() * Wd, 20 + r() * 50, 1.6, 6 + r() * 16, 0, 'rgba(120,96,70,0.07)');
  c.fillStyle = lg(c, 0, HZ - 10, 0, HZ, [0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.3)']); c.fillRect(0, HZ - 10, Wd, 10);
  c.fillStyle = lg(c, 0, HZ, 0, 180, [0, '#a2a39c'], [1, '#6d6e69']); c.fillRect(0, HZ, Wd, 180 - HZ); for (let x = -20; x < Wd + 60; x += 62) line(c, x, HZ, x - 44, 180, 'rgba(60,62,58,0.35)', 0.4); line(c, 0, F + 8, Wd, F + 8, 'rgba(60,62,58,0.25)', 0.4);
  for (let i = 0; i < 46; i++) el(c, r() * Wd, HZ + 6 + r() * 90, 4 + r() * 12, 0.5 + r(), 'rgba(0,0,0,0.08)');
  for (let i = 0; i < 26; i++) el(c, 318 + r() * 110, HZ + 2 + r() * 30, 8 + r() * 14, 1 + r() * 2, 'rgba(15,15,16,0.14)');   // scorched downrange
  // sandbags far down the nozzle's line, and the trestles under the rail
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5 - j; i++) rr(c, 392 + i * 6.4 + j * 3.2, F - 3.4 - j * 3, 6, 3, 1.3, j % 2 ? '#a8946a' : '#b7a377', OUT, 0.2);
  const blue = (x: number) => lg(c, x - 1, 0, x + 1, 0, [0, '#3f7fd0'], [1, '#234f92']);
  for (const x of [104, 170, 236, 298]) { if (hd) el(c, x, F + 0.8, 13, 1.6, 'rgba(0,0,0,0.22)'); poly(c, [x - 9, F, x - 7, F, x - 0.4, ry + 2.4, x - 1.6, ry + 2.4], blue(x), OUT, 0.25); poly(c, [x + 9, F, x + 7, F, x + 0.4, ry + 2.4, x + 1.6, ry + 2.4], blue(x), OUT, 0.25); line(c, x - 5, F - 9, x + 5, F - 9, '#234f92', 0.9); rr(c, x - 11, F - 0.6, 22, 1.4, 0.2, '#234f92', OUT, 0.2); }
  rr(c, 84, ry, 228, 2.6, 0.3, lg(c, 0, ry, 0, ry + 2.6, [0, '#4a8ae0'], [0.4, '#2f63b4'], [1, '#1d3f78']), OUT, 0.25); for (let x = 90; x < 310; x += 12) el(c, x, ry + 1.3, 0.45, 0.45, '#16233c');   // the rail the booster lies on, whatever its length
  if (hd) { c.fillStyle = lg(c, 0, F - 1, 0, F + 7, [0, 'rgba(0,0,0,0)'], [0.3, 'rgba(0,0,0,0.14)'], [1, 'rgba(0,0,0,0)']); c.fillRect(88, F - 1, 222, 8); }
}

/** The turn's first picture: the safe close up, its door open (Metro: the bar is kept in a safe). Thick steel walls, a shelf, and on two blocks on it the bendy, mouse-grey bar, sagging a little between them. The safe is the game's own. */
export function safeBg(c: C2, hd: boolean) {
  const r = rng(97), X = 22, Y = 8, Wd = 130, Hh = 118, T0 = 11;
  c.fillStyle = lg(c, 0, 0, 0, 128, [0, '#9aa19c'], [1, '#727974']); c.fillRect(0, 0, 320, 128); c.fillStyle = lg(c, 0, 128, 0, 180, [0, '#59605b'], [1, '#3a3f3c']); c.fillRect(0, 128, 320, 52); rr(c, 0, 126.4, 320, 1.8, 0, '#858c87');
  rr(c, 232, 0, 60, 126, 0, 'rgba(232,236,230,0.16)'); for (let x = 232; x < 292; x += 20) line(c, x, 0, x, 126, 'rgba(70,78,74,0.25)', 0.4);   // a bench's doors, out of focus, beyond
  el(c, X + Wd / 2 + 16, 128.6, Wd * 0.72, 4, 'rgba(0,0,0,0.32)');
  // the body: steel a hand thick, its inside dark
  rr(c, X, Y, Wd, Hh, 2.4, lg(c, X, 0, X + Wd, 0, [0, '#7d858d'], [0.5, '#666d75'], [1, '#4d535a']), OUT, 0.6);
  rr(c, X + T0, Y + T0, Wd - 2 * T0, Hh - 2 * T0, 0.8, lg(c, 0, Y, 0, Y + Hh, [0, '#30343a'], [1, '#15171a']), OUT, 0.4);
  poly(c, [X + 2, Y + 2, X + T0, Y + T0, X + T0, Y + Hh - T0, X + 2, Y + Hh - 2], 'rgba(0,0,0,0.2)'); poly(c, [X + 2, Y + 2, X + Wd - 2, Y + 2, X + Wd - T0, Y + T0, X + T0, Y + T0], 'rgba(255,255,255,0.12)');
  poly(c, [X + Wd - 2, Y + 2, X + Wd - T0, Y + T0, X + Wd - T0, Y + Hh - T0, X + Wd - 2, Y + Hh - 2], 'rgba(255,255,255,0.07)'); poly(c, [X + 2, Y + Hh - 2, X + T0, Y + Hh - T0, X + Wd - T0, Y + Hh - T0, X + Wd - 2, Y + Hh - 2], 'rgba(0,0,0,0.28)');
  for (const yy of [Y + 30, Y + 59, Y + 88]) rr(c, X + Wd - T0 + 2.4, yy - 4, 5, 8, 1, '#1b1d21', OUT, 0.2);   // where the door's bolts go home
  for (let i = 0; i < (hd ? 260 : 90); i++) rr(c, X + r() * Wd, Y + r() * Hh, 0.6 + r() * 2.4, 0.3, 0, 'rgba(255,255,255,0.035)');
  // the shelf, the two blocks, the bar
  const sy = Y + 64; rr(c, X + T0, sy, Wd - 2 * T0, 3, 0, lg(c, 0, sy, 0, sy + 3, [0, '#5a616a'], [1, '#30343a']), OUT, 0.3); c.fillStyle = lg(c, 0, sy + 3, 0, sy + 16, [0, 'rgba(0,0,0,0.5)'], [1, 'rgba(0,0,0,0)']); c.fillRect(X + T0, sy + 3, Wd - 2 * T0, 13);
  const [b0, b1, by] = SAFE.bar; for (const bx of [b0 + 4, b1 - 4]) rr(c, bx - 4, sy - 3.6, 8, 3.6, 0.3, lg(c, 0, sy - 3.6, 0, sy, [0, '#a57c4a'], [1, '#6f4f2a']), OUT, 0.3);
  const bar = (dy: number) => { c.beginPath(); c.moveTo(b0, by + dy); c.quadraticCurveTo((b0 + b1) / 2, by + dy + 4.2, b1, by + dy); };
  c.lineCap = 'round'; bar(0); c.strokeStyle = OUT; c.lineWidth = 7.4; c.stroke(); c.strokeStyle = '#8d8a90'; c.lineWidth = 6.2; c.stroke(); bar(1.5); c.strokeStyle = 'rgba(70,66,72,0.5)'; c.lineWidth = 2.4; c.stroke(); bar(-1.7); c.strokeStyle = 'rgba(208,205,212,0.6)'; c.lineWidth = 1.1; c.stroke(); c.lineCap = 'butt';
  for (let i = 0; i < 110; i++) { const u = r(), x = b0 - 1 + u * (b1 - b0 + 2), yy = by + 4.2 * 2 * u * (1 - u) + (r() - 0.5) * 5; rr(c, x, yy, 0.5, 0.5, 0, r() < 0.4 ? 'rgba(236,234,240,0.8)' : 'rgba(60,58,64,0.5)'); }
  // the door, swung wide: a slab with its handle and its dial, and its bolts along the edge
  const DX = X + Wd; poly(c, [DX, Y, DX + 50, Y - 7, DX + 50, Y + Hh + 12, DX, Y + Hh], lg(c, DX, 0, DX + 50, 0, [0, '#5f666f'], [1, '#8a919a']), OUT, 0.6); poly(c, [DX + 50, Y - 7, DX + 58, Y - 5, DX + 58, Y + Hh + 9, DX + 50, Y + Hh + 12], lg(c, DX + 50, 0, DX + 58, 0, [0, '#a0a7b0'], [1, '#6a7179']), OUT, 0.5);
  for (const yy of [Y + 28, Y + 58, Y + 90]) rr(c, DX + 53, yy - 3, 6.4, 6, 1.2, lg(c, 0, yy - 3, 0, yy + 3, [0, '#eef1f4'], [1, '#8b939b']), OUT, 0.25);
  for (const yy of [Y + 16, Y + Hh - 14]) rr(c, DX - 2.4, yy - 6, 4.8, 12, 1.6, lg(c, DX - 2.4, 0, DX + 2.4, 0, [0, '#9aa1a8'], [1, '#4b5158']), OUT, 0.3);
  { const cx = DX + 25, cy = Y + 40; el(c, cx, cy, 10.5, 12, lg(c, 0, cy - 12, 0, cy + 12, [0, '#e4e8ec'], [1, '#8b939b']), OUT, 0.4); el(c, cx, cy, 8, 9.2, '#23262b'); for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; line(c, cx + Math.cos(a) * 6.2, cy + Math.sin(a) * 7.1, cx + Math.cos(a) * (k % 5 ? 7.2 : 7.8), cy + Math.sin(a) * (k % 5 ? 8.3 : 9), '#d7dbe0', k % 5 ? 0.3 : 0.6); } el(c, cx, cy, 3.4, 3.9, lg(c, 0, cy - 4, 0, cy + 4, [0, '#f2f4f6'], [1, '#9aa1a8']), OUT, 0.3); poly(c, [cx - 1.2, cy - 13.6, cx + 1.2, cy - 13.6, cx, cy - 11.4], '#c0303a'); }
  { const cx = DX + 26, cy = Y + 78; for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5; line(c, cx, cy, cx + Math.cos(a) * 11, cy + Math.sin(a) * 12.6, OUT, 3); line(c, cx, cy, cx + Math.cos(a) * 11, cy + Math.sin(a) * 12.6, '#c9ced4', 2); el(c, cx + Math.cos(a) * 11, cy + Math.sin(a) * 12.6, 2.2, 2.4, '#e4e8ec', OUT, 0.3); } el(c, cx, cy, 4, 4.6, lg(c, 0, cy - 4.6, 0, cy + 4.6, [0, '#f2f4f6'], [1, '#8b939b']), OUT, 0.35); }
  c.fillStyle = rg(c, 150, 70, 30, 250, [0, 'rgba(0,0,0,0)'], [1, hd ? 'rgba(6,8,12,0.55)' : 'rgba(6,8,12,0.35)']); c.fillRect(0, 0, 320, 180);
  if (hd) { c.fillStyle = rg(c, (b0 + b1) / 2, by - 6, 4, 60, [0, 'rgba(244,250,240,0.22)'], [1, 'rgba(244,250,240,0)']); c.fillRect(X, Y, Wd, Hh); poly(c, [X + 14, Y + 3, X + 40, Y + 3, X + 30, Y + 9.6, X + 12, Y + 9.6], 'rgba(255,255,255,0.14)'); }
}

// ------------------------------------------------------------------ the section through the grain
/** Colours of the section, as [r, g, b] 0..255. */
const hot = (k: number): [number, number, number] => [255, 120 + 135 * k, 40 + 200 * k * k];
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/**
 * Paints the solid grain's cross-section into `img` (G × G, the field's own grid) with web `w` burnt (m; −1 before it is lit):
 * the core hollow and dark, what has burnt as hot gas, the flame front bright, the propellant mouse-grey with its sparkle, the
 * voids as dark holes, and outside the grain the liner and the case. `out`: the burn is over, and what is left is a
 * charred, empty case. Edges are blended over a cell, so a star's points are not stair-stepped.
 */
export function paintSection(img: ImageData, g: Geo, rc: number, w: number, voids: Void[], t: number, out = false) {
  const G = g.G, d = img.data, lit = w >= 0 && !out, half = G / 2, edge = g.cell * 1.6, wr = w >= 0 ? w : 0;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = (j * G + i) * 4, f = g.field[j * G + i], x = i + 0.5 - half, y = j + 0.5 - half, q = Math.hypot(x, y) / half;
    if (q > 1.0) { d[k + 3] = 0; continue; }   // outside the grain: the scene draws the liner and the case round the picture
    // the hollow: the core cold, hot gas while it burns, soot when it is over
    let R: number, Gc: number, B: number;
    if (out) { const n = ((i * 131 + j * 71) % 53) / 53, ember = ((i * 37 + j * 91) % 211) === 0 ? 0.5 + 0.5 * Math.sin(t * 5 + i) : 0; R = 26 + 16 * n + 150 * ember; Gc = 23 + 13 * n + 50 * ember; B = 22 + 11 * n; if (f > wr - g.cell * 3) { R += 14; Gc += 10; B += 8; } }
    else if (!lit) { const s = 16 + 26 * q; R = s; Gc = s; B = s + 6; if (f > -edge) { R += 40; Gc += 38; B += 36; } }
    else { const age = clamp01((w - Math.max(f, 0)) / 0.006), fl = 0.5 + 0.5 * Math.sin(t * 23 + i * 0.7 + j * 1.3), c = hot(clamp01(1 - age * 0.75 + 0.12 * fl - 0.25 * (1 - q))); R = c[0]; Gc = c[1]; B = c[2]; }
    const s = f >= 1e8 ? 0 : clamp01(0.5 + (f - wr) / g.cell);   // how much of this cell is still propellant
    if (s > 0) {
      const n = ((i * 7919 + j * 104729) % 97) / 97, sp = ((i * 31 + j * 17) % 23) === 0 ? 30 : 0; let pr = 137 + n * 14 + sp, pg = 134 + n * 13 + sp, pb = 140 + n * 14 + sp;   // mouse-grey, with the glint of its metal powder
      if (lit) { const near = clamp01(1 - (f - w) / 0.0016); pr += (255 - pr) * near * 0.8; pg += (190 - pg) * near * 0.7; pb += (90 - pb) * near * 0.5; }
      else if (out) { pr *= 0.4; pg *= 0.36; pb *= 0.34; }
      else if (f < edge) { pr *= 0.82; pg *= 0.82; pb *= 0.82; }
      R += (pr - R) * s; Gc += (pg - Gc) * s; B += (pb - B) * s;
    }
    d[k] = R; d[k + 1] = Gc; d[k + 2] = B; d[k + 3] = 255 * clamp01((1 - q) * half + 0.5);
  }
  // the voids: dark holes until the front reaches them, bright as it does
  if (!out) for (const v of voids) { const ci = (v.x + rc) / g.cell, cj = (v.y + rc) / g.cell, rr2 = Math.max(2.4, v.r / g.cell), f = g.field[Math.min(G - 1, Math.max(0, Math.floor(cj))) * G + Math.min(G - 1, Math.max(0, Math.floor(ci)))];
    if (lit && f < w - v.r) continue; const fire = lit && f < w + v.r;
    for (let j = Math.floor(cj - rr2); j <= cj + rr2; j++) for (let i = Math.floor(ci - rr2); i <= ci + rr2; i++) { if (i < 0 || j < 0 || i >= G || j >= G || Math.hypot(i + 0.5 - ci, j + 0.5 - cj) > rr2) continue; const k = (j * G + i) * 4; d[k] = fire ? 255 : 30; d[k + 1] = fire ? 236 : 28; d[k + 2] = fire ? 170 : 32; } }
}
/**
 * Paints the hybrid grain's cross-section (N × N pixels): pale fuel in a black carbon case, its ports at radius `r` (m), burning
 * into one another as they open, glowing when `lit`, sooted when `after` a firing; a faint ring where the flame would be at the case.
 */
export function paintPorts(img: ImageData, N: number, rg0: number, centres: [number, number][], r: number, r0: number, lit: boolean, t: number, rCase: number, after = false) {
  const d = img.data, half = N / 2, m = rg0 / half;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4, x = (i + 0.5 - half) * m, y = (j + 0.5 - half) * m, q = Math.hypot(x, y) / rg0;
    if (q > 1.0) { d[k + 3] = 0; continue; }   // outside the grain: the scene draws the liner and the carbon case round the picture
    let dm = 1e9; for (const [cx, cy] of centres) dm = Math.min(dm, Math.hypot(x - cx, y - cy));
    let R: number, Gc: number, B: number;
    if (lit) { const fl = 0.5 + 0.5 * Math.sin(t * 19 + i * 0.9 + j * 1.1), c = hot(clamp01(0.35 + 0.65 * clamp01(dm / r) ** 3 + 0.1 * fl)); R = c[0]; Gc = c[1]; B = c[2]; }
    else if (after) { const n = ((i * 131 + j * 71) % 53) / 53; R = 30 + 14 * n; Gc = 25 + 11 * n; B = 23 + 9 * n; }
    else { const s = 14 + 30 * clamp01(dm / r); R = s; Gc = s; B = s + 5; }
    if (!lit && Math.abs(dm - r0) < m * 0.9 && dm < r - m) { R += 26; Gc += 26; B += 26; }   // where the port began
    const s = clamp01(0.5 + (dm - r) / m);
    if (s > 0) { const n = ((i * 7919 + j * 104729) % 89) / 89; let pr = 226 + n * 10, pg = 212 + n * 10, pb = 176 + n * 12;   // the fuel: pale and waxy
      if (lit) { const near = clamp01(1 - (dm - r) / (rg0 * 0.035)); pr += (255 - pr) * near; pg += (170 - pg) * near * 0.8; pb += (60 - pb) * near * 0.8; }
      else if (after) { const near = clamp01(1 - (dm - r) / (rg0 * 0.05)); pr *= 1 - 0.7 * near; pg *= 1 - 0.74 * near; pb *= 1 - 0.76 * near; }
      if (Math.abs(dm - rCase) < m * 0.8) { pr *= 0.84; pg *= 0.74; pb *= 0.66; }
      R += (pr - R) * s; Gc += (pg - Gc) * s; B += (pb - B) * s; }
    d[k] = R; d[k + 1] = Gc; d[k + 2] = B; d[k + 3] = 255 * clamp01((1 - q) * half + 0.5);
  }
}
