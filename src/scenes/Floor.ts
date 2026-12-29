import Phaser from 'phaser';
import { W, H, T, TOUCH_SCREEN, cam, just, held, finish, xgOn, save } from '../core';
import { snd, music, stopLoops, loop, Loop } from '../audio';
import { S } from '../art';
import type { LevelDef } from '../content';
import { hifi, HiFi } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { runSliced } from '../slice';
import { FloorModel, FloorSpec, Stop } from '../floor/model';
import { AUCKLAND } from '../floor/spec';
import { actors, headAt, kind, showOf, Show, tugAt } from '../floor/actors';
import { ANDON, ANDON_Y, BOARD, HALL, icon } from '../floor/set';
import { at, near } from '../floor/view';
import { background, bgKey, sprite } from '../floor/sprites';
import { Floor3D } from './floor3d';
import { LoadCard } from './loadCard';
import { AMBER, DIM, GREEN, RED, WHITE, keyWords, mark, star, showJob, jobDetails, Job } from './guide';

const AUTO = new URLSearchParams(location.search).has('auto');
/** The floors this mechanic can be played on. A second one is a new entry here (its lanes and stations) and its own set of solids. */
const THEMES: Record<string, FloorSpec> = { auckland: AUCKLAND };
const COL: Record<string, [number, string]> = { wants: [0xffb340, '#ffcf6b'], working: [0x4aa8ff, '#8cc8ff'], ready: [0x46e07a, '#7fe08a'], full: [0xff5a3c, '#ff8a70'], idle: [0x5a6678, '#7d8aa0'] };
/** Where each station's tag hangs (metres; units added after). */
const TAG: Record<string, [number, number, number, number]> = { carbon: [-21.2, 1.5, -8.4, -5], fittings: [-16.7, 1.5, -8.4, -5], harness: [-12.4, 1.5, -8.4, -5], laminate: [-5.3, 2.9, -14.2, 6], rosie: [6.1, 3.2, -13.5, 0], mech: [15.7, 2.9, -14.2, 1], dock: [-18, 1.4, 10.2, 5], kick: [11.4, 1.0, 10.4, 1], line: [-2.2, 0, 9.2, 0] };
const SHORT: Record<string, string> = { roll: 'carbon', fittings: 'valves', harness: 'harness', engines: 'engines' };
/** The actors that throw no shadow of their own on the floor. */
const bare = (k: string) => /^(door|front|board|sling|head|stagein|kick)/.test(k);
const REPLAY = 9, ROLL = 8.5;
type Ico = Phaser.GameObjects.Image; type Txt = Phaser.GameObjects.Text;

/** A station's name in a sentence. */
const place = (n: string) => (n === 'THE LINE' ? 'the line' : n === 'ROSIE' || n === 'MECHANICAL' ? n : 'the ' + n);
/**
 * Feed the Line: one shift on the Auckland factory floor. The rules are src/floor/model.ts; the picture is the same solids in
 * every tier (src/floor/set.ts): sprites over a drawn hall in SD and HD, traced by the graphics card in XG (floor3d.ts).
 */
