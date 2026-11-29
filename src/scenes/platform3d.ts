import Phaser from 'phaser';
import { H, overlayOpen } from '../core';
import { text, rr, OUT, UI } from '../art';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import type { PlatformScene } from './Platform';
import { INDOOR_SIGNS, INDOOR_SETS } from './platformSets';

/** Metres to the level's unit; the level's unit (from the top) where the water stands; the vertical field of view, degrees. */
const K = 0.08, SEA = 152, FOV = 28;
/** How far the camera stands back from the play, so the play's plane fills the picture exactly as Phaser's camera shows it. */
const BACK = (H / 2) * K / Math.tan((FOV * Math.PI) / 360);
/** A test position's cycle (Platform.ts `FIRE`): seconds of flame, then quiet, then the warning, to the period. */
const CYCLE = 3.6, BURN = 1.0;

/**
 * A board on two posts (`board`, or kind 1), a panel on a wall or hanging (2), a screen (3, which glows: `glow`), or lettering
 * on whatever stands there (0): where its face's middle is (m), its half size, its words, or a `draw` of its own (canvas pixels).
 */
export interface Sign { at: V3; hw: number; hh: number; board?: boolean; kind?: number; glow?: number; tol?: number; a?: string; b?: string; bg?: string; fg?: string; sub?: string; draw?: (c: CanvasRenderingContext2D, w: number, h: number) => void }
/** A set's light and weather (see SETS). */
export interface SetLight { sun: V3; wx: [number, number, number, number]; sky: [number, number, number, number]; travel: [number, number]; exposure: number; grade: [number, number, number, number]; tone: [number[], number[]]; ambient: number; key: number; keyI?: number; moon?: [number, number, number, number] }
/** Stennis to Wallops: the plain backdrop's words (backdrops.ts `stennisMid`, `stennisFar`), each on what it names. */
const SIGNS: Record<number, Sign[]> = {
  ...INDOOR_SIGNS,
  1: [
    { at: [3, 3.1, -11], hw: 3, hh: 0.62, board: true, a: 'ARCHIMEDES TEST COMPLEX', b: 'at NASA Stennis · Mississippi', bg: '#1f5a34', fg: '#ffffff', sub: '#ffffff' },
    { at: [27.6, 1.5, -14], hw: 1.5, hh: 0.3, board: true, a: 'CANAL · 7.5 MILES', bg: '#f4f2ea', fg: '#15171f' },
    { at: [41.5, 3.1, -12], hw: 3, hh: 0.62, board: true, a: 'MIDDLE RIVER · MARYLAND', b: 'Space Structures Complex', bg: '#f4f2ea', fg: '#15171f', sub: '#15171f' },
    { at: [66, 3.0, -16], hw: 2.4, hh: 0.62, board: true, a: 'HYDROSTATIC TEST', b: 'January 2026', bg: '#c8102e', fg: '#ffffff', sub: '#ffffff' },
    { at: [76.5, 3.0, -16], hw: 2.6, hh: 0.62, board: true, a: 'REPLACEMENT DOME', b: 'in manufacture', bg: '#1f5a34', fg: '#ffffff', sub: '#ffffff' },
    { at: [90, 3.0, -16], hw: 2.5, hh: 0.62, board: true, a: 'HUNGRY HIPPO', b: 'arrived January 2026', bg: '#f4f2ea', fg: '#15171f', sub: '#15171f' },
    { at: [12, 6.4, -56.6], hw: 1.2, hh: 0.5, tol: 1.6, a: 'LOX', fg: '#4a5066' },
    { at: [33, 4.0, -59.7], hw: 2.0, hh: 0.45, tol: 1.0, a: 'METHANE', fg: '#2f7a47' },
    { at: [11, 2.9, -113.45], hw: 1.6, hh: 0.6, tol: 0.8, a: 'LOX', fg: '#4a5066' },
    { at: [-6, 61, -232], hw: 2.0, hh: 1.1, tol: 0.4, a: 'A-3', fg: '#15171f' },
    { at: [62, 12.4, -41.95], hw: 4.0, hh: 0.38, tol: 0.3, a: '90 TONNES · 12 m TALL', fg: '#1d2230' },
    { at: [62, 11.5, -41.95], hw: 4.6, hh: 0.32, tol: 0.3, a: '100 m OF CARBON FIBRE A MINUTE', fg: '#1d2230' },
    { at: [96, 12.55, -35.95], hw: 5.4, hh: 0.42, tol: 0.3, a: 'ASSEMBLY & INTEGRATION', fg: '#ffffff' },
  ],
};
/** Each set's light and weather: the sun's direction, the cloud as the drive gives it (cover, how far that overrides the map, towers, rain), the gap towards the sun, where over the weather map it is, the exposure, the grade, the split tone (shadow tint and lift, highlight tint and the bloom's share) and the sprites' light. */
const SETS: Record<number, SetLight> = {
  ...INDOOR_SETS,
  // a Gulf evening about forty minutes before sunset (the game's choice: no source gives an hour; the dusk hot-fire photographs
  // show this light suits the engine): the sun low on the left and behind the set, thunderheads with clear sky between, haze and a mist on the water
  1: { sun: norm([-0.84, 0.21, -0.32]), wx: [0.42, 1, 1, 0], sky: [9, 0.75, 0, 0], travel: [900, 150], exposure: 0.52, grade: [0.26, 1.14, 1, 0.32],
    tone: [[0.88, 0.98, 1.12, 0.012], [1.1, 1.0, 0.86, 1.25]], ambient: 0xd8b98f, key: 0xffc488 },
};

