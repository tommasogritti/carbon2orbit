import Phaser from 'phaser';
import { W, H, T } from '../core';
import { D } from '../art';
import type { LevelDef } from '../content';

const AMBER = '#ffcf6b', DIM = '#c9d2e4', BG = 0x05070a;
/** The map's longer side on the card (game units), how long the scan line takes to cross it (s: three times as fast once the level
 *  has started, so the whole map is up while the card fades), and how long the card takes to fade (ms). */
const BIG = 112, SCAN = 0.9, FADE = 650;
const ease = (k: number) => { k = Phaser.Math.Clamp(k, 0, 1); return k * k * (3 - 2 * k); };
export type G = Phaser.GameObjects.Graphics;

/** What a card says while its level loads: the job, the advice one tip at a time, the stages of the wait (each with the share of
 *  the bar it ends at), the credit for the data, and a key to the map's marks (a label, and how to draw its mark at a point). */
export interface CardSpec { job: string; tips: string[]; stages: [string, number][]; credit: string; key: [string, (g: G, x: number, y: number) => void][] }
/** A mark on the card's map, at (u, v) across and down the picture (0..1); `pop` is 1 at rest and swells as the scan line passes. */
export interface Pin { u: number; v: number; draw: (g: G, x: number, y: number, pop: number) => void }
/** A line on the card's map (u, v as for a pin), drawn as far as the scan line has come. */
export interface Route { pts: [number, number][]; col: number; w: number; a?: number }

/**
 * What an XG level shows while it loads (its data fetched and laid out, its 3D picture's program built): the level's name, the
 * job, a tip at a time, and a bar that says which stage it is at. Once the level has its map, a scan line crosses it and the
 * marks come up on it as the line passes them. When the level starts the card fades off it.
 */
