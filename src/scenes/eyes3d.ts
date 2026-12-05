import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import type { EyesModel } from '../eyes/model';

const SUN: V3 = norm([-0.62, 0.64, -0.45]);   // about four in the afternoon in summer: high in the north-west
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** A camera's axes (right, up, forward) looking along `f`, level with the horizon: robust however steeply it looks. */
function basis(f: V3, roll = 0): number[] {
  let r = cross(f, [0, 1, 0]); const l = Math.hypot(r[0], r[1], r[2]); r = l > 1e-4 ? [r[0] / l, r[1] / l, r[2] / l] : [1, 0, 0];
  let u = cross(r, f); const c = Math.cos(roll), s = Math.sin(roll);
  [r, u] = [[r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s], [u[0] * c - r[0] * s, u[1] * c - r[1] * s, u[2] * c - r[2] * s]];
  return [...r, ...u, ...f];
}

/**
 * Eyes over the hill drawn by the 3D renderer, for XG graphics (gfx3d/eyes.ts): the land of src/eyes/land.ts with the
 * fire, its smoke and the crew as the rules have them this frame, under Phaser's clear canvas, which keeps the HUD.
 *
 * On the hill the camera is Peter's eyes, looking across the valley at the fire, the tube in his hands at the bottom right,
 * leant as the player leans it. At the launch it follows the rocket up its trail; the picture whites out as the parachute
 * opens, and from then on it is the camera under the parachute, exactly the rules' camera (model.ts `cam()`, handed over
 * as its axes since it looks straight down), so the brackets on the HUD hold what a picture takes in. On landing it goes dark.
 */
