import Phaser from 'phaser';
import { getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import { RE } from '../launchSim';
import { ALT, range, speed, R_COAST, HOUR } from '../pursuitSim';
import type { PursuitScene } from './Pursuit';
import { drawPlot, drawReadouts, drawHeader, drawGuide, plotView, txt, plate, DIM, WH, AM, GR } from './pursuitHud';

const clamp = Phaser.Math.Clamp, R0 = RE + ALT;
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The light: a low sun well off the chase camera's axis, so Pioneer and the Earth show shadows and the terminator; in act two a little higher, on the side of Pioneer's panel. Both are the game's own: the hours of the real operations are not published. */
const SUN1 = norm([0.25, 0.26, 0.94]), SUN2 = norm([0.3, 0.38, 0.87]);
/** How far across the target is, m (kind 1, kind 2), for framing it. */
const SPAN = [0, 3.75, 5.4];
type View = 'chase' | 'argus' | 'hold' | 'interlude';

/**
 * The pursuit drawn by the game's own 3D renderer, for XG graphics. The scene keeps the rules, the keys and the sound;
 * this reads its state every frame and shows Pioneer, in its gold blanket, over the Earth, and the target as a point of
 * sunlight ahead that grows into a spacecraft. Close in, the picture is Argus's own: a long lens on the target. Each
 * image taken is kept on the console, as the camera saw it. The instruments of SD are drawn over the picture.
 */
export class Pursuit3D {
  eng: Engine; box: HTMLDivElement; hudC: HTMLCanvasElement; off = false;
  t = 0; dt = 1 / 60; last = -1; idle = 0; travel = 0; view: View = 'chase'; cutT = 9; fade = 0;
  bx: V3 = [1, 0, 0]; jet = 0; jetDir: V3 = [-1, 0, 0]; tJet = 0; puffT = 0; puffDir: V3 = [0, -1, 0]; endT = -1;
  shots: HTMLCanvasElement[] = []; grab = false; hs = -1; lens = false; expo = 0.42; up: V3 = [0, 1, 0]; grain?: HTMLCanvasElement; pv = plotView(); camM?: { cam: V3; fw: V3; rt: V3; up: V3; tan: number };
  constructor(public sc: PursuitScene) {
    this.eng = getEngine(); this.eng.pursuit(); // throws if the program does not build: the scene then plays in SD
    const box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:3;pointer-events:none;overflow:hidden';
    const hud = (this.hudC = document.createElement('canvas'));
    for (const c of [this.eng.canvas, hud]) { c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; box.appendChild(c); }
    document.getElementById('stage')!.appendChild(box); this.fit(); this.eng.cut(); this.eng.setPatch(null);
    const draw = () => this.present();
    sc.game.events.on('postrender', draw);
    sc.events.once('shutdown', () => { sc.game.events.off('postrender', draw); box.remove(); this.off = true; });
  }
  fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr)), w = Math.max(320, r.width * dpr * k), h = Math.max(180, r.height * dpr * k);
    this.eng.resize(w, h); this.hudC.width = Math.round(w); this.hudC.height = Math.round(h);
  }
  // ---- what the scene tells it
  act2() { this.cut(); this.pv = plotView(); }
  image() { this.grab = true; }
  moved() { this.tJet = 2.6; }
  puff(dr: number, da: number) { this.puffT = 0.28; this.puffDir = norm([-da || 0.0001, -dr, 0]); }
  /** The level is over: hold the last shot a moment. Returns how long, ms. */
  ending() { this.endT = this.t; return 2600; }
  cut() { this.eng.cut(); this.fade = 1; }

  /** Where the target is from Pioneer, m, on the curved orbit (x ahead along the track, y up, z across). */
  tgt(): V3 {
    const g = this.sc.g, da = g.T.a - g.P.a, ph = da / R0, Rt = R0 + g.T.r, Rp = R0 + g.P.r;
    return [Rt * Math.sin(ph), Rt * Math.cos(ph) - Rp, 0];
  }
  frame(): Frame {
    const sc = this.sc, g = sc.g, t = this.t, dt = this.dt, T = this.tgt(), dT = len(T), tdir = mul(T, 1 / Math.max(dT, 1e-3)), act2 = g.act === 2;
    const sun = act2 ? SUN2 : SUN1, ph = (g.T.a - g.P.a) / R0;
    // the view: the chase from behind Pioneer; Argus's long lens once the target is close and Pioneer is not firing hard; act two's two-shot
    const want: View = g.phase === 'between' ? 'interlude' : this.endT >= 0 ? 'chase' : act2 ? 'hold' : dT < 7000 && !(g.burning && !g.fine) ? 'argus' : 'chase';
    if (want !== this.view && this.cutT > 1.2) { this.view = want; this.cutT = 0; this.cut(); } this.cutT += dt;
    // Pioneer turns its camera to the target when it can see it
    const aim = norm(add(mul([1, 0, 0], sstep(80e3, 20e3, dT) < 1 ? 1 - sstep(80e3, 20e3, dT) : 0), mul(tdir, sstep(80e3, 20e3, dT))));
    // for a hard burn Pioneer turns its engine (under the drum) away from the push; otherwise it stands upright
    const hard = g.burning && !g.fine, thr = this.thrustDir(), wantUp: V3 = hard ? thr : [0, 1, 0];
    this.up = norm(add(this.up, mul(sub(wantUp, this.up), 1 - Math.exp(-dt * (hard ? 3 : 1.2)))));
    const aimH = norm(sub(aim, mul(this.up, dot(aim, this.up) * 0.98)));
    this.bx = norm(add(this.bx, mul(sub(aimH, this.bx), 1 - Math.exp(-dt * 1.4))));
    const bz = norm(cross(this.bx, this.up)), by = cross(bz, this.bx);
    // the gas: a hard burn far off, fine burns near, puffs in the hold
    const thrust: V3 = this.thrustDir(); const on = g.burning ? (g.fine ? 0.75 : 1.6) : 0;
    this.jet += (on - this.jet) * (1 - Math.exp(-dt * 10)); if (g.burning) this.jetDir = mul(thrust, -1);
    this.puffT = Math.max(0, this.puffT - dt); this.tJet = g.phase === 'away' && g.t2 - g.away < 0.25 * HOUR ? 1 : Math.max(0, this.tJet - dt);
    const jetW = act2 ? (this.puffT > 0 ? 0.9 * (this.puffT / 0.28) : 0) : this.jet, jetD = act2 ? this.puffDir : this.jetDir;
    // the target's axes: on its own orbit, wings to the sun
    const tx: V3 = [Math.cos(ph), -Math.sin(ph), 0], ty: V3 = [Math.sin(ph), Math.cos(ph), 0], tz: V3 = [0, 0, 1];
    const wing = Math.atan2(dot(sun, tx), dot(sun, ty));
    // the camera
    let cam: V3, look: V3, fov: number, grade: [number, number, number, number] = [0.42, 1.06, 1, 0.4], shake = 0;
    // act two cuts between three shots, every nine seconds: over Pioneer's shoulder, from beside the target looking back, and through Argus
    if (this.view === 'hold' && this.endT < 0) { const k = g.phase === 'away' ? 0 : Math.floor(this.t / 9) % 3; if (k !== this.hs) { if (this.hs >= 0) this.eng.cut(); this.hs = k; } }
    // the shots are built on the level: the target's direction, flattened
    const span = SPAN[act2 ? 2 : 1], th = norm([tdir[0], 0, tdir[2] + 1e-4]), side = norm(cross(th, [0, 1, 0]));
    const away = act2 && g.phase === 'away';
    this.lens = this.view === 'argus' || (this.view === 'hold' && this.hs === 2 && !away);
    if (this.lens) {
      cam = add(add(mul(this.bx, 0.55), mul(by, 0.71)), mul(bz, -0.02)); look = T;
      fov = clamp((2 * Math.atan((span * 1.5) / Math.max(dT, 1)) * 180) / Math.PI, 0.18, 34);
      grade = [0.7, 0, 0, 0.2]; shake = 0.02;
    } else if (this.view === 'hold' && this.hs === 1 && !away) {
      // from beside the target: the stranger large in front, Pioneer a gold point behind it, the Earth below
      const sw = 0.5 + 0.5 * Math.sin(t * 0.05);
      cam = add(T, add(add(mul(th, 7.5 + sw * 2), mul(side, 4.2 + sw)), [0, 2.2, 0]));
      look = add(add(T, mul(th, -3.5)), mul(side, 1.5)); fov = 46;
    } else if (this.view === 'hold') {
      // over Pioneer's shoulder: a long lens on the target, a lit corner of gold below it; as it leaves, the lens closes in to keep it in sight
      const sw = Math.sin(t * 0.07) * 0.1;
      cam = add(add(mul(th, -9), mul(side, 0.9 + sw)), [0, 1.5, 0]);
      look = add(T, [0, -span * 0.9, 0]); fov = clamp((2 * Math.atan((span * 5) / Math.max(dT, 1)) * 180) / Math.PI, 0.8, 8);
    } else if (this.view === 'interlude') {
      const az = 0.6 + t * 0.12; cam = add(add(mul(this.bx, Math.cos(az) * 4.4), mul(by, 1.9 + 0.3 * Math.sin(t * 0.3))), mul(bz, Math.sin(az) * 4.4)); look = mul(by, -0.5); fov = 46;
    } else {
      const az = 2.62 + 0.18 * Math.sin(t * 0.04), r = 7.2 + 0.6 * Math.sin(t * 0.05);
      cam = [Math.cos(az) * r, 2.3 + 0.5 * Math.sin(t * 0.07), Math.sin(az) * r];
      look = add([1.8, -0.9, 0], mul(tdir, 2.2)); fov = 44; shake = this.jet * 0.04;
    }
    if (this.endT >= 0 && this.view === 'chase') { const k = sstep(0, 2.5, t - this.endT); cam = mul(cam, 1 + k * 0.6); }
    // Argus's exposure follows what is behind the target: the dark of space, or the bright day side
    { const f0 = norm(sub(look, cam)), lit = -f0[1] > Math.cos(Math.asin(RE / R0)) ? 0.16 : 0.5; this.expo += (lit - this.expo) * (1 - Math.exp(-dt / 0.5)); }
    const fw = norm(sub(look, cam)), rt = norm(cross(fw, [0, 1, 0])), up = cross(rt, fw); this.camM = { cam, fw, rt, up, tan: Math.tan((fov * Math.PI) / 360) };
    // the planet goes by underneath: faster when time is sped up
    const R = g.rate({ ur: 0, ua: 0, warp: false, act: false }), vis = 7.6 * 0.6 * Math.pow(Math.max(R, 1) / R_COAST, 0.35);
    this.travel += vis * dt;
    return {
      time: t, cam, look, fov, roll: 0, shake,
      alt: (ALT + g.P.r) / 1000, travel: [this.travel, 320], drop: 0, speed: [vis, 0],
      sun, body: [...this.bx, ...by, ...bz], vel: [1, 0, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0],
      chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null, exposure: this.lens ? this.expo : 0.3, flash: this.sc.flash * 0.6, grade,
      pursuit: { tgt: T, tm: [...tx, ...ty, ...tz], tk: [act2 ? 2 : 1, this.tJet > 0 ? Math.min(1, this.tJet) : 0, wing, this.lens ? 1 : 0], jet: [...jetD, jetW] },
    };
  }
  /** The way Pioneer is being pushed now, in the world (x ahead, y up). */
  thrustDir(): V3 {
    const keys = this.sc.lastInput; return norm([keys.ua || 0, keys.ur || 0, 0.0001]);
  }
  present() {
    if (this.off) return;
    if (this.sc.scene.isPaused()) { this.dt = 0; if (++this.idle > 40) return; }
    else { this.idle = 0; const now = this.sc.time.now; this.dt = this.last < 0 ? 1 / 60 : clamp((now - this.last) / 1000, 0, 0.1); this.last = now; this.t += this.dt; }
    this.fit(); this.eng.render(this.frame());
    if (this.grab) { this.grab = false; this.keep(); }
    this.hud();
  }
  /** Keep what Argus saw as an image on the console: grey, contrasty and grainy, as the published one is. */
  keep() {
    const src = this.eng.canvas, c = document.createElement('canvas'); c.width = 384; c.height = 216; const x = c.getContext('2d')!;
    x.filter = 'grayscale(1) contrast(1.25) brightness(0.92)'; const sw = src.width * 0.6, sh = src.height * 0.6; x.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, c.width, c.height); x.filter = 'none';
    const im = x.getImageData(0, 0, c.width, c.height); for (let i = 0; i < im.data.length; i += 4) { const n = (Math.random() - 0.5) * 26; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; } x.putImageData(im, 0, 0);
    this.shots.push(c);
  }
  shot(q = 0.9) { this.fit(); this.eng.render(this.frame()); this.hud(); const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; const x = c.getContext('2d')!; x.drawImage(this.eng.canvas, 0, 0); x.drawImage(this.hudC, 0, 0); return c.toDataURL('image/jpeg', q); }
  /** Where a world point (from Pioneer) falls on the 1280 × 720 console, or undefined behind the camera. */
  project(p: V3): [number, number] | undefined {
    const m = this.camM; if (!m) return undefined; const d = sub(p, m.cam), z = dot(d, m.fw); if (z <= 0) return undefined;
    return [640 + (dot(d, m.rt) / (z * m.tan)) * 360, 360 - (dot(d, m.up) / (z * m.tan)) * 360];
  }

  // ------------------------------------------------------------------ the consoles
  hud() {
    const sc = this.sc, g = sc.g, cv = this.hudC, c = cv.getContext('2d')!, k = cv.height / 720, h = sc.hud();
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, 1280, 720);
    if (this.view === 'interlude') {
      const a = clamp(sc.between * 1.5, 0, 1) * clamp((4.2 - sc.between) * 2, 0, 1); c.globalAlpha = a;
      txt(c, 'SCENARIO 3 · HOLDING CLOSE', 640, 560, 34, AM, 'center', 700, 4); txt(c, 'Approach another spacecraft and hold position near it for two days, until it manoeuvres away.', 640, 604, 17, WH, 'center', 600);
      c.globalAlpha = 1; this.fadeOut(c); return;
    }
    // the target, marked where it is in the picture
    const T = this.tgt(), dT = len(T), pt = this.project(T);
    if (this.lens) this.viewfinder(c, dT);
    else if (pt && pt[0] > -40 && pt[0] < 1320 && pt[1] > -40 && pt[1] < 760) {
      const m = this.camM!, sz = clamp(((SPAN[g.act === 2 ? 2 : 1] / Math.max(dot(sub(T, m.cam), m.fw), 1)) / m.tan) * 360 * 0.7 + 14, 16, 140), x = pt[0], y = pt[1], q = sz * 0.3;
      c.strokeStyle = g.alert ? 'rgba(255,93,93,.9)' : 'rgba(255,207,107,.7)'; c.lineWidth = 1;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(x + sx * sz, y + sy * (sz - q)); c.lineTo(x + sx * sz, y + sy * sz); c.lineTo(x + sx * (sz - q), y + sy * sz); c.stroke(); }
      txt(c, `TARGET · ${dT >= 10e3 ? (dT / 1000).toFixed(0) + ' km' : dT >= 1000 ? (dT / 1000).toFixed(2) + ' km' : dT.toFixed(0) + ' m'}`, x + sz + 8, y - sz + 12, 12, g.alert ? '#ff5d5d' : AM, 'left', 700, 1);
    }
    drawHeader(c, h);
    drawReadouts(c, g, 28, 136, 300);
    drawGuide(c, sc.guide, 452, 556, 376, this.t); // bottom centre, over the Earth: clear of the target, the plot and the images
    plate(c, 836, 402, 420, 262); txt(c, 'RELATIVE MOTION · THE TARGET’S FRAME', 850, 424, 10, DIM, 'left', 700, 1.5);
    drawPlot(c, g, this.pv, 838, 430, 416, 232, this.t, false);
    // the images, as Argus took them
    this.shots.forEach((s, i) => { const x = 28 + i * 210, y = 530; plate(c, x - 4, y - 22, 206, 142, 0.6); c.drawImage(s, x, y, 198, 111); txt(c, `ARGUS IMAGE ${i + 1} · T+${(g.imgs[i]?.t / HOUR || 0).toFixed(1)} h`, x, y - 7, 10, GR, 'left', 700, 1); });
    if (sc.flash > 0) { c.fillStyle = `rgba(255,255,255,${(sc.flash * 0.5).toFixed(2)})`; c.fillRect(0, 0, 1280, 720); }
    this.fadeOut(c);
  }
  fadeOut(c: CanvasRenderingContext2D) { if (this.fade > 0) { c.fillStyle = `rgba(0,0,0,${this.fade.toFixed(2)})`; c.fillRect(0, 0, 1280, 720); this.fade = Math.max(0, this.fade - this.dt * 4); } }
  /** Argus's frame: corner marks, a centre cross, the range, and whether the shot would be sharp. */
  viewfinder(c: CanvasRenderingContext2D, dT: number) {
    const g = this.sc.g, ok = g.canImage, col = ok ? GR : 'rgba(255,255,255,.75)';
    const x0 = 372, y0 = 150, x1 = 908, y1 = 570, L = 46;
    // outside the frame, darker; inside, the sensor's grain
    c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, 0, 1280, y0); c.fillRect(0, y1, 1280, 720 - y1); c.fillRect(0, y0, x0, y1 - y0); c.fillRect(x1, y0, 1280 - x1, y1 - y0);
    if (!this.grain) { const n = (this.grain = document.createElement('canvas')); n.width = n.height = 256; const x = n.getContext('2d')!, im = x.createImageData(256, 256); for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } x.putImageData(im, 0, 0); }
    c.save(); c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip(); c.globalAlpha = 0.07; c.fillStyle = c.createPattern(this.grain, 'repeat')!; const ox = Math.random() * 256, oy = Math.random() * 256; c.translate(ox, oy); c.fillRect(x0 - ox, y0 - oy, x1 - x0, y1 - y0); c.restore();
    c.strokeStyle = col; c.lineWidth = 2;
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) { c.beginPath(); c.moveTo(x, y + sy * L); c.lineTo(x, y); c.lineTo(x + sx * L, y); c.stroke(); }
    c.lineWidth = 1; c.beginPath(); c.moveTo(640 - 22, 360); c.lineTo(640 - 8, 360); c.moveTo(640 + 8, 360); c.lineTo(640 + 22, 360); c.moveTo(640, 360 - 22); c.lineTo(640, 360 - 8); c.moveTo(640, 360 + 8); c.lineTo(640, 360 + 22); c.stroke();
    txt(c, 'ARGUS', x0 + 6, y0 - 10, 13, col, 'left', 700, 3);
    txt(c, `${dT >= 1000 ? (dT / 1000).toFixed(2) + ' km' : dT.toFixed(0) + ' m'} · ${speed(g.rel).toFixed(2)} m/s`, x1 - 4, y0 - 10, 13, col, 'right', 700, 1);
    if (ok) txt(c, 'SHARP · SPACE TO TAKE THE IMAGE', 640, y1 + 26, 14, GR, 'center', 700, 2);
    else if (g.chasing) txt(c, range(g.rel) > 2000 ? 'OUT OF RANGE · CLOSE TO 2 km' : 'BLURRED · MATCH THE TARGET’S MOTION', 640, y1 + 26, 13, AM, 'center', 700, 1.5);
  }
}
