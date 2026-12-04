import Phaser from 'phaser';
import { W, H, T, held, just, finish, cam, img, panel, who, xgOn } from '../core';
import { snd, music, stopLoops, loop, Loop } from '../audio';
import { S, P, tex, lg, rg, rr, el, line, poly, text, rng, parts, OUT, drawPeter, type C2, type Fit } from '../art';
import type { LevelDef } from '../content';
import { hifi, HiFi, texAt } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { TrackingShot, drawViewfinder, drawHold, drawCut, shotHelp, wrapCard } from './trackingShot';
import { HatTable, IX, IY, IW, IH, below, settle, type Pt, type TableParams, type TableInput } from './hatTable';
import { can3d, type V3 } from '../gfx3d/engine';
import { HT } from '../gfx3d/platformIndoor';
import { HAT_3D } from '../gfxTiers';
import { HatSet3D } from './hatset3d';
import { PointerTool } from './pointer';

const AUTO = new URLSearchParams(location.search).has('auto');

/**
 * The hat trick (mechanic `hat-trick`, spec §10.15): a bet settled on camera, in one continuous scene.
 * First the walk (`walk`), a tracking shot by the rules of trackingShot.ts: the camera's frame glides along a hall at its own
 * pace, and the lead has to stay in it while gathering what the scene needs (`items`: things to wear or to carry), each
 * picked up by holding Space beside it, in shot. Leave the frame for too long and the director calls a cut: the take starts
 * again. Then through to the set (`through`): he walks on into the black drape at the end of the hall; it sweeps across the
 * picture, and while it is dark the room, its look, the music and the panel change; it parts on the table (with reduced
 * motion, a plain cut through black). At the table (`table`) the dish is made by hand, by the rules of hatTable.ts
 * (`params.table`): snip, blend, pour, taste. Then the walk-off (`end`): he takes the napkin out of his collar and walks
 * off, and the theme's closing captions come up as the picture goes dark. One result card at the end; its stars are the
 * worse of the walk's (by takes) and the table's. Everything about the setting (rooms, music, props, words) is in THEMES.
 */
type Kind = 'blazer' | 'cap' | 'blender';
type Phase = 'walk' | 'through' | 'table' | 'end';
interface Theme {
  music: [walk: string, table: string];
  hall: (c: C2, scene: Phaser.Scene, part?: number) => void; set: (c: C2, scene: Phaser.Scene, part?: number) => void;
  /** Hi-fi looks (hifiLooks.ts), one per place: the scene changes from one to the other while the drape is across the picture. */ hifi: { walk?: string; table?: string };
  heading: [walk: string, table: string]; quote: string; dish: string;
  /** The walk's outfits (`drawPeter` fits) as things are put on; how the shot ends, for the controls panel; the line once everything is gathered. */
  fits: Fit[]; goal: string; onward: string;
  /** The first line at the table; the closing captions over the walk-off. */ serve: string; cards: string[];
  winWalk: (takes: number) => string; winTable: (o: { acc: number; wasted: number; fill: number }) => string;
}
const THEMES: Record<string, Theme> = {
  neutron: {
    music: ['factory', 'space'], hall: (c, s, p) => walkHall(c, s, p), set: (c, s, p) => setHall(c, s, p), hifi: { walk: 'hatwalk', table: 'hatset' },
    heading: ['THE FACTORY WALK · TRACKING SHOT', 'THE TABLE · UNDER THE FAIRING'],
    quote: 'It’s about time I finally ate the hat.', dish: 'the hat',
    fits: ['', 'K', 'Q', 'R'], goal: 'Gather everything, then walk through the drape to the set when the camera gets there.', onward: 'Now through the drape to the set, with the camera.',
    serve: 'Cap off, onto the plate. Napkin in.', cards: ['We’re building a bigger rocket', 'Coming 2024'],
    winWalk: (n) => `Blazer on, cap on, blender in hand, all in shot${n > 1 ? ` (take ${n})` : ', in one take'}.`,
    winTable: ({ acc, wasted, fill }) => `Snipped ${Math.round(acc * 100)}% on the line, blended with ${wasted ? `${wasted} wasted pulse${wasted > 1 ? 's' : ''}` : 'no wasted pulses'}, poured ${Math.round(fill * 100)}% full, and eaten. The bet is settled.`,
  },
};
/** What each kind of thing to gather stands on and how far up it sits (units above the floor), what the caption says of it once gathered, and whether it is carried in the hand (otherwise it is worn). */
const KINDS: Record<Kind, { stand?: string; dy: number; verb: string; carry?: boolean }> = {
  blazer: { stand: 'ht_coat', dy: -3, verb: 'on' }, cap: { stand: 'ht_bench', dy: -22, verb: 'on' }, blender: { stand: 'ht_trolley', dy: -20, verb: 'in hand', carry: true },
};

// ------------------------------------------------------------------ the rooms (also redrawn in parts by the looks, src/looks/hat.ts)
const FLOOR = 152, SEAT = 144; // where feet stand on the factory floor; where the lead's feet are, under the table
/** The hall's round pendant lamps: where they hang across, and how low. */
export const LAMPS = [22, 70, 118, 166, 214, 262], LAMP_Y = 31;
/** The Electron first stages lying on their sides along the hall: left end, top, length, diameter (units). */
export const STAGES: [number, number, number, number][] = [[24, 101, 156, 9], [138, 113, 150, 13]];
const carbonH = (c: C2, y: number, d: number) => lg(c, 0, y, 0, y + d, [0, '#26272f'], [0.28, '#4a4c58'], [0.5, '#17181e'], [1, '#050506']);
/** A first stage lying on its side, engines to the right: black carbon, a bright metal ring at the interstage, an orange-red cover over the engines, ELECTRON along its side in the game's font. */
function stageOnSide(c: C2, x: number, y: number, len: number, d: number) {
  rr(c, x, y, len, d, d * 0.2, carbonH(c, y, d), OUT, 0.3);
  line(c, x + 2, y + d * 0.24, x + len - 4, y + d * 0.24, 'rgba(255,255,255,.2)', 0.35); // the sheen along its top
  rr(c, x + len * 0.71, y - 0.2, 1.8, d + 0.4, 0.4, lg(c, 0, y, 0, y + d, [0, '#f2f4f8'], [0.5, '#9aa2b2'], [1, '#5f6678']), OUT, 0.2); // the interstage ring
  rr(c, x + len - 3.4, y + 0.3, 3.4, d - 0.6, 0.8, lg(c, 0, y, 0, y + d, [0, '#f06a44'], [1, '#a8301c']), OUT, 0.25); // the cover over the engines
  el(c, x + 0.6, y + d / 2, 0.9, d / 2 - 0.2, '#2e3038', OUT, 0.2); // the open end
  text(c, 'ELECTRON', x + len * 0.38, y + d * 0.56, d * 0.5, 'rgba(244,244,240,.92)', 700);
}
/** A grey dolly on castors under a stage, and the hazard chain strung from one to the next. */
function dolly(c: C2, x: number, y: number, h: number) {
  poly(c, [x - 6, y, x - 3.6, y, x - 1.2, y + h - 2.6, x + 1.2, y + h - 2.6, x + 3.6, y, x + 6, y, x + 4, y + h - 1.6, x - 4, y + h - 1.6], '#8b93a7', OUT, 0.25);
  rr(c, x - 7, y + h - 2.8, 14, 1.6, 0.4, '#6f7586', OUT, 0.2); for (const dx of [-5.6, 5.6]) el(c, x + dx, y + h - 0.6, 1, 1, '#23262f');
}
function chain(c: C2, x0: number, x1: number, y: number) {
  const n = Math.round((x1 - x0) / 1.6);
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, sag = (k: number) => y + Math.sin(k * Math.PI) * 3; line(c, x0 + (x1 - x0) * a, sag(a), x0 + (x1 - x0) * b, sag(b), i % 2 ? '#17181e' : '#f2c230', 0.7); }
}
/** A flag 30 by 16 units hanging from the truss: the United States' or New Zealand's. */
function flag(c: C2, x: number, y: number, nz: boolean) {
  for (const dx of [2, 28]) line(c, x + dx, 24, x + dx, y, '#5f6678', 0.3);
  const w = 30, h = 16;
  if (!nz) {
    for (let i = 0; i < 13; i++) rr(c, x, y + (i * h) / 13, w, h / 13, 0, i % 2 ? '#f4f4f0' : '#b22234');
    rr(c, x, y, w * 0.4, (h * 7) / 13, 0, '#3c3b6e'); for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) el(c, x + 1.3 + j * 2.3, y + 1.1 + i * 2, 0.3, 0.3, '#ffffff');
  } else {
    rr(c, x, y, w, h, 0, '#012169'); const uw = w / 2, uh = h / 2;
    line(c, x, y, x + uw, y + uh, '#ffffff', 1.5); line(c, x + uw, y, x, y + uh, '#ffffff', 1.5); line(c, x, y, x + uw, y + uh, '#c8102e', 0.5); line(c, x + uw, y, x, y + uh, '#c8102e', 0.5);
    rr(c, x + uw / 2 - 1, y, 2, uh, 0, '#ffffff'); rr(c, x, y + uh / 2 - 1, uw, 2, 0, '#ffffff'); rr(c, x + uw / 2 - 0.55, y, 1.1, uh, 0, '#c8102e'); rr(c, x, y + uh / 2 - 0.55, uw, 1.1, 0, '#c8102e');
    for (const [sx, sy] of [[22.5, 3.4], [19.6, 7.6], [25.4, 7], [22.5, 12.6]]) { el(c, x + sx, y + sy, 1.05, 1.05, '#ffffff'); el(c, x + sx, y + sy, 0.72, 0.72, '#c8102e'); }
  }
  rr(c, x, y, w, h, 0, undefined, 'rgba(0,0,0,.25)', 0.3);
}
/**
 * The factory walk of the announcement video (docs/research/eat-the-hat-references.md, 2:25 to 3:07): a bright hall with
 * white walls under a dark roof of steel trusses, round pendant lamps and silver ducts; the US and New Zealand flags side by
 * side under a truss; black Electron first stages lying on their sides on grey dollies, with hazard chain between them and
 * ELECTRON along each; a black fairing half on its stand, a Rutherford on a grey cone, white machine cells, a fairing base
 * ring on its red stand before a tool wall; a glossy white floor with one broad orange-red walkway band. At the end of the
 * hall, a black drape into the set (the game's own: the video cuts). The video does not say which factory it is, and
 * neither does the game. `part`: 1 the hall, 2 what stands in it, 4 the lamps.
 */