export class Eyes3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bg0: any; f?: Frame; t = 0; flash = 0; was = '';
  smoke = new Float32Array(32); look: V3 = [0, 0, -1]; private grabFn?: (c: HTMLCanvasElement) => void;
  /** Builds the program and hands it the land: throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(public sc: Phaser.Scene, public m: EyesModel) {
    this.eng = getEngine(); this.eng.eyes();
    const L = m.land, n = L.n, land = new Float32Array(n * n * 4), road = new Float32Array(n * n);
    for (let k = 0; k < n * n; k++) { land[k * 4] = L.hgt[k]; land[k * 4 + 1] = L.dist[k * 4]; land[k * 4 + 2] = L.dist[k * 4 + 1]; land[k * 4 + 3] = L.dist[k * 4 + 2]; road[k] = L.dist[k * 4 + 3]; }
    this.eng.setEyes({ n, land, cover: L.cover, road, box: [-L.half - L.cell / 2, -L.half - L.cell / 2, n * L.cell], hmax: L.hmax + 20, top: Math.max(L.hmax + 20, 1150) });
    // looking across the valley at the fire from the hilltop
    // (a little to the right of it and down, so the fire sits left of the phone, below the far hills)
    const [lx, lz] = m.sc.launch, a = Math.atan2(m.sc.fire.c[1] - lz, m.sc.fire.c[0] - lx) + 0.2;
    this.look = norm([Math.cos(a), -0.17, Math.sin(a)]);
  }
  /** The scene has made everything: lay the canvas under Phaser's. */
  ready() {
    const sc = this.sc;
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
  }
  fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr));
    this.eng.resize(Math.max(320, r.width * dpr * k), Math.max(180, r.height * dpr * k));
  }
  /** The scene's clock and the shutter's flash, each step. */
  set(t: number, flash: number) { this.t = t; this.flash = flash; }
  /** The next picture, as soon as it is drawn (for the phone's thumbnail). */
  grab(fn: (c: HTMLCanvasElement) => void) { this.grabFn = fn; }
  present() {
    if (this.off) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the level: the picture stands still under it
    const m = this.m;
    if (m.phase === 'down' && m.landedAt > 0.6) return; // dark
    this.f = this.frame(); this.eng.setEyesFire(m.fireR); this.eng.render(this.f); this.frames++;
    if (this.grabFn) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grabFn; this.grabFn = undefined; g(c); }
  }
  frame(): Frame {
    const m = this.m, sc = m.sc, ph = m.phase, t = this.t, L = m.land;
    const src = m.smokeSources(); this.smoke.set(src);
    const [lx, lz] = sc.launch, gy = L.h(lx, lz), eye: V3 = [lx - this.look[0] * 0.3, gy + 1.65 + 0.012 * Math.sin(t * 1.3), lz - this.look[2] * 0.3];
    const lean: V3 = norm([m.lean[0], 1, m.lean[1]]);
    let cam: V3 = eye, camM: number[], fov = 50, exposure = 0.3, flash = this.flash * 0.6;
    let tube: [number, number, number, number] = [0, -1e4, 0, 0], tubeD: [number, number, number, number] = [...lean, 0] as any, rocket: [number, number, number, number] = [0, -1e4, 0, 0], trail: [number, number, number, number] = [0, 0, 0, -1];
    const mode = ph === 'aim' || ph === 'climb' ? 0 : 1, key = mode ? 'fly' : 'hill';
    if (key !== this.was) { this.eng.cut(); this.was = key; }
    if (mode === 0) {
      // Peter's eyes, the tube held in front at the bottom right
      const ct = ph === 'climb' ? m.tl : -1, B = basis(this.look), r: V3 = [B[0], B[1], B[2]], u: V3 = [B[3], B[4], B[5]];
      const base = add(add(add(eye, r, 0.16), u, -0.34), this.look, 0.44);
      tube = [...base, 1] as any; tubeD = [...lean, ct >= 0 ? clamp(1 - ct / 0.3, 0, 1) : 0] as any;
      let f = this.look;
      if (ct >= 0) {
        const tip = add(base, lean, 0.32), rp = m.pos as V3; rocket = [rp[0], rp[1], rp[2], ct < 1.6 ? 1 : clamp(1 - (ct - 1.6) * 2, 0, 1)]; trail = [...tip, ct] as any;
        const want = norm([rp[0] - eye[0], rp[1] - eye[1], rp[2] - eye[2]]), k = clamp((ct - 0.15) / 0.7, 0, 1), e = k * k * (3 - 2 * k);
        f = norm([this.look[0] * (1 - e) + want[0] * e, this.look[1] * (1 - e) + Math.min(want[1], 0.985) * e, this.look[2] * (1 - e) + want[2] * e]);
        fov = 50 - 14 * e;
        flash = Math.max(flash, clamp((ct - (sc.climbTime - 0.45)) / 0.4, 0, 1) * 1.6);   // the picture whites out as the parachute opens
      }
      camM = basis(f, 0.004 * Math.sin(t * 0.9));
    } else {
      const c = m.cam(); cam = c.p; camM = [...c.r, ...c.u, ...c.f]; fov = sc.fov;
      flash = Math.max(flash, clamp(1.4 - (m.tl - sc.climbTime) * 2.5, 0, 1.4));               // and comes back
      if (ph === 'down') exposure *= clamp(1 - m.landedAt * 2, 0, 1);
    }
    const ca = m.crewAt(), hd = (() => { if (!m.wayOut) return 0.5; const r = sc.routes.find((q) => q.id === m.wayOut!.id)!, a = r.path[0], b = r.path[1]; return Math.atan2(b[1] - a[1], b[0] - a[0]); })();
    const fwd: V3 = [camM[6], camM[7], camM[8]];
    return {
      time: t, cam, look: add(cam, fwd), fov, roll: 0, shake: 0, alt: 0, travel: [0, 0], drop: 0, speed: [0, 0],
      sun: SUN, body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure, flash, camM,
      grade: [0.4, 1.04, 1, 0.4], tone: [[0.92, 0.95, 1.06, 0.01], [1.06, 1.0, 0.9, 0.35]], lens: [0.12, mode ? 800 : 600, 0, 0],
      eyes: {
        fire: [m.fireC[0], m.fireC[1], t, 0], smoke: this.smoke, wind: [m.smokeDir[0], m.smokeDir[1], m.windSpeed(300, Math.max(0, m.tl)), 1],
        tube, tubeD, rocket, trail, crew: [ca[0], ca[1], -hd, !m.wayOut || m.crewGo < 2 ? 1 : 0], k: [mode, 1, 0, 0],
      },
    };
  }
  /** For checking by hand: the 3D picture with the scene's own drawn over it, as a JPEG data URL. */
  shot(): Promise<string> {
    return new Promise((done) => {
      this.grabFn = (c) => (this.sc.game.renderer as any).snapshot((img: HTMLImageElement) => { const g = c.getContext('2d')!; g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.9)); });
    });
  }
}