export class FloorScene extends Phaser.Scene {
  def!: LevelDef; m!: FloorModel; sp!: FloorSpec; hd = false; x3?: Floor3D; hf?: HiFi; run = 0; live = false; t = 0;
  phase: 'shift' | 'replay' | 'roll' | 'over' = 'shift'; pt = 0; idle = 0; coach = false; egg = false; jobDue = false; after = 0; begun = false; dimK = 1; sinceHand = 0; zoom: [number, number, number] = [0.5, 0.5, 1]; msg = ''; msgT = -9; msgCol = WHITE; denyT = -9;
  g!: Phaser.GameObjects.Graphics; fg!: Phaser.GameObjects.Graphics; sun!: Phaser.GameObjects.Graphics; hall?: Ico; pics: Ico[] = []; glows: Ico[] = []; icons: Ico[] = []; words: Txt[] = []; nw = 0; ni = 0; motor?: Loop;
  constructor() { super('Floor'); }
  init(d: { def: LevelDef }) {
    this.def = d.def; const p = d.def.params || {}; this.sp = { ...(THEMES[p.theme] || AUCKLAND), ...(p.floor || {}) }; this.m = new FloorModel(this.sp);
    Object.assign(this, { x3: undefined, hf: undefined, live: false, t: 0, phase: 'shift', pt: 0, idle: 0, egg: false, after: 0, begun: false, dimK: 1, sinceHand: 0, zoom: [0.5, 0.5, 1], msg: '', msgT: -9, denyT: -9, pics: [], glows: [], icons: [], words: [], jobDue: !AUTO, motor: undefined });
    this.coach = !AUTO && !save.done[d.def.id];
  }
  job(): Job {
    const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    return { kicker: 'FEED THE LINE · ONE SHIFT', job: 'Build one Electron before the shift ends.', how: keyWords('Arrows drive the tug. Space picks up, and sets down. Bring each station what its tag asks for.'), then: 'Take what each station makes to the line in the middle. The strip along the bottom shows which parts it takes now.',
      small: `Two stars: done before the shift ends (${mm(this.sp.shift)}). Three stars: done by ${mm(this.sp.three)}, which takes two or more stations working at once. There is no way to fail: a late rocket still rolls out, for one star. The line takes any of the next ${this.sp.ahead} parts of the build. Stage one is slow to move, and too long for the corners: it stays in the back aisle.` };
  }
  help(): { title: string; rows: [string, string][]; note?: string; html?: string } {
    return { title: 'Feed the Line', rows: [['← ↑ ↓ →', 'Drive the tug along the red lanes.'], ['Space', 'Pick up what is ready. Set down what is wanted. Put a thing back where it came from.']], note: 'Tags: WANTS (bring it this), WORKING (leave it to it), READY (collect it), FULL (collect it, more is waiting). The dotted line shows a good next stop when you stand still.', html: jobDetails(this.job()) } as any;
  }
  create() {
    cam(this).setBackgroundColor('#20242b'); stopLoops(); const xg = xgOn() && can3d(), run = ++this.run, stale = () => run !== this.run || gone; let gone = false; this.events.once('shutdown', () => { gone = true; });   // (not when it is only paused, by the way out or the graphics button: it goes on loading)
    const card = new LoadCard(this, this.def, {
      job: 'Build one Electron before the shift ends. Bring each station what it asks for.', credit: 'The floor plan, the tug and every time on the clock are the game’s own.',
      tips: ['Start the slow jobs first: both stages begin as carbon rolls for the laminate room.', 'While the slow jobs work, make the short runs: valves, engines, the harness.', 'The line takes the next three parts of the build, in any order. The strip along the bottom shows them.', 'A stack light by a station turns green when there is something to collect.', 'The laminate room can take a second carbon roll while it works on the first.', 'A part that has nothing to bolt onto yet waits beside the line. Bring it early.'],
      stages: [['Opening the hall', 0.3], ['Switching on the lamps', 0.92], ['Starting the shift', 1]], key: [],
    });
    this.time.delayedCall(60, async () => {
      let x3: Floor3D | undefined;
      try {
        const plan = await runSliced(background(this, false, this.sp.lanes)); if (stale()) return;
        card.map(plan, this.sp.stops.map((s) => { const [x, y] = at(s.at[0], 0, s.at[1]); return { u: x / W, v: y / H, draw: (g: Phaser.GameObjects.Graphics, a: number, b: number, pop: number) => g.fillStyle(s.kind === 'line' ? 0xffcf6b : 0xffffff, 1).fillCircle(a, b, 1.3 * pop) }; }));
        card.stage(1); await card.shown(); if (stale()) return;
        if (xg) try { x3 = new Floor3D(this, this.sp); await runSliced(x3.first(stale)); } catch (e) { console.error(e); x3?.drop(); x3 = undefined; }
        if (stale()) { x3?.drop(); return; } const hd = !x3 && !!this.sys.game.renderer && this.wantsHd();
        if (hd) await runSliced(background(this, true, this.sp.lanes)); if (stale()) return;
        if (!x3) await runSliced(this.warm(hd)); if (stale()) return;
        this.hd = hd; card.stage(2); await card.shown(); if (stale()) { x3?.drop(); return; }
      } catch (e) { console.error(e); if (stale()) return; }
      this.setup(x3); card.done();
    });
  }
  private wantsHd() { const h = hifi(this, LOOKS.floor, { LW: W }); this.hf = h; return !!h; }
  /** The pictures the shift will need, made behind the loading card. */
  private *warm(hd: boolean): Generator<number, void> {
    const seen = new Set<string>(), S0 = showOf(this.m), base = { ...S0, moving: true };
    const shows: Show[] = Array.from({ length: 16 }, (_, i) => ({ ...base, h: (i / 16) * Math.PI * 2, t: i * 0.21, carry: ['roll', 'fittings', 'harness', 'nonopus', 'engines', 'kick', ''][i % 7], tour: 0.5, fitted: base.fitted.map((_, k) => k < i), wait: base.wait.map((_, k) => (k ? k % 4 : -1)) }));
    for (const n of [0, 1]) for (const c of ['tube', 'stage']) for (let i = 0; i < (n ? 16 : 1); i++) shows.push({ ...base, carry: c, n, h: (i / 16) * Math.PI * 2 });
    for (const n of [0, 1]) for (const k of [0, 0.3, 0.9]) shows.push({ ...base, x: k ? 0 : 999, t: k * 9, st: Object.fromEntries(Object.entries(base.st).map(([id, v]) => [id, { ...v, n, o: n, out: k ? 1 : 0, in: 1, left: k * v.time }])) });
    for (const c of ['roll', 'fittings', 'harness', 'nonopus', 'engines', 'kick']) for (let i = 0; i < 8; i++) shows.push({ ...base, carry: c, h: (i / 8) * Math.PI * 2 });
    for (let i = 0; i <= 14; i++) shows.push({ ...base, x: 999, door: i / 14 });
    for (const s of shows) for (const a of actors(s, this.sp, false)) { if (seen.has(a.key) ) continue; seen.add(a.key); sprite(this, a.key, a.make, hd, bare(a.key)); yield seen.size; }
    for (const [it, n] of [['roll', 0], ['fittings', 0], ['harness', 0], ['tube', 0], ['tube', 1], ['stage', 0], ['stage', 1], ['nonopus', 0], ['engines', 0], ['kick', 0]] as [string, number][]) { sprite(this, 'icon_' + it + n, () => icon(it, n), hd, true); yield seen.size; }
  }
  setup(x3?: Floor3D) {
    this.x3 = x3; const world: Phaser.GameObjects.GameObject[] = [], add = <G extends Phaser.GameObjects.GameObject>(o: G) => { world.push(o); return o; };
    if (!x3) {
      this.hall = add(this.add.image(0, 0, bgKey(this.hd)).setOrigin(0).setScale(S));
      this.sun = add(this.add.graphics().setDepth(2)); if (this.hd) this.sun.setBlendMode('ADD');
      for (let i = 0; i < 44; i++) this.pics.push(add(this.add.image(0, 0, bgKey(false)).setOrigin(0).setScale(S).setVisible(false)));
      for (let i = 0; i < 12; i++) this.glows.push(add(this.add.image(0, 0, 'puff').setBlendMode('ADD').setDepth(1).setVisible(false)));
    }
    this.g = this.add.graphics().setDepth(400);
    for (let i = 0; i < 30; i++) this.icons.push(this.add.image(0, 0, 'puff').setDepth(405).setVisible(false));
    this.fg = this.add.graphics().setDepth(406);
    for (let i = 0; i < 90; i++) this.words.push(T(this, 0, 0, '', WHITE, 4.6, '700').setDepth(410).setVisible(false));
    if (this.hf) { this.hf.tag({ hall: world[0] as any }); this.hf.ready({ hud: [this.g, this.fg, ...this.icons, ...this.words], lateHud: true }); }
    x3?.ready();
    this.motor = loop('hum'); this.motor.set(0, 0); music.play('factory', 1); this.live = true;
    this.say('The stands are empty. One Electron, please.', WHITE, 4); (window as any).__floor = this;
    if (x3) (window as any).__x3 = x3;
  }
  say(s: string, col = WHITE, dur = 3.2) { this.msg = s; this.msgCol = col; this.msgT = this.t + dur; }

