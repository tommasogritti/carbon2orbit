import Phaser from 'phaser';
import { W, H, T, held, just, finish, cam, xgOn, hifiOn, who, save } from '../core';
import { snd, music, stopLoops, loop, Loop } from '../audio';
import type { LevelDef } from '../content';
import { D, C2, line, poly, lg, rg, el, rng, drawPeter } from '../art';
import { hifi, HiFi, texAt } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { EyesModel, Scenario, Photo, V2, EDGE_N } from '../eyes/model';
import { paintLand } from '../eyes/land';
import { Feed, makeFeed, drawFeed, thumb } from '../eyes/view2d';
import { PointerTool } from './pointer';
import { Eyes3D } from './eyes3d';

const AUTO = new URLSearchParams(location.search).has('auto');
const clamp = Phaser.Math.Clamp;
const FX0 = 62, FX1 = 258, FY0 = 16.5, FY1 = 163.5;       // the picture's brackets on the screen (the rules' FRAME_X, FRAME_Y about the middle)
const AMBER = '#ffcf6b', DIM = '#b9c4dc', GREEN = '#7fe08a', RED = '#ff7a5c';
type Img = Phaser.GameObjects.Image; type Gfx = Phaser.GameObjects.Graphics; type Txt = Phaser.GameObjects.Text;
/** The phone's layout: the whole of it, its map and (on the hill) its red button. A third of the screen while the tube is
 *  aimed; small and see-through beside the picture after, so the picture keeps nearly all of the screen. */
const PHONE = { aim: { x: 220, y: 8, w: 96, h: 150, map: [224, 20, 88, 88] as const, btn: [268, 147] as const }, fly: { x: 270, y: 8, w: 47, h: 59, map: [271.5, 17, 44, 44] as const } };
const DIAL_R = 9, WIND_C = [FX0 + 13, FY1 - 13] as const, SWING_C = [FX0 + 37, FY1 - 13] as const;   // the two dials, in the bottom-left corner of the brackets

/**
 * Eyes over the hill (mechanic `eyes`, spec §10.27): Instant Eyes, a camera on a rocket fired from a hand-held tube. The
 * player leans the tube on a hilltop and fires it; the camera comes down under its parachute for about two minutes,
 * drifting with the wind and swinging, and the player points it and takes pictures: the fire's edge all round for the
 * phone's map, then the crew on the far side and a way out for them that is clear of fire and smoke. The wind turns.
 *
 * The rules are src/eyes/model.ts, the same in every tier. SD and HD draw the picture in 2D through the rules' own camera
 * (src/eyes/view2d.ts) and the launch as a side view of the hilltop; XG draws both in 3D under Phaser's canvas
 * (scenes/eyes3d.ts, gfx3d/eyes.ts). The HUD (brackets, instruments, phone) is Phaser's in every tier.
 */
