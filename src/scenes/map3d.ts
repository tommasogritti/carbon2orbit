import Phaser from 'phaser';
import { W, H, overlayOpen } from '../core';
import { D, S, MAPW, MAPH, drawMap } from '../art';
import { sheet } from '../hifi';
import { landFields, coastFields, landReady, landStep } from '../looks/map';
import { getEngine, Engine, Frame, V3, MapTex } from '../gfx3d/engine';
import { snd } from '../audio';
import type { MapScene } from './Map';

const DEG = Math.PI / 180, clamp = Phaser.Math.Clamp;
/** km to the chart unit (Aotearoa is drawn true to shape at about this scale), the planet's radius, and chart units to the radian. */
const K = 6.2, RG = 6360, CPR = RG / K;
/** The chart point that lies at longitude and latitude 0: its middle. */
const U0 = MAPW / 2, V0 = MAPH / 2;
/** km of ground to the HD look's unit of height; the shell the relief stands in, km; how much steeper the light makes the slopes. */
const HS = 5.5, HMAX = 7.5, BUMP = 1.6;
/** The plain map draws space above this line of the chart: what stands above it is drawn in the sky. */
const SKY = 150;
/** How the main camera shows the map (Map.ts): screen pixels to the unit. */
const ZOOM = 2.5, PX = W * D, PY = H * D;
/**
 * The way into XG from the HD map (intro()), seconds: a ring of light opens the HD map's picture from the marker outward,
 * over RING; the camera leaves at DIVE0 and takes DIVE to come down to its own place. It starts as high as the 3D chart
 * is seen at the HD map's scale from (step()), looking down at TOP (not quite straight: the camera's frame needs a horizon).
 * The way out to a flat map (leave()) is the way in backwards: the camera climbs back up there over CLIMB, and the ring
 * closes the 3D picture in on the marker over FOLD (foldIn()).
 */
const RING = 1.05, DIVE0 = 0.5, DIVE = 2.7, TOP = 88 * DEG, CLIMB = 1.6, FOLD = 1.0;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
/**
 * A picture of the map as it was, laid over the game while it changes between the flat map and the 3D one (Map.ts):
 * the chart point at the middle of the flat map's view (from), and where the marker is in the picture (at, a share of it).
 */
export interface Still { pic: HTMLElement; from: Pt; at: Pt }
/** The player asked for less motion: the map's pictures only fade. */
const calmer = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Lay a picture of the game over it, where its canvas is on the page: over the game, under any card. */
export function cover(game: Phaser.Game, pic: HTMLElement) {
  const stage = document.getElementById('stage')!, r = game.canvas.getBoundingClientRect(), s = stage.getBoundingClientRect();
  pic.style.cssText = `position:absolute;left:${r.left - s.left}px;top:${r.top - s.top}px;width:${r.width}px;height:${r.height}px;z-index:3;pointer-events:none;transition:opacity .8s ease`;
  stage.appendChild(pic);
}
/** The band of light for the ring over a still (ring()): laid over it, the same size. */
function veil(pic: HTMLElement) {
  const glow = document.createElement('div');
  glow.style.cssText = pic.style.cssText; Object.assign(glow.style, { transition: 'none', mixBlendMode: 'screen' });
  Object.assign(pic.style, { transition: 'none', opacity: '1' }); pic.after(glow);
  return glow;
}
/**
 * The ring of light over a still, p (0 to 1) of the way: it opens from the marker out past the corners with the picture
 * gone inside it, or (fold) closes from past the corners in on the marker with the picture left only inside it. Its edge
 * is a band of light, which fades at the end. calm: the picture only fades.
 */
