import Phaser from 'phaser';
import { W, H, T } from '../core';
import { D } from '../art';
import type { LevelDef } from '../content';
import type { Land } from '../survey/land';
import type { Params } from '../survey/model';
import { mapPixels, landBox } from '../survey/minimap';
import { TOUCH } from './guide';

const AMBER = '#ffcf6b', DIM = '#c9d2e4', BG = 0x05070a;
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
/** The map's longer side on the card (game units), how long the survey line takes to cross it (s: three times as fast once the ride
 *  has started, so the whole map is up while the card fades), and how long the card takes to fade (ms). */
const BIG = 112, SCAN = 0.9, FADE = 650;
const ease = (k: number) => { k = Phaser.Math.Clamp(k, 0, 1); return k * k * (3 - 2 * k); };

/** The whole land at one pixel a cell, as the rules read it (survey/minimap.ts): the card and the map in the corner are both drawn from it. */
export function fullMap(L: Land) {
  const c = document.createElement('canvas'); c.width = c.height = L.n;
  const g = c.getContext('2d')!, img = g.createImageData(L.n, L.n); img.data.set(mapPixels(L)); g.putImageData(img, 0, 0);
  return c;
}

/**
 * What the open ride shows while it loads (the land is fetched and laid out, the 3D picture's program built): the level's name,
 * the job, a tip at a time, and a bar that says which stage it is at. Once the land is laid out, a survey line crosses its map
 * and the marks, the site and the start come up on it as the line passes them. When the ride starts the card fades off it.
 */