export function walkHall(real: C2, scene: Phaser.Scene, part = 7) {
  const pick = parts(real, part); let c = pick(1); const r = rng(31);
  // the roof: dark, with trusses across
  c.fillStyle = lg(c, 0, 0, 0, 34, [0, '#121318'], [1, '#262932']); c.fillRect(0, 0, 320, 34);
  for (let x = 0; x < 320; x += 18) { line(c, x, 24, x + 9, 5, '#4a4f5c', 0.5); line(c, x + 9, 5, x + 18, 24, '#4a4f5c', 0.5); }
  rr(c, 0, 4, 320, 1.4, 0, '#545a68'); rr(c, 0, 23.4, 320, 1.6, 0, '#545a68');
  // the back wall: white, a black band along its top (bare: the video's has the company's name on it), a glazed office up on the left
  c.fillStyle = lg(c, 0, 34, 0, 120, [0, '#d5d9e0'], [0.3, '#eceef2'], [1, '#dcdfe5']); c.fillRect(0, 34, 320, 86);
  rr(c, 0, 34, 320, 8, 0, '#101116'); rr(c, 0, 42, 320, 0.8, 0, 'rgba(255,255,255,.4)');
  for (let x = 16; x < 320; x += 32) line(c, x, 43, x, 120, 'rgba(120,128,146,.16)', 0.3);
  rr(c, 6, 50, 74, 18, 0.6, lg(c, 0, 50, 0, 68, [0, '#5d6b82'], [1, '#2f3a4e']), '#8b93a7', 0.4); for (let x = 6; x < 80; x += 9.25) line(c, x, 50, x, 68, '#8b93a7', 0.4); rr(c, 4, 68, 78, 1.6, 0, '#9aa2b2'); // the mezzanine office
  // the floor: glossy white epoxy, bay lines, the orange-red walkway band, red markers
  c.fillStyle = lg(c, 0, 120, 0, 180, [0, '#c9cdd5'], [0.3, '#e4e6eb'], [1, '#f2f3f6']); c.fillRect(0, 120, 320, 60);
  for (let x = -400; x < 720; x += 48) line(c, 160 + (x - 160) * 0.3, 120, x, 180, 'rgba(60,66,80,.16)', 0.3);
  for (const y of [128, 138, 172]) line(c, 0, y, 320, y, 'rgba(60,66,80,.14)', 0.3);
  c.fillStyle = lg(c, 0, 145, 0, 158, [0, '#e2532f'], [1, '#c63c22']); c.fillRect(0, 145, 320, 13); line(c, 0, 145.3, 320, 145.3, 'rgba(255,255,255,.35)', 0.4); // the walkway band
  for (let x = 18; x < 300; x += 56) rr(c, x, 168, 5, 1.6, 0.3, '#c8102e');
  for (let i = 0; i < 260; i++) el(c, r() * 320, 120 + r() * 60, 0.2 + r() * 0.4, 0.1 + r() * 0.2, `rgba(${r() < 0.5 ? '255,255,255' : '60,66,80'},${0.04 + r() * 0.07})`);
  c = pick(2);
  // silver spiral ducts down from the roof
  for (const x of [98, 226]) { rr(c, x, 0, 7, 40, 1.6, lg(c, x, 0, x + 7, 0, [0, '#8b93a7'], [0.4, '#eef0f4'], [1, '#6f7586']), OUT, 0.3); for (let y = 2; y < 40; y += 2.2) line(c, x + 0.4, y, x + 6.6, y + 0.8, 'rgba(70,76,90,.45)', 0.3); }
  flag(c, 128, 44, false); flag(c, 162, 44, true); // side by side under the truss, the US flag on the left
  // white machine cells along the back wall, a tool wall and the fairing base ring on its red stand at the end
  for (let i = 0; i < 2; i++) { const x = 188 + i * 30; rr(c, x, 70, 28, 50, 1, lg(c, x, 0, x + 28, 0, [0, '#f4f6f9'], [1, '#d6dae2']), 'rgba(90,98,116,.5)', 0.35); rr(c, x + 4, 76, 20, 15, 0.6, 'rgba(40,60,90,.55)', 'rgba(255,255,255,.6)', 0.3); rr(c, x + 4, 95, 6, 2, 0.4, i ? '#7cc56b' : '#f2d14a'); }
  rr(c, 250, 64, 46, 34, 0.6, '#b9a98a', 'rgba(70,60,40,.6)', 0.35); for (let y = 67; y < 97; y += 3) for (let x = 253; x < 295; x += 3) el(c, x, y, 0.25, 0.25, 'rgba(60,50,30,.45)'); // the pegboard
  for (const [x, y, w, h, col] of [[256, 70, 2, 12, '#c8102e'], [262, 69, 7, 2, '#5f6678'], [272, 70, 1.6, 14, '#23262f'], [278, 72, 9, 3, '#f2c230'], [258, 86, 10, 2.4, '#5f6678'], [274, 88, 2, 8, '#c8102e'], [282, 84, 8, 8, '#3a3c48']] as [number, number, number, number, string][]) rr(c, x, y, w, h, 0.4, col);
  rr(c, 260, 110, 28, 10, 0.4, '#c8102e', OUT, 0.3); for (const dx of [3, 25]) line(c, 260 + dx, 120, 260 + dx, 123, '#5f6678', 0.8);
  rr(c, 256, 96, 36, 14, 2, lg(c, 0, 96, 0, 110, [0, '#ffffff'], [0.6, '#e4e7ec'], [1, '#aeb5c2']), OUT, 0.35); el(c, 256.5, 103, 1.6, 7, '#c9ced7', OUT, 0.25); el(c, 291.5, 103, 1.6, 7, '#f4f6f9', OUT, 0.25); // the base ring, seen side-on
  // the stages on their dollies, the far one first
  for (const [x, y, len, d] of STAGES) { const h = 136 - (y + d) - (d < 11 ? 14 : 0), x0 = x + len * 0.14, x1 = x + len * 0.86; chain(c, x0 + 6, x1 - 6, y + d + h * 0.45); dolly(c, x0, y + d - 1.4, h + 1.4); dolly(c, x1, y + d - 1.4, h + 1.4); stageOnSide(c, x, y, len, d); }
  // a black fairing half lying on its stand, white straps round it
  for (const x of [20, 56]) { rr(c, x - 1, 128, 2, 9, 0.3, '#5f6678'); rr(c, x - 6, 136, 12, 1.6, 0.4, '#6f7586', OUT, 0.2); }
  c.beginPath(); c.moveTo(4, 128); c.quadraticCurveTo(10, 110, 34, 109); c.lineTo(76, 109); c.lineTo(76, 128); c.closePath(); c.fillStyle = carbonH(c, 109, 19); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke();
  line(c, 14, 113, 74, 112, 'rgba(255,255,255,.18)', 0.35); for (const x of [32, 60]) rr(c, x, 109, 2.2, 19, 0.3, '#eef0f4', 'rgba(30,36,52,.4)', 0.2);
  // the Rutherford, nozzle down on its grey cone
  poly(c, [108, 140, 128, 140, 121, 126, 115, 126], lg(c, 108, 0, 128, 0, [0, '#6f7586'], [0.4, '#c9ced7'], [1, '#5f6678']), OUT, 0.3);
  const eng = scene.textures.exists('rutherford') ? (scene.textures.get('rutherford').getSourceImage() as HTMLCanvasElement) : undefined;
  if (eng) c.drawImage(eng, 106, 96, 24, 31.2);
  // the black drape into the set, from the roof to the floor, and its sign
  c.fillStyle = lg(c, 300, 0, 320, 0, [0, '#08080b'], [0.5, '#16171d'], [1, '#0b0b0f']); c.fillRect(300, 24, 20, 128);
  for (let x = 302; x < 320; x += 3) line(c, x, 24, x + 0.6, 152, 'rgba(70,74,92,.55)', 0.5);
  rr(c, 291, 80, 26, 9, 1, '#101624', OUT, 0.35); text(c, 'SET →', 304, 84.8, 4.4, '#ffe98a', 700);
  c = pick(4);
  for (const x of LAMPS) { // round high-bay pendants, and the light they throw down
    line(c, x, 24, x, LAMP_Y - 2, '#3a3e4a', 0.4); poly(c, [x - 4, LAMP_Y, x + 4, LAMP_Y, x + 2.4, LAMP_Y - 2.4, x - 2.4, LAMP_Y - 2.4], '#2a2d36', OUT, 0.25); el(c, x, LAMP_Y + 0.2, 3.6, 0.9, '#ffffff');
    c.fillStyle = lg(c, 0, LAMP_Y, 0, 96, [0, 'rgba(255,255,255,.26)'], [1, 'rgba(255,255,255,0)']); c.beginPath(); c.moveTo(x - 3.6, LAMP_Y); c.lineTo(x + 3.6, LAMP_Y); c.lineTo(x + 22, 96); c.lineTo(x - 22, 96); c.closePath(); c.fill();
  }
}
/** The half fairing shell of the dinner scene, seen from in front: its meridians from a ring on the floor to the tip above the picture. */
export const CAGE = { x: 160, base: 148, top: -18, hw: 124, ribs: 15 };
export const rib = (k: number, t: number) => { // k from -1 (left) to 1 (right) round the half; t from 0 (floor) to 1 (tip)
  const prof = Math.sqrt(Math.max(0, 1 - t * t)) * (1 - 0.15 * t); return [CAGE.x + k * CAGE.hw * prof, CAGE.base + (CAGE.top - CAGE.base) * t];
};
/** The shell's lit hoops: how far up each is (t). */ export const HOOPS = [0.1, 0.27, 0.44, 0.61, 0.78];
/** Where a hoop is seen at k: a little lower in the middle, as the inside of a ring seen from in front. */
export const hoop = (k: number, t: number) => { const [x, y] = rib(k, t); return [x, y + Math.cos((k * Math.PI) / 2) * 6 * (1 - t)]; };
/** The short bright tubes standing at the shell's foot: where they are round it (k). */ export const TUBES = [-0.86, -0.6, 0.6, 0.86];
/**
 * The set of the dinner scene (the video, 3:08 to 4:23): a half fairing shell standing in a dark hangar, solid dark panels
 * with white LED strips up every meridian to the tip and five lit hoops round it, short bright tubes at its foot; beyond it
 * the hangar's grey walls washed in blue by film lights on tripods, a dark polished floor. The table is a sprite, in front of
 * the lead. `part`: 1 the hangar, 2 the shell and the stands, 4 every light.
 */
