import Phaser from 'phaser';
import { W, T, held, just, finish, cam, img, panel, who, xgOn } from '../core';
import { snd, music, stopLoops } from '../audio';
import { D, S, tex, lg, rg, rr, el, line, rng, parts, OUT, drawPeter, type C2, type Fit } from '../art';
import type { LevelDef } from '../content';
import { texAt, hifi, type HiFi } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { WHITEBOARD_3D } from '../gfxTiers';
import { Whiteboard3D } from './whiteboard3d';
import { InkFx } from '../looks/bay';
import { WB } from '../gfx3d/platformIndoor';
import type { V3 } from '../gfx3d/engine';
import { TrackingShot, drawViewfinder, drawHold, drawCut, shotHelp, wrapCard, type ShotParams } from './trackingShot';
import { PROPS as HT_PROPS, STRIDE } from './HatTrick';
import { bayWalk } from './bayWalk';

const AUTO = new URLSearchParams(location.search).has('auto');
const H2 = 90; // half the picture's height, in the scene's units

/**
 * The whiteboard (mechanic `whiteboard`, spec §10.24): a lesson given at a whiteboard, played with the marker.
 * The arrows move the marker's tip over the board and Space holds it down to draw. The board fills in as the lesson goes:
 * terms that are already in hand (ticked), barriers to underline as they are written up, then pieces on magnets, each to be
 * joined by a line to the barrier it takes away, without the line running through any other word, and last a sum whose
 * answer is traced over a dotted figure. Faults: a line run through a word (a smudge), a piece joined to the wrong
 * barrier, a wild trace. The ink is limited. Everything about the setting (the room, the music, the words) is in THEMES
 * and the level's params; the lead's blazer shrinks a step with each stage (`tight`), which is this level's own joke. When the
 * lesson is over he turns, tugs at the blazer and walks out of shot (`end`), while the last line is on the panel.
 *
 * A level can start with the walk to the board (`params.walk`, `iridium`): a tracking shot, by the rules of trackingShot.ts,
 * in which he gathers what the lesson needs and pushes the board to its mark; then the move to the board (`glide`); then the
 * lesson; one level, with no card in between, and its stars the worse of the walk's (by takes) and the lesson's.
 * In SD and HD the walk is seen side-on (the theme's `walk.room`, with its own hi-fi look), and the move to the board is the
 * camera pushing in on the board's face until it fills the place it has in the lesson, then a cross-fade into the lesson
 * (the hi-fi layer changes looks under it, `HiFi.swap`). In XG the walk is played in the lesson's own 3D bay, as one
 * continuous shot: the camera tracks the frame side-on from further back, then glides into the lesson's place while he lets
 * go of the board and steps back beside it; the walk's hall lies across the bay on his line (`Rig`) and the board, pushed,
 * rolls in 3D. At the end of the lesson the camera pulls back as he walks off. With reduced motion every move is a cut.
 */
interface Theme {
  music: string; room: (c: C2) => void; /** The room's hi-fi look (hifiLooks.ts). */ hifi?: string; heading: string; title: string;
  win: (o: { faults: number; secs: number; acc: number }) => string;
  /** The walk to the board, where a level has one: the hall seen side-on and its look, the panel's heading, how the shot ends (for the controls panel), the line once everything is gathered, the line when it is done. */
  walk?: { room: (c: C2) => void; hifi?: string; heading: string; goal: string; onward: string; win: (takes: number) => string };
}
export const BX0 = 100, BX1 = 312, BY0 = 8, BY1 = 160; // the board's writing surface
const INKC = 0x1c1f2a, BLUE = 0x2350c8, RED = 0xc8202e, GREEN = 0x1f8a4c;
const THEMES: Record<string, Theme> = {
  iridium: {
    music: 'factory', room: (c) => bay(c), hifi: 'bay', heading: 'THE WHITEBOARD · 29 JUNE 2026', title: 'One plus one equals three',
    win: ({ faults, secs, acc }) => `The equation is on the board in ${Math.round(secs)} s, with ${faults ? `${faults} fault${faults > 1 ? 's' : ''}` : 'no faults'}; the 3 traced ${Math.round(acc * 100)}% on the line.`,
    walk: {
      room: (c) => bayWalk(c), hifi: 'baywalk', heading: 'THE BAY · TRACKING SHOT',
      goal: 'Gather everything, then push the whiteboard to its mark at the end of the hall as the camera gets there: it rolls slowly, and stops on its mark.', onward: 'Now push it to its mark, with the camera.',
      win: (n) => `Blazer on, the marker in his pocket, the magnets on the tray and the board on its mark, all in shot${n > 1 ? ` (take ${n})` : ', in one take'}. To the board.`,
    },
  },
};

// ------------------------------------------------------------------ the walk to the board
const FLOOR = 152; // where feet stand in the side-on hall (SD, HD), as in the hat trick's
type Kind = 'blazer' | 'marker' | 'magnets' | 'board';
/** What each thing to gather stands on and how far up it sits (units above the floor), what the caption says of it once gathered, and whether it is carried in the hand or pushed ahead (otherwise it is worn, or pocketed). */
const KINDS: Record<Kind, { stand?: string; dy: number; verb: string; carry?: boolean; push?: boolean }> = {
  blazer: { stand: 'ht_coat', dy: -3, verb: 'on' }, marker: { stand: 'ht_side', dy: -17, verb: 'in his pocket' }, magnets: { stand: 'ht_trolley', dy: -20, verb: 'in hand', carry: true }, board: { dy: 0, verb: 'rolling', push: true },
};
/** Pushing: both arms straight out in front. */ const PUSH_ARMS = 1.3;
/**
 * The walk's props, drawn for the game: the hat trick's coat stand, blazer and trolley, and this walk's own side table with the
 * marker on it, a clear box of round magnets, and the mobile whiteboard itself, seen face-on, with its pen tray, two legs and
 * castors. Each is a texture `wbx_<key>` at `res` pixels a unit (the board fine enough for the camera to push in on it).
 */
const PROPS: Record<string, [w: number, h: number, fn: (c: C2) => void, res?: number]> = {
  ht_coat: HT_PROPS.ht_coat, ht_blazer: HT_PROPS.ht_blazer, ht_trolley: HT_PROPS.ht_trolley,
  ht_side: [14, 18, (c) => { el(c, 7, 2, 6.6, 1.4, lg(c, 0, 0, 0, 4, [0, '#e4e8ee'], [1, '#8b93a7']), OUT, 0.3); rr(c, 6.2, 3, 1.6, 13, 0.3, '#5f6678', OUT, 0.25); el(c, 7, 16.6, 5, 1.2, '#3a3c48', OUT, 0.3); }],
  ht_marker: [9, 3, (c) => { rr(c, 0.6, 0.6, 5.6, 1.8, 0.8, '#2350c8', OUT, 0.25); rr(c, 5.8, 0.6, 2.4, 1.8, 0.6, '#e8ebef', OUT, 0.25); line(c, 8.2, 1.5, 8.8, 1.5, '#1c1f2a', 0.6); }],
  ht_magnets: [12, 7, (c) => { rr(c, 0.6, 1.2, 10.8, 5.4, 0.8, 'rgba(220,232,250,.55)', 'rgba(60,70,90,.8)', 0.35); ([['#c8202e', 2.6], ['#2350c8', 5], ['#1f8a4c', 7.4], ['#1c1f2a', 9.6]] as [string, number][]).forEach(([col, x], i) => el(c, x, 3.4 + (i % 2) * 1.2, 1.1, 1.1, col, OUT, 0.2)); line(c, 1, 1.4, 11, 1.4, 'rgba(255,255,255,.7)', 0.3); }],
  ht_board: [56, 64, (c) => {
    for (const x of [6, 50]) { rr(c, x - 0.8, 40, 1.6, 21, 0.3, lg(c, x - 1, 0, x + 1, 0, [0, '#c9ced7'], [1, '#8b93a7']), OUT, 0.25); rr(c, x - 5, 59.6, 10, 1.4, 0.5, '#6f7586', OUT, 0.25); el(c, x - 4, 62.4, 1.3, 1.3, '#23262f'); el(c, x + 4, 62.4, 1.3, 1.3, '#23262f'); } // the legs on castors
    rr(c, 1, 2, 54, 38, 1, lg(c, 0, 2, 0, 40, [0, '#e4e8ee'], [1, '#a9b0bd']), OUT, 0.4); rr(c, 2.4, 3.4, 51.2, 35.2, 0.4, lg(c, 2, 3, 54, 39, [0, '#ffffff'], [0.6, '#f2f4f7'], [1, '#e2e6ec'])); // the frame, the white face
    c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.moveTo(12, 3.4); c.lineTo(20, 3.4); c.lineTo(8, 38.6); c.lineTo(2.4, 38.6); c.closePath(); c.fill(); // its gloss
    rr(c, 4, 40.2, 48, 1.6, 0.5, '#b8bec8', OUT, 0.3); rr(c, 30, 39.4, 4, 1, 0.4, '#c8202e'); rr(c, 35, 39.4, 4, 1, 0.4, '#1c1f2a'); // the pen tray, two spare markers
  }, 16],
};
/** The board sprite's white face (its units, from its top-left), and the lesson's board face it is pushed in on until it fills it. */
const FACE = { x: 2.4, y: 3.4, w: 51.2, h: 35.2 };
/** The move to the board in SD and HD: how long the camera pushes in (s), how long it holds before the cross-fade, how long the cross-fade takes. */
const PUSH_T = 1.8, HOLD_T = 0.2, XF_T = 1.0;

