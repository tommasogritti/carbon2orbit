// The Chimney Run: Sleigh Stage's third act (docs/research/christmas-special.md, "Going overboard", round 2). Father
// Christmas has the presents from the North Pole, and the elf rides on the back of his sleigh over a snowy town at night. One
// button throws a present; it falls on a parabola, and the gold ring shows where it will land. Each present down a
// chimney rings the next note of Jingle Bells, so a clean run plays the tune; a miss leaves a hole in it. It never fails.
//
// The chimneys are the tune: one for each note of a quarter or longer, a short note joining the one before it. The scene
// keeps its own clock and plays its own backing from it (sleigh bells, a bass note a bar), so the game's speed cannot
// pull the music and the chimneys apart.
import Phaser from 'phaser';
import { W, H, T, just, finish, cam, panel, who, TOUCH_SCREEN } from '../core';
import { snd, music, stopLoops, JINGLE_BELLS, JINGLE_CHORDS } from '../audio';
import { S, tex } from '../art';
import type { LevelDef } from '../content';
import { GIFT_TABLE, presentKey, snowfall, carol, COAL, coalFound } from '../xmas';
import { sleigh } from '../xmasOrbit';

const AUTO = new URLSearchParams(location.search).has('auto');
export const SX = 60 / 118 / 4;            // seconds a sixteenth, at the song's 118 bpm
const LEAD = 32;                     // sixteenths of sleigh bells before the first chimney
const V = 60;                        // how fast the town goes by, units a second
const SLX = 70, SLY = 44;            // where the sleigh is on screen
const DROP_Y = SLY + 6, TOP = 126;   // a present leaves from here; every chimney's top is at TOP
const TF = 4 * SX;                   // its fall takes one beat, so a throw on the beat lands on the next one
const TOSS = 60, G = (2 * (TOP - DROP_Y)) / (TF * TF), RING = SLX + TOSS * TF; // tossed forward at TOSS, falling at G; it lands at RING on screen
const SPARE = 12;                    // presents in the sack beyond one a chimney: enough for misses, not for hammering the button
const HIT = 5, RIM = 9;              // how far from a chimney's middle still goes down it
const HOUSES = 4;
const R = TOUCH_SCREEN ? 2 : 4; // the sleigh is redrawn every frame: at half size on phones

/** A chimney: when its note is due (s), where it is (world x), the notes it rings ([sixteenth offset, midi]). */
/** A name from a gift link, made safe for the result card's HTML. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
interface Chimney { s: number; t: number; x: number; aimed?: boolean; notes: [number, number][]; house: number; hit: boolean; lit?: Phaser.GameObjects.Image; img?: Phaser.GameObjects.Image }
interface Gift { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; done: boolean; spin: number }

/** The tune, as chimneys. */
export function chimneys(): Chimney[] {
  const out: Chimney[] = []; let at = 0;
  for (const [m, len] of JINGLE_BELLS) {
    const last = out[out.length - 1];
    if (len < 4 && last && at - last.s < 8 && last.notes.length < 3) last.notes.push([at - last.s, m]); // a short note rings with the chimney before it
    else { const t = (LEAD + at) * SX; out.push({ s: at, t, x: RING + V * t, notes: [[0, m]], house: out.length % HOUSES, hit: false }); }
    at += len;
  }
  return out;
}
const TOTAL = JINGLE_BELLS.reduce((a, [, l]) => a + l, 0);

