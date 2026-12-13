import Phaser from 'phaser';
import { W, H, T, held, just, stick, finish, cam, xgOn, who, overlayOpen, SCENE_FOR, OWN_MUSIC, type Hint } from '../core';
import { snd, music, stopLoops, loop, Loop } from '../audio';
import type { LevelDef } from '../content';
import { can3d, getEngine, Engine, Frame, V3, norm } from '../gfx3d/engine';
import { buildLandOff, heightAt, at, type Land, type Raw } from '../survey/land';
import { Survey, Bot, VMAX, EDGE_WARN, KNOB_SECS, type Params, type Input, clearOf } from '../survey/model';
import { Track, seat, TN, TC, type Seat } from '../survey/track';
import { Spill, Sink, Roost, WATER, type Soil } from '../survey/thrown';
import { Birds } from '../survey/birds';
import { StockPose } from '../survey/stockPose';
import { Crabs } from '../survey/crabs';
import { PN } from '../survey/prints';
import { RideScore } from '../survey/score';
import { BikeSound } from '../survey/engine';
import { landBox } from '../survey/minimap';
import { TOUCH } from './guide';
import { surveyCard, surveyMap, fullMap } from './surveyLoad';
/** How many sets of rings the water keeps, and for how long each (s): see stir. */
const WAKES = 24, WAKE_T = 3.2;
/** The map in the corner: the whole land, in a box this many game units on its longer side. */
const MAP_S = 56;

const AUTO = new URLSearchParams(location.search).has('auto');
const RAD = Math.PI / 180, TAU = Math.PI * 2, clamp = Phaser.Math.Clamp;
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const wrap = (a: number) => Phaser.Math.Angle.Wrap(a);
/** A direction from a compass bearing and a height over the horizon, in the world's axes (x east, y up, z south). */
const sky = (az: number, el: number): V3 => [Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD)];
const AMBER = '#ffcf6b', DIM = '#c9d2e4';
/** The ride's light is the game's own (the account gives no day): sunset on a midsummer evening, the sun going down over Hawke
 *  Bay on the bearing it sets on here in December, from under four degrees up to the horizon by the time the par is up. It keeps
 *  to that bearing, so the land's shadows are worked out for it once (Engine.setSurveySun). The last shot's is the real one: 4:20 pm on 25 May 2017, 37 minutes before
 *  sunset, the sun under 6° up in the west-north-west (worked out from the date, the hour and the place). */
const RIDE_SUN = { az: 241, el0: 3.4, el1: 1.1 }, TEST_SUN = { az: 303, el: 5.7 };
/** The lands a level can be set on (`params.data`): each a data set made by scripts/survey-data.mjs, and whose it is (shown while it loads, and in the help). */
const DATA: Record<string, { load: () => Promise<{ default: unknown }>; credit: string }> = {
  mahia: { load: () => import('../survey/land.json'), credit: 'Ground: LINZ, NZ 8 m DEM (CC BY 4.0) · Map: © OpenStreetMap contributors (ODbL)' },
};
/** The last shot, where a level does not say: the pad's heading, the camera's place from the site, its field of view. Ignition comes GO seconds after the stake. */
const SHOT = { pad: 0.75, cam: [129, 14, 77] as [number, number, number], fov: 38 }, GO = 16.4;
/** How many jumps on a touch screen say how to do a trick (see update). */
const TRICK_TELLS = 3;
/** A thumb on the touch stick steers in proportion: nothing in the middle fifth, full lock from about three quarters across. */
const steerFrom = (st: { x: number } | null) => (st ? Math.sign(st.x) * Math.min(1, Math.max(0, Math.abs(st.x) - 0.12) / 0.6) : null);
const JUMP = TOUCH ? 'A' : 'Space', TRICK = TOUCH ? 'C' : 'Shift', [GO_ON, BACK, LEFT, RIGHT] = TOUCH ? ['▲', '▼', '◀', '▶'] : ['↑', '↓', '←', '→'];   // what the keys are called where he plays
const QUARTERS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
const MOUNT = 8.7;   // from the pad's deck up to the rocket's origin (the middle of stage one), as in the launch levels

/**
 * "Go Find the Launch Site" in XG: the open ride. The rules are src/survey/model.ts on the land of src/survey/land.ts; the
 * picture is the 3D renderer's (gfx3d/survey.ts), under Phaser's clear canvas, which keeps the HUD. In SD and HD the level is
 * the side-on ride (Ride.ts), which this scene hands over to with the level's `walk` params.
 *
 * After the stake goes in, one continuous shot: the camera cranes back off the headland, a night and a winter's day run past
 * in a few seconds while the pad that was built there stands up, and Electron's first flight leaves from the spot.
 */