export class LoadCard {
  private c: Phaser.GameObjects.Container; private g: Phaser.GameObjects.Graphics; private mg: Phaser.GameObjects.Graphics;
  private lab: Phaser.GameObjects.Text; private tip: Phaser.GameObjects.Text; private img?: Phaser.GameObjects.Image;
  private st = 0; private stT = 0; private bar = 0; private t = 0; private tipI = 0; private tipT = 0; private mapT = -1; private gone = false;
  private box = [0, 0, 0, 0]; private pins: { x: number; y: number; kind: 'mark' | 'site' | 'start'; hd: number }[] = [];
  private tick = (_t: number, dms: number) => this.step(Math.min(dms / 1000, 0.1));
  constructor(private s: Phaser.Scene, def: LevelDef, credit: string, job: string) {
    const c = (this.c = s.add.container(0, 0).setDepth(1000));
    c.add(s.add.rectangle(0, 0, W, H, BG).setOrigin(0));
    c.add(T(s, W / 2, 9, def.title.toUpperCase(), AMBER, 8.2, '700').setOrigin(0.5, 0));
    c.add(T(s, W / 2, 20, [def.place, def.date].filter(Boolean).join(' · '), DIM, 4.8, '600').setOrigin(0.5, 0));
    c.add(T(s, 170, 44, 'YOUR JOB', AMBER, 4.4, '700'));
    c.add(T(s, 170, 51, job, '#ffffff', 6, '600').setWordWrapWidth(128));
    c.add(T(s, 170, 112, 'TIP', AMBER, 4.4, '700'));
    this.tip = T(s, 170, 119, TIPS[0], DIM, 5.2, '600').setWordWrapWidth(128); c.add(this.tip);
    this.lab = T(s, W / 2, 156, '', DIM, 5, '600').setOrigin(0.5, 0); c.add(this.lab);
    c.add(T(s, W / 2, H - 10, credit, '#5d6c8a', 4.2, '600').setOrigin(0.5));
    this.mg = s.add.graphics(); this.g = s.add.graphics(); c.add([this.mg, this.g]);
    // what the map's marks are, beside it (drawn in step: the flag, the ring and the arrow as on the map)
    c.add(T(s, 178, 86, 'survey mark', DIM, 4.6, '600').setOrigin(0, 0.5)); c.add(T(s, 178, 93, 'the site', DIM, 4.6, '600').setOrigin(0, 0.5)); c.add(T(s, 178, 100, 'you start here', DIM, 4.6, '600').setOrigin(0, 0.5));
    this.stage(0); s.events.on('update', this.tick); s.events.once('shutdown', () => s.events.off('update', this.tick));
  }
  /** On to stage i (STAGES). */
  stage(i: number) { this.st = i; this.stT = 0; this.lab.setText(STAGES[i][0] + '…'); }
  /** Two frames, so what the card now says is on the screen before work that holds the page up (the land's layout) starts. */
  shown() { return new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }
  /** The land is laid out: its map goes on the card, and the survey line starts across it. */
  map(L: Land, p: Params, full: HTMLCanvasElement) {
    const [i0, j0, i1, j1] = landBox(L, 24), sc = BIG / Math.max(i1 - i0, j1 - j0), w = (i1 - i0) * sc, h = (j1 - j0) * sc;
    const x = 26 + (BIG - w) / 2, y = 32 + (BIG - h) / 2, key = 'survey_load_map';
    const cv = document.createElement('canvas'); cv.width = Math.round(w * D); cv.height = Math.round(h * D);
    const g = cv.getContext('2d')!; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(full, i0, j0, i1 - i0, j1 - j0, 0, 0, cv.width, cv.height);
    if (this.s.textures.exists(key)) this.s.textures.remove(key); this.s.textures.addCanvas(key, cv);
    this.img = this.s.add.image(x, y, key).setOrigin(0).setDisplaySize(w, h); this.c.addAt(this.img, 1);
    this.box = [x, y, w, h]; this.mapT = 0;
    const at = (px: number, pz: number): [number, number] => [x + ((px - L.x0) / L.step + 0.5 - i0) * sc, y + ((pz - L.z0) / L.step + 0.5 - j0) * sc];
    this.pins = [...p.marks.map(([mx, mz]) => ({ ...xy(at(mx, mz)), kind: 'mark' as const, hd: 0 })), { ...xy(at(p.site[0], p.site[1])), kind: 'site' as const, hd: 0 }, { ...xy(at(p.start[0], p.start[1])), kind: 'start' as const, hd: (p.start[2] * Math.PI) / 180 }];
  }
  /** The ride has started under it: the card fades off and is gone. */
  done() {
    if (this.gone) return; this.gone = true; this.st = STAGES.length - 1; this.bar = 1;
    this.s.tweens.add({ targets: this.c, alpha: 0, duration: FADE, ease: 'Sine.easeIn', onComplete: () => { this.s.events.off('update', this.tick); this.c.destroy(); } });
  }
  private step(dt: number) {
    this.t += dt; this.stT += dt;
    // the bar: up to where the last stage ended at once, then creeping on toward where this one ends, never quite there until it does
    const a = this.st ? STAGES[this.st - 1][1] : 0, b = STAGES[this.st][1], want = a + (b - a) * (1 - Math.exp(-this.stT / 1.6));
    this.bar = Math.max(this.bar, this.gone ? 1 : want);
    // the tips, one every few seconds, each fading in
    if ((this.tipT += dt) > 5.5) { this.tipT = 0; this.tipI = (this.tipI + 1) % TIPS.length; this.tip.setText(TIPS[this.tipI]); }
    this.tip.setAlpha(ease(this.tipT / 0.4) * (1 - ease((this.tipT - 5.1) / 0.4)));
    const g = this.g.clear(), mg = this.mg.clear();
    const bx = W / 2 - 70, by = 165, bw = 140;
    g.fillStyle(0xffffff, 0.12).fillRect(bx, by, bw, 1.6).fillStyle(0xffcf6b, 1).fillRect(bx, by, bw * this.bar, 1.6);
    // the key to the map
    flag(g, 172, 88, 0xffcf6b, 1, 0.8); site(g, 173, 93, 1); start(g, 173, 100, 0);
    if (!this.img) { // until the land is laid out: the map's frame, and a line going round it
      const [x, y, w, h] = [26, 32, BIG, BIG], k = (this.t * 0.6) % 1, per = 2 * (w + h), d = k * per;
      mg.lineStyle(0.5, 0xffffff, 0.14).strokeRect(x, y, w, h);
      const pt = (d: number): [number, number] => { d = ((d % per) + per) % per; return d < w ? [x + d, y] : d < w + h ? [x + w, y + d - w] : d < 2 * w + h ? [x + w - (d - w - h), y + h] : [x, y + h - (d - 2 * w - h)]; };
      for (let i = 0; i < 12; i++) { const [px, py] = pt(d - i * 2.5); mg.fillStyle(0xffcf6b, 0.8 * (1 - i / 12)).fillRect(px - 0.5, py - 0.5, 1, 1); }
      return;
    }
    // the survey line comes down the map, and what it passes comes up behind it
    this.mapT += dt * (this.gone ? 3 : 1); const [x, y, w, h] = this.box, k = ease(this.mapT / SCAN), ly = y + h * k;
    this.img.setCrop(0, 0, this.img.width, this.img.height * k);
    mg.lineStyle(0.6, 0xffffff, 0.5).strokeRect(x, y, w, h);
    if (k < 1) { mg.fillStyle(0xffcf6b, 0.16).fillRect(x, ly - 6, w, 6); mg.lineStyle(0.6, 0xffcf6b, 0.95).lineBetween(x, ly, x + w, ly); }
    for (const p of this.pins) {
      const age = (ly - p.y) / h * SCAN; if (age < 0) continue;
      const pop = 1 + 0.6 * Math.max(0, 1 - age / 0.25) * Math.sin(Math.min(age / 0.25, 1) * Math.PI);
      if (p.kind === 'mark') flag(mg, p.x, p.y, 0xffcf6b, 1, 0.9 * pop); else if (p.kind === 'site') site(mg, p.x, p.y, pop); else start(mg, p.x, p.y, p.hd, pop);
    }
  }
}
const xy = ([x, y]: [number, number]) => ({ x, y });
type G = Phaser.GameObjects.Graphics;
/** The marks of the map in the corner (Survey.drawMap): a flag on its pole, the site's ring, and the bike as an arrow. */
function flag(g: G, x: number, y: number, col: number, a: number, sc: number) {
  g.lineStyle(0.55, col, a).lineBetween(x, y, x, y - 4.2 * sc); g.fillStyle(col, a).fillTriangle(x, y - 4.2 * sc, x + 2.8 * sc, y - 3.3 * sc, x, y - 2.4 * sc).fillCircle(x, y, 0.45);
}
function site(g: G, x: number, y: number, sc = 1) { g.lineStyle(0.7, 0xffffff, 1).strokeCircle(x, y, 1.9 * sc).fillStyle(0xffffff, 1).fillCircle(x, y, 0.65 * sc); }
function start(g: G, x: number, y: number, hd: number, sc = 1) {
  const ca = Math.cos(hd), sa = Math.sin(hd), P = (px: number, py: number) => ({ x: x + (px * ca - py * sa) * sc, y: y + (px * sa + py * ca) * sc });
  const pts = [P(0, -2.6), P(1.7, 1.9), P(0, 0.9), P(-1.7, 1.9)]; g.fillStyle(0xffffff, 1).fillPoints(pts, true).lineStyle(0.4, 0x000000, 0.8).strokePoints(pts, true);
}