function ring(s: Still, glow: HTMLElement, p: number, fold: boolean, calm: boolean) {
  const pic = s.pic;
  if (calm) { pic.style.opacity = String(1 - smooth(0, 1, p)); return; }
  const w = pic.clientWidth || 1, h = pic.clientHeight || 1, x = s.at.x * w, y = s.at.y * h, f = 0.05 * Math.hypot(w, h), u = w / 100;
  const R = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + f, r = R * (fold ? 1 - p ** 1.6 : 1 - (1 - p) ** 2), c = r - f * 0.5, a = 1 - smooth(fold ? 0.8 : 0.6, 1, p);
  const at = `circle at ${x.toFixed(1)}px ${y.toFixed(1)}px`, [k0, k1] = fold ? ['#000', 'transparent'] : ['transparent', '#000'], mask = `radial-gradient(${at}, ${k0} ${(r - f).toFixed(1)}px, ${k1} ${r.toFixed(1)}px)`;
  pic.style.setProperty('mask-image', mask); pic.style.setProperty('-webkit-mask-image', mask);
  const px = (k: number) => (c + k * u).toFixed(1) + 'px';
  glow.style.background = `radial-gradient(${at}, rgba(127,208,255,0) ${px(-8)}, rgba(127,208,255,${(0.32 * a).toFixed(3)}) ${px(-0.7)}, rgba(255,251,240,${(0.95 * a).toFixed(3)}) ${px(0)}, rgba(255,233,138,${(0.6 * a).toFixed(3)}) ${px(0.5)}, rgba(255,200,74,0) ${px(4)})`;
}
/**
 * Out of XG, on the flat map that takes its place: the 3D map's last picture, seen from as high as the flat map is
 * (Map3D.leave()), is laid over it, and the ring of light closes it in on the marker.
 */
export function foldIn(sc: Phaser.Scene, s: Still) {
  const glow = veil(s.pic), calm = calmer();
  let t = 0, n = 0;
  const end = () => { sc.events.off('update', tick); s.pic.remove(); glow.remove(); };
  const tick = (_: number, dt: number) => {
    if (n++ < 2 || overlayOpen()) return; // once the flat map has been drawn under it
    if (!t && !calm) snd.xgFold();
    t += dt / 1000;
    if (t >= FOLD) end(); else ring(s, glow, t / FOLD, true, calm);
  };
  sc.events.on('update', tick); sc.events.once('shutdown', end);
}

type V = [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a: V): V => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
/** Where a chart point is on the planet (a unit vector), and its east, up and south there. */
function frameAt(u: number, v: number): [V, V, V] {
  const lon = (u - U0) / CPR, lat = -(v - V0) / CPR, cl = Math.cos(lat), sl = Math.sin(lat), co = Math.cos(lon), so = Math.sin(lon);
  return [[co, 0, -so], [cl * so, sl, cl * co], [sl * so, -cl, sl * co]];
}

/** Whether the 3D map can be made at once: its land takes about half a second to work out, the first time. */
export const map3dReady = landReady;
/** Work on the 3D map's land for about `ms` milliseconds; true once it can be made at once. */
export const prepare3d = landStep;

/** Draws into a canvas as the map's trails are drawn into Phaser's graphics (Map.ts), so they can be painted on the chart. */
export interface Painter { fillStyle(color: number, alpha?: number): Painter; fillCircle(x: number, y: number, r: number): Painter }
type Thing = Phaser.GameObjects.GameObject & { x: number; y: number; scaleX: number; scaleY: number; visible: boolean };
type Pt = { x: number; y: number };

/**
 * The world map drawn by the game's own 3D renderer (src/gfx3d), for XG graphics: the chart seen from orbit, with the
 * planet's air, cloud and sea over it. The scene keeps everything else: its nodes, trails, marker and tags are its own,
 * in chart units, and its HUD is untouched. Each frame this places the camera over the marker, and for the moment the
 * scene is drawn moves each of its things to where its point of the chart is seen (and puts it back afterwards, so the
 * scene's tweens and walks never know). The trails, names and pins are painted on the chart itself.
 * The 3D picture is drawn under Phaser's canvas, which is left clear while the map is shown.
 */