export class SurveyScene extends Phaser.Scene {
  fixedMusic = OWN_MUSIC;   // (core.ts: the soundtrack button is dimmed here, and says this)
  def!: LevelDef; p!: Params; m!: Survey; bot?: Bot; land!: Land; eng!: Engine; box?: HTMLDivElement; bg0: any;
  ok = false; off = false; frames = 0; t = 0; ended = false; fin = -1; finCam?: { pos: V3; look: V3 }; go = -1; skip = false; run = 0;
  peg?: V3;   // the stake, where it went in: beside the bike
  camHd = 0; camY = 0; camMode = 0; camPos: V3 = [0, 0, 0]; camLook: V3 = [0, 0, 0]; fov = 62; f?: Frame;
  birds?: Birds; crabs?: Crabs; marks = new Float32Array(28); herd = new StockPose();
  crate?: [number, number, number, number];   // the old shipping container (the easter egg): the middle of its floor and its heading
  star?: [number, number, number, number]; glint = 0; inSight = 0; sightT = 0;   // the Humanity Star on the shore (the second egg): its middle, sunk a little into the sand, and how much of it is in sight from the camera 0..1 (eased); when it was last looked for from the rim (see seen); and whether it was in sight last frame
  // the bike as the picture stands it, on its two tyres (survey/track.ts), and the marks they leave
  pose: Seat = { y: 0, pitch: 0, at: [0, 0, 0, 0], on: [true, true] }; seatK = 1; track?: Track; tyre0?: [number, number, number, number]; ran = [0, 0]; thump = 0; loose = 0;
  // what is thrown (survey/thrown.ts): the turf and stones behind the back tyre, and in a spill the bike and its rider; `eye` is what the camera follows
  roost = new Roost(); spill?: Spill; sink?: Sink; tear = 0; soil: Soil = [1, 0, 0, 0, 0]; bow = false;
  squat = 0; squatV = 0; crouch = 0; big3 = 0; stood: [x: number, z: number] = [0, 0]; nudgeT = 8; nudges = [0, 0]; hintI = 0;   // the springs (how far down, m, and how fast), how far he crouches, how long the bike has been well up (the camera hangs back), where the picture has the bike; the two captions on jumps (nudge): when one is next looked for, how often each was given; and which card of the hints is up (hint)
  wake = new Float32Array(WAKES * 4); wakeI = 0; wakeDue = 0; wakeB: [number, number, number, number] = [0, 0, 0, 0]; mist = 0; eye: V3 = [0, 0, 0]; blink = 0;   // (wake: the rings on the water, stir; mist: how much fine spray the back tyre leaves hanging behind it in water, 0..1, eased)
  eng1?: BikeSound; sea?: Loop; rumble?: Loop; baaT = 4; score?: RideScore;
  hud!: Phaser.GameObjects.Graphics; cap!: Phaser.GameObjects.Text; capT = 0;
  /** On a touch screen, how many jumps have said how to do a trick, and whether this one has (a pad has no keys to read off). */
  trickTold = 0; trickThisJump = false; big!: Phaser.GameObjects.Text; sub!: Phaser.GameObjects.Text;
  info!: Phaser.GameObjects.Text; spd!: Phaser.GameObjects.Text; pumpT!: Phaser.GameObjects.Text; pts: Phaser.GameObjects.Text[] = []; tags: Phaser.GameObjects.Text[] = []; icons: Phaser.GameObjects.Image[] = [];
  mapFull?: HTMLCanvasElement; mapImg?: Phaser.GameObjects.Image; mapG?: Phaser.GameObjects.Graphics; mapN?: Phaser.GameObjects.Text; mapAt = [0, 0, 0, 0, 1, 0, 0];   // the map's left and top (game units), its first column and row of cells, game units a cell, its width and height
  constructor() { super('Survey'); }
  /** On a touch screen the D-pad is a stick (touchPad.ts): the top half is throttle, and he steers as far as the thumb is across. */
  touchStick = true;
  init(d: { def: LevelDef }) {
    this.def = d.def; this.p = d.def.params as Params; this.ok = false; this.off = false; this.frames = 0; this.t = 0; this.ended = false; this.fin = -1; this.finCam = undefined; this.go = -1; this.skip = false; this.crate = undefined; this.star = undefined; this.glint = 0; this.inSight = 0; this.peg = undefined;
    this.camMode = 0; this.pts = []; this.tags = []; this.icons = []; this.mapFull = undefined; this.mapImg = undefined; this.mapG = undefined; this.mapN = undefined; this.capT = 0; this.trickTold = 0; this.trickThisJump = false; this.baaT = 4; this.bot = undefined; this.box = undefined; this.track = undefined; this.tyre0 = undefined; this.seatK = 1; this.ran = [0, 0]; this.thump = 0; this.loose = 0;
    this.squat = 0; this.squatV = 0; this.crouch = 0; this.big3 = 0; this.nudgeT = 8; this.nudges = [0, 0]; this.hintI = 0;
    this.roost = new Roost(); this.wake = new Float32Array(WAKES * 4); this.wakeB = [0, 0, 0, 0]; this.mist = 0; this.spill = undefined; this.sink = undefined; this.tear = 0; this.blink = 0; this.score = undefined;
  }
  /** The hint card (I, or the 💡 button; core.ts, showHint). First where to go from here, with the keys under it; then, each press
   *  on, a backflip step by step, and what is still to be found. It starts from the first again each time it is opened. */
  hint(): Hint | undefined {
    const keys: Hint['rows'] = [[`${GO_ON} ${BACK}`, 'Throttle and brake'], [`${LEFT} ${RIGHT}`, TOUCH ? 'Steer: the further across your thumb, the harder he turns. Keep it in the top half and the throttle stays open' : 'Steer'], [JUMP, 'Jump. For a high one, hold it for half a second first and let go at the top of a hump'], [TRICK, `On the ground, with ${LEFT} ${RIGHT}: slide. In the air: tricks (the next hint)`], [TOUCH ? 'B' : 'Enter', 'Change the camera']];
    if (!this.ok) return { title: 'The land is still loading', text: 'These are the keys for when it is there.', rows: keys };
    if (this.fin >= 0) return { title: 'The stake is in', text: `There is nothing left to do but watch. ${JUMP} skips to the end.` };
    const m = this.m, p = this.p, L = this.land, left = p.marks.filter((_, i) => !m.found[i]);
    const far = (x: number, z: number) => { const d = Math.hypot(x - m.x, z - m.z); return d < 995 ? `${Math.max(10, Math.round(d / 10) * 10)} m` : `${(d / 1000).toFixed(1)} km`; };
    const way = (x: number, z: number) => `${far(x, z)} to the ${QUARTERS[Math.round(Math.atan2(x - m.x, -(z - m.z)) / (Math.PI / 4) + 8) % 8]}`;
    const cards: (() => Hint)[] = [() => {
      const [gx, gz] = left.length ? left.reduce((a, b) => (Math.hypot(a[0] - m.x, a[1] - m.z) <= Math.hypot(b[0] - m.x, b[1] - m.z) ? a : b)) : p.site, what = left.length ? 'The nearest survey mark' : 'The site';
      const up = m.y < 15 && heightAt(L, gx, gz) > m.y + 30 ? this.ramp() : undefined;   // under the cliffs: the way up comes first
      if (up) return { title: 'First, back up from the shore', text: `The cliffs are too steep to climb. A grassy ramp goes up from the shore: its foot is ${way(up[0], up[1])}. ${what} is ${way(gx, gz)}.`, rows: keys };
      if (!left.length) return { title: m.nearSite() ? 'This is the site' : `The site is ${way(gx, gz)}`, text: `It is the white ring on the map in the corner. Stop by the tripod and press ${JUMP} to drive in the stake.`, rows: keys };
      return { title: `${what} is ${way(gx, gz)}`, text: `It is the big yellow flag on the map in the corner, and a yellow triangle on the strip at the top. Found so far: ${m.nFound} of ${p.marks.length}. Ride to them in any order, then to the site.`, rows: keys };
    }, () => ({ title: 'How to do a backflip', text: 'It needs a high jump. A hump gives the most time in the air, but flat ground will do.',
      rows: [[JUMP, 'Hold it for half a second, and let go when the bar at the bottom says LET GO TO JUMP'], [`${TRICK} + ${BACK}`, 'Hold both as soon as the wheels leave the ground'], ['Let go', 'Once you are well past upside down. The bike brings itself round to land; held on too long, you come off'], ['Other tricks', `${TRICK} with ${GO_ON} is a front flip, with ${LEFT} or ${RIGHT} a flat spin. ${TRICK} alone stretches you out behind the bike`]] })];
    // what is still to be found, by its sign on the corner map
    const more: [keys: string, does: string][] = [], foot = p.egg2 && !m.egg2 && m.y > 15 ? this.ramp() : undefined;
    if (p.egg && !m.egg) more.push(['Orange box', `Something left standing inland, ${way(p.egg[0], p.egg[1])}`]);
    if (p.egg2 && !m.egg2) more.push(['White star', `Something glinting on the shore, ${way(p.egg2[0], p.egg2[1])}${foot ? `. The way down is a grassy ramp, its foot ${way(foot[0], foot[1])}` : ''}`]);
    if (p.secret && !m.secret) more.push(['Blue square', `A blueprint, ${way(p.secret[0], p.secret[1])}. It opens a secret on the story's map`]);
    (p.powerups || []).forEach(([, x, z], i) => { if (!m.got[i]) more.push(['Green dot', `Knobbly tyres, ${way(x, z)}. For ${KNOB_SECS} seconds wet ground cannot hold you and you jump higher`]); });
    if (more.length) cards.push(() => ({ title: 'Still to be found', text: 'None of this is needed for the stars. Each has its sign on the map in the corner.', rows: more }));
    this.hintI = this.scene.isPaused() ? (this.hintI + 1) % cards.length : 0;
    return { ...cards[this.hintI](), cost: `Hint ${this.hintI + 1} of ${cards.length}${TOUCH ? '' : ' · press I for the next'}`, more: true };
  }
  /** The foot of the way down to the shore (land.ts, grade): the lowest place on it. */
  ramp(): [number, number] | undefined {
    const L = this.land; let at: [number, number] | undefined, low = 1e9;
    for (let j = 0; j < L.n; j++) for (let i = 0; i < L.n; i++) if (L.way[j * L.n + i] < 3) { const x = L.x0 + i * L.step, z = L.z0 + j * L.step, h = heightAt(L, x, z); if (h < low) { low = h; at = [x, z]; } }
    return at;
  }
  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    return { title: 'The open ride', rows: [['↑', 'Throttle'], ['↓', 'Brake'], ['← →', TOUCH ? 'Steer: the further across your thumb, the harder he turns. In the top half of the pad the throttle stays open, in the bottom half the brake' : 'Steer'], ['Space', 'Jump. A tap is a hop. Hold it and he crouches and presses the springs down (the bar fills in half a second): let go and they throw the bike up, highest at the very top of a hump. Held on past the top, almost half of it is lost. At the site, stopped: drive in the stake'], [TOUCH ? 'In the air: C' : 'In the air: Shift or C', 'Tricks. Hold it with ↓ for a backflip, with ↑ (pressed again) for a front flip, with ← → to spin flat round; on its own he stretches out behind the bike. A turn takes about a second. Let go and the bike levels itself: it has to be nearly straight when it lands, or he is off. Tricks are for the fun of it: the stars do not count them'], ['Shift or C', 'On the ground, slide: hold it and steer to swing the back wheel round, for a tight turn at speed. Let go and the tyres bite again. Too far round and the bike goes down: steer against it to hold it'], ['Humps', 'The humps and banks with bare, worn tops throw the bike into the air when it is going fast. A hop or a pump at the crest throws it further: off a high one onto a flat, it can come down too hard'], ['Enter', 'Change the camera'], ['Pick-up', 'Knobbly tyres: the wet gully floors cannot hold you, and they bite for a higher hop. They last 40 seconds.'], ['Map', `${TOUCH ? 'Top' : 'Bottom'} right, the whole peninsula, north up: the arrow is you, the pale wedge the way you look. Amber flags: the marks still to find, the largest the nearest; the ring: the site. A red box, a white star, a blue square and green dots: things hidden on the land. Blue is water (pale: shallow enough to ride), red-brown a face too steep to ride, dark green scrub that stops the bike. The red line round it is where the ride ends.`]],
      note: `Ride to every survey mark, in any order, then to the site, where a tripod stands. Keep back from the cliff edges. The shore under them can be ridden where it lies dry, and water slowly, the deeper the slower: past the seat it drowns the engine; the cliffs break in places, and west of the site a grassy ramp runs down to it. The scrub in the gullies is too thick to ride through, and a tree or a rock stops the bike, or throws you if you hit it fast; shrubs, flax and toetoe give way and slow you. Three stars for no spills inside ${Math.round(this.p.par / 60)} minutes: the sun is on the horizon when the time is up.\n${(DATA[this.p.data || 'mahia'] || DATA.mahia).credit}` };
  }
  create() {
    const fb = SCENE_FOR[this.def.params?.fallback as string] as string | undefined, fdef = { ...this.def, params: this.def.params?.walk, how: this.def.params?.walkHow || this.def.how };
    if (!xgOn() || !can3d()) { if (fb) return void this.scene.start(fb, { def: fdef }); }
    cam(this); stopLoops(); this.cameras.main.setBackgroundColor('#05070a');
    // (a level left and started again while this one loads must not find it finishing behind its back)
    const data = DATA[this.p.data || 'mahia'] || DATA.mahia, run = ++this.run, stale = () => run !== this.run || !this.scene.isActive();
    // while it loads, a card (surveyLoad.ts): the job, a tip, the land's map once it is laid out, and how far it has got
    const n = this.p.marks.length, card = surveyCard(this, this.def, data.credit, `Ride to the ${(COUNT[n] || String(n)).toLowerCase()} survey marks, in any order, then to the site, and drive in the stake.`);
    this.time.delayedCall(60, async () => {
      try {
        this.eng = getEngine(); this.eng.surveyStart();   // the picture's program compiles while the land is fetched and laid out
        const raw = (await data.load()).default as unknown as Raw; if (stale()) return;
        card.stage(1);
        this.land = await buildLandOff(raw, clearOf(this.p)); if (stale()) return; this.mapFull = fullMap(this.land); surveyMap(card, this.land, this.p, this.mapFull);
        card.stage(2);
        while (!this.eng.surveyReady()) { await new Promise((r) => setTimeout(r, 40)); if (stale()) return; }
        card.stage(3); await card.shown(); if (stale()) return;
        this.eng.setSurvey(this.land); this.eng.setSurveySun([Math.sin(RIDE_SUN.az * RAD), -Math.cos(RIDE_SUN.az * RAD)]);
      } catch (e) { console.error(e); if (stale()) return; if (fb) return void this.scene.start(fb, { def: fdef }); throw e; }
      if (stale()) return;
      this.begin(); card.done();
    });
  }
  begin() {
    const m = (this.m = new Survey(this.land, this.p)); this.birds = new Birds(this.land); this.crabs = new Crabs(this.land); this.eng.setSurveyPrints(PN, this.crabs.prints.buf); if (AUTO) this.bot = new Bot(m);
    this.eng.setSurveyProps(m.props);
    this.track = new Track(m.x, m.z); this.eng.setSurveyTrack(TN, this.track.buf, this.track.patches()); this.wheels(0, { thr: 0, brake: 0, steer: 0, hop: false, act: false });
    this.camHd = m.hd; this.camY = m.y; this.eye = [m.x, m.y, m.z]; this.mount();
    if (this.p.egg) { const [ex, ez] = this.p.egg, hd = 0.62, c = Math.cos(hd), s = Math.sin(hd); let y = 1e9;   // it sits on its lowest corner, the rest dug in
      for (const [dx, dz] of [[-3, -1.2], [3, -1.2], [-3, 1.2], [3, 1.2], [0, 0]]) y = Math.min(y, heightAt(this.land, ex + dx * c + dz * s, ez - dx * s + dz * c));
      this.crate = [ex, y - 0.08, ez, hd]; }
    if (this.p.egg2) { const [sx, sz] = this.p.egg2; this.star = [sx, heightAt(this.land, sx, sz) + 0.3, sz, 0]; }
    // the HUD: who is riding; the marks, the clock and the spills; a strip of bearings; the speed
    who(this, this.def, 4, 4);
    this.hud = this.add.graphics();
    this.info = T(this, W - 5, 5, '', '#ffffff', 6.2, '700').setOrigin(1, 0).setAlign('right');
    this.spd = T(this, 6, H - 15, '', '#ffffff', 9, '700');
    this.cap = T(this, W / 2, 34, '', AMBER, 7.4, '700').setOrigin(0.5).setAlign('center').setShadow(0, 0.6, '#000000', 2.5);
    this.big = T(this, W / 2, H - 46, '', '#ffffff', 10.5, '700').setOrigin(0.5).setAlign('center').setShadow(0, 0.7, '#000000', 3).setAlpha(0);
    this.sub = T(this, W / 2, H - 31, '', '#ffe98a', 6.4, '600').setOrigin(0.5).setAlign('center').setShadow(0, 0.6, '#000000', 2.5).setAlpha(0);
    this.pumpT = T(this, W / 2, H - 23, '', AMBER, 5, '700').setOrigin(0.5, 1).setShadow(0, 0.5, '#000000', 2).setVisible(false);
    for (const c of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']) this.pts.push(T(this, 0, 0, c, c.length === 1 ? '#ffffff' : DIM, c.length === 1 ? 5.4 : 4.4, '700').setOrigin(0.5, 0));
    for (let i = 0; i < 6; i++) this.tags.push(T(this, 0, 0, '', i < 5 ? AMBER : '#ffffff', 4.6, '700').setOrigin(0.5, 1).setShadow(0, 0.5, '#000000', 2));
    const icon = (key: string) => this.add.image(0, 0, this.textures.exists(key) ? key : '__DEFAULT').setVisible(false);
    this.icons = [icon('secret'), ...(this.p.powerups || []).map(([c]) => icon('pw_' + c))];
    // the map in the corner (survey/minimap.ts, drawMap): the whole land, north up; bottom right, or on a touch screen, where the buttons are, under the clock.
    // It is drawn smaller once, here, so the picture has none of the shimmer of a big texture shrunk on the fly.
    { const key = 'survey_map', [i0, j0, i1, j1] = landBox(this.land, 24), sc = MAP_S / Math.max(i1 - i0, j1 - j0), w = (i1 - i0) * sc, h = (j1 - j0) * sc;
      const full = this.mapFull || fullMap(this.land), cv = document.createElement('canvas'); cv.width = Math.round(w * 9.5); cv.height = Math.round(h * 9.5);
      const c2 = cv.getContext('2d')!; c2.imageSmoothingEnabled = true; c2.imageSmoothingQuality = 'high'; c2.drawImage(full, i0, j0, i1 - i0, j1 - j0, 0, 0, cv.width, cv.height);
      if (this.textures.exists(key)) this.textures.remove(key); this.textures.addCanvas(key, cv);
      const x = W - 5 - w, y = TOUCH ? 32 : H - 5 - h; this.mapAt = [x, y, i0, j0, sc, w, h];
      this.mapImg = this.add.image(x, y, key).setOrigin(0).setDisplaySize(w, h).setAlpha(0.9); this.mapG = this.add.graphics(); this.mapN = T(this, x + 3, y + 3.1, 'N', '#ffffff', 4, '700').setOrigin(0.5); }
    this.eng1 = new BikeSound(); this.eng1.set(0, 0); this.sea = loop('sea'); this.sea.set(0.25); music.stop(0.3); this.score = new RideScore(); this.score.start();
    this.say(`${COUNT[m.found.length] || m.found.length} survey mark${m.found.length === 1 ? '' : 's'}, then the stake at the site`, 6);
    (window as any).__survey = this;   // for checking it by hand: the rules (m), the engine's timings (eng), shot()
    this.ok = true;
  }
  /** Lay the 3D canvas under Phaser's, and draw it after each of Phaser's frames. */
  mount() {
    const box = (this.box = document.createElement('div')); box.id = 'gfx3d';
    box.style.cssText = 'position:absolute;z-index:-1;pointer-events:none;overflow:hidden;background:#000';
    this.eng.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; box.appendChild(this.eng.canvas);
    document.getElementById('stage')!.appendChild(box); this.fit(); this.eng.cut(); this.eng.setPatch(null);
    const r = this.game.renderer as any; this.bg0 = r.config?.backgroundColor; if (r.config) r.config.backgroundColor = new Phaser.Display.Color(0, 0, 0, 0);
    this.cameras.main.setBackgroundColor('rgba(0,0,0,0)'); this.game.canvas.style.background = 'transparent';
    const draw = () => this.present();
    this.game.events.on('postrender', draw);
    this.events.once('shutdown', () => {
      this.game.events.off('postrender', draw); box.remove(); this.off = true; this.eng1?.stop(); this.sea?.stop(); this.rumble?.stop(); this.score?.stop(0.4); this.score = undefined;
      if (r.config && this.bg0) r.config.backgroundColor = this.bg0; this.game.canvas.style.background = '';
    });
  }
  fit() {
    const box = this.box!, r = this.game.canvas.getBoundingClientRect(), s = document.getElementById('stage')!.getBoundingClientRect();
    const key = `${r.left - s.left}|${r.top - s.top}|${r.width}|${r.height}`;
    if (box.dataset.k === key) return;
    box.dataset.k = key; Object.assign(box.style, { left: r.left - s.left + 'px', top: r.top - s.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(1, 2560 / Math.max(1, r.width * dpr));
    this.eng.resize(Math.max(320, r.width * dpr * k), Math.max(180, r.height * dpr * k));
  }
  present() {
    if (this.off || !this.ok) return;
    if (this.eng.lost) { this.off = true; return void this.scene.restart({ def: this.def }); }   // the graphics card dropped the picture: the level starts again on a new one
    this.fit();
    if (overlayOpen() && this.frames > 40) return;   // a card is over the level: the picture stands still under it
    this.f = this.frame(); this.eng.render(this.f); this.frames++;
  }
  /** The two canvases as one picture (for checking by hand). */
  shot(): Promise<string> {
    return new Promise((done) => (this.game.renderer as any).snapshot((img: HTMLImageElement) => {
      const c = document.createElement('canvas'); c.width = this.eng.canvas.width; c.height = this.eng.canvas.height; const g = c.getContext('2d')!;
      this.eng.render(this.f || this.frame()); g.drawImage(this.eng.canvas, 0, 0); g.drawImage(img, 0, 0, c.width, c.height); done(c.toDataURL('image/jpeg', 0.92));
    }));
  }
  say(text: string, secs = 4) { this.cap.setText(text); this.capT = secs; }

  update(_time: number, delta: number) {
    if (!this.ok || this.ended) return;
    const dt = Math.min(delta / 1000, 0.05), m = this.m; this.t += dt;
    if (this.fin >= 0) { this.birds?.hide(); return void this.finale(dt); }
    this.birds?.step(dt, this.camPos[0], this.camPos[2], this.camHd);
    const inp: Input = this.bot ? this.bot.step(dt) : { thr: held('up') ? 1 : 0, brake: held('down') ? 1 : 0, steer: steerFrom(stick()) ?? (held('right') ? 1 : 0) - (held('left') ? 1 : 0), hop: held('a') || just('a'), act: just('a'), slide: held('c') };
    if (just('b')) { this.camMode = (this.camMode + 1) % 3; snd.move(); }
    m.step(dt, inp);
    for (const e of m.ev.splice(0)) this.event(e);
    // A touch screen shows no keys, so the first few good jumps say how to do a trick, until the player has done one.
    if (!m.air) this.trickThisJump = false;
    else if (TOUCH && !this.bot && !this.trickThisJump && this.trickTold < TRICK_TELLS && !m.tricks && m.airT > 0.15 && m.vy > 1) { this.trickThisJump = true; this.trickTold++; this.say(`Hold ${TRICK} in the air for a trick: ${BACK} backflip · ${LEFT} ${RIGHT} spin\n${GO_ON} pressed again: front flip · let go of ${TRICK} to land`, 2.6); }
    const sp = m.stun > 0 ? this.spill : undefined;
    if (sp) { sp.step(dt); for (const e of sp.ev.splice(0)) if (e === 'thud') snd.thud(); else snd.bikeKnock(); }
    const sk = m.stun > 0 ? this.sink : undefined; if (sk) sk.step(dt);
    this.crabs?.step(dt, { x: m.x, z: m.z, crs: m.hd - m.slip + (m.v < 0 ? Math.PI : 0), v: m.stun > 0 ? 0 : Math.abs(m.v), up: m.air ? m.y - heightAt(this.land, m.x, m.z) : 0 }, this.t); this.sand();
    this.wheels(dt, inp); this.throw(dt, inp); this.stir(dt); this.seen(dt); this.blink = Math.max(0, this.blink - dt / 0.35);
    // the camera: behind the bike and a little above, swinging round after it, never under the ground. In a spill it stays back
    // where it was, steps aside to see past what was hit, and closes in on the rider as he goes
    const [back, up, ahead] = this.camMode === 0 ? [5.4, 2.0, 5] : this.camMode === 1 ? [10.5, 4.4, 8] : [3.3, 1.55, 9], e = this.eye;
    this.big3 += ((m.air && m.airT > 0.25 ? 1 : 0) - this.big3) * Math.min(1, dt * (m.air ? 3 : 4)); const hang = this.camMode < 2 ? this.big3 : 0;   // well up in the air it hangs back, to show the bike going round
    if (sp) { const k = Math.min(1, dt * 3), to = [m.x + Math.cos(m.hd) * sp.side * 1.8, 0, m.z + Math.sin(m.hd) * sp.side * 1.8]; to[1] = heightAt(this.land, to[0], to[2]); for (let i = 0; i < 3; i++) e[i] += (to[i] - e[i]) * k; }
    else if (sk) { e[0] = sk.bike[0]; e[1] = Math.max(sk.bike[1], 0); e[2] = sk.bike[2]; }
    else { e[0] = m.x; e[1] = m.y; e[2] = m.z; }
    this.camHd += wrap(m.hd - 0.75 * m.slip - this.camHd) * Math.min(1, dt * (sp ? 0.6 : 3.4));   // in a slide it keeps to the way the bike is going, so the bike is seen turned across it
    this.camY += (e[1] - this.camY) * Math.min(1, dt * 7);
    const fx = Math.sin(this.camHd), fz = -Math.cos(this.camHd), bx = Math.sin(m.hd - 0.75 * m.slip), bz = -Math.cos(m.hd - 0.75 * m.slip);
    const off = back + 1.7 * hang, px = e[0] - fx * off, pz = e[2] - fz * off, py = Math.max(this.camY + up + 0.2 * hang, heightAt(this.land, px, pz) + 1.15, heightAt(this.land, e[0] - fx * back * 0.5, e[2] - fz * back * 0.5) + 1.0);
    this.camPos = [px, py, pz];
    if (sp) { const k = Math.min(1, dt * 7), to = [mix(sp.bike[0], sp.man[0], 0.7), mix(sp.bike[1] + 0.6, sp.man[1], 0.7), mix(sp.bike[2], sp.man[2], 0.7)]; this.camLook = this.camLook.map((c, i) => c + (to[i] - c) * k) as V3; }
    else this.camLook = [e[0] + bx * ahead, e[1] + 1.45 + ahead * Math.tan(m.pitch) * 0.5, e[2] + bz * ahead];
    this.fov += ((sp ? 43 : mix(60, 65, sstep(8, VMAX, Math.abs(m.v)))) - this.fov) * Math.min(1, dt * (sp ? 2.5 : 9));
    // sound: the engine by the throttle and the speed (its revs run away when the back wheel is in the air; a spill stops it); the
    // score, which follows the ride; the sea; the odd sheep
    const skid = m.stun > 0 || m.air || m.slip === 0 ? 0 : clamp(Math.abs(Math.sin(m.slip)) * 2.2, 0.25, 1) * clamp(Math.abs(m.v) / 9, 0, 1);   // how hard the tyres are sliding across the turf
    this.eng1?.set(m.stun > 0 ? -1 : (m.air ? 1 : 0) + inp.thr, Math.abs(m.v) / VMAX + (m.sliding ? 0.12 * inp.thr : 0), skid);   // sliding, the back wheel spins up past the ground's speed
    this.score?.set({ heat: clamp(Math.abs(m.v) / 22, 0, 1), found: m.nFound, marks: m.found.length, down: m.stun > 0, staked: this.fin >= 0 });   // the stake can go in earlier in this frame
    if ((this.baaT -= dt) < 0) { this.baaT = 5 + 7 * Math.random(); if (m.stock.all.some((s) => !s.kind && Math.hypot(s.x - m.x, s.z - m.z) < 60)) snd.baa(); }
    if ((this.capT -= dt) < 0) this.cap.setText('');
    this.nudge(dt); this.drawHud();
  }
  /** The two things nobody finds by himself, said when they are of use: before a hump, how to jump it; after a long flight, what could
   *  have been done up there. Each a few times at most, and never once he has done it. */
  nudge(dt: number) {
    const m = this.m; if (this.bot || (this.nudgeT -= dt) > 0) return; this.nudgeT = 0.25;
    if (this.nudges[0] >= 3 || m.air || m.stun > 0 || m.v < 9 || m.pump > 0 || this.capT > 0) return;
    const fl = m.leap(m.v, 2.4); if (!fl || fl.air < 0.5 || fl.off < 0.8 * m.v || fl.hit > 9) return;
    this.nudges[0]++; this.nudgeT = 12; this.say(`A hump ahead: hold ${JUMP} now, let go at the top`, 2.6);
  }
  event(e: string) {
    const m = this.m, [k, v] = e.split(':');
    if (k === 'mark') { snd.pickup(); const left = m.found.length - m.nFound; this.say(`SURVEY ${m.nFound}/${m.found.length} · ${this.p.marks[+v][2]}` + (left ? '' : '\nNow to the site: stop by the tripod and press Space'), left ? 4 : 7); }
    else if (k === 'spill') { this.fall(v); this.say({ sea: 'Too deep! The water drowned the engine', cliff: 'Over the edge!', hard: 'Came down too hard', trick: m.stretch > 0.65 ? `Still stretched out! Let go of ${TRICK} before the bike lands` : `Not the right way up! Let go of ${TRICK} sooner: the bike levels itself`, sheep: 'Into the mob! Slow right down near stock', cow: 'Into the herd! Slow right down near stock', tree: 'Into a tree!', rock: 'Onto a rock!', scrub: 'Into the scrub! It is too thick to ride through', slide: 'Slid out! Too far round and the bike goes down: let go of the slide sooner, or steer against it' }[v] || 'Off!', 3); }
    else if (k === 'wall') { snd.land(); this.say('The scrub is too thick to ride through: go round', 3); }
    else if (k === 'bump') { snd.land(); this.say({ rock: 'A rock: go round it', tree: 'A tree: go round it' }[v] || 'Go round it', 2); }
    else if (k === 'back') { this.spill = undefined; this.sink = undefined; this.roost.clear(); this.blink = 1; this.camHd = m.hd; this.camY = m.y; this.fov = 60; this.eng.cut(); }   // up again, where the bike last stood safe: the picture blinks across the jump
    else if (k === 'hop') { snd.bikeHop(); if (+v > 0.3) this.nudges[0] = 9; this.squatV -= 0.6 + 1.6 * +v; }
    else if (k === 'trick') { (v.includes('+') || /^[DTQ7]/.test(v) ? snd.power : snd.pickup)(); this.nudges[1] = 9; this.say(`${v}!\n${m.airT.toFixed(1)} s in the air`, 2.4); }
    else if (k === 'land') { snd.bikeLand(clamp(+v / 11, 0, 1)); this.thump = 0.22; this.squatV += 0.2 * +v; if (m.airT >= 0.8 && (this.capT <= 0 || m.airT > 1.1)) { const tell = m.airT > 1.1 && this.nudges[1] < 3 && !this.bot; if (tell) this.nudges[1]++; this.say(`${m.airT.toFixed(1)} s in the air` + (tell ? `\nLong enough for a backflip: up there, hold ${TRICK} and ${BACK}` : ''), tell ? 4 : 1.6); } const hx = Math.sin(m.hd), hz = -Math.cos(m.hd); this.roost.burst(18, this.pose.at[0], m.y, this.pose.at[1], -hx, -hz, 2.5 + 0.3 * +v, [hx * m.v, 0, hz * m.v], this.soil); }
    else if (k === 'egg') { snd.egg(); this.say('Easter egg!', 3); } else if (k === 'egg2') { snd.egg(); this.say('Easter egg! The Humanity Star', 3); } else if (k === 'secret') { snd.secret(); this.say('Blueprint found! Secret unlocked', 3); }
    else if (k === 'power') { snd.power(); this.say('KNOBBLY TYRES', 3); } else if (k === 'powerOff') snd.powerEnd();
    else if (k === 'stake') { snd.secret(); this.time.delayedCall(500, () => snd.land()); this.fin = 0; this.finCam = { pos: [...this.camPos], look: [...this.camLook] }; this.cap.setText(''); this.eng1?.set(0, 0); this.score?.set({ heat: 0, found: m.nFound, marks: m.found.length, down: false, staked: true }); this.roost.clear();
      const c = Math.cos(m.hd), s = Math.sin(m.hd), x = m.x + c * 1.25 + s * 0.5, z = m.z + s * 1.25 - c * 0.5; this.peg = [x, heightAt(this.land, x, z), z]; }   // the stake goes in beside the bike, a little ahead of it
  }
  /** A spill: the bike goes over and its rider is thrown (survey/thrown.ts), with the sound of what it went into and a burst of the ground it tore up.
   *  In deep water nobody is thrown: the engine drowns and the bike comes to a stop and settles (Sink), with a wash of water off its front. */
  fall(why: string) {
    const m = this.m, [v0, vy] = m.fell, hx = Math.sin(m.hd), hz = -Math.cos(m.hd), f = { x: this.stood[0], y: this.pose.y, z: this.stood[1], hd: m.hd + m.twist, crs: m.hd - m.fellSlip, lean: m.lean, pitch: this.pose.pitch, v: v0, vy, why, hitAt: m.hitAt };
    if (why === 'sea') { this.sink = new Sink(this.land, f); snd.bikeCrash(why, Math.abs(v0)); this.ring(m.x, m.z, 1.5);
      this.roost.burst(Math.round(10 + 5 * Math.abs(v0)), m.x + hx * 0.9, 0, m.z + hz * 0.9, hx, hz, 1.2 + 0.25 * Math.abs(v0), [hx * v0 * 0.3, 0, hz * v0 * 0.3], WATER); return; }
    this.spill = new Spill(this.land, f);
    snd.bikeCrash(why, Math.abs(v0));
    this.roost.burst(30, m.x + hx * 0.6, Math.max(m.y, 0), m.z + hz * 0.6, hx, hz, 3 + 0.2 * Math.abs(v0), [hx * v0 * 0.3, 0, hz * v0 * 0.3], why === 'scrub' || why === 'tree' ? [0.3, 0.2, 0, 0, 1] : this.soil);
  }
  /** What the back tyre throws up behind it: more under power, on loose ground, in a skid and through leaves; sand by the shore, earth where it is wet, turf and the odd stone elsewhere; in the shallows, water,
   *  and the front tyre pushes it out to either side. */
  throw(dt: number, inp: Input) {
    const m = this.m, L = this.land, v = Math.abs(m.v), hx = Math.sin(m.hd), hz = -Math.cos(m.hd), cx = m.slip ? Math.sin(m.hd - m.slip) : hx, cz = m.slip ? -Math.cos(m.hd - m.slip) : hz, carry: V3 = [cx * m.v, m.air ? m.vy : 0, cz * m.v];   // what is thrown goes on with the bike's own speed, the way it is going
    let mist = 0;
    if (this.pose.on[0] && m.stun <= 0 && !m.air && v > 1.5) {
      const [, coast, , wet, worn] = at(L, m.x, m.z), sand = clamp(1 - coast / 30, 0, 1), sgn = m.v < 0 ? 1 : -1;
      const gb = heightAt(L, this.pose.at[0], this.pose.at[1]), wb = clamp((0.1 - gb) / 0.16, 0, 1), dry = 1 - wb;   // the back tyre in water (the sea's surface is at 0: wet sand at its edge throws some)
      this.soil = [0.3 * (1 - sand) * (1 - 0.5 * wet) * (1 - 0.8 * worn) * dry, (0.22 * (1 - sand) + 0.4 * wet + 0.5 * worn) * dry, (0.14 * (1 - sand) + 0.1 * worn) * dry, 1.2 * sand * dry, (0.55 * (1 - sand) * (1 - worn) + 0.9 * m.bush) * dry, 3 * wb];
      const k = Math.min(1, clamp((v - 2.5) / 10, 0, 1) * (0.3 + 0.7 * inp.thr) * (0.5 + 0.5 * this.loose) + 1.2 * this.tear + 0.7 * m.bush * clamp(v / 8, 0, 1) + 0.8 * wb * clamp((v - 1.5) / 6, 0, 1));
      mist = wb * clamp((v - 2) / 8, 0, 1) * (0.55 + 0.45 * inp.thr);
      // sliding, the back tyre goes sideways across the ground as well as spinning, and throws it out the way it slides: a fan to the side
      const side = m.slip !== 0 ? -Math.sin(m.slip) * 1.6 : 0, dx = hx * sgn * 0.8 - hz * side, dz = hz * sgn * 0.8 + hx * side, dl = Math.hypot(dx, dz) || 1;
      this.roost.spray(dt, 95 * k, this.pose.at[0], Math.max(gb, 0), this.pose.at[1], side ? dx / dl : hx * sgn, side ? dz / dl : hz * sgn, 2.6 + 0.14 * v + 3 * this.tear + 1.5 * wb, carry, this.soil);
      // the front tyre in water parts it: a fan of spray out to either side, as much as the speed it goes in at
      const wf = clamp(-heightAt(L, this.pose.at[2], this.pose.at[3]) / 0.12 + 0.3, 0, 1);
      if (wf > 0 && v > 2.5) { this.bow = !this.bow; const sd = this.bow ? 1 : -1; this.roost.spray(dt, 40 * wf * clamp((v - 2.5) / 8, 0, 1), this.pose.at[2] + hx * 0.2, 0, this.pose.at[3] + hz * 0.2, -hz * sd * 0.9 + hx * 0.4, hx * sd * 0.9 + hz * 0.4, 1.2 + 0.18 * v, carry, WATER); }
    }
    this.mist += (mist - this.mist) * Math.min(1, dt * (mist > this.mist ? 6 : 1.5));   // (it gathers quickly, and hangs a while once the tyre is out of the water)
    this.roost.step(dt, L, carry);
  }
  /** The first time the Humanity Star can be seen from the rim above it (within 700 m, nothing in between), say so: it is the
   *  one thing on the shore worth the ride down, and from up there it is a spark. Looked for twice a second. */
  /** Whether nothing stands between a place and the top of the star (within 2 km). */
  sightOf(e: V3 | number[], s: number[]) {
    const L = this.land, d = Math.hypot(s[0] - e[0], s[2] - e[2]); if (d > 2000) return false;
    const n = Math.max(8, Math.ceil(d / 6));
    for (let k = 1; k < n; k++) { const u = k / n, x = e[0] + (s[0] - e[0]) * u, z = e[2] + (s[2] - e[2]) * u; if (heightAt(L, x, z) > e[1] + (s[1] + 0.4 - e[1]) * u - 0.1) return false; }
    return true;
  }
  seen(dt: number) {
    const s = this.star, m = this.m; if (!s || m.egg2 || this.glint < 0 || (this.glint -= dt) > 0) return;
    this.glint = 0.5; const d = Math.hypot(s[0] - m.x, s[2] - m.z);
    if (d > 700 || d < 60 || !this.sightOf([m.x, m.y + 2, m.z], s)) return;
    this.glint = -1; if (this.capT <= 0) this.say('Something is glinting on the shore below', 4); else this.time.delayedCall(2500, () => this.say('Something is glinting on the shore below', 4));
  }
  /** Where a tyre goes through water, rings spread out on its surface from where it went: one set every so often from the front
   *  tyre (the back one runs in its wake), more and stronger the faster it goes in; standing in the water, a small one now and
   *  then from the engine's shiver. A ring is kept for `WAKE_T` s (gfx3d/survey.ts: wakeAt). */
  stir(dt: number) {
    const m = this.m, L = this.land, at = this.pose.at, v = Math.abs(m.v);
    this.wakeDue -= dt;
    if (!m.air && m.stun <= 0 && !this.spill && this.wakeDue <= 0) {
      const wet = clamp((0.03 - heightAt(L, at[2], at[3])) / 0.08, 0, 1);
      if (wet > 0) { this.ring(at[2], at[3], wet * (v < 0.5 ? 0.2 : 0.3 + v / 9)); this.wakeDue = v < 0.5 ? 0.7 : 0.13; }
    }
    // a circle that holds all the rings, as far as they will have spread
    const w = this.wake; let cx = 0, cz = 0, n = 0, r = 0;
    for (let i = 0; i < WAKES; i++) if (w[i * 4 + 3] > 0 && this.t - w[i * 4 + 2] < WAKE_T) { cx += w[i * 4]; cz += w[i * 4 + 1]; n++; }
    if (!n) { this.wakeB = [0, 0, 0, this.mist]; return; }
    cx /= n; cz /= n;
    for (let i = 0; i < WAKES; i++) if (w[i * 4 + 3] > 0 && this.t - w[i * 4 + 2] < WAKE_T) r = Math.max(r, Math.hypot(w[i * 4] - cx, w[i * 4 + 1] - cz) + 0.3 + 1.25 * (this.t - w[i * 4 + 2]) + 1.5);
    this.wakeB = [cx, cz, r, this.mist];
  }
  /** A set of rings from a place on the water, `k` how hard it was struck (1: a tyre at about 6 m/s). */
  ring(x: number, z: number, k: number) { this.wake.set([x, z, this.t, k], this.wakeI * 4); this.wakeI = (this.wakeI + 1) % WAKES; }
  /** Stand the bike on its two tyres, and let them mark the ground they roll over: pressed where they ran, torn where they slid or spun. */
  wheels(dt: number, inp: Input) {
    const m = this.m, L = this.land, tr = this.track!, down = !m.air && m.stun <= 0;
    this.seatK = down && this.seatK > 0.99 ? 1 : this.seatK + ((down ? 1 : 0) - this.seatK) * Math.min(1, dt * 18);
    const s = seat(L, m.x, m.z, m.hd, m.lean, m.steer);   // in the air the bike is the rules' own; it comes down onto its tyres
    // going round in a trick, it turns about its own middle (MID over the point it pitches about), which keeps to the flight
    const over = wrap(m.flip), hd = m.hd + m.twist, a1 = m.pitch + over, MID = 0.43, fwd = over ? MID * (Math.sin(a1) - Math.sin(m.pitch)) : 0, x = m.x + Math.sin(hd) * fwd, z = m.z - Math.cos(hd) * fwd;
    const p = (this.pose = this.seatK >= 1 ? s : seat(L, x, z, hd, m.lean, m.steer, [mix(m.y + MID * (Math.cos(m.pitch) - Math.cos(a1)), s.y, this.seatK), mix(a1, s.pitch, this.seatK)]));
    if (m.stun <= 0) this.stood = this.seatK >= 1 ? [m.x, m.z] : [x, z];
    // the springs: pressed down for a jump, let out in the air, and taking up a landing; and the rider over them: crouched with them, tucked in as the bike goes round
    for (let i = 0; i < 4; i++) { const q = dt / 4; this.squatV += (((m.stun > 0 ? 0 : m.air ? -0.045 : 0.085 * m.pump) - this.squat) * 260 - 19 * this.squatV) * q; this.squat = clamp(this.squat + this.squatV * q, -0.055, 0.1); }
    this.crouch += ((m.stun > 0 ? 0 : m.air ? 0.7 * clamp(Math.abs(over) * 2 + Math.abs(wrap(m.twist)), 0, 1) : Math.max(m.pump, clamp(this.squat / 0.08, 0, 1) * 0.8)) - this.crouch) * Math.min(1, dt * 15);
    tr.move(m.x, m.z); this.thump = Math.max(0, this.thump - dt);
    const a = this.tyre0, b = p.at, v = Math.abs(m.v); let tear = 0; this.tear = 0;
    if (a && m.stun <= 0 && Math.hypot(b[0] - a[0], b[1] - a[1]) < 3) {
      // the back tyre drives and does most of the braking: it tears the turf pulling away, pulled up hard, laid over in a turn, and in a bog
      const hard = clamp(1 - v / 9, 0, 1) * inp.thr * 0.8, stop = inp.brake && v > 1.5 ? clamp(v / 8, 0.35, 1) : 0, turn = clamp((Math.abs(m.lean) - 0.3) / 0.3, 0, 1) * 0.6;
      // in a slide both tyres go across the turf, the back one swinging wide and tearing it the whole way: a broad, torn sweep
      const slid = m.slip !== 0 ? clamp(Math.abs(Math.sin(m.slip)) * 2.5, 0.35, 1) : 0;
      const press = this.thump > 0 ? 1 : 0.86 - 0.14 * clamp(v / 25, 0, 1), skid = [Math.max(hard, stop, turn, m.bog * 0.5, slid), Math.max(stop * 0.5, turn * 0.7, slid * 0.45)];
      for (let i = 0; i < 2; i++) { const d = Math.hypot(b[i * 2] - a[i * 2], b[i * 2 + 1] - a[i * 2 + 1]);
        if (p.on[i] && d > 1e-4) tr.roll(a[i * 2], a[i * 2 + 1], b[i * 2], b[i * 2 + 1], (i ? 0.042 : 0.052) + (i ? 0.012 : 0.03) * slid, press * (i ? 0.8 : 1), skid[i], this.ran[i]);
        this.ran[i] += d; }
      tear = this.tear = skid[0];
    }
    // dust comes off sand and off turf the tyre is tearing; grass that is only rolled over gives little
    this.loose += (Math.max(tear, clamp(1 - at(L, m.x, m.z)[1] / 30, 0, 1)) - this.loose) * Math.min(1, dt * 5);
    this.tyre0 = [...b];
    const ch = tr.patches(); if (ch.length) this.eng.setSurveyTrack(TN, tr.buf, ch);
  }
  /** The prints in the sand, for the picture: whatever of them has changed. */
  sand() { const p = this.crabs?.prints; if (p) { const ch = p.patches(); if (ch.length) this.eng.setSurveyPrints(PN, p.buf, ch); } }
  /** Where a point of the world falls on the screen (game units), and how far in front of the camera it is. */
  project(x: number, y: number, z: number): [number, number, number] {
    const c = this.camPos, f = norm([this.camLook[0] - c[0], this.camLook[1] - c[1], this.camLook[2] - c[2]]), r = norm([-f[2], 0, f[0]]), u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const d = [x - c[0], y - c[1], z - c[2]], zf = d[0] * f[0] + d[1] * f[1] + d[2] * f[2], k = H / 2 / Math.tan((this.fov * RAD) / 2) / Math.max(zf, 0.01);
    return [W / 2 + (d[0] * r[0] + d[2] * r[2]) * k, H / 2 - (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) * k, zf];
  }
  drawHud() {
    const m = this.m, g = this.hud, p = this.p; g.clear();
    const secs = Math.floor(m.t), left = p.par - m.t;
    this.info.setText(`SURVEY ${m.nFound}/${m.found.length}\n${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')} / ${Math.floor(p.par / 60)}:${String(p.par % 60).padStart(2, '0')}${m.crashes ? `\n${m.crashes} spill${m.crashes > 1 ? 's' : ''}` : ''}${m.tricks ? `\n${m.tricks} trick${m.tricks > 1 ? 's' : ''}` : ''}`);
    this.info.setColor(left < 0 ? '#ff9a7a' : left < 30 ? AMBER : '#ffffff');
    this.spd.setText(`${Math.round(Math.abs(m.v) * 3.6)} km/h${m.power ? `   KNOBBLY ${Math.ceil(m.powerT)}` : ''}${m.bog ? '   BOGGED' : ''}`);
    // the pump, while the springs are down: how far, and what to do about it
    { const on = m.pump > 0.12 && !m.air, w = 46, x = W / 2 - w / 2, y = H - 20, full = m.pump >= 1; this.pumpT.setVisible(on);
      if (on) { g.fillStyle(0x05070a, 0.55).fillRoundedRect(x - 1.5, y - 1.5, w + 3, 6, 2); g.fillStyle(full ? 0xffffff : 0xffcf6b, 1).fillRect(x, y, w * m.pump, 3); this.pumpT.setText(full ? 'LET GO TO JUMP' : 'PUMP').setColor(full ? '#ffffff' : AMBER); } }
    // the strip of bearings: 120° of the horizon, the marks still to find and the site on it
    const cx = W / 2, y0 = 6, half = 62, span = 60 * RAD, hd = this.camHd;
    g.fillStyle(0x05070a, 0.42).fillRoundedRect(cx - half - 4, y0 - 2, half * 2 + 8, 15, 2.5);
    g.lineStyle(0.5, 0xffffff, 0.75);
    for (let a = 0; a < 360; a += 15) { const d = wrap(a * RAD - hd); if (Math.abs(d) > span) continue; const x = cx + (d / span) * half; g.lineBetween(x, y0, x, y0 + (a % 45 ? 1.6 : 3)); }
    this.pts.forEach((t, i) => { const d = wrap(i * 45 * RAD - hd); t.setVisible(Math.abs(d) < span * 0.97).setPosition(cx + (d / span) * half, y0 + 3.4); });
    g.fillStyle(0xffffff, 1).fillTriangle(cx - 1.8, y0 - 2.4, cx + 1.8, y0 - 2.4, cx, y0 + 0.4);
    const goal = (i: number): [number, number, boolean] => (i < 5 ? (p.marks[i] ? [p.marks[i][0], p.marks[i][1], !m.found[i]] : [0, 0, false]) : [p.site[0], p.site[1], m.allFound]);
    let near = -1, nd = 1e9;   // the nearest mark still to find stands out from the rest
    for (let i = 0; i < 5; i++) { const [gx, gz, on] = goal(i), d = Math.hypot(gx - m.x, gz - m.z); if (on && d < nd) { nd = d; near = i; } }
    for (let i = 0; i < 6; i++) {
      const [gx, gz, on] = goal(i), tag = this.tags[i]; if (!on) { tag.setVisible(false); continue; }
      const dist = Math.hypot(gx - m.x, gz - m.z), d = clamp(wrap(Math.atan2(gx - m.x, -(gz - m.z)) - hd), -span, span), x = cx + (d / span) * half, col = i < 5 ? 0xffcf6b : 0xffffff, lead = i === near || i === 5, s = lead ? 1.15 : 0.7;
      g.fillStyle(col, lead ? 1 : 0.6).fillTriangle(x - 2 * s, y0 + 12.8, x + 2 * s, y0 + 12.8, x, y0 + 12.8 - 3 * s);
      // and over the place itself, when it is in front and not yet close (the site's stays until the tripod is at hand)
      const gy = heightAt(this.land, gx, gz), [sx, sy, zf] = this.project(gx, gy + 4.2, gz), show = zf > (i < 5 ? 35 : 8) && sx > 8 && sx < W - 8 && sy > 26 && sy < H - 8;
      tag.setVisible(show);
      if (show) { const far = dist < 1000 ? Math.round(dist / 10) * 10 + ' m' : (dist / 1000).toFixed(1) + ' km';
        tag.setText(i < 5 ? (lead ? `NEAREST · ${far}` : far) : `${p.story.site} · ${far}`).setAlpha(lead ? 1 : 0.62).setPosition(sx, sy - 3.5); g.fillStyle(col, lead ? 0.95 : 0.55).fillTriangle(sx - 1.7, sy - 2.6, sx + 1.7, sy - 2.6, sx, sy); }
    }
    // the blueprint and the tyres: they hang in the air where they are, as in the side-on ride
    const float: [number, number, boolean][] = [[p.secret?.[0] ?? 0, p.secret?.[1] ?? 0, !!p.secret && !m.secret], ...(p.powerups || []).map(([, x, z], i): [number, number, boolean] => [x, z, !m.got[i]])];
    this.icons.forEach((im, i) => { const [x, z, on] = float[i]; if (!on) return void im.setVisible(false);
      const [sx, sy, zf] = this.project(x, heightAt(this.land, x, z) + 2.2 + 0.25 * Math.sin(this.t * 2 + i), z), s = clamp(34 / Math.max(zf, 1), 0.07, 1.1);
      im.setVisible(zf > 2 && zf < 700 && sx > -20 && sx < W + 20).setPosition(sx, sy).setScale(s / 4); });
    if (m.allFound && m.nearSite() && Math.abs(m.v) < 5 && this.capT < 0) this.say('Space: drive in the stake', 0.3);
    // near the end of the ride (model.ts, EDGE), heading out, or held at its line
    { const [d, ux, uz] = m.toEdge(); if (this.capT < 0 && m.stun <= 0 && (d < 1 || (d < EDGE_WARN && Math.sin(m.hd) * ux - Math.cos(m.hd) * uz > 0.25))) this.say('Turn back! The map ends here', 0.3); }
    this.drawMap();
  }
  /** The map in the corner: the whole land, north up, and on it the marks still to find (amber flags, the nearest the larger;
   *  found ones dim and small), the site (a ring, white once every mark is found), the two eggs (the container and the Humanity
   *  Star), the blueprint and the tyres, and the bike, with a pale wedge the way the camera looks. */
  drawMap() {
    const m = this.m, p = this.p, L = this.land, g = this.mapG!, [x0, y0, i0, j0, sc, mw, mh] = this.mapAt;
    this.hud.fillStyle(0x05070a, 0.55).fillRoundedRect(x0 - 1, y0 - 1, mw + 2, mh + 2, 2);
    this.mapImg!.setVisible(true); g.clear().lineStyle(0.6, 0xffffff, 0.55).strokeRect(x0, y0, mw, mh);
    // where a place falls on it (the table's cell i is the picture's pixel i)
    const at = (x: number, z: number): [number, number] => [x0 + clamp(((x - L.x0) / L.step + 0.5 - i0) * sc, 0, mw), y0 + clamp(((z - L.z0) / L.step + 0.5 - j0) * sc, 0, mh)];
    const flag = (x: number, z: number, col: number, a: number, sc: number) => { const [fx, fy] = at(x, z); g.lineStyle(0.55, col, a).lineBetween(fx, fy, fx, fy - 4.2 * sc); g.fillStyle(col, a).fillTriangle(fx, fy - 4.2 * sc, fx + 2.8 * sc, fy - 3.3 * sc, fx, fy - 2.4 * sc).fillCircle(fx, fy, 0.45); };
    // the line the ride ends at (model.ts, EDGE), and what lies past it dimmed
    { const [ax, ay] = at(m.lim[0], m.lim[1]), [bx, by] = at(m.lim[2], m.lim[3]);
      g.fillStyle(0x000000, 0.4).fillRect(x0, y0, mw, ay - y0).fillRect(x0, by, mw, y0 + mh - by).fillRect(x0, ay, ax - x0, by - ay).fillRect(bx, ay, x0 + mw - bx, by - ay);
      g.lineStyle(0.5, 0xff8a6a, 0.8).strokeRect(ax, ay, bx - ax, by - ay); }
    // the way the camera looks, under everything else
    const [bx, by] = at(m.x, m.z), hd = this.camHd, w = 0.55, r = 8;
    g.fillStyle(0xffffff, 0.2).fillTriangle(bx, by, bx + Math.sin(hd - w) * r, by - Math.cos(hd - w) * r, bx + Math.sin(hd + w) * r, by - Math.cos(hd + w) * r);
    // the eggs, the blueprint and the tyres, under the flags
    if (p.egg) { const [x, y] = at(p.egg[0], p.egg[1]), a = m.egg ? 0.45 : 1; g.fillStyle(0xc4572f, a).fillRect(x - 1.7, y - 0.85, 3.4, 1.7).lineStyle(0.35, 0x000000, 0.6 * a).strokeRect(x - 1.7, y - 0.85, 3.4, 1.7); }
    if (p.egg2) { const [x, y] = at(p.egg2[0], p.egg2[1]), a = m.egg2 ? 0.45 : 1; g.fillStyle(0xeef3ff, a).fillTriangle(x, y - 2.2, x - 0.6, y, x + 0.6, y).fillTriangle(x, y + 2.2, x - 0.6, y, x + 0.6, y).fillTriangle(x - 2.2, y, x, y - 0.6, x, y + 0.6).fillTriangle(x + 2.2, y, x, y - 0.6, x, y + 0.6); }
    if (p.secret && !m.secret) { const [x, y] = at(p.secret[0], p.secret[1]); g.fillStyle(0x4f8fe8, 1).fillRect(x - 1.1, y - 1.1, 2.2, 2.2).lineStyle(0.35, 0xffffff, 0.9).strokeRect(x - 1.1, y - 1.1, 2.2, 2.2); }
    (p.powerups || []).forEach(([, px, pz], i) => { if (m.got[i]) return; const [x, y] = at(px, pz); g.fillStyle(0x8fe07a, 1).fillCircle(x, y, 1.05).lineStyle(0.3, 0x000000, 0.6).strokeCircle(x, y, 1.05); });
    // the site, and the marks: the ones found first, so the ones still to find lie on top
    { const [x, y] = at(p.site[0], p.site[1]), a = m.allFound ? 1 : 0.5; g.lineStyle(0.7, 0xffffff, a).strokeCircle(x, y, 1.9).fillStyle(0xffffff, a).fillCircle(x, y, 0.65); }
    let near = -1, nd = 1e9; p.marks.forEach(([x, z], i) => { const d = Math.hypot(x - m.x, z - m.z); if (!m.found[i] && d < nd) { nd = d; near = i; } });
    p.marks.forEach(([x, z], i) => { if (m.found[i]) flag(x, z, 0xc9d2e4, 0.5, 0.65); });
    p.marks.forEach(([x, z], i) => { if (!m.found[i] && i !== near) flag(x, z, 0xffcf6b, 0.85, 0.8); });
    if (near >= 0) flag(p.marks[near][0], p.marks[near][1], 0xffcf6b, 1, 1.1);
    // the bike, its nose the way it is heading
    const ca = Math.cos(m.hd), sa = Math.sin(m.hd), P = (x: number, y: number) => ({ x: bx + x * ca - y * sa, y: by + x * sa + y * ca }), arrow = [P(0, -2.6), P(1.7, 1.9), P(0, 0.9), P(-1.7, 1.9)];
    g.fillStyle(0xffffff, 1).fillPoints(arrow, true).lineStyle(0.4, 0x000000, 0.8).strokePoints(arrow, true);
    // north, in the corner
    g.fillStyle(0x05070a, 0.8).fillCircle(x0 + 3, y0 + 3, 2.4); this.mapN!.setVisible(true);
  }


  /** The last shot: the stake, the years run past, the first lift-off. */
  finale(dt: number) {
    const t = (this.fin += dt), st = this.p.story;
    if (!this.skip && t > 1 && (just('a') || just('b'))) this.skip = true;
    this.hud.clear(); this.pumpT.setVisible(false); this.info.setText(''); this.spd.setText(''); this.tags.forEach((o) => o.setVisible(false)); this.pts.forEach((o) => o.setVisible(false)); this.icons.forEach((o) => o.setVisible(false)); this.mapImg?.setVisible(false); this.mapG?.clear(); this.mapN?.setVisible(false);
    const line = (a: number, b: number, big: string, sub: string) => { if (t >= a && t < b) { const k = Math.min(sstep(a, a + 0.6, t), 1 - sstep(b - 0.6, b, t)); this.big.setText(big).setAlpha(k); this.sub.setText(sub).setAlpha(k); } };
    this.big.setAlpha(0); this.sub.setAlpha(0);
    [[0.4, 4.6], [7.4, 11.6], [12.6, 16.8]].forEach(([a, b], i) => { if (st.lines[i]) line(a, b, st.lines[i][0], st.lines[i][1]); });
    this.eng1?.set(t > 4.5 ? -1 : 0, 0);   // the engine idles, and is switched off before the years run past
    if (this.go < 0 && t > GO) { this.go = t; snd.ignition(); this.rumble = loop('rumble'); this.rumble.set(0.9, 0.5); this.time.delayedCall(700, () => snd.liftoff()); }
    if (this.go >= 0) this.rumble?.set(Math.max(0.12, 0.9 - (t - this.go) * 0.06), 0.5);
    if (t > GO + 11 || (this.skip && t > 1.2)) this.end();
  }
  end() {
    if (this.ended) return; this.ended = true; const m = this.m, s = Math.round(m.t), c = m.crashes, stars = m.stars;
    this.eng1?.stop(); this.rumble?.stop(); this.score?.stop(1.2); this.score = undefined;
    const told = `The stake is in after ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${c ? `, with ${c} spill${c > 1 ? 's' : ''}` : ' without a spill'}. ${m.tricks ? `On the way ${m.tricks === 1 ? 'one trick' : `${m.tricks} tricks`} landed (${m.tricks === 1 ? '' : 'the best: '}${m.bestTrick.toLowerCase()}), the longest flight ${m.bestAir.toFixed(1)} seconds. ` : ''}${this.p.story.end}`;
    this.time.delayedCall(500, () => finish(this, this.def, { success: true, stars, egg: m.egg, egg2: m.egg2, secret: m.secret, title: this.p.story.title, text: told + (stars < 3 ? ` Three stars for no spills inside ${Math.round(this.p.par / 60)} minutes.` : '') }));
  }

  /** This frame's picture. */
  frame(): Frame {
    const m = this.m, p = this.p, L = this.land, k = clamp(m.t / p.par, 0, 1.25);
    let az = RIDE_SUN.az, el = mix(RIDE_SUN.el0, RIDE_SUN.el1, k), turn = 0, stars = 0, drift = 0, shade = 1;
    let camP = this.camPos, look = this.camLook, fov = this.fov, roll = -m.lean * 0.1, shake = 0, flash = 0;
    const sp = m.stun > 0 && this.fin < 0 ? this.spill : undefined, sk = m.stun > 0 && this.fin < 0 ? this.sink : undefined, dip = m.stun > 0 ? sstep(0.28, 0.04, m.stun) : sstep(0, 1, this.blink);
    let bike: [number, number, number, number] = sp ? [sp.bike[0], sp.bike[1], sp.bike[2], sp.hd] : sk ? [sk.bike[0], sk.bike[1], sk.bike[2], sk.hd] : [this.stood[0], this.pose.y, this.stood[1], m.hd + m.twist], pad: [number, number, number, number] = [1e6, 0, 0, 0], veh: [number, number, number, number] = [1e6, 0, 0, 0];
    let plume: [number, number, number, number] = [0, 0, 0, 1], smoke = -1, tilt = 0, staked = m.staked, marksOn = true;
    const sx = p.site[0], sz = p.site[1], sy = heightAt(L, sx, sz), shot = { ...SHOT, ...p.shot }, padH = shot.pad;
    if (this.fin >= 0 && this.finCam) {
      const t = this.fin, C = this.finCam, pg = this.peg || ([m.x, m.y, m.z] as V3), fx = Math.sin(m.hd), fz = -Math.cos(m.hd), rx = -fz, rz = fx;
      const mix3 = (a: V3, b: V3, k: number): V3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
      // first the stake, close to: the peg and its tape in front, the bike beside it, and beyond them what the site looks out on
      const a0 = sstep(0, 1.1, t), kx = pg[0] - fx * 3.4 + rx * 0.5, kz = pg[2] - fz * 3.4 + rz * 0.5;
      const K: V3 = [kx, Math.max(pg[1] + 1.15, heightAt(L, kx, kz) + 0.9), kz], KL: V3 = [pg[0] + fx, pg[1] + 0.6, pg[2] + fz];
      // then the crane: up and back off the headland's south-east side to where a helicopter would hang, the site's edge under
      // it and Hawke Bay behind, where the sun of the launch's afternoon will stand; then it eases in
      const a = sstep(2.4, 7.6, t), LK: V3 = [sx, sy + 22, sz], V = mix3([sx + shot.cam[0], sy + shot.cam[1], sz + shot.cam[2]], LK, 0.1 * sstep(7.6, GO, t));
      camP = mix3(mix3(C.pos, K, a0), V, a); camP[1] = Math.max(camP[1] + 12 * Math.sin(Math.PI * a), heightAt(L, camP[0], camP[2]) + 1.1);
      look = mix3(mix3(C.look, KL, a0), LK, a); fov = mix(mix(this.fov, 46, a0), shot.fov, a); roll = 0;
      // the years run past: the sun goes down, a night turns overhead, and the day of the flight comes round to twenty past four
      const u = sstep(7, 13, t), day = sstep(0.5, 1, u);
      if (u > 0) {
        const el0 = el, az0 = az; shade = 0;
        if (u < 0.5) { const d = u / 0.5; el = mix(el0, -17, sstep(0, 0.75, d)); az = mix(az0, 236, d); }
        else { az = mix(62, TEST_SUN.az - 360, day); el = day < 0.45 ? mix(-17, 29.7, Math.sin((Math.PI / 2) * (day / 0.45))) : mix(29.7, TEST_SUN.el, 1 - Math.cos((Math.PI / 2) * ((day - 0.45) / 0.55))); }
        stars = sstep(-4, -12, el); turn = u * 1.1; drift = u * 46; marksOn = u < 0.3;
        if (u > 0.3) { bike = [1e6, 0, 0, 0]; staked = false; }
        if (u > 0.42) { pad = [sx, sy + 0.4, sz, padH]; veh = [sx, sy + 0.4 + MOUNT, sz, 1 + sstep(0, -8, el)]; }   // (the floodlights are up through the night)
      }
      if (this.go >= 0) {
        const tg = t - this.go, up = tg < 0.9 ? 0 : 1.9 * (tg - 0.9) * (tg - 0.9);
        veh = [sx, sy + 0.4 + MOUNT + up, sz, 1.12]; plume = [Math.min(1, tg * 3), 0, 0, 1.8]; smoke = tg; tilt = 0.26 * sstep(0.9, 2.5, tg);
        shake = 0.5 * Math.exp(-tg * 0.5) * sstep(0, 0.6, tg); flash = 0.25 * Math.exp(-tg * 3);
        look = [look[0], look[1] + up * 0.72, look[2]]; fov = mix(shot.fov, shot.fov + 9, sstep(2, 9, tg));
      }
    }
    this.camPos = camP; this.camLook = look;
    const sun = sky(az, el), marks = this.marks;
    if (this.star) { const st = this.star, see = this.sightOf(camP, st) ? 1 : 0; this.inSight += (see - this.inSight) * Math.min(1, (this.t - this.sightT) * 8); this.sightT = this.t; st[3] = this.inSight; }   // (its spark is the lens's: it shows over whatever stands in front of the spark's points, but only while the star itself is in sight)
    // the marks; the stake, once it is in; and at the site, once every mark is found, the tripod that says this is the place
    for (let i = 0; i < 5; i++) { const mk = p.marks[i]; marks.set(marksOn && mk ? [mk[0], heightAt(L, mk[0], mk[1]), mk[1], m.found[i] ? 1 : 0] : [1e6, 0, 0, 0], i * 4); }
    marks.set(marksOn && staked && this.peg ? [...this.peg, 2] : [1e6, 0, 0, 0], 20);
    marks.set(marksOn && m.allFound ? [sx + 2.2, heightAt(L, sx + 2.2, sz - 1.2), sz - 1.2, 3] : [1e6, 0, 0, 0], 24);
    this.herd.set(bike[0] > 1e5 ? null : m.stock, L, this.t, camP[0], camP[2]);   // the stock nearest the camera, as they stand
    const crabs = this.fin < 0 ? this.crabs : undefined; crabs?.draw(this.herd.rows, camP[0], camP[2], Math.atan2(look[0] - camP[0], camP[2] - look[2]));
    const low = sstep(9, 0, el), night = sstep(-2, -14, el);
    // the lens's focus: in the shots that are composed, on what the eye is on, and what stands nearer or further soft (the stake
    // close to, with the country it looks out on behind it; the rider going over; the rocket on its pad, the grass at the crane's foot)
    const fd = Math.hypot(look[0] - camP[0], look[1] - camP[1], look[2] - camP[2]);
    const dof = this.fin >= 0 ? 2.6 * (1 - sstep(1.6, 2.8, this.fin)) + 1.2 * sstep(9.8, 11.5, this.fin) : sp ? 2.2 : 0;
    return {
      time: this.t, cam: camP, look, fov, roll, shake, alt: 0, travel: [12 + drift, 7 + drift * 0.45 + this.t * 0.004], drop: 0, speed: [0, 0],
      sun, body: [1, 0, 0, 0, 1, 0, 0, 0, 1], vel: [0, 1, 0], hot: 0, scorch: 0, glow: 0, rcs: [0, 0, 0, 0], chuteAxis: [0, 1, 0], drogue: 0, main: 0, splash: -1, s2: [0, 0, 0, 0], ship: null,
      exposure: mix(mix(0.36, 0.7, low), 5.5, night) * (1 - 0.94 * dip), flash,
      grade: [0.26, 1.1, 1, 0.38], tone: [[0.93, 0.985, 1.1, 0.004 + 0.01 * low * (1 - night)], [1.07, 0.985, 0.87, 0.7]],   // cool shadows, lifted a little as the sun goes down (the sky's light from the side does the rest), warm lights
      lens: [this.fin >= 0 ? 0 : 0.2 * sstep(8, VMAX, Math.abs(m.v)), fd, dof, 0],
      survey: {
        bike, box: marksOn ? this.crate : undefined, star: marksOn ? this.star : undefined, wake: this.wake, wakeB: this.wakeB, bikeK: sp ? [sp.lean, sp.pitch, (m.spin + sp.spin) % TAU, m.steer] : sk ? [sk.lean, sk.pitch, (m.spin + sk.spin) % TAU, m.steer] : [m.lean, this.pose.pitch, m.spin % TAU, m.steer], tyre: bike[0] > 1e5 || sp || sk ? [1e6, 0, 1e6, 0] : [this.pose.on[0] ? this.pose.at[0] : 1e6, this.pose.at[1], this.pose.on[1] ? this.pose.at[2] : 1e6, this.pose.at[3]], track: this.track ? [1 / (TN * TC), this.track.cx, this.track.cz, (TN * TC) / 2] : [1, 0, 0, 0], ride: [sp ? 2 : 1, m.stand, m.dust * (0.4 + 0.6 * this.loose) * (1 - Math.min(1, this.mist * 3)), sp ? sp.wheel : sk ? sk.wheel : m.v], fall: sp ? [sp.man[0], sp.man[1], sp.man[2], sp.yaw] : sk ? undefined : [this.squat, this.crouch, m.stretch, 0], fallK: sp && [sp.flip, sp.roll, sp.wave, sp.lie], clods: this.fin < 0 ? this.roost : undefined, marks, stock: this.herd.rows, stockG: this.herd.rings, crabG: crabs?.ring, prints: this.crabs?.prints.box, birds: this.birds?.at, birdK: this.birds?.how, shade, pad, veh, plume, smoke, tilt, frost: 0.5,
        sky: [0.75, 0.8, stars, turn], wx: [0.3, 1, 0.12, 0], wxh: [7, 0.85, 0, 0], wind: 0.8,
      },
    };
  }
}
