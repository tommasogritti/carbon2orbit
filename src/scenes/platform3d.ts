import Phaser from 'phaser';
import { H } from '../core';
import { Frame, V3, norm } from '../gfx3d/engine';
import type { PlatformScene } from './Platform';
import { INDOOR_SIGNS, INDOOR_SETS } from './platformSets';
import { Set3D, type Sign, type SetLight } from './set3d';
export type { Sign, SetLight };

/** Metres to the level's unit; the level's unit (from the top) where the water stands; the vertical field of view, degrees. */
const K = 0.08, SEA = 152, FOV = 28;
/** How far the camera stands back from the play, so the play's plane fills the picture exactly as Phaser's camera shows it. */
const BACK = (H / 2) * K / Math.tan((FOV * Math.PI) / 360);
/** A test position's cycle (Platform.ts `FIRE`): seconds of flame, then quiet, then the warning, to the period. */
const CYCLE = 3.6, BURN = 1.0;

/** Stennis to Wallops: the plain backdrop's words (backdrops.ts `stennisMid`, `stennisFar`), each on what it names. */
const SIGNS: Record<number, Sign[]> = {
  ...INDOOR_SIGNS,
  1: [
    { at: [3, 3.1, -11], hw: 3, hh: 0.62, board: true, a: 'ARCHIMEDES TEST COMPLEX', b: 'at NASA Stennis · Mississippi', bg: '#1f5a34', fg: '#ffffff', sub: '#ffffff' },
    { at: [27.6, 1.5, -14], hw: 1.5, hh: 0.3, board: true, a: 'CANAL · 7.5 MILES', bg: '#f4f2ea', fg: '#15171f' },
    { at: [41.5, 3.1, -12], hw: 3, hh: 0.62, board: true, a: 'MIDDLE RIVER · MARYLAND', b: 'Space Structures Complex', bg: '#f4f2ea', fg: '#15171f', sub: '#15171f' },
    { at: [66, 3.0, -16], hw: 2.4, hh: 0.62, board: true, a: 'HYDROSTATIC TEST', b: 'January 2026', bg: '#c8102e', fg: '#ffffff', sub: '#ffffff' },
    { at: [76.5, 3.0, -16], hw: 2.6, hh: 0.62, board: true, a: 'REPLACEMENT DOME', b: 'passed inspection', bg: '#1f5a34', fg: '#ffffff', sub: '#ffffff' },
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
export class Platform3D extends Set3D {
  t = 0; last = -1;
  ground = new Float32Array(32); plats = new Float32Array(48); fire = new Float32Array(8);
  lv = [0, 0]; lamps: (Phaser.GameObjects.Light | undefined)[] = []; key?: Phaser.GameObjects.Light;
  /** Builds the program: throws when the browser cannot, so the scene can fall back to HD before it draws anything. */
  constructor(public sc: PlatformScene, set: number) { super(sc, set); }
  /** The level's map in metres: the ground and the platforms as the shader reads them, and the boards and lettering in an atlas. */
  private layout() {
    const p = this.sc.p, TS = 16;
    const g = [...(p.ground as number[][])].sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < 8; i++) { const s = g[i]; this.ground.set(s ? [s[0] * TS * K, (s[1] + 1) * TS * K, (SEA - s[2] * TS) * K, 0] : [1e6, -1e6, 0, 0], i * 4); }
    const pl = p.plats as number[][];
    for (let i = 0; i < 12; i++) { const s = pl[i]; this.plats.set(s ? [s[0] * TS * K, (s[0] + s[2]) * TS * K, (SEA - s[1] * TS) * K, 6 * K] : [1e6, -1e6, 0, 0], i * 4); }
    return this.atlas(SIGNS[this.set] || []);
  }
  /** The scene has made everything: hand the engine the set, lay its canvas under Phaser's and start drawing. */
  ready() {
    const sc = this.sc;
    this.eng.setPlat(this.layout());
    // the sprites under the same light as the set: a warm ambient, the low sun as a key from the upper left, the engines' orange while they burn
    const S = SETS[this.set];
    if (sc.lights.active) { sc.lights.setAmbientColor(S.ambient); this.key = sc.lights.addLight(0, 0, 700, S.key, S.keyI ?? 0.7); }
    this.lamps = sc.fires.map((f) => (sc.lights.active ? sc.lights.addLight(f.x, f.gy - 12, 260, 0xffa050, 0) : undefined));
    this.mount();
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
}
