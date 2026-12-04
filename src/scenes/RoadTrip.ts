import Phaser from 'phaser';
import { W, T, held, just, finish, cam, img, panel, who, save, persist, free, toast } from '../core';
import { S, rng } from '../art';
import type { LevelDef } from '../content';
import { snd, music, stopLoops, loop, type Loop } from '../audio';
import { hifi, type HiFi } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { rtus, SPOTS, YARD, STREET, NAPKIN, NAPKIN_FIGS, SPACE_Y } from '../roadtrip';
import { steerTip, steerBot, traceScore, stray, along, nearAny, type Pt, type Move } from './pen';
import { PointerTool } from './pointer';
import type { Leg } from './Ride';

const AUTO = new URLSearchParams(location.search).has('auto');

/**
 * The road trip (mechanic `road-trip`, spec §10.25): a trip across a map against a clock of days, in phases that each
 * restart this scene with the trip so far (`Trip`):
 *   map     choose where to go next (↑ ↓, Space); the car crosses the map and the days tick on; then the leg is driven
 *           in the ride scene (Ride.ts, a car theme, `params.leg`), which hands its result back here
 *   base    a stop: kept walking to the gate by a guard while the player looks about at what is in plain sight (`spots`)
 *   ky      a stop: park on the driveway in the snow, and someone you have been writing to opens the door (`meet`)
 *   flight  the flight home: trace the plan on a napkin with a pen (pen.ts, shared with the whiteboard), lifting it when
 *           the seatbelt sign warns of a bump
 * and one result card at the end. Stars: the worst of the clock's, the drives', each stop's and the napkin's.
 */
interface Place { id: string; name: string; lon: number; lat: number; stop?: 'base' | 'ky'; air?: boolean; airport?: string; side?: number; note: string }
interface Opt { label: string; to?: string; days: number; fly?: boolean; land?: boolean }
interface Trip { at: string; done: string[]; day: number; spills: number; faults: number; overs: number; cards: number; cardsOf: number; egg: boolean; park: number; seen: number; route: string[]; news?: string; met?: boolean }
type Phase = 'map' | 'base' | 'ky' | 'flight';
type Im = Phaser.GameObjects.Image;
const LOOK: Record<Phase, string> = { map: 'rtmap', base: 'rtgate', ky: 'rtstreet', flight: 'rtcabin' };
const half = (d: number) => (d >= 1 ? `${Math.floor(d)}` : "") + (d % 1 ? "½" : "");

type Track = { theme: string; name: string; par: number; terrain: number[][]; zones?: unknown[][]; events?: unknown[][]; flags?: unknown[][]; egg?: number[]; fuel?: number[] };
/**
 * One drive from a leg's stretches, in the order they are met: their roads end to end, and each stretch's hazards, events,
 * flags and pick-ups moved along by where it starts. Where two meet, the `junction`'s events (a gas station) stand at the seam,
 * and the drive starts with the junction's fuel. `parts` says where each kind of country lies, for the ride's scenery.
 * Its par is the stretches' pars together.
 */
export function join(tracks: Track[], junction?: { fuel?: number[]; events?: unknown[][] }) {
  if (tracks.length === 1) return tracks[0];
  const out = { theme: tracks[0].theme, name: tracks.map((t) => t.name).join(', then '), par: 0, terrain: [] as number[][], zones: [] as unknown[][], events: [] as unknown[][], flags: [] as unknown[][], egg: undefined as number[] | undefined, fuel: junction?.fuel, parts: [] as { theme: string; x0: number; x1: number }[] };
  const at = (e: unknown[], x0: number) => { const o = [...e]; o[1] = (o[1] as number) + x0; if (o[0] === 'truck') o[3] = (o[3] as number) + x0; return o; }; // [kind, x, ...]: a truck also turns off at an x of its own
  let x0 = 0;
  tracks.forEach((t, i) => {
    const L = t.terrain[t.terrain.length - 1][0];
    if (i) { out.terrain.pop(); for (const e of junction?.events || []) out.events.push(at(e, x0)); } // the last point of one road is the first of the next
    out.terrain.push(...t.terrain.map(([x, y]) => [x + x0, y]));
    out.zones.push(...(t.zones || []).map((z) => at(z, x0))); out.events.push(...(t.events || []).map((e) => at(e, x0)));
    out.flags.push(...(t.flags || []).map(([x, name]) => [(x as number) + x0, name]));
    if (t.egg) out.egg = [t.egg[0] + x0, t.egg[1]];
    out.par += t.par; out.parts.push({ theme: t.theme, x0, x1: x0 + L }); x0 += L;
  });
  return out;
}
export class RoadTripScene extends Phaser.Scene {
  def!: LevelDef; p: any; trip!: Trip; phase: Phase = 'map'; ended = false; t = 0; hf?: HiFi;
  places: Place[] = []; cap!: Phaser.GameObjects.Text; sub!: Phaser.GameObjects.Text; hud!: Phaser.GameObjects.Text;
  // map
  opts: Opt[] = []; sel = 0; moving = false; car?: Im; g?: Phaser.GameObjects.Graphics; optT: Phaser.GameObjects.Text[] = []; botT = 0;
  // the base
  peter?: Im; guard?: Im; eye?: Im; mark?: Phaser.GameObjects.Text; spots: { o: Im; label: string; seen: boolean; k: number }[] = []; seeI = 0; seeBar?: Phaser.GameObjects.Graphics; wx = 0; lx = 160; ly = 96; looking = 0; glance = 0; glanceT = 0; hurry = 0; walkT = 0; out = false; outT = 0;
  // Minnesota
  cx = -24; v = 0; parked = 0; bump = 0; parkDone = false; carIm?: Im; door?: Im; sil?: Im; eng?: Loop; crunch?: Loop;
  // the flight
  /** The mouse, a finger or a pencil on the napkin (pointer.ts): made on the flight, let go when the scene ends. */ ptr?: PointerTool;
  tip = { x: 176, y: 140, vx: 0, vy: 0 }; down = false; stroke: Pt[] = []; strokes: Pt[][] = []; inks: Pt[][] = []; fig = 0; figs: Pt[][] = []; accs: number[] = []; bot: Move[] = []; botWait = 0;
  bumpT = 0; warn = 0; shake = 0; belt?: Phaser.GameObjects.Graphics; labels: Phaser.GameObjects.Text[] = []; r = rng(5); endT = 0;
  constructor() { super('RoadTrip'); }

