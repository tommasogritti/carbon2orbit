import Phaser from 'phaser';
import { overlayOpen } from '../core';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';

const DEG = Math.PI / 180, clamp = Phaser.Math.Clamp;
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * The shot, the same moment as the HD title (looks/title.ts): an Electron climbing out of the Earth's shadow meets the
 * sun coming over the limb. The camera stands still at ALT km (the limb is 8.3° down from there) and the rocket goes by.
 * SUN_UP, SUN_AZ: the sun, 5.5° under the vehicle's horizontal and to the right, so it stands on the limb at the right
 * edge of the picture, the ground below is still in the night, and enough of the sky's light reaches the rocket to show it.
 * LEAN: how far the rocket leans from the vertical (little: it climbs past the sun rather than across the words), BY its axis. FLY, CYCLE: it crosses the picture in FLY seconds and
 * comes round again every CYCLE, as the HD title's does.
 */
const ALT = 68, SUN_UP = -5.5 * DEG, SUN_AZ = 35 * DEG, LEAN = 14 * DEG, FLY = 14, CYCLE = 18;
const SUN: V3 = [Math.sin(SUN_AZ) * Math.cos(SUN_UP), Math.sin(SUN_UP), -Math.cos(SUN_AZ) * Math.cos(SUN_UP)], BY: V3 = [Math.sin(LEAN), Math.cos(LEAN), 0];
/**
 * The shot's own frame, m (y up, the rocket's path in the plane z = 0): where the camera stands, where it looks, and how
 * far it rolls (so the limb rises towards the sun). Looking a little up puts the limb low, under the way in. The path runs
 * along BY through (OX, 0, 0), up the right of the picture past the sun, so the carbon black stands against its glare and
 * the limb's: the rocket comes in at the bottom about 3 s into the climb and its engines leave the top at about 10 s. From
 * 48 m it is over half the picture tall.
 */
const CAM: V3 = [-6, 1, 48], LOOK: V3 = [2.7, 6.1, 0], ROLL = -0.07, FOV = 36, OX = 24, FROM = -34, TO = 80;
/** Stage one's throttle (low: seen side on and this close, the high, wide plume would lie across the title as a pale beam), and where its engines are from the vehicle's origin, m. */
const THR = 0.12, NOZZLE = -6.3;
/** Where the rocket is along its path a share u of the way across: speeding up, as the HD one does. */
const along = (u: number) => FROM + (TO - FROM) * Math.pow(clamp(u, 0, 1), 1.5);
/**
 * When, in the climb, stage one's engines leave the top of the picture (s): they cut off then, near enough the real
 * engine cut-off's height, so the plume goes out with them rather than lying across the words once the rocket has gone.
 * Worked out once, through the camera as the engine builds it (Engine.render).
 */
const MECO = (() => {
  const fw = norm(sub(LOOK, CAM)), rt0 = norm(cross(fw, [0, 1, 0])), up0 = cross(rt0, fw), up = sub(mul(up0, Math.cos(ROLL)), mul(rt0, Math.sin(ROLL))), tan = Math.tan((FOV * DEG) / 2);
  for (let u = 0; u <= 1; u += 0.002) { const d = sub(add(mul(BY, along(u) + NOZZLE), [OX, 0, 0]), CAM); if (dot(d, up) / (dot(d, fw) * tan) > 1) return u * FLY; }
  return FLY;
})();

/**
 * The title screen drawn by the game's own 3D renderer (src/gfx3d), for XG graphics: one long shot of an Electron
 * climbing past the Earth's limb at sunrise. The picture goes under Phaser's canvas, which is left clear (as the XG map
 * does), and the scene draws the Humanity Star and its words over it as it always does.
 */
export class Title3D {
  eng: Engine; box: HTMLDivElement; t = 0; last = -1; off = false; frames = 0; bg0: any;
  /** Where the rocket was at the last frame, from the middle of its path: the world's motion past it, for the temporal filter. */
  p0?: V3;
  /** The player asked for less motion: the rocket holds still in the middle of its climb. */
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(public sc: Phaser.Scene) {
    this.eng = getEngine();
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
    (window as any).__title3d = this; // for checking it by hand
  }
  fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr));
    this.eng.resize(Math.max(320, r.width * dpr * k), Math.max(180, r.height * dpr * k));
  }
  frame(dt: number): Frame {
    const t = this.t, tc = this.calm ? FLY * 0.5 : t % CYCLE, bz: V3 = [0, 0, 1], bx = cross(BY, bz);
    // the engine puts the rocket at its origin: the camera, standing still, is handed as where it is from the rocket, and the world goes by as the rocket does
    const p = add(mul(BY, along(tc / FLY)), [OX, 0, 0]), dp = this.p0 && dt > 0 ? sub(p, this.p0) : ([0, 0, 0] as V3), v = mul(dp, dt > 0 ? 1 / dt : 0); this.p0 = p;
    const thr = THR * (1 - sstep(MECO, MECO + 1.5, tc));
    return {
      time: t, cam: sub(CAM, p), look: sub(LOOK, p), fov: FOV, roll: ROLL, shake: 0.01, // a camera held by hand, a long way off
      alt: ALT + p[1] / 1000, travel: [260 + p[0] / 1000, 140], drop: -v[1], speed: [v[0] / 1000, v[2] / 1000], // travel: over the open sea east of the range, as a launch's is
      sun: SUN, body: [...bx, ...BY, ...bz], vel: BY, hot: 0, scorch: 0, glow: (0.5 * thr) / THR, rcs: [0, 0, 0, 0],
      chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null, exposure: 0.55, flash: 0,
      grade: [0.5, 1.12, 1, 0.35], // a heavier vignette than the default, so the corners under the small print stay dark
      launch: { s1: [0, 0, 0], fairing: -1, plume: [thr, 0.45, 0], pad: [-1e7, -ALT * 1000, 0], site: 0, padKm: 0, lamps: 0, smoke: -1, boom: -1, pay: 0, frost: 0 },
    };
  }
  present() {
    if (this.off) return;
    if (this.eng.lost) { this.off = true; this.sc.scene.restart(); return; } // the graphics card was lost: start again, with a new engine (or HD, if none can be made)
    const now = this.sc.time.now, dt = this.last < 0 ? 0 : clamp((now - this.last) / 1000, 0, 0.1); this.last = now;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the title: the picture stands still under it
    this.t += dt; this.eng.render(this.frame(dt)); this.frames++;
  }
}