function makeArt(scene: Phaser.Scene) {
  // the night sky: deep blue to a warm glow on the horizon, with stars
  tex(scene, 'cr_sky', 320, 180, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 180); g.addColorStop(0, '#050a1f'); g.addColorStop(0.6, '#14234d'); g.addColorStop(1, '#3a3060'); c.fillStyle = g; c.fillRect(0, 0, 320, 180);
    let s = 9; const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; const z = 0.2 + r() * 0.5; c.fillRect(r() * 320, r() * 120, z, z); }
    const mg = c.createRadialGradient(250, 40, 0, 250, 40, 40); mg.addColorStop(0, 'rgba(255,250,220,.5)'); mg.addColorStop(1, 'rgba(255,250,220,0)'); c.fillStyle = mg; c.fillRect(200, 0, 100, 90);
    c.fillStyle = '#fff8dc'; c.beginPath(); c.arc(250, 40, 18, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(200,190,160,.35)'; for (const [x, y, rr] of [[244, 35, 4], [256, 46, 3], [252, 31, 2]]) { c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.fill(); }
  });
  // snowy hills, two layers, each tiling every 320 units
  for (const [k, base, amp, col, snow] of [['cr_hills_far', 120, 14, '#25305a', '#c8d4f0'], ['cr_hills', 138, 10, '#1a2244', '#e8f0ff']] as [string, number, number, string, string][]) {
    tex(scene, k, 320, 180, (c) => {
      const y = (x: number) => base - amp * (0.6 * Math.sin((x / 320) * Math.PI * 2 * 2) + 0.4 * Math.sin((x / 320) * Math.PI * 2 * 5 + 1));
      c.beginPath(); c.moveTo(0, 180); for (let x = 0; x <= 320; x += 2) c.lineTo(x, y(x)); c.lineTo(320, 180); c.closePath(); c.fillStyle = col; c.fill();
      c.beginPath(); for (let x = 0; x <= 320; x += 2) c.lineTo(x, y(x)); for (let x = 320; x >= 0; x -= 2) c.lineTo(x, y(x) + 2.5 + Math.sin(x * 0.4) * 1.2); c.closePath(); c.fillStyle = snow; c.fill();
      if (k === 'cr_hills') for (let x = 8; x < 320; x += 23) { const b = y(x); c.fillStyle = '#0f3a24'; c.beginPath(); c.moveTo(x, b - 12); c.lineTo(x - 5, b); c.lineTo(x + 5, b); c.closePath(); c.fill(); c.fillStyle = '#e8f0ff'; c.beginPath(); c.moveTo(x, b - 12); c.lineTo(x - 2.5, b - 6); c.lineTo(x + 2.5, b - 6); c.closePath(); c.fill(); }
    });
  }
  // the houses: walls, a snowy roof, a chimney 6 wide whose top is at the texture's top (x 17 to 23), dark windows
  const walls = ['#8a3a2e', '#2e5a8a', '#e8d8b0', '#3a6a4a'], roofs = ['#3a2a2a', '#2a2a3a', '#5a3a2a', '#2a3a2a'];
  for (let i = 0; i < HOUSES; i++) {
    for (const lit of [0, 1]) tex(scene, `cr_house${i}${lit ? '_lit' : ''}`, 30, 50, (c) => {
      if (!lit) {
        c.fillStyle = '#6a4a3a'; c.fillRect(17, 0, 6, 16); c.fillStyle = '#4a3428'; for (let y = 3; y < 16; y += 3) c.fillRect(17, y, 6, 0.4);
        c.fillStyle = '#f4f8ff'; c.beginPath(); (c as any).roundRect(16.2, -0.4, 7.6, 2.2, 1); c.fill();
        c.fillStyle = walls[i]; c.fillRect(3, 22, 24, 28);
        c.fillStyle = roofs[i]; c.beginPath(); c.moveTo(0, 23); c.lineTo(15, 9); c.lineTo(30, 23); c.closePath(); c.fill();
        c.fillStyle = '#f4f8ff'; c.beginPath(); c.moveTo(-0.5, 23); c.lineTo(15, 8); c.lineTo(30.5, 23); c.lineTo(28, 23.5); c.lineTo(15, 11.5); c.lineTo(2, 23.5); c.closePath(); c.fill();
        c.fillStyle = '#3a4466'; for (const [x, y] of [[7, 28], [19, 28], [7, 38]]) c.fillRect(x, y, 5, 5);
        c.globalAlpha = 0.35; ['#ff4a3a', '#5aff6a', '#ffd36a', '#6aa8ff'].forEach((col, j) => { for (let k = j; k < 9; k += 4) { c.fillStyle = col; c.beginPath(); c.arc(1 + (k / 8) * 28, 23.6 + Math.sin((k / 8) * Math.PI) * 1.6, 0.75, 0, Math.PI * 2); c.fill(); } }); c.globalAlpha = 1; // the bulbs, off
        c.fillStyle = '#3a2418'; c.fillRect(19, 38, 5, 12); c.fillStyle = '#ffd36a'; c.fillRect(22.6, 44, 0.8, 0.8); // the door, and its knob
      } else {
        const g = c.createRadialGradient(15, 34, 0, 15, 34, 22); g.addColorStop(0, 'rgba(255,200,110,.45)'); g.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = g; c.fillRect(0, 12, 30, 38);
        c.fillStyle = '#ffd98a'; for (const [x, y] of [[7, 28], [19, 28], [7, 38]]) { c.fillRect(x, y, 5, 5); } c.fillStyle = '#c87a3a'; for (const [x, y] of [[7, 28], [19, 28], [7, 38]]) { c.fillRect(x + 2.3, y, 0.4, 5); c.fillRect(x, y + 2.3, 5, 0.4); }
        c.strokeStyle = '#1f7a3a'; c.lineWidth = 0.9; c.beginPath(); c.arc(21.5, 41.5, 1.6, 0, Math.PI * 2); c.stroke(); c.fillStyle = '#ff2a35'; c.fillRect(21, 43, 1, 0.8);
        const cols = ['#ff4a3a', '#5aff6a', '#ffd36a', '#6aa8ff']; for (let k = 0; k < 9; k++) { const u = k / 8, x = 1 + u * 28, y = 23.6 + Math.sin(u * Math.PI) * 1.6; c.fillStyle = cols[k % 4]; c.beginPath(); c.arc(x, y, 0.75, 0, Math.PI * 2); c.fill(); }
      }
    });
  }
  // the last chimney: Launch Complex 1's hangar, dressed for Christmas, with a stovepipe for a chimney (top at y 40, x 8 to 14),
  // and Electron in the strongback beside it, a Santa hat on the strongback. 70 x 90; its ground is the houses' ground.
  for (const lit of [0, 1]) tex(scene, lit ? 'cr_lc1_lit' : 'cr_lc1', 70, 90, (c) => {
    if (!lit) {
      // Electron on the pad, black, in its strongback (a lattice), a Santa hat on top
      c.fillStyle = '#2a2e3c'; c.fillRect(48, 86, 20, 4);
      c.strokeStyle = '#5b6275'; c.lineWidth = 0.6; c.strokeRect(60.5, 24, 3.5, 62); for (let y = 24; y < 86; y += 4) { c.beginPath(); c.moveTo(60.5, y); c.lineTo(64, y + 4); c.moveTo(64, y); c.lineTo(60.5, y + 4); c.stroke(); }
      c.fillStyle = '#14161c'; c.fillRect(55, 30, 4.4, 56); c.beginPath(); c.moveTo(55, 30); c.quadraticCurveTo(57.2, 21, 59.4, 30); c.fill(); c.fillStyle = '#e9ecf2'; c.fillRect(55, 52, 4.4, 0.8);
      c.fillStyle = '#d8202a'; c.beginPath(); c.moveTo(60, 24); c.quadraticCurveTo(62.5, 17, 67, 19.5); c.lineTo(65.5, 21); c.lineTo(64.6, 24); c.closePath(); c.fill(); c.fillStyle = '#ffffff'; c.fillRect(59.6, 23.2, 5, 1.4); c.beginPath(); c.arc(67, 19.6, 1, 0, Math.PI * 2); c.fill();
      // the hangar: a pitched metal roof under snow, ribbed walls, a roller door, the stovepipe
      c.fillStyle = '#5a5e68'; c.fillRect(8, 40, 6, 16); c.fillStyle = '#f4f8ff'; c.beginPath(); (c as any).roundRect(7.2, 39.6, 7.6, 2.2, 1); c.fill();
      c.fillStyle = '#9aa2ae'; c.fillRect(0, 60, 46, 30); c.fillStyle = 'rgba(0,0,0,.12)'; for (let x = 1; x < 46; x += 2.4) c.fillRect(x, 60, 0.6, 30);
      c.fillStyle = '#6a7280'; c.beginPath(); c.moveTo(-1, 61); c.lineTo(23, 50); c.lineTo(47, 61); c.closePath(); c.fill();
      c.fillStyle = '#f4f8ff'; c.beginPath(); c.moveTo(-1.5, 61); c.lineTo(23, 49); c.lineTo(47.5, 61); c.lineTo(45, 61.5); c.lineTo(23, 52); c.lineTo(1, 61.5); c.closePath(); c.fill();
      c.fillStyle = '#7a828e'; c.fillRect(25, 72, 16, 18); c.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 73; y < 90; y += 1.6) c.fillRect(25, y, 16, 0.4);
      c.fillStyle = '#3a4466'; for (const x of [4, 12]) c.fillRect(x, 74, 5, 5);
      c.fillStyle = '#c8142e'; c.fillRect(3, 64, 40, 5); c.font = '700 3.4px "Chakra Petch", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffe98a'; c.fillText('MERI KIRIHIMETE · LC-1', 23, 66.6);
      c.strokeStyle = '#1f7a3a'; c.lineWidth = 1.2; c.beginPath(); c.arc(33, 76, 2.4, 0, Math.PI * 2); c.stroke(); c.fillStyle = '#ff2a35'; c.fillRect(32.4, 78, 1.2, 1);
    } else {
      const g = c.createRadialGradient(23, 76, 0, 23, 76, 30); g.addColorStop(0, 'rgba(255,200,110,.5)'); g.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = g; c.fillRect(0, 46, 50, 44);
      c.fillStyle = '#ffd98a'; for (const x of [4, 12]) c.fillRect(x, 74, 5, 5); c.fillStyle = 'rgba(255,217,138,.55)'; c.fillRect(25, 72, 16, 18);
      const cols = ['#ff4a3a', '#5aff6a', '#ffd36a', '#6aa8ff']; for (let k = 0; k < 13; k++) { const u = k / 12; c.fillStyle = cols[k % 4]; c.beginPath(); c.arc(u * 46, 61.5 - Math.sin(u * Math.PI) * 11 + 0.8, 0.8, 0, Math.PI * 2); c.fill(); }
      for (let k = 0; k < 10; k++) { c.fillStyle = cols[k % 4]; c.beginPath(); c.arc(k % 2 ? 64 : 60.5, 28 + k * 6, 0.8, 0, Math.PI * 2); c.fill(); } // lights up the strongback
      const sg = c.createRadialGradient(57.2, 26, 0, 57.2, 26, 8); sg.addColorStop(0, 'rgba(255,233,138,.7)'); sg.addColorStop(1, 'rgba(255,233,138,0)'); c.fillStyle = sg; c.fillRect(49, 18, 16, 16);
    }
  });
  // the town tree, for the long notes' gaps in the street: snow on its tiers, bulbs, a gold star
  tex(scene, 'cr_tree', 24, 44, (c) => {
    c.fillStyle = '#4a3020'; c.fillRect(10.5, 36, 3, 8);
    for (const [y, w] of [[6, 8], [14, 13], [23, 18], [32, 23]]) { c.fillStyle = '#0f3a24'; c.beginPath(); c.moveTo(12, y - 8); c.lineTo(12 - w / 2, y + 4); c.lineTo(12 + w / 2, y + 4); c.closePath(); c.fill(); c.fillStyle = '#e8f0ff'; c.fillRect(12 - w / 2 + 1, y + 3, w - 2, 1.2); }
    const cols = ['#ff4a3a', '#5aff6a', '#ffd36a', '#6aa8ff']; let k = 0; for (const [y, w] of [[10, 8], [19, 13], [28, 18], [36, 22]]) for (let x = 12 - w / 2 + 2; x <= 12 + w / 2 - 2; x += 3) { c.fillStyle = cols[k++ % 4]; c.beginPath(); c.arc(x, y - 1 + (k % 2), 0.8, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#ffd36a'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 1.3 : 3; c.lineTo(12 + Math.cos(a) * r, 3 + Math.sin(a) * r); } c.closePath(); c.fill();
  });
  tex(scene, 'cr_glow', 8, 8, (c) => { const g = c.createRadialGradient(4, 4, 0, 4, 4, 4); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 8, 8); });
}

