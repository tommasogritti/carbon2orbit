import Phaser from 'phaser';
import { W, H } from '../core';
import type { Frame, V3 } from '../gfx3d/engine';
import { WB } from '../gfx3d/platformIndoor';
import { INDOOR_SIGNS, INDOOR_SETS } from './platformSets';
import { Set3D, type SetLight } from './set3d';

/**
 * The whiteboard's bay drawn by the 3D renderer, for XG graphics (set 6 of the indoor kit, gfx3d/platformIndoor.ts): the hall,
 * and the whiteboard itself on its stand, under Phaser's clear canvas. The scene keeps everything it draws on its HUD (the
 * ink, the strips, the magnets, the marker, every word, the panel) and Peter, lit to match.
 *
 * For the lesson the camera stands still and looks level, with no tilt and no roll, so the board's flat face is seen as a
 * rectangle. Its height, field of view and place across (`lesson`) are worked out from the board (`WB`) and the scene's
 * writing surface, so that surface is seen exactly where the scene inks: the scene's units to the metre on the board's plane
 * are k = (BX1 − BX0) / width, the picture's height there is H / k, and the camera stands `WB.dist` in front of the board,
 * offset by how far the surface's middle is from the picture's. `project()` gives where any point of the set is seen.
 *
 * Before and after the lesson the scene moves `cam` (always level, the same field of view: a tracking shot along the hall,
 * a glide into the lesson's place, a pull-back at the end) and rolls the board along the hall (`board`, metres in x; the
 * shader reads it as uHero.w). The focus stays on the board's plane.
 */
export class Whiteboard3D extends Set3D {
  t = 0; last = -1; cam: V3; /** Where the camera stands for the lesson. */ lesson: V3; /** How far the board is rolled along the hall from its place for the lesson (m). */ board = 0; fov: number; tan: number; /** The set's light (platformSets.ts), kept here so it can be tried out by hand. */ S: SetLight;
  ground = new Float32Array(32); plats = new Float32Array(48); fire = new Float32Array(8); key?: Phaser.GameObjects.Light;
  /** Where the lead stands on the floor (x, z in metres), for his contact shadow; none until `ready()` is told. */ hero: [number, number, number, number] = [0, 0, 0, 0];
  /** `rect`: the scene's writing surface, x0, x1, y0, y1 in its units. Throws when the browser cannot build the program. */
  constructor(sc: Phaser.Scene, set: number, rect: [number, number, number, number]) {
    super(sc, set); this.S = INDOOR_SETS[set];
    const [x0, x1, y0, y1] = rect, k = (x1 - x0) / (2 * WB.hw);
    if (import.meta.env.DEV && Math.abs((y1 - y0) / k - 2 * WB.hh) > 1e-6) console.warn(`whiteboard3d: the board (${2 * WB.hw} by ${2 * WB.hh} m) is not the writing surface's shape`);
    this.tan = H / 2 / k / WB.dist; this.fov = (2 * Math.atan(this.tan) * 180) / Math.PI;
    this.lesson = [-((x0 + x1) / 2 - W / 2) / k, WB.y + ((y0 + y1) / 2 - H / 2) / k, WB.dist]; this.cam = [...this.lesson];
    // the floor: one span under the whole hall (its top is 0), no gaps, no platforms, no test positions
    for (let i = 0; i < 8; i++) this.ground.set(i ? [1e6, -1e6, 0, 0] : [-60, 60, 0, 0], i * 4);
    for (let i = 0; i < 12; i++) this.plats.set([1e6, -1e6, 0, 0], i * 4);
    for (let i = 0; i < 2; i++) this.fire.set([1e6, 0, 0, -1], i * 4);
  }
  /** Where a point of the set is seen, in the scene's units (the engine's projection: level, no roll, a flat lens). */
  project(p: V3): [number, number] {
    const d = this.cam[2] - p[2];
    return [W / 2 + ((p[0] - this.cam[0]) / d / this.tan) * (H / 2), H / 2 - ((p[1] - this.cam[1]) / d / this.tan) * (H / 2)];
  }
  /** How many of the scene's units a metre is, seen `z` metres along the hall's depth (the board's face is z = 0). */
  scale(z = 0) { return H / 2 / this.tan / (this.cam[2] - z); }
  /** The point of the board's plane (z = 0) seen at the scene's x. */
  onBoard(x: number) { return this.cam[0] + (x - W / 2) / this.scale(0); }
  /** Where a point of the scene, (x, y) in its units, is seen on the floor (y = 0): x and z in metres. */
  floor(x: number, y: number): [number, number] {
    const dx = ((x - W / 2) / (H / 2)) * this.tan, dy = (-(y - H / 2) / (H / 2)) * this.tan, t = this.cam[1] / Math.max(1e-3, -dy);
    return [this.cam[0] + dx * t, this.cam[2] - t];
  }
  /** The scene has made everything: hand the engine the set's lettering, light Peter as the set is lit, lay the canvas under Phaser's. `feet`: where the lead's feet are, in the scene's units, for the shadow under him. */
  ready(feet?: [number, number]) {
    const sc = this.sc, S = this.S;
    if (feet) this.hero = [...this.floor(feet[0], feet[1]), 1, 0];
    this.eng.setPlat(this.atlas(INDOOR_SIGNS[this.set] || []));
    if (sc.lights.active) { sc.lights.setAmbientColor(S.ambient); this.key = sc.lights.addLight(14, 104, 150, S.key, S.keyI ?? 0.5); } // a soft warm key from in front and a little to camera left
    this.mount();
  }
  step(): Frame {
    const sc = this.sc, now = sc.time.now, dt = this.last < 0 ? 1 / 60 : Phaser.Math.Clamp((now - this.last) / 1000, 0, 0.1); this.last = now; this.t += dt;
    const S = this.S, cam = this.cam;
    return {
      time: this.t, cam, look: [cam[0], cam[1], cam[2] - 1], fov: this.fov, roll: 0, shake: 0, alt: 0, travel: S.travel, drop: 0, speed: [0, 0],
      sun: S.sun, body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure: S.exposure, flash: 0, grade: S.grade, tone: S.tone,
      lens: [0, cam[2], 1.6, 1], // focused on the board, the back of the hall soft; a flat lens, so the board lies exactly under the ink
      plat: { ground: this.ground, plats: this.plats, fire: this.fire, signA: this.signA, signB: this.signB, signUV: this.signUV, signBox: this.signBox, pipe: [1e6, 1e6, 0, 0], hero: [this.hero[0], this.hero[1], this.hero[2], this.board], k: [20, this.set, this.aw, this.ah], wx: S.wx, sky: S.sky, moon: S.moon },
    };
  }
}