export function setHall(real: C2, _scene: Phaser.Scene, part = 7) {
  const pick = parts(real, part); let c = pick(1); const r = rng(8);
  c.fillStyle = lg(c, 0, 0, 0, 150, [0, '#090b11'], [0.55, '#141924'], [1, '#1a2030']); c.fillRect(0, 0, 320, 150);
  for (let x = 0; x < 320; x += 40) { line(c, x, 0, x + 20, 14, 'rgba(120,135,165,.14)', 0.5); line(c, x + 20, 14, x + 40, 0, 'rgba(120,135,165,.14)', 0.5); rr(c, x + 12, 3, 16, 3, 0.4, 'rgba(150,170,205,.12)'); } // the roof's trusses and dim skylights
  for (let x = 0; x < 320; x += 22) line(c, x, 16, x, 150, 'rgba(90,105,140,.08)', 0.5);
  for (const x of [34, 286]) { c.fillStyle = rg(c, x, 96, 0, 84, [0, 'rgba(50,100,255,.38)'], [0.6, 'rgba(40,80,220,.12)'], [1, 'rgba(40,80,220,0)']); c.fillRect(x - 84, 12, 168, 138); } // the blue wash on the far walls
  c.fillStyle = lg(c, 0, 150, 0, 180, [0, '#121725'], [1, '#05070c']); c.fillRect(0, 150, 320, 30);
  for (let i = 0; i < 160; i++) el(c, r() * 320, 151 + r() * 29, 0.3 + r() * 0.6, 0.1 + r() * 0.2, `rgba(120,150,220,${0.03 + r() * 0.05})`);
  c = pick(2);
  const path = (k0: number, k1: number, t0: number, t1: number, f: (k: number, t: number) => number[], n = 24) => { c.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n, [x, y] = f(k0 + (k1 - k0) * a, t0 + (t1 - t0) * a); if (i) c.lineTo(x, y); else c.moveTo(x, y); } };
  // the shell: dark panels inside its outline, seams between them, a lighter cut edge
  c.beginPath(); for (let i = 0; i <= 30; i++) { const [x, y] = rib(-1, i / 30); if (i) c.lineTo(x, y); else c.moveTo(x, y); } for (let i = 30; i >= 0; i--) { const [x, y] = rib(1, i / 30); c.lineTo(x, y); } c.closePath();
  c.fillStyle = lg(c, 0, -18, 0, 148, [0, '#0c0e13'], [0.5, '#1a1d26'], [1, '#22262f']); c.fill();
  for (let i = 0; i < CAGE.ribs; i++) { path(-1 + (2 * i) / (CAGE.ribs - 1), -1 + (2 * i) / (CAGE.ribs - 1), 0, 1, rib); c.strokeStyle = '#0a0c11'; c.lineWidth = 1.2; c.stroke(); }
  for (const t of HOOPS) { path(-1, 1, t, t, hoop, 40); c.strokeStyle = '#0a0c11'; c.lineWidth = 1; c.stroke(); }
  for (const k of [-1, 1]) { path(k, k, 0, 1, rib); c.strokeStyle = '#3a4050'; c.lineWidth = 1.4; c.stroke(); }
  rr(c, CAGE.x - CAGE.hw - 4, CAGE.base - 1, CAGE.hw * 2 + 8, 3, 1, '#1d2232', 'rgba(170,186,220,.35)', 0.35);
  for (const k of TUBES) { const [x] = rib(k, 0.02); rr(c, x - 1.6, 145, 3.2, 3, 0.4, '#2a2e38', OUT, 0.2); }
  for (const x of [16, 304]) { const d = x < 160 ? 1 : -1; for (const dx of [-8, 0, 8]) line(c, x, 112, x + dx, 150, '#3a3e4a', 0.6); poly(c, [x - 6 * d, 102, x + 5 * d, 104, x + 6 * d, 112, x - 5 * d, 112], '#22252e', OUT, 0.3); } // the film lights on their tripods, aimed at the shell
  c = pick(4);
  for (let i = 1; i < CAGE.ribs - 1; i++) { const k = -1 + (2 * i) / (CAGE.ribs - 1); path(k, k, 0.02, 0.97, rib); c.strokeStyle = 'rgba(235,242,255,.92)'; c.lineWidth = 0.6; c.stroke(); path(k, k, 0.02, 0.97, rib); c.strokeStyle = 'rgba(200,220,255,.16)'; c.lineWidth = 2.8; c.stroke(); } // the strips up every meridian
  for (const t of HOOPS) { path(-0.97, 0.97, t, t, hoop, 40); c.strokeStyle = 'rgba(235,242,255,.85)'; c.lineWidth = 0.55; c.stroke(); path(-0.97, 0.97, t, t, hoop, 40); c.strokeStyle = 'rgba(200,220,255,.14)'; c.lineWidth = 2.6; c.stroke(); } // and round it
  for (const k of TUBES) { const [x] = rib(k, 0.02); rr(c, x - 0.8, 132, 1.6, 13, 0.6, '#ffffff'); c.fillStyle = rg(c, x, 138, 0, 10, [0, 'rgba(230,240,255,.4)'], [1, 'rgba(230,240,255,0)']); c.fillRect(x - 10, 126, 20, 22); }
  const [fx, fy] = rib(0, 0.66); rr(c, fx - 4, fy - 2.4, 8, 4.8, 0.4, 'rgba(240,246,255,.9)'); for (const dx of [-1.6, 1.6]) rr(c, fx + dx - 0.5, fy - 1.6, 1, 3.2, 0.2, '#3a4050'); // the small lit fitting high on the centre line
  for (const x of [16, 304]) { c.fillStyle = rg(c, x, 107, 0, 14, [0, 'rgba(120,170,255,.75)'], [1, 'rgba(60,120,255,0)']); c.fillRect(x - 14, 93, 28, 28); }
}
/** A prop or a thing to gather, drawn for the game. */
export const PROPS: Record<string, [w: number, h: number, (c: C2) => void]> = {
  ht_coat: [16, 58, (c) => { rr(c, 7.2, 4, 1.6, 52, 0.6, lg(c, 7, 0, 9, 0, [0, '#c9ced7'], [1, '#6f7586']), OUT, 0.3); for (const d of [-1, 1]) line(c, 8, 7, 8 + d * 5, 4, '#8b93a7', 0.7); el(c, 8, 56, 7, 1.6, '#3a3c48', OUT, 0.3); el(c, 8, 3.4, 1.2, 1.2, '#8b93a7', OUT, 0.3); }],
  ht_blazer: [14, 20, (c) => { line(c, 3, 2.6, 11, 2.6, '#8b93a7', 0.5); line(c, 7, 0.4, 7, 2.6, '#8b93a7', 0.4); poly(c, [2, 3, 12, 3, 13, 19, 1, 19], lg(c, 1, 0, 13, 0, [0, '#3558b0'], [0.5, '#2a4c9e'], [1, '#1b3574']), OUT, 0.35); poly(c, [5, 3, 9, 3, 8.2, 13, 5.8, 13], '#f4f6fa'); poly(c, [5, 3, 7, 13, 4, 11], '#23438e', OUT, 0.25); poly(c, [9, 3, 7, 13, 10, 11], '#23438e', OUT, 0.25); el(c, 7, 15, 0.4, 0.4, '#152a5e'); }],
  ht_bench: [30, 24, (c) => { rr(c, 0, 2, 30, 3, 0.6, lg(c, 0, 2, 0, 5, [0, '#e4e8ee'], [1, '#8b93a7']), OUT, 0.3); for (const x of [2, 26]) rr(c, x, 5, 2, 19, 0.3, '#c8102e', OUT, 0.25); rr(c, 2, 15, 26, 1.4, 0, '#5f6678'); }], // a workbench on red legs
  // the cap is plain black here: the video's has an emblem and ELECTRON on its front, which the game leaves off
  ht_cap: [12, 6, (c) => { c.beginPath(); c.moveTo(1.6, 5); c.bezierCurveTo(1.6, -0.6, 9.6, -0.6, 9.6, 5); c.closePath(); c.fillStyle = lg(c, 1, 0, 10, 0, [0, '#3a3c46'], [0.5, '#1c1d24'], [1, '#0c0d11']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.35; c.stroke(); poly(c, [8.6, 4.2, 11.8, 4.6, 11.6, 5.6, 8.2, 5.4], '#111217', OUT, 0.25); line(c, 5.6, 0.4, 5.6, 5, 'rgba(120,124,140,.4)', 0.25); el(c, 5.6, 0.5, 0.5, 0.3, '#2a2c36'); }],
  ht_trolley: [26, 22, (c) => { rr(c, 1, 2, 24, 2.4, 0.6, '#d9dde4', OUT, 0.3); rr(c, 1, 12, 24, 2, 0.6, '#b8c0cc', OUT, 0.3); for (const x of [2, 23]) rr(c, x, 2, 1.4, 16, 0.3, '#8b93a7'); for (const x of [3, 23]) el(c, x, 19.6, 1.8, 1.8, '#23262f', OUT, 0.3); }],
  // a large clear jar with a black lid, on a dark grey base
  ht_blender: [10, 20, (c) => { poly(c, [1.4, 2.4, 8.6, 2.4, 7.6, 13, 2.4, 13], 'rgba(200,225,255,.35)', 'rgba(230,240,255,.9)', 0.4); rr(c, 0.9, 0.2, 8.2, 2.4, 0.6, '#16171d', OUT, 0.3); line(c, 3, 3.4, 3.6, 12, 'rgba(255,255,255,.6)', 0.3); for (let y = 5; y < 12; y += 2.4) line(c, 6.8, y, 7.6, y, 'rgba(255,255,255,.5)', 0.25); line(c, 3.4, 12, 6.6, 12, '#c9ced7', 0.5); rr(c, 1.6, 13, 6.8, 6.4, 1, lg(c, 1, 0, 9, 0, [0, '#4a4e5e'], [0.5, '#2a2c36'], [1, '#15161c']), OUT, 0.35); el(c, 5, 16.4, 1.4, 1.4, '#c9ced7', OUT, 0.25); el(c, 5, 16.4, 0.5, 0.5, '#7cc56b'); }],
  // the table under the fairing: a white cloth to the floor; the cloche lifted off, dome up, at the left; the glass's napkin; two knives left of the plate, four forks right; black-handled scissors; the blender's cable over the edge
  ht_table: [150, 34, (c) => {
    c.fillStyle = lg(c, 0, 4, 0, 34, [0, '#ffffff'], [0.15, '#eef1f5'], [1, '#b9c1cf']); c.beginPath(); c.moveTo(4, 6); c.quadraticCurveTo(75, 2, 146, 6); c.lineTo(150, 34); c.lineTo(0, 34); c.closePath(); c.fill(); c.strokeStyle = 'rgba(30,36,52,.6)'; c.lineWidth = 0.4; c.stroke();
    for (let x = 12; x < 148; x += 11) line(c, x, 9, x + (x - 75) * 0.04, 34, 'rgba(120,132,160,.18)', 0.6);
    el(c, 75, 6, 71, 3.6, lg(c, 0, 2, 0, 10, [0, '#ffffff'], [1, '#e2e6ee']), 'rgba(30,36,52,.35)', 0.3);
    el(c, 19, 4.8, 8, 2, 'rgba(40,44,60,.18)'); c.beginPath(); c.moveTo(12, 4.6); c.bezierCurveTo(12, -4.4, 26, -4.4, 26, 4.6); c.closePath(); c.fillStyle = lg(c, 12, 0, 26, 0, [0, '#8b93a7'], [0.35, '#f4f6fa'], [1, '#6f7586']); c.fill(); c.strokeStyle = OUT; c.lineWidth = 0.3; c.stroke(); el(c, 19, -1.4, 1, 0.7, '#c9a24a', OUT, 0.2); // the cloche, lifted off: silver, a brass knob
    poly(c, [37, 6.6, 51, 6.6, 49, 4.4, 39, 4.4], '#f8f9fb', 'rgba(30,36,52,.4)', 0.25); line(c, 39.6, 5.5, 48.4, 5.5, 'rgba(150,160,180,.5)', 0.2); // the glass's folded napkin
    for (const x of [58, 61.4]) line(c, x, 7.4, x + 1.4, 4.4, '#c9ced7', 0.5); // two knives
    for (const x of [88.6, 91.4, 94.2, 97]) { line(c, x, 7.4, x - 1.2, 4.6, '#c9ced7', 0.45); line(c, x - 1.6, 4.6, x - 0.8, 4.2, '#c9ced7', 0.35); } // four forks
    line(c, 125, 6.2, 133, 4.6, '#8b93a7', 0.6); el(c, 123.6, 6.6, 1.4, 0.8, '#17181e', OUT, 0.2); el(c, 124.4, 5.2, 1.4, 0.8, '#17181e', OUT, 0.2); // black-handled scissors
    c.strokeStyle = '#17181e'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(116, 5); c.quadraticCurveTo(142, 6, 147, 14); c.stroke(); // the blender's cable off the table
  }],
  ht_plate: [26, 6, (c) => { el(c, 13, 3, 12.6, 2.6, lg(c, 0, 0, 0, 6, [0, '#f4f6fa'], [1, '#aeb5c2']), 'rgba(30,36,52,.45)', 0.3); el(c, 13, 3, 8.6, 1.6, undefined, 'rgba(150,160,180,.5)', 0.3); }], // a silver charger plate
  ht_glass: [12, 16, (c) => { poly(c, [0.6, 0.6, 11.4, 0.6, 6.2, 8.4, 5.8, 8.4], 'rgba(200,225,255,.22)', 'rgba(230,240,255,.95)', 0.35); line(c, 6, 8.4, 6, 14.6, 'rgba(230,240,255,.95)', 0.5); el(c, 6, 15, 3.6, 0.8, 'rgba(200,225,255,.3)', 'rgba(230,240,255,.95)', 0.3); line(c, 2, 1.2, 5.4, 6.8, 'rgba(255,255,255,.6)', 0.3); }],
  ht_napkin: [9, 5, (c) => { poly(c, [0.6, 4.4, 2, 1, 4.6, 0.4, 7.4, 1.4, 8.4, 4.4], '#f8f9fb', 'rgba(30,36,52,.5)', 0.25); line(c, 3, 1.4, 4, 4.2, 'rgba(150,160,180,.6)', 0.25); line(c, 5.6, 1, 6, 4.2, 'rgba(150,160,180,.6)', 0.25); }],
};
/** The cap cut into strips, on its way to the blender. */
const STRIPS = (c: C2) => { const r = rng(4); for (let i = 0; i < 9; i++) { const x = 6 + r() * 14, y = 1 + r() * 3; c.save(); c.translate(x, y); c.rotate((r() - 0.5) * 1.4); rr(c, -2.6, -0.6, 5.2, 1.2, 0.4, i % 3 ? '#16171d' : '#2a2c36', OUT, 0.15); c.restore(); } };
/** Black velvet, one half of the drape that sweeps across the picture: deep folds lit from the left. */
const CURTAIN = (c: C2) => {
  c.fillStyle = '#050507'; c.fillRect(0, 0, 166, 180);
  for (let x = 0; x < 166; x += 9) { c.fillStyle = lg(c, x, 0, x + 9, 0, [0, 'rgba(46,48,60,.55)'], [0.35, 'rgba(18,19,24,.2)'], [1, 'rgba(0,0,0,.6)']); c.fillRect(x, 0, 9, 180); }
  c.fillStyle = lg(c, 0, 150, 0, 180, [0, 'rgba(0,0,0,0)'], [1, 'rgba(30,32,40,.5)']); c.fillRect(0, 150, 166, 30);
};

// the lead, drawn at the size each part shows him: walk frames at 1.5 times the platform size, the table and the walk-off at 2.4 times;
// in XG the walk frames are drawn finer (`HI`), as the camera sees him about twice as large there
const WALK_K = 1.5, TABLE_K = 2.4, RW = 4 * WALK_K, RT = 10;
let HI = '';
const pkey = (fit: Fit, i: number) => `ht_p${fit || '_'}${i}${HI}`, tkey = (fit: Fit, k = 0) => `ht_t${fit || '_'}${k}`, okey = (i: number) => `ht_o${i}`;
/** The walk cycle: the legs' swing in each frame, 0 standing. */
export const STRIDE = [0.12, 1, 0.5, -0.5, -1, -0.5, 0.5];
function makePeter(scene: Phaser.Scene, fits: Fit[]) {
  for (const fit of fits) STRIDE.forEach((l, i) => { if (!scene.textures.exists(pkey(fit, i))) texAt(scene, pkey(fit, i), 24, 34, HI ? RT : RW, (c) => drawPeter(c, l, fit)); });
  for (const [fit, k] of [['R', 0], ['N', 0], ['N', 1], ['N', 2], ['N', 3]] as [Fit, number][]) if (!scene.textures.exists(tkey(fit, k))) texAt(scene, tkey(fit, k), 24, 34, RT, (c) => drawPeter(c, 0.12, fit, k / 3));
  STRIDE.forEach((l, i) => { if (!scene.textures.exists(okey(i))) texAt(scene, okey(i), 24, 34, RT, (c) => drawPeter(c, l, 'K')); }); // the walk-off: the napkin out, the blazer on
}

// the shredded cap: dry black strands, darker in the mass, a dull sheen on the fibres, a ragged top; no liquid, no froth
const SHRED = 0x18191e, SHRED_D = 0x0b0c0f, FIBRE = 0x4a4e5a, GLASS_IN = 0x1a1f2c, GLASS_HI = 0xf2f7ff;
const V2 = (pts: Pt[]) => pts.map(([x, y]) => new Phaser.Math.Vector2(x, y));
const inPoly = (pts: Pt[], x: number, y: number) => { let k = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k; } return k; };
/** Through the drape: how long he walks on into it, the sweep across, the dark, the parting (s). */
const WALK_IN = 0.35, SWEEP = 0.5, DARK = 0.3, PART = 0.7;
/** The walk-off: when he stands, when he walks, his pace (units a second), when each caption comes up, when the picture is dark, when it ends (s). */
const OUT_STAND = 1.8, OUT_WALK = 2.5, OUT_V = 58, OUT_CARD = [3.2, 5.6], OUT_DIM = [6.0, 7.4], OUT_T = 8.0;
const smooth = (k: number) => { k = Phaser.Math.Clamp(k, 0, 1); return k * k * (3 - 2 * k); };
type Im = Phaser.GameObjects.Image;

