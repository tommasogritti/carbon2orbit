import Phaser from 'phaser';
import { W, H, T, held, just, finish, cam, xgOn, hifiOn, who, save, stick, TOUCH_SCREEN } from '../core';
import { snd, music, stopLoops, loop, Loop } from '../audio';
import { FlightScore } from '../hover/score';
import type { LevelDef } from '../content';
import { D } from '../art';
import { hifi, HiFi } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { HoverModel, Scenario, Input, Ev, V2, gateN, SUN, WIRE_TOP, WIRE_SAG, WIRE_SPREAD, VMAX, CAMP } from '../hover/model';
import { makeTextures, paintLand, SHADOW, CROWN_VARIANTS } from '../hover/view2d';
import { Hover3D, type HoverTables } from './hover3d';
import { hoverCard, hoverMap } from './hoverLoad';
import { landSteps } from '../hover/land';
import { runSliced } from '../slice';

const AUTO = new URLSearchParams(location.search).has('auto');
const clamp = Phaser.Math.Clamp;
const smoothstep = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const wrap = (a: number) => Phaser.Math.Angle.Wrap(a);
const TILT = 0.42;   // the view looks a little forward: a thing h metres up is drawn this many times h further up the screen
const BIG = 1.6;     // the aircraft is drawn this much larger than it is, so it reads at speed with the gates still in view
const GOLD = '#ffe08a', DIM = '#b9c4dc', GREEN = '#8be38f', RED = '#ff7a5c', ORANGE = 0xff8a1c;
const [UP, DOWN, LEFT, RIGHT, CLIMB, SINK, AUTOK] = TOUCH_SCREEN ? ['▲', '▼', '◀', '▶', 'A', 'B', 'C'] : ['↑', '↓', '←', '→', 'Space', 'Enter', 'Shift'];
type Img = Phaser.GameObjects.Image; type Gfx = Phaser.GameObjects.Graphics; type Txt = Phaser.GameObjects.Text;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The best time round each hover course on this device, and the time at each of its gates then (s from lift-off). */
const BEST_KEY = 'carbon-to-orbit-hover-best';
const bests = (): Record<string, { t: number; splits: number[] }> => { try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {}; } catch { return {}; } };

/**
 * A different kind of flight (mechanic `hover`, spec §10.31): Peter Beck's first flight in a Jetson ONE, a single-seat
 * electric aircraft, over a field in California. Lift off and hold a hover, fly a course of gates round the field (low
 * along the creek's oaks, round the big oak, high over the field) and land back on the mat, softly.
 *
 * The rules are src/hover/model.ts, the same in every tier. SD and HD draw the land from above, looking a little forward
 * from behind the aircraft, the view turning with it (src/hover/view2d.ts); XG draws it in 3D under Phaser's canvas
 * (scenes/hover3d.ts, gfx3d/hover.ts). The HUD is Phaser's in every tier, on a camera of its own.
 */
