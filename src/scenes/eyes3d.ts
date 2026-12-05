import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import type { EyesModel } from '../eyes/model';

const SUN: V3 = norm([-0.62, 0.64, -0.45]);   // about four in the afternoon in summer: high in the north-west
const clamp = (x: number, a: number, b: number) => (x < a ? a : x > b ? b : x);
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** A camera's axes (right, up, forward) looking along `f`, level with the horizon, rolled by `roll`. */
function basis(f: V3, roll = 0): number[] {
  let r = cross(f, [0, 1, 0]); const l = Math.hypot(r[0], r[1], r[2]); r = l > 1e-4 ? [r[0] / l, r[1] / l, r[2] / l] : [1, 0, 0];
  let u = cross(r, f); const c = Math.cos(roll), s = Math.sin(roll);
  [r, u] = [[r[0] * c + u[0] * s, r[1] * c + u[1] * s, r[2] * c + u[2] * s], [u[0] * c - r[0] * s, u[1] * c - r[1] * s, u[2] * c - r[2] * s]];
  return [...r, ...u, ...f];
}
/** Signed distance to a polyline on a grid (the side of its nearest segment), so the GPU's interpolation keeps no crease at the line. */
function signedDist(n: number, half: number, cell: number, line: number[][], out: Float32Array, stride: number, off: number) {
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -half + i * cell, z = -half + j * cell; let best = 1e9, sgn = 1;
    for (let s = 0; s + 1 < line.length; s++) {
      const [ax, az] = line[s], [bx, bz] = line[s + 1], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      const ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
      if (d < best) { best = d; sgn = dx * (z - az) - dz * (x - ax) >= 0 ? 1 : -1; }
    }
    out[(j * n + i) * stride + off] = Math.sqrt(best) * sgn;
  }
}

/**
 * Eyes over the hill drawn by the 3D renderer, for XG graphics (gfx3d/eyes.ts): the land of src/eyes/land.ts with the
 * fire, its smoke and the crew as the rules have them this frame, under Phaser's clear canvas, which keeps the HUD.
 *
 * On the hill the camera is Peter's eyes, looking across the valley at the fire, the tube in his left hand at the bottom
 * left, leant as the player leans it, a fence in front for scale. At the launch it follows the rocket's point of light up
 * (the land stays in the frame); the parachute's opening is a short flash, and from then on it is the camera under the
 * parachute, exactly the rules' camera (model.ts `cam()`, handed over as its axes since it looks straight down), so the
 * brackets on the HUD hold what a picture takes in; the spent rocket falls away below for two seconds. On landing it
 * holds a moment in the grass, then cuts to black.
 */
