// The `grain` mechanic's pictures in 2D (SD and HD), drawn with the canvas helpers from the level's reference sheet
// (docs/research/the-grey-bar.md): the laboratory at Parnell, the game's own test cell, and act two's stand with the
// booster on it; and the section through the grain, painted from the rules' own distance field (model.ts `Geo`), so the
// picture and the curve cannot disagree. All are 320 × 180 units, the scene's screen.
//
// Kept generic: no real laboratory, product or person other than Peter Beck is recognisable; the chemists down the
// hallway are a door, and nobody else is drawn. No words are drawn at all.
import { C2, line, poly, lg, rg, el, rr, rng, OUT, drawPeter } from '../art';
import type { Geo, Void } from './model';

/** Where things are on the screen (units): the section's disc, the lab's bench line and floor, the egg on the shelf, the safe. */
export const DISC = { x: 56, y: 86, r: 40 };
export const LAB = { floor: 108, bench: 89, peter: 202, safe: [216, 78, 23, 30] as const, pack: { x: 157, y: 49.5, r: 9 }, mould: { x: 169.8, y: 98 }, pour: 180 };
/** The test cell: the motor's axis, where its head end butts on the load cell, and units to the metre (1 unit = 5 mm). */
export const CELL = { y: 72, x0: 112, k: 200 };
/** Act two's stand: the booster's axis, the nozzle's exit plane, units to the metre along it and (`kr`, drawn three times as wide as it is, so its inside reads) across it. */
export const STAND = { y: 64, x1: 250, k: 36, kr: 110, floor: 104, rail: 74.4 };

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
  // the safe (Metro: the bar is kept in a safe): grey steel, its door ajar, a handle and a dial; inside on a shelf, the little grey bar
  { const [x, y, w, h] = LAB.safe; rr(c, x, y, w, h, 0.8, lg(c, x, 0, x + w, 0, [0, '#6f767e'], [1, '#4b5158']), OUT, 0.4); rr(c, x + 1.6, y + 1.6, w - 3.2, h - 3.2, 0.4, '#1d2024');
    rr(c, x + 2.4, y + 15, w - 4.8, 0.9, 0, '#3a3f46'); rr(c, x + 5, y + 12.6, 11, 2.4, 0.9, lg(c, 0, y + 12.6, 0, y + 15, [0, '#a29a9c'], [1, '#6f686a']), OUT, 0.2);
    poly(c, [x + w, y, x + w + 9, y + 2.4, x + w + 9, y + h + 1.6, x + w, y + h], lg(c, x + w, 0, x + w + 9, 0, [0, '#59606a'], [1, '#868d96']), OUT, 0.4); el(c, x + w + 5.4, y + 13, 1.7, 2.1, '#c9ced4', OUT, 0.25); line(c, x + w + 5.4, y + 17, x + w + 5.4, y + 22, '#c9ced4', 1); }
  // right: the door to the corridor (the chemists who helped were down the end of the hallway), the parcel on the safe, a yellow cabinet (R3c, with no lettering)
  rr(c, 254, 52, 28, F - 52, 0.6, lg(c, 254, 0, 282, 0, [0, '#8f6f46'], [1, '#a98456']), '#5a4428', 0.6); rr(c, 258.5, 57, 8, 20, 0.5, lg(c, 0, 57, 0, 77, [0, '#f3f1df'], [1, '#d9d4b4']), '#5a4428', 0.4);
  line(c, 262.5, 57.5, 262.5, 76.5, 'rgba(120,110,80,0.4)', 0.3); rr(c, 276, 82, 3.6, 1.2, 0.4, '#c9ced4', OUT, 0.2); rr(c, 251.8, 49.8, 32.4, 2.2, 0.3, '#b7beb8'); rr(c, 251.8, 52, 2.2, F - 52, 0, '#b7beb8'); rr(c, 282, 52, 2.2, F - 52, 0, '#b7beb8');
  { const x = 219, y = LAB.safe[1]; rr(c, x, y - 10, 15, 10, 0.4, lg(c, 0, y - 10, 0, y, [0, '#c49a62'], [1, '#9c7646']), OUT, 0.3); line(c, x, y - 6.4, x + 15, y - 6.4, 'rgba(90,60,30,0.5)', 0.3); rr(c, x + 6, y - 10, 3, 10, 0, 'rgba(232,214,170,0.75)');
    for (let k = 0; k < 5; k++) { rr(c, x + 0.6 + k * 3, y - 10, 1.5, 0.9, 0, k % 2 ? '#2f5fb0' : '#c0303a'); } rr(c, x + 9.6, y - 5, 4.4, 3.2, 0.2, '#f1eee2', OUT, 0.15); }
  rr(c, 288, 58, 28, F - 58, 0.8, lg(c, 288, 0, 316, 0, [0, '#f0cf3a'], [1, '#c9a51e']), OUT, 0.4); rr(c, 290, 60, 24, F - 62, 0.5, undefined, 'rgba(120,90,10,0.6)', 0.4); rr(c, 293, 74, 7, 4.4, 0.6, '#1c1d20'); rr(c, 291, 88, 22, 9, 0.3, 'rgba(245,238,200,0.9)'); poly(c, [299, 96, 302, 90.6, 305, 96], '#f0cf3a', OUT, 0.25);
  // shade: the room falls away from the tubes
  c.fillStyle = lg(c, 0, 0, 0, 180, [0, 'rgba(10,14,18,0.0)'], [0.55, 'rgba(10,14,18,0.0)'], [1, 'rgba(10,14,18,0.35)']); c.fillRect(0, 0, 320, 180);
  if (hd) { c.fillStyle = rg(c, 160, 60, 20, 230, [0, 'rgba(0,0,0,0)'], [1, 'rgba(8,12,20,0.4)']); c.fillRect(0, 0, 320, 180); }
}