/**
 * A platform level's set drawn by the game's own 3D renderer (src/gfx3d), for XG graphics. The scene keeps the rules,
 * the physics, the sprites, the HUD and the bot; this reads its camera and its test positions each frame and draws the
 * place under Phaser's canvas, which is left clear. The camera is set so that the play's plane, z = 0, is seen exactly as
 * Phaser's camera shows the level, so every sprite stands on the ground drawn here and nothing of the scene moves.
 */
export class Platform3D {
  eng: Engine; box!: HTMLDivElement; off = false; frames = 0; t = 0; last = -1;
  ground = new Float32Array(32); plats = new Float32Array(48); fire = new Float32Array(8); signA = new Float32Array(128); signB = new Float32Array(128); signUV = new Float32Array(128); signBox = new Float32Array(8);
  aw = 1; ah = 1; lv = [0, 0]; lamps: (Phaser.GameObjects.Light | undefined)[] = []; key?: Phaser.GameObjects.Light; bg0: any; f?: Frame;
  /** Builds the program: throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(public sc: PlatformScene, public set: number) { this.eng = getEngine(); this.eng.plat(set); }
  /** The level's map in metres: the ground and the platforms as the shader reads them, and the boards and lettering in an atlas. */
  private layout() {
    const p = this.sc.p, TS = 16;
    const g = [...(p.ground as number[][])].sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 8; i++) { const s = g[i]; this.ground.set(s ? [s[0] * TS * K, (s[1] + 1) * TS * K, (SEA - s[2] * TS) * K, 0] : [1e6, -1e6, 0, 0], i * 4); }
    const pl = p.plats as number[][];
    for (let i = 0; i < 12; i++) { const s = pl[i]; this.plats.set(s ? [s[0] * TS * K, (s[0] + s[2]) * TS * K, (SEA - s[1] * TS) * K, 6 * K] : [1e6, -1e6, 0, 0], i * 4); }
    // the atlas: every face at up to 96 texels to the metre (fewer for the widest, so each fits), in rows; what stands first, then lettering (the shader stops at the first lettering)
    const kind = (s: Sign) => s.kind ?? (s.board ? 1 : 0);
    const signs = [...(SIGNS[this.set] || [])].sort((a, b) => (kind(b) > 0 ? 1 : 0) - (kind(a) > 0 ? 1 : 0)).slice(0, 32), W2 = 1024, at: [number, number][] = [], ppm: number[] = []; let x = 0, y = 0, row = 0;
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
  /** The scene has made everything: hand the engine the set, lay its canvas under Phaser's and start drawing. */
  ready() {
    const sc = this.sc;
    this.eng.setPlat(this.layout());
    // the sprites under the same light as the set: a warm ambient, the low sun as a key from the upper left, the engines' orange while they burn
    const S = SETS[this.set];
    if (sc.lights.active) { sc.lights.setAmbientColor(S.ambient); this.key = sc.lights.addLight(0, 0, 700, S.key, S.keyI ?? 0.7); }
    this.lamps = sc.fires.map((f) => (sc.lights.active ? sc.lights.addLight(f.x, f.gy - 12, 260, 0xffa050, 0) : undefined));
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
  /** This frame: the camera where Phaser's is, and the test positions as the scene runs them. */
  step(): Frame {
    const sc = this.sc, now = sc.time.now, dt = this.last < 0 ? 1 / 60 : Phaser.Math.Clamp((now - this.last) / 1000, 0, 0.1); this.last = now; this.t += dt;
    const v = sc.cameras.main.worldView, cam: V3 = [v.centerX * K, (SEA - v.centerY) * K, BACK];
    let flash = 0;
    sc.fires.forEach((f, i) => {
      const ph = f.t % CYCLE, on = ph < BURN ? 1 : 0, was = this.lv[i];
      this.lv[i] += (on - this.lv[i]) * Math.min(1, dt * (on ? 22 : 9));
      const gy = (SEA - f.gy) * K;
      this.fire.set([f.x * K, gy, this.lv[i], ph], i * 4);
      if (on && was < 0.05) flash = Math.max(flash, 0.12 * Phaser.Math.Clamp(1.3 - Math.abs(f.x - v.centerX) / 190, 0, 1));
      const l = this.lamps[i]; if (l) l.intensity = 1.5 * this.lv[i];
    });
    for (let i = sc.fires.length; i < 2; i++) this.fire.set([1e6, 0, 0, -1], i * 4);
    const S = SETS[this.set], me = sc.me, feet = (me.body as Phaser.Physics.Arcade.Body | null)?.bottom ?? me.y + 12;
    this.key?.setPosition(v.x - 120, v.y - 90);
    return {
      time: this.t, cam, look: [cam[0], cam[1], cam[2] - 1], fov: FOV, roll: 0, shake: 0, alt: 0, travel: S.travel, drop: 0, speed: [0, 0],
      sun: S.sun, body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure: S.exposure, flash, grade: S.grade, tone: S.tone, lens: [0, BACK, 16, 0],
      plat: { ground: this.ground, plats: this.plats, fire: this.fire, signA: this.signA, signB: this.signB, signUV: this.signUV, signBox: this.signBox, pipe: [sc.droppers[0] ? sc.droppers[0].x * K : 1e6, sc.droppers[1] ? sc.droppers[1].x * K : 1e6, (SEA - 23.5) * K, 0], hero: [me.x * K, (SEA - feet) * K, me.visible || sc.hf ? 1 : 0, 0], k: [sc.p.width * 16 * K, this.set, this.aw, this.ah], wx: S.wx, sky: S.sky, moon: S.moon },
    };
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