export class Map3D {
  eng: Engine; box!: HTMLDivElement; paintC: HTMLCanvasElement; pc: CanvasRenderingContext2D; hgt: Float32Array; tw: number; th: number; cw: number;
  things: { o: Thing; lift: number }[] = []; lifts = new Map<Phaser.GameObjects.GameObject, number>(); saved: number[] = [];
  t = 0; last = -1; sky = 0; tu: number; tv: number; f?: Frame; off = false; frames = 0; ms = 0;
  /** The camera: height (km), how far below the horizontal it looks, vertical field of view (degrees). */
  alt = 380; pitch = 31 * DEG; fov = 36;
  prev?: { tr: [number, number]; alt: number };
  // what the last frame's camera was, to place the scene's things
  camW: V = [0, 0, 0]; ax: [V, V, V] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; rt: V = [1, 0, 0]; up: V = [0, 1, 0]; fw: V = [0, 0, 1]; tan = 1; dT = 1; horY = 0;
  bg0: any;
  /** The trails to the nodes in the sky (skyTrail()), drawn where they are seen each frame rather than painted on the chart. */
  trails: { a: Pt; b: Pt; col: number; alpha: number; r: number }[] = []; trailG: Phaser.GameObjects.Graphics;
  /** The way in from the HD map, while it lasts (intro()): its picture, the ring of light over it, and the intro's clock. */
  xi?: Still & { glow?: HTMLElement; t: number; dive: boolean; calm: boolean; sound?: boolean };
  /** The way out to a flat map, while it lasts (leave()): how far the camera has climbed (s), whether it is still going, and what to do with the last picture. */
  xo?: { t: number; go: boolean; climb: boolean; done: (pic: HTMLCanvasElement) => void; shot?: boolean };
  constructor(public sc: MapScene, at: { x: number; y: number }) {
    const t0 = performance.now();
    this.eng = getEngine();
    this.tu = at.x; this.tv = Math.max(at.y, SKY + 40);
    // the land: its colour, and its height in km with the sea below zero, so the coast is where the height crosses it
    const L = landFields(), n = L.w * L.h, hgt = (this.hgt = new Float32Array(n)), hl = new Float32Array(n * 2), CW = (this.cw = L.w / L.R); this.tw = L.w; this.th = L.h; // CW: the land reaches past the chart's east edge
    for (let i = 0; i < n; i++) { const a = L.alb[i * 4 + 3] / 255; hgt[i] = -0.4 + (Math.max(L.hgt[i] * HS, 0.04) + 0.4) * a; hl[i * 2] = hgt[i]; hl[i * 2 + 1] = L.lake[i] / 255; }
    const { near, far } = coastFields(), coast = new Uint8Array(CW * MAPH * 2);
    for (let i = 0; i < CW * MAPH; i++) { coast[i * 2] = Math.round(near[i] * 255); coast[i * 2 + 1] = Math.round(far[i] * 255); }
    // what is painted on the chart: the names, pins and compass of the plain map (not those in its sky), and the names of the lands only this map has; the trails follow (painter())
    this.paintC = sheet(CW, MAPH, L.R, (c) => { c.save(); c.beginPath(); c.rect(0, SKY, CW, MAPH - SKY); c.clip(); drawMap(c, MAPW, MAPH, 4 | 64); c.restore(); });
    this.pc = this.paintC.getContext('2d')!;
    this.tex = { w: L.w, h: L.h, alb: L.alb, hgt: hl, cw: CW, ch: MAPH, coast, paint: this.paintC };
    // the Moon and Mars, as the plain map draws them, to hang in the sky
    for (const [key, x, y, w, h] of [['x3_moon', 430, 60, 64, 60], ['x3_mars', 764, 32, 40, 40]] as [string, number, number, number, number][]) {
      if (!sc.textures.exists(key)) sc.textures.addCanvas(key, sheet(w, h, D, (c) => { c.translate(w / 2 - x, h / 2 - y); drawMap(c, MAPW, MAPH, 2 | 4); }));
      sc.add.image(x, y, key).setScale(S).setDepth(1);
    }
    this.trailG = sc.add.graphics().setDepth(2.5); // over the rings, under the nodes
    this.ms = performance.now() - t0;
  }
  tex: MapTex;
  /** Something placed in chart units whose y is partly a screen offset above its node (a tag, a check mark): by how much. */
  lift<G extends Phaser.GameObjects.GameObject>(o: G, dy: number) { this.lifts.set(o, dy); return o; }
  /** The trails, painted on the chart: smaller dots than the plain map's (the camera comes closer than it does), and without their drop shadows (the sun lights this ground). */
  painter(): Painter {
    let shade = false;
    const c = this.pc, p: Painter = {
      fillStyle: (col, a = 1) => { shade = col === 0x0b0c12; c.fillStyle = `rgba(${(col >> 16) & 255},${(col >> 8) & 255},${col & 255},${a})`; return p; },
      fillCircle: (x, y, r) => { if (!shade) { c.beginPath(); c.arc(x, y, r * 0.5, 0, Math.PI * 2); c.fill(); } return p; },
    };
    return p;
  }
  /**
   * A trail with an end in the sky: it is not painted on the chart (whose sky is not ground), but drawn each frame from
   * where its ends are seen, rising from the ground like a launch, straight up and then over to the node above the
   * horizon. False, and nothing taken, when both its ends are on the ground.
   */
  skyTrail(a: Pt, b: Pt, col: number, alpha: number, r = 0.95) {
    if (a.y >= SKY && b.y >= SKY) return false;
    this.trails.push({ a, b, col, alpha, r }); return true;
  }
  /** The scene has made everything: hand the engine the chart, and start drawing. `things` is everything the main camera shows. */
  ready(things: Phaser.GameObjects.GameObject[]) {
    const sc = this.sc, t0 = performance.now();
    this.eng.setMap(this.tex);
    for (const o of things) if (o !== this.trailG && 'x' in o && 'scaleX' in o) this.things.push({ o: o as Thing, lift: this.lifts.get(o) || 0 });
    const box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;overflow:hidden;background:#05060c'; // under Phaser's canvas
    this.eng.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; box.appendChild(this.eng.canvas);
    document.getElementById('stage')!.appendChild(box); this.fit(); this.eng.cut(); this.eng.setPatch(null);
    const r = sc.game.renderer as any; this.bg0 = r.config?.backgroundColor; if (r.config) r.config.backgroundColor = new Phaser.Display.Color(0, 0, 0, 0);
    sc.game.canvas.style.background = 'transparent';
    const place = () => this.place(), back = () => this.restore(), draw = () => this.present();
    sc.events.on('prerender', place); sc.events.on('render', back); sc.game.events.on('postrender', draw);
    sc.events.once('shutdown', () => {
      sc.events.off('prerender', place); sc.events.off('render', back); sc.game.events.off('postrender', draw);
      box.remove(); this.off = true; if (r.config && this.bg0) r.config.backgroundColor = this.bg0; sc.game.canvas.style.background = '';
    });
    this.ms += performance.now() - t0;
    (window as any).__map3d = this; // for checking it by hand: the timings, the camera
  }
  /**
   * Come in from the HD map, whose last picture is laid over this one: the camera starts where the HD map's was, looking
   * straight down on the chart at the HD map's scale, so the two line up. A ring of light opens the picture from the
   * marker outward onto the planet, and the camera comes down out of orbit and tilts up to its own place (step()).
   */
  intro(s: Still) {
    const glow = veil(s.pic);
    // a node in the sky: the HD map shows it in its sky, as this map does above the horizon, so the camera starts in its own place, looking up to it, and only the ring plays
    const sky = 1 - Phaser.Math.SmoothStep(this.sc.marker.y + 5, SKY - 25, SKY + 15), calm = calmer();
    if (sky > 0.5) this.sky = sky;
    this.xi = { ...s, glow, t: 0, dive: sky <= 0.5 && !calm, calm };
    this.sc.events.once('shutdown', () => { s.pic.remove(); glow.remove(); });
  }
  /** The ring over the HD map's picture: the picture is gone inside it, and its edge is a band of light; at the corners both go. */
  private reveal() {
    const xi = this.xi!, g = xi.glow; if (!g) return;
    if (xi.t > 0 && !xi.sound) { xi.sound = true; if (!xi.calm) snd.xg(); }
    const p = xi.t / RING; if (p >= 1) { xi.pic.remove(); g.remove(); xi.glow = undefined; return; }
    ring(xi, g, p, false, xi.calm);
  }
  /**
   * Out to a flat map (go), the way in backwards: the camera climbs back up to look straight down from as high as the
   * flat map is seen from, over where its camera will look (MapScene.flatView()), and once there, with the marker
   * standing still, hands `done` a picture of the map as it is, the 3D picture with the scene over it, for the flat map
   * to close in on the marker (foldIn()). On a node in the sky, or with less motion asked for, the camera stays where it
   * is. Not go: the player came back round to XG before the picture was taken, so the camera comes back down.
   */
  leave(go: boolean, done: (pic: HTMLCanvasElement) => void) {
    if (this.xo) { this.xo.go = go; return; }
    if (!go) return;
    const calm = calmer(), climb = this.sky <= 0.5 && !calm, xi = this.xi;
    let t = 0;
    if (xi?.dive) { t = (1 - clamp((xi.t - DIVE0) / DIVE, 0, 1)) * CLIMB; xi.dive = false; } // on the way in still: back up from where the camera has got to
    this.xo = { t, go, climb, done };
    if (climb) snd.xgUp();
  }
  fit() {
    const box = this.box, r = this.sc.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr));
    this.eng.resize(Math.max(320, r.width * dpr * k), Math.max(180, r.height * dpr * k));
  }
  /** How high the ground stands at a chart point, km (0 at sea). */
  ground(u: number, v: number) {
    const R = this.tw / this.cw, x = clamp(u * R, 0, this.tw - 1.001), y = clamp(v * R, 0, this.th - 1.001), xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * this.tw + xi, h = this.hgt;
    return Math.max(0, h[i] * (1 - fx) * (1 - fy) + h[i + 1] * fx * (1 - fy) + h[i + this.tw] * (1 - fx) * fy + h[i + this.tw + 1] * fx * fy);
  }
  /** Follow the marker, and set up this frame's camera. */
  step() {
    const sc = this.sc, now = sc.time.now, dt = this.last < 0 ? 1 / 60 : clamp((now - this.last) / 1000, 1e-3, 0.1); this.last = now; this.t += dt;
    const m = sc.marker, gu = m.x, gv = Math.max(m.y + 5, SKY + 40), k = 1 - Math.exp(-dt * 5); // the marker's feet stand 5 units above its node
    this.tu += (gu - this.tu) * k; this.tv += (gv - this.tv) * k;
    const up = 1 - Phaser.Math.SmoothStep(m.y + 5, SKY - 25, SKY + 15); this.sky += (up - this.sky) * (1 - Math.exp(-dt * 3)); // a node in the sky: the camera looks up to it
    this.tan = Math.tan((this.fov * DEG) / 2);
    // where the camera looks from and at: its own place, or on the way between it and the flat map's, straight above (intro(), leave()):
    // q of the way down from there, over `via`, where the flat map's camera looks
    let alt = this.alt, pitch = this.pitch, lu = this.tu, lv = this.tv, sky = this.sky, hd = 0, q = 1, via: Pt | undefined; // hd: how far the picture is graded toward the flat map's
    const xi = this.xi, xo = this.xo;
    if (xi) {
      if (this.frames >= 3 && !overlayOpen()) xi.t += dt; // the clock starts once the 3D picture under the HD one has settled
      this.reveal();
      const s = xi.t - DIVE0;
      if (xi.dive) { q = clamp(s / DIVE, 0, 1); via = xi.from; }
      if (s >= (xi.dive ? DIVE : RING - DIVE0)) this.xi = undefined;
    }
    if (xo) {
      if (!overlayOpen()) xo.t = clamp(xo.t + (xo.go ? dt : -dt), 0, CLIMB);
      if (xo.climb) { q = 1 - xo.t / CLIMB; via = sc.flatView().from; }
      if (!xo.go && xo.t <= 0) this.xo = undefined;
    }
    if (via && q < 1) {
      const e = smooth(0, 0.9, q), tilt = smooth(0.12, 1, q), top = (K * PY) / (2 * ZOOM * this.tan); // top: the height the chart is seen at the flat map's scale from
      alt = top * Math.pow(this.alt / top, e); pitch = TOP + (this.pitch - TOP) * tilt; sky *= tilt;
      const pan = clamp(1 - ((1 - e) * alt * Math.sin(TOP)) / (top * Math.sin(pitch)), 0, 1); // as the camera comes nearer the ground swells: the look moves over faster, so the marker comes steadily in to the middle rather than out first
      lu = via.x + (this.tu - via.x) * pan; lv = via.y + (this.tv - via.y) * pan; hd = 1 - tilt;
    }
    const back = alt / Math.tan(pitch) / K, cu = lu, cv = lv + back, ax = (this.ax = frameAt(cu, cv)), [E, U, Sz] = ax;
    const camW = (this.camW = mul(U, RG + alt)), tgt = mul(frameAt(lu, lv)[1], RG + this.ground(lu, lv)), rel = sub(tgt, camW);
    const at: V = norm([dot(rel, E), dot(rel, U), dot(rel, Sz)]), side = norm(cross(at, [0, 1, 0])), a = sky * 24 * DEG;
    const fw = (this.fw = norm(sub(mul(at, Math.cos(a)), mul(cross(at, side), Math.sin(a))))), look: V3 = mul(fw, 1e6), rt = (this.rt = norm(cross(fw, [0, 1, 0]))); this.up = cross(rt, fw);
    this.dT = Math.hypot(rel[0], rel[1], rel[2]);
    const dip = Math.acos(RG / (RG + alt)), above = -dip - Math.asin(fw[1]); this.horY = (PY / 2 - (Math.tan(above) / this.tan) * (PY / 2)) / ZOOM; // where the horizon is on the screen, in the main camera's units
    const tr: [number, number] = [cu * K - 600, cv * K - 900], p = this.prev || { tr, alt };
    this.prev = { tr, alt };
    this.f = {
      time: this.t, cam: [0, 0, 0], look, fov: this.fov, roll: 0, shake: 0, alt, travel: tr,
      drop: (-(alt - p.alt) * 1000) / dt, speed: [(tr[0] - p.tr[0]) / dt, (tr[1] - p.tr[1]) / dt],
      sun: norm([-0.5, 0.62, -0.6]), body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0],
      chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 1, 0, 0], ship: null, exposure: 0.34 - 0.1 * hd, flash: 0,
      grade: [0.3, 1.16 + 0.19 * hd, 1, 0.3], // seen from straight above the planet is paler than the HD map: darker, richer and less cloudy, it matches it better
      map: { globe: [...E, ...U, ...Sz], chart: [U0, V0, CPR, K], size: [this.cw, MAPH, HMAX, BUMP], paint: [2.6, 0, 0, 0], wx: [0.3 - 0.4 * hd, 0.6 + 0.25 * hd, 0, 0] },
    };
  }
  /** Where a chart point (at a height, km) is seen: in the main camera's units, and how much nearer or farther than the marker it is. */
  project(u: number, v: number, h: number) {
    const p = sub(mul(frameAt(u, v)[1], RG + h), this.camW), [E, U, Sz] = this.ax, q: V = [dot(p, E), dot(p, U), dot(p, Sz)];
    const z = dot(q, this.fw); if (z < 1) return undefined;
    return { x: (PX / 2 + (dot(q, this.rt) / (z * this.tan)) * (PY / 2)) / ZOOM, y: (PY / 2 - (dot(q, this.up) / (z * this.tan)) * (PY / 2)) / ZOOM, k: clamp(this.dT / z, 0.72, 1.3) };
  }
  /** Where a chart point is seen: on the ground, or, above the chart's sky line, in the plain map's sky fitted into what the camera sees over the horizon. */
  seen(u: number, v: number) {
    if (v >= SKY) return this.project(u, v, this.ground(u, v));
    const s = this.project(u, SKY, 0);
    return s && { x: s.x, y: this.horY - 4 - ((SKY - v) / SKY) * Math.max(this.horY - 26, 6), k: 1 };
  }
  /** Just before the scene is drawn: move its things to where they are seen, and draw the trails to the sky between them. */
  place() {
    if (this.off) return;
    this.step();
    const sv = this.saved; sv.length = 0;
    for (const { o, lift } of this.things) {
      sv.push(o.x, o.y, o.scaleX, o.scaleY, o.visible ? 1 : 0);
      const s = this.seen(o.x, o.y - lift);
      if (!s) { o.visible = false; continue; }
      o.x = s.x; o.y = s.y + lift * s.k; o.scaleX *= s.k; o.scaleY *= s.k;
    }
    const g = this.trailG.clear();
    for (const { a, b, col, alpha, r } of this.trails) {
      const pa = this.seen(a.x, a.y), pb = this.seen(b.x, b.y); if (!pa || !pb) continue;
      // from the end on the ground (if one is) straight up, then over toward the end in the sky; between two in the sky, a low arch
      const up = a.y >= SKY ? [pa, pb] : b.y >= SKY ? [pb, pa] : undefined, [p, q] = up || [pa, pb];
      const c = up ? { x: p.x, y: q.y + (p.y - q.y) * 0.3 } : { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - Math.hypot(q.x - p.x, q.y - p.y) * 0.12 };
      const at = (t: number) => { const u = 1 - t; return { x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, y: u * u * p.y + 2 * u * t * c.y + t * t * q.y }; };
      let len = 0; for (let k = 1, o: Pt = p; k <= 16; k++) { const n = at(k / 16); len += Math.hypot(n.x - o.x, n.y - o.y); o = n; }
      // about as far apart as the dots painted on the ground. Looking up at a node in the sky, the ground end of a trail is seen far off
      // the screen and the curve runs to tens of thousands of units: draw only the dots on the screen, or the map stalls on them
      const n = clamp(Math.round(len / 4.5), 3, 20000), X1 = PX / ZOOM + 8, Y1 = PY / ZOOM + 8;
      for (let k = 1; k < n; k++) {
        const t = k / n, d = at(t), sz = p.k + (q.k - p.k) * t;
        if (d.x < -8 || d.y < -8 || d.x > X1 || d.y > Y1) continue;
        g.fillStyle(col, alpha * 0.22).fillCircle(d.x, d.y, 2.1 * r * sz); g.fillStyle(col, alpha).fillCircle(d.x, d.y, 0.9 * r * sz);
      }
    }
  }
  /** Just after: put them back, for the scene's own logic and tweens. */
  restore() {
    const sv = this.saved; if (!sv.length) return;
    this.things.forEach(({ o }, i) => { o.x = sv[i * 5]; o.y = sv[i * 5 + 1]; o.scaleX = sv[i * 5 + 2]; o.scaleY = sv[i * 5 + 3]; o.visible = !!sv[i * 5 + 4]; });
    sv.length = 0;
  }
  present() {
    if (this.off || !this.f) return;
    this.fit();
    if (overlayOpen() && this.frames > 40) return; // a card is over the map: the picture stands still under it
    this.eng.render(this.f); this.frames++;
    const xo = this.xo; // on the way out, up where the flat map is seen from: the picture just drawn, with the scene's over it (both canvases still hold this frame)
    if (xo?.go && !xo.shot && (!xo.climb || xo.t >= CLIMB) && !this.sc.moving && !overlayOpen()) {
      const g = this.sc.game.canvas, c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = g.width; c.height = g.height;
      x.drawImage(g, 0, 0);
      if (!x.getImageData(10 * D, (H - 8) * D, 1, 1).data[3]) return; // Phaser's canvas is empty (the HUD's panel is always on it): this step drew nothing, so the next
      x.globalCompositeOperation = 'destination-over'; x.drawImage(this.eng.canvas, 0, 0, c.width, c.height); xo.shot = true; xo.done(c);
    }
  }
}
