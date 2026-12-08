import Phaser from 'phaser';
import { W, H, overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import { FO } from '../gfx3d/fitout';

/** Act one: the scene's x of the quay's edge and y of the water, which are the world's x = 0 and y = 0; how far back the camera stands. */
const QX = 120, WY = 136, DIST = 420;
/** Act two: the scene's x of the quay's edge and y of the gantry (the world's z = 0), the world's units to the scene's, the deck's height and the camera's over it. */
const QEDGE = 40, GZ = 70, K2 = 1.6, DECK2 = 11.5, UP = 900;
const SUN: V3 = norm([0.8, 0.52, 0.3]);

/**
 * Return On Investment's yard drawn by the 3D renderer, for XG graphics (gfx3d/fitout.ts), under Phaser's clear canvas.
 * The scene keeps the rules, the loads, the trolley, the hook and its cable, the marks, the wash and every word.
 *
 * Act one: a level camera to the south, looking north, so the plane through the barge's centre line (z = 0) is seen
 * exactly as the scene draws it: `project()` checks any point. Act two: the same world from straight above, the deck's
 * level seen exactly as the scene draws it, 1.6 of the world's units to each of the scene's.
 */
export class FitOut3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bg0: any; t = 0; last = -1;
  act = 0; barge: [number, number, number, number] = [98, 12.5, 0, 0]; trim = 0; name: [number, number, number, number] = [1, 0, 0, 0];
  private grabFn?: (c: HTMLCanvasElement) => void;
  /** Builds the program: throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(private sc: Phaser.Scene) { this.eng = getEngine(); this.eng.fitout(); }
  /** Act one's state: the deck's y on the screen, the trim (rad, as the scene turns the hull), and how strongly each name shows. */
  lift(bx: number, deckY: number, trim: number, was: number, name: number) { this.act = 0; this.barge = [bx - QX, WY - deckY, 0, 0]; this.trim = trim; this.name = [was, name, 0, 0]; }
  /** Act two's state: where the hull's middle is on the screen, and its heading. */
  trial(x: number, y: number, hd: number) { this.act = 1; this.barge = [(x - QEDGE) * K2, DECK2, (y - GZ) * K2, hd]; this.trim = 0; this.name = [0, 1, 0, 0]; }
  /** How much bigger than on the plane z = 0 a thing is seen `z` nearer the camera (act one). */
  scale(z: number) { return DIST / (DIST - z); }
  /** Where a point of the world is seen in act one, in the scene's units. */
  project(p: V3): [number, number] { const k = this.scale(p[2]); return [W / 2 + (p[0] - (W / 2 - QX)) * k, H / 2 - (p[1] - (WY - H / 2)) * k]; }
  /** The scene has made everything: hand the engine the atlas (the deck's paint, the names, the sign) and lay the canvas under Phaser's. */
  ready(atlas: HTMLCanvasElement) {
    const sc = this.sc; this.eng.setPlat(atlas);
    const box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;overflow:hidden;background:#05060c';
    this.eng.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; box.appendChild(this.eng.canvas);
    document.getElementById('stage')!.appendChild(box); this.fit(); this.eng.cut(); this.eng.setPatch(null);
    const r = sc.game.renderer as any; this.bg0 = r.config?.backgroundColor; if (r.config) r.config.backgroundColor = new Phaser.Display.Color(0, 0, 0, 0);
    sc.cameras.main.setBackgroundColor('rgba(0,0,0,0)'); sc.game.canvas.style.background = 'transparent';
    const draw = () => this.present();
    sc.game.events.on('postrender', draw);
    sc.events.once('shutdown', () => {
      sc.game.events.off('postrender', draw); box.remove(); this.off = true;
      if (r.config && this.bg0) r.config.backgroundColor = this.bg0; sc.game.canvas.style.background = '';
    });
    (window as any).__plat3d = this; // for checking it by hand: the engine's timings, shot()
  }
  fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr));
    this.eng.resize(Math.max(320, r.width * dpr * k), Math.max(180, r.height * dpr * k));
  }
  present() {
    if (this.off) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the level: the picture stands still under it
    this.eng.render(this.frame()); this.frames++;
    if (this.grabFn) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grabFn; this.grabFn = undefined; g(c); }
  }
  frame(): Frame {
    const now = this.sc.time.now, dt = this.last < 0 ? 1 / 60 : Phaser.Math.Clamp((now - this.last) / 1000, 0, 0.1); this.last = now; this.t += dt;
    const one = this.act === 0;
    const cam: V3 = one ? [W / 2 - QX, WY - H / 2, DIST] : [(W / 2 - QEDGE) * K2, DECK2 + UP, (H / 2 - GZ) * K2];
    const camM = one ? [1, 0, 0, 0, 1, 0, 0, 0, -1] : [1, 0, 0, 0, 0, -1, 0, -1, 0];
    const fov = (2 * Math.atan(one ? H / 2 / DIST : ((H / 2) * K2) / UP) * 180) / Math.PI;
    return {
      time: this.t, cam, look: [cam[0] + camM[6], cam[1] + camM[7], cam[2] + camM[8]], fov, roll: 0, shake: 0, alt: 0, travel: [0, 0], drop: 0, speed: [0, 0],
      sun: SUN, body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure: one ? 0.62 : 0.6, flash: 0, camM,
      grade: [0.3, 1.08, 1.0, 0.35], tone: [[0.95, 0.99, 1.06, 0.01], [1.05, 1.0, 0.93, 0.3]], lens: [0, 0, 0, 1], // a flat lens: the picture lies exactly under the scene's
      fitout: { k: [this.act, 0, this.trim, one ? (314 - QX) : (313 - QEDGE) * K2], barge: this.barge, name: this.name },
    };
  }
  /** For checking by hand: the 3D picture with the scene's own drawn over it, as a JPEG data URL. */
  shot(): Promise<string> {
    return new Promise((done) => {
      this.grabFn = (c) => (this.sc.game.renderer as any).snapshot((img: HTMLImageElement) => { const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.9)); });
    });
  }
}
export { FO };
