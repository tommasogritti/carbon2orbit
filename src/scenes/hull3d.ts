import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import { CUT } from '../hull/view2d';
import { GAIN_STEPS, gainStep } from '../hull/model';
import type { ResonanceScene } from './Resonance';

const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
/** Act one's view: parallel rays, a little from the right and above, so the frames show their sides and the sole its top. */
const RD: V3 = norm([0.1, -0.16, -1]);
/** The depth in the hull (m, the far side negative) that lines up exactly with the 2D cut-away and so with the HUD: about the middle of the half-hull. */
const ZM = -1.3;
/** Act two's camera: square on to the plate, which stands where the 2D bench draws it (view2d `PLATE`). */
const BENCH_CAM: V3 = [-0.0125, 1.125, 2.6];
/** Act two's field of view (degrees, vertical). */
const BENCH_FOV = 30;
/** Act two while laying up: looking down 55° on the stack flat on the seismic block, so each ply's direction reads; the
 *  point looked at sits a little left of and in front of the stack, so the stack clears the HUD's layup box and spectrum. */
const LAY_DOWN = (55 * Math.PI) / 180, LAY_AT: V3 = [-0.14, 1.0, 0.1], LAY_DIST = 1.25;
const LAY_F: V3 = [0, -Math.sin(LAY_DOWN), -Math.cos(LAY_DOWN)];
const LAY_CAM: V3 = [LAY_AT[0] - LAY_F[0] * LAY_DIST, LAY_AT[1] - LAY_F[1] * LAY_DIST, LAY_AT[2] - LAY_F[2] * LAY_DIST];
const LAY_M = [1, 0, 0, 0, Math.cos(LAY_DOWN), -Math.sin(LAY_DOWN), ...LAY_F];
/** The rocket casing on the back bench (gfx3d/hull.ts benchMap), the egg: its middle, metres. */
const CASING: V3 = [1.0, 1.25, -1.2];

/**
 * Quiet the hull drawn by the 3D renderer, for XG graphics (gfx3d/hull.ts), under Phaser's clear canvas, which keeps the HUD,
 * the panels' outlines, the accelerometer's marker and cable, and Peter.
 *
 * Act one is the cut-away of src/hull/view2d.ts in three dimensions: the same metres (`CUT`) on the screen, by an oblique
 * parallel view whose plane z = ZM lands exactly where the 2D picture does, so every box of the HUD sits on its panel.
 * The rules hand over how hard each panel rings now, what is fitted to it, the mounts and the engine's speed. The turn
 * is a drawing laid over the canvas (the scene's), so nothing is drawn meanwhile. Act two is the bench, in perspective.
 */
