import Phaser from 'phaser';
import { W, H } from '../core';
import type { Frame, V3 } from '../gfx3d/engine';
import { HT } from '../gfx3d/platformIndoor';
import { INDOOR_SIGNS, INDOOR_SETS, HAT_SET_LIGHT } from './platformSets';
import { Set3D, type SetLight } from './set3d';

/** Where the camera stands and how far it is tilted up (radians; it never turns or rolls). */
export interface Pose { cam: V3; pitch: number }
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const mixC = (a: number, b: number, k: number) => { let o = 0; for (const s of [16, 8, 0]) o |= Math.round(lerp((a >> s) & 255, (b >> s) & 255, k)) << s; return o; };
const sstep = (a: number, b: number, x: number) => { const k = Phaser.Math.Clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/**
 * The hat trick's two rooms drawn by the 3D renderer, for XG graphics (set 7 of the indoor kit, gfx3d/platformIndoor.ts: the
 * factory hall and, beyond the drape, the dinner set under the half fairing shell). The scene keeps Peter, what he gathers
 * and what is on the table as sprites over it, placed by `project()`, and every word on its HUD.
 *
 * One camera all through, with one field of view, never turned or rolled: only its place (`cam`) and its tilt (`pitch`) move.
 * On the walk it stands back from the walk's line and tracks the frame (`walk`, x set by the scene); past the black flat it
 * glides to the table (`table`), a pose worked out from the scene's own table so the play lines up with it: the 3D table's
 * top is 150 units across with its far edge at y = 128, and the place behind it where Peter stands (`seat`) is seen with its
 * floor at y = 144, where the scene stands him. At the end it pulls back to the wide shot of the shell (`wide`).
 *
 * The light changes with the camera: the hall's (INDOOR_SETS[7]) until the flat is across the picture, the set's
 * (HAT_SET_LIGHT) after; the sprites' ambient light with it.
 */
export class HatSet3D extends Set3D {
  t = 0; last = -1; cam: V3; pitch: number; tan = HT.tan; fov: number;
  walk: Pose; table: Pose; wide: Pose; /** Where Peter stands at the table, on the floor (m). */ seat: V3;
  /** What the lens is focused on; the hero's place on the floor for his contact shadow (x, z, on). */ focus: V3 = [0, 1, 0]; hero: [number, number, number, number] = [0, 0, 0, 0];
  /** The light as the camera has it now. */ S: SetLight;
  ground = new Float32Array(32); plats = new Float32Array(48); fire = new Float32Array(8);
  /** Throws when the browser cannot build the program. */
  constructor(sc: Phaser.Scene) {
    super(sc, 7); this.S = { ...INDOOR_SETS[7] };
    this.fov = (2 * Math.atan(this.tan) * 180) / Math.PI;
    const [tx, tz, tr, th] = HT.table, k = H / 2 / this.tan;
    const d = (2 * tr * k) / 150, cy = th + ((128 - H / 2) / k) * (d + tr); // the top 150 units across at its middle; its far edge at y = 128
    this.table = { cam: [tx, cy, tz + d], pitch: 0 };
    this.seat = [tx, 0, tz + d - (cy * k) / (144 - H / 2)]; // where his feet are seen at y = 144
    this.walk = { cam: [0, 0.85, 5.4], pitch: 0.105 };
    this.wide = { cam: [HT.shell[0], 2.3, 12.0], pitch: 0.16 };
    this.cam = [...this.walk.cam]; this.pitch = this.walk.pitch;
    for (let i = 0; i < 8; i++) this.ground.set(i ? [1e6, -1e6, 0, 0] : [-60, 60, 0, 0], i * 4);
    for (let i = 0; i < 12; i++) this.plats.set([1e6, -1e6, 0, 0], i * 4);
    for (let i = 0; i < 2; i++) this.fire.set([1e6, 0, 0, -1], i * 4);
  }
  /** Puts the camera at a pose, or part of the way from one to another. */
  pose(a: Pose, b = a, k = 0) { for (let i = 0; i < 3; i++) this.cam[i] = lerp(a.cam[i], b.cam[i], k); this.pitch = lerp(a.pitch, b.pitch, k); }
  /** The camera's axes, as the engine makes them from `cam` and `look`. */
  private axes(): [V3, V3, V3] { const c = Math.cos(this.pitch), s = Math.sin(this.pitch); return [[1, 0, 0], [0, c, s], [0, s, -c]]; }
  /** How far in front of the camera a point is (m). */
  depth(p: V3) { const [, , fw] = this.axes(); return (p[0] - this.cam[0]) * fw[0] + (p[1] - this.cam[1]) * fw[1] + (p[2] - this.cam[2]) * fw[2]; }
  /** Where a point of the set is seen, in the scene's units (the engine's projection: a flat lens, no roll). */
  project(p: V3): [number, number] {
    const [rt, up, fw] = this.axes(), d = [p[0] - this.cam[0], p[1] - this.cam[1], p[2] - this.cam[2]], dot = (a: V3) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2], z = Math.max(1e-3, dot(fw));
    return [W / 2 + (dot(rt) / z / this.tan) * (H / 2), H / 2 - (dot(up) / z / this.tan) * (H / 2)];
  }
  /** How many of the scene's units a metre is at a point. */
  scale(p: V3) { return H / 2 / this.tan / Math.max(1e-3, this.depth(p)); }
  /** Where a point of the scene, (x, y) in its units, is seen on the plane y = h (the floor, or the table's top): x and z in metres. */
  onPlane(x: number, y: number, h = 0): [number, number] {
    const [rt, up, fw] = this.axes(), a = ((x - W / 2) / (H / 2)) * this.tan, b = (-(y - H / 2) / (H / 2)) * this.tan;
    const r = [fw[0] + rt[0] * a + up[0] * b, fw[1] + rt[1] * a + up[1] * b, fw[2] + rt[2] * a + up[2] * b], t = (h - this.cam[1]) / Math.min(-1e-4, r[1]);
    return [this.cam[0] + r[0] * t, this.cam[2] + r[2] * t];
  }
  /** The scene has made everything: hand the engine the set's lettering and lay the canvas under Phaser's. */
  ready() { this.eng.setPlat(this.atlas(INDOOR_SIGNS[this.set] || [])); this.mount(); }
  /** The light for where the camera is: the hall's, then, once the flat is across the picture, the set's. */
  private light() {
    const k = sstep(HT.flat[0] + 1.2, HT.flat[0] + 2.6, this.cam[0]), A = INDOOR_SETS[7], B = HAT_SET_LIGHT, S = this.S;
    S.exposure = lerp(A.exposure, B.exposure, k);
    S.grade = A.grade.map((v, i) => lerp(v, B.grade[i], k)) as SetLight['grade'];
    S.tone = [0, 1].map((j) => A.tone[j].map((v, i) => lerp(v, B.tone[j][i], k))) as SetLight['tone'];
    S.ambient = mixC(A.ambient, B.ambient, k);
    if (this.sc.lights.active) this.sc.lights.setAmbientColor(S.ambient);
  }
  step(): Frame {
    const sc = this.sc, now = sc.time.now, dt = this.last < 0 ? 1 / 60 : Phaser.Math.Clamp((now - this.last) / 1000, 0, 0.1); this.last = now; this.t += dt;
    this.light();
    const S = this.S, cam = this.cam, [, , fw] = this.axes();
    return {
      time: this.t, cam: [...cam], look: [cam[0] + fw[0], cam[1] + fw[1], cam[2] + fw[2]], fov: this.fov, roll: 0, shake: 0, alt: 0, travel: S.travel, drop: 0, speed: [0, 0],
      sun: S.sun, body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null,
      exposure: S.exposure, flash: 0, grade: S.grade, tone: S.tone,
      lens: [0, Math.max(0.5, this.depth(this.focus)), 1.6, 1], // focused on the lead (or the table); a flat lens, so the sprites lie where project() puts them
      plat: { ground: this.ground, plats: this.plats, fire: this.fire, signA: this.signA, signB: this.signB, signUV: this.signUV, signBox: this.signBox, pipe: [1e6, 1e6, 0, 0], hero: this.hero, k: [20, this.set, this.aw, this.ah], wx: S.wx, sky: S.sky, moon: S.moon },
    };
  }
}