/** The game's own test cell (no source says where the 2008 firings were held): block walls, a steel rail on a concrete plinth, the thrust block and its load cell (R4e), a deflector, a lamp. The motor and its plume are drawn by the scene. */
export function cellBg(c: C2, hd: boolean) {
  const r = rng(53);
  c.fillStyle = lg(c, 0, 0, 0, 112, [0, '#3d4146'], [1, '#55595d']); c.fillRect(0, 0, 320, 112);
  for (let y = 4; y < 112; y += 9) { line(c, 0, y, 320, y, 'rgba(20,22,26,0.5)', 0.35); for (let x = ((y / 9) % 2) * 9; x < 320; x += 18) line(c, x, y, x, y + 9, 'rgba(20,22,26,0.4)', 0.3); }
  c.fillStyle = lg(c, 0, 62, 0, 112, [0, 'rgba(20,24,30,0)'], [1, 'rgba(20,24,30,0.45)']); c.fillRect(0, 62, 320, 50);
  // soot fanned out on the wall and the deflector plate downrange
  for (let i = 0; i < 18; i++) el(c, 262 + r() * 58, 56 + r() * 34, 6 + r() * 12, 4 + r() * 7, 'rgba(12,12,14,0.07)');
  poly(c, [298, 44, 320, 38, 320, 112, 305, 112], lg(c, 298, 0, 320, 0, [0, '#6a7078'], [0.5, '#4b5158'], [1, '#34383e']), OUT, 0.4); for (let i = 0; i < 7; i++) line(c, 302 + i * 2.6, 60 + r() * 20, 304 + i * 2.6, 96 + r() * 10, 'rgba(14,14,16,0.35)', 1.6);   // the blast deflector, sooted
  c.fillStyle = lg(c, 0, 112, 0, 180, [0, '#4a4b4c'], [1, '#2c2d2e']); c.fillRect(0, 112, 320, 68);
  // the plinth and the rail on it
  rr(c, 92, 92, 180, 22, 0.6, lg(c, 0, 92, 0, 114, [0, '#8d8f8c'], [1, '#5f615f']), OUT, 0.4); for (let i = 0; i < 16; i++) el(c, 100 + r() * 164, 96 + r() * 16, 3 + r() * 6, 0.5 + r(), 'rgba(0,0,0,0.12)');
  rr(c, 96, 86, 172, 3, 0.2, lg(c, 0, 86, 0, 89, [0, '#aab0b6'], [1, '#6b7178']), OUT, 0.3); rr(c, 100, 89, 164, 3, 0, '#4b5158'); for (let x = 104; x < 264; x += 20) el(c, x, 90.5, 0.8, 0.8, '#1c1d20');
  // the thrust block: a thick steel plate, braced, and the load cell on its face
  rr(c, 96, 56, 7, 30, 0.4, lg(c, 96, 0, 103, 0, [0, '#59606a'], [1, '#7f8690']), OUT, 0.4); poly(c, [96, 60, 88, 86, 96, 86], '#4b5158', OUT, 0.3);
  rr(c, 103, CELL.y - 3.4, CELL.x0 - 103 - 0.6, 6.8, 0.6, lg(c, 0, CELL.y - 3.4, 0, CELL.y + 3.4, [0, '#e2e6ea'], [1, '#8a9098']), OUT, 0.3); line(c, 105, CELL.y + 3.4, 100, 86, '#1c1d20', 0.5);
  // a warning lamp on the wall (the scene lights it), a cable tray
  rr(c, 126, 22, 5, 2, 0.3, '#2a2c30'); el(c, 128.5, 20, 2.6, 2.6, '#5a1c18', OUT, 0.3); rr(c, 0, 34, 250, 1.6, 0, '#2a2c30'); for (let x = 6; x < 250; x += 14) line(c, x, 35.6, x, 38, '#2a2c30', 0.4);
  c.strokeStyle = '#17181b'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(100, 86); c.bezierCurveTo(70, 100, 60, 60, 40, 36); c.stroke();
  if (hd) { c.fillStyle = rg(c, 190, 74, 10, 220, [0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.5)']); c.fillRect(0, 0, 320, 180); }
}

/** Act two's stand, the game's own: a concrete apron under a grey sky, a low tree line, two blue steel trestles (R4b, R4d) and a thrust frame; the booster, its plume and its cut-away are drawn by the scene. */
export function standBg(c: C2, hd: boolean) {
  const r = rng(71), F = STAND.floor;
  c.fillStyle = lg(c, 0, 0, 0, 84, [0, '#8fa0ae'], [0.6, '#c3ccd0'], [1, '#d9dcd4']); c.fillRect(0, 0, 320, 84);
  for (let i = 0; i < 9; i++) el(c, r() * 320, 10 + r() * 40, 30 + r() * 40, 4 + r() * 6, 'rgba(240,243,244,0.3)');
  { c.beginPath(); c.moveTo(0, 84); let y = 76; for (let x = 0; x <= 320; x += 4) { y += (r() - 0.5) * 3; y = Math.max(70, Math.min(80, y)); c.lineTo(x, y); } c.lineTo(320, 84); c.closePath(); c.fillStyle = lg(c, 0, 70, 0, 84, [0, '#4f6152'], [1, '#3b4a40']); c.fill(); }
  rr(c, 0, 80, 320, 5, 0, '#6d745f');   // a strip of grass before the apron
  c.fillStyle = lg(c, 0, 84, 0, 180, [0, '#a2a39c'], [1, '#6d6e69']); c.fillRect(0, 84, 320, 96); for (let x = -20; x < 340; x += 62) line(c, x, 84, x - 40, 180, 'rgba(60,62,58,0.35)', 0.4); line(c, 0, 104, 320, 104, 'rgba(60,62,58,0.25)', 0.4);
  for (let i = 0; i < 30; i++) el(c, r() * 320, 90 + r() * 80, 4 + r() * 12, 0.5 + r(), 'rgba(0,0,0,0.08)');
  for (let i = 0; i < 14; i++) el(c, 276 + r() * 44, 88 + r() * 26, 8 + r() * 12, 1 + r() * 2, 'rgba(15,15,16,0.14)');   // scorched downrange
  // sandbags behind the nozzle's line, and the trestles
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5 - j; i++) rr(c, 292 + i * 6.4 + j * 3.2 - 18, F - 3.4 - j * 3, 6, 3, 1.3, j % 2 ? '#a8946a' : '#b7a377', OUT, 0.2);
  const blue = (x: number) => lg(c, x - 1, 0, x + 1, 0, [0, '#3f7fd0'], [1, '#234f92']);
  const ry = STAND.rail;
  for (const x of [118, 180, 240]) { poly(c, [x - 9, F, x - 7, F, x - 0.4, ry + 2.4, x - 1.6, ry + 2.4], blue(x), OUT, 0.25); poly(c, [x + 9, F, x + 7, F, x + 0.4, ry + 2.4, x + 1.6, ry + 2.4], blue(x), OUT, 0.25); line(c, x - 5.4, F - 11, x + 5.4, F - 11, '#234f92', 0.9); rr(c, x - 11, F - 0.6, 22, 1.4, 0.2, '#234f92', OUT, 0.2); }
  rr(c, 96, ry, 160, 2.6, 0.3, lg(c, 0, ry, 0, ry + 2.6, [0, '#4a8ae0'], [0.4, '#2f63b4'], [1, '#1d3f78']), OUT, 0.25); for (let x = 102; x < 254; x += 12) el(c, x, ry + 1.3, 0.45, 0.45, '#16233c');   // the rail the booster lies on, whatever its length
  if (hd) { c.fillStyle = rg(c, 170, 70, 30, 240, [0, 'rgba(0,0,0,0)'], [1, 'rgba(10,14,24,0.35)']); c.fillRect(0, 0, 320, 180); }
}

/** Peter with the bar: both hands out in plastic gloves (Metro: he handles it in gloves, because it is toxic), the bendy mouse-grey bar between them. On his usual 24 × 34 canvas. */
export function peterBar(c: C2, bar: boolean, A = 1.1) {
  drawPeter(c, 0.1, '', 0, 0, { arms: A });
  const hy = 18 + Math.cos(A) * 5.6 + 0.5, hx = [8.4 + Math.sin(A) * 5.6, 15.6 + Math.sin(A) * 5.6];
  if (bar) { c.strokeStyle = OUT; c.lineWidth = 2.1; c.lineCap = 'round'; c.beginPath(); c.moveTo(hx[0] - 0.6, hy - 0.2); c.quadraticCurveTo((hx[0] + hx[1]) / 2, hy + 1.6, hx[1] + 0.9, hy - 0.2); c.stroke(); c.strokeStyle = '#8e8688'; c.lineWidth = 1.5; c.stroke(); c.strokeStyle = 'rgba(210,204,206,0.6)'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(hx[0], hy - 0.6); c.quadraticCurveTo((hx[0] + hx[1]) / 2, hy + 1.0, hx[1], hy - 0.6); c.stroke(); c.lineCap = 'butt'; }
  for (const x of hx) { el(c, x, hy, 1.5, 1.45, 'rgba(176,214,236,0.92)', '#3f6f96', 0.3); rr(c, x - 2.3, hy - 0.9, 1.3, 1.8, 0.4, 'rgba(176,214,236,0.92)', '#3f6f96', 0.25); el(c, x + 0.4, hy - 0.5, 0.45, 0.35, 'rgba(255,255,255,0.8)'); }
}

// ------------------------------------------------------------------ the section through the grain
/** Colours of the section, as [r, g, b] 0..255. */
const hot = (k: number): [number, number, number] => [255, 120 + 135 * k, 40 + 200 * k * k];
/**
 * Paints the solid grain's cross-section into `img` (G × G, the field's own grid) with web `w` burnt (m; −1 before it is lit):
 * the core hollow and dark, what has burnt as hot gas, the flame front bright, the propellant mouse-grey with its sparkle, the
 * voids as dark holes, and outside the grain the liner and the case.
 */
export function paintSection(img: ImageData, g: Geo, rc: number, w: number, voids: Void[], t: number) {
  const G = g.G, d = img.data, lit = w >= 0, half = G / 2, edge = g.cell * 1.3;
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = (j * G + i) * 4, f = g.field[j * G + i], x = i + 0.5 - half, y = j + 0.5 - half, q = Math.hypot(x, y) / half;
    let R = 0, Gc = 0, B = 0, A = 255;
    if (q > 1.0) { A = 0; void y; }   // outside the grain: the scene draws the liner and the case round the picture
    else if (f < 0 || (lit && f <= w)) {
      if (!lit) { const s = 16 + 26 * q; R = s; Gc = s; B = s + 6; if (f > -edge) { R += 40; Gc += 38; B += 36; } }   // the core, cold: a dark bore, its rim catching the light
      else { const age = clamp01((w - Math.max(f, 0)) / 0.006), fl = 0.5 + 0.5 * Math.sin(t * 23 + i * 0.7 + j * 1.3), c = hot(clamp01(1 - age * 0.75 + 0.12 * fl - 0.25 * (1 - q))); R = c[0]; Gc = c[1]; B = c[2]; }
    } else {
      const n = ((i * 7919 + j * 104729) % 97) / 97, sp = ((i * 31 + j * 17) % 23) === 0 ? 34 : 0; R = 128 + n * 16 + sp; Gc = 120 + n * 15 + sp; B = 124 + n * 15 + sp;   // mouse-grey, with the glint of its metal powder
      if (lit) { const near = clamp01(1 - (f - w) / 0.0016); R += (255 - R) * near * 0.8; Gc += (190 - Gc) * near * 0.7; B += (90 - B) * near * 0.5; }
      else if (f < edge) { R *= 0.82; Gc *= 0.82; B *= 0.82; }
    }
    d[k] = R; d[k + 1] = Gc; d[k + 2] = B; d[k + 3] = A;
  }
  // the voids: dark holes until the front reaches them, bright as it does
  for (const v of voids) { const ci = (v.x + rc) / g.cell, cj = (v.y + rc) / g.cell, rr2 = Math.max(1.6, v.r / g.cell), f = g.field[Math.min(G - 1, Math.max(0, Math.floor(cj))) * G + Math.min(G - 1, Math.max(0, Math.floor(ci)))];
    if (lit && f < w - v.r) continue; const fire = lit && f < w + v.r;
    for (let j = Math.floor(cj - rr2); j <= cj + rr2; j++) for (let i = Math.floor(ci - rr2); i <= ci + rr2; i++) { if (i < 0 || j < 0 || i >= G || j >= G || Math.hypot(i + 0.5 - ci, j + 0.5 - cj) > rr2) continue; const k = (j * G + i) * 4; d[k] = fire ? 255 : 30; d[k + 1] = fire ? 236 : 28; d[k + 2] = fire ? 170 : 32; } }
}
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Paints the hybrid grain's cross-section (N × N pixels): pale fuel in a black carbon case, its ports at radius `r` (m), glowing when `lit`. */
export function paintPorts(img: ImageData, N: number, rg0: number, centres: [number, number][], r: number, r0: number, lit: boolean, t: number, rEnd: number) {
  const d = img.data, half = N / 2, m = (rg0 * 1.0) / half;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4, x = (i + 0.5 - half) * m, y = (j + 0.5 - half) * m, q = Math.hypot(x, y) / rg0; let R = 0, Gc = 0, B = 0, A = 255;
    if (q > 1.0) A = 0;   // outside the grain: the scene draws the liner and the carbon case round the picture
    else {
      let dm = 1e9; for (const [cx, cy] of centres) dm = Math.min(dm, Math.hypot(x - cx, y - cy));
      if (dm < r) { if (!lit) { const s = 14 + 30 * (dm / r); R = s; Gc = s; B = s + 5; } else { const fl = 0.5 + 0.5 * Math.sin(t * 19 + i * 0.9 + j * 1.1), c = hot(clamp01(0.35 + 0.65 * (dm / r) ** 3 + 0.1 * fl)); R = c[0]; Gc = c[1]; B = c[2]; } }
      else { const n = ((i * 7919 + j * 104729) % 89) / 89; R = 226 + n * 10; Gc = 212 + n * 10; B = 176 + n * 12;   // the fuel: pale and waxy; what has gone since the start is ringed faintly
        if (lit) { const near = clamp01(1 - (dm - r) / (rg0 * 0.035)); R += (255 - R) * near; Gc += (170 - Gc) * near * 0.8; B += (60 - B) * near * 0.8; }
        if (dm > rEnd && dm < rEnd + m * 1.2) { R *= 0.86; Gc *= 0.78; B *= 0.7; } }
      if (Math.abs(dm - r0) < m * 0.7 && dm < r) { R = Math.min(255, R + 30); Gc = Math.min(255, Gc + 30); B = Math.min(255, B + 30); }
    }
    d[k] = R; d[k + 1] = Gc; d[k + 2] = B; d[k + 3] = A;
  }
}