export class Hull3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bg0: any; dimmed = 0; mode = -1; t = 0; lay = false; private view = -1;
  private sc: ResonanceScene; private rect = new Float32Array(24); private ring = new Float32Array(24); private grabFn?: (c: HTMLCanvasElement) => void;
  private s: Partial<Pick<NonNullable<Frame['hull']>, 'k' | 'sens' | 'fix' | 'plate' | 'patch'>> = {};
  /** Builds the program: throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(sc: Phaser.Scene) { this.sc = sc as ResonanceScene; this.eng = getEngine(); this.eng.hull(); }
  /** The scene has made everything: lay the canvas under Phaser's. */
  ready() {
    const sc = this.sc;
    const box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;overflow:hidden;background:#000';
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
  }
  fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr));
    this.eng.resize(Math.max(320, r.width * dpr * k), Math.max(180, r.height * dpr * k));
  }
  /** 1 while the turn's drawing covers the picture: nothing is drawn under it. */
  dim(k: number) { this.dimmed = k; }
  /** The rules' state this step, as the shader wants it. */
  set(sc: ResonanceScene) {
    this.t = sc.t; this.lay = sc.act === 'bench' && sc.stage === 'layup';
    const sp = sc.p.hull, fx = sc.hm.fix;
    sp.panels.forEach((pn, i) => {
      if (i >= 6) return; const [X, Y, w, h] = pn.at;
      this.rect.set([X, Y, w, h], i * 4);
      this.ring.set([sc.act === 'hull' ? sc.ring(i) : 0, fx.stiff[i], fx.tile[i], i === sc.sensor ? 1 : 0], i * 4);
    });
    const [cx, cy] = sc.sensAt, run = sc.act === 'hull' ? clamp(sc.rpm / sp.rpm[1], 0, 1) : 0;
    const shake = run * (fx.mount ? 0.25 : 0.7);
    const pm = sc.pm, B = sc.p.bench, loop = sc.stage === 'loop', L = loop ? pm.level() : 0;
    this.s = {
      k: [sc.act === 'bench' ? 1 : 0, 0, run, shake],
      sens: [(cx - CUT.x0) / CUT.k, (CUT.y0 - cy) / CUT.k, 0, sc.act === 'hull' ? 1 : 0],
      fix: [fx.mount, fx.gen, sc.act === 'bench' && sc.stage === 'layup' ? 1 : 0, sc.act === 'hull' ? 1 : 0],
      plate: [-((pm.plies[0] ?? 0) * Math.PI) / 180, loop ? clamp(((L === Infinity ? 90 : L) - (B.target - 12)) / 24, 0, 1) : 0.15, sc.squealT >= 0 ? clamp(sc.squealT / 1.2, 0, 1) : 0, pm.plies.length],
      patch: [B.patch[0], B.patch[1], pm.loop.on && loop ? 1 : 0, gainStep(B.gainMax, pm.loop.gain) / GAIN_STEPS],
    };
  }
  present() {
    if (this.off) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the level: the picture stands still under it
    if (this.dimmed && this.frames > 0) return;
    const f = this.frame(); if (!f) return;
    this.eng.render(f); this.frames++;
    if (this.grabFn) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grabFn; this.grabFn = undefined; g(c); }
  }
  frame(): Frame | undefined {
    const s = this.s; if (!s.k) return undefined;
    const mode = s.k[0], view = mode + (mode && this.lay ? 1 : 0); if (mode !== this.mode || view !== this.view) { this.eng.cut(); this.mode = mode; this.view = view; }   // a cut at the cure, under the oven's glow
    let cam: V3, camM: number[], fov: number;
    if (mode === 0) {
      const f = RD, r = norm([-f[2], 0, f[0]]), u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      cam = [0, 0, 0]; camM = [...r, ...u, ...f]; fov = 40;
    } else if (this.lay) { cam = LAY_CAM; camM = LAY_M; fov = BENCH_FOV; }
    else { cam = BENCH_CAM; camM = [1, 0, 0, 0, 1, 0, 0, 0, -1]; fov = BENCH_FOV; }
    const half = 90 / CUT.k;
    return {
      time: this.t, cam, look: [cam[0] + camM[6], cam[1] + camM[7], cam[2] + camM[8]], fov, roll: 0, shake: 0, alt: 0, travel: [0, 0], drop: 0, speed: [0, 0],
      sun: [0, 1, 0], body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure: mode ? 0.9 : 0.85, flash: 0, camM,
      grade: [0.36, 1.04, 1.0, 0.3], tone: [[0.94, 0.97, 1.06, 0.01], [1.05, 1.0, 0.92, 0.3]], lens: [0, 0, 0, 1],
      hull: {
        k: s.k, c: [(160 - CUT.x0) / CUT.k, (CUT.y0 - 90) / CUT.k, half, ZM], rect: this.rect, ring: this.ring,
        sens: s.sens!, fix: s.fix!, plate: s.plate!, patch: s.patch!,
      },
    };
  }
  /** Where the rocket casing is on the screen in act two (units), for the scene's hit test, through whichever bench camera is in use
   *  (off the screen while laying up, when the camera looks down on the stack). */
  casing() {
    const tan = Math.tan((BENCH_FOV * Math.PI) / 360), cam = this.lay ? LAY_CAM : BENCH_CAM, M = this.lay ? LAY_M : [1, 0, 0, 0, 1, 0, 0, 0, -1];
    const d = [CASING[0] - cam[0], CASING[1] - cam[1], CASING[2] - cam[2]], z = d[0] * M[6] + d[1] * M[7] + d[2] * M[8];
    const px = (d[0] * M[0] + d[1] * M[1] + d[2] * M[2]) / z / tan, py = (d[0] * M[3] + d[1] * M[4] + d[2] * M[5]) / z / tan;
    return { x: 160 + px * 90, y: 90 - py * 90, r: 15 };   // it lies along x, some 30 units long
  }
  /** For checking by hand: the 3D picture with the scene's own drawn over it, as a JPEG data URL. */
  shot(): Promise<string> {
    return new Promise((done) => {
      this.grabFn = (c) => (this.sc.game.renderer as any).snapshot((img: HTMLImageElement) => { const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.9)); });
    });
  }
}