export class ChimneyRunScene extends Phaser.Scene {
  under: [number, Phaser.GameObjects.Image][] = []; extra: [number, Phaser.GameObjects.Image][] = []; stopT = Infinity; lock = 0; hint?: Phaser.GameObjects.Text; sched: [number, () => void][] = []; fin?: { at: number; sing: number }; sil?: Phaser.GameObjects.Image; dotPulse = -1; coal = false; treeHits = new Set<number>(); slImg!: Phaser.GameObjects.Image; rival?: { n: string; k: number; passed?: boolean };
  def!: LevelDef; sack = 0; t = 0; step = -1; cs: Chimney[] = []; gifts: Gift[] = []; next = 0; hits = 0; streak = 0; cool = 0; over = false; endT = 0; thrown = 0;
  elf!: Phaser.GameObjects.Image; far!: Phaser.GameObjects.TileSprite; near!: Phaser.GameObjects.TileSprite; sl!: Phaser.Textures.CanvasTexture; g!: Phaser.GameObjects.Graphics; hud!: Phaser.GameObjects.Text; call!: Phaser.GameObjects.Text; dots!: Phaser.GameObjects.Graphics;
  puff!: Phaser.GameObjects.Particles.ParticleEmitter; fire!: Phaser.GameObjects.Particles.ParticleEmitter;
  rings: [number, number][] = []; trees: [number, Phaser.GameObjects.Image][] = []; // notes still to ring: [when (s), midi]
  constructor() { super('ChimneyRun'); }
  init(d: { def: LevelDef }) { this.def = d.def; this.t = 0; this.step = -1; this.gifts = []; this.next = 0; this.hits = 0; this.streak = 0; this.cool = 0; this.over = false; this.endT = 0; this.thrown = 0; this.rings = []; this.sack = 0; this.coal = false; this.under = []; this.stopT = Infinity; this.lock = 0; this.sched = []; this.fin = undefined; this.dotPulse = -1; this.treeHits = new Set(); carol.hits = undefined; carol.coal = false; this.rival = (d.def as any)._rival; } // the carol is this run's alone
  create() {
    cam(this); stopLoops(); music.stop(0.2); makeArt(this);
    this.add.image(0, 0, 'cr_sky').setOrigin(0).setScale(S);
    this.far = this.add.tileSprite(0, 0, 320 * 4, 180 * 4, 'cr_hills_far').setOrigin(0).setScale(S);
    this.near = this.add.tileSprite(0, 0, 320 * 4, 180 * 4, 'cr_hills').setOrigin(0).setScale(S);
    this.cs = chimneys(); this.sack = this.cs.length + SPARE;
    const lastC = this.cs[this.cs.length - 1];
    for (const c of this.cs) { const lc = c === lastC, key = lc ? 'cr_lc1' : `cr_house${c.house}`, ox = lc ? 11 / 70 : 20 / 30, oy = lc ? 40 / 90 : 0; c.img = this.add.image(c.x, TOP, key).setOrigin(ox, oy).setScale(S); c.lit = this.add.image(c.x, TOP, key + '_lit').setOrigin(ox, oy).setScale(S).setAlpha(0).setBlendMode('ADD'); }
    this.trees = []; this.cs.forEach((c, i) => { const nx = this.cs[i + 1]; if (nx && nx.x - c.x > 100) for (const f of [0.38, 0.62]) this.trees.push([c.x + (nx.x - c.x) * f, this.add.image(0, 176, 'cr_tree').setOrigin(0.5, 1).setScale(S)]); }); // a long note leaves a gap in the street: trees fill it
    // the end of the street: houses past the last chimney, dark until the finale lights them (the town stops there to sing)
    const end = this.cs[this.cs.length - 1]; this.extra = [];
    for (let k = 1; k <= 7; k++) { const x = end.x + 40 + 34 * k + (k % 2) * 6, h = (end.house + k) % HOUSES; this.extra.push([x, this.add.image(x, TOP, `cr_house${h}`).setOrigin(20 / 30, 0).setScale(S)], [x, this.add.image(x, TOP, `cr_house${h}_lit`).setOrigin(20 / 30, 0).setScale(S).setAlpha(0).setBlendMode('ADD')]); }
    this.add.rectangle(0, 170, W, 10, 0xe8f0ff).setOrigin(0); // the snow in the street
    this.puff = this.add.particles(0, 0, 'puff', { speedY: { min: -30, max: -12 }, speedX: { min: -8, max: 8 }, lifespan: 1400, scale: { start: S * 0.4, end: S * 1.4 }, alpha: { start: 0.8, end: 0 }, tint: [0xffffff, 0xffd0e0], emitting: false });
    this.fire = this.add.particles(0, 0, 'cr_glow', { speed: { min: 20, max: 70 }, lifespan: 1400, gravityY: 20, scale: { start: S * 0.9, end: 0 }, tint: [0xff4a3a, 0x5aff6a, 0xffd36a, 0x6aa8ff, 0xffffff], blendMode: 'ADD', emitting: false });
    this.g = this.add.graphics();
    this.sl = this.textures.exists('cr_sleigh') ? (this.textures.get('cr_sleigh') as Phaser.Textures.CanvasTexture) : this.textures.createCanvas('cr_sleigh', 160 * R, 70 * R)!;
    this.elf = this.add.image(SLX - 13, SLY - 2, 'epeter0').setOrigin(0.5, 1).setScale(S * 0.42).setFlipX(true); // the elf rides at the back, behind the sack
    this.slImg = this.add.image(SLX - 60, SLY - 40, 'cr_sleigh').setOrigin(0).setScale(1 / R);
    snowfall(this, 80, 30);
    // the HUD: the count, the tune as played so far (a dot a chimney), the call, and what to press
    panel(this, 4, 4, 112, 14); this.hud = T(this, 9, 6.5, '', '#ffffff', 7, '700');
    this.dots = this.add.graphics();
    this.call = T(this, W / 2, 30, '', '#ffe98a', 10, '700').setOrigin(0.5).setShadow(0, 1, '#000000', 4);
    this.hint = T(this, W / 2, H - 5, `${TOUCH_SCREEN ? 'TAP' : 'SPACE'} on the beat · each present lands one beat later, in the ring`, '#1a2244', 6.4, '700').setOrigin(0.5).setDepth(40);
    who(this, { ...this.def, role: 'Last mile · by sleigh' }, W - 104, 4);
    this.input.addPointer(2); this.input.on('pointerdown', () => this.throw()); // two thumbs can drum
    this.refresh(); this.say('Jingle all the way!', 1.6);
  }
  say(s: string, hold = 0.9, force = false) { if (!force && this.t < this.lock) return; this.call.setText(s).setAlpha(1); this.tweens.killTweensOf(this.call); this.tweens.add({ targets: this.call, alpha: 0, delay: hold * 1000, duration: 400 }); }
  refresh() { this.hud.setText(`CHIMNEYS ${this.hits}/${this.cs.length} · ${this.rival ? `${this.rival.n.toUpperCase().slice(0, 7)} ${this.rival.k}` : `SACK ${this.sack}`}`); }
  help() { return { title: 'The Chimney Run', rows: [['Space', 'Throw a present: it lands one beat later, where the gold ring is']] as [string, string][], note: 'Each present down a chimney rings the next note of Jingle Bells. Throw on the beat when the ring is on a chimney: the arrow marks the next one. The trees like presents too. The sack holds a dozen spares.' }; }
  throw() {
    if (this.over || this.cool > 0) return;
    let g: { name: string } = GIFT_TABLE[(this.thrown + 1) % GIFT_TABLE.length];
    if (this.sack <= 0) {
      if (this.coal) { this.say('The sack is empty!'); this.cool = 0.5; return; }
      // the secret: an empty sack still has one thing at the bottom
      this.coal = true; carol.coal = true; g = COAL; const first = !coalFound(); try { localStorage.setItem('c2o_coal', '1'); } catch { /* private mode */ }
      this.say(first ? 'SECRET PRESENT · A LUMP OF COAL' : 'The sack is empty… but for the coal.', 2.4, true); this.lock = this.t + 2.4; snd.egg();
    } else this.sack--;
    this.cool = 0.15; this.thrown++; this.refresh();
    this.gifts.push({ img: this.add.image(SLX, DROP_Y, presentKey(g.name)).setScale(S * 1.1).setDepth(5), x: SLX + V * this.t, y: DROP_Y, vx: V + TOSS, vy: 0, done: false, spin: (Math.random() - 0.5) * 6 });
    snd.jump(); this.elf.setTexture('epeterj'); this.time.delayedCall(180, () => this.elf.setTexture('epeter0'));
  }
  /** The bot: throw for the first chimney not yet aimed at, the moment its note is one fall away. */
  botAim() { const c = this.cs.find((c) => !c.aimed && c.t >= this.t + TF - 0.08); if (!c || this.t + TF < c.t - 0.004) return false; c.aimed = true; this.cool = 0; return true; }
  update(_t: number, dms: number) {
    const dt = Math.min(0.05, dms / 1000); this.t += dt; this.cool -= dt;
    const camX = V * Math.min(this.t, this.stopT); // the town stops going by at the end, so its last houses stay to sing
    // the backing, from the scene's own clock: sleigh bells every beat, the bar's chord root
    const st = Math.floor(this.t / SX);
    while (this.step < st) {
      this.step++;
      const tune = this.step - LEAD, bar = Math.floor(Math.max(0, tune) / 16) % JINGLE_CHORDS.length;
      const ci = [16, 20, 24, 28].indexOf(this.step); // a count-in over the lead-in bells
      if (ci >= 0) { snd.ting([74, 74, 74, 79][ci], 1.2); this.say(['3', '2', '1', 'THROW!'][ci], 0.35); }
      if (tune >= 0 && tune < TOTAL) { // the band joins in as the streak grows, and drops out on a miss
        const ch = JINGLE_CHORDS[bar];
        if (this.streak >= 8 && this.step % 4 === 2) { snd.ting(ch[0] + 24 + ch[1], 0.5); snd.ting(ch[0] + 24 + ch[2], 0.5); }
        if (this.streak >= 16 && this.step % 4 === 0) snd.kick();
      }
      if (tune < TOTAL + 16) { if (this.step % 4 === 0) snd.jing(this.step % 8 === 0 ? 1 : this.streak >= 16 ? 0.85 : 0.6); if (tune >= 0 && tune % 16 === 0) snd.bass(JINGLE_CHORDS[bar][0]); if (tune >= 0 && tune % 16 === 8) snd.bass(JINGLE_CHORDS[bar][0] + 7); }
    }
    while (this.rings.length && this.rings[0][0] <= this.t) snd.bell(this.rings.shift()![1]);
    // the world goes by
    this.far.tilePositionX = (camX * 0.25) * 4; this.near.tilePositionX = (camX * 0.5) * 4;
    for (const [tx, im] of [...this.trees, ...this.under, ...this.extra]) im.x = tx - camX;
    for (const c of this.cs) { const x = c.x - camX; c.img!.x = x; c.lit!.x = x; const on = x > -30 && x < W + 70; c.img!.setVisible(on); c.lit!.setVisible(on); }
    // the sleigh
    const k = this.sl.context; k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, this.sl.width, this.sl.height); k.setTransform(R, 0, 0, R, 0, 0); const bob = Math.sin(this.t * 2.2) * 1.5; sleigh(k as any, 60, 40 + bob, 0.8, this.t, true); this.sl.refresh(); this.elf.y = SLY - 2 + bob;
    // throwing: the player, or the bot when the next chimney's note is one fall away
    while (this.next < this.cs.length && this.cs[this.next].t < this.t - 0.4) this.next++;
    const nx = this.cs[this.next];
    if (!this.over && (just('a') || just('b') || just('down') || (AUTO && this.botAim()))) this.throw();
    // presents in the air
    for (const g of this.gifts) {
      if (g.done) continue;
      const y0 = g.y, x0 = g.x; g.vy += G * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.img.setPosition(g.x - camX, g.y).rotation += g.spin * dt;
      if (y0 < TOP && g.y >= TOP) {
        const xl = x0 + (g.x - x0) * ((TOP - y0) / (g.y - y0)); // where it crossed the chimney tops, between two steps
        const c = this.cs.find((c) => !c.hit && Math.abs(c.x - xl) <= RIM);
        if (c) {
          c.hit = true; g.done = true; g.img.destroy(); this.hits++; this.streak++; this.refresh();
          if (this.rival && !this.rival.passed && this.hits > this.rival.k) { this.rival.passed = true; this.say(`ONE UP ON ${this.rival.n.toUpperCase()}!`, 1.6); snd.egg(); }
          const late = this.t - c.t; for (const [o, m] of c.notes) this.rings.push([this.t + Math.max(0, o * SX - Math.max(0, late)), m]); this.rings.sort((a, b) => a[0] - b[0]);
          this.tweens.add({ targets: c.lit, alpha: 1, duration: 300 }); this.puff.explode(10, c.x - camX, TOP - 2); this.fire.explode(6, c.x - camX, TOP + 18);
          this.tweens.add({ targets: [c.img, c.lit], scaleY: S * 1.07, duration: 110, yoyo: true }); // the house jumps for joy
          const dn = this.add.image(c.x - camX, TOP, g.img.texture.key).setScale(S * 1.1).setDepth(4); this.tweens.add({ targets: dn, y: TOP + 6, scale: 0, duration: 150, onUpdate: () => (dn.x = c.x - V * Math.min(this.t, this.stopT)), onComplete: () => dn.destroy() }); // and down the flue it goes
          if (this.streak > 0 && this.streak % 8 === 0) snd.baa(); // the fifth reindeer joins in
          if (c === this.cs[this.cs.length - 1]) { this.say('ONE FOR THE CREW!', 1.6, true); this.lock = this.t + 1.4; snd.sleigh(); } /* bells here: the one laugh is over the moon */ // the last note goes down Launch Complex 1's stovepipe
          else if (this.rival?.passed && this.hits === this.rival.k + 1) { /* the call above stands */ } else if (this.streak > 0 && this.streak % 8 === 0) this.say(['JINGLE ALL THE WAY!', 'WHAT FUN IT IS TO RIDE!', 'ON A ONE-HORSE OPEN SLEIGH!'][(this.streak / 8 - 1) % 3], 1.2);
          else if (this.rival && this.hits === this.rival.k && !this.rival.passed) this.say(`LEVEL WITH ${this.rival.n.toUpperCase().slice(0, 10)}!`, 1.2);
          else this.say(Math.abs(c.x - xl) <= HIT ? 'DOWN THE CHIMNEY!' : 'IN OFF THE RIM!');
          if (Math.abs(c.x - xl) <= HIT) { snd.ting(c.notes[0][1] + 12, 0.5); this.cameras.main.shake(50, 0.001); } // dead centre: a sparkle on top
        }
      }
      if (!g.done && g.y >= TOP && y0 < TOP && this.cs.some((c) => c.hit && Math.abs(c.x - g.x) <= RIM)) { g.done = true; g.img.destroy(); continue; } // a second one for a lit chimney: it goes down too, quietly
      const tr = !g.done && y0 < TOP && g.y >= TOP ? this.trees.findIndex(([tx]) => Math.abs(tx - (x0 + (g.x - x0) * ((TOP - y0) / (g.y - y0)))) <= 10) : -1; // a tree's top is level with the chimneys
      if (tr >= 0) { // a present for a tree: it stays underneath, and the streak with it
        g.done = true; const [tx, im] = this.trees[tr]; this.treeHits.add(tr);
        const under = this.add.image(g.img.x, 172, g.img.texture.key).setScale(S * 0.9).setOrigin(0.5, 1).setAngle((Math.random() - 0.5) * 20); g.img.destroy();
        this.under.push([g.x, under]);
        this.tweens.add({ targets: im, scale: S * 1.1, duration: 140, yoyo: true }); [88, 91, 95].forEach((m, i) => snd.bell(m, 0.7, i * 0.08));
        this.say(this.treeHits.size === this.trees.length ? 'EVERY TREE IN TOWN!' : 'UNDER THE TREE!', 1.2); void tx; continue;
      }
      if (!g.done && g.y > TOP + 12) { g.done = true; this.streak = 0; snd.thud(); this.say('On the roof!'); this.puff.explode(6, g.img.x, TOP + 4); this.tweens.add({ targets: g.img, y: g.img.y + 10, x: g.img.x + 8, alpha: 0, duration: 600, onComplete: () => g.img.destroy() }); }
    }
    this.gifts = this.gifts.filter((g) => !g.done);
    // the tune as played: a dot for each chimney, gold when it rang, grey when it went by
    const d = this.dots; d.clear(); const n = this.cs.length, w = Math.min(2.2, 92 / n), x0 = 120; // between the count and the elf's card
    this.cs.forEach((c, i) => { const by = c.x - camX < RING - RIM - 2, pulse = this.over && i === this.dotPulse; d.fillStyle(pulse ? 0xffffff : c.hit ? 0xffd36a : by ? 0x4a5068 : 0xc8d0e8, c.hit || by ? 1 : 0.45).fillCircle(x0 + i * w + w / 2, 21, w * (pulse ? 0.6 : 0.32)); });
    // the aim: the path a present would take, and the ring where it lands
    const gg = this.g; gg.clear();
    if (!this.over) {
      for (let i = 1; i < 12; i++) { const u = (i / 12) * TF; gg.fillStyle(0xffe98a, 0.5).fillCircle(SLX + TOSS * u, DROP_Y + 0.5 * G * u * u, 0.45); }
      const on = nx && Math.abs(nx.x - camX - RING) <= RIM, pu = 1 + 0.15 * Math.max(0, 1 - ((this.t / SX) % 4) / 1.5); // it swells on each beat
      gg.lineStyle(1.2, on ? 0x7aff8a : 0xffd36a, 1).strokeEllipse(RING, TOP, 14 * pu, 5 * pu);
      const up = this.cs.find((c) => !c.hit && c.x - camX > RING - RIM); // the next chimney still to ring: a bobbing arrow over it
      if (up) { const ax = up.x - camX, ay = TOP - 7 + Math.sin(this.t * 8) * 1.2; gg.fillStyle(0xffd36a, 1).fillTriangle(ax - 2, ay - 2.5, ax + 2, ay - 2.5, ax, ay); }
    }
    // the end: the last chimney gone by, a burst of fireworks over the town, every house lit
    const last = this.cs[this.cs.length - 1];
    if (!this.over && this.t > last.t + 0.3) { // just after the last note lands, with the last houses still in view
      this.over = true; this.endT = this.t; this.stopT = this.t; const perfect = this.hits === this.cs.length; const merry = () => { this.say(perfect ? 'A PERFECT CAROL! MERRY CHRISTMAS, MĀHIA!' : 'MERRY CHRISTMAS, MĀHIA!', 4, true); this.call.setY(64); }; if (!last.hit) merry(); /* after LC-1's note, its call stands a moment first (scheduled below) */ this.hint?.setVisible(false); carol.hits = this.cs.map((c) => c.hit);
      // the finale runs on the scene's own clock (this.t), like the tune, so the game's speed cannot cut it short
      // the town sings your carol back, fast: every chimney you rang chimes, the ones you missed stay silent; the dots keep time
      const at = (dt: number, fn: () => void) => this.sched.push([this.t + dt, fn]);
      if (last.hit) at(1.1, merry);
      this.cs.forEach((c, i) => at(0.3 + i * 0.06, () => { if (c.hit) { for (const [, m] of c.notes) snd.ting(m, 0.8); c.lit!.setAlpha(1); } this.dotPulse = i; }));
      const sing = 0.3 + this.cs.length * 0.06; this.fin = { at: this.t, sing };
      at(sing + 0.3, () => { for (const c of this.cs) if (!c.hit) this.tweens.add({ targets: c.lit, alpha: 0.85, duration: 900 }); }); // then every house lights anyway: it is Christmas
      this.extra.filter((_, i) => i % 2).forEach(([, im], k) => at(sing + 0.15 * k, () => this.tweens.add({ targets: im, alpha: 0.85, duration: 500 }))); // and the rest of the street
      this.sil = this.add.image(196, 24, 'cr_sleigh').setOrigin(0).setScale(0.45 / R).setTint(0x0b0c12).setAlpha(0); // the sleigh across the moon, in silhouette
      at(sing + 2.0, () => { [55, 67, 71, 74, 79].forEach((m, i) => snd.bell(m, 0.6, i * 0.02)); snd.hoho(); }); // over the moon: one chord, and his greeting
      at(sing + 3.4, () => snd.baa()); // then the sheep, and quiet until the card (which plays the carol)
      for (let i = 0; i < (perfect ? 8 : 4); i++) at(sing + 0.2 + i * 0.35, () => { this.fire.explode(36, 60 + Math.random() * 200, 40 + Math.random() * 50); snd.cracker(); });
      if (perfect) at(sing + 3.3, () => { this.add.particles(250, 40, 'cr_glow', { speed: { min: 50, max: 64 }, lifespan: 1300, scale: { start: S * 0.8, end: 0 }, tint: 0xffd36a, blendMode: 'ADD', emitting: false }).explode(60); snd.cracker(); });
      this.sched.sort((a, b) => a[0] - b[0]);
    }
    if (this.fin) { // the sleigh climbs away, then crosses the moon
      const ft = this.t - this.fin.at - this.fin.sing, u = Math.max(0, Math.min(1, ft / 1.1)), v = (ft - 0.9) / 2.4;
      this.slImg.setPosition(SLX - 60 + 200 * u * u, SLY - 40 - 60 * u * u).setAlpha(1 - u); this.elf.setAlpha(1 - u).x = SLX - 13 + 200 * u * u; this.elf.y -= 60 * u * u;
      this.sil!.setPosition(196 + 58 * Math.min(1, Math.max(0, v)), 29 - 7 * Math.min(1, Math.max(0, v))).setAlpha(v <= 0 ? 0 : v < 1 ? 1 : Math.max(0, 1 - (v - 1) * 3));
    }
    while (this.sched.length && this.sched[0][0] <= this.t) this.sched.shift()![1]();
    if (this.fin && this.endT > 0 && this.t > this.fin.at + this.fin.sing + 4.6) {
      this.endT = -1; const n = this.cs.length, stars = this.hits >= n * 0.85 ? 3 : this.hits >= n * 0.55 ? 2 : 1;
      finish(this, this.def, { success: true, stars, title: this.hits === n ? 'Every chimney in town' : 'Christmas, delivered', text: `${this.hits} of ${n} presents went down a chimney, and Jingle Bells rang out over Māhia${this.hits === n ? ' without a note missing' : ''}. ${this.hits === n ? 'Not one landed on a roof.' : 'The rest landed on roofs: they will be found in the morning.'}${this.treeHits.size === this.trees.length ? ' And there is a present under every tree in town.' : ''} Pulled by four reindeer and one sheep.${this.rival ? '' : ' The presents left Māhia at dusk and were back by midnight, by way of orbit and the North Pole. Nobody suggested the road.'}${this.coal ? ' Someone got a lump of coal.' : ''}${this.rival ? ` ${this.hits > this.rival.k ? `You out-rang ${esc(this.rival.n)}, ${this.hits} to ${this.rival.k}.` : this.hits === this.rival.k ? `A dead heat with ${esc(this.rival.n)} at ${this.hits}: ring again.` : `${esc(this.rival.n)} keeps the bells, ${this.rival.k} to ${this.hits}. Send one back.`}` : ''}` });
    }
  }
}