/**
 * A factory bay as Rocket Lab's video shows it (read from its frames, 29 June 2026; docs/research/iridium-references.md):
 * a high hall under rows of strip lights, the back wall a band of lit office windows under a white fascia, a row of large
 * white cylinders lying on low cradles along the left with dark navy, bolted end faces, a red hose coiled on the nearest
 * and red cables hanging from the roof, a polished grey floor, and a whiteboard on a mobile stand. The back of the hall is
 * bright, the foreground dimmer and cooler. The video does not say which factory it is, or what the cylinders are, and
 * the game does not either: they are drawn plain, without the emblem on their faces. The board is drawn face-on (in the
 * video it stands side-on), so the marker can move over it.
 *
 * `part` (art.ts `parts`) picks what is drawn, in the same order: 1 the hall (ceiling, back wall, floor), 2 its things
 * (the cylinders, the hose and cables, the board's stand), 4 what gives off light (the strip lights, the windows),
 * 8 the board's frame, 16 its white face, 32 its pen tray and the spare markers in it. The hi-fi look (looks/bay.ts) draws them on separate layers.
 */
export function bay(real: C2, part = 63) {
  const pick = parts(real, part), r = rng(29); let c = pick(1);
  c.fillStyle = lg(c, 0, 0, 0, 120, [0, '#4c525e'], [0.35, '#7d8492'], [1, '#959caa']); c.fillRect(0, 0, 320, 120);
  rr(c, 0, 44, 320, 1.4, 0, 'rgba(60,66,80,.5)'); for (let x = 0; x < 320; x += 26) line(c, x, 44, x, 62, 'rgba(60,66,80,.25)', 0.4);
  rr(c, 0, 62, 320, 7, 0, '#e4e7ec'); rr(c, 0, 69, 320, 0.8, 0, 'rgba(60,66,80,.45)'); // the white fascia over the offices (lettered VEHICLE INTEGRATION in the video; under the caption panel here, so left plain)
  rr(c, 0, 70, 320, 18, 0, '#69707e'); for (let x = 0; x < 320; x += 14) line(c, x, 70, x, 88, '#4e5462', 0.7); // the offices' window wall
  rr(c, 0, 88, 320, 28, 0, lg(c, 0, 88, 0, 116, [0, '#6d7482'], [1, '#5c6370']));
  c.fillStyle = lg(c, 0, 116, 0, 180, [0, '#8c93a1'], [0.35, '#767d8c'], [1, '#585f6e']); c.fillRect(0, 116, 320, 64); // the polished floor, darker towards the camera
  for (let i = 0; i < 120; i++) el(c, r() * 320, 118 + r() * 62, 0.4 + r() * 1.6, 0.1 + r() * 0.2, `rgba(255,255,255,${0.03 + r() * 0.07})`); // lights in the polished floor
  c = pick(4);
  for (let y = 6; y < 40; y += 7) for (let x = -10 + (y % 14); x < 320; x += 34) { rr(c, x, y, 22 - y * 0.2, 1.4, 0.6, '#f6f8fb'); c.fillStyle = rg(c, x + 10, y + 1, 0, 14, [0, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,0)']); c.fillRect(x - 6, y - 8, 34, 18); }
  for (let x = 0; x < 320; x += 14) rr(c, x + 1, 71.5, 12, 15, 0.3, lg(c, 0, 71, 0, 87, [0, '#fbfaf4'], [1, '#e6e8e6'])); // lit office windows, slightly warm
  c = pick(2);
  for (const [x0, x1] of [[34, 70], [8, 52]]) line(c, x0, 0, x1, 70, 'rgba(200,32,46,.8)', 0.5); // red cables hanging from the roof
  // the white cylinders on their cradles, receding to the right
  for (let i = 4; i >= 0; i--) {
    const x = 18 + i * 22, cy = 86 - i * 2.2, R = 24 - i * 3.2, fx = x + R * 0.12;
    rr(c, x - R * 0.5, cy + R * 0.9, R, 3, 0.6, '#2a2f3a'); for (const dx of [-0.4, 0.4]) line(c, x + dx * R, cy + R * 0.9, x + dx * R * 1.2, cy + R * 1.5 + 10, '#22262f', 1.2); // the low dark cradle
    rr(c, x - R * 0.22, cy - R, R * 0.34, R * 2, 0, lg(c, 0, cy - R, 0, cy + R, [0, '#c9ced6'], [0.45, '#eef0f3'], [1, '#a5acb8'])); el(c, x - R * 0.22, cy, R * 0.36, R, lg(c, x - R, 0, x + R, 0, [0, '#b9bfc9'], [0.5, '#e4e7ec'], [1, '#a5acb8']), OUT, 0.4); // the white body, seen at an angle
    el(c, fx, cy, R * 0.36, R * 0.96, lg(c, 0, cy - R, 0, cy + R, [0, '#26304a'], [1, '#121827']), OUT, 0.4); // its dark navy end face
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; el(c, fx + Math.cos(a) * R * 0.31, cy + Math.sin(a) * R * 0.86, 0.32, 0.32, 'rgba(190,198,214,.7)'); } // the ring of bolts round its rim
    el(c, fx, cy, R * 0.1, R * 0.26, '#3c4458', OUT, 0.3); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; line(c, fx, cy, fx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.55, 'rgba(120,128,146,.5)', 0.4); }
    for (const dy of [-0.18, 0.2]) { rr(c, fx, cy + dy * R - 0.9, R * 0.3, 1.8, 0.6, lg(c, 0, cy + dy * R - 1, 0, cy + dy * R + 1, [0, '#aab1bd'], [1, '#5d6474']), OUT, 0.25); for (let s = 1; s < 5; s++) line(c, fx + s * R * 0.06, cy + dy * R - 0.9, fx + s * R * 0.06, cy + dy * R + 0.9, 'rgba(40,44,56,.6)', 0.25); } // the spring-loaded rods standing out of the hub
  }
  for (let k = 0; k < 4; k++) el(c, 12 + k * 1.2, 61.6 - k * 0.8, 6 - k * 0.6, 1.6, undefined, '#c8202e', 0.9); // a red hose coiled on top of the nearest
  // the whiteboard on its stand: two aluminium legs on castors, an aluminium frame, a pen tray
  for (const x of [BX0 + 6, BX1 - 6]) { rr(c, x - 1.2, BY1, 2.4, 14, 0.4, '#9aa0aa', OUT, 0.3); rr(c, x - 6, 173, 12, 1.6, 0.6, '#6f7582', OUT, 0.3); el(c, x - 5, 176.6, 1.6, 1.6, '#23262f'); el(c, x + 5, 176.6, 1.6, 1.6, '#23262f'); }
  c.fillStyle = 'rgba(20,24,34,.3)'; c.beginPath(); c.ellipse((BX0 + BX1) / 2, 177, 110, 3, 0, 0, Math.PI * 2); c.fill();
  c = pick(8); rr(c, BX0 - 3, BY0 - 3, BX1 - BX0 + 6, BY1 - BY0 + 6, 1.4, lg(c, 0, BY0, 0, BY1, [0, '#d9dde3'], [1, '#9aa0aa']), OUT, 0.5);
  c = pick(16); rr(c, BX0, BY0, BX1 - BX0, BY1 - BY0, 0.6, lg(c, BX0, BY0, BX1, BY1, [0, '#ffffff'], [0.55, '#f2f4f7'], [1, '#e6e9ee']));
  c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.moveTo(BX0 + 40, BY0); c.lineTo(BX0 + 70, BY0); c.lineTo(BX0 + 20, BY1); c.lineTo(BX0 - 10 + 10, BY1); c.closePath(); c.fill(); // a sheen on the gloss
  c = pick(32); rr(c, BX0 + 8, BY1 + 1, BX1 - BX0 - 16, 2.6, 0.8, '#b8bec8', OUT, 0.35); rr(c, BX0 + 150, BY1 - 0.4, 10, 1.6, 0.6, '#c8202e', OUT, 0.2); rr(c, BX0 + 166, BY1 - 0.4, 10, 1.6, 0.6, '#1c1f2a', OUT, 0.2); // spare markers in the tray
}

type Phase = 'walk' | 'glide' | 'intro' | 'have' | 'lesson' | 'shortcut' | 'sum' | 'end';
type WalkParams = ShotParams & { items: [Kind, number, string][] };
type Im = Phaser.GameObjects.Image;
/**
 * Where the lead stands in the 3D bay (XG): on the floor along the line z = `z` (metres), at `xL` for the lesson, where the
 * scene's (52, 176) is seen; his drawing is 36 of the walk's units across, so a unit there is `kx` metres. For the walk: unit 0
 * of its hall is at x = `a`; the camera tracks the frame's middle `zw` metres from the board's plane; a pushed board rolls with
 * its left edge at his hands, and the shot's `gap` puts him where the board ends on its mark (x = 0) with the camera's frame
 * stopped; `rest` is where the board waits.
 */
interface Rig { z: number; xL: number; kx: number; a: number; zw: number; gap: number; rest: number }
/** How long the walk-off runs (s); when he stops tugging at the blazer and walks; his pace (the lesson's units a second). */
const OUT_T = 4.4, OUT_WALK = 1.2, OUT_V = 52;
const smooth = (k: number) => { k = Phaser.Math.Clamp(k, 0, 1); return k * k * (3 - 2 * k); };
interface Box { key: string; x: number; y: number; w: number; h: number }
interface Term extends Box { label: string; role: 'have' | 'barrier'; tick?: boolean; t: Phaser.GameObjects.Text; on: boolean; under?: boolean; hits: number }
interface Piece extends Box { label: string; to: string; t: Phaser.GameObjects.Text; done: boolean; vis: number }
type Pt = [number, number];
const pad = (b: Box, d: number): Box => ({ key: b.key, x: b.x - d, y: b.y - d, w: b.w + 2 * d, h: b.h + 2 * d });
const inside = (b: Box, x: number, y: number) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
/** A figure to trace, as a path in units around its centre. */
function glyph(ch: string, cx: number, cy: number, s: number): Pt[] {
  const out: Pt[] = [];
  if (ch === '3') {
    for (let a = -2.6; a <= 1.57; a += 0.12) out.push([cx + Math.cos(a) * 7 * s, cy - 8 * s + Math.sin(a) * 7.5 * s]);
    for (let a = -1.57; a <= 2.6; a += 0.12) out.push([cx + Math.cos(a) * 8 * s, cy + 7.5 * s + Math.sin(a) * 8.5 * s]);
  }
  return out;
}