  init(d: { def: LevelDef; trip?: Trip; phase?: Phase }) {
    this.def = d.def; this.p = d.def.params; this.places = this.p.places; this.ended = false; this.t = 0;
    this.trip = d.trip ? { ...d.trip, done: [...d.trip.done], route: [...d.trip.route] } : { at: '', done: [], day: 1, spills: 0, faults: 0, overs: 0, cards: 0, cardsOf: 0, egg: false, park: 0, seen: 0, route: [] };
    this.phase = d.phase || 'map';
    this.opts = []; this.sel = 0; this.moving = false; this.optT = []; this.botT = 0;
    this.spots = []; this.looking = 0; this.glance = 0; this.glanceT = 2.5; this.hurry = 0; this.walkT = 0; this.out = false; this.outT = 0; this.lx = 160; this.ly = 96;
    this.cx = -24; this.v = 0; this.parked = 0; this.bump = 0; this.parkDone = false;
    this.tip = { x: 176, y: 146, vx: 0, vy: 0 }; this.down = false; this.stroke = []; this.strokes = []; this.inks = []; this.fig = 0; this.figs = []; this.accs = []; this.bot = []; this.botWait = 0; this.bumpT = 5; this.warn = 0; this.shake = 0; this.labels = []; this.r = rng(5); this.endT = 0;
  }
  place(id: string) { return this.places.find((q) => q.id === id)!; }

  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    const p = this.p;
    if (this.phase === 'map') return { title: 'The road trip: the map', rows: [['↑ ↓', 'Choose where he lands, then where to go next.'], ['Space or Enter', 'Go: the car crosses the map, then you drive the leg.']], note: `Kerryn has a month of work in the United States, and he has a few weeks: the game gives him ${p.days} days, and the clock is in the top corner. Each leg costs the days shown; each stop costs a day; each spill on the road, each ticket and each tow costs half a day, and so does every 10 s a stretch of road runs over its par. Each leg is its own country: desert, red-rock canyons, high plains under the mountains, farmland. No source gives where he landed or the order of his stops: choose yours. He flies home from the airport nearest where the trip ends, once both stops are done. Either order, driven well, is home by day ${p.stars[0]}: three stars for the clock.` };
    if (this.phase === 'base') return { title: 'The Mojave: sent on his way', rows: [['← →', 'Choose what he looks at: a soft glow shows it.'], ['Space', 'Hold on it to take it in (the bar under it fills).']], note: `A guard walks him back to the gate, and he looks about him as he goes, at things anyone could see. The count is at the top: THINGS SEEN. When the guard turns (the ! over him), let go of Space: lingering then, he is hurried along and loses what he was half-way through. Three stars for taking in at least ${p.base.three} of the ${SPOTS.length} things before the gate; the walk ends at the gate either way.` };
    if (this.phase === 'ky') return { title: 'Minnesota: the driveway', rows: [['→', 'Accelerate.'], ['←', 'Brake; once stopped, back up slowly.']], note: 'Stop the car between the two orange stakes. The street is icy with old snow, so brakes bite slowly; past the driveway the plough has left a snowbank. Three stars for parking without running into it.' };
    return { title: 'The flight home: the napkin', rows: [['← ↑ ↓ →', 'Move the pen over the napkin.'], ['Space', 'Hold to press the pen and draw; let go to lift it.'], ['Mouse or finger', 'The pen follows the pointer (at the same speed as the arrows); hold the button, or touch the napkin, to draw, and lift to stop.']], note: 'Trace the dotted figure, then the next. When the seatbelt sign lights, a bump is coming: lift the pen and wait, or the line jumps. Three stars for tracing at least 85% on the line.' };
  }

  create() {
    cam(this); stopLoops(); this.ptr = undefined;
    music.play(({ map: 'map', base: 'launch', ky: 'workshop', flight: 'space' } as Record<Phase, string>)[this.phase], 1);
    const hf = (this.hf = hifi(this, LOOKS[LOOK[this.phase]]));
    const n0 = this.children.length;
    if (this.phase === 'map') this.mapCreate(); else if (this.phase === 'base') this.baseCreate(); else if (this.phase === 'ky') this.kyCreate(); else this.flightCreate();
    const n1 = this.children.length; // everything from here on is HUD
    panel(this, 4, 4, 126, 22);
    this.hud = T(this, 9, 6.5, '', '#ffffff', 6.2, '700');
    this.sub = T(this, 9, 15.4, '', '#ffe98a', 4.6, '600');
    this.cap = T(this, W / 2, 170, '', '#ffffff', 5.6, '600').setOrigin(0.5, 1).setAlign('center').setWordWrapWidth(296).setShadow(0, 1, '#000000', 3);
    if (this.phase === 'map') this.mapHud();
    if (this.phase === 'map' && !this.trip.at) who(this, this.def, W - 104, 4);
    this.clock();
    this.cameras.main.fadeIn(350, 5, 6, 12);
    if (hf) { hf.set({ phase: ['map', 'base', 'ky', 'flight'].indexOf(this.phase) }); hf.ready({ hud: this.children.list.slice(n1), lateHud: true }); }
    void n0;
    if (this.trip.news) { this.say(this.trip.news); this.trip.news = undefined; }
  }
  clock() { this.hud.setText(`DAY ${half(this.trip.day)} OF ${this.p.days}`); this.sub.setText(`Home by day ${this.p.stars[0]} for three stars`); }
  say(s: string) { this.cap.setText(s).setAlpha(1); }

  // ---------------------------------------------------------------- the map
  mapCreate() {
    img(this, 0, 0, this.hf ? this.hf.key('rt_usmap') : 'rt_usmap').setOrigin(0);
    this.g = this.add.graphics();
    for (const q of this.places) {
      const [x, y] = rtus(q.lon, q.lat), done = this.trip.done.includes(q.id);
      img(this, x, y, 'rt_pin').setScale(S * 0.8);
      const right = q.side ? q.side > 0 : x < 120;
      T(this, x + (right ? 5 : -9), y - 4, q.name, done ? '#bfe9a8' : '#ffffff', 4.6, '700').setOrigin(right ? 0 : 1, 0.5).setShadow(0, 1, '#000000', 2);
      T(this, x + (right ? 5 : -9), y + 1.6, done ? 'done ✓' : q.note, '#ffe98a', 3.4, '600').setOrigin(right ? 0 : 1, 0.5).setShadow(0, 1, '#000000', 2);
    }
    if (!this.trip.at) { for (const id of this.p.lands as string[]) this.opts.push({ label: `Land at ${this.place(id).airport || this.place(id).name}`, to: id, days: 0, land: true }); return; } // first, where he lands (the game's choice: no source says)
    const [x, y] = this.at(this.trip.at);
    this.car = img(this, x, y - 4, 'rt_carpin').setScale(S * 0.9);
    // where he can go from here: a stop not yet made, or, once both are done, home by air from an airport (driving to one if need be)
    const here = this.place(this.trip.at), left = this.places.filter((q) => q.stop && !this.trip.done.includes(q.id));
    for (const q of left) this.opts.push({ label: `${q.name} · ${q.stop === 'base' ? 'a military base' : 'Ky Michaelson'}`, to: q.id, days: this.legOf(here.id, q.id)[2] });
    if (this.trip.day > this.p.days) this.opts = [{ label: 'The few weeks are up: FLY HOME', days: 0, fly: true }]; // out of time: home from wherever he is, stops made or not
    else if (!left.length) {
      if (here.air) this.opts.push({ label: 'FLY HOME from here', days: 0, fly: true });
      for (const q of this.places.filter((a) => a.air && a.id !== here.id)) this.opts.push({ label: `${q.name}, then fly home`, to: q.id, days: this.legOf(here.id, q.id)[2] });
    }
  }
  mapHud() {
    panel(this, 196, 110, 120, 14 + this.opts.length * 10);
    T(this, 201, 113, !this.trip.at ? 'WHERE DOES HE LAND?' : this.trip.done.length < 2 ? 'WHERE NEXT?' : 'BOTH STOPS DONE', '#aab4d4', 4.4, '700');
    this.opts.forEach((o, i) => this.optT.push(T(this, 201, 121 + i * 10, '', '#ffffff', 4.6, '700')));
    this.drawOpts();
    if (!this.trip.at) this.say('Early 2006, in CNBC’s telling. Kerryn has a month of work in the United States, and he has come along for a few weeks. No source gives where he landed, or the order of his stops: the route is yours.');
    else this.say('Where next? ↑ ↓ choose, SPACE go.');
  }
  at(id: string) { const q = this.place(id); return rtus(q.lon, q.lat); }
  legOf(a: string, b: string): [string, string, number, string | string[]] { return (this.p.legs as [string, string, number, string | string[]][]).find(([u, v]) => (u === a && v === b) || (u === b && v === a))!; }
  drawOpts() {
    const g = this.g!; g.clear();
    for (let i = 1; i < this.trip.route.length; i++) { const [ax, ay] = this.at(this.trip.route[i - 1]), [bx, by] = this.at(this.trip.route[i]); g.lineStyle(1.2, 0xffe98a, 1).lineBetween(ax, ay, bx, by); }
    const [x, y] = this.trip.at ? this.at(this.trip.at) : [0, 0];
    this.opts.forEach((o, i) => {
      const on = i === this.sel;
      this.optT[i]?.setText(`${on ? '▶ ' : '   '}${o.label}${o.fly || o.land ? '' : `  +${o.days} day${o.days > 1 ? 's' : ''}`}`).setColor(on ? '#ffe98a' : '#c8d0e0');
      if (o.land) { const [bx, by] = this.at(o.to!); if (on) g.lineStyle(1.4, 0xffffff, 1).strokeCircle(bx, by, 4); return; }
      if (!o.to) return;
      const [bx, by] = this.at(o.to), n = Math.ceil(Math.hypot(bx - x, by - y) / 3);
      for (let k = 1; k < n; k += 2) { const t0 = k / n, t1 = Math.min(1, (k + 1) / n); g.lineStyle(on ? 1 : 0.6, on ? 0xffffff : 0x9fb0d0, on ? 1 : 0.6).lineBetween(x + (bx - x) * t0, y + (by - y) * t0, x + (bx - x) * t1, y + (by - y) * t1); }
    });
    const o = this.opts[this.sel];
    if (o) this.sub.setText(o.land ? `Home by day ${this.p.stars[0]} for three stars` : o.fly ? `Home on day ${half(this.trip.day)}` : `Arrive day ${half(this.trip.day + o.days)} · home by day ${this.p.stars[0]} for three stars`);
  }
  mapStep(dt: number) {
    if (this.moving) return;
    let go = just('a') || just('b');
    if (just('up')) { this.sel = (this.sel + this.opts.length - 1) % this.opts.length; snd.move(); this.drawOpts(); }
    if (just('down')) { this.sel = (this.sel + 1) % this.opts.length; snd.move(); this.drawOpts(); }
    if (AUTO) { // the bot's route: the one that gets home soonest (the level's `botRoute`)
      this.botT += dt; const want = (this.p.botRoute as string[]).find((k) => (k === 'fly' || !this.trip.route.includes(k)) && this.opts.some((o) => (o.fly ? 'fly' : o.to) === k));
      const i = this.opts.findIndex((o) => (o.fly ? 'fly' : o.to) === want); if (i >= 0 && i !== this.sel) { this.sel = i; this.drawOpts(); }
      go = this.botT > 1.2;
    }
    if (go && this.opts[this.sel]) this.depart(this.opts[this.sel]);
  }
  depart(o: Opt) {
    this.moving = true; snd.select();
    if (o.land) { // the plane comes in over the Pacific, and the trip starts where it lands
      const to = o.to!, [bx, by] = this.at(to), dest = this.place(to), plane = img(this, -20, by + 18, 'rt_plane').setScale(S * 0.9); this.hf?.hud(plane);
      this.trip.at = to; this.trip.route = [to]; this.say(`He lands at ${dest.airport || dest.name}.`); snd.whoosh();
      this.tweens.add({ targets: plane, x: bx, y: by - 4, duration: 1500, ease: 'Sine.easeOut', onComplete: () => this.go({ phase: dest.stop || 'map' }) });
      return;
    }
    const from = this.trip.at, [ax, ay] = this.at(from), d0 = this.trip.day;
    if (o.fly) { // the plane goes off the map's west edge, towards home
      const plane = img(this, ax, ay - 4, 'rt_plane').setScale(S * 0.9).setFlipX(true); this.car?.setVisible(false); this.hf?.hud(plane);
      this.say('Home to New Zealand. On the flight, the plan.'); snd.whoosh();
      this.tweens.add({ targets: plane, x: -20, y: ay + 18, duration: 1600, ease: 'Sine.easeIn', onComplete: () => this.go({ phase: 'flight' }) });
      return;
    }
    const to = o.to!, [bx, by] = this.at(to), [, , days, track] = this.legOf(from, to);
    this.trip.route.push(to); this.drawOpts(); this.say(`${this.place(from).name} to ${this.place(to).name}: ${days} day${days > 1 ? 's' : ''} on the road.`);
    this.tweens.addCounter({ from: 0, to: 1, duration: 1400, ease: 'Sine.easeInOut', onUpdate: (tw) => { const k = tw.getValue() ?? 0; this.car?.setPosition(ax + (bx - ax) * k, ay - 4 + (by - ay) * k); this.trip.day = d0 + Math.round(days * k * 2) / 2; this.clock(); },
      onComplete: () => this.time.delayedCall(300, () => this.drive(from, to, track)) });
  }
  /**
   * Drives a leg in the ride scene, which hands its result back here (Ride.ts, `Leg`). Every leg is driven once, as one
   * drive: a long leg crosses two kinds of country (`legs`' fourth item, in the order met going east), and `join` lays
   * their roads end to end in the order they are met, so the scenery changes along the way. Each stretch is played the same
   * way round whichever way the leg is driven, so both orders of the trip are the same drive.
   */
  drive(from: string, to: string, track: string | string[]) {
    const trip = this.trip, def = this.def, dest = this.place(to), [a] = this.legOf(from, to), segs = [track].flat();
    if (a !== from) segs.reverse();
    const tr = join(segs.map((k) => this.p.tracks[k]), this.p.junction);
    const leg: Leg = {
      hud: `DAY ${half(trip.day)}`, intro: `${this.place(from).name} → ${dest.name}: ${tr.name}`,
      done: (sc2, r) => {
        const over = Math.max(0, Math.ceil((r.secs - r.par) / 10)), cost = (r.spills + r.faults + over) * 0.5, n = (k: number, w: string) => `${k} ${w}${k > 1 ? 's' : ''}`;
        const t2: Trip = { ...trip, at: to, day: trip.day + cost, spills: trip.spills + r.spills, faults: trip.faults + r.faults, overs: trip.overs + over, cards: trip.cards + r.cards, cardsOf: trip.cardsOf + r.cardsOf, egg: trip.egg || r.egg };
        const bad = [r.spills && n(r.spills, 'spill'), r.faults && `${n(r.faults, 'ticket')} or tow${r.faults > 1 ? 's' : ''}`].filter(Boolean);
        t2.news = `The drive: ${bad.length ? bad.join(', ') : 'clean'}${over ? `, ${over * 10} s over par` : ', inside par'}${r.cardsOf ? `, ${r.cards} of ${r.cardsOf} postcards` : ''}${cost ? ` (+${half(cost)} day${cost > 1 ? 's' : ''})` : ''}.`;
        sc2.scene.start('RoadTrip', { def, trip: t2, phase: dest.stop && !t2.done.includes(to) ? dest.stop : t2.done.length >= 2 ? 'flight' : 'map' }); // once both stops are made, a drive to an airport ends in the flight home
      },
    };
    this.scene.start('Ride', { def: { ...def, mechanic: 'ride', params: { ...tr, leg } } });
  }
  go(d: { phase: Phase }) { this.cameras.main.fadeOut(300, 5, 6, 12); this.time.delayedCall(320, () => this.scene.start('RoadTrip', { def: this.def, trip: this.trip, phase: d.phase })); }
  /** A stop is over: a day is spent, and the map comes back. */
  stopDone(id: string) { if (this.out) return; this.out = true; this.trip.done.push(id); this.trip.day += this.p.stopDays; this.clock(); this.time.delayedCall(AUTO ? 600 : 300, () => this.go({ phase: 'map' })); }

  // ---------------------------------------------------------------- the base: kept walking to the gate
  baseCreate() {
    const k = (s: string) => (this.hf ? this.hf.key(s) : s);
    img(this, 0, 0, k('rt_gate_b')).setOrigin(0);
    this.eye = img(this, 0, 0, 'rt_seeglow').setAlpha(0); // a soft glow behind the thing he is looking at: no ring, nothing like a sight
    for (const [key, x, y, label] of [...SPOTS].sort((a, b) => a[1] - b[1])) this.spots.push({ o: img(this, x, y, key).setOrigin(0.5, 1), label, seen: false, k: 0 });
    img(this, 0, 0, k('rt_gate_f')).setOrigin(0);
    this.seeBar = this.add.graphics();
    this.seeI = this.spots.length - 1; // the nearest first: he starts at the far right of the yard
    this.wx = YARD.start;
    this.guard = img(this, this.wx + 18, YARD.feet, 'rt_guard0').setOrigin(0.5, 1).setFlipX(true);
    this.peter = img(this, this.wx, YARD.feet, 'peter0').setOrigin(0.5, 1).setFlipX(true);
    this.mark = T(this, 0, 0, '!', '#ffe98a', 9, '700').setOrigin(0.5, 1).setShadow(0, 1, '#000000', 3).setAlpha(0);
    this.hf?.tag({ peter: this.peter, guard: this.guard });
    this.time.delayedCall(10, () => this.say('He is walked back to the gate. Look around as he goes: ← → choose a thing, hold Space to take it in. When the guard turns (!), let go.'));
  }
  baseStep(dt: number) {
    const B = this.p.base, N = this.spots.length;
    if (this.out) return;
    // the guard: now and then he turns to look at him; a warning first (the !), then the look
    this.glanceT -= dt;
    if (this.glance === 0 && this.glanceT <= 0) { this.glance = 1; this.glanceT = B.warn; this.guard!.setTexture('rt_guard_look'); this.mark!.setAlpha(1); }
    else if (this.glance === 1 && this.glanceT <= 0) { this.glance = 2; this.glanceT = B.look; }
    else if (this.glance === 2 && this.glanceT <= 0) { this.glance = 0; this.glanceT = B.every[0] + this.r() * (B.every[1] - B.every[0]); this.mark!.setAlpha(0); }
    // what he is looking at: ← → choose among the things in plain sight, Space held takes it in
    let step = (just('right') ? 1 : 0) - (just('left') ? 1 : 0), look = held('a');
    if (AUTO) [step, look] = this.baseBot(dt);
    if (step) { this.seeI = (this.seeI + step + N) % N; snd.move(); }
    const s = this.spots[this.seeI], b = s.o.getBounds();
    this.lx = b.centerX; this.ly = b.centerY;
    this.eye!.setPosition(this.lx, this.ly).setDisplaySize(b.width + 22, b.height + 18).setAlpha(s.seen ? 0.35 : look ? 1 : 0.75);
    if (look && this.glance === 2) { this.hurry = B.hurry[1]; for (const q of this.spots) if (!q.seen) q.k = 0; snd.deny(); this.say('He lingers, and the guard hurries him along. Let go of Space when the guard turns.'); this.glance = 0; this.glanceT = B.every[0]; this.mark!.setAlpha(0); }
    for (const q of this.spots) if (q !== s && !q.seen) q.k = Math.max(0, q.k - dt);
    if (!s.seen && look) {
      s.k += dt / B.hold;
      if (s.k >= 1) {
        s.seen = true; this.trip.seen++; snd.pickup(); s.o.setTint(0xfff2b0);
        T(this, b.centerX, b.top - 1, '✓', '#9dff8a', 6, '700').setOrigin(0.5, 1).setShadow(0, 1, '#000000', 2);
        const n = this.trip.seen; this.say(`${s.label}. Seen ${n} of ${N}${n < B.three ? `: ${B.three} for three stars` : ''}.`);
        const next = [...this.spots.keys()].reverse().find((i) => !this.spots[i].seen && i < this.seeI) ?? this.spots.findIndex((q) => !q.seen); if (next >= 0) this.seeI = next; // on to the next thing along
      }
    }
    const g = this.seeBar!; g.clear(); if (!s.seen && s.k > 0) { g.fillStyle(0x000000, 0.55).fillRect(b.centerX - 10, b.bottom + 2, 20, 2.4); g.fillStyle(0xffe98a, 1).fillRect(b.centerX - 9.6, b.bottom + 2.4, 19.2 * Math.min(1, s.k), 1.6); }
    // the walk, at the guard's pace, faster while he is hurried
    this.hurry = Math.max(0, this.hurry - dt);
    const v = B.walk * (this.hurry > 0 ? B.hurry[0] : 1); this.wx = Math.max(YARD.gate, this.wx - v * dt); this.walkT += dt * v / 14;
    const f = Math.floor(this.walkT * 6) % 6, gf = Math.floor(this.walkT * 4) % 4;
    this.peter!.setPosition(this.wx, YARD.feet).setTexture(this.wx > YARD.gate ? 'peterw' + f : 'peter0');
    this.guard!.setPosition(this.wx + 18, YARD.feet); if (this.glance === 0) this.guard!.setTexture(this.wx > YARD.gate ? 'rt_guard' + gf : 'rt_guard0');
    this.mark!.setPosition(this.wx + 18, YARD.feet - 34);
    this.hud.setText(`DAY ${half(this.trip.day)} OF ${this.p.days}`); this.sub.setText(`THINGS SEEN ${this.trip.seen}/${N} · ${B.three} for three stars`);
    this.hf?.set({ x: this.wx, y: YARD.feet - 20, lx: this.lx, ly: this.ly });
    if (this.wx <= YARD.gate) {
      this.peter!.setTexture('peter0'); this.eye!.setAlpha(0); g.clear(); this.say(this.p.base.end);
      const n = this.trip.seen; this.trip.news = `At the gate: ${n} of ${N} things taken in on the way${n >= B.three ? ': three stars for the gate.' : `; ${B.three} would have given three stars.`}`;
      this.stopDone(this.trip.at);
    }
  }
  baseBot(dt: number): [number, boolean] {
    this.botT -= dt;
    const want = [...this.spots.keys()].reverse().find((i) => !this.spots[i].seen); if (want === undefined) return [0, false];
    if (want !== this.seeI) { if (this.botT > 0) return [0, false]; this.botT = 0.2; return [Math.sign(want - this.seeI), false]; }
    return [0, this.glance === 0 && this.glanceT > 0.15];
  }

  // ---------------------------------------------------------------- Minnesota: park in the driveway, and the door opens
  kyCreate() {
    img(this, 0, 0, this.hf ? this.hf.key('rt_street') : 'rt_street').setOrigin(0);
    this.door = img(this, 180.5, 134, 'rt_door').setOrigin(0.5, 1).setScale(S * 0.9, S).setAlpha(0);
    this.sil = img(this, 180.5, 134, 'rt_kysil').setOrigin(0.5, 1).setScale(S * 0.62).setAlpha(0);
    this.carIm = img(this, this.cx, STREET.road, 'rentalcar').setOrigin(0.5, 0.92);
    this.peter = img(this, STREET.stop, STREET.road - 2, 'Wpeter0').setOrigin(0.5, 1).setScale(S * 0.62).setVisible(false);
    this.eng = loop('car'); this.crunch = loop('tyres'); // the drives' engine (audio.ts), and old snow crunching under the tyres
    this.hf?.tag({ car: this.carIm, door: this.door });
  }
  kyStep(dt: number) {
    const K = this.p.ky; if (this.out) return;
    if (this.parkDone) { // he walks up to the door; it opens; the welcome
      this.walkT += dt;
      const t = this.walkT, px = STREET.stop + Math.min(1, t / 1.6) * (180 - STREET.stop) + 4, py = STREET.road - 2 - Math.min(1, t / 1.6) * 22;
      this.peter!.setVisible(t < 2.4).setPosition(px, py).setScale(S * (0.62 - Math.min(1, t / 1.6) * 0.08)).setTexture(t < 1.6 ? 'Wpeterw' + (Math.floor(t * 8) % 6) : 'Wpeter0');
      if (t > 0.9 && this.door!.alpha === 0) { this.tweens.add({ targets: [this.door, this.sil], alpha: 1, duration: 500 }); snd.click(); }
      if (t > 1.2 && !this.trip.met) {
        this.trip.met = true; this.say(K.meet);
        if (!free.on) { save.met['ky-michaelson'] = true; persist(); } toast('Person met: Ky “Rocketman” Michaelson. His card is on the map.');
      }
      if (t > (AUTO ? 3 : 6) && this.cap.text !== K.fact) this.say(K.fact);
      if (t > (AUTO ? 4.5 : 12) || (t > 3 && just('b'))) this.stopDone(this.trip.at);
      return;
    }
    if (this.bump > 0) { this.bump -= dt; if (this.bump <= 0) { this.cx = -24; this.v = 0; this.carIm!.setPosition(this.cx, STREET.road).setAngle(0); } return; }
    let thr = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);
    if (AUTO) { const d = STREET.stop - this.cx, stopAt = (this.v * this.v) / (2 * K.brake); thr = this.v > 0.5 && d < stopAt + 2 ? -1 : d > 1.5 ? (this.v < 34 ? 1 : 0) : d < -1.5 ? -1 : 0; }
    if (thr > 0) this.v += K.accel * dt; else if (thr < 0) this.v = this.v > 0.3 ? Math.max(0, this.v - K.brake * dt) : Math.max(-K.back, this.v - K.accel * 0.4 * dt);
    else this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), K.roll * dt);
    this.cx += this.v * dt; this.carIm!.setPosition(this.cx, STREET.road);
    const sp = Math.abs(this.v) / 132; // the ride's top speed (Ride.ts VMAX), so the engine is geared as on the road
    this.eng?.set(thr > 0 && this.v > -0.3 ? 1 : thr < 0 && this.v < 0.3 ? 0.5 : 0, sp); this.crunch?.set(Math.min(1, Math.abs(this.v) / 8) * 0.9, 1.05); // under throttle, backing up, idling under the brake; the crunch rises from a crawl
    if (this.cx + 19 >= STREET.bank + 4) { // into the snowbank
      this.trip.park++; this.bump = 1; this.v = 0; snd.crash(); this.carIm!.setAngle(-3); this.hf ? this.hf.shake(0.5) : this.cameras.main.shake(200, 0.005);
      this.say('Into the snowbank. Back to the corner: brake earlier, the snow is slick.');
    }
    const ok = Math.abs(this.cx - STREET.stop) <= K.tol && Math.abs(this.v) < 1.5;
    this.parked = ok ? this.parked + dt : 0;
    this.sub.setText(ok ? 'Parked…' : `Stop between the orange stakes${this.trip.park ? ` · ${this.trip.park} in the snowbank` : ''}`);
    if (this.parked > 0.5) { this.parkDone = true; this.v = 0; this.eng?.stop(); this.crunch?.stop(); snd.select(); /* parked: the engine is switched off before he gets out */ this.peter!.setVisible(true); this.walkT = 0; this.say('Parked. He walks up to the door.'); }
    this.hf?.set({ x: this.cx, y: STREET.road - 8, v: this.v });
  }

  // ---------------------------------------------------------------- the flight home: the plan on a napkin
  flightCreate() {
    img(this, 0, 0, this.hf ? this.hf.key('rt_cabin') : 'rt_cabin').setOrigin(0);
    this.belt = this.add.graphics();
    this.g = this.add.graphics();
    this.figs = NAPKIN_FIGS.map((f) => along(f.pts, 1.2));
    T(this, NAPKIN.x + 8, NAPKIN.y + 6, 'THE PLAN', '#23409a', 5.4, '700').setAngle(-2);
    this.labels = NAPKIN_FIGS.map((f) => T(this, f.at[0], f.at[1], f.label, '#23409a', 3.8, '600').setOrigin(0.5).setAngle(-1.5).setAlpha(0));
    this.hf?.tag({ g: this.g });
  }
  flightStep(dt: number) {
    const F = this.p.napkin;
    if (this.out) return;
    if (this.fig >= this.figs.length) { this.endT += dt; if (this.endT > (AUTO ? 2 : 5) || (this.endT > 1.5 && just('b'))) this.end(); this.drawNapkin(); return; }
    // the seatbelt sign, then a bump: the tray jolts, and a pen pressed to the napkin jumps with it
    this.bumpT -= dt;
    if (this.warn === 0 && this.bumpT <= F.warn) { this.warn = 1; snd.tick(); }
    if (this.bumpT <= 0 && this.shake <= 0) { this.shake = F.bump; this.hf?.shake(0.35); }
    if (this.shake > 0) { this.shake -= dt; if (this.shake <= 0) { this.warn = 0; this.bumpT = F.every[0] + this.r() * (F.every[1] - F.every[0]); } }
    let ix = (held('right') ? 1 : 0) - (held('left') ? 1 : 0), iy = (held('down') ? 1 : 0) - (held('up') ? 1 : 0), pen = held('a');
    const speed = (F.speed as [number, number])[this.down ? 1 : 0], ptr = (this.ptr ??= new PointerTool(this)); // the mouse, a finger or a pencil as well (pointer.ts), only on the flight
    ptr.keys(ix, iy); if (ptr.on) [ix, iy] = ptr.aim(this.tip, speed); pen = pen || ptr.down;
    if (AUTO) [ix, iy, pen] = this.warn ? (this.bot = [], [0, 0, false]) : steerBot(this, this.tip, dt, () => this.flightPlan());
    const [ox, oy] = steerTip(this.tip, ix, iy, speed, dt, NAPKIN.box);
    if (this.shake > 0) { const j = F.jolt; this.tip.x = Phaser.Math.Clamp(this.tip.x + (this.r() - 0.5) * j, NAPKIN.box[0], NAPKIN.box[2]); this.tip.y = Phaser.Math.Clamp(this.tip.y + (this.r() - 0.5) * j, NAPKIN.box[1], NAPKIN.box[3]); }
    if (pen && !this.down) { this.down = true; this.stroke = [[this.tip.x, this.tip.y]]; }
    else if (!pen && this.down) this.penUp();
    if (this.down) { const d = Math.hypot(this.tip.x - ox, this.tip.y - oy), n = Math.ceil(d / 0.6); for (let i = 1; i <= n; i++) this.stroke.push([ox + ((this.tip.x - ox) * i) / n, oy + ((this.tip.y - oy) * i) / n]); }
    this.sub.setText(`TRACED ${this.fig}/${this.figs.length}${this.warn ? ' · SEATBELT SIGN ON' : ''}`);
    this.drawNapkin();
  }
  penUp() {
    this.down = false; const s = this.stroke; this.stroke = []; const fig = this.figs[this.fig];
    if (s.length < 2 || !fig) return;
    if (stray(fig, s)) { snd.dud(); this.say('That line is nowhere near the dotted figure: crossed out. Trace along the dots.'); return; }
    this.strokes.push(s); this.inks.push(s);
    const sc = traceScore(fig, this.strokes);
    if (sc.cover >= 0.88) {
      this.accs.push(sc.acc); this.strokes = []; snd.pickup();
      this.tweens.add({ targets: this.labels[this.fig], alpha: 1, duration: 500 });
      this.fig++;
      if (this.fig >= this.figs.length) this.say(this.p.napkin.done);
      else this.say(this.p.napkin.next);
    } else this.say(`Traced ${Math.round(sc.cover * 100)}% of it: keep going along the dots.`);
  }
  /** The bot traces the first stretch of the figure that has no ink near it yet. */
  flightPlan(): Move[] {
    const fig = this.figs[this.fig]; if (!fig || this.down) return [];
    const all = this.strokes.flat(), i0 = fig.findIndex(([x, y]) => !nearAny(all, x, y, 2.4)); if (i0 < 0) return [];
    const run = fig.slice(Math.max(0, i0 - 1));
    return [{ to: run[0], pen: false }, ...run.map((q) => ({ to: q, pen: true })), { to: [run[run.length - 1][0] + 4, run[run.length - 1][1] + 6], pen: false }];
  }
  drawNapkin() {
    const g = this.g!; g.clear();
    const ink = (pts: Pt[], a = 1) => { if (pts.length < 2) return; g.lineStyle(0.8, 0x23409a, a).beginPath().moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.strokePath(); };
    if (this.fig >= 1) for (let x = NAPKIN.box[0] + 50; x < NAPKIN.box[2] - 2; x += 4) g.lineStyle(0.5, 0x23409a, 0.7).lineBetween(x, SPACE_Y, x + 2, SPACE_Y); // where space begins, dashed
    const fig = this.figs[this.fig]; if (fig) for (let i = 0; i < fig.length; i += 2) g.fillStyle(0x8a8a9a, 0.8).fillCircle(fig[i][0], fig[i][1], 0.4);
    for (const s of this.inks) ink(s); ink(this.stroke);
    // the pen: a ballpoint held at an angle, its tip at the cursor
    const { x, y } = this.tip, lift = this.down ? 0 : 1.6;
    g.lineStyle(1.6, 0x1c2030, 1).lineBetween(x + 1.2 + lift, y - 1.2 - lift, x + 12 + lift, y - 12 - lift); g.lineStyle(1.1, 0xd8dce4, 1).lineBetween(x + 0.4 + lift, y - 0.4 - lift, x + 1.6 + lift, y - 1.6 - lift);
    if (this.down) g.fillStyle(0x23409a, 1).fillCircle(x, y, 0.5);
    const b = this.belt!; b.clear(); const on = this.warn > 0 || this.shake > 0; // the seatbelt sign
    b.fillStyle(on ? 0xffb02e : 0x2a2c34, 1).fillRoundedRect(272, 8, 30, 8, 1.6); if (on) { b.fillStyle(0xffe6a8, 0.25).fillCircle(287, 12, 12); }
    b.fillStyle(on ? 0x14161e : 0x4a4c56, 1).fillCircle(280, 12, 1.4).fillRect(283, 10.6, 14, 1).fillRect(283, 12.6, 14, 1);
    this.hf?.set({ x, y, down: this.down ? 1 : 0, belt: on ? 1 : 0 });
  }

  // ---------------------------------------------------------------- the end: one result card
  end() {
    if (this.ended) return; this.ended = true; this.out = true;
    const p = this.p, tr = this.trip, acc = this.accs.length ? this.accs.reduce((a, b) => a + b, 0) / this.accs.length : 0;
    const parts: [string, number][] = [
      ['the clock', tr.day <= p.stars[0] ? 3 : tr.day <= p.stars[1] ? 2 : 1], ['the drives', tr.spills + tr.faults === 0 ? 3 : tr.spills + tr.faults <= 2 ? 2 : 1],
      ['the gate', tr.seen >= p.base.three ? 3 : tr.seen >= 2 ? 2 : 1], ['the driveway', tr.park === 0 ? 3 : tr.park === 1 ? 2 : 1], ['the napkin', acc >= 0.85 ? 3 : acc >= 0.7 ? 2 : 1],
    ];
    const stars = Math.min(...parts.map(([, s]) => s)), weak = parts.filter(([, s]) => s < 3).map(([k]) => k);
    const route = tr.route.map((id) => this.place(id).name.replace(/^THE /, 'the ').toLowerCase().replace(/(^|\s)\w/g, (m) => m.toUpperCase()).replace(/^The /, 'the ')).join(' → ');
    finish(this, this.def, {
      success: true, stars, egg: tr.egg, title: 'The napkin',
      text: `${tr.day > p.days ? 'The few weeks ran out. ' : ''}Home on day ${half(tr.day)} of ${p.days}, by way of ${route}. ${tr.spills ? `${tr.spills} spill${tr.spills > 1 ? 's' : ''}` : 'No spills'}${tr.faults ? `, ${tr.faults} ticket${tr.faults > 1 ? 's' : ''} or tow${tr.faults > 1 ? 's' : ''}` : ''} on the road${tr.cardsOf ? ` and ${tr.cards} of ${tr.cardsOf} postcards picked up` : ''}; ${this.places.some((q) => q.stop === 'base' && tr.done.includes(q.id)) ? `${tr.seen} of ${SPOTS.length} things seen on the way to the gate (${p.base.three} for three stars)` : 'no visit to the base'}; ${tr.park ? `${tr.park} run${tr.park > 1 ? 's' : ''} into the snowbank; ` : ''}the plan traced ${Math.round(acc * 100)}% on the line.${weak.length ? ` Stars are the worst of the parts: ${weak.join(', ')} held this one back.` : ''}`,
    });
  }

  update(_t: number, dms: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, dms / 1000); this.t += dt;
    if (this.phase === 'map') this.mapStep(dt); else if (this.phase === 'base') this.baseStep(dt); else if (this.phase === 'ky') this.kyStep(dt); else this.flightStep(dt);
  }
}