  // ------------------------------------------------------------------ the shift
  update(_t: number, dms: number) {
    if (!this.live) return; const dt = Math.min(dms / 1000, 0.05); this.t += dt; const m = this.m;
    if (this.jobDue && this.t > 2.8) { this.jobDue = false; return void showJob(this, this.job()); }
    if (this.phase === 'shift') {
      const a = !AUTO && just('a'), i = AUTO ? m.bot() : { x: (held('right') ? 1 : 0) - (held('left') ? 1 : 0), z: (held('down') ? 1 : 0) - (held('up') ? 1 : 0), a };
      if (i.a && !AUTO && !m.near() && Math.hypot(m.x - BOARD[0], m.z - BOARD[1]) < 1.6) { i.a = false; if (!this.egg) { this.egg = true; snd.egg(); this.say('The visual management board: every vehicle in the building, on one board.', AMBER, 6); } }
      this.idle = i.x || i.z || i.a ? 0 : this.idle + dt; this.sinceHand += dt; if (this.t > 2.8) m.step(dt, i); this.events_();
      const busy = this.sp.stops.filter((s) => m.st[s.id].left > 0).length; music.intensity(Math.min(3, 1 + busy + (m.t > this.sp.three ? 1 : 0)));
      this.motor?.set(0.1 + 0.35 * (m.v / this.sp.speed), 0.2 + 0.5 * (m.v / this.sp.speed));
      if (m.done) { this.after = 0; this.phase = 'replay'; this.pt = -2; this.motor?.set(0, 0); this.say('That is the last part. She’s ready to roll out.', GREEN, 4); snd.power(); }
    } else if (this.phase !== 'over') {
      const was = this.pt; this.pt += dt; this.after += dt; if (!AUTO && just('a') && this.pt > 0.3) this.pt = this.phase === 'replay' ? REPLAY : ROLL;
      if (this.phase === 'replay' && this.pt >= REPLAY) { this.phase = 'roll'; this.pt = 0; snd.rattle(); snd.whoosh(); music.intensity(3); }
      else if (this.phase === 'roll') { if (was < 1.9 && this.pt >= 1.9) snd.far(); if (this.pt >= ROLL) this.end(); }
    }
    this.draw();
  }
  private events_() {
    const evs = this.m.ev.splice(0), fits = evs.filter((e) => e.k === 'fit'); let nf = 0;
    for (const e of evs) {
      if (e.k === 'pick' || e.k === 'drop' || e.k === 'fit' || e.k === 'wait') this.sinceHand = 0;
      const long = e.item && this.sp.items[e.item].long, it = e.item ? this.name(e.item, long ? (e.k === 'ready' ? this.m.st[e.id].made - 1 : e.k === 'fit' ? (this.m.fitted[this.sp.build.lastIndexOf(e.item)] ? 1 : 0) : this.m.cn) : 0) : '', st = this.sp.stops.find((s) => s.id === e.id);
      if (e.k === 'pick') { snd.pickup(); if (this.m.long()) this.say('Stage one: slow, and too long for the corners. Follow the aisle to the long marked bay.', WHITE, 5); else if (this.m.tows()) this.say('Stage two is short: it can take the corners.', WHITE, 3); }
      else if (e.k === 'drop') { snd.thud(); const n = st!.count || 1, q = this.m.st[st!.id]; if (n > 1 && q.in < n) this.say(`${st!.name} has ${q.in} of ${n}. It starts when it has ${n === 2 ? 'both' : 'them all'}.`, AMBER, 3.4); }
      else if (e.k === 'wait') { snd.thud(); this.say(`The ${it} ${/s$/.test(it) && it !== 'nonopus' ? 'wait' : 'waits'} beside the line until there is something to bolt onto.`, WHITE, 3); } else if (e.k === 'back') { snd.land(); this.say(`Put ${long ? it : 'the ' + it} back.`, DIM, 2); }
      else if (e.k === 'start') { this.begun = true; snd.door(true); if (this.coach) { this.coach = false; this.say(`${st!.name} needs ${Math.round(st!.time!)} seconds. What else can you start meanwhile?`, AMBER, 7); } }
      else if (e.k === 'ready') { snd.steady(); const go = !!this.m.stopFor(e.item!); this.say(`${st!.name}: ${long ? it : 'the ' + it} is ready${go ? ' to collect' : ', but the line has no use for it yet'}.`, go ? GREEN : WHITE, 3.4); }
      else if (e.k === 'fit') { const n = this.m.fitted.filter(Boolean).length, j = nf++, total = this.sp.build.length, big = this.sp.items[e.item!].long; this.time.delayedCall((j ? 2.4 : big ? 2.3 : 1.2) * 1000 + j * 350, () => { if (!this.live) return; snd.clank(); snd.chime(n - fits.length + j + 1); }); if (!j) this.say(fits.length > 1 ? `Fitted: ${it}, and ${fits.length - 1} more that waited for it. ${n} of ${total}.` : `Fitted: ${it}. ${n} of ${total}.`, GREEN, 3.6); }
      else if (e.k === 'tour') { snd.steady(); this.say('Visitors coming across the aisle. Give them a moment, or go round.', AMBER, 5); }
      else if (e.k === 'deny') { snd.deny(); this.denyT = this.t; this.say(this.why(st, e.item), RED, 3.2); }
    }
  }
  /** What a thing is called: a stage says which it is, and how far along. */
  private name(item: string, n = 0) { return this.sp.items[item].long ? `stage ${n ? 'two' : 'one'}, ${item === 'tube' ? 'cured' : 'trimmed'}` : this.sp.items[item].name; }
  /** Why nothing happened, in words. */
  private why(s: Stop | undefined, item?: string) {
    if (!s) return 'Nothing to pick up or set down here. Stop beside a station.'; const nm = item ? this.name(item, this.m.cn) : '', the = (w: string) => (/^stage/.test(w) ? w : 'the ' + w);
    if (item && s.kind === 'line') return this.sp.build.includes(item) ? `Not yet. The line wants ${[...new Set(this.m.wanted().map((q) => the(this.name(this.sp.build[q], kind(this.sp.build, q)[0]))))].join(' or ')} first.` : `The line does not take ${the(nm)}. It goes to a station first.`;
    if (item) return s.takes === item ? `${s.name} has all it can take for now.` : `${s.name} has no use for ${the(nm)}.`;
    if (s.kind === 'work') return this.m.st[s.id].left > 0 ? `${s.name} is still working: ${Math.ceil(this.m.st[s.id].left)} seconds.` : `Nothing to collect. ${s.name} wants the ${this.sp.items[s.takes!].name}.`;
    return s.kind === 'line' ? 'Bring the line its next part.' : 'You have taken all the build needs from here.';
  }
  private end() {
    this.phase = 'over'; this.motor?.stop(); const m = this.m, n = m.stars(), mm = `${Math.floor(m.t / 60)}:${String(Math.floor(m.t % 60)).padStart(2, '0')}`, left = Math.round(this.sp.shift - m.t);
    finish(this, this.def, { success: true, stars: n, egg: this.egg, title: n === 3 ? 'Out the door, with time to spare' : n === 2 ? 'Out the door on time' : 'Out the door, after hours',
      text: `One Electron, built in ${mm}. ${left >= 0 ? `The shift had ${left} seconds left.` : `The shift ended ${-left} seconds before it.`}${n < 3 ? ' For more stars, start both carbon rolls first and make the short runs while the laminate room and Rosie work.' : ''}` });
  }

