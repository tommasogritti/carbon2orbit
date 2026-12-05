import Phaser from 'phaser';
import { W, H, held, just, finish, cam, xgOn, hero } from '../core';
import { snd, music, stopLoops, loop, Loop } from '../audio';
import type { LevelDef } from '../content';
import { Pursuit, Bot, Guide, Input, range, transfer, HOUR, ORBIT, REAL_H, DEADLINE, HOLD, PUFF } from '../pursuitSim';
import { drawPlot, drawReadouts, drawHeader, drawGuide, plotView, PlotView, HudState, txt, plate, DIM, WH, AM, GR } from './pursuitHud';
import { Pursuit3D } from './pursuit3d';

const AUTO = new URLSearchParams(location.search).has('auto');
/** A held arrow key in act two puffs again after this many seconds. */
const REPEAT = 0.16;

/**
 * Rendezvous and proximity operations: the relative motion of two spacecraft in low orbit (pursuitSim.ts), flown with
 * short burns. Act one chases a target that moves without warning and images it twice before the clock runs out; act
 * two holds station near a second spacecraft for two days with puffs of gas, until it moves away. The rules live in
 * pursuitSim.ts; this scene reads the keys, plays the sound, draws the instruments (SD: the plot is the picture; XG:
 * pursuit3d.ts draws the two craft over the Earth and the same instruments over them) and hands the result to finish().
 */