export class LoadCard {
  private c: Phaser.GameObjects.Container; private g: Phaser.GameObjects.Graphics; private mg: Phaser.GameObjects.Graphics;
  private lab: Phaser.GameObjects.Text; private cred: Phaser.GameObjects.Text; private tip: Phaser.GameObjects.Text; private img?: Phaser.GameObjects.Image;
  private barY = 165; private st = 0; private stT = 0; private bar = 0; private t = 0; private tipI = 0; private tipT = 0; private mapT = -1; private gone = false;
  private box = [0, 0, 0, 0]; private pins: Pin[] = []; private routes: Route[] = [];
  private tick = (_t: number, dms: number) => this.step(Math.min(dms / 1000, 0.1));
  constructor(private s: Phaser.Scene, def: LevelDef, private spec: CardSpec) {
    const c = (this.c = s.add.container(0, 0).setDepth(1000));
    c.add(s.add.rectangle(0, 0, W, H, BG).setOrigin(0));
    c.add(T(s, W / 2, 9, def.title.toUpperCase(), AMBER, 8.2, '700').setOrigin(0.5, 0));
    c.add(T(s, W / 2, 20, [def.place, def.date].filter(Boolean).join(' · '), DIM, 4.8, '600').setOrigin(0.5, 0));
    c.add(T(s, 170, 44, 'YOUR JOB', AMBER, 4.4, '700'));
    c.add(T(s, 170, 51, spec.job, '#ffffff', 6, '600').setWordWrapWidth(128));
    c.add(T(s, 170, 112, 'TIP', AMBER, 4.4, '700'));
    this.tip = T(s, 170, 119, spec.tips[0], DIM, 5.2, '600').setWordWrapWidth(128); c.add(this.tip);
    this.lab = T(s, W / 2, 156, '', DIM, 5, '600').setOrigin(0.5, 0); c.add(this.lab);
    this.cred = T(s, W / 2, H - 10, spec.credit, '#5d6c8a', 4.2, '600').setOrigin(0.5).setWordWrapWidth(W - 40).setAlign('center'); c.add(this.cred);
    this.mg = s.add.graphics(); this.g = s.add.graphics(); c.add([this.mg, this.g]);
    // what the map's marks are, beside it (each mark drawn in step)
    spec.key.forEach(([label], i) => c.add(T(s, 178, 86 + 7 * i, label, DIM, 4.6, '600').setOrigin(0, 0.5)));
    this.stage(0); s.events.on('update', this.tick); s.events.once('shutdown', () => s.events.off('update', this.tick));
  }
  /** The credit for the level's data, once it has come. */
  credit(s: string) {
    // a credit of more than one line sits on the bottom edge, and the stage's name and the bar move up over it
    const lines = this.cred.setText(s).getWrappedText(s).length, up = Math.max(0, lines - 1) * 5.2;
    if (lines > 1) this.cred.setOrigin(0.5, 1).setY(H - 3);
    this.lab.setY(156 - up); this.barY = 165 - up;
  }
  /** On to stage i (spec.stages). */
  stage(i: number) { this.st = i; this.stT = 0; this.lab.setText(this.spec.stages[i][0] + '…'); }
  /** Two frames, so what the card now says is on the screen before work that holds the page up starts. */
  shown() { return new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))); }
  /** The level's map: `full`, or the part of it `src` names (x, y, w, h in its pixels), goes on the card, with its marks and lines, and the scan line starts across it. */
  map(full: CanvasImageSource & { width: number; height: number }, pins: Pin[], routes: Route[] = [], src?: [number, number, number, number]) {
    const [sx, sy, sw, sh] = src || [0, 0, full.width, full.height], sc = BIG / Math.max(sw, sh), w = sw * sc, h = sh * sc;
    const x = 26 + (BIG - w) / 2, y = 32 + (BIG - h) / 2, key = 'load_card_map';
    const cv = document.createElement('canvas'); cv.width = Math.round(w * D); cv.height = Math.round(h * D);
    const g = cv.getContext('2d')!; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(full, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    if (this.s.textures.exists(key)) this.s.textures.remove(key); this.s.textures.addCanvas(key, cv);
    this.img?.destroy(); this.img = this.s.add.image(x, y, key).setOrigin(0).setDisplaySize(w, h); this.c.addAt(this.img, 1);
    this.box = [x, y, w, h]; this.mapT = 0; this.pins = pins; this.routes = routes;
  }
  /** The level has started under it: the card fades off and is gone. */
  done() {
    if (this.gone) return; this.gone = true; this.st = this.spec.stages.length - 1; this.bar = 1;
    this.s.tweens.add({ targets: this.c, alpha: 0, duration: FADE, ease: 'Sine.easeIn', onComplete: () => { this.s.events.off('update', this.tick); this.c.destroy(); } });
  }
  private step(dt: number) {
    if (!this.c.scene) return; // the fade can end in this same update: the card is destroyed, but Phaser still calls this once more, and a tip changed then would stop the game
    this.t += dt; this.stT += dt;
    // the bar: up to where the last stage ended at once, then creeping on toward where this one ends, never quite there until it does
    const S = this.spec.stages, a = this.st ? S[this.st - 1][1] : 0, b = S[this.st][1], want = a + (b - a) * (1 - Math.exp(-this.stT / 1.6));
    this.bar = Math.max(this.bar, this.gone ? 1 : want);
    // the tips, one every few seconds, each fading in
    if ((this.tipT += dt) > 5.5) { this.tipT = 0; this.tipI = (this.tipI + 1) % this.spec.tips.length; this.tip.setText(this.spec.tips[this.tipI]); }
    this.tip.setAlpha(ease(this.tipT / 0.4) * (1 - ease((this.tipT - 5.1) / 0.4)));
    const g = this.g.clear(), mg = this.mg.clear();
    const bx = W / 2 - 70, by = this.barY, bw = 140;
    g.fillStyle(0xffffff, 0.12).fillRect(bx, by, bw, 1.6).fillStyle(0xffcf6b, 1).fillRect(bx, by, bw * this.bar, 1.6);
    this.spec.key.forEach(([, draw], i) => draw(g, 173, 86 + 7 * i));
    if (!this.img) { // until the map is ready: its frame, and a light going round it
      const [x, y, w, h] = [26, 32, BIG, BIG], k = (this.t * 0.6) % 1, per = 2 * (w + h), d = k * per;
      mg.lineStyle(0.5, 0xffffff, 0.14).strokeRect(x, y, w, h);
      const pt = (d: number): [number, number] => { d = ((d % per) + per) % per; return d < w ? [x + d, y] : d < w + h ? [x + w, y + d - w] : d < 2 * w + h ? [x + w - (d - w - h), y + h] : [x, y + h - (d - 2 * w - h)]; };
      for (let i = 0; i < 12; i++) { const [px, py] = pt(d - i * 2.5); mg.fillStyle(0xffcf6b, 0.8 * (1 - i / 12)).fillRect(px - 0.5, py - 0.5, 1, 1); }
      return;
    }
    // the scan line comes down the map, and what it passes comes up behind it
    this.mapT += dt * (this.gone ? 3 : 1); const [x, y, w, h] = this.box, k = ease(this.mapT / SCAN), ly = y + h * k;
    this.img.setCrop(0, 0, this.img.width, this.img.height * k);
    mg.lineStyle(0.6, 0xffffff, 0.5).strokeRect(x, y, w, h);
    for (const r of this.routes) {   // each line as far as the scan line, cut where it crosses it
      mg.lineStyle(r.w, r.col, r.a ?? 1);
      for (let i = 0; i + 1 < r.pts.length; i++) {
        let [ax, ay] = [x + r.pts[i][0] * w, y + r.pts[i][1] * h], [bx2, by2] = [x + r.pts[i + 1][0] * w, y + r.pts[i + 1][1] * h];
        if (ay > ly && by2 > ly) continue;
        if (ay > ly) { const f = (ly - by2) / (ay - by2); [ax, ay] = [bx2 + (ax - bx2) * f, ly]; } else if (by2 > ly) { const f = (ly - ay) / (by2 - ay); [bx2, by2] = [ax + (bx2 - ax) * f, ly]; }
        mg.lineBetween(ax, ay, bx2, by2);
      }
    }
    if (k < 1) { mg.fillStyle(0xffcf6b, 0.16).fillRect(x, ly - 6, w, 6); mg.lineStyle(0.6, 0xffcf6b, 0.95).lineBetween(x, ly, x + w, ly); }
    for (const p of this.pins) {
      const px = x + p.u * w, py = y + p.v * h, age = ((ly - py) / h) * SCAN; if (age < 0) continue;
      p.draw(mg, px, py, 1 + 0.6 * Math.max(0, 1 - age / 0.25) * Math.sin(Math.min(age / 0.25, 1) * Math.PI));
    }
  }
}