export class HatTrickScene extends Phaser.Scene {
  def!: LevelDef; p: any; th!: Theme; phase: Phase = 'walk'; phaseT = 0; ended = false; calm = false; hf?: HiFi;
  g!: Phaser.GameObjects.Graphics; vf!: Phaser.GameObjects.Graphics; call!: Phaser.GameObjects.Text; info!: Phaser.GameObjects.Text; head!: Phaser.GameObjects.Text;
  peter!: Im; motor?: Loop; walkStars = 3; walkTakes = 1;
  /** The walk: the shot's rules (trackingShot.ts), and what is drawn of it; the hall's plain picture where there is no look. */
  shot!: TrackingShot; things: { kind: Kind; x: number; label: string; o: Im; prop?: Im }[] = []; carry?: Im; walkBg?: Im;
  /** The table: its rules (hatTable.ts), and what is drawn of it; the set's plain picture where there is no look. */
  tb!: HatTable; tableIm!: Im; plate!: Im; glass!: Im; jar!: Im; capObj!: Im; napkin!: Im; setBg?: Im; bubble?: Phaser.GameObjects.Text;
  /** Through the drape: its two halves, the black of a plain cut; the walk-off: the closing captions, the dark over the picture. */
  drape: Im[] = []; black!: Phaser.GameObjects.Graphics; cards: Phaser.GameObjects.Text[] = []; result?: { stars: number; egg: boolean; text: string }; walked = 0;
  /**
   * XG graphics: both rooms drawn in 3D under the scene (hatset3d.ts); Peter, what he gathers and what is on the table stay
   * sprites, placed where the camera sees them. `foot`: where Peter's feet are on the floor (m); `mask`: what of him the 3D
   * flat and table hide; `go`: the way through to the set (the path he walks, how far along it he is, where the camera
   * started); `tp`: where the scene's table play sits in the 3D table pose (his feet on screen, his size against the 2D
   * drawing's); `tbl`: what is on the table, moved together as the camera pulls back at the end.
   */
  x3?: HatSet3D; foot: [number, number] = [0, 0]; maskG?: Phaser.GameObjects.Graphics;
  go?: { x0: number; xb: number; d: number; L: number; c0: number; T: number }; tp = { x: 160, y: SEAT, k: 1 }; tbl?: { c: Phaser.GameObjects.Container; p0: [number, number]; s0: number };
  constructor() { super('HatTrick'); }