export class WhiteboardScene extends Phaser.Scene {
  def!: LevelDef; p: any; th!: Theme; phase: Phase = 'intro'; phaseT = 0; t = 0; ended = false;
  x = 260; y = 120; vx = 0; vy = 0; down = false; stroke: Pt[] = []; strokeFrom = ''; blocked = false; inks: { pts: Pt[]; col: number; kind: 'under' | 'link' | 'trace' }[] = [];
  terms: Term[] = []; pieces: Piece[] = []; li = 0; ink = 0; inkMax = 0; faults = 0; trace: Pt[] = []; traced: Pt[][] = []; acc = 0; wipe = 0; flash = 0; flashBox?: Box;
  g!: Phaser.GameObjects.Graphics; cap!: Phaser.GameObjects.Text; task!: Phaser.GameObjects.Text; stat!: Phaser.GameObjects.Text; peter!: Phaser.GameObjects.Image; head!: Phaser.GameObjects.Text;
  sumT: Phaser.GameObjects.Text[] = []; sumBoxes: Box[] = []; sketchT?: Phaser.GameObjects.Text; tight = 0;
  bot: { to: Pt; pen: boolean }[] = []; botWait = 0; hf?: HiFi; /** XG graphics: the bay and the board drawn in 3D under the scene (whiteboard3d.ts), and the HD look's glints and wipe over it. */ x3?: Whiteboard3D; inkFx?: InkFx;
  ui!: Phaser.GameObjects.Graphics; hd!: Phaser.GameObjects.Text; /** How far he has walked off (the lesson's units). */ walked = 0; calm = false; rig?: Rig;
  /** XG, the board's words and ink as the camera pulls back at the end. */ bd?: Phaser.GameObjects.Container;
  /** The walk to the board: its params, its rules, the things to gather, and what he carries or pushes. */
  wp?: WalkParams; shot?: TrackingShot; things: { kind: Kind; x: number; h: number; o?: Im; prop?: Im }[] = []; carry?: Im; tray?: Im; vf?: Phaser.GameObjects.Graphics;
  glide?: { cam: V3; board: number; x: number };
  /** Taking hold of the board along it: how far ahead of where he is he is still drawn, stepping back to it (walk units); SD and HD: how far from his hands the board is still drawn, rolling to them. */
  back = 0; bxs = 0;
  /** SD and HD: the walk is side-on (`flat`), the board he pushes, the hall's plain picture, the HUD's own camera where the hi-fi layer has none, the cross-fade. */
  flat = false; board?: Im; walkBg?: Im; hudCam?: Phaser.Cameras.Scene2D.Camera; xf?: { snap: boolean; img?: Im; t: number };
  constructor() { super('Whiteboard'); }

  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    if (this.wp && this.phase === 'walk') return { title: 'The tracking shot', ...shotHelp(this.wp, this.th.walk!.goal) };
    if (this.phase === 'glide') return { title: 'To the board', rows: [['—', 'Nothing to press: the camera goes to the board, and the lesson starts by itself.']], note: 'Next, the lesson: you hold the marker.' };
    const rows: [string, string][] = [['← ↑ ↓ →', 'Move the marker over the board.'], ['Space', 'Hold to press the marker on the board and draw; let go to lift it.']];
    const note: Record<Phase, string> = {
      walk: '', glide: '',
      intro: 'Watch the board: the lesson is about to start. You can already try the marker; nothing counts yet, and Enter skips ahead.',
      have: 'The first terms are already ticked: Rocket Lab has them. Enter skips ahead; the clock starts with the first barrier.',
      lesson: 'Underline each barrier as it goes up: one line under all of it, just below it, without touching the words.',
      shortcut: 'Join each magnet at the bottom to the barrier it takes away: press Space on the magnet, draw to the barrier (the line ends when it reaches it), let go. One barrier takes two magnets. A line through any other word smudges it, and a piece joined to the wrong barrier is wiped off: both are faults.',
      sum: 'Trace the dotted figure to finish the sum. Stay on the dots: wild lines count against you.',
      end: 'The lesson is over, and he is off. Enter skips.',
    };
    return { title: 'The whiteboard', rows, note: `${note[this.phase]} The marker’s ink is limited (the bar on the left). Three stars for at most one fault inside ${this.p.par} s.` };
  }
  init(d: { def: LevelDef }) {
    this.def = d.def; this.p = d.def.params; this.th = THEMES[this.p.theme];
    this.wp = this.th.walk ? this.p.walk : undefined; this.shot = undefined; this.things = []; this.carry = this.tray = undefined; this.vf = undefined; this.glide = undefined; this.rig = undefined; this.bd = undefined; this.walked = 0;
    this.flat = false; this.board = this.walkBg = this.hudCam = undefined; this.xf = undefined;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // no camera moves: cuts instead
    this.phase = this.wp ? 'walk' : 'intro'; this.phaseT = 0; this.t = 0; this.ended = false;
    this.x = 262; this.y = 118; this.vx = this.vy = 0; this.down = false; this.stroke = []; this.strokeFrom = ''; this.blocked = false; this.inks = [];
    this.terms = []; this.pieces = []; this.li = 0; this.inkMax = this.ink = this.p.ink; this.faults = 0; this.trace = []; this.traced = []; this.acc = 0; this.wipe = 0; this.flash = 0; this.flashBox = undefined;
    this.sumT = []; this.sumBoxes = []; this.sketchT = undefined; this.tight = 0; this.bot = []; this.botWait = 0; this.x3 = undefined; this.inkFx = undefined;
  }
  create() {
    cam(this); stopLoops(); music.play(this.th.music, 1);
    // XG graphics: the bay and the board drawn in 3D under the scene (whiteboard3d.ts), the ink landing on the 3D board's face; if the program cannot be built, HD as before
    let x3: Whiteboard3D | undefined; const set = WHITEBOARD_3D[this.p.theme];
    if (xgOn() && can3d() && set) try { x3 = new Whiteboard3D(this, set, [BX0, BX1, BY0, BY1]); } catch (e) { console.error(e); }
    this.x3 = x3;
    const wk = this.wp && this.th.walk, flat = (this.flat = !!wk && !x3); // SD and HD: the walk side-on, then the camera pushes in on the board
    const bg = `wb_room_${this.p.theme}`; if (!x3 && !this.textures.exists(bg)) tex(this, bg, W, 180, (c) => this.th.room(c));
    const wbg = `wb_walk_${this.p.theme}`; if (flat && !this.textures.exists(wbg)) tex(this, wbg, W, 180, (c) => wk!.room(c));
    for (let k = 0; k < 4; k++) if (!this.textures.exists(`wb_p${k}`)) texAt(this, `wb_p${k}`, 24, 34, 10, (c) => drawPeter(c, 0.12, 'K', 0, k / 3));
    // the walk-off: the blazer as small as it gets, both hands at its lapels, tugging; standing (0, 7) and striding (1 to 6)
    for (let i = 0; i < 8; i++) if (!this.textures.exists(`wb_o${i}`)) texAt(this, `wb_o${i}`, 24, 34, 10, (c) => drawPeter(c, i < 7 ? STRIDE[i] : 0.12, 'K', 0, 1, { tug: i === 7 || i % 2 ? 1 : 0.55 }));
    if (wk) { // the walk, as the hat trick draws it but finer: striding without and with the blazer, pushing the board, and the things to gather
      for (const fit of ['', 'K'] as Fit[]) STRIDE.forEach((l, i) => { const k = `wb_w${fit || '_'}${i}`; if (!this.textures.exists(k)) texAt(this, k, 24, 34, 10, (c) => drawPeter(c, l, fit)); });
      STRIDE.forEach((l, i) => { if (!this.textures.exists(`wb_u${i}`)) texAt(this, `wb_u${i}`, 24, 34, 10, (c) => drawPeter(c, l, 'K', 0, 0, { arms: PUSH_ARMS })); });
      for (const [k, [w, h, fn, res = 4]] of Object.entries(PROPS)) if ((flat || k !== 'ht_board') && !this.textures.exists('wbx_' + k)) texAt(this, 'wbx_' + k, w, h, res, fn); // in XG the board is the 3D set's
    }
    const hf = (this.hf = hifi(this, LOOKS[(flat ? wk!.hifi : this.th.hifi) || ''], { LW: W }, !!x3)); // the hall and the board's face take the look; the ink, the strips, the magnets and every word stay crisp on the HUD camera; in XG only its light on Peter
    if (x3) { /* the 3D set is the backdrop */ } else if (flat) { if (hf) hf.backdrop(); else this.walkBg = img(this, 0, 0, wbg).setOrigin(0); } else if (hf) hf.backdrop(); else img(this, 0, 0, bg).setOrigin(0);
    if (x3) this.rig = this.makeRig(x3);
    if (wk) { // the board can be taken hold of anywhere from its near end to a little short of its far end
      const w = this.wp!, gap = x3 ? this.rig!.gap : w.push!.gap, reach = gap + (x3 ? (WB.hw + 0.017) / this.rig!.kx : 28) - 4;
      this.shot = new TrackingShot(w, w.items.map(([kind, x, label]) => ({ x, label, verb: KINDS[kind].verb, push: KINDS[kind].push })), gap, wk.onward, reach);
    }
    if (wk) this.buildWalk();
    this.peter = img(this, 52, 176, 'wb_p0').setOrigin(0.5, 1).setScale(2.4 / 10);
    hf?.actor(this.peter);
    if (wk) { // what he carries, and the magnets on the board's tray once it is pushed: in front of him
      this.carry = this.add.image(0, 0, 'wbx_ht_magnets').setOrigin(0.5, 1).setScale(1 / 4).setVisible(false); this.tray = this.add.image(0, 0, 'wbx_ht_magnets').setOrigin(0.5, 1).setScale(1 / 4).setVisible(false);
      hf?.shade(this.carry); hf?.shade(this.tray);
    }
    const worldN = this.children.length; // everything from here on is HUD
    if (wk) this.vf = this.add.graphics(); // the viewfinder
    // the board's words, each a box the marker must keep clear of: the heading handwritten in thin black marker, the terms printed on white strips stuck to the board (as in the video)
    this.head = T(this, (BX0 + BX1) / 2, BY0 + 4, this.p.heading, '#1c1f2a', 5.6, '500').setOrigin(0.5, 0).setAlpha(0);
    for (const [key, label, x, y, role, tick] of this.p.terms as [string, string, number, number, 'have' | 'barrier', boolean?][]) {
      const t = T(this, x, y, label, '#1c1f2a', 5, '700').setAlpha(0).setLineSpacing(0.4);
      this.terms.push({ key, label, role, tick, t, x, y, w: t.width, h: t.height, on: false, hits: 0 });
    }
    const slots = Phaser.Utils.Array.Shuffle((this.p.pieces as number[][]).map((q) => [q[3], q[4]])); // the magnets go up in a different order every time
    for (const [[key, label, to], [x, y]] of (this.p.pieces as [string, string, string][]).map((q, i) => [q, slots[i]] as const)) {
      const t = T(this, x + 2.2, y + 1.6, label, '#1c1f2a', 3.9, '700').setAlpha(0).setLineSpacing(0.2);
      this.pieces.push({ key, label, to, t, x, y, w: Math.max(40, t.width + 6), h: t.height + 3.2, done: false, vis: 0 });
    }
    this.g = this.add.graphics().setDepth(1); [this.head, ...this.terms.map((t) => t.t), ...this.pieces.map((q) => q.t)].forEach((o) => o.setDepth(2));
    panel(this, 4, 4, 92, 86, 0.8); this.ui = this.add.graphics(); this.hd = T(this, 8, 6.4, this.th.heading, '#ffffff', 4.2, '700');
    this.cap = T(this, 8, 13, '', '#ffffff', 4.1, '600').setWordWrapWidth(84).setLineSpacing(0.4);
    this.task = T(this, 8, 60, '', '#ffe98a', 4.1, '700').setWordWrapWidth(84).setLineSpacing(0.3);
    this.stat = T(this, 8, 84.6, '', '#aab4d4', 3.6, '700');
    who(this, { ...this.def, role: this.def.role || 'Founder and CEO · 2026' }, 4, 156);
    if (wk) { this.hd.setText(wk.heading); this.say(this.shot!.info(), '← → walk · hold SPACE beside something to pick it up · stay inside the frame'); this.walkDraw(0); }
    else this.say(this.p.lines.intro, 'Try the marker: ←↑↓→ move it, hold SPACE to draw.');
    if (hf) { hf.tag({ peter: this.peter, g: this.g }); this.tell(); hf.ready({ hud: this.children.list.slice(worldN), lateHud: true }); }
    if (x3 && hf) this.inkFx = new InkFx(hf); // in XG the look's own live() does not run: its glints and wipe come from here
    x3?.ready([this.peter.x, this.peter.y - 3]); // his soles: the drawing leaves a little room under them
    if (flat && !this.cameras.getCamera('hud')) this.ownHud(worldN); // the camera pushes in on the board: the HUD has to stay put
  }
  /**
   * SD (and HD without WebGL): a camera of the scene's own for the HUD, as the hi-fi layer makes one, so the play camera can
   * push in on the board while the panel stays where it is. Only for the walk: the move to the board takes it away again.
   */
  ownHud(worldN: number) {
    const ui = (this.hudCam = this.cameras.add(0, 0, W * D, 180 * D).setZoom(D).setName('hud')); ui.centerOn(W / 2, 90);
    this.children.list.forEach((o, i) => (o.cameraFilter = i < worldN ? ui.id : this.cameras.main.id));
    this.events.on('addedtoscene', this.toHud, this);
  }
  toHud(o: Phaser.GameObjects.GameObject) { o.cameraFilter = this.cameras.main.id; }

  // ---------------------------------------------------------------- XG: the walk, the glide, the walk-off in the 3D bay
  makeRig(x3: Whiteboard3D): Rig {
    const L = x3.lesson, tan = x3.tan, [xL, z] = x3.floor(52, 176), kx = (2.4 * 24) / 36 / x3.scale(z); // he is 57.6 of the scene's units across at the lesson, and 36 of the walk's
    const r: Rig = { z, xL, kx, a: 0, zw: L[2] + 2, gap: 0, rest: 0 };
    const p = this.wp; if (!p) return r;
    // where he ends, pushing: 30 units behind the middle of the stopped frame; the board's left edge at his hands, its middle on x = 0
    const fw = p.frame[1], mid = (p.span ?? 320) - fw / 2, goal = mid - 30, k = (H2 / tan) / (r.zw - z) * kx, s0 = 0.15 * k, half = WB.hw + 0.017;
    const cEnd = -(((goal - mid) * k + 90 * s0) * tan * r.zw) / H2 - half; // the camera's x once the board is on its mark
    r.a = cEnd - mid * kx; r.gap = p.push!.mark - goal;
    const pick = p.items.find(([kk]) => KINDS[kk].push)![1];
    r.rest = r.a + pick * kx + s0 * tan * r.zw + half; // where the board waits: at his hands if the camera were on him as he takes hold
    return r;
  }
  /** The things to gather, on their stands; in SD and HD, the board he pushes, a sprite (in XG it is the 3D set's). */
  buildWalk() {
    const flat = this.flat, y = (dy: number) => (flat ? FLOOR + dy : 0);
    for (const [kind, x] of this.wp!.items) {
      const K = KINDS[kind], prop = K.stand ? this.add.image(flat ? x : 0, y(0), 'wbx_' + K.stand).setOrigin(0.5, 1).setScale(1 / 4) : undefined;
      const o = K.push ? undefined : this.add.image(flat ? x : 0, kind === 'blazer' ? y(-52) : y(K.dy), 'wbx_ht_' + kind).setOrigin(0.5, kind === 'blazer' ? 0 : 1).setScale(1 / 4);
      this.things.push({ kind, x, h: kind === 'blazer' ? 52 : -K.dy, o, prop }); if (prop) this.hf?.shade(prop); if (o) this.hf?.shade(o);
      if (K.push && flat) { this.board = this.add.image(this.shot!.bx0, FLOOR, 'wbx_ht_board').setOrigin(0.5, 1).setScale(1 / 16); this.hf?.shade(this.board); }
    }
  }
  /** One step of the walk: the shot's rules (trackingShot.ts), then where everything is seen. */
  walkStep(dt: number) {
    const s = this.shot!;
    let mv = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), grab = held('a');
    if (AUTO) [mv, grab] = s.bot();
    const r = s.step(dt, mv, grab);
    if (r.rolling) { for (const t of this.things) t.o?.setVisible(true); this.carry!.setVisible(false); this.tray!.setVisible(false); if (this.x3) this.x3.board = this.rig!.rest; this.back = this.bxs = 0; }
    this.back = Math.max(0, this.back - dt * 90) + (r.back ?? 0); // he steps back to the board's near end quickly, not in a jump
    if (r.back !== undefined) this.bxs = s.bx0 - (s.px + r.back + s.gap); // and the board rolls from where it waited to his hands
    if (r.picked !== undefined) {
      const t = this.things[r.picked], K = KINDS[t.kind];
      t.o?.setVisible(false); if (K.carry) this.carry!.setVisible(true);
      if (K.push && this.carry!.visible) { this.carry!.setVisible(false); this.tray!.setVisible(true); }
    }
    if (r.say) this.task.setText(r.say);
    if (r.wrap) { this.ended = true; return void finish(this, this.def, wrapCard(this.wp!)); }
    if (r.cut) this.cameras.main.flash(120, 255, 255, 255);
    this.cap.setText(s.info());
    if (r.done) { // the walk's stars count towards the level's; the camera moves in for the lesson
      const stars = s.stars(); this.def = { ...this.def, _stars: Math.min(this.def._stars ?? 3, stars) }; (window as any).__g2o.act = { id: this.def.id, title: s.takes === 1 ? 'One take' : `Take ${s.takes}`, stars };
      this.task.setText(this.th.walk!.win(s.takes)); this.vf!.clear();
      if (this.x3) this.glide = { cam: [...this.x3.cam] as V3, board: this.x3.board, x: this.rig!.a + (s.px + this.back) * this.rig!.kx };
      else { this.peter.setTexture('wb_p0').setFlipX(false); this.hd.setText(this.th.heading); this.cap.setText(this.p.lines.intro); } // he lets go of the board and turns to the camera as it comes in; the panel turns to the lesson (and so does not change under the cross-fade)
      this.next('glide');
      return;
    }
    this.walkDraw(dt);
  }
  /** Where everything of the walk is seen. */
  walkDraw(dt: number) { if (this.x3) this.walkDraw3(dt); else this.walkDrawFlat(dt); }
  /** SD and HD: the hall side-on, as the hat trick's walk is; the camera's frame is the viewfinder drawn over it. */
  walkDrawFlat(dt: number) {
    const s = this.shot!, f = s.frame(), push = s.pushing >= 0, blazer = this.things.some((t, i) => t.kind === 'blazer' && s.got.has(i)), px = s.px + this.back;
    this.peter.setTexture(push ? `wb_u${f}` : `wb_w${blazer ? 'K' : '_'}${f}`).setPosition(px, FLOOR).setScale(0.15).setFlipX(s.dir < 0);
    this.carry!.setPosition(px + s.dir * 7, FLOOR - 20);
    this.bxs *= Math.exp(-dt * 10); // taken hold of along it, it rolls to his hands
    this.board?.setX((push ? px + s.gap : s.bx0) + this.bxs); this.tray!.setPosition((this.board?.x ?? 0) + 13, FLOOR - 23.4); // the magnets ride on the board's tray
    const g = this.vf!; g.clear();
    drawViewfinder(g, s, s.fx, s.fx + s.fw, 44, 164, this.time.now);
    drawHold(g, s, s.px, FLOOR - 58); drawCut(g, s);
  }
  /** XG: the camera tracks the frame's middle; Peter, the things and the board, by the projection. */
  walkDraw3(dt: number) {
    const x3 = this.x3!, R = this.rig!, s = this.shot!, fw = s.fw;
    x3.cam[0] = R.a + (s.fx + fw / 2) * R.kx; x3.cam[1] = x3.lesson[1]; x3.cam[2] = R.zw;
    const k = x3.scale(R.z) * R.kx, at = (u: number, h: number) => x3.project([R.a + u * R.kx, h * R.kx, R.z]);
    const u = s.px + this.back, [px, py] = at(u, 0), push = s.pushing >= 0, f = s.frame(), blazer = this.things.some((t, i) => t.kind === 'blazer' && s.got.has(i));
    this.peter.setTexture(push ? `wb_u${f}` : `wb_w${blazer ? 'K' : '_'}${f}`).setPosition(px, py).setScale(0.15 * k).setFlipX(s.dir < 0);
    this.carry!.setPosition(...at(u + s.dir * 7, 20)).setScale(k / 4);
    if (push) { const to = x3.onBoard(px + 90 * 0.15 * k) + WB.hw + 0.017; x3.board += (to - x3.board) * Math.min(1, dt * 8); } // the board rolls with its left edge at his hands
    else if (dt === 0) x3.board = R.rest;
    const g = this.vf!; g.clear();
    drawViewfinder(g, s, 160 - (fw / 2) * k, 160 + (fw / 2) * k, 30, 172, this.time.now);
    drawHold(g, s, px, py - 340 * 0.15 * k - 6); drawCut(g, s);
  }
  /** The camera glides into the lesson's place, the board rolls the last of the way onto its mark, and he steps back beside it. */
  glideStep() {
    const x3 = this.x3!, R = this.rig!, g0 = this.glide!, L = x3.lesson, G = this.calm ? 0 : 1.8, e = smooth(G ? this.phaseT / G : 1);
    for (let i = 0; i < 3; i++) x3.cam[i] = g0.cam[i] + (L[i] - g0.cam[i]) * e;
    x3.board = g0.board * (1 - e);
    const d = R.xL - g0.x, wT = this.calm ? 0 : Math.abs(d) / 1.2, w = wT ? Math.min(1, this.phaseT / wT) : 1, k = x3.scale(R.z) * R.kx;
    const [px, py] = x3.project([g0.x + d * w, 0, R.z]);
    this.peter.setTexture(w < 1 ? `wb_wK${1 + (Math.floor((this.phaseT * 1.2) / R.kx / 5) % 6)}` : 'wb_p0').setPosition(px, py).setScale(0.15 * k).setFlipX(w < 1 && d < 0);
    if (e >= 1) { // the lesson's place exactly: the ink lies on the board from here
      x3.cam = [...L] as V3; x3.board = 0; this.peter.setTexture('wb_p0').setPosition(52, 176).setScale(2.4 / 10).setFlipX(false);
      this.lessonWords(); this.next('intro');
    }
  }
  lessonWords() { this.hd.setText(this.th.heading); this.say(this.p.lines.intro, 'Try the marker: ←↑↓→ move it, hold SPACE to draw.'); }
  /**
   * SD and HD, the move to the board: the camera pushes in on the board's face, from where it stands at the end of the hall to
   * where the lesson's board is on screen, each axis on its own (the side-on drawing's face is 1.45 times as wide as it is
   * high, the lesson's 1.39: by the end the picture is stretched 4% up and down). He stands where he let go of the board until
   * he is as big as in the lesson, then keeps that size, his feet at the lesson's mark, while the camera goes on in to the
   * board, and he is drawn across to where the lesson has him, in the lesson's pose, so the cross-fade shows one of him. The
   * look's dust fades as the camera comes in (it would swell into blurs). Then the picture is kept (a snapshot), the lesson's
   * room is put in place under it (`toLesson`), and the snapshot fades out. With reduced motion, a cut.
   */
  glideFlat(dt: number) {
    if (this.calm) { this.toLesson(); this.lessonWords(); this.next('intro'); return; }
    const cam = this.cameras.main, t = this.phaseT;
    if (!this.xf) { // the push-in
      const e = smooth(Math.min(1, t / PUSH_T)), b = this.board!, fx = b.x - 28 + FACE.x + FACE.w / 2, fy = FLOOR - 64 + FACE.y + FACE.h / 2; // the face's middle, in the hall
      const ZX = (BX1 - BX0) / FACE.w, ZY = (BY1 - BY0) / FACE.h, zx = 1 + (ZX - 1) * e, zy = 1 + (ZY - 1) * e; // the zoom on each axis that makes it the lesson's board
      const sx = fx + ((BX0 + BX1) / 2 - fx) * e, sy = fy + ((BY0 + BY1) / 2 - fy) * e; // where its middle is on screen
      const cx = fx - (sx - W / 2) / zx, cy = fy - (sy - 90) / zy;
      cam.setZoom(D * zx, D * zy).centerOn(cx, cy);
      // him, on screen: where he stands in the hall, drawn across to the lesson's x by the end; feet and size as the hall has them, until they reach the lesson's
      const px = this.shot!.px, xEnd = W / 2 + (px - fx) * ZX + ((BX0 + BX1) / 2 - W / 2); // where he would be at the end, standing still in the hall
      const u = W / 2 + (px - cx) * zx + (52 - xEnd) * e, v = Math.min(90 + (FLOOR - cy) * zy, 176), k = Math.min(0.15 * zx, 2.4 / 10);
      this.peter.setPosition(cx + (u - W / 2) / zx, cy + (v - 90) / zy).setScale(k / zx, k / zy);
      this.hf?.motesAlpha(1 - e);
      if (t >= PUSH_T + HOLD_T) { // keep this picture, for the cross-fade
        const xf = (this.xf = { snap: false, t: 0 } as { snap: boolean; img?: Im; t: number });
        this.game.renderer.snapshot((im) => { if (!this.scene.isActive() || this.xf !== xf || xf.snap) return; xf.snap = true; this.crossFade(im as HTMLImageElement); });
      }
      return;
    }
    const xf = this.xf; xf.t += dt;
    if (!xf.snap) { if (xf.t > 1.5) { xf.snap = true; this.toLesson(); this.lessonWords(); this.next('intro'); } return; } // no picture came back: a cut
    if (xf.img) { xf.img.setAlpha(1 - smooth(xf.t / XF_T)); if (xf.t >= XF_T) { xf.img.destroy(); this.textures.remove('wb_xfade'); xf.img = undefined; this.lessonWords(); this.next('intro'); } }
  }
  /** The snapshot of the pushed-in board over everything, the lesson under it, and the fade begins. */
  crossFade(im: HTMLImageElement) {
    this.toLesson();
    if (this.textures.exists('wb_xfade')) this.textures.remove('wb_xfade');
    this.textures.addImage('wb_xfade', im);
    const o = this.add.image(0, 0, 'wb_xfade').setOrigin(0).setScale(S).setDepth(1000); // on the HUD camera where there is one: the picture already has its grade
    this.hf?.hud(o); this.xf!.img = o; this.xf!.t = 0;
  }
  /** The walk's world goes and the lesson's comes: the camera back as it was, the board's room (the hi-fi layer changes looks), Peter beside the board. */
  toLesson() {
    this.cameras.main.setZoom(D).centerOn(W / 2, 90);
    for (const t of this.things) { t.o?.destroy(); t.prop?.destroy(); }
    for (const o of [this.carry, this.tray, this.board, this.vf, this.walkBg]) o?.destroy();
    this.things = []; this.carry = this.tray = this.board = this.walkBg = undefined; this.vf = undefined;
    if (this.hudCam) { this.events.off('addedtoscene', this.toHud, this); this.cameras.remove(this.hudCam); this.hudCam = undefined; for (const o of this.children.list) o.cameraFilter = 0; } // one camera again
    const hf = this.hf;
    if (hf) hf.swap(LOOKS[this.th.hifi || '']); // the bay's look: the hall and the board's face, its light, its own glints and wipe
    else this.children.sendToBack(img(this, 0, 0, `wb_room_${this.p.theme}`).setOrigin(0));
    this.peter.setTexture('wb_p0').setPosition(52, 176).setScale(2.4 / 10).setFlipX(false);
    this.tell();
  }
  /** XG, every frame: the things of the walk, the magnets on the board's tray, his shadow and the light on him follow what the camera sees. */
  place() {
    const x3 = this.x3!, R = this.rig!, sc = this.peter.scaleX / 0.24;
    if (this.wp) { const k = x3.scale(R.z) * R.kx; for (const t of this.things) { t.prop?.setPosition(...x3.project([R.a + t.x * R.kx, 0, R.z])).setScale(k / 4); t.o?.setPosition(...x3.project([R.a + t.x * R.kx, t.h * R.kx, R.z])).setScale(k / 4); } } // the coat stand, the side table, the trolley stay where they are in the hall
    if (this.tray?.visible) this.tray.setPosition(...x3.project([x3.board - 0.45, WB.y - WB.hh - 0.045, 0.035])).setScale((0.6 * R.kx * x3.scale(0.035)) / 4); // a box of magnets about 20 cm across
    const [hx, hz] = x3.floor(this.peter.x, this.peter.y - 3 * sc); x3.hero = [hx, hz, 1, 0];
    x3.key?.setPosition(this.peter.x - 38 * sc, this.peter.y - 72 * sc);
  }
  /** The walk-off: he turns, tugs at the blazer, and walks out of shot; in XG the camera pulls back, and the board's words and ink go with the board. */
  outro(dt: number) {
    const t = this.phaseT;
    if (just('b') || t >= OUT_T) return this.end();
    if (t < OUT_WALK) this.peter.setTexture(Math.floor(t / 0.25) % 2 ? 'wb_o7' : 'wb_o0').setFlipX(t > 0.2);
    else { this.walked += OUT_V * dt; this.peter.setTexture(`wb_o${1 + (Math.floor(this.walked / 8) % 6)}`); }
    const x3 = this.x3;
    if (!x3) return void this.peter.setX(52 - this.walked);
    const R = this.rig!, L = x3.lesson;
    if (!this.calm) {
      const e = smooth((t - 0.6) / (OUT_T - 0.6)); x3.cam = [L[0] - 0.45 * e, L[1], L[2] + 1.4 * e];
      if (!this.bd) this.boardGroup();
      const s0 = x3.scale(0) * (x3.cam[2] / L[2]), s1 = x3.scale(0), k = s1 / s0; // the board's plane: units a metre at the lesson, and now
      this.bd!.setScale(k).setPosition(160 + (L[0] - x3.cam[0]) * s1 - 160 * k, 90 + (x3.cam[1] - L[1]) * s1 - 90 * k);
    }
    this.peter.setPosition(...x3.project([R.xL - (this.walked / 1.6) * R.kx, 0, R.z])).setScale(0.15 * x3.scale(R.z) * R.kx);
  }
  /** Everything drawn on the board, in one group that the walk-off moves and scales as the board is seen from further back. */
  boardGroup() {
    const fx = this.inkFx, list = [fx?.wet, fx?.band, this.g, this.head, ...this.terms.map((t) => t.t), ...this.pieces.map((q) => q.t), this.sketchT, ...this.sumT, ...(fx?.glints ?? [])].filter((o): o is Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.GameObjects.Graphics => !!o);
    this.bd = this.add.container(0, 0); this.bd.add(list);
    this.children.moveTo(this.bd, this.children.getIndex(this.peter) + 1); // under the panel, as they were
  }
  /** What the look animates from: where the lead stands, the marker's tip and whether it is drawing, the wipe, the stage. */
  tell() { this.hf?.set({ x: this.peter.x - 2, y: this.peter.y - 26, mx: this.x, my: this.y, down: this.down && !this.blocked ? 1 : 0, red: this.phase === 'sum' ? 1 : 0, wipe: this.phase === 'sum' || this.phase === 'end' ? this.wipe : 0, stage: ['intro', 'have', 'lesson', 'shortcut', 'sum', 'end'].indexOf(this.phase), tight: this.tight, faults: this.faults }); }
  say(cap: string, task?: string) { this.cap.setText(cap); if (task !== undefined) this.task.setText(task); }
  setTight(k: number) { this.tight = k; this.peter.setTexture(`wb_p${k}`); }
  /** Everything the marker must not run through right now. */
  keepOut(): Box[] {
    const out: Box[] = [];
    if (this.head.alpha > 0.5) out.push({ key: 'head', x: this.head.x - this.head.width / 2, y: this.head.y, w: this.head.width, h: this.head.height });
    for (const t of this.terms) if (t.on && !(this.phase === 'shortcut' && t.role === 'barrier' && this.strokeFrom)) out.push(t);
    if (this.phase === 'shortcut') { for (const q of this.pieces) if (q.key !== this.strokeFrom) out.push(q); out.push(this.sketchBox()); }
    if (this.phase === 'sum') out.push(...this.sumBoxes);
    return out;
  }
  sketchBox(): Box { const s = this.p.sketch, R = s.r * 1.18 + 1, lw = Math.max(R, (this.sketchT?.width ?? 0) / 2); return { key: 'sketch', x: s.x - lw, y: s.y - R, w: lw * 2, h: 2 * R + 5.4 }; } // the globe, its orbits and the label under it
  fault(msg: string, box?: Box) { if (this.phase !== 'intro' && this.phase !== 'have') this.faults++; snd.deny(); this.flash = 0.6; this.flashBox = box; this.task.setText(msg); }
  next(ph: Phase) { this.phase = ph; this.phaseT = 0; }

  update(_t: number, dms: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, dms / 1000); this.phaseT += dt; this.flash = Math.max(0, this.flash - dt);
    if (this.phase === 'walk' || this.phase === 'glide') {
      if (this.phase === 'walk') this.walkStep(dt); else if (this.x3) this.glideStep(); else this.glideFlat(dt);
      if (!this.ended) { if (this.x3) this.place(); this.tell(); }
      return;
    }
    if (this.phase === 'lesson' || this.phase === 'shortcut' || this.phase === 'sum') this.t += dt; // the clock starts with the first barrier
    if (this.phase === 'sum') this.wipe = Math.min(1, this.wipe + dt * 1.6); // the lower half of the board is wiped for the sum
    this.script(dt);
    if (this.ended) return;
    // input: the marker's tip, and whether it is pressed to the board
    let ix = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), iy = (held('down') ? 1 : 0) - (held('up') ? 1 : 0), pen = held('a');
    if (AUTO) [ix, iy, pen] = this.botStep(dt);
    const n = Math.hypot(ix, iy), V = (this.p.speed as [number, number])[this.down ? 1 : 0]; if (n > 1) { ix /= n; iy /= n; } // a marker pressed to the board moves more slowly
    const k = Math.min(1, dt * 12); this.vx += (ix * V - this.vx) * k; this.vy += (iy * V - this.vy) * k;
    const ox = this.x, oy = this.y;
    this.x = Phaser.Math.Clamp(this.x + this.vx * dt, BX0 + 1.5, BX1 - 1.5); this.y = Phaser.Math.Clamp(this.y + this.vy * dt, BY0 + 1.5, BY1 - 1.5);
    if (pen && !this.down && this.phase !== 'end') this.penDown();
    else if (!pen && this.down) this.penUp();
    if (this.down && !this.blocked) this.drawTo(ox, oy);
    this.draw(); this.tell(); this.inkFx?.step(dt);
    if (this.x3) this.place();
  }
  /** The lesson's pace: what is on the board and what the player is asked to do. */
  script(dt: number) {
    const L = this.p.lines;
    const skip = (this.phase === 'intro' || this.phase === 'have') && just('b'); // Enter skips the opening
    if (this.phase === 'intro' && (skip || this.phaseT > (AUTO ? 1.5 : 5))) {
      this.next('have'); this.tweens.add({ targets: this.head, alpha: 1, duration: 500 }); snd.move();
      this.terms.filter((t) => t.role === 'have').forEach((t, i) => this.time.delayedCall(300 + i * 450, () => { t.on = true; this.tweens.add({ targets: t.t, alpha: 1, duration: 350 }); snd.tick(); }));
      this.say(L.have, 'Launch and spacecraft: ticked. Rocket Lab has both.');
    }
    else if (this.phase === 'have' && (skip || this.phaseT > (AUTO ? 2 : 6))) { this.next('lesson'); this.li = 0; this.reveal(); }
    if (this.phase === 'shortcut' && this.pieces.every((q) => q.done) && !this.down) {
      this.next('sum'); this.setTight(2); snd.power(); this.say(L.sum, 'Finish the sum: trace the dotted 3 with the marker.'); this.buildSum();
    }
    if (this.phase === 'end') this.outro(dt);
  }
  reveal() {
    const bars = this.terms.filter((t) => t.role === 'barrier'), t = bars[this.li];
    t.on = true; this.tweens.add({ targets: t.t, alpha: 1, duration: 500 }); snd.click();
    this.say(this.p.lines.barriers[t.key], `Underline ${t.label.replace('\n', ' ')}: one line under all of it, just below it.`);
  }
  buildShortcut() {
    this.next('shortcut'); this.setTight(1); this.say(this.p.lines.shortcut, 'Join each magnet to the barrier it takes away (one barrier takes two): SPACE down on the magnet, draw to the barrier.');
    this.pieces.forEach((q, i) => this.time.delayedCall(i * 250, () => { this.tweens.add({ targets: q, vis: 1, duration: 400 }); this.tweens.add({ targets: q.t, alpha: 1, duration: 400 }); snd.move(); }));
    if (this.tray) this.tweens.add({ targets: this.tray, alpha: 0, duration: 700 }); // the magnets come out of their box
    const s = this.p.sketch; this.sketchT = T(this, s.x, s.y + s.r * 1.18 + 1.6, s.label, '#2350c8', 3.4, '700').setOrigin(0.5, 0).setAlpha(0);
    this.tweens.add({ targets: this.sketchT, alpha: 1, duration: 600 });
  }
  buildSum() {
    const s = this.p.sum, y = s.y;
    for (const q of this.pieces) this.tweens.add({ targets: q.t, alpha: 0, duration: 500 });
    if (this.sketchT) this.tweens.add({ targets: this.sketchT, alpha: 0, duration: 500 });
    const mk = (x: number, str: string, size: number, col: string) => { const t = T(this, x, y, str, col, size, '700').setOrigin(0.5, 0).setAlpha(0).setAlign('center').setLineSpacing(0.3); this.sumT.push(t); this.tweens.add({ targets: t, alpha: 1, delay: 500, duration: 500 }); return t; };
    // what each side brings, under a big 1; a big + and =; and the answer, dotted, to trace
    const parts: [number, number, string, number, string][] = [[s.at[0], 0, '1', 10, '#1c1f2a'], [s.at[0], 13, s.left, 3.8, '#1c1f2a'], [s.at[1], 4, '+', 10, '#c8202e'], [s.at[2], 0, '1', 10, '#1c1f2a'], [s.at[2], 13, s.right, 3.8, '#1c1f2a'], [s.at[3], 4, '=', 10, '#c8202e']];
    for (const [x, dy, str, size, col] of parts) { const t = mk(x, str, size, col); t.setY(y + dy); this.sumBoxes.push({ key: 'sum', x: t.x - t.width / 2, y: t.y, w: t.width, h: t.height }); }
    this.trace = glyph(s.answer, s.at[4], y + 20, 1.1);
  }
  end() { this.ended = true; const secs = this.t, stars = this.faults <= 1 && secs <= this.p.par ? 3 : this.faults <= 3 && secs <= this.p.par * 1.6 ? 2 : 1; finish(this, this.def, { success: true, stars, egg: this.faults === 0 && this.acc >= 0.85, title: this.th.title, text: this.th.win({ faults: this.faults, secs, acc: this.acc }) }); }

  // ---------------------------------------------------------------- the marker
  penDown() {
    this.down = true; this.stroke = [[this.x, this.y]]; this.strokeFrom = ''; this.blocked = false;
    if (this.phase === 'shortcut') {
      const q = this.pieces.find((p) => !p.done && p.vis > 0.9 && inside(pad(p, 0.6), this.x, this.y));
      if (q) this.strokeFrom = q.key;
      else { this.blocked = true; this.task.setText(this.pieces.some((p) => inside(p, this.x, this.y)) ? 'That one is already joined. Start on another magnet.' : 'Start each line on one of the magnets at the bottom.'); snd.dud(); }
    }
    if (this.keepOut().some((b) => inside(pad(b, 0.6), this.x, this.y))) { this.blocked = true; this.task.setText('The marker is on a word: lift it, move off, and start again.'); snd.dud(); }
  }
  drawTo(ox: number, oy: number) {
    const d = Math.hypot(this.x - ox, this.y - oy); if (d <= 0) return;
    const counts = this.phase === 'lesson' || this.phase === 'shortcut' || this.phase === 'sum'; if (counts) this.ink -= d; // trying the marker before the lesson costs nothing
    const steps = Math.ceil(d / 0.6);
    for (let i = 1; i <= steps; i++) {
      const px = ox + ((this.x - ox) * i) / steps, py = oy + ((this.y - oy) * i) / steps;
      this.stroke.push([px, py]);
      if (this.phase === 'shortcut' && this.strokeFrom) { // the line ends where it reaches a barrier
        const hit = this.terms.find((t) => t.role === 'barrier' && t.on && inside(pad(t, 0.6), px, py));
        if (hit) return this.link(hit);
      }
      const hit = this.keepOut().find((b) => inside(pad(b, 0.5), px, py));
      if (hit) { this.blocked = true; this.stroke = []; const t = this.terms.find((x) => x.key === hit.key); if (t) t.hits++; this.fault(`Smudged ${this.nameOf(hit)}. Keep the line clear of the words.`, hit); return; }
    }
    if (counts && this.ink <= 0) { this.ended = true; snd.powerdown(); finish(this, this.def, { success: false, title: 'The marker ran dry', text: 'The ink ran out before the equation was finished. Short, clean lines: lift the marker to move it, and press only to draw.' }); }
  }
  nameOf(b: Box) { const t = this.terms.find((x) => x.key === b.key) || this.pieces.find((x) => x.key === b.key); return t ? t.label.replace('\n', ' ') : b.key === 'sketch' ? 'the drawing of the constellation' : b.key === 'head' ? 'the heading' : 'the sum'; }
  link(bar: Term) {
    const q = this.pieces.find((p) => p.key === this.strokeFrom)!; this.blocked = true;
    if (q.to === bar.key) {
      q.done = true; this.inks.push({ pts: this.stroke, col: BLUE, kind: 'link' }); snd.pickup();
      const left = this.pieces.filter((p) => !p.done).length;
      this.task.setText(`${q.label.replace('\n', ' ')} takes away ${bar.label.replace('\n', ' ')}. ${left ? `${left} to go.` : 'Every barrier answered.'}`);
    } else { this.stroke = []; this.fault(`${q.label.replace('\n', ' ')} does not answer ${bar.label.replace('\n', ' ')}. Wiped off: try another barrier.`, bar); }
    this.stroke = [];
  }
  penUp() {
    this.down = false; const s = this.stroke; this.stroke = [];
    if (this.blocked || s.length < 2) return;
    if (this.phase === 'lesson') {
      const t = this.terms.filter((x) => x.role === 'barrier')[this.li]; if (!t || !t.on) return; // between one barrier and the next: a doodle, wiped
      const y0 = t.y + t.h + 0.4, y1 = t.y + t.h + 5, inBand = s.filter(([, y]) => y >= y0 && y <= y1);
      const xs = inBand.map(([x]) => x), cover = xs.length ? (Math.min(Math.max(...xs), t.x + t.w) - Math.max(Math.min(...xs), t.x)) / t.w : 0;
      if (inBand.length / s.length >= 0.8 && cover >= 0.8) {
        this.inks.push({ pts: s, col: BLUE, kind: 'under' }); t.under = true; snd.pickup(); this.li++;
        if (this.li < this.terms.filter((x) => x.role === 'barrier').length) this.time.delayedCall(500, () => this.reveal());
        else this.time.delayedCall(700, () => this.buildShortcut());
        this.task.setText('Underlined.');
      } else { snd.dud(); this.task.setText(`Not quite: one line under the whole of ${t.label.replace('\n', ' ')}, just below it. Wiped.`); }
      return;
    }
    if (this.phase === 'shortcut') { if (this.strokeFrom) { snd.dud(); this.task.setText('A line has to reach a barrier on the right. Wiped.'); } return; }
    if (this.phase === 'sum' && this.trace.length) {
      const near = (pts: Pt[], x: number, y: number, r: number) => pts.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 <= r * r);
      if (!s.some(([x, y]) => near(this.trace, x, y, 6))) { snd.dud(); this.task.setText('That line is nowhere near the 3: wiped. Trace along the dots.'); return; }
      this.traced.push(s); const all = this.traced.flat();
      const cover = this.trace.filter(([x, y]) => near(all, x, y, 3.2)).length / this.trace.length;
      this.acc = all.filter(([x, y]) => near(this.trace, x, y, 3)).length / all.length;
      if (cover >= 0.88) {
        if (this.acc < 0.7) this.fault('A wild 3: it counts, but it is a fault.');
        this.inks.push(...this.traced.map((pts) => ({ pts, col: RED, kind: 'trace' as const }))); this.traced = []; this.trace = [];
        this.next('end'); this.setTight(3); snd.select(); this.say(this.p.lines.end, 'Lesson over. (ENTER skips.)');
      } else this.task.setText(`Traced ${Math.round(cover * 100)}% of the 3: keep going along the dots.`);
      return;
    }
    // anywhere else a line is just a doodle, wiped at once
  }

  // ---------------------------------------------------------------- the bot
  /** The bot draws as a careful hand would: lift, move to the start, press, follow a route that keeps clear of every word, lift. */
  botStep(dt: number): [number, number, boolean] {
    if (this.botWait > 0) { this.botWait -= dt; return [0, 0, false]; }
    if (!this.bot.length) this.bot = this.botPlan();
    if (!this.bot.length) return [0, 0, false];
    const m = this.bot[0], dx = m.to[0] - this.x, dy = m.to[1] - this.y, d = Math.hypot(dx, dy);
    if (d < (m.pen ? 1.2 : 0.7) && (m.pen || Math.hypot(this.vx, this.vy) < 8)) { this.bot.shift(); if (this.bot.length && this.bot[0].pen !== m.pen) this.botWait = 0.08; return [0, 0, m.pen && !!this.bot.length && this.bot[0].pen]; }
    const last = !this.bot[1] || this.bot[1].pen !== m.pen, slow = last ? Math.min(1, d / 5) : 1;
    return [(dx / d) * slow, (dy / d) * slow, m.pen];
  }
  botPlan(): { to: Pt; pen: boolean }[] {
    if (this.phase === 'lesson') {
      const t = this.terms.filter((x) => x.role === 'barrier')[this.li]; if (!t || !t.on) return [];
      const y = t.y + t.h + 2.6; return [{ to: [t.x + 0.5, y], pen: false }, { to: [t.x + t.w - 0.5, y], pen: true }, { to: [t.x + t.w + 3, y + 6], pen: false }];
    }
    if (this.phase === 'shortcut') {
      const q = this.pieces.find((p) => !p.done && p.vis > 0.95); if (!q || this.down) return [];
      const bar = this.terms.find((t) => t.key === q.to)!;
      const from: Pt = [q.x + q.w / 2, q.y + 1.2], to: Pt = [bar.x - 0.2, bar.y + bar.h / 2];
      const walls = [...this.keepOut().filter((b) => b.key !== q.key && b.key !== bar.key), ...this.terms.filter((t) => t.role === 'barrier' && t.key !== bar.key)].map((b) => pad(b, 2.6));
      const route = this.route(from, to, walls); if (!route) return [];
      return [{ to: from, pen: false }, ...route.map((p) => ({ to: p, pen: true })), { to: [to[0] + 2, to[1]], pen: true }, { to: [to[0] - 6, to[1] + 10], pen: false }];
    }
    if (this.phase === 'sum' && this.trace.length && this.wipe >= 1) return [{ to: this.trace[0], pen: false }, ...this.trace.map((p) => ({ to: p, pen: true })), { to: [this.trace[this.trace.length - 1][0] - 6, BY1 - 4], pen: false }];
    return [];
  }
  /** A route across the board on a 2-unit grid, clear of `walls`, pulled tight. */
  route(a: Pt, b: Pt, walls: Box[]): Pt[] | undefined {
    const S = 2, nx = Math.floor((BX1 - BX0) / S), ny = Math.floor((BY1 - BY0) / S), id = (i: number, j: number) => j * nx + i;
    const free = (x: number, y: number) => !walls.some((w) => inside(w, x, y));
    const cell = (p: Pt): [number, number] => [Math.round((p[0] - BX0) / S), Math.round((p[1] - BY0) / S)], at = (i: number, j: number): Pt => [BX0 + i * S, BY0 + j * S];
    const [ai, aj] = cell(a), [bi, bj] = cell(b), prev = new Int32Array(nx * ny).fill(-1), q = [id(ai, aj)]; prev[q[0]] = q[0];
    for (let h = 0; h < q.length; h++) {
      const c = q[h], i = c % nx, j = (c / nx) | 0; if (i === bi && j === bj) break;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const u = i + di, v = j + dj; if (u < 1 || v < 1 || u >= nx - 1 || v >= ny - 1) continue;
        const k = id(u, v), [x, y] = at(u, v); if (prev[k] >= 0 || (!free(x, y) && !(u === bi && v === bj))) continue;
        prev[k] = c; q.push(k);
      }
    }
    if (prev[id(bi, bj)] < 0) return undefined;
    const path: Pt[] = []; for (let c = id(bi, bj); ; c = prev[c]) { path.unshift(at(c % nx, (c / nx) | 0)); if (prev[c] === c) break; }
    const clear = (p: Pt, r: Pt) => { const n = Math.ceil(Math.hypot(r[0] - p[0], r[1] - p[1]) / 0.5); for (let k = 0; k <= n; k++) if (!free(p[0] + ((r[0] - p[0]) * k) / n, p[1] + ((r[1] - p[1]) * k) / n)) return false; return true; };
    const out: Pt[] = [path[0]]; let i = 0;
    while (i < path.length - 1) { let j = path.length - 1; while (j > i + 1 && !clear(path[i], path[j])) j--; out.push(path[j]); i = j; }
    return out;
  }

  // ---------------------------------------------------------------- drawing
  draw() {
    const g = this.g; g.clear();
    const fade = this.phase === 'sum' || this.phase === 'end' ? 1 - this.wipe : 1;
    const stroke = (pts: Pt[], col: number, a = 1, w = 0.9) => { if (pts.length < 2) return; g.lineStyle(w, col, a).beginPath().moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.strokePath(); };
    // the printed strips the terms are on, and a dotted guide under the barrier to underline
    for (const t of this.terms) if (t.t.alpha > 0.02) { const a = t.t.alpha; g.fillStyle(0x000000, 0.07 * a).fillRect(t.x - 0.6, t.y - 0.1, t.w + 2, t.h + 0.6); g.fillStyle(0xffffff, a).fillRect(t.x - 1, t.y - 0.5, t.w + 2, t.h + 0.8).lineStyle(0.25, 0xc4c9d2, a).strokeRect(t.x - 1, t.y - 0.5, t.w + 2, t.h + 0.8); }
    if (this.phase === 'lesson') { const t = this.terms.filter((x) => x.role === 'barrier')[this.li]; if (t && t.on) for (let x = t.x; x <= t.x + t.w; x += 1.6) g.fillStyle(0x9aa0aa, 0.8 * t.t.alpha).fillCircle(x, t.y + t.h + 2.7, 0.32); }
    // ticks beside what is already in hand
    for (const t of this.terms) if (t.on && t.tick && t.t.alpha > 0.5) { const x = t.x + t.w + 3, y = t.y + t.h / 2; g.lineStyle(1, GREEN, t.t.alpha).beginPath().moveTo(x, y).lineTo(x + 1.6, y + 1.8).lineTo(x + 4.4, y - 2.4).strokePath(); }
    for (const t of this.terms) if (t.role === 'barrier' && t.on && this.pieces.some((q) => q.done && q.to === t.key) && fade > 0) { const x = t.x + t.w + 2.6, y = t.y + t.h / 2; g.lineStyle(1, GREEN, fade).beginPath().moveTo(x, y).lineTo(x + 1.6, y + 1.8).lineTo(x + 4.4, y - 2.4).strokePath(); }
    for (const s of this.inks) if (s.kind !== 'link' || fade > 0) stroke(s.pts, s.col, s.kind === 'link' ? fade : 1, s.kind === 'trace' ? 1.1 : 0.9);
    // the magnets and the constellation sketch
    if (this.phase === 'shortcut' || fade > 0.02) {
      for (const q of this.pieces) if (q.vis > 0) {
        const a = q.vis * (this.phase === 'shortcut' ? 1 : fade), dy = (1 - q.vis) * 20;
        g.fillStyle(0x000000, 0.12 * a).fillRoundedRect(q.x + 0.6, q.y + 0.8 + dy, q.w, q.h, 1.2);
        g.fillStyle(q.done ? 0xe6f4ea : 0xfdfdfd, a).fillRoundedRect(q.x, q.y + dy, q.w, q.h, 1.2).lineStyle(0.4, q.done ? GREEN : 0x8b93a7, a).strokeRoundedRect(q.x, q.y + dy, q.w, q.h, 1.2);
        g.fillStyle(0x2a2c36, a).fillCircle(q.x + q.w - 2.4, q.y + 2.2 + dy, 1.1); q.t.setY(q.y + 1.6 + dy);
      }
      const s = this.p.sketch, a = (this.sketchT?.alpha ?? 0) * (this.phase === 'shortcut' ? 1 : fade);
      if (a > 0) this.sketch(g, s, a);
    }
    if (this.phase === 'sum' && this.trace.length) { const p = this.trace; for (let i = 0; i < p.length; i += 1) g.fillStyle(0x9aa0aa, 0.9).fillCircle(p[i][0], p[i][1], 0.45); }
    for (const s of this.traced) stroke(s, RED, 1, 1.1);
    if (this.stroke.length > 1) stroke(this.stroke, this.phase === 'sum' ? RED : this.phase === 'lesson' || this.phase === 'shortcut' ? BLUE : INKC);
    if (this.flash > 0 && this.flashBox) { const b = this.flashBox; g.fillStyle(RED, this.flash * 0.35).fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2); }
    // the marker: a blue felt-tip, held at an angle, its tip at the cursor
    const mx = this.x, my = this.y, lift = this.down ? 0 : 1.6;
    g.fillStyle(0x000000, 0.18).fillCircle(mx + 1.4, my + 1.6, 1.2);
    g.lineStyle(3.2, 0x1d3a80, 1).lineBetween(mx + 2 + lift, my - 2 - lift, mx + 10 + lift, my - 10 - lift); g.lineStyle(3.4, 0xe8ebef, 1).lineBetween(mx + 9 + lift, my - 9 - lift, mx + 13 + lift, my - 13 - lift);
    g.lineStyle(1.2, 0x2a2c36, 1).lineBetween(mx + lift, my - lift, mx + 2.2 + lift, my - 2.2 - lift); if (this.down) g.fillStyle(this.phase === 'sum' ? RED : BLUE, 1).fillCircle(mx, my, 0.7);
    // the side panel: ink, faults, time
    const ik = Math.max(0, this.ink / this.inkMax), u = this.ui; u.clear(); u.fillStyle(0x1b2236, 1).fillRect(8, 80, 84, 3); u.fillStyle(ik < 0.2 ? RED : 0x7fd0ff, 1).fillRect(8, 80, 84 * ik, 3); // on the panel
    this.stat.setText(`INK ${Math.round(ik * 100)}% · FAULTS ${this.faults} · ${Math.floor(this.t)} s / ${this.p.par} s`);
  }
  /** A constellation in marker on the board: a globe and its orbital planes through the poles, with the satellites on them. */
  sketch(g: Phaser.GameObjects.Graphics, s: { x: number; y: number; r: number; planes: number; per: number }, a: number) {
    const { x, y, r } = s, R = r * 1.18;
    g.lineStyle(0.6, INKC, a).strokeCircle(x, y, r * 0.62); g.lineStyle(0.4, INKC, a * 0.5).strokeEllipse(x, y, r * 1.24, r * 0.3);
    for (let k = 0; k < s.planes; k++) {
      const th = 0.35 + (k * Math.PI) / s.planes, sx = Math.sin(th);
      g.lineStyle(0.45, BLUE, a * 0.85).strokeEllipse(x, y, Math.max(0.6, Math.abs(sx) * R * 2), R * 2);
      for (let i = 0; i < s.per; i++) { // satellites spaced evenly round each plane; those behind the globe drawn fainter
        const ph = (i / s.per) * Math.PI * 2 + k * 0.29, px = x + Math.cos(ph) * sx * R, py = y - Math.sin(ph) * R, behind = Math.cos(ph) * Math.cos(th) < 0;
        g.fillStyle(behind ? 0x8b93a7 : INKC, a * (behind ? 0.6 : 1)).fillCircle(px, py, behind ? 0.5 : 0.7);
      }
    }
  }
}