export class PursuitScene extends Phaser.Scene {
  def!: LevelDef; g!: Pursuit; bot?: Bot; guide!: Guide; ended = false; t = 0; call = ''; callT = 0; flash = 0; between = 0; alarmT = 0; rep = 0; hintAt = 0;
  sd?: Phaser.Textures.CanvasTexture; sdImg?: Phaser.GameObjects.Image; view: PlotView = plotView(); stars: [number, number, number][] = [];
  x3?: Pursuit3D; rumble!: Loop;
  /** The keys (or the bot's) this frame: the 3D picture points the thruster gas from them. */
  lastInput: Input = { ur: 0, ua: 0, warp: false, act: false };
  constructor() { super('Pursuit'); }
  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    const g = this.g;
    if (g.act === 1) return { title: 'Pursuit · chasing an evasive target', rows: [
      ['→ ←', 'Burn prograde (→, the way you are flying) or retrograde (←). A prograde burn lifts you into a higher, slower orbit, so you fall behind; to catch up, burn retrograde and drop below.'],
      ['↑ ↓', 'Burn up, away from the Earth, or down.'],
      ['Enter (hold)', 'Speed time up while coasting (not with a report waiting). While the burn guide says to coast, time runs fast on its own.'],
      ['Space', 'Take the image when the target is inside 2 km and you are moving with it (under 1.2 m/s); report the target’s move when it is flagged.'],
    ], note: 'The burn guide lights the arrows to hold and counts the burn down; I says why. The dotted line is where you will coast if you fire nothing more: watch it bend while you burn (time slows while a burn is on). Close in, burns are finer.' };
    return { title: 'Pursuit · holding close', rows: [
      ['← → ↑ ↓', `One puff of the cold-gas thrusters that way (${(PUFF * 1000).toFixed(1)} mm/s); hold to keep puffing.`],
      ['Space', 'Report the target’s move when it is flagged.'],
    ], note: 'Drag (a little stronger on Pioneer here) pulls you down, and lower means faster: you creep forward. A prograde puff lifts you and lets you drift back. Every puff, and every hour of pointing the camera, uses gas.' };
  }
  /** A hint (I or 💡): the two burns that would take Pioneer to the next point, worked out as the bot does. One hour of clock in act one. */
  hint() {
    const g = this.g; if (g.over || g.phase === 'track' || g.alert) return undefined;
    const s = g.rel, d = range(s);
    if (g.phase === 'exit') return { title: 'Leaving the mission zone', text: 'A prograde burn of about 1 m/s lifts you above the target, and it pulls away ahead of you. Hold Enter to speed up while the range opens past 10 km.' };
    if (g.act === 2) {
      const p = transfer(s, HOLD, ORBIT * 0.6); if (!p) return undefined;
      const n = (v: number) => Math.round(Math.abs(v) / PUFF);
      return { title: 'To the hold point', text: `About ${n(p.dv1.a)} puffs ${p.dv1.a >= 0 ? '→' : '←'} and ${n(p.dv1.r)} ${p.dv1.r >= 0 ? '↑' : '↓'} now, then let it coast for half an orbit (about ${(ORBIT * 0.6 / HOUR).toFixed(1)} h) and puff the other way to stop.` };
    }
    // act one: why the burn guide asks for what it asks for
    const gd = this.guide;
    if (gd.leg === 'drift') return { title: 'The long chase', text: `The target is ${Math.round(d / 1000)} km ahead on the same orbit. Pushing towards it would lift you into a higher, slower orbit and you would fall behind; so the guide has you burn retrograde (←): you drop a few kilometres and, lower, you go round faster and close on it. Any closing rate in the guide’s band will do; it asks for a trim only if you are too slow to make the deadline or too fast to stop.` };
    if (gd.leg === 'brake') return { title: 'Slowing down', text: 'Two burns to a point 8 km behind the target: one now, one on arrival that matches its motion. In between, coast: the path bends up and down as it goes, which is how relative orbits move.' };
    return { title: 'The last kilometres', text: 'Two more burns, to a point 900 m behind: the first now, and on arrival one that matches the target’s motion. Inside 2 km and under 1.2 m/s, Space takes the picture; burns close in are finer.' };
  }
  init(d: { def: LevelDef }) { this.def = d.def; this.g = new Pursuit(); this.guide = new Guide(this.g); this.bot = AUTO ? new Bot(this.g) : undefined; this.ended = false; this.t = 0; this.call = ''; this.flash = 0; this.between = 0; this.alarmT = 0; this.rep = 0; this.view = plotView(); this.x3 = undefined; }
  create() {
    cam(this); stopLoops(); music.play('space'); this.rumble = loop('rumble');
    this.cameras.main.setBackgroundColor('#04060c');
    let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647); this.stars = Array.from({ length: 260 }, () => [rnd() * 1280, rnd() * 720, rnd()]);
    if (xgOn()) try { this.x3 = new Pursuit3D(this); } catch (e) { console.error(e); this.x3 = undefined; }
    if (!this.x3) { // SD (and HD): the instruments are the picture
      const key = 'pursuit_sd'; if (this.textures.exists(key)) this.textures.remove(key);
      this.sd = this.textures.createCanvas(key, 1280, 720)!; this.sdImg = this.add.image(0, 0, key).setOrigin(0).setDisplaySize(W, H);
    }
    this.say('Pioneer has the target on its sensors, a long way ahead along the same orbit.');
  }
  say(s: string) { this.call = s; this.callT = this.t; }
  hud(): HudState { const pl: [string, string] = this.def.params?.plate || [hero(this.def).name, this.def.role || '']; return { g: this.g, t: this.t, title: this.def.title, name: pl[0], role: pl[1], call: this.call, callT: this.callT, flash: this.flash, between: this.between }; }
  shot(q?: number) { return this.x3?.shot(q); }
  update(_t: number, dms: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, dms / 1000), g = this.g; this.t += dt; this.flash = Math.max(0, this.flash - dt * 2.5);
    if (g.phase === 'between') { this.between += dt; if (this.between > 4.2) { g.startAct2(); if (this.bot) this.bot.stage = 'idle'; this.x3?.act2(); this.say('A second spacecraft, 900 m ahead. Close to the hold point and stay there.'); } this.draw(); return; }
    // the keys, or the bot
    this.guide.update(); // the burn guide: what to hold now, and whether time may run fast (act one)
    let inp: Input = { ur: 0, ua: 0, warp: held('b') || this.guide.warp, act: just('a') };
    if (g.act === 1) { inp.ua = (held('right') ? 1 : 0) - (held('left') ? 1 : 0); inp.ur = (held('up') ? 1 : 0) - (held('down') ? 1 : 0); }
    else {
      const dr = (held('up') ? 1 : 0) - (held('down') ? 1 : 0), da = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), first = just('up') || just('down') || just('left') || just('right');
      this.rep -= dt; if ((dr || da) && (first || this.rep <= 0)) { g.puff(dr, da); this.rep = REPEAT; this.x3?.puff(dr, da); }
    }
    if (this.bot) { inp = this.bot.step(dt); for (const [r, a] of this.bot.puffs) { g.puff(r, a); this.x3?.puff(r, a); } }
    g.step(dt, inp); this.lastInput = inp;
    this.onEvents();
    this.rumble.set(g.burning ? 0.28 : 0, 0.12);
    if (g.alert) { this.alarmT -= dt; if (this.alarmT <= 0) { snd.alarm(); this.alarmT = 1.1; } }
    if (g.phase === 'won') return this.win();
    if (g.phase === 'lost') return this.lose();
    this.draw();
  }
  onEvents() {
    const g = this.g;
    for (const e of g.ev.splice(0)) {
      if (e === 'burnOn') snd.burn(g.near ? 0.4 : 1); else if (e === 'burnOff') snd.cutoff();
      else if (e === 'puff') snd.sizzle();
      else if (e === 'deny') { snd.deny(); this.say(range(g.rel) > 2000 ? 'Out of camera range: get inside 2 km first.' : 'Too much relative motion for a sharp image: match the target’s speed first.'); }
      else if (e === 'image') { snd.shutter(); this.flash = 1; this.x3?.image(); const im = g.imgs[g.imgs.length - 1]; this.say(`Image ${im.n} taken from ${(im.range / 1000).toFixed(2)} km at T+${(im.t / HOUR).toFixed(1)} h.${im.n === 1 ? ' Keep tracking it.' : ' Now get clear.'}`); }
      else if (e === 'move') { snd.alarm(); this.alarmT = 1.1; this.x3?.moved(); this.say(g.act === 1 ? 'The target has fired its thrusters: it is dropping and pulling away.' : 'The spacecraft is manoeuvring away.'); }
      else if (e === 'report') { snd.select(); this.say(g.act === 1 ? 'Reported to the Space Safari office. Now go after it.' : 'Reported to Space Safari. Tracking it as it goes.'); }
      else if (e === 'kos') { snd.deny(); this.say('Inside the keep-out sphere: in this game 150 m is as close as the rules allow.'); }
      else if (e === 'act1') { snd.seco(); this.say(`Out of the mission zone at T+${g.exitH.toFixed(1)} h${g.exitH <= REAL_H ? ', inside Rocket Lab’s own time' : ''}.`); }
      else if (e === 'phase' && g.phase === 'hold') { snd.select(); this.say('On station. Hold here for two days.'); }
      else if (e === 'phase' && g.phase === 'exit') this.say('Both images taken. Open the range past 10 km.');
    }
  }
  draw() {
    if (this.x3 || !this.sd) return;
    const c = this.sd.getContext(), g = this.g;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#04060c'; c.fillRect(0, 0, 1280, 720);
    for (const [x, y, b] of this.stars) { c.fillStyle = `rgba(220,230,255,${(0.15 + b * 0.55).toFixed(2)})`; c.fillRect(x, y, b > 0.9 ? 2 : 1, b > 0.9 ? 2 : 1); }
    // the Earth's edge under everything
    const gr = c.createRadialGradient(640, 3200, 2500, 640, 3200, 2620); gr.addColorStop(0, '#0e2a55'); gr.addColorStop(0.93, '#2b6cb3'); gr.addColorStop(0.975, '#8fc6ff'); gr.addColorStop(1, 'rgba(143,198,255,0)');
    c.fillStyle = gr; c.beginPath(); c.arc(640, 3200, 2620, 0, 7); c.fill();
    plate(c, 360, 130, 890, 520, 0.5); txt(c, 'RELATIVE MOTION · THE TARGET’S FRAME', 376, 152, 11, DIM, 'left', 700, 1.5);
    drawPlot(c, g, this.view, 362, 160, 886, 488, this.t, true);
    drawReadouts(c, g, 30, 130, 310);
    drawGuide(c, this.guide, 30, 468, 310, this.t);
    drawHeader(c, this.hud());
    g.imgs.forEach((im, i) => { plate(c, 30, 580 + i * 44, 310, 38); txt(c, `◉ ARGUS IMAGE ${im.n}`, 44, 604 + i * 44, 12, GR, 'left', 700, 1); txt(c, `T+${(im.t / HOUR).toFixed(1)} h · ${(im.range / 1000).toFixed(2)} km`, 326, 604 + i * 44, 12, WH, 'right', 600); });
    if (g.phase === 'between') { c.fillStyle = `rgba(2,4,10,${Math.min(0.85, this.between)})`; c.fillRect(0, 0, 1280, 720); txt(c, 'SCENARIO 3 · HOLDING CLOSE', 640, 330, 30, AM, 'center', 700, 3); txt(c, 'Approach another spacecraft and hold position near it for two days,\nuntil it manoeuvres away.', 640, 380, 17, WH, 'center', 600); }
    if (this.flash > 0) { c.fillStyle = `rgba(255,255,255,${(this.flash * 0.6).toFixed(2)})`; c.fillRect(0, 0, 1280, 720); }
    this.sd.refresh();
  }
  win() {
    this.ended = true; this.rumble.set(0); const g = this.g, s = g.score();
    const parts = [`Scenario 2: both images taken and out of the mission zone at T+${g.exitH.toFixed(1)} h (Rocket Lab: inside 94 h; this game’s deadline: ${DEADLINE} h)${s.kos ? `, with ${s.kos} pass${s.kos > 1 ? 'es' : ''} inside the keep-out sphere` : ''}; the move reported ${s.late1 < 50 ? `after ${(s.late1 * 60).toFixed(0)} min` : 'never'}.`,
      `Scenario 3: in the hold box for ${(s.held * 100).toFixed(0)} % of two days, ${g.puffs} puffs, ${(g.gas * 100).toFixed(0)} % of the gas left; its move reported ${s.late2 < 50 ? `after ${(s.late2 * 60).toFixed(0)} min` : 'never'}.`];
    const tips = s.stars < 3 ? ` For three stars: finish scenario 2 inside ${REAL_H} h without entering the keep-out sphere, hold the box for 90 % of the two days without running out of gas, and report each move within an hour.` : '';
    this.time.delayedCall(this.x3 ? this.x3.ending() : 600, () => finish(this, this.def, { success: true, stars: s.stars, egg: s.egg, title: s.stars === 3 ? 'Hours ahead of the deadline' : 'Mission objectives complete', text: parts.join(' ') + tips }));
  }
  lose() {
    this.ended = true; this.rumble.set(0); snd.dud(); const g = this.g;
    const text = g.why === 'contact' ? 'Pioneer touched the other spacecraft. In proximity operations that ends the mission: stay outside the 150 m keep-out sphere.' : `The deadline passed at T+${DEADLINE} h before both images were taken and Pioneer was clear. Drop lower to catch up faster: the lower you go, the faster you close.`;
    this.time.delayedCall(600, () => finish(this, this.def, { success: false, title: g.why === 'contact' ? 'Contact' : 'Out of time', text }));
  }
}