  /** The controls panel (H or the ? button), by part. Shape agreed with core's showHelp. */
  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    if (this.phase === 'walk') return { title: 'The tracking shot', ...shotHelp(this.p, this.th.goal) };
    if (this.phase === 'through') return { title: 'Through to the set', rows: [['—', 'Nothing to press: he goes through the drape, and the table is next.']], note: 'Next, the table: snip, blend, pour, taste.' };
    if (this.phase === 'end') return { title: 'The walk-off', rows: [['Enter', 'Skip to the result.']], note: 'The bet is settled, and he is off.' };
    return { title: 'The table', ...this.tb.help() };
  }
  init(d: { def: LevelDef }) {
    this.def = d.def; this.p = d.def.params; this.th = THEMES[this.p.theme]; this.phase = 'walk'; this.phaseT = 0; this.ended = false;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // no sweeping drape: a cut through black
    this.things = []; this.carry = this.walkBg = this.setBg = this.bubble = undefined; this.drape = []; this.cards = []; this.result = undefined; this.walked = 0; this.walkStars = 3; this.walkTakes = 1; this.motor = undefined; this.setReady = false;
    this.x3 = this.maskG = this.go = this.tbl = undefined; this.tp = { x: 160, y: SEAT, k: 1 };
    this.tb = new HatTable(this.p.table as TableParams);
  }
  create() {
    cam(this); stopLoops(); this.ptr = undefined; music.play(this.th.music[0], 1);
    // XG graphics: the hall and the set drawn in 3D under the scene (hatset3d.ts); if the program cannot be built, HD as before
    let x3: HatSet3D | undefined; const set = HAT_3D[this.p.theme];
    if (xgOn() && can3d() && set) try { x3 = new HatSet3D(this); } catch (e) { console.error(e); }
    this.x3 = x3; HI = x3 ? 'x' : '';
    makePeter(this, this.th.fits);
    for (const [k, [w, h, fn]] of Object.entries(PROPS)) { if (!this.textures.exists(k)) tex(this, k, w, h, fn); if (x3 && !this.textures.exists('x' + k)) texAt(this, 'x' + k, w, h, RT, fn); } // in XG what he gathers is seen larger: drawn finer
    if (!this.textures.exists('ht_strips')) tex(this, 'ht_strips', 26, 6, STRIPS);
    if (!this.textures.exists('ht_curtain')) tex(this, 'ht_curtain', 166, 180, CURTAIN);
    const hf = (this.hf = hifi(this, LOOKS[this.th.hifi.walk || ''], { LW: W }, !!x3)); // in XG only its light on the sprites
    const world: Record<string, Phaser.GameObjects.GameObject> = {};
    if (x3) { /* the 3D set is the backdrop */ } else if (hf) hf.backdrop();
    else for (const part of ['table', 'walk'] as const) { // both rooms' plain pictures, the set's hidden under the hall's until the drape
      const bg = `ht_${part}_${this.p.theme}`; if (!this.textures.exists(bg)) tex(this, bg, W, H, (c) => (part === 'walk' ? this.th.hall : this.th.set)(c, this));
      const o = img(this, 0, 0, bg).setOrigin(0); if (part === 'walk') this.walkBg = o; else this.setBg = o.setVisible(false);
    }
    this.buildWalk(world); this.buildTable(world);
    this.g = this.add.graphics(); world.g = this.g; // in the world: what the hands are working on, so it takes the light and the glow
    const worldN = this.children.length; // everything from here on is HUD
    this.vf = this.add.graphics();
    panel(this, 4, 4, 200, 16, 0.85); this.head = T(this, 9, 6.6, this.th.heading[0], '#ffffff', 6, '700');
    this.info = T(this, 9, 23, '', '#ffffff', 5, '700').setLineSpacing(1.2).setShadow(0, 1, '#000000', 3);
    this.call = T(this, 160, H - 9, '', '#ffe98a', 6.4, '700').setOrigin(0.5).setAlign('center').setWordWrapWidth(300).setShadow(0, 1, '#000000', 3);
    this.plate0 = who(this, this.def, 188, 24);
    // the walk-off's dark and captions, and the drape, over everything
    this.black = this.add.graphics().setDepth(880).setAlpha(0); this.black.fillStyle(0x000000, 1).fillRect(-10, -10, W + 20, H + 20);
    this.cards = this.th.cards.map((s) => T(this, 160, 44, s.toUpperCase(), '#ffffff', 9, '700').setOrigin(0.5).setAlign('center').setLetterSpacing(1.2).setDepth(890).setAlpha(0));
    this.drape = [0, 1].map((i) => this.add.image(W, 0, 'ht_curtain').setOrigin(0).setScale(S).setFlipX(i === 1).setDepth(900).setVisible(false));
    this.say('← → walk · hold SPACE beside something to pick it up · stay inside the frame');
    if (hf) { hf.tag(world); this.tell(); hf.ready({ hud: this.children.list.slice(worldN), lateHud: true }); }
    if (x3) this.make3(x3);
    this.drawWalk();
    x3?.ready();
  }
  say(s: string) { this.call.setText(s); }
  tell() {
    const w = this.phase === 'walk' || (this.phase === 'through' && this.phaseT < WALK_IN + SWEEP), tb = this.tb;
    this.hf?.set({ act: w ? 0 : 1, x: this.peter.x, y: this.peter.y - 26, fx: w ? this.shot.fx : 0, fw: this.p.frame?.[1] ?? 0, step: tb.at, pulse: tb.pulseT, heat: tb.heat, fill: tb.fill, tilt: tb.tilt, reach: tb.reach, got: this.shot.got.size });
  }

  // ---------------------------------------------------------------- the walk: the tracking shot
  buildWalk(world: Record<string, Phaser.GameObjects.GameObject>) {
    const items = this.p.items as [Kind, number, string][];
    this.shot = new TrackingShot(this.p, items.map(([kind, x, label]) => ({ x, label, verb: KINDS[kind].verb })), undefined, this.th.onward);
    const X = this.x3 ? 'x' : '';
    items.forEach(([kind, x, label], i) => {
      const K = KINDS[kind], prop = K.stand ? img(this, x, FLOOR, X + K.stand).setOrigin(0.5, 1) : undefined;
      const o = img(this, x, FLOOR + K.dy, X + 'ht_' + kind).setOrigin(0.5, 1);
      if (kind === 'blazer') o.setOrigin(0.5, 0).setY(FLOOR - 52);
      this.things.push({ kind, x, label, o, prop }); if (prop) world['prop' + i] = prop; world['item' + i] = o;
      if (prop) this.hf?.shade(prop); this.hf?.shade(o);
    });
    const held0 = items.find(([k]) => KINDS[k].carry)?.[0] ?? 'blender';
    this.peter = img(this, this.shot.px, FLOOR, pkey('', 0)).setOrigin(0.5, 1).setScale(WALK_K / RW); world.peter = this.peter;
    this.carry = img(this, this.shot.px, FLOOR - 22, X + 'ht_' + held0).setOrigin(0.5, 1).setVisible(false); world.carry = this.carry;
    if (this.hf) { this.hf.actor(this.peter); this.hf.shade(this.carry); }
  }
  fit(): Fit { const wear = (k: Kind) => this.things.some((t, i) => t.kind === k && this.shot.got.has(i)); return wear('blazer') && wear('cap') ? 'R' : wear('blazer') ? 'K' : wear('cap') ? 'Q' : ''; }
  walk(dt: number) {
    const s = this.shot;
    let mv = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), grab = held('a');
    if (AUTO) [mv, grab] = s.bot();
    const r = s.step(dt, mv, grab);
    if (r.rolling) { this.things.forEach((t) => t.o.setVisible(true).setAlpha(1).setX(t.x)); this.carry!.setVisible(false); }
    if (r.picked !== undefined) { const t = this.things[r.picked]; t.o.setVisible(false); if (KINDS[t.kind].carry) this.carry!.setVisible(true); }
    if (r.say) this.say(r.say);
    if (r.wrap) { this.ended = true; return void finish(this, this.def, wrapCard(this.p)); }
    if (r.cut) this.cameras.main.flash(120, 255, 255, 255);
    if (r.done) { // the walk's stars count towards the level's; on through the drape
      this.walkStars = s.stars(); this.walkTakes = s.takes;
      this.def = { ...this.def, _stars: Math.min(this.def._stars ?? 3, this.walkStars) }; (window as any).__g2o.act = { id: this.def.id, title: s.takes === 1 ? 'One take' : `Take ${s.takes}`, stars: this.walkStars };
      this.say(`${this.th.winWalk(s.takes)} Through to the set.`); this.vf.clear(); music.stop(0.6);
      if (this.x3) this.goSet(this.x3);
      this.next('through'); return;
    }
    this.drawWalk();
  }
  drawWalk() {
    if (this.x3) return this.drawWalk3(this.x3);
    const s = this.shot, f = s.frame();
    this.peter.setTexture(pkey(this.fit(), f)).setPosition(s.px, FLOOR).setFlipX(s.dir < 0);
    this.carry!.setPosition(s.px + s.dir * 7, FLOOR - 20);
    const g = this.vf; g.clear();
    drawViewfinder(g, s, s.fx, s.fx + s.fw, 44, 164, this.time.now);
    drawHold(g, s, s.px, FLOOR - 58); drawCut(g, s);
    this.info.setText(s.info());
  }

  // ---------------------------------------------------------------- through the drape
  /** He walks on into the drape; it sweeps across the picture from the right; while it is dark the set takes the hall's place; it parts on the table. With reduced motion, a cut through black. */
  through(dt: number) {
    if (this.x3) return this.through3(this.x3, dt);
    const t = this.phaseT, s = this.shot;
    if (t < WALK_IN) { s.px += s.p.speed * dt; s.dist += s.p.speed * dt; this.peter.setTexture(pkey(this.fit(), 1 + (Math.floor(s.dist / 5) % 6))).setPosition(s.px, FLOOR).setFlipX(false); this.carry!.setPosition(s.px + 7, FLOOR - 20); return; }
    if (this.calm) {
      if (!this.setReady) { this.black.setAlpha(1).setDepth(905); this.toTable(); }
      if (t >= WALK_IN + DARK) { this.black.setAlpha(0).setDepth(880); this.next('table'); }
      return;
    }
    const [a, b] = this.drape, ts = t - WALK_IN;
    if (ts < SWEEP) { const x = W * (1 - Math.sin((Math.min(1, ts / SWEEP) * Math.PI) / 2)); a.setVisible(true).setX(x); b.setVisible(true).setX(x + 160); return; } // fast at first, settling as it closes
    if (!this.setReady) { a.setX(0); b.setX(160); this.toTable(); }
    const tp = ts - SWEEP - DARK;
    if (tp < 0) return;
    const e = smooth(tp / PART); a.setX(-166 * e); b.setX(160 + 166 * e);
    if (tp >= PART) { a.setVisible(false); b.setVisible(false); this.next('table'); }
  }
  setReady = false; /** The name plate that is up, if any. */ plate0: Phaser.GameObjects.GameObject[] = []; /** Where he sat, as he stands for the walk-off. */ stand0 = 0;
  /** The hall goes and the set comes, while the picture is dark: its room (the hi-fi layer changes looks), the music, the panel, the table, the lead seated at it with the cap on. */
  /** The mouse, a finger or a pencil at the table (pointer.ts): made when the table's play starts, let go when the scene ends. */ ptr?: PointerTool;
  toTable() {
    this.setReady = true;
    for (const t of this.things) { t.o.setVisible(false); t.prop?.setVisible(false); }
    this.carry?.setVisible(false); this.vf.clear();
    if (this.hf) this.hf.swap(LOOKS[this.th.hifi.table || '']); else { this.walkBg?.setVisible(false); this.setBg?.setVisible(true); }
    music.play(this.th.music[1], 1);
    this.head.setText(this.th.heading[1]); this.say(this.th.serve); this.info.setText(this.tb.steps());
    if (this.x3) { this.glass.setVisible(true); this.jar.setVisible(true); this.carry?.setVisible(true); } // in XG the table, its cloth and the plate are the set's; he still has the blender, on his way round to his place
    else { for (const o of [this.tableIm, this.plate, this.glass, this.jar]) o.setVisible(true); this.seat(); }
    for (const o of this.plate0) { this.tweens.killTweensOf(o); o.destroy(); } // one scene, one name plate: if the walk was quick, it goes now, so it never sits over the table's captions
    this.plate0 = [];
    this.tell();
  }
  /** The lead in his place behind the table, as the table's play has him: cap on, blazer on. */
  seat() {
    const tp = this.tp; this.carry?.setVisible(false);
    this.peter.setTexture(tkey('R')).setPosition(tp.x, tp.y).setScale((TABLE_K / RT) * tp.k).setFlipX(false);
    if (this.x3) this.foot = [this.x3.seat[0], this.x3.seat[2]];
  }
  /** A point of the 2D table's layout (about the lead's feet), where it is in XG's table pose. */
  at(x: number, y: number): [number, number] { const tp = this.tp; return [tp.x + (x - 160) * tp.k, tp.y + (y - SEAT) * tp.k]; }

  // ---------------------------------------------------------------- the table
  buildTable(world: Record<string, Phaser.GameObjects.GameObject>) {
    this.tableIm = img(this, 160, 128, 'ht_table').setOrigin(0.5, 0); world.table = this.tableIm;
    this.plate = img(this, 160, 134, 'ht_plate').setOrigin(0.5, 1); this.glass = img(this, 120, 134, 'ht_glass').setOrigin(0.5, 1); this.jar = img(this, 196, 135, 'ht_blender').setOrigin(0.5, 1);
    this.capObj = img(this, 160, SEAT - 66, 'ht_cap').setOrigin(0.5, 1).setScale(S * 2.4); this.napkin = img(this, 160, 112, 'ht_napkin').setOrigin(0.5, 1).setScale(S * 1.6);
    Object.assign(world, { plate: this.plate, glass: this.glass, jar: this.jar, cap: this.capObj, napkin: this.napkin });
    for (const o of [this.tableIm, this.plate, this.glass, this.jar, this.capObj, this.napkin]) { o.setVisible(false); this.hf?.shade(o); }
  }
  table(dt: number) {
    let inp: TableInput = { dy: (held('down') ? 1 : 0) - (held('up') ? 1 : 0), space: just('a'), tip: (held('right') ? 1 : 0) - (held('left') ? 1 : 0) };
    const ptr = (this.ptr ??= new PointerTool(this)); // the mouse, a finger or a pencil as well (pointer.ts): the scissors are steered towards it at the arrows' rate, and a press is Space
    ptr.keys(inp.tip, inp.dy); if (ptr.on && this.tb.step === 'snip') inp.dy = Phaser.Math.Clamp((ptr.y - this.tb.sy) / (46 * Math.max(dt, 1e-3)), -1, 1); if (ptr.tap()) inp.space = true;
    if (AUTO) inp = this.tb.bot(dt);
    const tb = this.tb, r = tb.update(dt, inp);
    if (r.say !== undefined) this.say(r.say);
    if (r.serve) { const pl = this.plate; this.capObj.setVisible(true).setPosition(...this.at(160, SEAT - 66)).setScale(S * 2.4 * this.tp.k); this.peter.setTexture(tkey('N')); this.tweens.add({ targets: this.capObj, x: pl.x, y: pl.y - 2, scale: S * 1.6, duration: 600, ease: 'Sine.easeInOut' }); }
    if (r.blend) { this.capObj.setTexture('ht_strips').setScale(S); this.tweens.add({ targets: this.capObj, x: this.jar.x, y: this.jar.y - 14, alpha: 0, duration: 500, ease: 'Quad.easeIn' }); this.motor = loop('whine'); this.motor.set(0, 0.3); }
    if (tb.step === 'blend') this.motor?.set(tb.pulseT > 0 ? 0.9 : 0, 0.35 + tb.heat * 0.5);
    if (r.pour) this.motor?.set(0, 0);
    if (tb.reach > 0) this.peter.setTexture(tkey('N', Math.min(3, Math.round(tb.reach * 3))));
    if (r.fail) { this.ended = true; this.motor?.set(0, 0); return void finish(this, this.def, { success: false, ...r.fail }); }
    if (r.eaten) {
      this.bubble = T(this, 160, 52, `“${this.th.quote}”`, '#ffffff', 6.6, '700').setOrigin(0.5, 1).setAlign('center').setWordWrapWidth(130).setShadow(0, 1, '#000000', 3); this.hf?.hud(this.bubble);
      const stars = tb.stars(), egg = tb.faults() === 0 && this.walkStars === 3;
      this.result = { stars, egg, text: `${this.th.winWalk(this.walkTakes)} ${this.th.winTable({ acc: tb.acc(), wasted: tb.wasted, fill: tb.fill })}` };
      this.next('end');
    }
    this.drawTable();
  }
  /** The shredded cap filling `fill` up to its surface at height `y`: black strands in a dark mass, a ragged top. `k` scales the strands (small in the glass on the table). */
  shreds(fill: Pt[], y: number, k = 1) {
    if (fill.length < 3) return; const g = this.g, xs = fill.map((p) => p[0]), ys = fill.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(...ys);
    g.fillStyle(SHRED).fillPoints(V2(fill), true);
    const r = rng(11), n = Math.min(90, Math.round(((x1 - x0) * (y1 - y)) / (3 * k * k)));
    for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), yy = y + r() * (y1 - y), a = r() * Math.PI, l = (0.8 + r()) * k; if (!inPoly(fill, x, yy)) continue; g.lineStyle(0.35 * k + 0.1, i % 3 ? SHRED_D : FIBRE, i % 3 ? 0.9 : 0.8).lineBetween(x - Math.cos(a) * l, yy - Math.sin(a) * l, x + Math.cos(a) * l, yy + Math.sin(a) * l); }
    for (let x = x0 + 0.6 * k; x < x1 - 0.4 * k; x += (0.9 + r() * 0.8) * k) { const h = (0.4 + r() * 1.1) * k; g.lineStyle(0.4 * k, r() < 0.3 ? FIBRE : SHRED, 1).lineBetween(x, y + 0.3 * k, x + (r() - 0.5) * 1.6 * k, y - h); } // strands standing up out of the top
  }
  drawTable() {
    const g = this.g, tb = this.tb, pp = tb.p; g.clear();
    // the glass on the table fills as the jar pours; the jar goes from full to empty
    const gl = this.glass, lvl = Math.cbrt(Math.min(1, tb.fill)), jar0 = pp.pour.jar;
    if (tb.fill > 0) { const top = gl.y - 15.4 + 7.8 * (1 - lvl), hw = 5.4 * lvl; this.shreds([[gl.x - hw, top], [gl.x + hw, top], [gl.x, gl.y - 7.6]], top, 0.35); }
    if (tb.at >= 2) { const j = this.jar, x = j.x - 5, y = j.y - 20, m = settle([[x + 2, y + 3], [x + 8, y + 3], [x + 7.2, y + 12.6], [x + 2.8, y + 12.6]], 0.85 * Math.min(1, tb.left / jar0)); this.shreds(m.fill, m.y, 0.35); } // what is left in the jar on the table
    const st = tb.step, ip = st === 'snip' || st === 'blend' || st === 'pour';
    this.info.setText(tb.steps());
    if (!ip) return;
    const cx = IX + IW / 2;
    // the close-up, in the world (it takes the room's light and glow): a lit box, so the dark cap and what becomes of it show up
    g.fillStyle(0x4c5670, 0.96).fillRoundedRect(IX, IY, IW, IH, 4);
    for (let i = 0; i < 10; i++) { const k = 1 - i / 10; g.fillStyle(0xdce4f2, 0.025).fillEllipse(cx, IY + IH / 2, (IW - 6) * k, (IH - 6) * k); }
    const [lx, ly] = st === 'pour' ? [IX + 34, IY + 52] : [cx, IY + 46], rw = 2 * Math.min(lx - IX, IX + IW - lx) - 6, rh = 2 * Math.min(ly - IY, IY + IH - ly) - 6;
    for (let i = 0; i < 14; i++) { const k = 1 - i / 14; g.fillStyle(0xfff4e6, 0.03).fillEllipse(lx, ly, rw * k, rh * k); } // a soft light behind the vessel
    if (st !== 'snip') { const ty = st === 'pour' ? IY + 82 : IY + 84; g.fillStyle(0xd6dce6, 0.55).fillRect(IX + 1.5, ty, IW - 3, IY + IH - 1.5 - ty); g.lineStyle(0.6, 0xffffff, 0.7).lineBetween(IX + 1.5, ty, IX + IW - 1.5, ty); } // the tablecloth
    g.lineStyle(1, 0x0b0f1a, 0.8).strokeRoundedRect(IX, IY, IW, IH, 4); g.lineStyle(0.5, 0xffffff, 0.35).strokeRoundedRect(IX + 0.8, IY + 0.8, IW - 1.6, IH - 1.6, 3.4);
    if (st === 'snip') { // the cap from above, the cut line, the cut so far and the blade
      g.fillStyle(0x0f1015).fillCircle(cx, IY + 50, 30); g.fillStyle(0x1c1d24).fillCircle(cx, IY + 46, 24); g.lineStyle(0.4, 0x3a3c48).strokeCircle(cx, IY + 46, 24);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.lineBetween(cx, IY + 46, cx + Math.cos(a) * 24, IY + 46 + Math.sin(a) * 24); }
      g.fillStyle(0x2a2c36).fillCircle(cx, IY + 46, 1.6); // the button on top
      for (let x = IX + 18; x < IX + IW - 18; x += 3) { const y = tb.cutY(x); g.fillStyle(0xffffff, 0.9).fillRect(x, y - 0.3, 1.6, 0.6); }
      for (const [x, y, ok] of tb.trail) g.fillStyle(ok ? P.yellow : P.red, 1).fillRect(x - 0.4, y - 0.4, 0.8, 0.8);
      const bx = tb.sx, by = tb.sy, op = Math.abs(Math.sin(tb.stepT * 14)) * 0.5;
      g.lineStyle(1, 0xd9dde4).lineBetween(bx - 9, by - 3 - op * 4, bx, by).lineBetween(bx - 9, by + 3 + op * 4, bx, by);
      g.lineStyle(1, 0x101116).strokeCircle(bx - 11, by - 4 - op * 4, 1.8).strokeCircle(bx - 11, by + 4 + op * 4, 1.8); // black handles
    } else if (st === 'blend') { // the jar, close up: the pieces, the blades, the motor's temperature
      const j0 = IY + 12, j1 = IY + 72, jl = (y: number) => cx - 26 + ((y - j0) / (j1 - j0)) * 8, jr = (y: number) => cx + 26 - ((y - j0) / (j1 - j0)) * 8;
      g.fillStyle(0xffffff, 0.14).fillPoints(V2([[jl(j0), j0], [jr(j0), j0], [jr(j1), j1], [jl(j1), j1]]), true);
      const spin = tb.pulseT > 0 ? this.time.now / 25 : 0; g.lineStyle(1, 0x6f7586).lineBetween(cx - 9 * Math.cos(spin), j1 - 3, cx + 9 * Math.cos(spin), j1 - 3); g.fillStyle(0x4a5066).fillCircle(cx, j1 - 3, 1.4);
      const r = rng(3);
      for (const b of tb.bits) { // ragged scraps of cap, shrinking to strands as the pulses go on
        const y = j1 - 4 - b.h * (j1 - j0 - 10), x = jl(y) + 4 + b.x * (jr(y) - jl(y) - 8), s = 3.6 * b.r, a = (r() - 0.5) * 1.2, c = Math.cos(a), sn = Math.sin(a);
        g.lineStyle(s * 0.8 + 0.4, 0x000000, 0.3).lineBetween(x - c * s + 0.4, y - sn * s + 0.6, x + c * s + 0.4, y + sn * s + 0.6);
        g.lineStyle(s * 0.8, r() < 0.3 ? 0x2a2c34 : SHRED, 1).lineBetween(x - c * s, y - sn * s, x + c * s, y + sn * s);
        g.lineStyle(0.35, FIBRE, 0.9).lineBetween(x - c * s, y - sn * s - s * 0.3, x + c * s, y + sn * s - s * 0.3);
      }
      for (const [w, c, a] of [[1.8, GLASS_IN, 0.7], [0.7, GLASS_HI, 1]] as [number, number, number][]) g.lineStyle(w, c, a).beginPath().moveTo(jl(j0), j0).lineTo(jl(j1), j1).lineTo(jr(j1), j1).lineTo(jr(j0), j0).strokePath();
      g.fillStyle(0x16171d).fillRoundedRect(jl(j0) - 2, j0 - 5, jr(j0) - jl(j0) + 4, 5, 1.4); // the black lid
      g.fillStyle(0x2a2c36).fillRoundedRect(cx - 20, j1, 40, 12, 2); g.lineStyle(0.5, 0x8b93a7, 0.8).lineBetween(cx - 18, j1 + 0.5, cx + 18, j1 + 0.5); g.fillStyle(tb.heat > 0.66 ? P.red : P.lgreen).fillCircle(cx, j1 + 6, 1.6);
      g.fillStyle(0x000000, 0.5).fillRoundedRect(IX + 6, IY + IH - 9, IW - 12, 4, 2); g.fillStyle(tb.heat > 0.66 ? P.red : P.orange).fillRoundedRect(IX + 6, IY + IH - 9, Math.max(3, (IW - 12) * Math.min(1, tb.heat)), 4, 2);
      for (let i = 0; i < pp.pulses; i++) g.fillStyle(i < tb.shred ? P.lgreen : 0x3a3c48).fillCircle(IX + IW - 8 - i * 6, IY + 6, 2);
    } else { // the pour: the jar tipping over the glass, the glass's green band
      const GH = 24, gx = IX + 30, gy = IY + 70, top = gy - GH, hw0 = 16, lvl2 = Math.cbrt(Math.min(1, tb.fill)), [lo, hi] = pp.pour.band;
      const bandY = (f: number) => gy - GH * Math.cbrt(f), sy = gy - GH * lvl2;
      g.fillStyle(P.green, 0.4).fillRect(gx - hw0 - 3, bandY(hi), hw0 * 2 + 6, bandY(lo) - bandY(hi));
      g.fillStyle(0xffffff, 0.14).fillTriangle(gx - hw0, top, gx + hw0, top, gx, gy); // the bowl of the glass
      if (tb.fill > 0) { const hw = hw0 * lvl2; this.shreds([[gx - hw, sy], [gx + hw, sy], [gx, gy]], sy); }
      for (const f of [lo, hi]) g.lineStyle(0.7, P.lgreen, 1).lineBetween(gx - hw0 - 5, bandY(f), gx + hw0 + 5, bandY(f)); // the band's edges, over what is poured
      for (const [w, cl, al] of [[1.8, GLASS_IN, 0.7], [0.7, GLASS_HI, 1]] as [number, number, number][]) { g.lineStyle(w, cl, al).beginPath().moveTo(gx - hw0, top).lineTo(gx, gy).lineTo(gx + hw0, top).strokePath(); g.lineBetween(gx, gy, gx, gy + 12); g.lineBetween(gx - 8, gy + 12, gx + 8, gy + 12); }
      // the jar, tipping about its base: what is left in it settles flat, and tumbles out over the lip
      const a = -tb.tilt * 1.7, px = IX + 74, py = IY + 40, c = Math.cos(a), s = Math.sin(a), P2 = (x: number, y: number): Pt => [px + x * c - y * s, py + x * s + y * c];
      const pts = ([[-9, -30], [9, -30], [6, 0], [-6, 0]] as Pt[]).map(([x, y]) => P2(x, y));
      g.fillStyle(0xffffff, 0.14).fillPoints(V2(pts), true);
      const k = Math.min(1, tb.left / jar0); if (k > 0.005) { const m = settle(([[-8.2, -29.6], [8.2, -29.6], [5.3, -0.8], [-5.3, -0.8]] as Pt[]).map(([x, y]) => P2(x, y)), 0.9 * k); this.shreds(m.fill, m.y); }
      if (tb.flow > 0.03) { // dry shreds falling in clumps, more as the flow grows: off the lip, then into the glass
        const L = P2(-9, -30), Tg: Pt = [gx + (L[0] - gx) * 0.3, sy - 0.5], C: Pt = [L[0] + (Tg[0] - L[0]) * 0.85, L[1] + 0.5];
        const pt = (t: number): Pt => [(1 - t) * (1 - t) * L[0] + 2 * t * (1 - t) * C[0] + t * t * Tg[0], (1 - t) * (1 - t) * L[1] + 2 * t * (1 - t) * C[1] + t * t * Tg[1]];
        const m = Math.round(6 + tb.flow * 16), r = rng(5);
        for (let i = 0; i < m; i++) {
          const [x, y] = pt((tb.stepT * 1.8 + i / m) % 1), w = (0.5 + tb.flow * 1.6) * (0.6 + r());
          for (let j = 0; j < 3; j++) { const ax = (r() - 0.5) * w * 2, ay = (r() - 0.5) * w, an = r() * Math.PI, l = 0.6 + r() * 0.9; g.lineStyle(0.5, j ? SHRED : FIBRE, 1).lineBetween(x + ax - Math.cos(an) * l, y + ay - Math.sin(an) * l, x + ax + Math.cos(an) * l, y + ay + Math.sin(an) * l); }
        }
      }
      for (const [w, cl, al] of [[1.8, GLASS_IN, 0.7], [0.7, GLASS_HI, 1]] as [number, number, number][]) g.lineStyle(w, cl, al).strokePoints(V2(pts), true);
      g.fillStyle(0x16171d).fillPoints(V2(([[-9.6, -30], [9.6, -30], [9.2, -33], [-9.2, -33]] as Pt[]).map(([x, y]) => P2(x, y))), true); // the black lid, off: the rim it sat on
      g.fillStyle(0x4a5066).fillPoints(V2(([[-6.5, 0], [6.5, 0], [6, 3.2], [-6, 3.2]] as Pt[]).map(([x, y]) => P2(x, y))), true); // the jar's collar, where the hand holds it
    }
  }

  // ---------------------------------------------------------------- XG: one camera from the hall to the table, in the 3D set
  /** What the 3D set needs of the scene: where the table's play sits in the table pose, the things on the table where the 3D table has them, the mask that lets the flat and the table hide him. */
  make3(x3: HatSet3D) {
    const keep = { cam: [...x3.cam] as V3, pitch: x3.pitch }, [tx, tz, , th] = HT.table, mid: V3 = [tx, th, tz];
    x3.pose(x3.table);
    const [fx, fy] = x3.project(x3.seat), [mx, my] = x3.project(mid), on = (q: number[]): [number, number] => x3.project([tx + q[0], th + 0.01, tz + q[1]]);
    this.tp = { x: fx, y: fy, k: (x3.scale(x3.seat) * HT.kx * WALK_K) / TABLE_K }; // the table's drawing of him, as large as the walk's would be there
    this.mid0 = { x: mx, y: my, s: x3.scale(mid), k: x3.scale(x3.seat) * HT.kx };
    this.plate.setPosition(...on(HT.plate)).setAlpha(0); this.glass.setPosition(...on(HT.glass)); this.jar.setPosition(...on(HT.jar)); // the plate is the set's own; the cap lands on it
    x3.pose(keep);
    const gm = (this.maskG = this.make.graphics({}, false)).createGeometryMask(); for (const o of [this.peter, this.carry, ...this.things.flatMap((t) => [t.o, t.prop])]) o?.setMask(gm); // what he gathers and its stands too: the flat passes in front of them
  }
  /** The table's middle on screen in the table pose, and how many units a metre is there; how many a walk unit is at his place. */ mid0 = { x: 160, y: 134, s: 1, k: 1 };
  /** XG, the walk: the camera tracks the frame's middle along the hall; Peter, what he gathers and the viewfinder, where it sees them. */
  drawWalk3(x3: HatSet3D) {
    const s = this.shot, f = s.frame(), kx = HT.kx, fw = s.fw;
    x3.pose(x3.walk); x3.cam[0] = (s.fx + fw / 2) * kx;
    const at = (u: number, h: number) => x3.project([u * kx, h * kx, 0]), k = x3.scale([s.px * kx, 0, 0]) * kx, [px, py] = at(s.px, 0);
    this.peter.setTexture(pkey(this.fit(), f)).setPosition(px, py).setScale((WALK_K * k) / RT).setFlipX(s.dir < 0);
    this.carry!.setPosition(...at(s.px + s.dir * 7, 20)).setScale(k / RT);
    for (const t of this.things) { t.prop?.setPosition(...at(t.x, 0)).setScale(k / RT); t.o.setPosition(...at(t.x, t.kind === 'blazer' ? 52 : -KINDS[t.kind].dy)).setScale(k / RT); }
    this.foot = [s.px * kx, 0]; x3.focus = [s.px * kx, 1, 0];
    const g = this.vf; g.clear();
    drawViewfinder(g, s, 160 - (fw / 2) * k, 160 + (fw / 2) * k, 30, 176, this.time.now);
    drawHold(g, s, px, py - 58 * k); drawCut(g, s);
    this.info.setText(s.info());
  }
  /** The way through: on along the hall's line to past the flat, then across to his place behind the table; the camera starts where the walk left it. */
  goSet(x3: HatSet3D) {
    const x0 = this.shot.px * HT.kx, xb = HT.flat[1] - 0.1, [sx, , sz] = x3.seat, L = xb - x0 + Math.hypot(sx - xb, sz);
    this.go = { x0, xb, d: 0, L, c0: x3.cam[0], T: L / (this.p.speed * HT.kx) };
  }
  tableFocus(): V3 { const [tx, tz, , th] = HT.table; return [tx, th, tz - 0.3]; }
  /**
   * XG, through to the set: he walks on past the end of the hall and round to his place behind the table; the camera keeps
   * with him past the black flat, which wipes across the picture (behind it the light, the look, the music and the panel
   * change), and glides into the table pose as he gets there. With reduced motion, a cut through black.
   */
  through3(x3: HatSet3D, _dt: number) {
    const G = this.go!, t = this.phaseT;
    if (this.calm) {
      if (!this.setReady) { this.black.setAlpha(1).setDepth(905); this.toTable(); this.seat(); x3.pose(x3.table); x3.focus = this.tableFocus(); }
      if (t >= DARK) { this.black.setAlpha(0).setDepth(880); this.next('table'); }
      return;
    }
    const u = Math.min(1, t / G.T), v = this.p.speed * HT.kx, e = smooth((u - 0.45) / 0.55);
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = 3 * u ** 2 - 2 * u ** 3; // across at his pace at first, settling on the table's place
    x3.pose(x3.walk, x3.table, e); x3.cam[0] = h00 * G.c0 + h10 * G.T * v + h01 * x3.table.cam[0];
    if (!this.setReady && x3.cam[0] >= (HT.flat[0] + HT.flat[1]) / 2) this.toTable(); // the flat is across the whole picture
    G.d = G.L * u;
    const [sx, , sz] = x3.seat, a = G.d - (G.xb - G.x0), seg = Math.hypot(sx - G.xb, sz), x = a < 0 ? G.x0 + G.d : G.xb + ((sx - G.xb) * a) / seg, z = a < 0 ? 0 : (sz * a) / seg;
    const k = x3.scale([x, 0, z]) * HT.kx, F = this.tableFocus(); this.foot = [x, z];
    x3.focus = [x + (F[0] - x) * e, 1 + (F[1] - 1) * e, z + (F[2] - z) * e];
    if (u >= 1) { x3.pose(x3.table); this.seat(); this.next('table'); return; }
    this.peter.setTexture(pkey(this.fit(), 1 + (Math.floor(G.d / (5 * HT.kx)) % 6))).setPosition(...x3.project([x, 0, z])).setScale((WALK_K * k) / RT).setFlipX(false);
    this.carry!.setPosition(...x3.project([x + 7 * HT.kx, 20 * HT.kx, z])).setScale(k / RT);
  }
  /** XG, every frame: his contact shadow, the things on the table while the camera moves, and what of him the flat and the table hide. */
  place3(x3: HatSet3D) {
    x3.hero = [this.foot[0], this.foot[1], 1, 0];
    if (this.phase === 'through' && this.setReady) { // on the table, as the camera glides in
      const [tx, tz, , th] = HT.table, on = (q: number[]): V3 => [tx + q[0], th + 0.01, tz + q[1]], k = x3.scale([tx, th, tz]) / this.mid0.s;
      for (const [o, q] of [[this.glass, HT.glass], [this.jar, HT.jar]] as [Im, number[]][]) o.setPosition(...x3.project(on(q))).setScale(S * k);
    }
    const m = this.maskG!; m.clear().fillStyle(0xffffff);
    const [f0, f1, fz] = HT.flat, A: V3 = [f0, 1, fz + 0.06], B: V3 = [f1, 1, fz + 0.06];
    if (x3.depth(A) > 0.2 && x3.depth(B) > 0.2) { const a = x3.project(A)[0], b = x3.project(B)[0]; if (b > -20 && a < W + 20) { m.fillRect(-20, -20, a + 20, H + 40).fillRect(b, -20, W + 20 - b, H + 40); return; } }
    const [tx, tz, tr, th] = HT.table, cl = (x: number) => Phaser.Math.Clamp(x, -20, W + 20), rim: [number, number][] = [];
    for (let i = 16; i >= 0; i--) { const a = (Math.PI * i) / 16; rim.push(x3.project([tx - Math.cos(a) * (tr + 0.025), th + 0.01, tz - Math.sin(a) * (tr + 0.025)])); }
    const R = x3.project([tx + tr + 0.09, 0, tz]), L = x3.project([tx - tr - 0.09, 0, tz]);
    const pts: [number, number][] = [[-20, -20], [W + 20, -20], [W + 20, H + 40], [cl(R[0]), H + 40], [cl(R[0]), Math.min(R[1], H + 40)], ...rim, [cl(L[0]), Math.min(L[1], H + 40)], [cl(L[0]), H + 40], [-20, H + 40]];
    m.fillPoints(pts.map(([x, y]) => new Phaser.Math.Vector2(x, y)), true);
  }
  /** XG, the walk-off: once he is up, the camera pulls back to the wide shot of the shell, and what is on the table goes with the table; he walks off along his line. */
  outro3(x3: HatSet3D, t: number, dt: number) {
    if (t < OUT_WALK) return;
    if (!this.tbl) {
      const c = this.add.container(0, 0); c.add([this.plate, this.glass, this.jar, this.napkin, this.capObj, this.g]);
      this.children.moveTo(c, this.children.getIndex(this.peter) + 1); this.tbl = { c, p0: [this.mid0.x, this.mid0.y], s0: this.mid0.s };
    }
    if (!this.calm) x3.pose(x3.table, x3.wide, smooth((t - OUT_WALK) / (OUT_DIM[0] - OUT_WALK)));
    const [tx, tz, , th] = HT.table, [mx, my] = x3.project([tx, th, tz]), k = x3.scale([tx, th, tz]) / this.tbl.s0, [p0x, p0y] = this.tbl.p0;
    this.tbl.c.setScale(k).setPosition(mx - p0x * k, my - p0y * k);
    this.walked += 1.3 * dt;
    const [sx, , sz] = x3.seat, x = sx + this.walked, kk = x3.scale([x, 0, sz]) * HT.kx, [px, py] = x3.project([x, 0, sz]);
    this.peter.setTexture(okey(1 + (Math.floor(this.walked / 0.34) % 6))).setPosition(px, py - 6 * this.tp.k * (kk / this.mid0.k)).setScale((WALK_K * kk) / RT);
    this.foot = [x, sz];
  }

  // ---------------------------------------------------------------- the walk-off
  /** He takes the napkin out of his collar, stands and walks off to the right; the closing captions come up, and the picture goes dark. Enter skips. */
  outro(dt: number) {
    const t = this.phaseT;
    if (just('b') || t >= OUT_T) return this.end();
    if (this.bubble && t > OUT_STAND - 0.3) this.bubble.setAlpha(Math.max(0, 1 - (t - OUT_STAND + 0.3) / 0.3));
    if (t >= OUT_STAND && t < OUT_WALK + 0.1) { // the napkin out of his collar, onto the table beside the plate, as he stands (timed on the phase's clock, like the rest of the walk-off)
      if (!this.napkin.visible) { this.napkin.setVisible(true); this.peter.setTexture(okey(0)); this.stand0 = this.peter.y; snd.move(); }
      const L = Phaser.Math.Linear, e = Math.min(1, (t - OUT_STAND) / 0.45) ** 2, [ax, ay] = this.at(160, 112), [bx, by] = this.at(146, 133);
      this.napkin.setPosition(L(ax, bx, e), L(ay, by, e)).setScale(S * 1.6 * L(Math.min(1.4, this.tp.k), this.tp.k, e));
      if (t < OUT_WALK) this.peter.setY(L(this.stand0, this.at(160, SEAT - 6)[1], Math.sin((Math.min(1, (t - OUT_STAND) / 0.4) * Math.PI) / 2)));
    }
    if (this.x3) this.outro3(this.x3, t, dt);
    else if (t >= OUT_WALK) { this.walked += OUT_V * dt; this.peter.setTexture(okey(1 + (Math.floor(this.walked / 9) % 6))).setX(160 + this.walked); }
    OUT_CARD.forEach((c0, i) => { const c1 = OUT_CARD[i + 1] ?? OUT_T, k = Math.min(smooth((t - c0) / 0.5), i + 1 < OUT_CARD.length ? 1 - smooth((t - c1 + 0.4) / 0.4) : 1); this.cards[i]?.setAlpha(Math.max(0, k)); });
    this.black.setAlpha(0.35 * smooth((t - OUT_CARD[0]) / 0.6) + 0.65 * smooth((t - OUT_DIM[0]) / (OUT_DIM[1] - OUT_DIM[0]))); // the picture dims under the captions, then goes dark
  }
  end() {
    this.ended = true; const r = this.result!;
    finish(this, this.def, { success: true, stars: r.stars, egg: r.egg, title: `${this.th.dish[0].toUpperCase()}${this.th.dish.slice(1)}, eaten`, text: r.text });
  }
  next(ph: Phase) { this.phase = ph; this.phaseT = 0; }

  update(_t: number, dms: number) {
    if (this.ended) { this.tell(); return; }
    const dt = Math.min(0.05, dms / 1000); this.phaseT += dt;
    if (this.phase === 'walk') this.walk(dt);
    else if (this.phase === 'through') this.through(dt);
    else if (this.phase === 'table') this.table(dt);
    else { this.outro(dt); if (!this.ended) this.drawTable(); }
    if (this.x3 && !this.ended) this.place3(this.x3);
    if (!this.ended) this.tell();
  }
}