export class Eyes3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; bg0: any; f?: Frame; t = 0; flash = 0; was = ''; spent0?: V3;
  smoke = new Float32Array(32); look: V3 = [0, 0, -1]; fence: [number, number, number, number] = [0, 0, 0, 0]; private grabFn?: (c: HTMLCanvasElement) => void;
  /** Builds the program and hands it the land: throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(public sc: Phaser.Scene, public m: EyesModel) {
    this.eng = getEngine(); this.eng.eyes();
    const L = m.land, n = L.n, land = new Float32Array(n * n * 4), road = new Float32Array(n * n), sp = m.sc.land;
    for (let k = 0; k < n * n; k++) land[k * 4] = L.hgt[k];
    // the track, the stream, the firebreak and the road as signed distances (the rules keep their own, unsigned)
    signedDist(n, L.half, L.cell, sp.track, land, 4, 1); signedDist(n, L.half, L.cell, sp.stream, land, 4, 2); signedDist(n, L.half, L.cell, sp.firebreak, land, 4, 3); signedDist(n, L.half, L.cell, sp.road, road, 1, 0);
    this.eng.setEyes({ n, land, cover: L.cover, road, box: [-L.half - L.cell / 2, -L.half - L.cell / 2, n * L.cell], hmax: L.hmax + 20, top: Math.max(L.hmax + 20, 1150) });
    // looking across the valley at the fire from the hill's brow: a little right of it and only just down, so the fire's
    // head and its smoke sit on the left third against the sky
    const [lx, lz] = m.sc.launch, a = Math.atan2(m.sc.fire.c[1] - lz, m.sc.fire.c[0] - lx) + 0.2;
    this.look = norm([Math.cos(a), -0.08, Math.sin(a)]);
    // a fence across the slope 9 m in front, running square to the view
    const fx = lx + Math.cos(a) * 9, fz = lz + Math.sin(a) * 9; this.fence = [fx, fz, -Math.sin(a), Math.cos(a)];
  }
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
  /** The scene's clock and the shutter's flash, each step. */
  set(t: number, flash: number) { this.t = t; this.flash = flash; }
  /** The next picture, as soon as it is drawn (for the phone's thumbnail). */
  grab(fn: (c: HTMLCanvasElement) => void) { this.grabFn = fn; }
  present() {
    if (this.off) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the level: the picture stands still under it
    const m = this.m, cut = m.phase === 'down' && m.landedAt > 0.2;
    this.eng.canvas.style.visibility = cut ? 'hidden' : 'visible';   // landed: a hard cut to black
    if (cut) return;
    this.f = this.frame(); this.eng.setEyesFire(m.fireR); this.eng.render(this.f); this.frames++;
    if (this.grabFn) { const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; c.getContext('2d')!.drawImage(this.eng.canvas, 0, 0); const g = this.grabFn; this.grabFn = undefined; g(c); }
  }
  /** The box the drawn smoke can be in: each source's plume from 60 m upwind to 1800 m downwind, as wide and high as it spreads. */
  plume(src: number[], hill = false): [number[], number[]] {
    const w = this.m.smokeDir, v = [-w[1], w[0]], lo = [1e9, 1e9, 1e9, 0], hi = [-1e9, -1e9, -1e9, 0];
    for (let k = 0; k < 8; k++) {
      const x = src[k * 4], y = src[k * 4 + 1], z = src[k * 4 + 2]; if (src[k * 4 + 3] < 0.01) continue;
      for (const [d, s] of hill ? [[-60, 60], [-60, -60], [700, 260], [700, -260]] : [[-60, 40], [-60, -40], [1800, 544], [1800, -544]]) {   // from the hill: the columns only, so the march is fine enough to draw them
        const px = x + w[0] * d + v[0] * s, pz = z + w[1] * d + v[1] * s;
        lo[0] = Math.min(lo[0], px); hi[0] = Math.max(hi[0], px); lo[2] = Math.min(lo[2], pz); hi[2] = Math.max(hi[2], pz);
      }
      lo[1] = Math.min(lo[1], y - 20); hi[1] = Math.max(hi[1], y + 161 + 2 * 462);
    }
    if (lo[0] > hi[0]) return [[0, -1e4, 0, 0], [0, -1e4, 0, 0]];
    return [lo, hi];
  }
  /** The box round the burning ground that the wisps off the edge can be in: half-width round the fire's centre, lowest and highest y. */
  fireBox(): [number, number, number, number] {
    const m = this.m, L = m.land, c = m.fireC; let r = 0, lo = L.h(c[0], c[1]), hi = lo;
    for (let i = 0; i < 24; i++) { const th = (i / 24) * Math.PI * 2, R = m.fireAt(th); r = Math.max(r, R);
      for (const f of [0.5, 1]) { const h = L.h(c[0] + Math.cos(th) * R * f, c[1] + Math.sin(th) * R * f); lo = Math.min(lo, h); hi = Math.max(hi, h); } }
    return [r + 60, lo - 5, hi + 95, 0];
  }
  frame(): Frame {
    const m = this.m, sc = m.sc, ph = m.phase, t = this.t, L = m.land;
    const src = m.smokeSources(); this.smoke.set(src);
    const [lx, lz] = sc.launch, gy = L.h(lx, lz), eye: V3 = [lx - this.look[0] * 0.3, gy + 1.65 + 0.012 * Math.sin(t * 1.3), lz - this.look[2] * 0.3];
    const lean: V3 = norm([m.lean[0], 1, m.lean[1]]);
    let cam: V3 = eye, camM: number[], fov = 50, exposure = 0.3, flash = this.flash * 0.6, grass = 0;
    let tube: [number, number, number, number] = [0, -1e4, 0, 0], tubeD: [number, number, number, number] = [...lean, 0] as any, rocket: [number, number, number, number] = [0, -1e4, 0, 0], trail: [number, number, number, number] = [0, 0, 0, -1];
    let chute: [number, number, number, number] = [0, 0, 0, 0], spent: [number, number, number, number] = [0, 0, 0, 0];
    const mode = ph === 'aim' || ph === 'climb' ? 0 : 1, key = ph === 'down' ? 'down' : mode ? 'fly' : 'hill';   // a cut into the grass too
    if (key !== this.was) { this.eng.cut(); this.was = key; if (key === 'fly') this.spent0 = m.cam().p.slice() as V3; }
    if (mode === 0) {
      // Peter's eyes, the tube held in his left hand, clear of the phone
      const ct = ph === 'climb' ? m.tl : -1, B = basis(this.look), r: V3 = [B[0], B[1], B[2]], u: V3 = [B[3], B[4], B[5]];
      const base = add(add(add(eye, r, -0.24), u, -0.4), this.look, 0.42);   // low in the corner, so the fire stays clear
      tube = [...base, 1] as any; tubeD = [...lean, ct >= 0 ? clamp(1 - ct / 0.3, 0, 1) : 0] as any;
      let f = this.look, roll = 0.004 * Math.sin(t * 0.9);
      if (ct >= 0) {
        const tip = add(base, lean, 0.32), rp = m.pos as V3; rocket = [rp[0], rp[1], rp[2], ct < 1.6 ? 1 : clamp(1 - (ct - 1.6) * 2, 0, 1)]; trail = [...tip, ct] as any;
        const want = norm([rp[0] - eye[0], rp[1] - eye[1], rp[2] - eye[2]]), k = clamp((ct - 0.15) / 0.7, 0, 1), e = k * k * (3 - 2 * k);
        f = norm([this.look[0] * (1 - e) + want[0] * e, this.look[1] * (1 - e) + want[1] * e, this.look[2] * (1 - e) + want[2] * e]);
        if (f[1] > 0.30) { const k2 = Math.sqrt(1 - 0.30 * 0.30) / Math.hypot(f[0], f[2]); f = [f[0] * k2, 0.30, f[2] * k2]; }   // tilted up after it, but the horizon and the smoke stay in the frame
        fov = 50 + 14 * e;
        if (ct < 0.3) { const s = 0.004 * (1 - ct / 0.3); roll += s * Math.sin(t * 90); f = norm([f[0] + s * Math.sin(t * 71), f[1] + s * Math.sin(t * 83), f[2]]); }   // the kick of the launch
        flash = Math.max(flash, ct > sc.climbTime - 0.25 ? 0.6 * clamp((ct - sc.climbTime + 0.25) / 0.1, 0, 1) : 0);              // the parachute opens: a short flash
      }
      camM = basis(f, roll);
    } else {
      const c = m.cam(); cam = c.p; camM = [...c.r, ...c.u, ...c.f]; fov = sc.fov;
      const since = m.tl - sc.climbTime; flash = Math.max(flash, since < 0.15 ? 0.6 * (1 - since / 0.15) : 0);
      chute = [c.p[0], c.p[1] + 3, c.p[2], 1];
      if (since < 2 && this.spent0) { const s0 = this.spent0; spent = [s0[0] + 4 + since * 1.5, s0[1] - 4 - 4.9 * since * since - 3 * since, s0[2] + 2, 1]; }   // the spent rocket falling away
      if (ph === 'down') {                                                                                                   // in the grass for a moment
        const k = clamp(m.landedAt / 0.2, 0, 1); grass = k;
        const B = basis([c.f[0] * 0.3 + 0.5, 0.3, c.f[2] * 0.3 + 0.8], 0.25 * k); camM = B;   // tipped back in the grass: blades against the sky
        cam = [c.p[0], L.h(c.p[0], c.p[2]) + 0.25, c.p[2]];
      }
    }
    const ca = m.crewAt(), hd = (() => { if (!m.wayOut) return 0.5; const r = sc.routes.find((q) => q.id === m.wayOut!.id)!, a = r.path[0], b = r.path[1]; return Math.atan2(b[1] - a[1], b[0] - a[0]); })();
    const fwd: V3 = [camM[6], camM[7], camM[8]];
    return {
      time: t, cam, look: add(cam, fwd), fov, roll: 0, shake: 0, alt: 0, travel: [0, 0], drop: 0, speed: [0, 0],
      sun: SUN, body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure, flash, camM,
      grade: [0.4, 1.06, 1.04, 0.15], tone: [[0.92, 0.95, 1.06, 0.01], [1.06, 1.0, 0.9, 0.35]], lens: [0.12, mode ? 800 : 600, 0, mode],
      eyes: {
        fire: [m.fireC[0], m.fireC[1], t, 0], smoke: this.smoke, wind: [m.smokeDir[0], m.smokeDir[1], m.windSpeed(300, Math.max(0, m.tl)), 1],
        tube, tubeD, rocket, trail, crew: [ca[0], ca[1], -hd, !m.wayOut || m.crewGo < 2 ? 1 : 0], k: [mode, 1, grass, mode ? Math.max(0, m.agl()) : 2],
        plume: this.plume(src, !mode), chute, spent, fence: mode ? [0, 0, 0, 0] : this.fence, fireB: this.fireBox(),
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
