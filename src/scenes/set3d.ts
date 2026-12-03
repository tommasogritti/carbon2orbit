import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { text, rr, OUT, UI } from '../art';
import { getEngine, Engine, Frame, V3 } from '../gfx3d/engine';

/**
 * A board on two posts (`board`, or kind 1), a panel on a wall or hanging (2), a screen (3, which glows: `glow`), or lettering
 * on whatever stands there (0): where its face's middle is (m), its half size, its words, or a `draw` of its own (canvas pixels).
 */
export interface Sign { at: V3; hw: number; hh: number; board?: boolean; kind?: number; glow?: number; tol?: number; a?: string; b?: string; bg?: string; fg?: string; sub?: string; draw?: (c: CanvasRenderingContext2D, w: number, h: number) => void }
/** A set's light and weather (platform3d.ts SETS, platformSets.ts INDOOR_SETS). */
export interface SetLight { sun: V3; wx: [number, number, number, number]; sky: [number, number, number, number]; travel: [number, number]; exposure: number; grade: [number, number, number, number]; tone: [number[], number[]]; ambient: number; key: number; keyI?: number; moon?: [number, number, number, number] }

/**
 * What every set drawn by the 3D renderer under a Phaser scene shares (Platform3D, Whiteboard3D): it builds the set's program,
 * draws its boards and lettering into the atlas the shader reads, lays the engine's canvas under Phaser's (which is left
 * clear), keeps it the size of Phaser's, draws a frame after each of Phaser's (`step()` says what), and gives a shot of the
 * two together for checking by hand (`window.__plat3d.shot()`).
 */
export abstract class Set3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bg0: any; f?: Frame;
  signA = new Float32Array(128); signB = new Float32Array(128); signUV = new Float32Array(128); signBox = new Float32Array(8); aw = 1; ah = 1;
  /** Builds the program: throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(public sc: Phaser.Scene, public set: number) { this.eng = getEngine(); this.eng.plat(set); }
  /** This frame's picture. */
  abstract step(): Frame;
  /** The boards and lettering in an atlas: every face at up to 96 texels to the metre (fewer for the widest, so each fits), in rows; what stands first, then lettering (the shader stops at the first lettering). */
  protected atlas(list: Sign[]) {
    const kind = (s: Sign) => s.kind ?? (s.board ? 1 : 0);
    const signs = [...list].sort((a, b) => (kind(b) > 0 ? 1 : 0) - (kind(a) > 0 ? 1 : 0)).slice(0, 32), W2 = 1024, at: [number, number][] = [], ppm: number[] = []; let x = 0, y = 0, row = 0;
    for (const s of signs) { const k = Math.min(96, 1000 / (2 * s.hw)), w = Math.ceil(s.hw * 2 * k) + 4, h = Math.ceil(s.hh * 2 * k) + 4; ppm.push(k); if (x + w > W2) { x = 0; y += row; row = 0; } at.push([x, y]); x += w; row = Math.max(row, h); }
    const c = document.createElement('canvas'); c.width = W2; c.height = Math.max(4, 2 ** Math.ceil(Math.log2(y + row + 1))); const g2 = c.getContext('2d')!;
    signs.forEach((s, i) => {
      const [ax, ay] = at[i], w = s.hw * 2 * ppm[i], h = s.hh * 2 * ppm[i];
      g2.save(); g2.translate(ax + 2, ay + 2);
      if (s.draw) { g2.beginPath(); g2.rect(0, 0, w, h); g2.clip(); s.draw(g2, w, h); }
      else if (s.bg) { rr(g2, 0, 0, w, h, h * 0.08, s.bg, OUT, h * 0.04); rr(g2, h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14, h * 0.05, undefined, 'rgba(255,255,255,.35)', h * 0.02); }
      // the words as large as the face allows, shrunk to fit its width
      const fit = (t: string, y: number, px: number, col: string, wt: number) => { g2.font = `${wt} ${px}px ${UI}`; text(g2, t, w / 2, y, px * Math.min(1, (w * (s.bg ? 0.88 : 0.97)) / Math.max(1, g2.measureText(t).width)), col, wt); };
      if (!s.draw && s.a) { if (s.b) { fit(s.a, h * 0.36, h * 0.34, s.fg || '#fff', 700); fit(s.b, h * 0.72, h * 0.25, s.sub || s.fg || '#fff', 600); }
        else fit(s.a, h * 0.53, h * (s.bg ? 0.62 : 0.78), s.fg || '#fff', 700); }
      g2.restore();
      this.signA.set([s.at[0], s.at[1], s.at[2], s.tol ?? 0.12], i * 4); this.signB.set([s.hw, s.hh, kind(s), s.glow ?? (kind(s) === 3 ? 0.35 : 0)], i * 4);
      this.signUV.set([(ax + 2) / c.width, (ay + 2) / c.height, (ax + 2 + w) / c.width, (ay + 2 + h) / c.height], i * 4);
    });
    // the box the boards on posts stand in, down to the ground
    const lo = [1e9, 0, 1e9], hi = [-1e9, 0.1, -1e9];
    for (const s of signs) if (kind(s) > 0) { lo[0] = Math.min(lo[0], s.at[0] - s.hw - 0.4); hi[0] = Math.max(hi[0], s.at[0] + s.hw + 0.4); hi[1] = Math.max(hi[1], s.at[1] + s.hh + 0.3); lo[1] = Math.min(lo[1], kind(s) === 1 ? 0 : s.at[1] - s.hh - 0.3); lo[2] = Math.min(lo[2], s.at[2] - 0.5); hi[2] = Math.max(hi[2], s.at[2] + 0.5); }
    if (hi[0] > lo[0]) this.signBox.set([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, 0, (hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2, 0]);
    else this.signBox.set([0, -1e5, 0, 0, 0, 0, 0, 0]);
    this.aw = c.width; this.ah = c.height;
    return c;
  }
  /** Lays the engine's canvas under Phaser's, leaves Phaser's clear, and draws after each of Phaser's frames until the scene shuts down. */
  protected mount() {
    const sc = this.sc;
    const box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;overflow:hidden;background:#05060c'; // under Phaser's canvas
    this.eng.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; box.appendChild(this.eng.canvas);
    document.getElementById('stage')!.appendChild(box); this.fit(); this.eng.cut(); this.eng.setPatch(null);
    const r = sc.game.renderer as any; this.bg0 = r.config?.backgroundColor; if (r.config) r.config.backgroundColor = new Phaser.Display.Color(0, 0, 0, 0);
    sc.game.canvas.style.background = 'transparent';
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
  private grab?: (c: HTMLCanvasElement) => void;
  present() {
    if (this.off) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the level: the picture stands still under it
    this.f = this.step(); this.eng.render(this.f); this.frames++;
    if (this.grab) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grab; this.grab = undefined; g(c); }
  }
  /** For checking by hand: the 3D picture with the scene's own drawn over it, as a JPEG data URL. */
  shot(): Promise<string> {
    return new Promise((done) => {
      this.grab = (c) => (this.sc.game.renderer as any).snapshot((img: HTMLImageElement) => { const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.9)); });
    });
  }
}
