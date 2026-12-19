import Phaser from 'phaser';
import { snowfall, costumes, lightString, conga } from '../xmas';
import { callDue } from './XmasCall';
import { W, H, T, held, just, finish, img, fix, panel, who, hero, HX, HY, xgOn } from '../core';
import { D, S, Fit } from '../art';
import { CHARACTERS } from '../content';
import type { LevelDef, Character } from '../content';
import { snd, music, stopLoops, loop, Loop } from '../audio';
import { hifi, HiFi } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { Platform3D } from './platform3d';
import { PLATFORM_3D } from '../gfxTiers';

const TS = 16;
const AUTO = new URLSearchParams(location.search).has('auto');
interface Way { x: number; top: number; x0: number; x1: number }
interface Foe { o: Phaser.Physics.Arcade.Image; kind: string; x0: number; x1: number; dir: number; speed: number; alive: boolean; t: number; baseY: number; vx?: number; charging?: boolean; extra?: Phaser.GameObjects.Image; frozen?: number; shoo?: number }
/** An access door: a solid you can only pass while it stands open. */
interface Door { x: number; gy: number; zone: Phaser.GameObjects.Zone; glass: Phaser.GameObjects.Image; lamp: Phaser.GameObjects.Arc; t: number; open: boolean; hold: number; told: boolean }
/** A reporter running mate (Ashlee Vance): walks with you on his own timer, marks what is hidden, and takes photos. */
interface Reporter { host: boolean; c: Character; o: Phaser.GameObjects.Image; t: number; max: number; snap: number; cool: number; hud: Phaser.GameObjects.Graphics; icon: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; marks: { target: Phaser.GameObjects.Image; what: string; ring: Phaser.GameObjects.Arc; tag: Phaser.GameObjects.Text; edge: Phaser.GameObjects.Text }[]; beam?: Phaser.GameObjects.Image; lower?: Phaser.GameObjects.GameObject[]; lowerText?: Phaser.GameObjects.Text }
const MATE_SECS = 20, FLASH_SECS = 3, FLASH_COOL = 2.5;
/** Madison Malone ('host'): with you for HOST_SECS; Enter rolls her camera for ROLL_SECS, every ROLL_COOL at most, and what is in front of the lens within ROLL_REACH px gets out of the shot. */
const HOST_SECS = 30, ROLL_SECS = 2.2, ROLL_COOL = 3, ROLL_REACH = 120;
/** Access doors: shut for DOOR[0] s, then open for DOOR[1] s as somebody badges through; Madison's access opens one at once within DOOR[2] px. */
const DOOR = [2.6, 1.8, 46];
/** Facts for the lower third while Madison's camera rolls (sourced: the level's sources). */
const LOWER = ['ELECTRON · FLIGHT 50 · NO TIME TOULOUSE', 'LIFT-OFF 06:13 NZST · LAUNCH COMPLEX 1, MĀHIA', '5 KINÉIS SATELLITES · 635 KM CIRCULAR ORBIT', 'MARKETS WITH MADISON · INSIDE MISSION CONTROL, AUCKLAND'];
const SPEED: Record<string, number> = { ruru: 50, alarm: 70, merch: 22, scooter: 85, drawerbot: 22, ram: 28, redtape: 44, gull: 55, bear: 24, sander: 64, roll: 30, dust: 46, crab: 72, void: 40 };
/** Behaviour groups: flyers skim overhead on a wave, chargers rush you when you are in front of them, droppers hang from the ceiling, rollers spin. */
const FLY = new Set(['gull', 'dust', 'void', 'ruru']), CHARGE: Record<string, number> = { ram: 105 }, DROP = new Set(['sparks', 'candles', 'offcuts', 'ice']), ROLL = new Set(['redtape', 'roll']), SLOW = new Set(['drawerbot', 'redtape', 'bear', 'roll', 'merch']);
const BELT = 48; // conveyor speed, px/s
/** A test position fires on a cycle: FIRE[0] seconds of flame, quiet until FIRE[1], warning lights until the period FIRE[2] is up. */
const FIRE = [1.0, 2.8, 3.6];
const HURT: Record<string, string> = { ruru: 'Startled by a ruru!', alarm: 'Rung up by an alarm clock!', merch: 'Buried in black merch!', scooter: 'Run over by your own scooter!', drawerbot: 'Chomped by a DishDrawer!', ram: 'Rammed!', gull: 'Pecked!', redtape: 'Tangled in red tape!', bear: 'Mauled by a bear market!', sander: 'Sanded!', roll: 'Bowled over by a roll of carbon fibre!', dust: 'A faceful of carbon dust!', crab: 'Pinched by a blue crab!', void: 'Caught in a void!' };
const POWER: Record<string, { name: string; secs: number; tip: string }> = {
  J: { name: 'JET PACK', secs: 7, tip: 'Jet pack! Hold SPACE to fly' },
  S: { name: 'SUIT + HELMET', secs: 7, tip: 'Suited up: nothing can touch you' },
  H: { name: 'HARD HAT + HI-VIS', secs: 7, tip: 'Site safe: nothing can touch you' },
  B: { name: 'GUMBOOTS', secs: 9, tip: 'Gumboots! Faster, and SPACE again in mid-air' },
  C: { name: 'RUNNING MATE', secs: 11, tip: 'joins you and clears the way' }, // a companion: see `buddy`
  T: { name: 'CLEAN-ROOM SUIT', secs: 7, tip: 'Suited up: dust and offcuts cannot touch you' },
  F: { name: 'CRYO KIT', secs: 7, tip: 'Face shield, apron, gauntlets: nothing can touch you' },
  M: { name: 'METHANE + OXYGEN', secs: 7, tip: 'Methane and oxygen! Hold SPACE to fly on a blue flame' },
  L: { name: 'CARBON LIGHT', secs: 10, tip: 'Light as carbon fibre: jump far higher, fall slowly' },
  W: { name: 'WINTER LAYERS', secs: 7, tip: 'Wrapped up for a winter dawn: nothing can touch you' },
  U: { name: 'KICK STAGE', secs: 9, tip: 'Kick stage! SPACE again in mid-air for a second burn' },
};
/** What changes from one platform setting to the next. */
const THEMES: Record<string, { music: string; amb: 'hiss' | 'sea'; layers: [string, number][]; hifi?: string; tiles: string; goal: string; egg: string; young?: boolean; pit: string; drop: [string, string, string]; title: string; text: (secs: string) => string; count?: number }> = {
  workshop: { music: 'workshop', amb: 'hiss', layers: [['bg_workshop', 760]], hifi: 'workshop', tiles: 'workshop', goal: 'bike', egg: 'waterrocket', young: true, pit: 'Mind the service pit!', drop: ['welder', 'spark', 'Welding sparks!'], title: 'Rocket bike: assembled', text: (t) => `All five parts in ${t} s. The bike screams off down Princes Street on hydrogen peroxide.` },
  mahia: { music: 'mahia', amb: 'sea', layers: [['bg_mahia_far', 520], ['bg_mahia_mid', 760]], hifi: 'mahia', tiles: 'mahia', goal: 'pad_empty', egg: 'gnome', pit: 'Splash!', drop: ['welder', 'spark', 'Sparks!'], title: 'Pad hardware delivered', text: (t) => `Everything reached the tip of the peninsula in ${t} s. Launch Complex 1 can open.` },
  factory: { music: 'factory', amb: 'hiss', layers: [['bg_factory', 760]], hifi: 'factory', tiles: 'factory', goal: 'rosie', egg: 'engine100', pit: 'Into the cable trench!', drop: ['trimmer', 'offcut', 'Hit by a carbon offcut!'], title: 'Rosie is running', text: (t) => `Everything loaded onto Rosie’s bed in ${t} s. She marks, cuts, drills, mills and sands it: a rocket’s worth of carbon composite in 12 hours, where the hand work took more than 400.` },
  control: { music: 'launch', amb: 'hiss', layers: [['bg_control', 760]], hifi: 'control', tiles: 'control', goal: 'mc_desk', egg: 'egg_moon', pit: 'Mind the step!', drop: ['welder', 'spark', 'Sparks!'], count: 75, title: 'Lift-off: 06:13 NZST', text: (t) => `${Number(t) < 75 ? `In the room in ${t} s, before T−0.` : `In at ${t} s: Electron was already climbing on the big screen.`} Flight 50 lifts off from Launch Complex 1 and puts five Kinéis satellites into a 635 km orbit, in singles and in pairs.` },
  // the holiday special (Sleigh Stage): Māhia on a summer Christmas Eve, the same land and light, dressed for it with props (src/xmas.ts)
  'mahia-xmas': { music: 'xmas', amb: 'sea', layers: [['bg_mahia_far', 520], ['bg_mahia_mid', 760]], hifi: 'mahia-xmas', tiles: 'mahia', goal: 'xmas_sleigh', egg: 'xmas_marmite', pit: 'Splash!', drop: ['welder', 'spark', 'Sparks!'], title: 'The Sleigh Stage is packed', text: (t) => `All five presents aboard in ${t} s. Down at the pad, Electron waits with its fairing open, and at the North Pole Father Christmas waits on Electron.` },
  stennis: { music: 'delta', amb: 'sea', layers: [['bg_stennis_far', 520], ['bg_stennis_mid', 760]], hifi: 'stennis', tiles: 'stennis', goal: 'lc3', egg: 'eureka', pit: 'Splash!', drop: ['cryoline', 'icicle', 'Hit by falling ice!'], title: 'Everything but the rocket', text: (t) => `Delivered to Wallops in ${t} s. The engine runs, the pad is open and a replacement dome is being made. What is left is the part nobody can hurry: assemble the tank, fill it, chill it, and only then name a date.` },
  listing: { music: 'heli', amb: 'hiss', layers: [['bg_listing', 760]], hifi: 'listing', tiles: 'workshop', goal: 'bell', egg: 'blender', pit: 'Fell into a funding gap!', drop: ['tickerbox', 'candle', 'Hit by a red candle!'], title: 'RKLB is trading', text: (t) => `The whole listing delivered in ${t} s. Peter Beck rings the opening bell by video link, and VACQ becomes RKLB.` },
};
const TH0 = (k: string) => THEMES[k];
const BOP: Record<string, string> = { ruru: 'Ruru off into the dark', alarm: 'Snoozed', merch: 'Folded flat', scooter: 'Scooter: kill switch hit', drawerbot: 'Drawer shut', ram: 'Ram sent packing', gull: 'Shoo!', redtape: 'Red tape cut', bear: 'Bear squeezed', sander: 'Sander unplugged', roll: 'Roll stopped', dust: 'Dust cleared', crab: 'Crab back in the bay', void: 'Void closed up' };
export class PlatformScene extends Phaser.Scene {
  def!: LevelDef; p: any; me!: Phaser.Physics.Arcade.Sprite; solids!: Phaser.Physics.Arcade.StaticGroup;
  hf?: HiFi; deco: Phaser.GameObjects.Image[] = []; amb?: Loop; jet?: Loop; power: Fit | 'C' = ''; buddy?: Phaser.GameObjects.Image; buddyPre = ''; powerT = 0; powerMax = 1; dbl = false; secret = false; pwHud!: Phaser.GameObjects.Graphics; pwIcon!: Phaser.GameObjects.Image; pwText!: Phaser.GameObjects.Text; jetFx?: Phaser.GameObjects.Particles.ParticleEmitter; wasDown = true; inv = 0; bopped = 0; belts: { x0: number; x1: number; y: number; dir: number; o: Phaser.GameObjects.TileSprite }[] = []; fires: { x: number; gy: number; t: number; fx: Phaser.GameObjects.Particles.ParticleEmitter; lamp: Phaser.GameObjects.Arc; on: boolean }[] = []; roar?: Loop; jetFxM?: Phaser.GameObjects.Particles.ParticleEmitter; foes: Foe[] = []; droppers: { x: number; t: number; gy: number; live: Phaser.Physics.Arcade.Image[]; hold?: number }[] = []; mate?: Reporter; eggObj?: Phaser.Physics.Arcade.Image; secretObj?: Phaser.Physics.Arcade.Image; pre = ''; got = 0; egg = false; hud!: Phaser.GameObjects.Text; msg!: Phaser.GameObjects.Text; safe = { x: 24, y: 100 }; done = false; stun = 0; t0 = 0; falls = 0;
  /** XG graphics: the set drawn in 3D under the scene (platform3d.ts), for a theme in PLATFORM_3D (gfxTiers.ts). */
  x3?: Platform3D;
  /** A part that melts once carried (`params.melt`): seconds left, and whether it went soft. */
  meltT = 0; melted = false;
  doors: Door[] = []; clock?: Phaser.GameObjects.Text; lowerI = 0; screen?: { rocket: Phaser.GameObjects.Image; x: number; y: number };
  constructor() { super('Platform'); }
  /** The touch pad's buttons (touchPad.ts): ◀ ▶ and A, and B where a running mate takes photos. ▲ is a second jump key, left off
   *  the pad because a thumb running sideways pressed it by mistake. */
  touchKeys() { return this.mate ? ['left', 'right', 'a', 'b'] as const : ['left', 'right', 'a'] as const; }
  init(d: { def: LevelDef }) { this.def = d.def; this.pav = undefined; this.drip = undefined; this.p = d.def.params; this.got = 0; this.meltT = 0; this.melted = false; this.egg = false; this.done = false; this.stun = 0; this.falls = 0; this.safe = { x: 24, y: 100 }; this.sheepList = []; this.foes = []; this.droppers = []; this.belts = []; this.fires = []; this.doors = []; this.clock = undefined; this.screen = undefined; this.lowerI = 0; this.inv = 0; this.bopped = 0; this.hits = []; this.botWait = 0; this.power = ''; this.powerT = 0; this.dbl = false; this.secret = false; this.buddy = undefined; this.mate = undefined; this.eggObj = this.secretObj = undefined; this.x3 = undefined; }
  create() {
    const p = this.p, LW = p.width * TS, th = p.theme as string;
    const TH = THEMES[th];
    // XG graphics: a theme with a 3D set has it drawn under the scene (platform3d.ts); if the program cannot be built, HD as before
    let x3: Platform3D | undefined;
    if (xgOn() && can3d() && PLATFORM_3D[th]) try { x3 = new Platform3D(this, PLATFORM_3D[th]); } catch (e) { console.error(e); }
    this.x3 = x3;
    // a theme with a `hifi` look gets the cinematic layer (hifi.ts): its own backdrop, tiles and lighting, the same play; in XG only what it does for the sprites
    const hf = (this.hf = hifi(this, LOOKS[TH.hifi || ''], { LW, TS, ground: p.ground, plats: p.plats }, !!x3)), tl = hf ? hf.tiles : TH.tiles;
    const me = hero(this.def, !!TH.young), pre = (this.pre = me.pre); // Peter is the 1990s apprentice in the workshop; a level's own lead comes as they are
    this.t0 = 0; // seconds of play so far: counted in update, so time spent paused (controls panel) is not charged
    stopLoops();
    const call = th === 'mahia-xmas' && callDue(); // first, Father Christmas rings Peter Beck (XmasCall.ts); the act waits for it
    if (th === 'mahia-xmas') this.coldOpen(TH.music, call); else music.play(TH.music);
    this.amb = loop(TH.amb); if (TH.amb === 'sea') this.amb.set(0.7);
    if (call) { music.stop(0.4); const amb = this.amb; amb.set(0); this.events.once('resume', () => amb.set(0.7)); this.scene.launch('XmasCall', { back: this.scene.key }); this.scene.pause(); } // no map tune and no Māhia sea at the North Pole
    this.physics.world.setBounds(0, -200, LW, H + 400);
    this.cameras.main.setZoom(D).setBounds(0, 0, LW, H);
    // far backdrop with slow parallax; a scroll factor f needs an offset of HX * (1 - f) under the zoomed camera
    // a layer w units wide scrolls just fast enough to show all of itself over the level; factor f needs an offset of HX * (1 - f)
    const layer = (key: string, w: number, depth: number) => { const f = (w - W) / (LW - W); return img(this, HX * (1 - f), 0, key).setOrigin(0).setScrollFactor(f, 1).setDepth(depth); };
    if (x3) { /* the 3D set is the backdrop */ } else if (hf) hf.backdrop(); else TH.layers.forEach(([key, w], i) => layer(key, w, -10 + i));
    if (th === 'mahia-xmas') snowfall(this, 60, 30); // Christmas: snow on the summer beach
    if (th === 'mahia-xmas') costumes(this, () => [...this.foes.map((f) => ({ o: f.o, kind: f.kind })), ...this.sheepList.map((o) => ({ o, kind: 'sheep' }))]); // and the locals in costume
    if ((th === 'mahia' || th === 'mahia-xmas') && !x3) for (let i = 0; i < 5; i++) { const c = img(this, HX * 0.65 + 60 + i * 150, 22 + (i % 3) * 12, 'cloud' + (1 + (i % 3))).setScrollFactor(0.35, 1).setAlpha(0.9).setDepth(-9.5); hf?.tag({ ['cloud' + i]: c }); this.tweens.add({ targets: c, x: c.x + 30, duration: 20000 + i * 4000, yoyo: true, repeat: -1 }); }
    this.solids = this.physics.add.staticGroup();
    for (const [x0, x1, row] of p.ground as number[][])
      for (let x = x0; x <= x1; x++) for (let y = row; y < 12; y++)
        (this.solids.create(x * TS + 8, y * TS + 8, y > row ? `t_${tl}_fill` : 't_' + tl) as Phaser.Physics.Arcade.Image).setScale(S).refreshBody();
    for (const [x, row, w] of p.plats as number[][]) for (let i = 0; i < w; i++)
      (this.solids.create((x + i) * TS + 8, row * TS + 3, 'p_' + tl) as Phaser.Physics.Arcade.Image).setScale(S).refreshBody();
    if (x3) for (const o of this.solids.getChildren() as Phaser.Physics.Arcade.Image[]) o.setVisible(false); // the 3D set draws the ground and the platforms; the bodies stay
    // conveyors: a moving strip laid over ground or platform tiles; standing on one carries you along
    for (const [x0, x1, row, dir] of (p.belts || []) as number[][]) this.belts.push({ x0: x0 * TS, x1: (x1 + 1) * TS, y: row * TS, dir, o: this.add.tileSprite(x0 * TS, row * TS, (x1 - x0 + 1) * TS * D, 5 * D, 'belt').setOrigin(0).setScale(S).setDepth(1).setFlipX(dir < 0) });
    // test positions: an engine over the trench that fires on a cycle. Cross between firings.
    (p.fires || []).forEach((tx: number, i: number) => {
      const x = tx * TS + 8, gy = ((p.ground as number[][]).find(([a, b]) => tx >= a && tx <= b)?.[2] ?? 9) * TS;
      const stand = img(this, x, gy, 'firestand').setOrigin(0.5, 1).setDepth(1);
      const fx = this.add.particles(x, gy - 54, 'puff', { speedY: { min: 150, max: 230 }, speedX: { min: -9, max: 9 }, lifespan: { min: 200, max: 290 }, scale: { start: S * 0.75, end: S * 0.25 }, color: [0xffffff, 0xcfe9ff, 0x7fb4ff, 0x3f6fd0], alpha: { start: 1, end: 0 }, blendMode: 'ADD', frequency: 8, quantity: 2, emitting: false }).setDepth(3);
      hf?.tag({ ['fire' + i]: stand, ['flame' + i]: fx }); // a look lights the stand, lights the place from it while it burns, and may draw the flame itself
      if (x3) { stand.setVisible(false); fx.setVisible(false); } // in XG the stand and its flame are the 3D set's
      this.fires.push({ x, gy, t: i * 1.3, fx, lamp: this.add.circle(x - 9.4, gy - 48.6, 1.2, 0x7cc56b).setDepth(2), on: false });
    });
    if (this.fires.length) this.roar = loop('rumble');
    const groundRow = (tx: number) => (p.ground as number[][]).find(([a, b]) => tx >= a && tx <= b)?.[2] ?? 9;
    // access doors: shut, and open now and then as somebody badges through; a running mate with access opens one as you reach it
    ((p.doors || []) as number[]).forEach((tx, i) => {
      const x = tx * TS + 8, gy = groundRow(tx) * TS;
      img(this, x, gy, 'mc_doorframe').setOrigin(0.5, 1).setDepth(1.6);
      const glass = img(this, x - 0.6, gy - 1, 'mc_doorglass').setOrigin(0.5, 1).setDepth(1.5);
      const zone = this.add.zone(x, gy - 62, 8, 124); this.physics.add.existing(zone, true);
      this.doors.push({ x, gy, zone, glass, lamp: this.add.circle(x + 7.3, gy - 45.6, 0.8, 0xff3a2a).setDepth(1.7), t: i * 1.7, open: false, hold: 0, told: false });
    });
    const board = (x: number, y: number, a: string, b?: string, strike = false) => {
      deco.push(img(this, x, y, 'sign').setOrigin(0.5, 1).setDepth(1));
      T(this, x, y - 26.4, a, '#ffffff', b ? 4.6 : 5.6, '700').setOrigin(0.5, 0).setDepth(1); if (b) T(this, x, y - 21, b, '#ffe98a', 4.2).setOrigin(0.5, 0).setDepth(1);
      if (strike) this.add.rectangle(x, y - 22.4, 44, 1.2, 0xd8452e).setAngle(-14).setDepth(1);
    };
    const deco = (this.deco = []) as Phaser.GameObjects.Image[]; // standing props a look may light
    for (const [tx, kind] of p.signs as [number, string][]) {
      const x = tx * TS + 8, y = groundRow(tx) * TS;
      if (kind === 'sign') board(x, y, 'ONENUI STATION', 'Launch Complex 1 →');
      else if (kind === 'sign2') board(x, y, 'WAIROA', 'Māhia Peninsula →');
      else if (kind === 'sign3') board(x, y, 'KAITORETE SPIT', 'launch site: on hold', true);
      else if (kind === 'princes') board(x, y, 'PRINCES ST');
      else if (kind.startsWith('board:')) { const [a, b] = kind.slice(6).split('|'); board(x, y, a, b); }
      else {
        const s = img(this, x, y, kind).setOrigin(0.5, 1).setDepth(1); deco.push(s);
        if (kind === 'jetpack') s.y -= 22;
        if (kind === 'washer') T(this, x, y - 32, 'DISHDRAWER', '#aab2c0', 4, '700').setOrigin(0.5, 0);
      }
    }
    // Christmas: fairy lights strung between neighbouring props on the same stretch of ground
    if (th === 'mahia-xmas') { const ss = p.signs as [number, string][]; for (let i = 1; i < ss.length; i++) { const [a] = ss[i - 1], [b] = ss[i], ra = groundRow(a); if (b - a <= 12 && ra === groundRow(b) && (p.ground as number[][]).some(([g0, g1]) => a >= g0 && b <= g1)) lightString(this, a * TS + 8, ra * TS - 21, b * TS + 8, ra * TS - 21); } }
    // goal
    const gx = p.goal * TS, gy = groundRow(p.goal) * TS;
    const goal = (this.goalImg = img(this, gx, gy, TH.goal).setOrigin(0.5, 1).setDepth(2)); hf?.flare(goal);
    if (th === 'control') { // the big screen over your console: the pad at Māhia, live, with Electron on it
      const sy = gy - 96; const scr = img(this, gx, sy, 'mc_screen').setDepth(1.8); hf?.flare(scr);
      this.screen = { rocket: img(this, gx + 1, sy + 12.2, 'mc_rocket').setOrigin(0.5, 1).setScale(S * 0.36).setDepth(1.85), x: gx, y: sy };
    }
    const goalZone = this.add.zone(gx, gy - 16, 20, 32); this.physics.add.existing(goalZone, true);
    // player
    this.me = this.physics.add.sprite(24, 100, pre + 'peter0').setScale(S).setDepth(5);
    this.me.setSize(8 * D, 23 * D).setOffset(8 * D, 10.5 * D).setCollideWorldBounds(true).setAngle(0);
    for (const fit of ['', 'S', 'J', 'H', 'B', 'T', 'L', 'F', 'M', 'W', 'U']) if (this.textures.exists(pre + fit + 'peterw0') && !this.anims.exists(pre + fit + 'walk')) this.anims.create({ key: pre + fit + 'walk', frames: [0, 1, 2, 3, 4, 5].map((i) => ({ key: pre + fit + 'peterw' + i })), frameRate: 12, repeat: -1 });
    this.physics.add.collider(this.me, this.solids);
    for (const d of this.doors) this.physics.add.collider(this.me, d.zone);
    this.cameras.main.startFollow(this.me, false, 0.12, 0.12, -40, 20);
    // parts
    const follow = (this.follow = th === 'mahia-xmas' ? conga(this, this.me) : undefined); // Christmas: the presents follow you to the sleigh
    for (const [tx, ty, name, key] of p.parts as [number, number, string, string?][]) { // a part may name its own texture (the holiday special's presents)
      const it = this.physics.add.staticImage(tx * TS + 8, ty * TS + 8, key || 'part').setScale(S).refreshBody();
      this.tweens.add({ targets: it, y: it.y - 3, angle: 20, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); hf?.glow(it, 0xffd76a, 2.2);
      this.physics.add.overlap(this.me, it, () => { this.burst(it.x, it.y, 0xffe98a); it.destroy(); this.got++; snd.pickup(); if (follow && key) { const k = follow(key, name === p.melt?.part); if (name === p.melt?.part) this.pav = k; } this.say(name + '!'); if (p.melt?.part === name) this.meltT = p.melt.secs; this.refresh(); });
    }
    // easter egg
    const e = (this.eggObj = this.physics.add.staticImage(p.egg[0] * TS + 8, p.egg[1] * TS + 8, TH.egg).setScale(S).refreshBody());
    this.physics.add.overlap(this.me, e, () => { this.burst(e.x, e.y, 0xffffff); e.destroy(); this.egg = true; snd.egg(); this.say('Easter egg!'); });
    // power-ups and the hidden blueprint
    const mateC = CHARACTERS.find((c) => c.id === p.buddy); // a running mate other than Peter shows their own face on the bubble
    for (const [code, tx, ty] of (p.powerups || []) as [Exclude<Fit, ''> | 'C', number, number][]) {
      const key = code === 'C' && mateC && this.textures.exists('pw_C' + mateC.pre) ? 'pw_C' + mateC.pre : 'pw_' + code;
      const it = this.physics.add.staticImage(tx * TS + 8, ty * TS + 8, key).setScale(S).refreshBody().setDepth(3);
      this.tweens.add({ targets: it, y: it.y - 3, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); hf?.glow(it, 0x9fe6ff, 2.6);
      this.physics.add.overlap(this.me, it, () => { this.burst(it.x, it.y, 0x9fe6ff); it.destroy(); if (code === 'C' && mateC?.trait) this.giveMate(mateC); else this.givePower(code); });
    }
    if (p.secret) {
      const sc = (this.secretObj = this.physics.add.staticImage(p.secret[0] * TS + 8, p.secret[1] * TS + 8, p.secretKey || 'secret').setScale(S).refreshBody().setDepth(3));
      this.tweens.add({ targets: sc, angle: 12, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      this.physics.add.overlap(this.me, sc, () => { this.burst(sc.x, sc.y, 0xffe98a); this.burst(sc.x, sc.y, 0x9fe6ff); sc.destroy(); this.secret = true; snd.secret(); this.say(p.secretSay || 'Blueprint found! Secret unlocked'); });
    }
    this.jetFx = this.add.particles(0, 0, 'puff', { speedY: { min: 60, max: 110 }, speedX: { min: -8, max: 8 }, lifespan: 260, scale: { start: S * 0.3, end: S * 0.05 }, color: [0xffffff, 0xffd27a, 0xff6b2c], alpha: { start: 1, end: 0 }, blendMode: 'ADD', frequency: 14, emitting: false }).setDepth(4);
    // hazards and sheep
    for (const tx of p.hazards as number[]) {
      const x = tx * TS + 8, y = groundRow(tx) * TS;
      const s = this.physics.add.staticImage(x, y - 4, 'vent').setScale(S).refreshBody(); (s.body as Phaser.Physics.Arcade.StaticBody).setSize(8, 14); deco.push(s); hf?.flare(s);
      this.add.particles(x, y - 6, 'puff', { speedY: { min: -46, max: -26 }, speedX: { min: -5, max: 5 }, lifespan: 520, scale: { start: S * 0.35, end: S * 1.1 }, alpha: { start: 0.75, end: 0 }, frequency: 45 }).setDepth(3);
      this.physics.add.overlap(this.me, s, () => { if (this.inv <= 0 && !this.tough()) this.respawn('Steam burn!'); });
    }
    for (const tx of p.sheep as number[]) {
      const s = this.physics.add.image(tx * TS, groundRow(tx) * TS - 8.5, 'sheep').setScale(S).setDepth(4); this.sheepList.push(s); (s.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
      this.tweens.add({ targets: s, x: s.x + 40, duration: 1800, yoyo: true, repeat: -1, onYoyo: () => s.setFlipX(true), onRepeat: () => s.setFlipX(false) });
      this.tweens.add({ targets: s, y: s.y - 1.2, duration: 180, yoyo: true, repeat: -1 });
      this.physics.add.overlap(this.me, s, () => { if (this.stun > 0 || this.tough()) return; this.stun = 0.5; this.me.setVelocity(this.me.x < s.x ? -150 : 150, -160); snd.baa(); this.say('Baa!'); });
    }
    for (const [kind, a, b] of (p.enemies || []) as [string, number, number][]) this.spawn(kind, a, b, groundRow(a) * TS);
    this.physics.add.overlap(this.me, goalZone, () => {
      if (this.done) return;
      if (this.got < p.parts.length) { this.say(`${p.parts.length - this.got} ${p.partsLabel ? p.partsLabel.toLowerCase() : 'part(s)'} still missing`); return; }
      this.done = true; this.me.setVelocity(0, 0); (this.me.body as Phaser.Physics.Arcade.Body).setAllowGravity(false); this.me.anims.stop();
      if (th === 'workshop') snd.bikeGo();
      if (th === 'workshop') { // he rode it lying low along the frame
        this.me.setTexture(this.pre + (this.textures.exists(this.pre + 'Speter0') ? 'S' : '') + 'peter0').setPosition(goal.x - 2, goal.y - 20).setAngle(78).setFlipX(false).setDepth(3);
        const fl = this.add.particles(goal.x - 22, goal.y - 12, 'puff', { speedX: { min: -160, max: -90 }, speedY: { min: -8, max: 8 }, lifespan: 380, scale: { start: S * 0.6, end: S * 0.1 }, color: [0xffffff, 0xcfe6ff, 0x8fb8ff], alpha: { start: 0.9, end: 0 }, blendMode: 'ADD', frequency: 12 }).setDepth(2);
        this.tweens.add({ targets: [goal, this.me, fl], x: '+=300', duration: 1300, ease: 'Quad.easeIn' });
      } else { this.burst(goal.x, goal.y - 50, 0xffe98a); if (th === 'listing') { // the bell was rung virtually: Peter appears on a screen above it
          snd.egg(); this.tweens.add({ targets: goal, angle: 5, duration: 90, yoyo: true, repeat: 5 });
          const live = [panel(this, goal.x - 37, goal.y - 104, 74, 34, 0.92).setDepth(6), img(this, goal.x - 22, goal.y - 87, 'peter_chip').setScale(S * 0.9).setDepth(7), T(this, goal.x - 6, goal.y - 99, '● LIVE', '#ff6a50', 4.6, '700').setDepth(7), T(this, goal.x - 6, goal.y - 92, 'PETER BECK', '#ffffff', 6, '700').setDepth(7), T(this, goal.x - 6, goal.y - 83.6, 'by video link', '#ffe98a', 4.8).setDepth(7)];
          live.forEach((o) => o.setAlpha(0)); this.tweens.add({ targets: live, alpha: 1, duration: 200 });
        } }
      if (this.screen) this.liftoff();
      const xmasEnd = th === 'mahia-xmas' ? this.loadSleigh(goal.x, goal.y) : 0; // Christmas: the presents go in the sack, and a stowaway gets aboard
      const secs = this.t0;
      const stars = Math.min(this.melted ? 2 : 3, this.falls === 0 && secs < 75 ? 3 : this.falls <= 2 ? 2 : 1); // a part that melts (`melt`) costs a star if it went soft
      this.time.delayedCall(this.screen ? 4600 : 1400 + xmasEnd, () => finish(this, this.def, {
        success: true, stars, egg: this.egg, secret: this.secret,
        title: TH.title, text: TH.text(secs.toFixed(0)) + (this.bopped ? ` Troublemakers seen off: ${this.bopped}.` : '') + (p.melt ? ' ' + (this.melted ? p.melt.soft : p.melt.firm) : '') + (xmasEnd ? ' A sheep in antlers got aboard. Nobody checked.' : ''),
      }));
    });
    fix(panel(this, 4, 4, 150, 14)).setDepth(10);
    this.hud = fix(T(this, 9, 6.5, '', '#ffffff', 7, '700')).setDepth(11);
    this.msg = fix(T(this, W / 2, 34, '', '#ffe98a', 10, '700')).setOrigin(0.5).setDepth(11).setShadow(0, 1, '#000000', 3);
    who(this, this.def, W - 104, 4, !!TH.young, fix);
    if (TH.count) { // the count: a game clock, so that T−0 falls where three stars stop
      fix(panel(this, W / 2 - 42, 20, 84, 13)).setDepth(10);
      this.clock = fix(T(this, W / 2, 22, '', '#7cf08a', 7, '700')).setOrigin(0.5, 0).setDepth(11);
    }
    this.pwHud = fix(this.add.graphics()).setDepth(10); this.pwIcon = fix(img(this, 13, 30, 'pw_J')).setScale(S * 0.9).setDepth(11).setVisible(false); this.pwText = fix(T(this, 23, 22.6, '', '#bfe9ff', 5.6, '700')).setDepth(11);
    this.jetFxM = this.add.particles(0, 0, 'puff', { speedY: { min: 60, max: 110 }, speedX: { min: -8, max: 8 }, lifespan: 260, scale: { start: S * 0.3, end: S * 0.05 }, color: [0xffffff, 0xbfe3ff, 0x4d9be8], alpha: { start: 1, end: 0 }, blendMode: 'ADD', frequency: 14, emitting: false }).setDepth(4);
    this.jet = loop('hiss');
    this.plan();
    this.refresh();
    hf?.ready({ hero: this.me, solids: this.solids.getChildren(), props: [goal], deco });
    x3?.ready();
  }
  /** For the controls panel: the keys, plus what this level's own power-ups do. */
  help() {
    const has = (c: string) => ((this.p.powerups || []) as [string, number, number][]).some(([code]) => code === c);
    const mate = CHARACTERS.find((c) => c.id === this.p.buddy);
    const rows: [string, string][] = [['← →', 'Run'], ['Space', 'Jump: hold for a higher jump. Land on a troublemaker to see it off']];
    if (has('J')) rows.push(['Space', 'With the jet pack: hold to fly while it lasts']);
    if (has('B')) rows.push(['Space', 'With the gumboots: press again in mid-air for a second jump (you also run faster)']);
    if (has('M')) rows.push(['Space', 'With methane and oxygen: hold to fly on a blue flame while it lasts']);
    if (has('U')) rows.push(['Space', 'With the kick stage: press again in mid-air for a second burn']);
    const rep = has('C') && mate?.trait === 'reporter';
    const host = has('C') && mate?.trait === 'host';
    if (host) rows.push(['Enter or X', `With ${mate!.name}: roll her camera for ${ROLL_SECS} s. Troublemakers in front of the lens get out of the shot, and a ruru flies off`]);
    if (rep) rows.push(['Enter or X', `With ${mate!.name}: take a photo. The flash stops every troublemaker in view for ${FLASH_SECS} s (walk into one and it still counts)`]);
    const notes = [has('S') ? 'The suit and helmet make you untouchable.' : '', has('H') ? 'The hard hat and hi-vis make you untouchable.' : '', has('T') ? 'The clean-room suit makes you untouchable.' : '', has('F') ? 'The cryo kit makes you untouchable.' : '', has('W') ? 'The winter layers make you untouchable.' : '', (this.p.doors || []).length ? 'Access doors open only now and then: wait for one, or bring someone with access.' : '', TH0(this.p.theme).count ? `Be at the goal before the count at the top reaches T−0 for three stars.` : '', has('L') ? 'Carbon light lets you jump far higher and fall slowly.' : '', has('C') && mate ? (host ? `The bubble with ${mate.name.split(' ')[0]}’s face brings ${mate.name} along for ${HOST_SECS} s, as well as any other power-up: her access opens every door as you reach it.` : rep ? `The bubble with ${mate.name.split(' ')[0]}’s face brings ${mate.name} along for ${MATE_SECS} s, as well as any other power-up: his notebook marks where the hidden things are, with an arrow at the edge of the screen when they are out of sight.` : `The bubble with ${mate.name.split(' ')[0]}’s face brings ${mate.name} in to run ahead and clear the way.`) : ''].filter(Boolean).join(' ');
    if (this.p.melt) return { title: this.def.title, rows, note: `Collect all ${this.p.parts.length} presents, then reach the Sleigh Stage at the far end. The ${this.p.melt.part.toLowerCase()} goes soft ${this.p.melt.secs} s after you lift it: from then, run for it. ${notes}` }; // the holiday special
    return { title: this.def.title, rows, note: `Collect all ${this.p.parts.length} parts, then reach the goal. Bubbles are power-ups; the bar shows how long one lasts. ${notes}` };
  }
  /** Waypoints for the ?auto=1 bot: every pickup in order (via a stepping-stone platform where needed), then the goal. */
  ways: Way[] = [];
  plan() {
    const p = this.p, groundAt = (tx: number) => (p.ground as number[][]).find(([a, b]) => tx >= a && tx <= b);
    const out: Way[] = [];
    const add = (tx: number, ty: number) => {
      const g = groundAt(tx), plat = (p.plats as number[][]).find(([x, row, w]) => tx >= x && tx < x + w && (row === ty + 1 || row === ty + 2));
      if (plat) {
        const [x, row, w] = plat;
        if (g && g[2] - row > 2) { const mid = (p.plats as number[][]).find(([mx, mrow, mw]) => mrow === row + 2 && Math.abs(mx + mw / 2 - tx) < 6); if (mid) out.push({ x: (mid[0] + mid[2] / 2) * TS, top: mid[1] * TS, x0: mid[0] * TS, x1: (mid[0] + mid[2]) * TS }); }
        out.push({ x: tx * TS + 8, top: row * TS, x0: x * TS, x1: (x + w) * TS });
      } else if (g) out.push({ x: tx * TS + 8, top: g[2] * TS, x0: g[0] * TS, x1: (g[1] + 1) * TS });
    };
    [...(p.parts as number[][]), p.egg as number[]].sort((a, b) => a[0] - b[0]).forEach(([tx, ty]) => add(tx, ty));
    const gg = groundAt(p.goal)!; out.push({ x: p.goal * TS, top: gg[2] * TS, x0: gg[0] * TS, x1: (gg[1] + 1) * TS });
    this.ways = out;
  }
  bot(): { dir: number; jump: boolean } {
    const b = this.me.body as Phaser.Physics.Arcade.Body, p = this.p, x = this.me.x, feet = b.bottom;
    let w = this.ways[0];
    if (!w) return { dir: 0, jump: false };
    if (Math.abs(x - w.x) < 5 && Math.abs(feet - w.top) < 4 && b.blocked.down && this.ways.length > 1) { this.ways.shift(); w = this.ways[0]; }
    let dir = Math.abs(w.x - x) < 2 ? 0 : Math.sign(w.x - x), jump = false;
    const d = dir || 1, groundAt = (px: number) => (p.ground as number[][]).find(([a, bb]) => px >= a * TS && px < (bb + 1) * TS);
    const here = groundAt(x), ahead = groundAt(x + d * 10);
    const onGround = !!here && Math.abs(feet - here[2] * TS) < 3;
    if (w.top < feet - 10 && b.blocked.down) { // the waypoint is above: take off a little before its near edge, backing up if too close
      const edge = d > 0 ? w.x0 : w.x1, dist = (edge - x) * d;
      if (dist <= 26 && dist >= 12) jump = true; else if (dist < 12) dir = -d;
    }
    const up = jump; // heading for a platform above
    let forced = false, avoid = false;
    if ((p.hazards as number[]).some((h) => { const k = (h * TS + 8 - x) * d; return k > 4 && k < 22; })) avoid = true;
    if (onGround && (!ahead || ahead[2] < here![2])) forced = true; // pit or step up
    if (!onGround && b.blocked.down && !ahead) forced = true; // on a ledge or lip with nothing but a pit ahead
    if (!onGround && b.blocked.down) { // about to step off a platform: jump clear if a vent sits in the landing zone
      const plat = (p.plats as number[][]).find(([px, row, pw]) => Math.abs(row * TS - feet) < 4 && x >= px * TS - 4 && x <= (px + pw) * TS + 4);
      const off = plat && (d > 0 ? x + 8 > (plat[0] + plat[2]) * TS : x - 8 < plat[0] * TS);
      if (off && (p.hazards as number[]).some((h) => { const k = (h * TS + 8 - x) * d; return k > 0 && k < 75; })) forced = true;
    }
    // ground enemies: take off early enough to be at full height over them, later for slow ones, sooner for fast ones
    const run = 95 + this.beltAt(x, feet) * d; // ground speed in the direction of travel
    const walkers = [...this.sheepList.map((o) => ({ x: o.x, y: o.y, vx: 0, hw: 10, slow: false })), ...this.foes.filter((f) => f.alive && !FLY.has(f.kind)).map((f) => ({ x: f.o.x, y: f.o.y, vx: f.vx || 0, hw: f.o.displayWidth * 0.4, slow: SLOW.has(f.kind) }))];
    let hold = false;
    for (const e of walkers) {
      const k = (e.x - x) * d; if (k < 0 || Math.abs(e.y - feet) > 26) continue;
      const vc = run - e.vx * d; // closing speed
      if (!e.slow && e.vx * d > 35 && k < 100) { hold = true; continue; } // a fast one running away: let it turn round rather than chase it
      if (e.slow && Math.abs(k - 0.79 * vc) < 4) { avoid = true; continue; } // slow ones: time the jump to come down on top of them
      if (vc < 30) { if (k < 26) avoid = true; } else if (k > 0.13 * vc + e.hw + 2 && k < Math.max(0.3 * vc + e.hw + 6, 0.55 * vc - e.hw)) avoid = true;
    }
    // an optional hop (over a vent or an enemy) must not end in a pit
    if (avoid && !(groundAt(x + d * 66) && groundAt(x + d * 84))) avoid = false;
    jump = up || forced || avoid;
    if (hold && b.blocked.down && !forced) return { dir: 0, jump: false };
    if (b.blocked.down) {
      // never jump up into a gull, and never walk under a falling spark; give up waiting on a gull after a while
      const gull = jump && this.foes.some((f) => { const k = (f.o.x - x) * d; return f.alive && FLY.has(f.kind) && k > -18 && k < (f.dir * d < 0 ? 150 : 104); }); // wait until it is behind, or well ahead and flying away
      const spark = this.droppers.find((dr) => { const k = (dr.x - x) * d; return k > 2 && k < (jump ? 92 : 40) && (dr.live.length > 0 || dr.t > 0.75); });
      const fire = this.fires.find((f) => { const k = (f.x - x) * d, ph = f.t % FIRE[2]; return k > 13 && k < 48 && !(ph > FIRE[0] + 0.05 && ph < FIRE[2] - 0.8); }); // only start across with time to clear it
      if (fire) return { dir: (fire.x - x) * d < 20 ? -d : 0, jump: false };
      const door = this.doors.find((q) => { const k = (q.x - x) * d; if (k < 6 || k > 40) return false; return !q.open || (q.hold <= 0 && q.t % (DOOR[0] + DOOR[1]) > DOOR[0] + DOOR[1] - 0.55); }); // wait for an access door
      if (door) return { dir: (door.x - x) * d < 14 ? -d : 0, jump: false };
      if ((gull && this.botWait < 8) || spark) { dir = spark && (spark.x - x) * d < 14 ? -d : 0; jump = false; this.botWait += this.game.loop.delta / 1000; } else if (!gull) this.botWait = 0;
    }
    return { dir, jump: jump && b.blocked.down };
  }
  goalImg?: Phaser.GameObjects.Image; drip?: Phaser.Time.TimerEvent; follow?: ReturnType<typeof conga>; pav?: Phaser.GameObjects.Image;
  sheepList: Phaser.GameObjects.Image[] = []; hits: string[] = []; botWait = 0;
  burst(x: number, y: number, tint: number) {
    const e = this.add.particles(x, y, 'puff', { speed: { min: 20, max: 70 }, lifespan: 420, scale: { start: S * 0.35, end: 0 }, tint, blendMode: 'ADD', emitting: false }).setDepth(6);
    e.explode(14); this.time.delayedCall(600, () => e.destroy());
  }
  say(s: string) { this.msg.setText(s).setAlpha(1); this.tweens.killTweensOf(this.msg); this.tweens.add({ targets: this.msg, alpha: 0, delay: 1100, duration: 400 }); }
  /** Christmas: the pavlova in the line behind you goes soft, sagging and dripping. */
  sag(k: Phaser.GameObjects.Image) {
    this.tweens.killTweensOf(k); k.setTint(0xfff0c8); this.tweens.add({ targets: k, scaleY: k.scaleY * 0.45, scaleX: k.scaleX * 1.15, duration: 600, ease: 'Bounce.easeOut' });
    this.drip = this.time.addEvent({ delay: 400, loop: true, callback: () => { if (!k.active || !k.visible || k.scale < 0.01) return; const d = this.add.rectangle(k.x, k.y + 2, 1.2, 1.2, 0xffffff).setDepth(k.depth); this.tweens.add({ targets: d, y: d.y + 12, alpha: 0, duration: 600, onComplete: () => d.destroy() }); } });
  }
  /** Christmas Eve, the first two seconds: the sea, sleigh bells and a line, then the band. After the phone call the line is
   * short (the call has said it all); on a replay with no call it says why we are here. The controls are live from the
   * first frame, so it costs the player nothing. */
  coldOpen(tune: Parameters<typeof music.play>[0], called: boolean) {
    this.time.delayedCall(200, () => snd.sleigh());
    this.time.delayedCall(1800, () => { if (!this.done) music.play(tune); });
    this.time.delayedCall(60, () => { this.msg.setAlign('center').setText(called ? 'Five presents. One Sleigh Stage. Go!' : 'North Pole calling Māhia: five presents short.\nThe sleigh leaves tonight.').setAlpha(1); this.tweens.killTweensOf(this.msg); this.tweens.add({ targets: this.msg, alpha: 0, delay: 2500, duration: 500 }); });
  }
  /** Christmas, at the sleigh: the presents in the line hop into the sack one by one, each with a bell; then a sheep in antlers
   * trots up and hops aboard. Returns how much longer the act should run (ms). */
  loadSleigh(gx: number, gy: number) {
    const kids = [...(this.follow?.kids || [])], notes = [79, 83, 86, 91, 95];
    if (this.follow) this.follow.kids.length = 0; // out of the line first, or the line keeps pulling them back while they fly
    music.stop(0.4); this.drip?.remove(); // the band stops: the bells, the sheep and its baa get the quiet to themselves
    kids.forEach((k, i) => this.time.delayedCall(250 + i * 140, () => {
      this.tweens.killTweensOf(k); const soft = k === this.pav && this.melted;
      this.tweens.add({ targets: k, x: gx + 6, y: gy - 30, scale: 0, angle: 200, duration: 360, ease: 'Quad.easeIn', onComplete: () => {
        if (soft) { snd.thud(); this.say('…squelch.'); } else snd.bell(notes[i % 5], 0.8);
        this.tweens.add({ targets: this.goalImg, scaleY: S * 0.94, duration: 80, yoyo: true }); this.cameras.main.shake(60, 0.0015);
      } });
    }));
    const at = 250 + kids.length * 140 + 500;
    this.time.delayedCall(at, () => { // a stowaway of its own (not one of the level's sheep, whose costume follows them about)
      const sh = this.add.image(gx - 70, gy - 8.5, 'sheep').setScale(S).setDepth(4), ant = this.add.image(0, 0, 'xmas_antlers').setScale(S).setDepth(4.1);
      const put = () => ant.setPosition(sh.x + 0.34 * sh.displayWidth, sh.y - 0.48 * sh.displayHeight);
      for (let j = 0; j < 6; j++) this.time.delayedCall(j * 150, () => snd.tick()); // hooves, in the quiet
      this.tweens.add({ targets: sh, x: gx - 10, duration: 900, onUpdate: put, onComplete: () => {
        this.tweens.add({ targets: sh, y: sh.y - 14, x: gx - 4, duration: 260, ease: 'Quad.easeOut', onUpdate: put, onComplete: () => { snd.baa(); this.say('Baa?'); } });
      } });
    });
    return at + 2100; // and a held beat after the baa before the card
  }
  refresh() { const pl = `${this.p.partsLabel || 'PARTS'} ${this.got}/${this.p.parts.length}`; this.hud.setText(this.meltT > 0 ? `${pl}   ${this.p.melt.label} ${Math.ceil(this.meltT)} s` : `${pl}   ${this.def.title.toUpperCase()}`); }
  /** Power-ups change how Peter looks and what he can do, for a few seconds. */
  tough() { return this.power === 'S' || this.power === 'H' || this.power === 'T' || this.power === 'F' || this.power === 'W'; }
  /** Conveyor speed under a point at foot level, signed; 0 when not on a belt. */
  beltAt(x: number, feet: number) { const b = this.belts.find((q) => x >= q.x0 && x <= q.x1 && Math.abs(feet - q.y) < 4); return b ? b.dir * BELT : 0; }
  givePower(code: Exclude<Fit, ''> | 'C') {
    const pw = POWER[code]; this.power = code; this.powerT = this.powerMax = pw.secs; this.dbl = false;
    const mate = code === 'C' ? CHARACTERS.find((c) => c.id === this.p.buddy) || CHARACTERS[0] : undefined;
    this.buddy?.destroy(); this.buddy = undefined;
    if (mate) { // someone from the story runs just ahead of you for a while
      this.buddyPre = mate.pre; this.buddy = img(this, this.me.x, this.me.y, mate.pre + 'peter0').setDepth(5).setAlpha(0);
      this.tweens.add({ targets: this.buddy, alpha: 1, duration: 200 }); this.hf?.actor(this.buddy); this.burst(this.me.x, this.me.y, 0xffffff);
    }
    snd.power(); this.say(mate ? `${mate.name} ${pw.tip}` : pw.tip); this.pwIcon.setTexture('pw_' + code).setVisible(true); this.pwText.setText(mate ? mate.name.toUpperCase() : pw.name);
    this.cameras.main.flash(120, 160, 230, 255);
  }
  powerStep(dt: number, b: Phaser.Physics.Arcade.Body) {
    const g = this.pwHud; g.clear();
    if (!this.power) { this.jetFx!.emitting = false; this.jetFxM!.emitting = false; this.jet?.set(0); return; }
    this.powerT -= dt;
    if (this.buddy) { // the running mate keeps a few steps ahead, copies your stride, and sees off whatever he reaches
      const bd = this.buddy, ahead = this.me.x + (this.me.flipX ? -26 : 26), moving = Math.abs(b.velocity.x) > 5;
      bd.x += (ahead - bd.x) * Math.min(1, dt * 7); bd.y += (this.me.y - bd.y) * Math.min(1, dt * 14); bd.setFlipX(this.me.flipX);
      bd.setTexture(this.buddyPre + (!b.blocked.down ? 'peterj' : moving ? 'peterw' + (Math.floor(this.time.now / 85) % 6) : 'peter0')).setAlpha(this.powerT < 1.5 && Math.floor(this.time.now / 120) % 2 ? 0.4 : 1);
      for (const f of this.foes) if (f.alive && Math.abs(f.o.x - bd.x) < 15 && Math.abs(f.o.y - bd.y) < 26) this.bop(f, false);
    }
    const flying = (this.power === 'J' || this.power === 'M') && (held('a') || held('up')) && !b.blocked.down;
    if (this.power === 'L' && b.velocity.y > 62) this.me.setVelocityY(62); // carbon fibre: next to no weight, so a slow fall
    if (flying) this.me.setVelocityY(this.me.y < 30 ? Math.max(b.velocity.y, 0) : Math.max(b.velocity.y - 1500 * dt, -135)); // stays under the roof
    const fx = this.power === 'M' ? this.jetFxM! : this.jetFx!; // methane burns blue
    fx.emitting = flying; fx.setPosition(this.me.x - (this.me.flipX ? -3 : 3), this.me.y + 9); this.jet?.set(flying ? 1 : 0);
    if (this.power === 'B' && !b.blocked.down && Math.random() < 0.2) this.burst(this.me.x, this.me.y + 14, 0xd9cfb4);
    g.fillStyle(0x0b0e18, 0.8).fillRoundedRect(4, 20, 96, 20, 3); g.lineStyle(0.5, 0x9fe6ff, 0.6).strokeRoundedRect(4, 20, 96, 20, 3);
    g.fillStyle(0x000000, 0.5).fillRoundedRect(23, 31.5, 72, 4, 2); const w = 72 * Math.max(0, this.powerT / this.powerMax); if (w > 1) g.fillStyle(this.powerT < 2 ? 0xff7a5c : 0x7fd0ff).fillRoundedRect(23, 31.5, Math.max(4, w), 4, 2);
    if (this.powerT <= 0) { this.power = ''; this.buddy?.destroy(); this.buddy = undefined; this.pwIcon.setVisible(false); this.pwText.setText(''); g.clear(); snd.powerEnd(); this.say('Power-up worn off'); this.jetFx!.emitting = false; this.jetFxM!.emitting = false; this.jet?.set(0); }
  }
  /** A running mate with a trait joins on their own timer, so an outfit power-up and they can be had at once: Ashlee Vance ('reporter') or Madison Malone ('host'). */
  giveMate(m: Character) {
    this.endMate(true);
    const host = m.trait === 'host', secs = host ? HOST_SECS : MATE_SECS;
    const o = img(this, this.me.x, this.me.y, m.pre + 'peter0').setDepth(5).setAlpha(0);
    this.tweens.add({ targets: o, alpha: 1, duration: 200 }); this.hf?.actor(o); this.burst(this.me.x, this.me.y, 0xffffff);
    // his notebook: a ring round each hidden thing still in the level, and an arrow at the screen edge when it is out of sight
    const marks = host ? [] : ([[this.eggObj, 'something to see'], [this.secretObj, 'a blueprint']] as [Phaser.Physics.Arcade.Image | undefined, string][]).filter(([t]) => t && t.active).map(([t, what]) => {
      const ring = this.add.circle(t!.x, t!.y, 10).setStrokeStyle(0.9, 0xfff3c4, 0.95).setDepth(2);
      this.tweens.add({ targets: ring, scale: 1.3, alpha: 0.3, duration: 650, yoyo: true, repeat: -1 });
      return { target: t!, what, ring, tag: T(this, t!.x, t!.y - 16, '✎ ' + what, '#fff3c4', 4.6, '700').setOrigin(0.5).setDepth(6).setShadow(0, 1, '#000', 2), edge: fix(T(this, 0, 0, '', '#fff3c4', 5.2, '700')).setDepth(11).setShadow(0, 1, '#000', 3) };
    });
    this.mate = { host, c: m, o, t: secs, max: secs, snap: 0, cool: 0, marks, hud: fix(this.add.graphics()).setDepth(10), icon: fix(img(this, 13, 52, 'pw_C' + m.pre)).setScale(S * 0.9).setDepth(11), label: fix(T(this, 23, 44.6, m.name.toUpperCase() + (host ? '  ·  ⏎ ROLL' : '  ·  ⏎ PHOTO'), '#fff3c4', 5.6, '700')).setDepth(11) };
    if (host) { // her camera light, thrown ahead while she films, and a lower third with the facts of the day
      this.mate.beam = img(this, o.x, o.y, 'mc_beam').setOrigin(0, 0.5).setBlendMode('ADD').setDepth(5.5).setAlpha(0);
      const bar = fix(panel(this, 6, H - 30, 196, 20, 0.88)).setDepth(10), rec = fix(T(this, 11, H - 27, '● REC', '#ff5a4a', 5, '700')).setDepth(11), tag = fix(T(this, 31, H - 27, 'MADISON MALONE · NZ HERALD', '#ffe98a', 5, '700')).setDepth(11);
      this.mate.lowerText = fix(T(this, 11, H - 19.4, '', '#ffffff', 5.6, '700')).setDepth(11);
      this.mate.lower = [bar, rec, tag, this.mate.lowerText]; for (const q of this.mate.lower as any[]) q.setVisible(false);
    }
    // a name plate, under the player's, fading like it (spec §7.0)
    const plate = [fix(panel(this, W - 104, 28, 100, 22, 0.85)).setDepth(48), fix(img(this, W - 93, 39, m.pre + 'peter_chip')).setScale(S * 0.68).setDepth(49), fix(T(this, W - 81, 31.6, m.name.toUpperCase(), '#ffffff', 6.6, '700')).setDepth(49), fix(T(this, W - 81, 40.4, m.role, '#ffe98a', m.role.length > 34 ? 4.2 : 5)).setDepth(49)];
    plate.forEach((q) => q.setAlpha(0)); this.tweens.add({ targets: plate, alpha: 1, duration: 250 }); this.tweens.add({ targets: plate, alpha: 0, delay: 4200, duration: 600, onComplete: () => plate.forEach((q) => q.destroy()) });
    snd.power(); this.say(`${m.name} joins you · Enter ${host ? 'to film' : 'for a photo'}`); this.cameras.main.flash(120, 255, 243, 196);
  }
  endMate(quiet = false) {
    const m = this.mate; if (!m) return;
    m.o.destroy(); m.hud.destroy(); m.icon.destroy(); m.label.destroy(); m.beam?.destroy(); m.lower?.forEach((q) => q.destroy()); m.marks.forEach((k) => { k.ring.destroy(); k.tag.destroy(); k.edge.destroy(); });
    this.mate = undefined; if (!quiet) { snd.powerEnd(); this.say(m.host ? `${m.c.name} goes on ahead to the room` : `${m.c.name} heads off to write it up`); }
  }
  mateStep(dt: number, b: Phaser.Physics.Arcade.Body) {
    const m = this.mate; if (!m) return;
    m.t -= dt; m.cool = Math.max(0, m.cool - dt); m.snap = Math.max(0, m.snap - dt);
    const ahead = this.me.x + (this.me.flipX ? -26 : 26), moving = Math.abs(b.velocity.x) > 5;
    m.o.x += (ahead - m.o.x) * Math.min(1, dt * 7); m.o.y += (this.me.y - m.o.y) * Math.min(1, dt * 14); m.o.setFlipX(this.me.flipX);
    m.o.setTexture(m.c.pre + (m.snap > 0 && (!m.host || b.blocked.down) ? 'peterf' : !b.blocked.down ? 'peterj' : moving ? 'peterw' + (Math.floor(this.time.now / 85) % 6) : 'peter0')).setAlpha(m.t < 1.5 && Math.floor(this.time.now / 120) % 2 ? 0.4 : 1);
    if (just('b') && m.cool <= 0) { if (m.host) this.film(); else this.photo(); }
    if (m.host) this.rolling(m);
    const v = this.cameras.main.worldView;
    m.marks = m.marks.filter((k) => { if (k.target.active) return true; k.ring.destroy(); k.tag.destroy(); k.edge.destroy(); return false; });
    const stack: Record<number, number> = { [-1]: 0, 1: 0 }; // two arrows on the same edge sit one above the other
    for (const k of m.marks) {
      const off = k.target.x < v.x + 4 ? -1 : k.target.x > v.right - 4 ? 1 : 0;
      k.edge.setText(off < 0 ? `◀ ✎ ${k.what}` : off > 0 ? `✎ ${k.what} ▶` : '').setOrigin(off < 0 ? 0 : 1, 0.5).setPosition(HX + (off < 0 ? 5 : W - 5), HY + Phaser.Math.Clamp(k.target.y - v.y, 72, H - 34) + (off ? stack[off]++ * 9 : 0));
    }
    const g = m.hud; g.clear(); g.fillStyle(0x0b0e18, 0.8).fillRoundedRect(4, 42, 96, 20, 3); g.lineStyle(0.5, 0xfff3c4, 0.6).strokeRoundedRect(4, 42, 96, 20, 3);
    g.fillStyle(0x000000, 0.5).fillRoundedRect(23, 53.5, 72, 4, 2); const w = 72 * Math.max(0, m.t / m.max); if (w > 1) g.fillStyle(m.t < 2 ? 0xff7a5c : 0xfff3c4).fillRoundedRect(23, 53.5, Math.max(4, w), 4, 2);
    m.label.setColor(m.cool > 0 ? '#9aa3b5' : '#fff3c4');
    if (m.t <= 0) this.endMate();
  }
  /** Enter: Ashlee Vance takes a photo, and the flash stops every troublemaker in view for a moment. */
  photo() {
    const m = this.mate!; m.cool = FLASH_COOL; m.snap = 0.35; snd.shutter(); this.cameras.main.flash(110, 255, 255, 240);
    const v = this.cameras.main.worldView, seen = (x: number) => x > v.x - 8 && x < v.right + 8; let n = 0;
    for (const f of this.foes) if (f.alive && seen(f.o.x)) { f.frozen = FLASH_SECS; n++; }
    for (const d of this.droppers) if (seen(d.x)) { d.hold = FLASH_SECS; n++; }
    this.burst(m.o.x + (m.o.flipX ? -6 : 6), m.o.y - 8, 0xffffff); this.say(n ? 'Flash! Caught on camera' : 'Flash!');
  }
  /** Enter: Madison Malone rolls her camera, with its light on, and puts a fact of the day in the lower third. */
  film() {
    const m = this.mate!; m.cool = ROLL_COOL + ROLL_SECS; m.snap = ROLL_SECS; snd.click();
    m.lowerText!.setText(LOWER[this.lowerI++ % LOWER.length]); this.say('Camera rolling');
  }
  /** While the camera rolls: troublemakers in front of the lens get out of the shot (a ruru flies off for good); the lower third shows. */
  rolling(m: Reporter) {
    const on = m.snap > 0, dir = m.o.flipX ? -1 : 1;
    m.beam!.setPosition(m.o.x + dir * 4, m.o.y - 7.5).setOrigin(dir > 0 ? 0 : 1, 0.5).setFlipX(dir < 0).setAlpha(on ? 0.75 + Math.sin(this.time.now / 60) * 0.08 : 0);
    for (const q of m.lower || []) (q as any).setVisible(on);
    if (!on) return;
    for (const f of this.foes) {
      if (!f.alive) continue;
      const k = (f.o.x - m.o.x) * dir; if (k < -6 || k > ROLL_REACH || Math.abs(f.o.y - m.o.y) > 44) continue;
      if (f.kind === 'ruru') this.bop(f, false); // a night bird, in a camera light: off into the dark
      else { f.dir = dir; f.shoo = 0.9; }
    }
  }
  /** Access doors: on their cycle, or at once for a running mate with access; never shut on you. */
  doorStep(dt: number) {
    const m = this.mate?.host ? this.mate : undefined;
    for (const d of this.doors) {
      d.t += dt; d.hold = Math.max(0, d.hold - dt);
      if (m && (Math.abs(m.o.x - d.x) < DOOR[2] || Math.abs(this.me.x - d.x) < DOOR[2])) { d.hold = 0.9; if (!d.told) { d.told = true; this.say(`${m.c.name}’s access: door open`); } }
      const cyc = d.t % (DOOR[0] + DOOR[1]), inside = Math.abs(this.me.x - d.x) < 10;
      const open = d.hold > 0 || cyc > DOOR[0] || (d.open && inside);
      if (open === d.open) continue;
      d.open = open; (d.zone.body as Phaser.Physics.Arcade.StaticBody).enable = !open;
      this.tweens.killTweensOf(d.glass); this.tweens.add({ targets: d.glass, y: d.gy - 1 - (open ? 100 : 0), duration: 220, ease: 'Quad.easeOut' });
      d.lamp.setFillStyle(open ? 0x7cf08a : 0xff3a2a); if (Math.abs(d.x - this.me.x) < 140) snd.door(open);
    }
  }
  /** The set piece: Electron lifts off on the big screen over the console, and (an hour later, run together here) the five satellites are out. */
  liftoff() {
    const sc = this.screen!, r = sc.rocket; snd.liftoff();
    const fl = this.add.particles(0, 0, 'puff', { follow: r, followOffset: { x: 0, y: 1 }, speedY: { min: 20, max: 50 }, speedX: { min: -6, max: 6 }, lifespan: 360, scale: { start: S * 0.32, end: S * 0.05 }, color: [0xffffff, 0xffd27a, 0xff6b2c], alpha: { start: 1, end: 0 }, blendMode: 'ADD', frequency: 16 }).setDepth(1.84);
    this.tweens.add({ targets: r, y: r.y - 30, duration: 2300, ease: 'Quad.easeIn' }); this.tweens.add({ targets: r, alpha: 0, delay: 1700, duration: 600, onComplete: () => fl.stop() });
    const tag = (t: string, dy: number, col: string, at: number) => { const o = T(this, sc.x, sc.y + dy, t, col, 4.6, '700').setOrigin(0.5).setDepth(1.9).setAlpha(0).setShadow(0, 1, '#000', 3); this.tweens.add({ targets: o, alpha: 1, delay: at, duration: 200 }); return o; };
    tag('LIFT-OFF · 06:13 NZST', -11, '#ffe98a', 600);
    tag('ABOUT AN HOUR LATER', 2, '#bfe9ff', 2800); tag('KINÉIS: 5 OF 5 DEPLOYED', 9, '#7cf08a', 2800);
    for (let i = 0; i < 5; i++) { const d = this.add.circle(sc.x - 16 + i * 8, sc.y + 17, 1.4, 0x9fd6f5).setDepth(1.9).setAlpha(0); this.tweens.add({ targets: d, alpha: 1, delay: 3000, duration: 250 }); }
    this.time.delayedCall(2800, () => snd.pickup());
  }
  /** Enemies. Jumping on one from above sees it off; touching it any other way costs a retry from the last safe spot. */
  spawn(kind: string, a: number, b: number, gy: number) {
    const x0 = a * TS + 8, x1 = b * TS + 8;
    if (DROP.has(kind)) { const arm = img(this, x0, 19, THEMES[this.p.theme].drop[0]).setOrigin(0.5, 0).setDepth(1); this.deco.push(arm); this.hf?.flare(arm); this.droppers.push({ x: x0 + 1, t: Math.random(), gy, live: [] }); return; }
    const o = this.physics.add.image(x0, 0, kind === 'drawerbot' ? 'drawerbot0' : FLY.has(kind) ? kind + '0' : kind).setScale(S).setDepth(4);
    const body = o.body as Phaser.Physics.Arcade.Body; body.setAllowGravity(false); body.setSize(o.width * 0.76, o.height * 0.8);
    const baseY = FLY.has(kind) ? gy - 49 : gy - o.displayHeight / 2; // gulls skim just over your head: only a jump brings you into them
    o.y = baseY;
    const foe: Foe = { o, kind, x0, x1, dir: 1, speed: SPEED[kind], alive: true, t: Math.random() * 3, baseY };
    if (kind === 'redtape') foe.extra = img(this, x0, gy - 3, 'tapetail').setDepth(3);
    if (kind === 'scooter') foe.extra = img(this, x0, baseY, 'puff').setScale(S * 0.5, S * 0.3).setTint(0xcfe6ff).setBlendMode('ADD').setDepth(3);
    this.foes.push(foe); this.hf?.actor(o, false, !ROLL.has(kind) && !FLY.has(kind));
    this.physics.add.overlap(this.me, o, () => this.touch(foe));
  }
  touch(f: Foe) {
    if (!f.alive || this.done) return;
    const b = this.me.body as Phaser.Physics.Arcade.Body;
    const stomp = b.velocity.y > 50 && b.bottom < f.o.y + 3;
    if (stomp || this.tough()) this.bop(f, stomp); // landed on it, or wearing protection
    else if (this.inv <= 0) { if (f.kind === 'gull') snd.squawk(); this.respawn(HURT[f.kind]); }
  }
  bop(f: Foe, bounce: boolean) {
    f.alive = false; this.bopped++; if (bounce) this.me.setVelocityY(-215); snd.stomp(); this.burst(f.o.x, f.o.y, 0xffffff); this.say(BOP[f.kind]); f.extra?.destroy();
    this.tweens.add({ targets: f.o, scaleY: S * 0.25, y: f.o.y + f.o.displayHeight * 0.35, alpha: 0, duration: 280, onComplete: () => f.o.destroy() });
  }
  foeStep(dt: number) {
    for (const f of this.foes) {
      if (!f.alive) continue;
      if (f.frozen && f.frozen > 0) { // caught in a camera flash: stock still for a moment
        f.frozen -= dt; f.vx = 0;
        if (f.frozen > 0) f.o.setTint(Math.floor(f.frozen * 6) % 2 ? 0xffffff : 0xbfe3ff); else f.o.clearTint();
        continue;
      }
      f.t += dt;
      let sp = f.speed;
      if (CHARGE[f.kind]) { // lowers its head and charges when you are in front of it
        const dx = this.me.x - f.o.x, charge = Math.abs(dx) < 72 && Math.sign(dx) === f.dir && Math.abs(this.me.y - f.o.y) < 30;
        if (charge) { sp = CHARGE[f.kind]; if (!f.charging) snd.snort(); } f.charging = charge;
      }
      const shoo = !!f.shoo && f.shoo > 0; if (shoo) { f.shoo! -= dt; sp *= 2.6; } // out of the shot: hurry to the far end and wait there
      f.o.x += f.dir * sp * dt; f.vx = f.dir * sp;
      if (f.o.x > f.x1) { f.o.x = f.x1; if (!shoo) f.dir = -1; } else if (f.o.x < f.x0) { f.o.x = f.x0; if (!shoo) f.dir = 1; }
      f.o.setFlipX(f.dir < 0);
      const near = Math.abs(f.o.x - this.me.x) < 130, beat = (k: number) => Math.floor(f.t * k) !== Math.floor((f.t - dt) * k);
      if (f.kind === 'alarm') { f.o.setTexture(Math.floor(f.t * 14) % 2 ? 'alarm1' : 'alarm'); f.o.y = f.baseY + Math.sin(f.t * 50) * 0.4; if (near && beat(0.6)) snd.ring(); }
      else if (f.kind === 'merch') { f.o.setTexture(Math.floor(f.t * 2.4) % 2 ? 'merch1' : 'merch'); f.o.y = f.baseY - Math.abs(Math.sin(f.t * 4.8)) * 2.4; }
      else if (f.kind === 'ruru' && near && beat(0.35)) snd.hoot();
      if (FLY.has(f.kind)) { f.o.y = f.baseY + Math.sin(f.t * 2.4) * 18; f.o.setTexture(f.kind + (Math.floor(f.t * 7) % 2)); }
      else if (f.kind === 'drawerbot') { f.o.setTexture('drawerbot' + (Math.floor(f.t * 2.6) % 2)); f.o.y = f.baseY - Math.abs(Math.sin(f.t * 5.2)) * 2; }
      else if (ROLL.has(f.kind)) { f.o.rotation += (f.dir * sp * dt) / 6.6; f.extra?.setPosition(f.o.x - f.dir * 14, f.baseY + 5).setFlipX(f.dir < 0); }
      else if (f.kind === 'sander') f.o.y = f.baseY + Math.sin(f.t * 60) * 0.35;
      else if (f.kind === 'scooter') { f.o.y = f.baseY + Math.sin(f.t * 30) * 0.3; f.extra!.setPosition(f.o.x - f.dir * 18, f.baseY + 0.5).setAlpha(0.6 + Math.random() * 0.4); }
      else if (f.kind === 'bear') f.o.y = f.baseY - Math.abs(Math.sin(f.t * 6)) * 1.2;
      else if (f.kind === 'ram') f.o.y = f.baseY - (f.charging ? Math.abs(Math.sin(f.t * 14)) * 1.5 : 0);
    }
    let roar = 0;
    for (const f of this.fires) { // hot-fire cycle: flame, quiet, warning lights
      f.t += dt; const ph = f.t % FIRE[2], on = ph < FIRE[0], warn = ph > FIRE[1];
      if (on && !f.on && Math.abs(f.x - this.me.x) < 150) snd.ignition();
      f.on = on; f.fx.emitting = on; f.lamp.setFillStyle(on ? 0xff5a3c : warn ? (Math.floor(f.t * 8) % 2 ? 0xffe98a : 0x5b4410) : 0x7cc56b);
      if (warn && Math.abs(f.x - this.me.x) < 110 && Math.floor(ph * 5) !== Math.floor((ph - dt) * 5)) snd.tick();
      if (on) { roar = Math.max(roar, 1 - Math.abs(f.x - this.me.x) / 170); if (Math.abs(f.x - this.me.x) < 11 && this.me.y > 60 && this.inv <= 0 && !this.done && !this.tough()) this.respawn('Caught in the hot fire!'); }
    }
    this.roar?.set(Math.max(0, roar), 0.6);
    if (this.hf) this.fires.forEach((f, i) => this.hf!.set({ ['fire' + i]: f.on ? 1 : 0 }));
    for (const d of this.droppers) { // welding arms shed a spark every second and a half
      if (d.hold && d.hold > 0) d.hold -= dt; else d.t += dt; // a flash holds the trimming head for a moment
      if (d.t > 1.5) {
        d.t = 0;
        const drop = THEMES[this.p.theme].drop;
        const s = this.physics.add.image(d.x, 50, drop[1]).setScale(S).setDepth(4).setBlendMode(drop[1] === 'spark' ? 'ADD' : 'NORMAL'); d.live.push(s); if (drop[1] !== 'spark') this.hf?.glow(s, drop[1] === 'icicle' ? 0xbfe6ff : 0xff5a3c, 1.8, drop[1] === 'icicle' ? 0.5 : 0.8);
        if (Math.abs(d.x - this.me.x) < 130) snd.sizzle();
        this.physics.add.overlap(this.me, s, () => { if (this.inv <= 0 && !this.done && !this.tough()) this.respawn(drop[2]); });
      }
      d.live = d.live.filter((s) => { if (s.y < d.gy - 3) return true; this.burst(s.x, d.gy - 2, 0xffb347); s.destroy(); return false; });
    }
  }
  respawn(why: string) {
    if (this.done) return;
    this.inv = 1.6; this.hits.push(why + '@' + Math.round(this.me.x));
    this.falls++; if (why === 'Splash!') snd.splash(); else snd.hurt(); this.say(why);
    this.me.setPosition(this.safe.x, this.safe.y - 4).setVelocity(0, 0); this.cameras.main.flash(150, 255, 255, 255);
  }
  update(_t: number, dms: number) {
    if (this.done) return;
    this.t0 += dms / 1000;
    const b = this.me.body as Phaser.Physics.Arcade.Body;
    this.stun = Math.max(0, this.stun - dms / 1000);
    this.inv = Math.max(0, this.inv - dms / 1000); this.me.setAlpha(this.inv > 0 && Math.floor(this.time.now / 80) % 2 ? 0.35 : 1);
    this.foeStep(Math.min(0.05, dms / 1000));
    this.doorStep(Math.min(0.05, dms / 1000));
    if (this.meltT > 0) { // carrying something that melts: reach the goal before it goes soft
      const was = Math.ceil(this.meltT); this.meltT = Math.max(0, this.meltT - dms / 1000);
      if (this.meltT === 0) { this.melted = true; this.say(this.p.melt.say); snd.deny(); this.refresh(); if (this.pav) this.sag(this.pav); } else if (Math.ceil(this.meltT) !== was) this.refresh();
      this.hud.setColor(this.meltT > 0 && this.meltT < 4 ? '#ff9a6a' : '#ffffff');
    }
    if (this.clock) { // T− counts down to the three-star time; after it, T+
      const left = THEMES[this.p.theme].count! - this.t0, a = Math.abs(left), mm = Math.floor(a / 60), ss = Math.floor(a % 60);
      this.clock.setText(`${left >= 0 ? 'T−' : 'T+'}${mm}:${String(ss).padStart(2, '0')}  ·  06:13 NZST`).setColor(left < 0 ? '#9aa3b5' : left < 10 ? (Math.floor(this.t0 * 4) % 2 ? '#ff6a50' : '#ffe98a') : '#7cf08a');
    }
    for (const q of this.belts) q.o.tilePositionX -= q.dir * BELT * D * Math.min(0.05, dms / 1000) * (q.dir < 0 ? -1 : 1);
    if (this.stun <= 0) {
      const bot = AUTO ? this.bot() : undefined;
      const dir = bot ? bot.dir : (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
      const look = this.pre + (this.power === 'C' || (this.powerT < 1.5 && Math.floor(this.time.now / 120) % 2) ? '' : this.power); // flickers back as it runs out
      const belt = b.blocked.down ? this.beltAt(this.me.x, b.bottom) : 0;
      this.me.setVelocityX(bot && !dir ? 0 : dir * 95 * (this.power === 'B' && !bot ? 1.45 : 1) + belt); // the bot feathers against a belt to hold still
      if (dir) this.me.setFlipX(dir < 0);
      if ((bot ? bot.jump : just('a') || just('up')) && b.blocked.down) { this.me.setVelocityY(this.power === 'L' ? -318 : -245); snd.jump(); this.dbl = false; }
      else if ((this.power === 'B' || this.power === 'U') && !b.blocked.down && !this.dbl && (just('a') || just('up'))) { this.dbl = true; this.me.setVelocityY(-232); snd.jump(); this.burst(this.me.x, this.me.y + 12, this.power === 'U' ? 0x9fd6f5 : 0xffffff); }
      if (!bot && !held('a') && !held('up') && b.velocity.y < -90) this.me.setVelocityY(-90); // variable jump height
      this.powerStep(Math.min(0.05, dms / 1000), b);
      this.mateStep(Math.min(0.05, dms / 1000), b);
      if (!b.blocked.down) this.me.anims.stop(), this.me.setTexture(look + 'peterj');
      else if (dir) this.me.anims.play(look + 'walk', true);
      else this.me.anims.stop(), this.me.setTexture(look + 'peter0');
    }
    if (b.blocked.down && (b.velocity.x === 0 || Math.floor(this.me.x) % 24 === 0)) {
      // remember the last solid footing well away from pit edges
      const tx = Math.floor(this.me.x / TS);
      const span = (this.p.ground as number[][]).find(([a, bb]) => tx >= a + 1 && tx <= bb - 1);
      if (span && !(this.p.hazards as number[]).some((h) => Math.abs(h - tx) < 2)) this.safe = { x: this.me.x, y: this.me.y };
    }
    if (b.blocked.down && !this.wasDown) snd.land();
    this.wasDown = b.blocked.down;
    if (this.p.theme === 'workshop' && this.amb) { // steam hisses louder as you get close to a vent
      const near = Math.min(...(this.p.hazards as number[]).map((h) => Math.abs(h * TS + 8 - this.me.x)));
      this.amb.set(Math.max(0, 1 - near / 56) ** 2);
    }
    if (this.me.y > H + 30) this.respawn(THEMES[this.p.theme].pit);
  }
}