  // ------------------------------------------------------------------ the picture
  private show(): Show {
    const s = showOf(this.m, this.after); s.t = this.t; if (this.phase === 'shift') return s;
    const idle = Object.fromEntries(Object.entries(s.st).map(([k, v]) => [k, { ...v, left: 0, in: 0, out: 0 }])); s.tour = -1;
    if (this.phase === 'replay' && this.pt < 0) return { ...s, st: idle };
    if (this.phase === 'replay') { const q = this.logAt(), order = this.m.order, tow = !!this.sp.items[q.c]?.long, old = s.fit.map(() => ({ age: 99, x: 0, z: 0, slot: -1 }));
      return { ...s, x: q.x, z: q.z, h: q.h, carry: q.c, n: Math.min(1, q.cn), hitch: tow ? (q.cn ? 2.5 : 6.9) : 0, fitted: this.sp.build.map((_, k) => order.indexOf(k) >= 0 && order.indexOf(k) < q.n), fit: old, st: Object.fromEntries(Object.entries(s.st).map(([k, v]) => { const [left, inn, out, made] = q.st[k] || [0, 0, 0, 0]; return [k, { ...v, left, in: inn, out, n: Math.min(1, made), o: Math.min(1, Math.max(0, made - out)) }]; })) }; }
    const k = Math.max(0, this.pt - 2.0); return { ...s, x: 999, carry: '', st: idle, door: Phaser.Math.Easing.Sine.InOut(Math.min(1, this.pt / 2.2)), dx: -Math.min(40, 0.6 * k * k + 1.4 * k) };
  }
  /** The moment of the shift the replay is at. */
  private logAt() { const L = this.m.log; return L[Phaser.Math.Clamp(Math.floor((this.pt / REPLAY) * L.length), 0, L.length - 1)]; }
  /** Done with something that nobody takes yet: leave it there. */
  private held(s: Stop) { const st = this.m.state(s); return s.kind === 'work' && (st === 'ready' || st === 'full') && !this.m.stopFor(s.gives!); }
  private lamps() { const o: Record<string, string> = {}; for (const id of Object.keys(ANDON)) { const s = this.sp.stops.find((q) => q.id === id); const q = this.phase === 'replay' && this.pt >= 0 ? this.logAt().st[id] : undefined; o[id] = s && this.phase === 'shift' ? (this.held(s) ? 'idle' : this.m.state(s)) : q ? (q[2] ? 'ready' : q[0] > 0 ? 'working' : 'idle') : 'idle'; } return o; }
  private lab(x: number, y: number, s: string, col = WHITE, ox = 0, oy = 0.5, size = 4.6) { const w = this.words[this.nw++]; if (!w) return undefined; if (w.text !== s) w.setText(s); if (w.style.color !== col) w.setColor(col); const f = (size * (TOUCH_SCREEN ? 1.1 : 1)) / 4.6; return w.setOrigin(ox, oy).setPosition(x, y).setScale(f).setAlpha(this.dimK).setVisible(true); }
  /** A small picture of a part, in a box. */
  private ico(item: string, x: number, y: number, w: number, h: number, n = 0, alpha = 1) { const i = this.icons[this.ni++]; if (!i) return; const q = sprite(this, 'icon_' + item + n, () => icon(item, n), !!this.x3 || this.hd, true); i.setTexture(q.key).setOrigin(0.5).setPosition(x, y).setAlpha(alpha * this.dimK).setVisible(true); i.setScale(Math.min(w / i.width, h / i.height)); }
  draw() {
    this.look(); const s = this.show(), lamps = this.lamps(), g = this.g.clear(), fg = this.fg.clear(); this.nw = this.ni = 0; this.dimK = 1;
    if (this.x3) this.x3.set(s, lamps, this.t, this.zoom); else this.draw2d(s, lamps);
    if (this.phase !== 'shift') this.closing(g); else if (this.t > 2.7) this.hud(g, fg);
    if (this.t < 2.8) this.window_(fg);
    for (let i = this.nw; i < this.words.length; i++) this.words[i].setVisible(false); for (let i = this.ni; i < this.icons.length; i++) this.icons[i].setVisible(false);
  }
  /** How close the picture is, and about where: in through the glass at the start, up to the finished rocket at the end and back out as it leaves. */
  private look() {
    const E = Phaser.Math.Easing.Sine.InOut, c = Phaser.Math.Clamp, open = 0.22 * (1 - Phaser.Math.Easing.Cubic.InOut(c((this.t - 0.3) / 2.4, 0, 1))), [rx, ry] = at(1, 1.2, 0);
    const near2 = this.phase === 'roll' ? 0.45 * E(c(this.pt / 1.6, 0, 1)) * (1 - E(c((this.pt - 3.3) / 2.5, 0, 1))) : 0; this.zoom = near2 > 0 ? [rx / W, ry / H, 1 + near2] : [0.5, 0.45, 1 + open];
  }
  private draw2d(s: Show, lamps: Record<string, string>) {
    const [zx, zy, zk] = this.zoom, X = (x: number) => zx * W + (x - zx * W) * zk, Y = (y: number) => zy * H + (y - zy * H) * zk; this.hall!.setPosition(X(0), Y(0)).setScale(S * zk); this.sun.setPosition(X(0), Y(0)).setScale(zk);
    const as = actors(s, this.sp, false).map((a) => ({ a, d: near(a.at[0], a.at[1], a.at[2]) + (a.key.startsWith('fit') ? 0.3 + (a.key.startsWith('fit_stage') ? 0 : 0.05) : 0) + (a.at[1] > 0 && !a.key.startsWith('fit') ? 0.6 : 0) - (a.key === 'cradles' ? 0.5 : 0) })).sort((p, q) => p.d - q.d);
    this.pics.forEach((p, i) => { const q = as[i]; if (!q) return void p.setVisible(false); const r = sprite(this, q.a.key, q.a.make, this.hd, bare(q.a.key)), [x, y] = at(...q.a.at); p.setTexture(r.key).setPosition(X(x + r.dx), Y(y + r.dy)).setScale(S * zk).setDepth(10 + i).setVisible(true); });
    let n = 0; const glow = (p: [number, number], k: number, ky: number, c: number, a: number) => { const q = this.glows[n++]; if (q) q.setPosition(X(p[0]), Y(p[1])).setScale(S * k * zk, S * ky * zk).setTint(c).setAlpha(a).setVisible(true); };
    this.sun.clear();
    for (const [id, [x, z]] of Object.entries(ANDON)) { const st = lamps[id], c = COL[st]?.[0] ?? 0, i = st === 'full' ? 2 : st === 'wants' ? 1 : 0; for (let k = 0; k < 3; k++) { const p0 = at(x, ANDON_Y[k], z), p = [X(p0[0]), Y(p0[1])], on = st !== 'idle' && k === i; this.g.fillStyle(on ? c : [0x1f4a2c, 0x5a3c12, 0x5a1a14][k], 1).fillRect(p[0] - 0.7, p[1] - 0.5, 1.4, 1); if (on) { this.g.fillStyle(c, 0.25).fillCircle(p[0], p[1], 2.2); } } if (st !== 'idle') glow(at(x, 0, z + 0.3), 2.0, 1.1, c, this.hd ? 0.13 : 0.12); }
    if (s.x < 900 && Math.sin(this.t * 7) > 0) { const q = tugAt(s, !!this.sp.items[s.carry]?.long); glow(at(q[0], 0, q[2]), 2, 1.2, 0xff9a20, 0.16); }
    const R = s.st.rosie; if (R?.left > 0) { const x = headAt(R.left, R.time); glow(at(x, 1.5, -11.4), 3, 3, 0xcfe4ff, 0.22); for (let i = 0; i < 3; i++) { const u = (this.t * 0.7 + i / 3) % 1; glow(at(x + 0.3 * Math.sin(i * 2.4), 1.5 + u * 1.1, -11.3), 0.7 + u, 0.7 + u, 0xaab4c0, 0.16 * (1 - u)); } }   // the head's work light and the carbon dust
    for (; n < this.glows.length; n++) this.glows[n].setVisible(false);
    if (s.door > 0) for (const w of [3.25, 3.05, 2.85, 2.65]) for (let i = 0; i < 24; i++) { const x0 = i * 0.78, x1 = x0 + 0.78, p = (x: number, z: number) => { const q = at(HALL.x0 + x, 0, z - x * 0.13); return new Phaser.Math.Vector2(q[0], q[1]); }; this.sun.fillStyle(0xffd79a, 0.125 * s.door * (1 - i / 24) ** 1.1).fillPoints([p(x0, -w), p(x1, -w), p(x1, w), p(x0, w)], true); }   // low sun, a long way in over the floor
  }
  /** The bay the tug can use, and the way to a good next stop. */
  private floorMarks(g: Phaser.GameObjects.Graphics) {
    const m = this.m, next = m.plan(), show = this.coach || this.stuck(), nr = m.near(), solo = this.solo();
    { const q = tugAt(showOf(m), m.tows()), p = at(q[0], 0, q[2]), b = this.t < 13 ? 0.5 + 0.5 * Math.sin(this.t * 6) : 0; g.lineStyle(0.75 + 0.5 * b, 0xffffff, 0.85).strokeEllipse(p[0], p[1], 17 + 3 * b, 11 + 2 * b); }   // the ring that says which one is you
    for (const s of this.sp.stops) { const ok = m.carry ? m.takes(s, m.carry) && !(m.long() && Math.abs(s.at[1] - m.z) > 0.1) : m.has(s) && !!m.stopFor(s.gives!), here = nr === s; if ((!ok && !here) || (solo && !here && s !== next)) continue; const [x, z] = s.at, big = m.long() && ok, r = big ? 0.8 : 1.15, rx = big ? 5.8 : 1.15, c = [at(x - rx, 0, z - r), at(x + rx, 0, z - r), at(x + rx, 0, z + r), at(x - rx, 0, z + r)].map((p) => new Phaser.Math.Vector2(p[0], p[1])), k = 0.5 + 0.5 * Math.sin(this.t * 5); g.fillStyle(ok ? 0xffffff : 0xff7a5c, ok ? (here ? 0.34 : 0.1 + 0.08 * k) : 0.12).fillPoints(c, true); g.lineStyle(here ? 0.9 : 0.6, ok ? 0xffffff : 0xff7a5c, ok ? 0.95 : 0.6).strokePoints(c, true, true);
      if (big) { const [lx, ly] = at(x, 0, z + 2.1), l = this.lab(lx, ly, here ? keyWords('Space sets it down') : `${this.name(m.carry!, m.cn).split(',')[0]} goes here`, here ? GREEN : WHITE, 0.5, 0.5, 4.6)!; g.fillStyle(0x0c1017, 0.85).fillRoundedRect(lx - l.displayWidth / 2 - 2.5, ly - 3.2, l.displayWidth + 5, 6.4, 1.4); } }
    if (!show || !next) return; let p: [number, number] = [m.x, m.z], d = (this.t * 1.6) % 1;
    for (const q of m.path(next.at)) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); for (; d < L; d += 1) { const [x, y] = at(p[0] + ((q[0] - p[0]) * d) / L, 0, p[1] + ((q[1] - p[1]) * d) / L); g.fillStyle(0xffe27a, 0.95).fillEllipse(x, y, 1.9, 1.2); } d -= L; p = q; }
  }
  /** Standing still, or driving about with nothing picked up or set down for a while: time to say what would be a good next stop. */
  private stuck() { return !AUTO && (this.idle > 5 || this.sinceHand > 14); }
  /** The first chain, the first time: only the next stop and where its part goes are shown at full strength. */
  private solo() { return this.coach && !this.m.fitted.some(Boolean) && this.m.made() < 2; }
  private hud(g: Phaser.GameObjects.Graphics, fg: Phaser.GameObjects.Graphics) {
    const m = this.m, next = m.plan(), then = next?.gives && !m.carry ? m.stopFor(next.gives, next.at) : undefined, solo = this.solo(); this.floorMarks(g);
    const plate = (x: number, y: number, w: number, h: number, c = 0x3a4658, a = 0.88) => { g.fillStyle(0x0c1017, a * this.dimK).fillRoundedRect(x, y, w, h, 1.6).lineStyle(0.45, c, this.dimK).strokeRoundedRect(x, y, w, h, 1.6); };
    // the job, along the top
    const top = this.begun ? -9.6 : 0;   // (it goes once the first station is at work: the tags and the strip say the rest)
    if (!top) { const l = this.lab(W / 2, 6.6, 'Build one Electron before the shift ends. Bring each station what it asks for.', WHITE, 0.5, 0.5, 5)!; const w = l.displayWidth + 8; plate(W / 2 - w / 2, 2.4, w, 8.4, 0x3a4658, 0.8); }
    // the stations' tags
    for (const s of this.sp.stops) {
      const tg = TAG[s.id]; if (!tg) continue; const [x1, y0] = at(tg[0], tg[1], tg[2]), x = x1 + (TOUCH_SCREEN && s.id === 'dock' ? 18 : 0), y = y0 + tg[3], st = m.state(s), q = m.st[s.id], fl = q.flash > 0, held = this.held(s), maker = st === 'wants' && s.kind === 'work' && !q.in ? this.sp.stops.find((o) => o.kind === 'work' && o.gives === s.takes) : undefined, soon = !!maker && !m.st[maker.id].out && m.carry !== s.takes, [c, col] = held || soon ? [0x3a4658, DIM] as [number, string] : COL[st];
      if (solo && s !== next && s !== then && st !== 'working') continue;   // one errand at a time, the first time
      if (s.kind === 'source') { if (st !== 'ready' || (m.carry && Math.hypot(m.x - s.at[0], m.z - s.at[1]) < 4.2)) continue; const go = !!m.stopFor(s.gives!), w = 25; plate(x - w / 2, y - 8.5, w, 17, fl ? 0xffffff : go ? COL.ready[0] : 0x3a4658); this.lab(x, y - 5.4, go ? 'COLLECT' : 'LATER', go ? COL.ready[1] : DIM, 0.5, 0.5, 4.2); this.ico(s.gives!, x, y - 0.2, 14, 7, 0, go ? 1 : 0.4); this.lab(x, y + 5.6, SHORT[s.gives!] || s.name, go ? WHITE : DIM, 0.5, 0.5, 4.2); continue; }
      if (s.kind === 'line') { const wn = m.wanted().filter((q, i, l) => l.findIndex((o) => this.sp.build[o] === this.sp.build[q] && kind(this.sp.build, o)[0] === (this.sp.build[q] === 'stage' ? kind(this.sp.build, q)[0] : kind(this.sp.build, o)[0])) === i), cw = 23, w = Math.max(44, wn.length * cw + 4); if (!wn.length) continue; plate(x - w / 2, y - 9, w, 18, fl ? 0xffffff : c); this.lab(x, y - 5.8, 'THE LINE WANTS', col, 0.5, 0.5, 4.2); wn.forEach((q, i) => { const it = this.sp.build[q], X = x + (i - (wn.length - 1) / 2) * cw, two = it === 'stage' && kind(this.sp.build, q)[0] > 0; this.ico(it, X, y - 0.2, 15, 7.5, two ? 1 : 0); this.lab(X, y + 6, it === 'stage' ? (two ? 'stage two' : 'stage one') : SHORT[it] || this.sp.items[it].name, WHITE, 0.5, 0.5, 4); }); continue; }
      if (st === 'idle') continue; const it = st === 'wants' ? s.takes! : s.gives!, w = 60, X = x - w / 2, word = soon ? 'NEXT' : held ? `${st === 'full' ? 'FULL' : 'READY'}: NOT YET` : st === 'wants' ? 'WANTS' : st === 'working' ? `WORKING 0:${String(Math.ceil(q.left)).padStart(2, '0')}` : st === 'ready' ? 'READY: COLLECT' : 'FULL: COLLECT';
      plate(X, y - 8, w, 16, fl ? 0xffffff : c, 0.9); if (fl) { g.fillStyle(c, 0.4 * q.flash).fillRoundedRect(X, y - 8, w, 16, 1.6); }
      const which = it === 'tube' || it === 'stage' ? Math.min(1, st === 'wants' || st === 'working' ? q.made : q.made - q.out) : 0; this.lab(X + 2, y - 5, s.name, '#b9c4d4', 0, 0.5, 4); this.ico(it, X + 8, y + 2, 13, 9, which, held || soon ? 0.45 : 1); this.lab(X + 16, y - 0.2, word, col, 0, 0.5, 4.4); this.lab(X + 16, y + 4.6, this.name(it, which), held || soon ? DIM : WHITE, 0, 0.5, 4.4);
      if (st === 'working') { fg.fillStyle(0x24344a, 1).fillRect(X + 1.5, y + 7, w - 3, 0.7).fillStyle(c, 1).fillRect(X + 1.5, y + 7, (w - 3) * (1 - q.left / s.time!), 0.8); if (q.in) this.lab(X + w - 1.5, y - 5, `+${q.in}`, DIM, 1, 0.5, 4.2); }
      else if (st === 'wants' && (s.count || 1) > 1) this.lab(X + w - 2, y - 0.2, `${q.in} of ${s.count}`, col, 1, 0.5, 4.2);
    }
    this.dimK = 1;
    // what the tug has
    if (m.carry) { const q = tugAt(showOf(m), m.tows()), [x, y] = at(q[0], 2.9, q[2]), l = this.lab(x, y - 2, this.name(m.carry, m.cn).toUpperCase(), AMBER, 0.5, 0.5, 4.4)!; plate(x - l.displayWidth / 2 - 2, y - 5, l.displayWidth + 4, 6, 0xffcf6b); }
    // the strip: the rocket's parts in build order, and the shift's clock
    plate(4, 158.5, W - 8, 19, 0x3a4658, 0.9); const wi = m.wanted(), cw = 44, cells: { it: string; k: number[] }[] = []; this.sp.build.forEach((b, i) => { const c = cells[cells.length - 1]; if (c && c.it === b) c.k.push(i); else cells.push({ it: b, k: [i] }); });
    cells.forEach(({ it: b, k }, i) => { const x = 6 + i * (cw + 1), ok = k.every((q) => m.fitted[q]), got = k.filter((q) => m.given[q]).length, here = !ok && got === k.length, on = !ok && !here && k.some((q) => wi.includes(q)), young = Math.min(...k.map((q) => (m.fitted[q] ? m.t - m.fitAt[q].t : 9))); const two = kind(this.sp.build, k[0])[0] > 0;
      g.fillStyle(ok ? 0x1d3a2a : on ? 0x3a3420 : 0x161c26, 1).fillRoundedRect(x, 160.3, cw, 15.4, 1.4); if (on) g.lineStyle(0.6, 0xffcf6b, 1).strokeRoundedRect(x, 160.3, cw, 15.4, 1.4); if (young < 0.8) fg.lineStyle(1.2, 0xffffff, 1 - young / 0.8).strokeRoundedRect(x - young * 4, 160.3 - young * 4, cw + young * 8, 15.4 + young * 8, 1.8);
      this.ico(b, x + 9, 166, 15, 8, two ? 1 : 0, ok || on || here ? 1 : 0.4); this.lab(x + 18.5, 164.4, ok ? 'FITTED' : here ? 'WAITING' : on ? 'WANTED' : 'LATER', ok ? GREEN : on ? AMBER : here ? WHITE : DIM, 0, 0.5, 4.2); if (ok) mark(fg, x + cw - 4, 164.3, true);
      if (k.length > 1 && !ok) k.forEach((q, j) => fg.fillStyle(m.given[q] ? 0x7fe08a : 0x4a5568, 1).fillCircle(x + cw - 10 + j * 3.2, 169, 1.1));
      this.lab(x + cw / 2 - (k.length > 1 && !ok ? 4 : 0), 172.4, b === 'stage' ? (two ? 'stage two' : 'stage one') : k.length > 1 ? 'nine engines' : this.sp.items[b].name, ok || on || here ? WHITE : DIM, 0.5, 0.5, 4.6); });
    const X = 236, cwid = 74, span = this.sp.shift * 1.12, px = (s: number) => X + Math.min(1, s / span) * cwid, rem = this.sp.shift - m.t, late = rem < 0; this.lab(X, 163.8, late ? 'SHIFT OVER' : 'SHIFT ENDS IN', late ? RED : DIM, 0, 0.5, 4.4); const r = Math.abs(Math.ceil(rem)); this.lab(X + cwid, 163.8, `${late ? '+' : ''}${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`, late ? RED : m.t <= this.sp.three ? GREEN : AMBER, 1, 0.5, 6);
    fg.fillStyle(0x232c3a, 1).fillRoundedRect(X, 168.4, cwid, 2.4, 1.2).fillStyle(late ? 0xff7a5c : m.t <= this.sp.three ? 0x7fe08a : 0xffcf6b, 1).fillRoundedRect(X, 168.4, Math.max(2.4, px(m.t) - X), 2.4, 1.2);
    for (const [s, n] of [[this.sp.three, 3], [this.sp.shift, 2]] as [number, number][]) { fg.lineStyle(0.6, 0xffffff, 1).lineBetween(px(s), 167.4, px(s), 171.8); for (let i = 0; i < n; i++) star(fg, px(s) + (i - (n - 1) / 2) * 3.4, 174, 1.5, m.t <= s ? 0xffcf6b : 0x5a6678, m.t > s); }
    // one line of help under the job: what just happened, or what to do
    let line = this.t < this.msgT ? this.msg : '', col = this.msgCol;
    if (!line && (this.coach || this.stuck()) && next) { const nm = m.carry ? this.name(m.carry, m.cn) : ''; col = AMBER; line = m.carry ? `Take ${/^stage/.test(nm) ? nm : 'the ' + nm} to ${place(next.name)}. ${m.near() === next ? 'Space sets it down.' : 'Follow the dots.'}` : m.has(next) ? `Fetch the ${this.sp.items[next.gives!].name} from ${place(next.name)}. ${m.near() === next ? 'Space picks it up.' : 'Follow the dots.'}` : `Nothing to carry. ${next.name} is done in ${Math.ceil(m.st[next.id].left)} s: wait beside it.`; }
    if (line) { const l = this.lab(W / 2, 17.2 + top, keyWords(line), col, 0.5, 0.5, 5.2)!, w = l.displayWidth + 8; plate(W / 2 - w / 2, 12.6 + top, w, 9, col === RED ? 0xff7a5c : 0x3a4658, 0.92); }
  }
  /** The first seconds: the hall seen through the mezzanine's glass, whose frame slides away past the edges as the view goes through it. */
  private window_(g: Phaser.GameObjects.Graphics) {
    const k = Phaser.Math.Easing.Cubic.InOut(Phaser.Math.Clamp((this.t - 0.5) / 2.2, 0, 1)), z = 1 + 2.6 * k, bar = 5 * z, X = (x: number) => W / 2 + (x - W / 2) * z, Y = (y: number) => H * 0.55 + (y - H * 0.55) * z;
    g.fillStyle(0xdfeaf2, 0.13 * (1 - k)).fillRect(0, 0, W, H); g.fillStyle(0xffffff, 0.09 * (1 - k)); for (const x of [30, 150, 238]) g.fillPoints([[x, 0], [x + 26, 0], [x - 34, H], [x - 60, H]].map(([a, b]) => new Phaser.Math.Vector2(X(a), b)), true);
    g.fillStyle(0x15181d, 1); for (const x of [0, 107, 213, 320]) g.fillRect(X(x) - bar / 2, 0, bar, H); g.fillRect(0, Y(0) - bar / 2, W, bar); g.fillRect(0, Y(180) - bar * 1.6, W, bar * 3.2);
    g.fillStyle(0x596270, 1); for (const x of [0, 107, 213, 320]) g.fillRect(X(x) + bar / 2 - 0.8 * z, 0, 0.8 * z, H);
  }
  private closing(g: Phaser.GameObjects.Graphics) {
    const line = this.phase === 'replay' ? (this.pt < 0 ? this.msg : `Your shift, in ${REPLAY} seconds`) : this.phase === 'roll' ? 'Roll out' : ''; if (!line) return;
    const l = this.lab(W / 2, 168, line, WHITE, 0.5, 0.5, 6.5)!, w = l.displayWidth + 12; g.fillStyle(0x0c1017, 0.8).fillRoundedRect(W / 2 - w / 2, 162.5, w, 11, 2);
    if (this.pt > 0.3) this.lab(W - 8, 172, keyWords('Space: skip'), WHITE, 1, 0.5, 4.6);
    if (this.phase === 'replay' && this.pt >= 0) { const L = this.m.log, n = Math.floor((this.pt / REPLAY) * L.length); for (let i = 3; i < n; i += 3) { if (L[i].x === L[i - 3].x && L[i].z === L[i - 3].z) continue; const a = at(L[i - 3].x, 0.05, L[i - 3].z), b = at(L[i].x, 0.05, L[i].z), young = Math.max(0, 1 - (n - i) / 260); g.lineStyle(0.9 + 0.9 * young, L[i].c ? 0xffb52e : 0xffffff, 0.16 + 0.75 * young).lineBetween(a[0], a[1], b[0], b[1]); } g.fillStyle(0xffffff, 0.2).fillRect(110, 175.4, 100, 1).fillStyle(0xffcf6b, 1).fillRect(110, 175.4, (100 * this.pt) / REPLAY, 1); }
  }
  /** For checking by hand: the picture as it is now. */
  shot() { return this.x3 ? this.x3.shot() : new Promise<string>((ok) => (this.game.renderer as any).snapshot((i: HTMLImageElement) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.drawImage(i, 0, 0); ok(c.toDataURL('image/jpeg', 0.92)); })); }
}