export class HoverScene extends Phaser.Scene {
  def!: LevelDef; p!: Scenario; m!: HoverModel; run = 0;
  hf?: HiFi; x3?: Hover3D; score?: FlightScore; tag = ''; ui?: Phaser.Cameras.Scene2D.Camera;
  // the 2D world
  gGround!: Gfx; gLow!: Gfx; gHigh!: Gfx; gWire!: Gfx; crowns: Img[] = []; shades: Img[] = []; cows: Img[] = []; cowSh: Img[] = []; props: Img[] = []; craft!: Img; craftSh!: Img; craft2!: Img; balloons: Img[] = []; things: Img[] = []; puffs: Img[] = []; grassT?: Phaser.GameObjects.TileSprite; grass2?: Phaser.GameObjects.TileSprite; present?: Img; taskT = -9; best?: { t: number; splits: number[] };
  // the HUD
  hud!: Gfx; mini!: Gfx; tx: Record<string, Txt> = {};
  camHd = 0; camX = 0; camZ = 0; ppm = 3; shakeK = 0; t = 0; ended = false; endT = -1; coach = 0;
  msg = ''; msgT = -9; msgCol = GOLD; said = new Set<string>(); lastTask = '';
  rotor?: Loop; wind?: Loop; hum?: Loop; lastHd = 0; turnLoad = 0; washT = 0; puffI = 0; clouds: Img[] = []; wisps: Img[] = [];
  constructor() { super('Hover'); }
  touchStick = true;
  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    return {
      title: 'A different kind of flight',
      rows: [
        ['↑ / ↓', 'Fly ahead faster / slow down and back up. Let go: it slows to a hover'],
        ['← →', 'Turn'],
        ['Space (A)', 'Start the motors and lift off; climb'],
        ['Enter (B)', 'Descend (the radar eases the last metres)'],
        ['Shift (C)', 'Auto-land where it is; any key takes it back'],
        ['Touch', 'The pad flies it (up is ahead); A climbs, B descends, C lands'],
      ],
      note: 'The course: hover between 2 and 4 m for three seconds, then each gate in turn at the height its band asks for (the tape on the right shows it; the ring round the aircraft, or in 3D the arrows on the ground, point to the gate), then land on the mat. Three stars: touch nothing, land soft and square on the mat, beat the par. Two of the three give two stars.',
    };
  }
  init(d: { def: LevelDef }) {
    this.def = d.def; this.p = d.def.params as unknown as Scenario;
    Object.assign(this, { m: undefined, miniFit: undefined, x3: undefined, score: undefined, hf: undefined, ui: undefined, crowns: [], shades: [], cows: [], cowSh: [], props: [], balloons: [], things: [], puffs: [], clouds: [], wisps: [], tx: {}, t: 0, ended: false, endT: -1, msg: '', msgT: -9, said: new Set(), lastTask: '', shakeK: 0, coach: AUTO || save.done[d.def.id] ? 0 : 1, grassT: undefined, grass2: undefined, present: undefined, taskT: -9 });
    // once it has been flown, the hover check after lift-off is short
    if (save.done[d.def.id] && !AUTO) this.p = { ...this.p, hover: { ...this.p.hover, hold: 1.2 } };
    this.best = bests()[d.def.id];
  }
  create() {
    const c0 = cam(this); stopLoops(); c0.setBackgroundColor('#b9a36a');
    if (!xgOn() || !can3d()) return void this.setup();
    // XG: while the land is laid out and its 3D tables made, a few milliseconds a frame, a card (hoverLoad.ts): the job, a tip,
    // the course's map once the land is there, and how far it has got. (A level left and started again meanwhile must not find it finishing behind its back.)
    const card = hoverCard(this, this.def), run = ++this.run, stale = () => run !== this.run || !this.scene.isActive();
    this.time.delayedCall(60, async () => {
      let m: HoverModel | undefined, tables: HoverTables | undefined;
      try {
        const land = await runSliced(landSteps(HoverModel.landSpec(this.p))); if (stale()) return;
        m = new HoverModel(this.p, land); hoverMap(card, land, this.p);
        card.stage(1); await card.shown(); if (stale()) return;
        tables = await runSliced(Hover3D.tableSteps(m)); if (stale()) return;
        card.stage(2); await card.shown(); if (stale()) return;
      } catch (e) { console.error(e); if (stale()) return; }
      this.setup(m, tables, true); card.done();
    });
  }
  /** The level itself: the model (`m`, when it was made behind the loading card), the picture (3D when `xg`, with its tables if they were made), the HUD, the sound. */
  setup(m0?: HoverModel, tables?: HoverTables, xg = false) {
    const m = (this.m = m0 || new HoverModel(this.p));
    this.camHd = m.hd; this.camX = m.p[0]; this.camZ = m.p[2];
    if (xg) try { this.x3 = new Hover3D(this, m, tables); } catch (e) { console.error(e); this.x3 = undefined; }
    const worldN = this.children.list.length;
    if (!this.x3) this.buildWorld(hifiOn());
    const hudN = this.children.list.length;
    this.buildHud();
    who(this, this.def, 4, 4);
    if (!this.x3) {
      this.hf = hifi(this, LOOKS.hover, { LW: W, ownHud: true });
      this.hf?.tag({ ground: this.gGround });
      this.hf?.ready({});
    } else this.x3.ready();
    // the HUD's own camera, so the play camera can turn and zoom under it
    const ui = (this.ui = this.cameras.add(0, 0, W * D, H * D).setZoom(D).setName('hud')); ui.centerOn(W / 2, H / 2);
    this.children.list.forEach((o, i) => { (o as any).cameraFilter = i >= hudN || i < worldN ? this.cameras.main.id : ui.id; });
    this.rotor = loop('evtol'); this.rotor.set(0, 0);
    this.wind = loop('grass'); this.wind.set(0.5, 0.3);   // only the wind in the grass until it lifts off
    this.hum = loop('hum'); this.hum.set(0, 0); this.lastHd = m.hd;
    music.stop(0.3); this.score = new FlightScore(); this.score.start();   // the level's own band, which follows the flight (hover/score.ts)
    this.events.once('shutdown', () => { this.score?.stop(0.4); this.score = undefined; });
    (window as any).__hover = this; // for checking by hand: the model, shot()
  }

  // ------------------------------------------------------------------ the 2D world (SD and HD)
  buildWorld(hd: boolean) {
    const m = this.m, L = m.land, tag = (this.tag = makeTextures(this, hd));
    // the land: all of it coarsely, the course and round it finely
    const whole: [number, number, number] = [-L.half, -L.half, 2 * L.half], box: [number, number, number] = [-620, -560, 1000];
    for (const [key, cv, b] of [['hv_land0', paintLand(L, hd ? 768 : 512, whole), whole], ['hv_land1', paintLand(L, hd ? 2304 : 1536, box), box]] as const) {
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addCanvas(key, cv);
      this.add.image(b[0], b[1], key).setOrigin(0).setDisplaySize(b[2], b[2]).setDepth(0);
    }
    this.grassT = this.add.tileSprite(0, 0, 400, 400, tag + 'grass').setDepth(1).setAlpha(hd ? 0.55 : 0.4);
    this.grassT.setTileScale(1 / (hd ? 32 : 18));
    // a second layer of it at a scale that does not divide the first, so the tiles' repeat does not show
    this.grass2 = this.add.tileSprite(0, 0, 400, 400, tag + 'grass2').setDepth(1).setAlpha(hd ? 0.35 : 0.25);
    this.grass2.setTileScale(1 / ((hd ? 32 : 18) * 2.37));
    this.gGround = this.add.graphics().setDepth(2);
    this.gLow = this.add.graphics().setDepth(4);
    this.gWire = this.add.graphics().setDepth(5.3);
    this.gHigh = this.add.graphics().setDepth(6.5);
    // the camp at the field's edge: two trailers, a van, a pickup; the second aircraft on its mat; the water tank on its knoll
    const [cx, cz] = L.spec.camp;
    const put = (k: string, x: number, z: number, w: number, l: number, rot = 0) => { const o = this.add.image(x, z, tag + k).setDisplaySize(w, l).setRotation(rot).setDepth(4.6); this.things.push(o); return o; };
    CAMP.forEach(([x, z, h, hw, hl], i) => put(['trailer', 'trailer', 'van', 'pickup'][i], cx + x, cz + z, hw * 2, hl * 2, h));
    put('tank', L.spec.tank[0], L.spec.tank[1], 10, 10);
    for (const [x, z, h] of L.spec.bales || []) {   // the hay bales, each with its shadow
      const sh = this.add.image(x + SHADOW[0] * 0.75, z + SHADOW[1] * 0.75, tag + 'blob').setDisplaySize(1.7, 2.1).setRotation((h * Math.PI) / 180 - Math.PI / 2).setAlpha(0.4).setDepth(3); this.things.push(sh);
      put('bale', x, z, 1.2, 1.5, (h * Math.PI) / 180 - Math.PI / 2); }
    this.craft2 = this.add.image(this.p.mat2[0], this.p.mat2[1], tag + 'craft').setDisplaySize(3.2, 3.2).setRotation(0.4).setDepth(4.7);
    this.present = this.add.image(this.p.egg[0], this.p.egg[1], tag + 'present').setDisplaySize(1.3, 1.3).setRotation(0.5).setDepth(4.5);
    for (const g of this.p.gates) if (g.kind === 'balloons') for (let i = 0; i < 2; i++) this.balloons.push(this.add.image(0, 0, tag + 'balloon').setDisplaySize(3.4, 3.4).setDepth(6));
    for (const c of m.cows) { this.cowSh.push(this.add.image(c.x, c.z, tag + 'blob').setDisplaySize(1.6, 2.6).setAlpha(0.35).setDepth(3)); this.cows.push(this.add.image(c.x, c.z, tag + (c.seed > 0.6 ? 'cow1' : 'cow0')).setDisplaySize(2.6, 2.6).setDepth(4.5)); }
    this.craftSh = this.add.image(0, 0, tag + 'craftsh').setDisplaySize(3.2, 3.2).setDepth(3);
    this.craft = this.add.image(0, 0, tag + 'craft').setDisplaySize(3.2, 3.2).setDepth(7);
    for (let i = 0; i < 4; i++) this.props.push(this.add.image(0, 0, tag + 'prop').setDisplaySize(0.95, 0.95).setDepth(7.1));
    for (let i = 0; i < 28; i++) this.puffs.push(this.add.image(0, 0, tag + 'puff').setVisible(false).setDepth(3.5).setTint(0xe8d2a0));
    // the clouds' shadows drifting over the field with the wind, and thin wisps of cloud that pass under the aircraft when it is high
    for (let i = 0; i < 5; i++) this.clouds.push(this.add.image(0, 0, tag + 'cloudsh').setDepth(4.55).setAlpha(0.42).setTint(0x5c6a8c).setBlendMode(Phaser.BlendModes.MULTIPLY));   // multiplied in a cool grey, not laid over in black: a shadow, not a stain
    for (let i = 0; i < 5; i++) this.wisps.push(this.add.image(0, 0, tag + 'puff').setDepth(6.8).setVisible(false).setTint(0xffffff));
  }
  /** An oak crown or shadow image from the pool. */
  private pool(list: Img[], i: number, depth: number) { let o = list[i]; if (!o) { o = this.add.image(0, 0, this.tag + 'blob').setDepth(depth); if (this.ui) o.cameraFilter = this.ui.id; list.push(o); } return o.setVisible(true); }

  /** Lays the 2D world out for this frame: the camera behind the aircraft, turned to its heading, and everything in view. */
  draw2d(dt: number) {
    const m = this.m, L = m.land, c = this.cameras.main, sp = m.speed();
    // the camera: turns after the aircraft, pulls back with speed and height, looks further ahead the faster it goes
    this.camHd += wrap(m.hd - this.camHd) * Math.min(1, dt * 2.2);
    const close = m.phase === 'ground' || m.phase === 'spin' ? 1 + 0.8 * (1 - m.spin) : 1;   // close in on the aircraft on its mat, pulling back as the motors spin up
    const want = (clamp(4.6 - 3.1 * Math.pow(sp / VMAX, 0.8), 1.5, 4.6) * close) / (1 + m.agl / 22);
    this.ppm += (want - this.ppm) * Math.min(1, dt * 1.5);
    const fx = Math.sin(this.camHd), fz = -Math.cos(this.camHd), lead = (0.34 + 0.2 * clamp(sp / VMAX, 0, 1)) * H / 2 / this.ppm;   // the aircraft a third of the way down from the middle, further at speed
    const ax = m.p[0] + fx * (m.agl * TILT + lead), az = m.p[2] + fz * (m.agl * TILT + lead);
    this.camX += (ax - this.camX) * Math.min(1, dt * 6); this.camZ += (az - this.camZ) * Math.min(1, dt * 6);
    this.shakeK = Math.max(0, this.shakeK - dt * 2.5);
    const sh = this.shakeK * this.shakeK * 1.2;
    c.setZoom(D * this.ppm).setRotation(-this.camHd).centerOn(this.camX + (Math.random() - 0.5) * sh, this.camZ + (Math.random() - 0.5) * sh);
    const R = Math.hypot(W, H) / 2 / this.ppm + 30, ox = fx * TILT, oz = fz * TILT;
    const depthOf = (x: number, z: number, top: number) => 5 + top * 0.02 - ((x - this.camX) * fx + (z - this.camZ) * fz) * 0.0015;
    if (this.grassT && this.grass2) { const gs = 400, k = this.hf ? 32 : 18, fade = clamp((this.ppm - 1.3) / 1.2, 0.25, 1);
      this.grassT.setPosition(this.camX, this.camZ).setSize(gs, gs).setTilePosition((this.camX - gs / 2) * k, (this.camZ - gs / 2) * k).setAlpha((this.hf ? 0.55 : 0.4) * fade);
      this.grass2.setPosition(this.camX, this.camZ).setSize(gs, gs).setTilePosition((this.camX - gs / 2) * k * 2.37, (this.camZ - gs / 2) * k * 2.37).setAlpha((this.hf ? 0.35 : 0.25) * fade); }
    // the oaks: a shadow on the ground, the trunk up to the crown, the crown drawn up the screen by its height
    const gl = this.gLow; gl.clear();
    let n = 0;
    const [sx, sz] = SHADOW;
    for (const o of L.oaksNear(this.camX, this.camZ, R)) {
      if (Math.hypot(o.x - this.camX, o.z - this.camZ) > R + o.r) continue;
      const v = Math.floor(o.seed * CROWN_VARIANTS) % CROWN_VARIANTS, hc = o.hb + (o.h - o.hb) * 0.62, s = 2.4 * o.r;
      const tex = o.kind === 3 ? '3_0' : `${o.kind}_${v}`;
      this.pool(this.shades, n, 3).setTexture(`${this.tag}shade${tex}`).setPosition(o.x + sx * hc * 0.8, o.z + sz * hc * 0.8).setDisplaySize(s * 1.05, s * 1.05).setAlpha(0.5);
      this.pool(this.crowns, n, 6).setTexture(`${this.tag}crown${tex}`).setPosition(o.x + ox * hc, o.z + oz * hc).setDisplaySize(s, s).setDepth(depthOf(o.x, o.z, o.h));
      const tw = 0.28 + 0.06 * o.r; gl.lineStyle(tw, 0x3b2f24, 1).lineBetween(o.x, o.z, o.x + ox * (o.hb + 1), o.z + oz * (o.hb + 1));
      gl.lineStyle(tw * 0.5, 0x6a5847, 0.8).lineBetween(o.x + 0.1, o.z, o.x + 0.1 + ox * o.hb, o.z + oz * o.hb);
      n++;
    }
    for (let i = n; i < this.crowns.length; i++) { this.crowns[i].setVisible(false); this.shades[i].setVisible(false); }
    // the ground's own marks: the mats, the road's wheel tracks, the fence, the gates' lines
    const g0 = this.gGround; g0.clear();
    for (const [mx, mz, ours] of [[this.p.mat[0], this.p.mat[1], 1], [this.p.mat2[0], this.p.mat2[1], 0]]) {
      g0.fillStyle(0x2c2e31, 1).fillRect(mx - 2.6, mz - 2.6, 5.2, 5.2); g0.lineStyle(0.05, 0x484b50, 1);
      for (let k = -2.6; k <= 2.61; k += 0.65) { g0.lineBetween(mx - 2.6, mz + k, mx + 2.6, mz + k); g0.lineBetween(mx + k, mz - 2.6, mx + k, mz + 2.6); }
      if (ours) { const on = m.stage > this.p.gates.length, pulse = on ? 0.6 + 0.4 * Math.sin(this.t * 5) : 0.5; g0.lineStyle(0.18, on ? ORANGE : 0xd8d8d8, pulse).strokeCircle(mx, mz, this.p.landing.centre); g0.lineStyle(0.08, 0xffffff, 0.4).strokeCircle(mx, mz, this.p.landing.r); }
    }
    this.fence(g0, R);
    // the gates
    const gh = this.gHigh; gh.clear(); let bi = 0;
    this.p.gates.forEach((g, i) => {
      const [nx, nz] = gateN(g), tx = -nz, tz = nx, next = i + 1 === m.stage, done = i + 1 < m.stage, far = Math.hypot(g.at[0] - this.camX, g.at[1] - this.camZ) > R + 20;
      const col = done ? 0x7fbf7f : next ? ORANGE : 0xc9c9c9, a = done ? 0.55 : 1;
      if (g.kind === 'balloons') { for (const s of [-1, 1]) { const b = this.balloons[bi++], mx = g.at[0] + tx * g.w * s, mz = g.at[1] + tz * g.w * s, hy = (g.lo + g.hi) / 2; b.setVisible(!far).setPosition(mx + ox * hy, mz + oz * hy).setDepth(depthOf(mx, mz, hy)).setAlpha(a).setTexture(this.tag + (done ? 'balloonG' : 'balloon')).setDisplaySize(3.4 * (1 + hy * 0.012), 3.4 * (1 + hy * 0.012)); if (!far) gh.lineStyle(0.05, 0xffffff, 0.5).lineBetween(mx, mz, mx + ox * hy, mz + oz * hy); } }
      if (far) return;
      for (const s of [-1, 1]) {
        const mx = g.at[0] + tx * g.w * s, mz = g.at[1] + tz * g.w * s;
        if (g.kind === 'balloons') continue;
        const top = g.kind === 'tape' ? g.hi : g.hi + 1.5;
        gl.lineStyle(0.3, 0x000000, 0.22).lineBetween(mx, mz, mx + sx * top, mz + sz * top);
        gh.lineStyle(0.35, 0x1a1a1a, a * 0.6).lineBetween(mx, mz, mx + ox * top, mz + oz * top);
        gh.lineStyle(0.26, 0xf2f2f2, a).lineBetween(mx, mz, mx + ox * top, mz + oz * top);
        gh.lineStyle(0.45, next ? 0x7cff8a : col, next ? 0.9 : 0.5).lineBetween(mx + ox * g.lo, mz + oz * g.lo, mx + ox * Math.min(top, g.hi), mz + oz * Math.min(top, g.hi));
        if (g.kind === 'flags') { const fxp = mx + ox * top, fzp = mz + oz * top, flap = Math.sin(this.t * 7 + i + s) * 0.3; gh.fillStyle(col, a).fillTriangle(fxp, fzp, fxp + tx * s * 3 + flap, fzp + tz * s * 3 - flap, fxp - ox * 1.6, fzp - oz * 1.6); }
      }
      if (g.kind === 'tape') { // red and white, across at the top of the band
        const ax0 = g.at[0] - tx * g.w + ox * g.hi, az0 = g.at[1] - tz * g.w + oz * g.hi, ax1 = g.at[0] + tx * g.w + ox * g.hi, az1 = g.at[1] + tz * g.w + oz * g.hi;
        for (let k = 0; k < 12; k++) { const u0 = k / 12, u1 = (k + 1) / 12, sag = Math.sin(this.t * 3 + k) * 0.05; gh.lineStyle(0.3, k % 2 ? 0xffffff : 0xe0242a, a).lineBetween(ax0 + (ax1 - ax0) * u0, az0 + (az1 - az0) * u0 + sag, ax0 + (ax1 - ax0) * u1, az0 + (az1 - az0) * u1 + sag); }
      }
      if (next) { // the line to fly through, and chevrons the way through it
        const pulse = 0.45 + 0.35 * Math.sin(this.t * 6);
        g0.lineStyle(0.25, 0xffffff, pulse).lineBetween(g.at[0] - tx * g.w, g.at[1] - tz * g.w, g.at[0] + tx * g.w, g.at[1] + tz * g.w);
        for (let k = 0; k < 3; k++) { const d = 4 + k * 3 - ((this.t * 6) % 3), cxp = g.at[0] + nx * d, czp = g.at[1] + nz * d; g0.lineStyle(0.3, 0xffffff, pulse * (1 - k * 0.25)); g0.lineBetween(cxp - tx * 1.6 - nx * 1.2, czp - tz * 1.6 - nz * 1.2, cxp, czp); g0.lineBetween(cxp, czp, cxp + tx * 1.6 - nx * 1.2, czp + tz * 1.6 - nz * 1.2); }
      }
    });
    // the power line: poles, crossarms, three wires sagging between them
    this.power(ox, oz, sx, sz, R);
    // the cattle
    m.cows.forEach((cw, i) => { this.cows[i].setPosition(cw.x, cw.z).setRotation(cw.hd).setDepth(depthOf(cw.x, cw.z, 1.4)); this.cowSh[i].setPosition(cw.x + sx * 0.7, cw.z + sz * 0.7).setRotation(cw.hd); });
    // the present, glinting now and then
    if (this.present) { const ph = (this.t / 3) % 1, fl = m.agl > 12 && ph < 0.2 ? Math.sin((ph / 0.2) * Math.PI) : 0;   // a glint every few seconds, from up high
      this.present.setVisible(!m.egg).setAlpha(0.85 + 0.15 * Math.sin(this.t * 4)).setDisplaySize(1.3 * (1 + fl * 1.5), 1.3 * (1 + fl * 1.5)).setTint(fl > 0.3 ? 0xfff2c0 : 0xffffff); }
    // the aircraft: drawn up the screen by its height, its shadow on the ground; banked and pitched by squashing it
    const aw = m.agl + 0.6, k = BIG * (1 + m.agl * 0.02), X = m.p[0] + ox * aw, Z = m.p[2] + oz * aw;
    this.craft.setPosition(X, Z).setRotation(m.hd).setDisplaySize(3.2 * k * Math.cos(m.bank), 3.2 * k * Math.cos(m.pitch)).setDepth(depthOf(m.p[0], m.p[2], aw + 0.5));
    this.craftSh.setPosition(m.p[0] + sx * aw, m.p[2] + sz * aw).setRotation(m.hd).setDisplaySize(3.2 * BIG * Math.cos(m.bank) * (1 + m.agl * 0.01), 3.2 * BIG * Math.cos(m.pitch)).setAlpha(clamp(0.55 - m.agl * 0.008, 0.18, 0.55));
    const hs = Math.sin(m.hd), hc = Math.cos(m.hd), cb = Math.cos(m.bank) * k, cp = Math.cos(m.pitch) * k, spin = m.spin;
    [[-1.02, -0.55], [1.02, -0.55], [-1.02, 0.6], [1.02, 0.6]].forEach(([px, pz], i) => {
      const lx = px * cb, lz = pz * cp, wx = lx * hc - lz * hs, wz = lx * hs + lz * hc;
      const o = this.props[i].setPosition(X + wx, Z + wz).setDepth(this.craft.depth + 0.001);
      o.setTexture(this.tag + (spin > 0.35 ? 'prop' : 'blade')).setRotation(o.rotation + (i % 2 ? -1 : 1) * spin * dt * (spin > 0.35 ? 9 : 40)).setDisplaySize(0.95 * k, 0.95 * k);
    });
    // the downwash: dust and grass blown out from under it when it is low
    this.washT += dt;
    const wash = m.phase === 'fly' || m.phase === 'spin' ? clamp(1 - m.agl / 7, 0, 1) * m.spin : 0;
    if (wash > 0.05 && this.washT > 0.05) { this.washT = 0; const o = this.puffs[this.puffI++ % this.puffs.length]; const a = Math.random() * 6.28; (o as any).born = this.t; (o as any).dir = [Math.cos(a), Math.sin(a)]; (o as any).w = wash; o.setVisible(true).setPosition(m.p[0], m.p[2]); }
    for (const o of this.puffs) { if (!o.visible) continue; const age = this.t - (o as any).born, w = (o as any).w, d = (o as any).dir; if (age > 1.2) { o.setVisible(false); continue; }
      o.setPosition(m.p[0] + d[0] * (1.5 + age * 7), m.p[2] + d[1] * (1.5 + age * 7)).setDisplaySize(1.5 + age * 4, 1.5 + age * 4).setAlpha(0.32 * w * (1 - age / 1.2)); }
    // cloud shadows: each laid on a 900 m square that wraps round the camera, drifting with the wind
    const wd = this.p.wind, wl = Math.hypot(wd.to[0], wd.to[1]) || 1, drift = this.t * wd.speed * 4;
    this.clouds.forEach((o, i) => { const S = 1500, ox = ((i * 377.3) % S) + (wd.to[0] / wl) * drift, oz = ((i * 611.9) % S) + (wd.to[1] / wl) * drift;
      const x = this.camX + ((((ox - this.camX) % S) + S * 1.5) % S) - S / 2, z = this.camZ + ((((oz - this.camZ) % S) + S * 1.5) % S) - S / 2, r = 250 + (i * 67) % 150;   // 250 to 400 m across: an edge crosses the screen, never a whole shape
      o.setPosition(x, z).setDisplaySize(r * 1.25, r).setRotation(0.4 + i * 1.3); });
    // the wisps: above 15 m, a few thin ones below it, drifting back past it
    const wk = clamp((m.agl - 15) / 10, 0, 1);
    this.wisps.forEach((o, i) => { if (wk <= 0) { o.setVisible(false); return; } const S = 160, f = (i * 53.1 + this.t * (6 + m.speed() * 0.6)) % S;
      const x = m.p[0] + Math.sin(m.hd) * (S / 2 - f) + Math.cos(m.hd) * ((i * 29) % 50 - 25), z = m.p[2] - Math.cos(m.hd) * (S / 2 - f) + Math.sin(m.hd) * ((i * 29) % 50 - 25);
      o.setVisible(true).setPosition(x, z).setDisplaySize(44 + i * 9, 18 + i * 4).setRotation(m.hd + 1.57).setAlpha(0.25 * wk * Math.sin((f / S) * Math.PI)); });
    if (wash > 0.05) { const r0 = 2 + ((this.t * 9) % 6); g0.lineStyle(0.12, 0xfff2c8, 0.22 * wash * (1 - (r0 - 2) / 6)).strokeCircle(m.p[0], m.p[2], r0); g0.lineStyle(0.1, 0x6b5a2c, 0.18 * wash).strokeCircle(m.p[0], m.p[2], r0 * 0.6 + 1); }
    // the ring round the aircraft that points to where to go next
    const tg = m.target(), bear = Math.atan2(tg[0] - m.p[0], -(tg[1] - m.p[2])), dist = Math.hypot(tg[0] - m.p[0], tg[1] - m.p[2]);
    const pf = smoothstep(12, 30, dist);   // fades as the gate comes on screen close by, so it never covers it
    if (m.phase === 'fly' && m.stage >= 1 && dist > 8) { const rr = 3.8 * k, ex = X + Math.sin(bear) * rr, ez = Z - Math.cos(bear) * rr, a = 2.2 * k, b = 1.2 * k; gh.lineStyle(0.1 * k, 0xffffff, 0.4 * pf).strokeCircle(X, Z, rr); gh.fillStyle(0x141820, 0.6 * pf).fillCircle(ex, ez, a * 0.85); gh.fillStyle(m.stage > this.p.gates.length ? ORANGE : 0xffffff, 0.95 * pf).fillTriangle(ex + Math.sin(bear) * a, ez - Math.cos(bear) * a, ex + Math.cos(bear) * b - Math.sin(bear) * b * 0.6, ez + Math.sin(bear) * b + Math.cos(bear) * b * 0.6, ex - Math.cos(bear) * b - Math.sin(bear) * b * 0.6, ez - Math.sin(bear) * b + Math.cos(bear) * b * 0.6); }
  }
  private fence(g: Gfx, R: number) {
    const f = this.m.land.spec.fence;
    for (let i = 0; i + 1 < f.length; i++) { const [ax, az] = f[i], [bx, bz] = f[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.floor(len / 4);
      for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; if (Math.hypot(x - this.camX, z - this.camZ) > R) continue; g.fillStyle(0x5a4a38, 1).fillCircle(x, z, 0.12); if (k < n) g.lineStyle(0.03, 0x8c8a86, 0.6).lineBetween(x, z, ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n); } }
  }
  private power(ox: number, oz: number, sx: number, sz: number, R: number) {
    const m = this.m, g = this.gWire, gl = this.gLow; g.clear();
    for (let i = 0; i < m.poles.length; i++) {
      const a = m.poles[i], b = m.poles[i + 1], ya = m.ground(a.x, a.z), near = Math.hypot(a.x - this.camX, a.z - this.camZ) < R + 80;
      const dx = b ? b.x - a.x : a.x - m.poles[i - 1].x, dz = b ? b.z - a.z : a.z - m.poles[i - 1].z, l = Math.hypot(dx, dz), px = -dz / l, pz = dx / l;
      if (near) {
        gl.fillStyle(0x000000, 0.25).fillCircle(a.x + sx * WIRE_TOP * 0.5, a.z + sz * WIRE_TOP * 0.5, 0.35);
        g.lineStyle(0.3, 0x4a3a2a, 1).lineBetween(a.x, a.z, a.x + ox * (WIRE_TOP + 0.6), a.z + oz * (WIRE_TOP + 0.6));
        g.lineStyle(0.22, 0x3a2e22, 1).lineBetween(a.x + ox * WIRE_TOP - px * 1.3, a.z + oz * WIRE_TOP - pz * 1.3, a.x + ox * WIRE_TOP + px * 1.3, a.z + oz * WIRE_TOP + pz * 1.3);
      }
      if (!b || !(near || Math.hypot(b.x - this.camX, b.z - this.camZ) < R + 80)) continue;
      const yb = m.ground(b.x, b.z);
      for (const s of [-WIRE_SPREAD, 0, WIRE_SPREAD]) {
        let x0 = 0, z0 = 0;
        for (let k = 0; k <= 10; k++) { const u = k / 10, gy = m.ground(a.x + dx * u, a.z + dz * u), y = ya + (yb - ya) * u + WIRE_TOP - WIRE_SAG * 4 * u * (1 - u) - gy, x = a.x + dx * u + px * s + ox * y, z = a.z + dz * u + pz * s + oz * y;
          if (k) { g.lineStyle(Math.max(0.06, 1.1 / this.ppm), 0x1d1f22, 0.85).lineBetween(x0, z0, x, z); gl.lineStyle(0.05, 0x000000, 0.12).lineBetween(x0 - ox * y + sx * y, z0 - oz * y + sz * y, x - ox * y + sx * y, z - oz * y + sz * y); }
          x0 = x; z0 = z; }
      }
      if (m.crossedSpans().has(i)) for (const u of [0.25, 0.5, 0.75]) {   // orange marker balls on the middle wire, where the course crosses
        const gy = m.ground(a.x + dx * u, a.z + dz * u), y = ya + (yb - ya) * u + WIRE_TOP - WIRE_SAG * 4 * u * (1 - u) - gy, x = a.x + dx * u, z = a.z + dz * u;
        gl.fillStyle(0x000000, 0.18).fillCircle(x + sx * y, z + sz * y, 0.32);
        g.fillStyle(0xff7a1c, 1).fillCircle(x + ox * y, z + oz * y, Math.max(0.32, 2 / this.ppm)); g.fillStyle(0xffd2a0, 0.8).fillCircle(x + ox * y - 0.08, z + oz * y - 0.08, Math.max(0.1, 0.7 / this.ppm)); }
    }
  }

  // ------------------------------------------------------------------ the HUD
  buildHud() {
    this.hud = this.add.graphics(); this.mini = this.add.graphics(); this.plate = this.add.graphics();
    const t = (k: string, x: number, y: number, col = '#ffffff', size = 5, w = '700') => (this.tx[k] = T(this, x, y, '', col, size, w));
    t('task', 314, 6, GOLD, 5.2).setOrigin(1, 0).setAlign('right').setWordWrapWidth(176).setStroke('#141820', 1.4);
    t('task2', 314, 14, '#dfe6f4', 4.2, '600').setOrigin(1, 0).setAlign('right').setWordWrapWidth(176).setStroke('#141820', 1.2);
    t('msg', W / 2, 36, GOLD, 8.5).setOrigin(0.5).setAlign('center').setStroke('#141820', 2.2);
    t('msg2', W / 2, 46.5, '#ffffff', 5).setOrigin(0.5).setAlign('center').setStroke('#141820', 1.6);
    t('alt', 290, 0, '#ffffff', 5).setOrigin(1, 0.5);
    for (const h of [5, 10, 20, 40]) t('tk' + h, 0, 0, '#ffffff', 3.3, '600').setOrigin(0, 0.5).setText(String(h)).setAlpha(0.6);
    t('edge', 0, 0, '#ffffff', 4.2).setOrigin(0.5, 0).setStroke('#141820', 1.2);
    t('altH', 305, 33, DIM, 3.6).setOrigin(0.5, 1);
    t('spd', 66, 163, '#ffffff', 7.5);
    t('spdU', 66, 172, DIM, 3.6, '600');
    t('bat', 112, 163, '#ffffff', 5);
    t('time', 172, 163, '#ffffff', 5);
    t('best', 172, 171.5, DIM, 3.6, '600');
    t('hit', 222, 163, '#ffffff', 5);
    t('gate', 222, 171.5, DIM, 3.6, '600');
  }
  private plate!: Gfx;
  drawHud() {
    const m = this.m, g = this.hud, p = this.p, tx = this.tx; g.clear();
    // the altitude tape: 0 to 40 m over the ground, the band the next gate asks for, where the aircraft is, and its climb
    // on a square-root scale, so the low gates' bands (1.5 to 5 m) are as tall as the high ones'
    const X = 300, Y0 = 146, Y1 = 38, yOf = (h: number) => Y0 - Math.sqrt(clamp(h, 0, p.ceiling) / p.ceiling) * (Y0 - Y1);
    g.fillStyle(0x0b0e18, 0.55).fillRoundedRect(X - 3, Y1 - 3, 15, Y0 - Y1 + 6, 2);
    for (const h of [0, 1, 2, 3, 4, 5, 7.5, 10, 15, 20, 25, 30, 35, 40]) if (h <= p.ceiling) { const big = h === 0 || h === 5 || h === 10 || h === 20 || h === 40; g.lineStyle(0.4, 0xffffff, big ? 0.55 : 0.25).lineBetween(X, yOf(h), X + (big ? 5 : 3), yOf(h)); }
    for (const h of [5, 10, 20, 40]) tx['tk' + h].setPosition(X + 12.5, yOf(h)).setVisible(h <= p.ceiling);
    const band = m.stage === 0 ? [p.hover.lo, p.hover.hi] : m.gate() ? [m.gate()!.lo, m.gate()!.hi] : [0, 0.6];
    const inBand = m.agl >= band[0] && m.agl <= band[1];
    g.fillStyle(inBand ? 0x7cff8a : 0xff8a1c, 0.35 + 0.15 * Math.sin(this.t * 5)).fillRect(X + 1, yOf(band[1]), 8, Math.max(1, yOf(band[0]) - yOf(band[1])));
    g.lineStyle(0.5, inBand ? 0x7cff8a : 0xff8a1c, 0.9).strokeRect(X + 1, yOf(band[1]), 8, Math.max(1, yOf(band[0]) - yOf(band[1])));
    // the power line, when the way it is flying crosses it in the next 80 m: a red block at the wires' height, the one thing on the course that ends the flight
    { const sp = m.speed(), fx = sp > 1 ? m.v[0] / sp : Math.sin(m.hd), fz = sp > 1 ? m.v[2] / sp : -Math.cos(m.hd); let prev = m.wireAt(m.p[0], m.p[2]);
      for (let r = 2; r <= 80; r += 2) { const x = m.p[0] + fx * r, z = m.p[2] + fz * r, w = m.wireAt(x, z);
        if (w && prev && Math.sign(w.d) !== Math.sign(prev.d) && Math.abs(w.d) < 4) { const hw = w.y - m.ground(x, z), k = 1 - smoothstep(40, 80, r);
          g.fillStyle(0xff3b2f, 0.35 + 0.5 * k).fillRect(X - 1, yOf(hw + 1.2), 11, Math.max(1.5, yOf(hw - 1.2) - yOf(hw + 1.2)));
          g.lineStyle(0.6, 0xff3b2f, 0.9 * (0.4 + 0.6 * k)).lineBetween(X - 3, yOf(hw), X + 12, yOf(hw)); break; }
        prev = w; } }
    const ya = yOf(m.agl);
    g.fillStyle(0xffffff, 1).fillTriangle(X - 1, ya, X - 5, ya - 2.4, X - 5, ya + 2.4);
    if (Math.abs(m.v[1]) > 0.2) g.lineStyle(0.8, 0xffffff, 0.7).lineBetween(X + 5, ya, X + 5, ya - m.v[1] * 4);
    tx.alt.setPosition(X - 6, ya).setText(`${m.agl.toFixed(m.agl < 10 ? 1 : 0)} m`);
    tx.altH.setText('HEIGHT');
    // the strip along the bottom: speed, battery, time against par, strikes and gates
    g.fillStyle(0x0b0e18, 0.6).fillRoundedRect(62, 160, 194, 17, 3);
    const kmh = Math.round(m.speed() * 3.6);
    tx.spd.setText(String(kmh)); tx.spdU.setText('KM/H · MAX 102');
    const bc = m.battery < p.battery.low ? 0xff5a4a : m.battery < p.battery.warn ? 0xffb44a : 0x7cff8a;
    g.fillStyle(0xffffff, 0.15).fillRect(112, 172, 50, 2.6); g.fillStyle(bc, 0.95).fillRect(112, 172, 50 * m.battery / 100, 2.6);
    tx.bat.setText(`BATTERY ${Math.round(m.battery)}%`).setColor(m.battery < p.battery.warn ? RED : '#ffffff');
    tx.time.setText(`${mmss(m.flown)}  /  PAR ${mmss(p.par)}`).setColor(m.flown > p.par ? RED : '#ffffff');
    const sp = this.split && this.t - this.split.t < 4 ? this.split : undefined;
    tx.best.setText(sp ? `SPLIT ${sp.s}` : this.best ? `BEST ${mmss(this.best.t)}` : '').setColor(sp ? (sp.good ? GREEN : RED) : DIM);
    tx.hit.setText(m.strikes ? `STRIKES ${m.strikes}` : 'CLEAN').setColor(m.strikes ? RED : GREEN);
    tx.gate.setText(m.stage === 0 ? 'HOVER CHECK' : m.stage > p.gates.length ? 'LAND ON THE MAT' : `GATE ${m.stage} OF ${p.gates.length}`);
    // in 3D, the next gate off the side of the picture: an arrow at that edge, and how far
    const tg = m.target(), tgd = Math.hypot(tg[0] - m.p[0], tg[1] - m.p[2]), vh = this.x3?.viewHd;
    const rel = vh === undefined ? 0 : Math.atan2(Math.sin(Math.atan2(tg[0] - m.p[0], -(tg[1] - m.p[2])) - vh), Math.cos(Math.atan2(tg[0] - m.p[0], -(tg[1] - m.p[2])) - vh));
    const edge = vh !== undefined && m.phase === 'fly' && m.stage >= 1 && tgd > 12 && Math.abs(rel) > 0.75;
    if (edge) { const sd = Math.sign(rel), ex = sd > 0 ? 284 : 36, ey = 88, a = 0.75 + 0.25 * Math.sin(this.t * 6);
      g.fillStyle(0x0b0e18, 0.5).fillCircle(ex, ey, 9); g.fillStyle(m.stage > p.gates.length ? 0xff8a1c : 0xffffff, a).fillTriangle(ex + sd * 6, ey, ex - sd * 3, ey - 5, ex - sd * 3, ey + 5);
      tx.edge.setPosition(ex, ey + 10).setText(Math.abs(rel) > 2.4 ? `behind · ${Math.round(tgd)} m` : `${Math.round(tgd)} m`); }
    tx.edge.setVisible(edge);
    // the map: north up, the course, the aircraft
    this.drawMini();
    // what to do now
    const [a, b] = this.task();
    if (a !== this.lastTask) { this.lastTask = a; this.taskT = this.t; }
    const fa = clamp(0.25 + (this.t - this.taskT) * 3, 0.25, 1);
    tx.task.setText(a).setAlpha(fa); tx.task2.setText(b).setAlpha(fa);
    const pw = Math.max(tx.task.width, b ? tx.task2.width : 0) + 8, ph = (b ? tx.task2.y + tx.task2.height : tx.task.y + tx.task.height) - 3;
    this.plate.clear().fillStyle(0x0b0e18, 0.5).fillRoundedRect(318 - pw, 3, pw, ph, 3);
    // what just happened
    const age = this.t - this.msgT;
    tx.msg.setText(this.msg).setColor(this.msgCol).setAlpha(clamp(2.6 - age, 0, 1)).setScale(1 + Math.max(0, 0.25 - age) * 0.8);
    tx.msg2.setAlpha(clamp(2.6 - age, 0, 1));
  }
  /** The map's frame: the course (its line, the gates and the mat) fitted to the circle, north up. */
  private miniFit?: { ox: number; oz: number; s: number };
  private drawMini() {
    const g = this.mini, m = this.m, p = this.p, cx = 33, cy = 146, R = 27; g.clear();
    g.fillStyle(0x0b0e18, 0.6).fillCircle(cx, cy, R + 2); g.lineStyle(0.5, 0xffffff, 0.25).strokeCircle(cx, cy, R + 2);
    const path = m.path();
    if (!this.miniFit) {
      const pts: V2[] = [...path, ...p.gates.map((q) => q.at), p.mat];
      const x0 = Math.min(...pts.map((q) => q[0])), x1 = Math.max(...pts.map((q) => q[0])), z0 = Math.min(...pts.map((q) => q[1])), z1 = Math.max(...pts.map((q) => q[1]));
      const ox = (x0 + x1) / 2, oz = (z0 + z1) / 2, far = Math.max(...pts.map((q) => Math.hypot(q[0] - ox, q[1] - oz)));
      this.miniFit = { ox, oz, s: (R - 3) / far };
    }
    const { ox, oz, s } = this.miniFit;
    const at = (x: number, z: number): V2 => { const dx = (x - ox) * s, dz = (z - oz) * s, l = Math.hypot(dx, dz); return l > R ? [cx + (dx * R) / l, cy + (dz * R) / l] : [cx + dx, cy + dz]; };
    const inside = (x: number, z: number) => Math.hypot((x - ox) * s, (z - oz) * s) < R - 0.5;
    // a line on the land, cut into short pieces, with the pieces off the map left out
    const line = (pts: V2[]) => { for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 6; k++) {
      const u0 = k / 6, u1 = (k + 1) / 6, xa = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u0, za = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u0, xb = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u1, zb = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u1;
      if (inside(xa, za) && inside(xb, zb)) { const [a1, b1] = at(xa, za), [a2, b2] = at(xb, zb); g.lineBetween(a1, b1, a2, b2); } } };
    g.lineStyle(1, 0x5fa0c8, 0.6); line(m.land.spec.creek);
    g.lineStyle(0.8, 0xff5a3a, 0.85); line(m.poles.map((q) => [q.x, q.z] as V2));   // the power line: the one thing that ends the flight
    g.lineStyle(0.5, 0xffffff, 0.3); line(path);
    const [lx, lz] = at(m.land.spec.loneOak[0], m.land.spec.loneOak[1]); g.fillStyle(0x4f7a32, 0.9).fillCircle(lx, lz, Math.max(1.4, 11 * s));
    // the gates: a bar across the way through each; the ones flown green, the ones to come white, the next one big and orange
    // (gate 1 is the next one from the start: on the mat and through the hover check too)
    const ni = Math.max(1, m.stage), home = ni > p.gates.length, ng = home ? undefined : p.gates[ni - 1], tg = ng ? ng.at : p.mat;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 6), live = m.phase !== 'done' && m.phase !== 'fail';
    const bar = (x: number, y: number, n: V2, half: number) => g.lineBetween(x - n[1] * half, y + n[0] * half, x + n[1] * half, y - n[0] * half);
    p.gates.forEach((q, i) => { if (q === ng) return; const [x, y] = at(q.at[0], q.at[1]), done = i + 1 < m.stage;
      g.lineStyle(done ? 0.8 : 1, done ? 0x7cff8a : 0xffffff, done ? 0.55 : 0.85); bar(x, y, gateN(q), 1.7); });
    const [mx, mz] = at(p.mat[0], p.mat[1]);
    if (!home) g.lineStyle(0.6, 0xd8d8d8, 0.9).strokeCircle(mx, mz, 1.6).fillStyle(0xd8d8d8, 0.9).fillCircle(mx, mz, 0.55);
    // the way to the next target: a dashed orange line from the aircraft
    const [x, y] = at(m.p[0], m.p[2]), [tx, ty] = at(tg[0], tg[1]);
    if (live) { const d = Math.hypot(tx - x, ty - y), n = Math.floor(d / 2.4), off = (this.t * 3) % 1;
      g.lineStyle(0.8, ORANGE, 0.9); for (let k = 0; k < n; k++) { const u0 = ((k + off) * 2.4) / d, u1 = Math.min(1, u0 + 1.3 / d); if (u0 < 1) g.lineBetween(x + (tx - x) * u0, y + (ty - y) * u0, x + (tx - x) * u1, y + (ty - y) * u1); } }
    // the next target: a ring that pulses out round it, and the gate's bar (or the mat) in orange on a dark disc
    if (live) {
      g.lineStyle(1, ORANGE, 1 - pulse).strokeCircle(tx, ty, 3.2 + 3.4 * pulse);
      g.fillStyle(0x0b0e18, 0.75).fillCircle(tx, ty, 3.2).lineStyle(0.6, ORANGE, 1).strokeCircle(tx, ty, 3.2);
      if (home) g.fillStyle(ORANGE, 1).fillCircle(tx, ty, 1.4);
      else { g.lineStyle(1.8, ORANGE, 1); bar(tx, ty, gateN(ng!), 2.9); }
    }
    const h = m.hd; g.fillStyle(0xffffff, 1).fillTriangle(x + Math.sin(h) * 3, y - Math.cos(h) * 3, x + Math.cos(h) * 1.6 - Math.sin(h) * 1.4, y + Math.sin(h) * 1.6 + Math.cos(h) * 1.4, x - Math.cos(h) * 1.6 - Math.sin(h) * 1.4, y - Math.sin(h) * 1.6 + Math.cos(h) * 1.4);
    g.fillStyle(0xffffff, 0.6).fillTriangle(cx, cy - R - 1, cx - 1.6, cy - R + 2.4, cx + 1.6, cy - R + 2.4);
  }
  /** The line at the top right: the job now, and how to do it. */
  private task(): [string, string] {
    const m = this.m, p = this.p, g = m.gate();
    if (m.phase === 'ground' || m.phase === 'spin') return [m.phase === 'spin' ? 'Motors spinning up…' : 'Ready on the mat', `Hold ${CLIMB} to start the motors and lift off`];
    if (m.phase === 'landed') return ['On the ground', `${CLIMB} lifts off again`];
    if (m.phase === 'done') return ['Down on the mat', 'Motors spinning down'];
    if (m.phase === 'fail') return ['Flight over', ''];
    if (m.auto) return ['Auto-landing', `The radar brings it down where it is · ${UP} ${LEFT} ${RIGHT} ${CLIMB} take it back`];
    if (m.stage === 0) { const left = Math.max(0, p.hover.hold - m.holdT); return [`Hover check: hold between ${p.hover.lo} and ${p.hover.hi} m`, m.holdT > 0 ? `Steady… ${left.toFixed(1)} s` : `${CLIMB} climbs, ${SINK} descends; let go and it holds its height`]; }
    if (g) {
      const d = Math.hypot(g.at[0] - m.p[0], g.at[1] - m.p[2]);
      const miss = this.t - m.missT < 2.5 ? (m.lastMiss === 'high' ? 'Too high: come round again, lower' : m.lastMiss === 'low' ? 'Too low: come round again, higher' : m.lastMiss === 'wrong' ? 'The wrong way: come round, through it from the other side' : 'Wide: come round again, through the middle') : '';
      // coming at it fast and off to one side: the aircraft turns slowly at speed, so say to slow down for it
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(g.at[0] - m.p[0], m.p[2] - g.at[1]) - m.hd), Math.cos(Math.atan2(g.at[0] - m.p[0], m.p[2] - g.at[1]) - m.hd)));
      const fast = !miss && d < 70 && m.speed() > 14 && off > 0.9 ? `Too fast for this turn: ${DOWN} slows it` : '';
      return [`Gate ${m.stage} of ${p.gates.length}: ${g.say}`, miss || fast || `${g.lo}–${g.hi} m up · ${Math.round(d)} m away${this.coach && m.stage === 1 ? ` · ${UP} flies ahead, ${LEFT} ${RIGHT} turn` : ''}`];
    }
    const d = Math.hypot(p.mat[0] - m.p[0], p.mat[1] - m.p[2]);
    return ['Back to the mat and land', d > 40 && m.agl > 8 ? `${Math.round(d)} m · dive for the mat: ${UP} and ${SINK} together, then slow down over it` : d > 6 ? `${Math.round(d)} m · slow down over it, then ${SINK} (or ${AUTOK}) to set it down` : m.speed() > p.landing.drift ? 'Let go of the stick: stop over the middle' : `${SINK} to set it down gently, square on the ring`];
  }
  private split?: { s: string; good: boolean; t: number };
  private nearO?: object;
  private say(s: string, sub = '', col = GOLD) { this.msg = s; this.msgT = this.t; this.msgCol = col; this.tx.msg2.setText(sub); }

  // ------------------------------------------------------------------ the frame
  update(_t: number, dms: number) {
    if (!this.m) return;   // XG: still loading
    const dt = Math.min(0.05, dms / 1000), m = this.m; this.t += dt;
    if (!this.ended || m.phase === 'done' || m.phase === 'fail') {
      const inp = this.ended ? { fwd: 0, turn: 0, up: 0, down: 0, auto: false } : AUTO ? m.bot() : this.controls();
      m.step(dt, inp);
      for (const e of m.ev.splice(0)) this.event(e);
    }
    if (this.x3) this.x3.set(this.t, dt); else this.draw2d(dt);
    this.drawHud();
    this.noise(dt);
    if (this.hf) this.hf.set({ agl: m.agl, speed: m.speed(), hd: this.camHd });
    if (!this.ended && (m.phase === 'done' || m.phase === 'fail')) { this.ended = true; this.endT = this.t; }
    if (this.ended && this.endT >= 0 && this.t - this.endT > (AUTO ? 1.5 : 2.6)) { this.endT = -1; this.end(); }
  }
  private controls(): Input {
    const st = stick(), dead = (v: number) => Math.sign(v) * clamp((Math.abs(v) - 0.12) / 0.7, 0, 1);
    return {
      fwd: st ? -dead(st.y) : (held('up') ? 1 : 0) - (held('down') ? 1 : 0),
      turn: st ? dead(st.x) : (held('right') ? 1 : 0) - (held('left') ? 1 : 0),
      up: held('a') ? 1 : 0, down: held('b') ? 1 : 0, auto: just('c'),
    };
  }
  private event(e: Ev) {
    const m = this.m, p = this.p;
    switch (e.k) {
      case 'spin': snd.power(); this.score?.hit('spin'); break;
      case 'lift': this.say('Lift-off', 'Hold a hover between 2 and 4 m'); break;
      case 'hover': snd.steady(); this.score?.hit('hover'); this.say('Steady hover', `Now gate 1: ${p.gates[0].say.toLowerCase()}`, GREEN); break;
      case 'gate': {
        snd.chime(e.i!);
        if (p.gates[e.i!].kind === 'tape') snd.tape(); else if (p.gates[e.i!].kind === 'balloons') snd.thrum();
        this.score?.hit('gate');
        const b = this.best?.splits[e.i!], dt = b !== undefined ? m.passed[e.i!] - b : undefined, split = dt === undefined ? '' : `  ${dt < 0 ? '−' : '+'}${Math.abs(dt).toFixed(1)} s`;
        this.split = dt === undefined ? undefined : { s: split.trim(), good: dt < 0, t: this.t };
        this.say((e.i! + 1 === p.gates.length ? 'Last gate!' : `Gate ${e.i! + 1} ✓`), e.i! + 1 === p.gates.length ? 'Now back to the mat, and land softly' : p.gates[e.i! + 1].say, GREEN); break;
      }
      case 'miss': snd.deny(); this.say(e.s === 'high' ? 'Too high' : e.s === 'low' ? 'Too low' : 'Too wide', 'Come round and try again', RED); break;
      case 'order': if (this.t - this.msgT > 2) this.say(`Gate ${e.i} first`, this.x3 ? 'The arrows on the ground point to it' : 'The ring round the aircraft points to it', RED); break;
      case 'check': snd.deny(); this.say('Hover check first', `Hold still between ${p.hover.lo} and ${p.hover.hi} m for ${p.hover.hold} s: then the gates count`, RED); break;
      case 'wrong': snd.deny(); this.say('Wrong way', 'Through it from the other side', RED); break;
      case 'wires': snd.alarm(); this.say('Power line ahead', 'Under the wires, low, or well over them', RED); break;
      case 'under': snd.under(); this.say('Under the wires', '', GREEN); break;
      case 'herd': if (this.t - this.msgT > 2.5) { snd.moo(); this.say('The herd trots off', 'Cattle do not like eight motors', GOLD); } break;
      case 'hit': snd.crash(); this.score?.hit('strike'); this.shakeK = 1; this.say('Strike!', e.s || '', RED); break;
      case 'hard': snd.thud(); this.score?.hit('strike'); this.shakeK = 0.8; this.say('Hard landing', 'A strike', RED); break;
      case 'wire': snd.crash(); this.shakeK = 1; this.say('Into the power line', 'The flight is over', RED); break;
      case 'warn': snd.alarm(); this.say('Battery low', 'Head back towards the mat', RED); break;
      case 'low': snd.alarm(); this.say('Battery critical', 'It will land itself soon', RED); break;
      case 'auto': snd.select(); if (e.s === 'battery') this.say('Auto-landing', 'The battery is nearly flat', RED); break;
      case 'ceiling': snd.deny(); this.say('Ceiling', `${p.ceiling} m is as high as this course flies`, RED); break;
      case 'fence': snd.deny(); this.say('The edge of the field', 'The flight computer turns it back', RED); break;
      case 'touch': snd.scuff(); if (m.stage > p.gates.length) this.say('Down, but not on the mat', `${CLIMB} lifts off again`, RED); break;
      case 'egg': snd.egg(); this.say('A present under the oaks', 'An easter egg', GOLD); break;
      case 'done': { const l = m.land0!, soft = l.sink <= p.landing.sink && l.drift <= p.landing.drift && l.off <= p.landing.centre;
        if (soft) snd.scuff(); else snd.thud(); this.score?.hit(soft ? 'soft' : 'hard');
        this.say(soft ? 'Touchdown' : 'Down, but not softly', `${l.sink.toFixed(1)} m/s down, ${l.drift.toFixed(1)} m/s across, ${l.off.toFixed(1)} m from the middle`, soft ? GREEN : GOLD); break; }
      case 'fail': snd.lose(); this.score?.stop(1.5); this.score = undefined; break;
    }
  }
  /** The motors' sound: up with the thrust they make, a little with speed; the wind across the field. */
  private noise(dt: number) {
    const m = this.m, flying = m.phase === 'fly';
    // in a turn at speed the motors work harder: the turn rate times the speed is the push sideways
    const yaw = dt > 0 ? Math.abs(Math.atan2(Math.sin(m.hd - this.lastHd), Math.cos(m.hd - this.lastHd))) / dt : 0; this.lastHd = m.hd;
    this.turnLoad += (clamp((yaw * m.speed()) / 9, 0, 1) - this.turnLoad) * Math.min(1, dt * 4);
    const thrust = flying ? clamp(0.55 + m.v[1] * 0.08 + m.speed() / VMAX * 0.3 + this.turnLoad * 0.12, 0, 1) : m.spin * 0.45;
    this.rotor?.set(m.spin * (flying ? 1 : 0.7), thrust);
    this.wind?.set(0.35 + 0.65 * m.speed() / VMAX, 0.3 + 0.7 * clamp(m.agl / 30, 0, 1));
    // the power line buzzes when it is close: it warns by ear
    const w = m.wireAt(m.p[0], m.p[2]); this.hum?.set(w ? clamp(1 - (Math.hypot(w.d, Math.max(0, Math.abs(m.p[1] - w.y) - 3)) - 4) / 21, 0, 1) * 0.9 : 0, 0);
    // a hawk on the climb, once
    if (flying && m.gate()?.kind === 'balloons' && m.agl > 14 && !this.said.has('hawk')) { this.said.add('hawk'); snd.hawk(); }
    { const g = m.gate(); if (flying && g && m.stage === this.p.gates.length && !this.said.has('swell') && Math.hypot(g.at[0] - m.p[0], g.at[1] - m.p[2]) / Math.max(m.speed(), 1) < 1.5) { this.said.add('swell'); snd.swell(1.4); } }   // a cymbal swells into the last gate
    // the band: which section, and how fast it goes
    { const G = this.p.gates, g = m.gate(), i = m.stage - 1, home = Math.hypot(this.p.mat[0] - m.p[0], this.p.mat[1] - m.p[2]);
      const mode = !flying ? (m.stage > 0 ? 'hover' : 'idle') : m.stage === 0 ? 'hover' : m.stage > G.length ? (home < 40 ? 'final' : 'home')
        : g?.kind === 'balloons' ? 'lift' : g?.kind === 'tape' && (G[i - 1]?.kind === 'tape' || G[i + 1]?.kind === 'tape') ? 'tiptoe' : 'groove';   // tiptoe: a run of low tapes (the avenue)
      this.score?.set({ mode, speed: m.speed() / VMAX }); }
    // a whoosh as an oak's crown or a pole goes by close at speed
    if (m.phase === 'fly' && m.speed() > 12) {
      let near: object | undefined;
      for (const o of m.land.oaksNear(m.p[0], m.p[2], 24)) if (Math.hypot(m.p[0] - o.x, m.p[2] - o.z) - o.r < 4 && m.p[1] < m.ground(o.x, o.z) + o.h + 2) near = o;
      for (const pl of m.poles) if (Math.hypot(m.p[0] - pl.x, m.p[2] - pl.z) < 5) near = pl;
      if (near && near !== this.nearO) snd.whoosh();
      this.nearO = near;
    }
  }
  private end() {
    const m = this.m, p = this.p; this.rotor?.stop(); this.wind?.stop(); this.score?.stop(0.8); this.score = undefined;   // its ending is played by then; the card has its own sound
    if (m.phase === 'fail') {
      const why = this.m.wireHit ? 'It flew into the power line. Its wires cross the course twice, about 10 m up between the poles: pass under them low, or over them with room to spare.' : 'The battery ran flat before it was back on the mat. Fly the gates in a smooth line, and come straight home after the last one.';
      return void finish(this, this.def, { success: false, title: this.m.wireHit ? 'Into the wires' : 'Out of battery', text: why });
    }
    const mk = m.marks(), l = m.land0!;
    const title = mk.stars === 3 ? 'A revelation' : mk.stars === 2 ? 'A good first flight' : 'Down safely';
    // the best round on this device
    let bestLine = '';
    if (!AUTO) { const all = bests(), b = all[this.def.id];
      if (!b || l.t < b.t) { all[this.def.id] = { t: l.t, splits: [...m.passed] }; try { localStorage.setItem(BEST_KEY, JSON.stringify(all)); } catch { /* private mode */ } bestLine = b ? ` A new best, ${(b.t - l.t).toFixed(1)} s faster than ${mmss(b.t)}.` : ''; }
      else bestLine = ` Your best is ${mmss(b.t)}.`; }
    const parts = [`Round the course in ${mmss(l.t)} (par ${mmss(p.par)})`, mk.clean ? 'touching nothing' : `${m.strikes} strike${m.strikes === 1 ? '' : 's'}`, mk.soft ? `a soft landing, ${l.off.toFixed(1)} m from the middle` : `a landing at ${l.sink.toFixed(1)} m/s, ${l.off.toFixed(1)} m from the middle`];
    const miss = [!mk.clean && 'touch nothing', !mk.soft && `land square on the ring (within ${p.landing.centre} m) and gently, stopped first`, !mk.quick && `get round inside ${mmss(p.par)}`].filter(Boolean) as string[];
    finish(this, this.def, { success: true, stars: mk.stars, egg: m.egg, title, text: `${parts.join(', ')}.${bestLine}${miss.length ? ` For more stars: ${miss.join('; ')}.` : ''}` });
  }
  shot(): Promise<string> {
    if (this.x3) return this.x3.shot();
    return new Promise((done) => (this.game.renderer as any).snapshot((img: HTMLImageElement) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d')!.drawImage(img, 0, 0); done(c.toDataURL('image/jpeg', 0.9)); }));
  }
}