export class EyesScene extends Phaser.Scene {
  def!: LevelDef; p!: Scenario; m!: EyesModel;
  hf?: HiFi; x3?: Eyes3D; ptr?: PointerTool; feed?: Feed; feedTex?: Phaser.Textures.CanvasTexture; feedImg?: Img;
  side!: Phaser.GameObjects.Container; tube!: Gfx; fx!: Gfx; peter!: Img; plume: Img[] = []; glowP: Img[] = []; trailP: Img[] = []; paintMs = 0;
  hud!: Gfx; mapG!: Gfx; mapM!: Gfx; mapR = ''; mini!: Img; thumbC!: HTMLCanvasElement; thumbTex!: Phaser.Textures.CanvasTexture; thumbImg!: Img; cover!: Phaser.GameObjects.Rectangle;
  tx: Record<string, Txt> = {};
  coach = 0; t = 0; flash = 0; ended = false; landT = 0; photo?: Photo; photoT = -9; call = ''; callT = -9; said = new Set<string>(); outT = -1;
  botLean: V2 = [0, 0]; plan?: { aim: V2; shoot: boolean }; planT = -9; pressT = -1; pressX = 0; pressY = 0;
  wind?: Loop; mapC: V2 = [0, 0]; mapS = 1000; drift: [number, number, number][] = []; driftT = -1;
  constructor() { super('Eyes'); }
  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    return {
      title: 'Eyes over the hill',
      rows: [
        ['← → ↑ ↓', 'On the hill: lean the tube. Under the parachute: point the camera (up is north)'],
        ['Space', 'Fire the rocket; then take a picture'],
        ['Enter', 'Fire the rocket; then point the camera straight down again'],
        ['Mouse or finger', 'On the hill: click or tap the phone’s map where the parachute should open, and the red button to fire. Under it: the camera turns towards the pointer (drag a finger); a click or a tap takes a picture'],
      ],
      note: 'A picture maps the stretches of the fire’s edge inside the brackets, if they are not under smoke and the camera is not mid-swing (the swing dial green); each picture says what it mapped, or why not, and they flash on the phone. Lower down, a picture can tell whether a track is clear (below 600 m) and make out people (below 520 m). Find the crew, then a way out for them that is clear of fire and smoke. The wind will turn.',
    };
  }
  init(d: { def: LevelDef }) {
    this.def = d.def; this.p = d.def.params as unknown as Scenario;
    Object.assign(this, { coach: AUTO || save.done[d.def.id] ? 0 : 1, t: 0, flash: 0, ended: false, landT: 0, photo: undefined, photoT: -9, call: '', callT: -9, said: new Set(), outT: -1, plan: undefined, planT: -9, pressT: -1, driftT: -1, x3: undefined, hf: undefined, feed: undefined, tx: {} });
  }
  create() {
    cam(this); stopLoops(); this.cameras.main.setBackgroundColor('#0b0d12');
    const m = (this.m = new EyesModel(this.p));
    if (AUTO) this.botLean = m.botLean();
    // the phone's map: the land round the fire, the launch and the crew
    { const xs = [this.p.launch[0], this.p.crew[0], this.p.fire.c[0] - this.p.fire.a, this.p.fire.c[0] + this.p.fire.a], zs = [this.p.launch[1], this.p.crew[1], this.p.fire.c[1] - this.p.fire.a, this.p.fire.c[1] + this.p.fire.a];
      this.mapC = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]; this.mapS = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) * 1.18; }
    // XG: the hill and the country drawn in 3D under Phaser's canvas; if the program cannot be built, HD as before
    if (xgOn() && can3d()) try { this.x3 = new Eyes3D(this, m); } catch (e) { console.error(e); this.x3 = undefined; }
    const hd = !this.x3 && hifiOn();
    if (!this.x3) {
      // the land painted twice: all of it coarsely, the part the level is played over finely (src/eyes/land.ts)
      const t0 = performance.now(), L = m.land, whole: [number, number, number] = [-L.half, -L.half, 2 * L.half];
      const box: [number, number, number] = [this.mapC[0] - this.mapS * 0.62, this.mapC[1] - this.mapS * 0.62, this.mapS * 1.24];
      this.feed = makeFeed(paintLand(L, hd ? 768 : 512), paintLand(L, hd ? 2048 : 1280, box), whole, box, hd ? 4 : 2.5, hd);
      this.paintMs = performance.now() - t0;
      if (this.textures.exists('eyes_feed')) this.textures.remove('eyes_feed');
      this.feedTex = this.textures.addCanvas('eyes_feed', this.feed.c)!;
      this.feedImg = this.add.image(0, 0, 'eyes_feed').setOrigin(0).setDisplaySize(W, H).setVisible(false);
      this.buildSide(hd);
    }
    this.miniMap();
    this.buildHud();
    if (!this.x3) {
      this.hf = hifi(this, LOOKS.eyes);
      this.hf?.tag({ feed: this.feedImg!, side: this.side });
      this.hf?.ready({ hud: this.hudList() });
    } else this.x3.ready();
    this.ptr = new PointerTool(this);
    this.wind = loop('hiss'); this.wind.set(0.05, 0.3);
    music.play('heli', 1);
    this.say(AUTO ? 'Leaning the tube so the drift crosses the fire' : 'Lean the tube: the dotted line is where the camera will drift. Space fires it', 99);
    const plate = who(this, this.def, 4, 4);
    if (this.hf) this.hf.hud(...plate);
    (window as any).__eyes = this; // for checking by hand: the model, shot()
  }

  // ------------------------------------------------------------------ the hilltop, from the side (SD and HD)
  buildSide(hd: boolean) {
    const res = hd ? D : 2, key = 'eyes_side' + res;
    if (!this.textures.exists(key)) texAt(this, key, W, H * 2, res, (c) => sideBg(c));
    if (!this.textures.exists('eyes_peter')) texAt(this, 'eyes_peter', 24, 34, D, (c) => drawPeter(c, 0.12, '', 0.55));
    if (!this.textures.exists('eyes_puff')) texAt(this, 'eyes_puff', 16, 16, 4, (c) => { c.fillStyle = rg(c, 8, 8, 0, 8, [0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']); c.fillRect(0, 0, 16, 16); });
    const bg = this.add.image(0, -H, key).setOrigin(0).setScale(1 / res);
    const puff = (add = false) => { const o = this.add.image(0, 0, 'eyes_puff').setScale(0.25).setVisible(false); if (add) o.setBlendMode(Phaser.BlendModes.ADD); return o; };
    this.plume = Array.from({ length: 44 }, () => puff()); this.glowP = Array.from({ length: 16 }, () => puff(true)); this.trailP = Array.from({ length: 7 }, () => puff());
    this.fx = this.add.graphics(); this.peter = this.add.image(104, 171, 'eyes_peter').setOrigin(0.5, 1).setScale(54 / 34 / D);
    this.tube = this.add.graphics();
    this.side = this.add.container(0, 0, [bg, ...this.glowP, ...this.plume, this.fx, this.peter, this.tube, ...this.trailP]);
  }
  /** The side view this frame: the plume and the fire across the valley, the tape on the waratah, the tube and its rocket. */
  drawSide() {
    const m = this.m, g = this.fx, t = this.t, w = m.windDir(Math.max(0, m.tl)), lean = m.lean, ph = m.phase;
    const ct = ph === 'climb' ? m.tl : ph === 'aim' ? -1 : 99;
    // the view tilts up after the rocket: the picture follows its trail
    const up = ct < 0 ? 0 : 150 * Phaser.Math.Easing.Cubic.InOut(clamp((ct - 0.25) / 2.2, 0, 1));
    this.side.y = up; g.clear();
    // the smoke from the fire across the valley: a plume rising and leaning with the wind (east is right; north is away, which flattens it)
    const fx0 = 110, fy0 = 102, lean2 = w[0] * 1.3, flat = clamp(-w[1], 0, 1);
    this.plume.forEach((o, i) => {
      const k = (i / this.plume.length + t * 0.035) % 1, src = (i * 37) % 9 - 4, x = fx0 + src * 6 + lean2 * 170 * k + Math.sin(i * 2.1 + t * 0.4) * 9 * k, y = fy0 - (70 + 150 * (1 - flat * 0.4)) * Math.pow(k, 0.75) - 3;
      const r = 7 + 58 * k, a = 0.62 * Math.min(1, k * 8) * (1 - k) ** 0.7, sh = i % 4 ? 0x9b9085 : 0x6d635b;
      o.setVisible(true).setPosition(x, y).setScale(r / 32).setTint(sh).setAlpha(a);
    });
    // the edge burning on the far slope: a glow, and flames that flicker
    this.glowP.forEach((o, i) => { const x = 72 + i * 5.4 + Math.sin(i * 7.3) * 2, y = 103.5 + Math.sin(i * 1.7) * 1.2, f = 0.55 + 0.45 * Math.sin(t * 9 + i * 2.7) * Math.sin(t * 5.1 + i);
      o.setVisible(true).setPosition(x, y).setScale((3.2 + f * 2) / 32).setTint(f > 0.7 ? 0xffb050 : 0xff5a14).setAlpha(0.55 + 0.4 * f); });
    for (let i = 0; i < 22; i++) { const x = 73 + i * 4 + Math.sin(i * 5.1) * 2, f = 0.5 + 0.5 * Math.sin(t * 13 + i * 3.1), h = 1.2 + 2.4 * f; g.fillStyle(i % 3 ? 0xffb347 : 0xffe08a, 0.85); g.fillTriangle(x - 0.7, 104 + Math.sin(i) * 1.2, x + 0.7, 104 + Math.sin(i) * 1.2, x + Math.sin(t * 7 + i) * 0.5, 104 + Math.sin(i) * 1.2 - h); }
    // the waratah's orange tape, streaming with the wind (its length across the picture: how much of the wind blows across)
    const tx = 236, ty = 141, flap = Math.sin(t * 11) * 1.6 + Math.sin(t * 17.3) * 0.8, len = 6 + 9 * Math.abs(w[0]), sg = Math.sign(w[0] || 1);
    g.fillStyle(0x2a2c30, 1).fillRect(tx - 0.6, ty - 1, 1.2, 32); g.fillStyle(0x3a3d42, 1).fillRect(tx - 1.2, ty - 1.6, 2.4, 1);
    g.fillStyle(0xff7b1c, 1); g.beginPath(); g.moveTo(tx, ty);
    for (let i = 1; i <= 8; i++) { const k = i / 8; g.lineTo(tx + sg * len * k, ty + 0.3 + Math.sin(t * 9 + k * 5) * flap * k * 0.6 + k * 2 * (1 - Math.abs(w[0]))); }
    for (let i = 8; i >= 0; i--) { const k = i / 8; g.lineTo(tx + sg * len * k, ty + 1.5 + Math.sin(t * 9 + k * 5 - 0.4) * flap * k * 0.6 + k * 2 * (1 - Math.abs(w[0]))); }
    g.closePath(); g.fillPath();
    // the tube in Peter's hands: leant east (right) and north (away, which shortens it)
    const tg = this.tube; tg.clear();
    const ang = Math.atan(lean[0]), away = Math.atan(-lean[1]), L = 9 * Math.cos(away) + 2.5, bx = 114, by = 150;
    const dx = Math.sin(ang), dy = -Math.cos(ang), ex = bx + dx * L, ey = by + dy * L, nx = -dy * 1.5, ny = dx * 1.5;
    if (ct < 0.6) {
      tg.fillStyle(0x15161a, 1).fillPoints([{ x: bx + nx, y: by + ny }, { x: ex + nx, y: ey + ny }, { x: ex - nx, y: ey - ny }, { x: bx - nx, y: by - ny }], true);
      tg.fillStyle(0x34363c, 1).fillPoints([{ x: bx + nx * 0.5, y: by + ny * 0.5 }, { x: ex + nx * 0.5, y: ey + ny * 0.5 }, { x: ex + nx * 0.2, y: ey + ny * 0.2 }, { x: bx + nx * 0.2, y: by + ny * 0.2 }], true); // a highlight down its length
      tg.fillStyle(0xb9c0c8, 1).fillPoints([{ x: bx + nx * 1.1, y: by + ny * 1.1 }, { x: bx + nx * 1.1 + dx * 2, y: by + ny * 1.1 + dy * 2 }, { x: bx - nx * 1.1 + dx * 2, y: by - ny * 1.1 + dy * 2 }, { x: bx - nx * 1.1, y: by - ny * 1.1 }], true);
      tg.fillPoints([{ x: ex + nx * 1.1, y: ey + ny * 1.1 }, { x: ex + nx * 1.1 - dx * 1.6, y: ey + ny * 1.1 - dy * 1.6 }, { x: ex - nx * 1.1 - dx * 1.6, y: ey - ny * 1.1 - dy * 1.6 }, { x: ex - nx * 1.1, y: ey - ny * 1.1 }], true);
      tg.fillStyle(0xe0241b, 1).fillCircle(bx + dx * 3.6 + nx * 0.9, by + dy * 3.6 + ny * 0.9, 0.7);   // the red button
    }
    // the rocket, and a brief puff at the muzzle that the wind takes (no trail: the sources call it smokeless, or a puff)
    const k = clamp(ct / 0.9, 0, 1), d = 1400 * k * k;
    this.trailP.forEach((o, i) => {
      if (ct < 0 || ct > 2.5) return void o.setVisible(false);
      const age = Math.max(0, ct - i * 0.02), out = 1.5 + i * 1.6 * (1 - Math.exp(-age * 5)), px = ex + dx * out + w[0] * age * 6, py = ey + dy * out - age * 2;
      o.setVisible(true).setPosition(px, py).setScale((1.6 + age * 4) / 32).setTint(0xe9e5de).setAlpha(0.7 * Math.exp(-age * 1.6) * (1 - i * 0.1));
    });
    if (ct >= 0 && ct < 99) {
      if (k < 1) { const rx = ex + dx * d, ry = ey + dy * d; tg.fillStyle(0xfff1c0, 1).fillCircle(rx - dx * 1.2, ry - dy * 1.2, 1.4); tg.fillStyle(0x15161a, 1).fillCircle(rx + dx * 0.4, ry + dy * 0.4, 1); }
      if (ct < 0.25) { tg.fillStyle(0xffe6a8, 0.8 * (1 - ct / 0.25)); tg.fillCircle(ex, ey, 6); }
    }
  }

  // ------------------------------------------------------------------ the HUD
  miniMap() {
    const m = this.m, key = 'eyes_mini';
    if (this.textures.exists(key)) this.textures.remove(key);
    const N = 200, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!, img = g.createImageData(N, N), d = img.data, L = m.land;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = this.mapC[0] + ((i + 0.5) / N - 0.5) * this.mapS, z = this.mapC[1] + ((j + 0.5) / N - 0.5) * this.mapS, o = (j * N + i) * 4;
      const h = L.h(x, z), sc = L.c(x, z, 0) + L.c(x, z, 1) + L.c(x, z, 2), e = 6, sl = (L.h(x + e, z) - L.h(x - e, z) + L.h(x, z + e) - L.h(x, z - e)) * 0.9;
      let r = 46 + h * 0.08 - sl, gg = 54 + h * 0.07 - sl, b = 50 + h * 0.05 - sl; const v = Math.min(1, sc); r -= 14 * v; gg -= 4 * v; b -= 12 * v;
      if (L.d(x, z, 1) < 6) { r = 50; gg = 92; b = 120; } if (L.d(x, z, 0) < 4 || L.d(x, z, 3) < 5) { r = 150; gg = 142; b = 120; } if (L.d(x, z, 2) < 6) { r = 120; gg = 100; b = 78; }
      d[o] = r; d[o + 1] = gg; d[o + 2] = b; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.textures.addCanvas(key, cv);
  }
  /** A world point on the phone's map, in screen units. */
  mp(x: number, z: number, r: readonly number[]): [number, number] { return [r[0] + ((x - this.mapC[0]) / this.mapS + 0.5) * r[2], r[1] + ((z - this.mapC[1]) / this.mapS + 0.5) * r[3]]; }
  /** The world point under a screen point on the phone's map. */
  pm(sx: number, sy: number, r: readonly number[]): V2 { return [this.mapC[0] + ((sx - r[0]) / r[2] - 0.5) * this.mapS, this.mapC[1] + ((sy - r[1]) / r[3] - 0.5) * this.mapS]; }
  buildHud() {
    const s = this, f = (x: number, y: number, str: string, col = '#ffffff', size = 4.4, wt = '600') => T(s, x, y, str, col, size, wt).setDepth(52);
    this.hud = this.add.graphics().setDepth(50);
    this.mini = this.add.image(0, 0, 'eyes_mini').setOrigin(0).setDepth(50.5);
    this.mapG = this.add.graphics().setDepth(51); this.mapM = this.make.graphics({}, false); this.mapG.setMask(this.mapM.createGeometryMask());
    this.thumbC = document.createElement('canvas'); this.thumbC.width = 160; this.thumbC.height = 120;
    { const g = this.thumbC.getContext('2d')!; g.fillStyle = '#05070b'; g.fillRect(0, 0, 160, 120); }
    if (this.textures.exists('eyes_thumb')) this.textures.remove('eyes_thumb');
    this.thumbTex = this.textures.addCanvas('eyes_thumb', this.thumbC)!;
    this.thumbImg = this.add.image(0, 0, 'eyes_thumb').setOrigin(0).setDepth(51).setVisible(false);
    this.cover = this.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0).setDepth(49);
    const t = this.tx;
    t.call = f(160, 4.5, '', AMBER, 5, '600').setOrigin(0.5, 0).setStroke('#000000', 1.4).setWordWrapWidth(300);
    t.alt = f(0, 0, '', '#ffffff', 5.6, '700').setOrigin(1, 0.5).setStroke('#000000', 1.2);
    t.k600 = f(0, 0, 'TRACKS', DIM, 3.2, '700').setOrigin(1, 0.5).setStroke('#000000', 1); t.k450 = f(0, 0, 'PEOPLE', DIM, 3.2, '700').setOrigin(1, 0.5).setStroke('#000000', 1);
    t.wind = f(WIND_C[0], WIND_C[1] + DIAL_R + 1.2, '', '#ffffff', 3.2, '700').setOrigin(0.5, 0).setStroke('#000000', 1);
    t.swing = f(SWING_C[0], SWING_C[1] + DIAL_R + 1.2, '', '#ffffff', 3.2, '700').setOrigin(0.5, 0).setStroke('#000000', 1);
    t.stats = f(160, FY1 + 3, '', '#ffffff', 3.6, '700').setOrigin(0.5, 0).setStroke('#000000', 1.2);
    t.ph = f(0, 0, 'INSTANT EYES', '#ffffff', 3.6, '700'); t.st = f(0, 0, '', '#ffffff', 3.4, '600').setLineSpacing(1.2).setWordWrapWidth(PHONE.aim.map[2]);
    t.news = f(160, FY0 + 4, '', '#ffffff', 4.2, '700').setOrigin(0.5, 0).setBackgroundColor('rgba(6,9,16,0.6)').setPadding(3, 1, 3, 1);
    t.big = f(160, 84, '', '#ffffff', 9, '700').setOrigin(0.5).setStroke('#000000', 2);
    t.fire = f(0, 0, 'FIRE', '#ffffff', 4.4, '700').setOrigin(0.5);
  }
  hudList() { return [this.hud, this.mini, this.mapG, this.thumbImg, this.cover, ...Object.values(this.tx)]; }
  say(s: string, hold = 4) { this.call = s; this.callT = this.t + hold; }
  /** Once only: a call, with a sound. */
  once(key: string, s: string, hold = 4.5, sound?: () => void) { if (this.said.has(key)) return; this.said.add(key); this.say(s, hold); sound?.(); }

  // ------------------------------------------------------------------ the loop
  update(_t: number, dms: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, dms / 1000), m = this.m; this.t += dt; this.flash = Math.max(0, this.flash - dt * 3);
    const ix = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), iy = (held('down') ? 1 : 0) - (held('up') ? 1 : 0), ptr = this.ptr!;
    ptr.keys(ix, iy);
    const tap = ptr.tap();
    if (tap) { this.pressT = this.t; this.pressX = ptr.x; this.pressY = ptr.y; }
    if (m.phase === 'aim') {
      if (AUTO) {
        const dx = this.botLean[0] - m.lean[0], dz = this.botLean[1] - m.lean[1];
        m.steerLean(Math.abs(dx) > 0.004 ? clamp(dx / 0.04, -1, 1) : 0, Math.abs(dz) > 0.004 ? clamp(dz / 0.04, -1, 1) : 0, dt);
        if (this.t > 2.2 && Math.hypot(dx, dz) < 0.012) this.fire();
      } else {
        m.steerLean(ix, iy, dt);
        const r = PHONE.aim.map;
        if (ptr.down && ptr.x >= r[0] && ptr.x <= r[0] + r[2] && ptr.y >= r[1] && ptr.y <= r[1] + r[3]) { // the map: the parachute should open there
          const [x, z] = this.pm(ptr.x, ptr.y, r), w = m.windDir(0), L = this.p.launch, c = this.p.climb;
          m.setLean([(x - L[0] + 30 * w[0]) / c, (z - L[1] + 30 * w[1]) / c]);
        }
        if ((tap && Math.abs(ptr.x - PHONE.aim.btn[0]) < 30 && Math.abs(ptr.y - PHONE.aim.btn[1]) < 10) || just('a') || just('b')) this.fire();
      }
    } else if (m.phase === 'chute') this.fly(dt, ix, iy, tap);
    m.step(dt);
    if (m.phase === 'down') this.down(dt);
    this.noise();
    this.draw();
  }
  fire() {
    const m = this.m; if (!m.launch()) return;
    snd.ignition(); snd.liftoff(); this.hf?.flash(0.6); this.hf?.shake(0.5);
    this.say('Away. Up about 760 m in a few seconds', 4);
    this.time.delayedCall(4300, () => { snd.fairing(); });
  }
  /** Under the parachute: point the camera, take pictures; the bot does the same through the same calls. */
  fly(dt: number, ix: number, iy: number, tap: boolean) {
    const m = this.m, ptr = this.ptr!;
    let sx = ix, sz = iy;
    if (AUTO) {
      if (!this.plan || this.t - this.planT > 0.25) { this.plan = m.botPlan(); this.planT = this.t; }
      const dx = this.plan.aim[0] - m.aim[0], dz = this.plan.aim[1] - m.aim[1], l = Math.hypot(dx, dz);
      sx = l > 0.02 ? clamp(dx / 0.12, -1, 1) : 0; sz = l > 0.02 ? clamp(dz / 0.12, -1, 1) : 0;
      if (this.plan.shoot && m.canShoot()) { this.shoot(); this.plan = undefined; }
    } else {
      // the pointer: the camera turns towards where it points, as far as it can look (the picture's edge is as far as it goes)
      const touchHold = !ptr.down || this.t - this.pressT > 0.25 || Math.hypot(ptr.x - this.pressX, ptr.y - this.pressY) > 4;
      if (ptr.on && !ix && !iy && touchHold && ptr.x > FX0 - 6 && ptr.x < FX1 + 6) {
        const mt = Math.tan(this.p.maxTilt), tx = clamp((ptr.x - 160) / (FX1 - 160), -1, 1) * mt, tz = clamp((ptr.y - 90) / (FY1 - 90), -1, 1) * mt;
        const dx = tx - m.aim[0], dz = tz - m.aim[1], l = Math.hypot(dx, dz);
        sx = l > 0.02 ? clamp(dx / 0.12, -1, 1) : 0; sz = l > 0.02 ? clamp(dz / 0.12, -1, 1) : 0;
      }
      if (just('b')) { m.aim = [0, 0]; m.aimV = [0, 0]; snd.move(); }
      if (just('a') || (tap && this.pressX > FX0 - 6 && this.pressX < FX1 + 6)) this.shoot();
    }
    m.steerAim(sx, sz, dt);
    // the calls, as the descent goes on
    const agl = m.agl();
    if (m.tl > m.sc.climbTime + 0.2) this.once('open', 'Parachute open · camera on. Map the fire’s edge: shoot it all round', 5, () => snd.select());
    if (m.turning()) this.once('turn', 'The wind is turning: the smoke will swing round', 5, () => snd.alarm());
    if (agl < this.p.seeRoute) this.once('600', `Below ${this.p.seeRoute} m: a picture of a track can tell whether it is clear`, 4.5);
    if (agl < this.p.people && !m.crewFound) this.once('450', `Below ${this.p.people} m: find the crew, beyond the fire’s north-east side`, 5, () => snd.tick());
    if (m.crewFound && !m.wayOut) this.once('crew', 'Crew found. Now a way out: photograph a track with no fire or smoke on it', 5);
    if (agl < 70) this.once('low', 'Nearly down…', 3);
    // the first picture, coached (until a picture maps something; not on later runs of a level already won): each step waits
    // for the player to do it. The rule only, never whether this picture will count: smoke is left for the picture to tell.
    if (this.coach >= 1 && this.coach <= 3 && m.tl > m.sc.climbTime + 3 && this.t > this.callT - 0.31) {
      const c = m.cam(); let inFr = false;
      for (let i = 0; i < EDGE_N && !inFr; i += 2) { const [x, z] = m.edgePoint(i); inFr = m.inFrame(c, [x, m.land.h(x, z) + 1, z], 3); }
      this.coach = !inFr ? 1 : !m.sharp() ? 2 : 3;
      this.say(this.coach === 1 ? 'First picture: put a stretch of the fire’s glowing edge inside the brackets' : this.coach === 2 ? 'Keep it there, and wait for the swing dial to settle (green)' : 'Now Space, or a click, takes the picture', 0.3);
    }
  }
  shoot() {
    const m = this.m;
    if (m.shotsLeft <= 0) { if (m.t - m.lastShot > 0.6) { snd.deny(); m.lastShot = m.t; } return; }
    const ph = m.shoot(); if (!ph) return;
    this.photo = ph; this.photoT = this.t; this.flash = 1; snd.shutter(); this.hf?.flash(0.25);
    if (ph.news.includes('CREW FOUND')) snd.pickup(); else if (ph.news.includes('WAY OUT SENT TO THE CREW')) snd.power(); else if (ph.edge > 0) snd.tick(); else if (ph.blur) snd.dud();
    if (this.coach >= 1 && this.coach <= 3 && ph.edge > 0) { this.coach = 4; this.say('Those stretches are on the map now. Go round the rest of the edge', 5); }
    if (ph.news.includes('WAY OUT SENT TO THE CREW')) { const r = this.p.routes.find((q) => q.id === m.wayOut!.id)!; this.say(`Way out sent: ${r.name.toLowerCase()}. Keep mapping the edge`, 5); }
    // the picture for the phone: what the camera saw
    const take = (src: HTMLCanvasElement) => { thumb(this.thumbC, src); this.thumbTex.refresh(); };
    if (this.x3) this.x3.grab(take); else if (this.feed) take(this.feed.c);
  }
  down(dt: number) {
    if (this.landT === 0) { snd.powerdown(); this.say('On the ground. The camera goes dark', 9); }
    this.landT += dt;
    if (this.landT > (AUTO ? 1.4 : 3.2) && !this.ended) this.end();
  }
  end() {
    this.ended = true; this.wind?.stop(); music.stop(0.6);
    const r = this.m.result(), pct = Math.round(r.edge * 100), way = this.m.wayOut ? this.p.routes.find((q) => q.id === this.m.wayOut!.id)!.name.toLowerCase() : '';
    const used = this.p.shots - r.spare;
    const told = `${pct}% of the fire’s edge on the phone, from ${used} picture${used === 1 ? '' : 's'}`;
    if (r.stars === 0) return void finish(this, this.def, { success: false, title: 'Down without a map', text: `${told}, and no way out for the crew. Lean the tube so the dotted drift crosses the fire while it is high, shoot the edge at the end of each swing, and once below ${this.p.people} m look north-east of the fire for the crew.` });
    const title = r.stars === 3 ? 'Eyes over the hill' : r.stars === 2 ? 'Most of the picture' : 'Part of the picture';
    const text = `${told}${way ? `, and a way out for the crew: ${way}` : ', but no way out found for the crew'}.${r.stars < 3 ? ` Three stars take ${Math.round(this.p.stars.edge3 * 100)}% of the edge and a way out.` : ''}`;
    finish(this, this.def, { success: true, stars: r.stars, egg: r.egg, title, text });
  }
  noise() {
    const m = this.m;
    if (m.phase === 'chute') this.wind?.set(0.12 + 0.22 * clamp(m.windSpeed(m.agl(), m.tl) / 9, 0, 1), 0.35 + 0.3 * clamp(m.swingRate(), 0, 1));
    else if (m.phase === 'aim') this.wind?.set(0.08, 0.25); else this.wind?.set(0, 0.2);
    music.intensity(m.phase === 'chute' ? (m.turning() ? 3 : 2) : 1);
  }

  // ------------------------------------------------------------------ drawing
  draw() {
    const m = this.m, ph = m.phase, flying = ph === 'chute' || ph === 'down', c = m.cam();
    if (this.feed) {
      const showFeed = flying || (ph === 'climb' && m.tl > m.sc.climbTime - 0.05);
      this.side.setVisible(!showFeed); this.feedImg!.setVisible(showFeed);
      if (showFeed && ph !== 'down') { drawFeed(this.feed, m, c, this.t, clamp((m.swingRate() - 0.12) / 0.5, 0, 1)); this.feedTex!.refresh(); }
      if (!showFeed) this.drawSide();
    }
    if (this.hf) { // HD: the air bends over the fire's head
      let hx = 110, hy = 103 + (this.side?.y || 0), heat = ph === 'aim' || ph === 'climb' ? 0.3 : 0;
      if (ph === 'chute') { const w = m.smokeDir, th = Math.atan2(w[1], w[0]), r = m.fireAt(th), x = m.fireC[0] + Math.cos(th) * r, z = m.fireC[1] + Math.sin(th) * r, q = m.project(c, [x, m.land.h(x, z), z]); if (q) { hx = q[0]; hy = q[1]; heat = 0.45; } }
      this.hf.set({ hx, hy, heat });
    }
    this.x3?.set(this.t, this.flash);
    this.drawHud();
  }
  drawHud() {
    const m = this.m, g = this.hud, ph = m.phase, tx = this.tx, aiming = ph === 'aim' || (ph === 'climb' && m.tl < 3.6);
    g.clear(); const mg = this.mapG; mg.clear();
    // the call at the top
    if (this.t > this.callT) {
      const agl = m.agl();
      this.call = ph === 'aim' ? 'Lean the tube: the dotted line is the drift. Space fires' : ph === 'climb' ? '' : ph === 'down' ? '' :
        !m.crewFound && agl < this.p.people ? 'Find the crew: north-east of the fire, by the track' : m.crewFound && !m.wayOut ? 'Photograph a way out for the crew, clear of fire and smoke' :
        m.mappedShare() < this.p.stars.edge3 ? 'Map the fire’s edge all round: every stretch counts' : m.wayOut ? 'Edge mapped and a way out sent. Pictures to spare count too' : `Edge mapped. Below ${this.p.people} m, find the crew`;
    }
    tx.call.setText(this.call);
    // the phone
    const L = aiming ? PHONE.aim : PHONE.fly, r = L.map;
    const thumbOn = !aiming && !!this.photo && this.t - this.photoT < 3.2, ph2 = aiming ? L.h : L.h + (thumbOn ? 35 : 0);
    g.fillStyle(0x07090f, aiming ? 0.8 : 0.45).fillRoundedRect(L.x, L.y, L.w, ph2, 3); g.lineStyle(0.6, 0xd8e0f0, 0.3).strokeRoundedRect(L.x, L.y, L.w, ph2, 3);
    tx.ph.setPosition(L.x + 2.5, L.y + 2.5).setText(aiming ? 'INSTANT EYES · LAUNCH' : 'FIRE MAP').setFontSize(aiming ? 3.6 : 3.2);
    this.mini.setPosition(r[0], r[1]).setDisplaySize(r[2], r[3]);
    if (this.mapR !== String(r)) { this.mapR = String(r); this.mapM.clear().fillStyle(0xffffff, 1).fillRect(r[0], r[1], r[2], r[3]); } // what is drawn on the map stays on it
    g.lineStyle(0.4, 0xffffff, 0.25).strokeRect(r[0], r[1], r[2], r[3]);
    const P = (x: number, z: number) => this.mp(x, z, r), k = r[2] / this.mapS;
    // the fire: stretches in the pictures bright, the rest a guess
    for (let i = 0; i < EDGE_N; i++) {
      const a = P(...m.edgePoint(i - 0.5)), b = P(...m.edgePoint(i + 0.5));
      if (m.mapped[i]) mg.lineStyle(aiming ? 1.6 : 1.4, 0xff8a2a, 1); else if (i % 2) continue; else mg.lineStyle(0.6, 0xff6a50, 0.45);
      mg.lineBetween(a[0], a[1], b[0], b[1]);
    }
    // what the last picture added, flashing for a moment
    const fl = this.photo ? this.photo.newly : [], fa = this.photo ? clamp(1 - (this.t - this.photoT) / 1.8, 0, 1) * (0.55 + 0.45 * Math.sin(this.t * 18)) : 0;
    if (fa > 0) for (const i of fl) { const a = P(...m.edgePoint(i - 0.5)), b = P(...m.edgePoint(i + 0.5)); mg.lineStyle(2.4, 0xfff4c0, fa).lineBetween(a[0], a[1], b[0], b[1]); }
    // the wind
    { const w = m.windDir(Math.max(0, m.tl)), cx = r[0] + r[2] - 7, cy = r[1] + 7; mg.fillStyle(0x000000, 0.45).fillCircle(cx, cy, 5.5); mg.lineStyle(0.9, 0xffffff, 0.95).lineBetween(cx - w[0] * 4, cy - w[1] * 4, cx + w[0] * 4, cy + w[1] * 4);
      mg.fillStyle(0xffffff, 1).fillTriangle(cx + w[0] * 4.6, cy + w[1] * 4.6, cx + w[0] * 2.4 - w[1] * 1.6, cy + w[1] * 2.4 + w[0] * 1.6, cx + w[0] * 2.4 + w[1] * 1.6, cy + w[1] * 2.4 - w[0] * 1.6); }
    // the crew: reported somewhere about here until a picture finds them
    { const c = this.p.crew, [cx, cy] = P(c[0] + 40, c[1] + 30);
      if (!m.crewFound) { mg.lineStyle(0.6, 0xffd21a, 0.7); for (let a = 0; a < 12; a += 2) mg.beginPath().arc(cx, cy, 150 * k, (a / 12) * 6.283, ((a + 1) / 12) * 6.283).strokePath(); }
      else { const q = m.crewAt(), [qx, qy] = P(q[0], q[1]); mg.fillStyle(0xffd21a, 1).fillRect(qx - 1.6, qy - 1.6, 3.2, 3.2); } }
    // the ways out the pictures have judged
    for (const rt of this.p.routes) { const s = m.routeSeen[rt.id]; if (!s) continue; const way = m.wayOut?.id === rt.id;
      mg.lineStyle(way ? 1.6 : 0.9, s.ok ? 0x7fe08a : 0xff5c4a, way ? 1 : 0.85); mg.beginPath(); rt.path.forEach((p, i) => { const [x, y] = P(p[0], p[1]); if (i) mg.lineTo(x, y); else mg.moveTo(x, y); }); mg.strokePath(); }
    if (aiming) this.aimHud(g, mg, P, k); else this.flyHud(g, mg, P);
    // the shutter
    this.cover.setFillStyle(ph === 'down' ? 0x000000 : 0xffffff, ph === 'down' ? clamp(0.25 + this.landT * 3, 0, 1) * 0.95 : this.flash * 0.35);
    tx.big.setText(ph === 'down' && this.landT > 0.3 ? 'NO SIGNAL' : ph === 'climb' && m.tl > 3.6 ? 'CAMERA ON' : '').setAlpha(ph === 'down' ? 1 : clamp((m.tl - 3.6) * 3, 0, 1));
  }
  aimHud(g: Gfx, mg: Gfx, P: (x: number, z: number) => [number, number], k: number) {
    const m = this.m, tx = this.tx, L = this.p.launch, [lx, ly] = P(L[0], L[1]), r = PHONE.aim.map;
    // how far the tube can lean: where the parachute can open
    mg.lineStyle(0.5, 0xffffff, 0.35).strokeCircle(lx, ly, Math.tan(this.p.maxLean) * this.p.climb * k);
    mg.lineStyle(0.9, 0xffffff, 1).lineBetween(lx - 2, ly - 2, lx + 2, ly + 2).lineBetween(lx - 2, ly + 2, lx + 2, ly - 2);
    // the drift that follows: dots every 2 s, white while high, amber once low enough to judge a track, yellow once low enough to see people
    if (this.t - this.driftT > 0.1) { this.drift = m.drift(m.apexFor(m.lean), 2); this.driftT = this.t; }
    const ap = m.apexFor(m.lean), [ax, ay] = P(ap[0], ap[2]);
    mg.lineStyle(0.6, 0xffffff, 0.6).lineBetween(lx, ly, ax, ay);
    for (const [x, z, agl] of this.drift) { const [px, py] = P(x, z); if (px < r[0] || py < r[1] || px > r[0] + r[2] || py > r[1] + r[3]) continue; mg.fillStyle(agl > this.p.seeRoute ? 0xffffff : agl > this.p.people ? 0xffcf6b : 0xffd21a, 0.95).fillCircle(px, py, 0.65); }
    mg.lineStyle(0.8, 0x9fe6ff, 1).strokeCircle(ax, ay, 2.2);
    const y0 = r[1] + r[3] + 2.5;
    tx.st.setPosition(r[0], y0).setText(`Dots: the drift, 2 s apart. Lean ← → ↑ ↓ or tap the map. Cross the fire high. Amber: below ${this.p.seeRoute} m; yellow: ${this.p.people} m`).setVisible(true);
    // the red button: wide, for a thumb
    const pulse = 0.6 + 0.4 * Math.sin(this.t * 5), [bx, by] = PHONE.aim.btn;
    g.fillStyle(0x1a1c22, 1).fillRoundedRect(bx - 30, by - 7, 60, 14, 3); g.fillStyle(0xe0241b, 0.75 + 0.25 * pulse).fillCircle(bx - 17, by, 4.4); g.lineStyle(0.6, 0xffffff, 0.5).strokeCircle(bx - 17, by, 4.4);
    this.tx.fire.setPosition(bx + 4, by).setText('FIRE').setVisible(m.phase === 'aim');
    for (const key of ['alt', 'k600', 'k450', 'wind', 'swing', 'stats', 'news']) tx[key].setVisible(false);
    this.thumbImg.setVisible(false);
  }
  flyHud(g: Gfx, mg: Gfx, P: (x: number, z: number) => [number, number]) {
    const m = this.m, tx = this.tx, ph = m.phase, agl = Math.max(0, m.agl()), c = m.cam(), r = PHONE.fly.map;
    tx.fire.setVisible(false); this.thumbImg.setAlpha(1);
    // where the camera is, where it has been, and what the picture takes in
    if (m.trail.length > 1) { mg.lineStyle(0.5, 0xffffff, 0.55); mg.beginPath(); m.trail.forEach((p, i) => { const [x, y] = P(p[0], p[1]); if (i) mg.lineTo(x, y); else mg.moveTo(x, y); }); mg.strokePath(); }
    if (ph === 'chute') { const q = m.footprint(c).map(([x, z]) => P(x, z)); mg.lineStyle(0.6, 0x9fe6ff, 0.9); mg.beginPath(); q.forEach(([x, y], i) => (i ? mg.lineTo(x, y) : mg.moveTo(x, y))); mg.closePath(); mg.strokePath(); }
    { const [x, y] = P(m.pos[0], m.pos[2]); mg.fillStyle(0xffffff, 1).fillCircle(x, y, 1.2); }
    // the phone: the share of the edge mapped, as a bar under the map; the last picture, for a few seconds after it
    const pct = Math.round(m.mappedShare() * 100), way = m.wayOut ? this.p.routes.find((q) => q.id === m.wayOut!.id)!.name : '';
    const x0 = r[0], y0 = r[1] + r[3] + 1.5;
    g.fillStyle(0x2a3040, 1).fillRect(x0, y0, r[2], 1.8); g.fillStyle(pct >= this.p.stars.edge3 * 100 ? 0x7fe08a : 0xff8a2a, 1).fillRect(x0, y0, r[2] * pct / 100, 1.8);
    g.fillStyle(0xffffff, 0.9).fillRect(x0 + r[2] * this.p.stars.edge3 - 0.3, y0 - 0.8, 0.6, 3.4);
    tx.st.setVisible(false);
    const age = this.t - this.photoT, ty = y0 + 4.5, thumbOn = !!this.photo && age < 3.2;
    this.thumbImg.setVisible(thumbOn).setPosition(x0, ty).setDisplaySize(r[2], r[2] * 0.75).setAlpha(clamp((3.2 - age) * 3, 0, 1));
    if (thumbOn) { const p = this.photo!, col = p.blur ? 0xff7a5c : p.edge || p.crew === 2 || p.route ? 0x7fe08a : 0xb9c4dc; g.lineStyle(0.8, col, 1).strokeRect(x0, ty, r[2], r[2] * 0.75); }
    tx.news.setVisible(thumbOn && ph === 'chute').setAlpha(clamp((3.2 - age) * 2, 0, 1)).setText(this.photo ? this.photo.news.join('  ·  ') : '')
      .setColor(this.photo?.blur ? RED : this.photo && (this.photo.edge || this.photo.crew === 2 || this.photo.route?.ok) ? GREEN : '#ffffff');
    if (ph !== 'chute') { for (const key of ['alt', 'k600', 'k450', 'wind', 'swing', 'stats']) tx[key].setVisible(false); return; }
    // one line under the picture: the edge, the pictures left, the crew, the way out, the time
    const left = Math.max(0, m.tl - this.p.climbTime);
    tx.stats.setVisible(true).setText(`EDGE ${pct}%  ·  PICTURES ${m.shotsLeft}  ·  CREW ${m.crewFound ? 'FOUND' : '?'}  ·  WAY OUT ${way ? 'SENT' : '—'}  ·  ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`);
    // the stretches the last picture mapped, flashing on the ground where they are (after the picture, never before it)
    { const age = this.t - this.photoT, fa = clamp(1 - age / 1.8, 0, 1) * (0.55 + 0.45 * Math.sin(this.t * 18));
      if (this.photo && fa > 0) { const pt = (u: number): V2 | null => { const [x, z] = m.edgePoint(u); return m.project(c, [x, m.land.h(x, z) + 1, z]); };
        for (const i of this.photo.newly) { const a = pt(i - 0.5), b = pt(i + 0.5); if (!a || !b || Math.max(a[0], b[0]) < FX0 || Math.min(a[0], b[0]) > FX1 || Math.max(a[1], b[1]) < FY0 || Math.min(a[1], b[1]) > FY1) continue;
          g.lineStyle(3, 0x000000, 0.35 * fa).lineBetween(a[0], a[1], b[0], b[1]); g.lineStyle(1.4, 0xfff4c0, fa).lineBetween(a[0], a[1], b[0], b[1]); } } }
    // the brackets: green in the middle when it is steady enough for a sharp picture
    const sharp = m.sharp(), ready = sharp && m.canShoot(), bc = 0xffffff, ba = 0.85, a = 9;
    g.lineStyle(1, bc, ba);
    for (const [x, y, sx, sy] of [[FX0, FY0, 1, 1], [FX1, FY0, -1, 1], [FX1, FY1, -1, -1], [FX0, FY1, 1, -1]]) { g.lineBetween(x, y, x + sx * a, y); g.lineBetween(x, y, x, y + sy * a); }
    g.lineStyle(0.6, ready ? 0x7fe08a : 0xff7a5c, 0.95).strokeCircle(160, 90, 3.2); g.fillStyle(ready ? 0x7fe08a : 0xff7a5c, 0.95).fillCircle(160, 90, 0.9);
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(150, 90, 155, 90).lineBetween(165, 90, 170, 90).lineBetween(160, 80, 160, 85).lineBetween(160, 95, 160, 100);
    // the height, as a tape down the left bracket: the two heights that matter marked on it, the number riding the marker
    const top = 800, ty0 = FY0 + a + 4, ty1 = FY1 - 2 * DIAL_R - 10, yAt = (h: number) => ty1 - (clamp(h, 0, top) / top) * (ty1 - ty0), xt = FX0;
    g.lineStyle(1.6, 0x000000, 0.35).lineBetween(xt, ty0, xt, ty1); g.lineStyle(0.6, 0xffffff, 0.6).lineBetween(xt, ty0, xt, ty1);
    for (let h = 0; h <= top; h += 100) { const y = yAt(h); g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(xt, y, xt + (h % 200 ? 1.5 : 2.5), y); }
    for (const [h, key] of [[this.p.seeRoute, 'k600'], [this.p.people, 'k450']] as [number, string][]) { const y = yAt(h); g.lineStyle(0.8, agl < h ? 0x7fe08a : 0xffffff, 0.9).lineBetween(xt - 3, y, xt + 3, y); tx[key].setPosition(xt - 4, y).setVisible(true).setColor(agl < h ? GREEN : DIM); }
    { const y = yAt(agl); g.lineStyle(1.4, 0xff8a2a, 1).lineBetween(xt, y, xt, ty1); g.fillStyle(0xffffff, 1).fillTriangle(xt + 1, y, xt + 4.5, y - 2, xt + 4.5, y + 2);
      tx.alt.setText(`${agl.toFixed(0)} M`).setPosition(xt - 4, y - (Math.abs(y - yAt(this.p.seeRoute)) < 5 || Math.abs(y - yAt(this.p.people)) < 5 ? 5.5 : 0)).setVisible(true); }
    // the wind and the swing: two small dials in the corner
    const w = m.windDir(m.tl), ws = m.windSpeed(agl, m.tl), turning = m.tl > this.p.wind.turn[0] && m.tl < this.p.wind.turn[1] + 4, [cx, cy] = WIND_C, R = DIAL_R;
    g.fillStyle(0x07090f, 0.4).fillCircle(cx, cy, R); g.lineStyle(0.6, 0xffffff, 0.5).strokeCircle(cx, cy, R);
    g.lineStyle(1.2, turning ? 0xffcf6b : 0xffffff, 1).lineBetween(cx - w[0] * R * 0.7, cy - w[1] * R * 0.7, cx + w[0] * R * 0.55, cy + w[1] * R * 0.55);
    g.fillStyle(turning ? 0xffcf6b : 0xffffff, 1).fillTriangle(cx + w[0] * R * 0.85, cy + w[1] * R * 0.85, cx + w[0] * R * 0.45 - w[1] * 2.4, cy + w[1] * R * 0.45 + w[0] * 2.4, cx + w[0] * R * 0.45 + w[1] * 2.4, cy + w[1] * R * 0.45 - w[0] * 2.4);
    tx.wind.setText(turning ? 'TURNING' : `WIND ${ws.toFixed(0)} M/S`).setColor(turning ? AMBER : '#ffffff').setVisible(true);
    const [sx, sy] = SWING_C, sv = m.swingV, sr = m.swingRate();
    g.fillStyle(0x07090f, 0.4).fillCircle(sx, sy, R); g.lineStyle(0.6, sharp ? 0x7fe08a : 0xff7a5c, 0.9).strokeCircle(sx, sy, R); g.lineStyle(0.4, 0xffffff, 0.35).strokeCircle(sx, sy, R * 0.15 / 0.5);
    g.fillStyle(sharp ? 0x7fe08a : 0xff7a5c, 1).fillCircle(sx + clamp(sv[0] / 0.5, -1, 1) * (R - 1.5), sy + clamp(sv[1] / 0.5, -1, 1) * (R - 1.5), 1.6);
    tx.swing.setText(sharp ? 'STEADY' : sr > 0.4 ? 'SWINGING' : 'WAIT…').setColor(sharp ? GREEN : RED).setVisible(true);
  }
  /** For checking by hand: the picture with the HUD over it, as a JPEG data URL. */
  shot(): Promise<string> {
    if (this.x3) return this.x3.shot();
    return new Promise((done) => (this.game.renderer as any).snapshot((img: HTMLImageElement) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d')!.drawImage(img, 0, 0); done(c.toDataURL('image/jpeg', 0.9)); }));
  }
}

/** The hilltop, looking north across the valley to the fire: sky, ranges, the scrub on the far slopes, the grass in front. Afternoon, dry, hazy with smoke. */
function sideBg(c: C2) {
  const r = rng(31);
  c.fillStyle = lg(c, 0, 0, 0, 180, [0, '#4f77a6'], [1, '#7f9fbe']); c.fillRect(0, 0, 320, 180); // the sky above, for the climb
  c.translate(0, 180);
  c.fillStyle = lg(c, 0, 0, 0, 110, [0, '#7f9fbe'], [0.55, '#b9c3c4'], [1, '#d9cfb4']); c.fillRect(0, 0, 320, 180);
  // a brown smudge of smoke across the sky downwind
  c.fillStyle = lg(c, 120, 0, 320, 0, [0, 'rgba(150,120,90,0)'], [0.6, 'rgba(150,120,90,.22)'], [1, 'rgba(150,120,90,.1)']); c.fillRect(0, 10, 320, 80);
  const ridge = (y: number, amp: number, f: number, col: string, seed: number) => { const q = rng(seed); c.beginPath(); c.moveTo(0, 180); for (let x = 0; x <= 320; x += 4) c.lineTo(x, y - amp * (0.5 + 0.5 * Math.sin(x * f + seed)) - q() * amp * 0.3); c.lineTo(320, 180); c.closePath(); c.fillStyle = col; c.fill(); };
  ridge(84, 10, 0.03, '#8a9aa6', 3); ridge(92, 9, 0.045, '#76848a', 7);
  // the valley's far side: pasture and scrub, the pines to the west
  ridge(104, 7, 0.05, '#8f8550', 11);
  for (let i = 0; i < 260; i++) { const x = r() * 320, y = 96 + r() * 18; el(c, x, y, 1.5 + r() * 3, 0.9 + r() * 1.5, r() > 0.5 ? '#4f5a34' : '#5f6a3a'); }
  for (let i = 0; i < 40; i++) { const x = 6 + r() * 60, y = 92 + r() * 8; poly(c, [x, y + 5, x + 1.6, y - 3 - r() * 2, x + 3.2, y + 5], '#1f3324'); }
  // what has burnt on the far slope, and the haze over it
  for (const [x, y, a, b] of [[104, 101, 30, 4], [124, 100.5, 22, 3.2], [92, 102.5, 18, 2.6], [130, 102, 14, 3]]) el(c, x, y, a, b, 'rgba(40,32,28,.6)');
  c.fillStyle = lg(c, 0, 90, 0, 118, [0, 'rgba(210,200,180,0)'], [1, 'rgba(210,200,180,.35)']); c.fillRect(0, 90, 320, 28);
  // the stream's gully below, with bush along it
  ridge(122, 4, 0.06, '#6e6a3e', 13);
  for (let i = 0; i < 120; i++) { const x = r() * 320, y = 116 + r() * 8; el(c, x, y, 2 + r() * 3, 1.2 + r() * 1.4, r() > 0.5 ? '#2f4428' : '#3b5230'); }
  // the hilltop in front: dry summer grass, tussock, a farm track worn into it
  c.beginPath(); c.moveTo(0, 180); c.lineTo(0, 142); c.quadraticCurveTo(90, 128, 170, 136); c.quadraticCurveTo(250, 142, 320, 150); c.lineTo(320, 180); c.closePath();
  c.fillStyle = lg(c, 0, 128, 0, 180, [0, '#c9ae6c'], [0.5, '#b39554'], [1, '#8c7240']); c.fill();
  for (let i = 0; i < 520; i++) { const x = r() * 320, y = 140 + r() * 40, h = 1.5 + r() * 3.5; line(c, x, y, x + (r() - 0.3) * 1.6, y - h, r() > 0.5 ? 'rgba(232,206,140,.6)' : 'rgba(120,96,52,.5)', 0.35); }
  c.strokeStyle = 'rgba(214,196,150,.8)'; c.lineWidth = 3; c.beginPath(); c.moveTo(150, 180); c.quadraticCurveTo(190, 156, 300, 150); c.stroke();
}
