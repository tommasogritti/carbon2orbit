import Phaser from 'phaser';
import { T, img, fix, W } from '../core';
import { S } from '../art';
import { snd } from '../audio';

// What happens on the road in a road trip's drive (the rocket pilgrimage, spec §10.25), beyond the ride's own hazards
// (deer and burros, black ice, sand, hills): a fuel gauge and gas stations, road works with a flagger, a slow truck
// and passing lanes, small towns with a speed limit, a train at a level crossing, tumbleweeds, gusts and postcards. The
// ride scene (Ride.ts) makes one of these for a leg (`params.leg`) and asks it, each step, what the driver may do.
// Everything here is the game's own, and the level's `after` says so. A track's `events` are [kind, x, ...]:
//   ['gas', x]               a station: stop in its bay to fill up (the car's middle from x to x + 30: the car between the white lines)
//   ['works', x, w]          road works from x for w units, the flagger at x: STOP and SLOW in turn. Past the flagger on
//                            STOP, or through the works over 36 mph, is a ticket
//   ['truck', x, speed, off] a slow truck that pulls away at `speed` as the car comes near, and turns off the road at `off`;
//                            it can be passed only in a passing lane
//   ['passing', x, w]        a passing lane
//   ['town', x, w, lim]      a small town: over `lim` anywhere in it, and the patrol car pulls him over (once a town)
//   ['train', x]             a level crossing: the lights flash and the barrier comes down as the car nears; wait for the train
//   ['card', x, h]           a postcard, h units above the road (some only reached by flying a crest)
//   ['weed', x]              a tumbleweed that rolls out as the car comes near: it slows the car, nothing worse
//   ['wind', x, w]           gusts against the car: it pulls less hard
//   ['sign', x, key]         a sign and nothing more (a crest ahead)
// and `fuel: [start, seconds]`: the tank at the start (0 to 1), and how long a full one lasts at full throttle.
// A ticket or a tow is a fault: half a day on the trip's clock, as a spill is.

type Ev = (string | number)[];
type Img = Phaser.GameObjects.Image;
export interface RoadHost extends Phaser.Scene { x: number; y: number; v: number; air: boolean; len: number; ground(x: number): number; slope(x: number): number; say(s: string): void; spill(why: string): void }
/** The gas bay's length; the speed (px/s) allowed through road works; how near the car comes before the crossing closes, and the crossing's timings (s). */
const BAY = 30, WORKS_LIM = 60, XING_AT = 330, XING = { down: 0.8, train: 1.3, wagons: 9, every: 0.38, up: 5.2, open: 5.9 };
const MPH = 0.6, AXLE = [8, 46, 71]; // the truck's axles, from its back (texture units = world units)
type Xing = { x: number; t: number; on: boolean; post: Img; arm: Img; car: Img; n: number };

export class RoadEvents {
  fuel = 1; burn = 0; faults = 0; cards = 0; cardsOf = 0; filling = 0; still = 0; tow = 0; low = false; t = 0; px = 0;
  gas: { x: number; done: boolean }[] = [];
  works: { x: number; w: number; o: Img; stop: boolean; t: number; on: boolean; fined: boolean }[] = [];
  truck?: { x: number; s: number; off: number; o: Img; go: boolean; passed: boolean };
  lanes: [number, number][] = [];
  towns: { x: number; w: number; lim: number; fined: boolean; cop: Img }[] = [];
  trains: Xing[] = [];
  items: { x: number; y: number; o: Img }[] = [];
  weeds: { x: number; o: Img; go: boolean; hit: boolean }[] = [];
  winds: [number, number][] = []; inWind = false; gust?: Phaser.GameObjects.Particles.ParticleEmitter;
  info?: Phaser.GameObjects.Text; bar?: Phaser.GameObjects.Graphics;
  constructor(readonly s: RoadHost, p: any, deco: Img[]) {
    const g = (x: number) => s.ground(x), put = (x: number, key: string, depth = 1) => { const o = img(s, x, g(x), key).setOrigin(0.5, 1).setDepth(depth); deco.push(o); return o; };
    const paint = s.add.graphics().setDepth(1); this.px = s.x;
    if (p.fuel) { this.fuel = p.fuel[0]; this.burn = 1 / p.fuel[1]; }
    for (const e of (p.events || []) as Ev[]) {
      const [k, x, a, b] = e as [string, number, number, number];
      if (k === 'gas') { this.gas.push({ x, done: false }); deco.push(img(s, x + BAY / 2 + 8, g(x + BAY / 2) - 2, 'rt_gas').setOrigin(0.5, 1).setDepth(-1)); put(x - 170, 'rt_gas_sign'); for (const lx of [x - 22, x + BAY + 22]) paint.lineStyle(0.8, 0xf4f4f0, 0.9).lineBetween(lx, g(lx) + 0.2, lx + 2, g(lx) + 3); }
      if (k === 'works') {
        const o = put(x, 'rt_flag_stop', 2.5); put(x - 190, 'rt_works_sign');
        for (let q = x + 14; q < x + a; q += 24) put(q, 'rt_cone', 2.4);
        this.works.push({ x, w: a, o, stop: true, t: 0, on: false, fined: false });
      }
      if (k === 'truck') { const o = img(s, x, g(x), 'rt_truck').setOrigin(AXLE[0] / 78, 27.6 / 28).setDepth(3.8); deco.push(o); this.truck = { x, s: a, off: b, o, go: false, passed: false }; this.seat(this.truck); }
      if (k === 'passing') { this.lanes.push([x, x + a]); put(x - 40, 'rt_passing'); put(x + a - 60, 'rt_passing_end'); paint.lineStyle(0.6, 0xf4f4f0, 0.8); for (let q = x; q < x + a; q += 12) paint.lineBetween(q, g(q) + 2.2, q + 6, g(q + 6) + 2.2); }
      if (k === 'town') {
        for (let tx = x + 24; tx < x + a - 100; tx += 124) deco.push(img(s, tx, g(tx) - 3, 'rt_town').setOrigin(0, 1).setDepth(-1));
        put(x, 'rt_limit'); put(x + a, 'rt_limit_end');
        const cop = img(s, x + a * 0.7, g(x + a * 0.7) - 4, 'rt_patrol').setOrigin(0.5, 1).setDepth(-0.5); deco.push(cop);
        this.towns.push({ x, w: a, lim: b, fined: false, cop });
      }
      if (k === 'train') {
        paint.fillStyle(0x2a2620, 0.9).fillRect(x - 5, g(x) - 0.2, 10, 3.6); paint.lineStyle(0.7, 0xb8bcc4, 1).lineBetween(x - 3.6, g(x) + 0.3, x - 3.6, g(x) + 3.4).lineBetween(x + 3.6, g(x) + 0.3, x + 3.6, g(x) + 3.4); // the rails across the road
        const post = put(x - 16, 'rt_xing', 2.3), arm = img(s, x - 16, g(x - 16) - 17, 'rt_arm').setOrigin(0.05, 0.5).setDepth(2.4).setRotation(-1.45), car = img(s, x, g(x) + 2, 'rt_loco').setOrigin(0.5, 1).setDepth(3.5).setVisible(false);
        deco.push(arm, car); put(x - 230, 'rt_xing');
        this.trains.push({ x, t: 0, on: false, post, arm, car, n: -1 });
      }
      if (k === 'card') { const o = img(s, x, g(x) - a, 'rt_postcard').setDepth(3); s.tweens.add({ targets: o, y: o.y - 2, angle: 6, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); this.items.push({ x, y: o.y, o }); this.cardsOf++; }
      if (k === 'weed') { const o = img(s, x, g(x) - 4, 'rt_weed').setDepth(3.9); this.weeds.push({ x, o, go: false, hit: false }); }
      if (k === 'wind') { this.winds.push([x, x + a]); put(x - 90, 'rt_windsign'); }
      if (k === 'sign') put(x, String(a));
    }
    if (this.winds.length) { const cam = s.cameras.main; this.gust = s.add.particles(0, 0, 'puff', { x: { onEmit: () => cam.worldView.x + W + 6 } as any, y: { onEmit: () => cam.worldView.y + 40 + Math.random() * 110 } as any, lifespan: 1400, speedX: { min: -320, max: -220 }, speedY: { min: -10, max: 10 }, scaleX: S * 2.4, scaleY: S * 0.12, alpha: { start: 0.35, end: 0 }, tint: 0xf4ead8, frequency: 40, emitting: false }).setDepth(6); }
  }
  /** Whether this stretch has anything to show under the ride's read-out. */
  shows() { return !!(this.burn || this.cardsOf || this.towns.length || this.works.length); }
  /** The fuel gauge, the postcards and the limit, under the ride's own read-out. */
  hud() {
    if (!this.shows()) return;
    if (this.burn) { fix(T(this.s, 9, 17, 'FUEL', '#ffffff', 4.6, '700')).setDepth(11); this.bar = fix(this.s.add.graphics()).setDepth(11); }
    this.info = fix(T(this.s, this.burn ? 52 : 9, 17, '', '#ffe98a', 4.6, '700')).setDepth(11);
  }
  /** Sets the truck on its wheels: tilted to the road under its first and last axles, and lifted so that no wheel sinks into a crest. */
  seat(tr: { x: number; o: Img }) {
    const g = (x: number) => this.s.ground(x), [r, m, f] = AXLE.map((a) => tr.x + a), rot = Math.atan2(g(f) - g(r), f - r), line = (x: number) => g(r) + Math.tan(rot) * (x - r);
    const lift = Math.max(0, line(m) - g(m), line(f) - g(f));
    tr.o.setPosition(r, g(r) - lift).setRotation(rot);
  }
  inLane(x: number) { return this.lanes.some(([a, b]) => x > a && x < b); }
  town(x: number) { return this.towns.find((q) => x > q.x && x < q.x + q.w); }
  fault(why: string) { this.faults++; snd.deny(); this.s.say(why); }
  /** One step, before the ride moves the car: the throttle it may have. `thr` is the driver's (or the bot's). */
  before(dt: number, thr: number): number {
    const s = this.s, x = s.x, px = this.px; this.t += dt; this.px = x;
    if (this.tow > 0) { this.tow -= dt; s.v = 0; return 0; }
    if (this.filling > 0) { this.filling -= dt; this.fuel = Math.min(1, this.fuel + dt * 0.5); s.v = 0; if (this.filling <= 0) { snd.select(); s.say('A full tank. Back on the road'); this.low = false; } return 0; }
    if (this.burn) { // the tank: an empty one means a tow to the next station, and half a day
      this.fuel -= dt * this.burn * (0.25 + 0.75 * Math.max(0, thr));
      if (!this.low && this.fuel < 0.25) { this.low = true; snd.alarm(); s.say(this.gas.some((q) => !q.done && q.x > x) ? 'Fuel low: stop at the next gas station' : 'Fuel low'); }
      if (this.fuel <= 0) { this.fuel = 0.4; this.low = false; this.tow = 1.6; this.fault('Out of fuel: a tow, and half a day'); return 0; }
    }
    for (const q of this.gas) { // a station: stop in its bay
      if (q.done || x < q.x || x > q.x + BAY) continue;
      if (Math.abs(s.v) < 3) { this.still += dt; if (this.still > 0.5) { q.done = true; this.still = 0; this.filling = 0.5 + (1 - this.fuel) * 2; snd.click(); s.say('Filling up…'); } } else this.still = 0;
    }
    for (const w of this.works) { // the flagger: STOP and SLOW in turn, starting on STOP as the car comes into view
      if (!w.on && x > w.x - 300) { w.on = true; w.t = 0; }
      if (w.on) { w.t += dt; const stop = w.t % 8 < 3.6; if (stop !== w.stop) { w.stop = stop; w.o.setTexture(stop ? 'rt_flag_stop' : 'rt_flag_slow'); if (!stop && x < w.x) s.say('SLOW: through you go'); } }
      if (!w.fined && w.stop && px + 20 <= w.x && x + 20 > w.x) { w.fined = true; this.fault('Past the flagger on STOP: a ticket, half a day'); }
      if (!w.fined && x > w.x && x < w.x + w.w && Math.abs(s.v) > WORKS_LIM + 2) { w.fined = true; this.fault('Too fast through the road works: a ticket, half a day'); }
    }
    const tw = this.town(x); // a town: the limit, and the patrol car waiting further in
    if (tw && !tw.fined && Math.abs(s.v) > tw.lim + 2) { tw.fined = true; this.fault('Over the limit in town: pulled over, half a day'); s.tweens.add({ targets: tw.cop, alpha: { from: 1, to: 0.55 }, duration: 160, yoyo: true, repeat: 7 }); }
    for (const r of this.trains) { // the crossing: closed from the lights until the train has gone by
      if (!r.on && r.t === 0 && x < r.x && r.x - x < XING_AT) { r.on = true; snd.alarm(); s.say('The crossing lights are flashing: stop'); }
      if (r.on) this.crossing(r, dt);
      if (r.on && r.t < XING.open - 0.2 && x + 20 > r.x - 10 && x < r.x) { if (Math.abs(s.v) > 30) { s.spill('Into the crossing barrier'); return 0; } s.x = Math.min(s.x, r.x - 30); s.v = Math.min(s.v, 0); }
    }
    const wind = this.winds.some(([a, b]) => x > a && x < b);
    if (wind !== this.inWind) { this.inWind = wind; if (this.gust) this.gust.emitting = wind; if (wind) { snd.whoosh(); s.say('Gusts! The car pulls less hard'); } }
    if (wind && thr > 0) thr *= 0.6;
    return thr;
  }
  crossing(r: Xing, dt: number) {
    r.t += dt; const t = r.t;
    r.post.setTexture(t < XING.open ? (Math.floor(t * 2.6) % 2 ? 'rt_xing_l' : 'rt_xing_r') : 'rt_xing');
    r.arm.setRotation(t < XING.down ? -1.45 * (1 - t / XING.down) : t < XING.up ? 0 : t < XING.open ? -1.45 * ((t - XING.up) / (XING.open - XING.up)) : -1.45);
    const n = t >= XING.train && t < XING.up - 0.2 ? Math.min(XING.wagons, Math.floor((t - XING.train) / XING.every)) : -1;
    if (n !== r.n) { r.n = n; r.car.setVisible(n >= 0); if (n === 0) { r.car.setTexture('rt_loco'); snd.horn(); } else if (n > 0) { r.car.setTexture('rt_wagon' + ((n * 7) % 3)); snd.rattle(); } }
    if (n >= 0) r.car.setX(r.x + Math.sin(t * 40) * 0.3);
    if (t >= XING.open) { r.on = false; this.s.say('The train has gone: on you go'); }
  }
  /** After the ride has moved the car: the truck in front, the tumbleweeds, the postcards, and the read-out. */
  after(dt: number) {
    const s = this.s, tr = this.truck;
    if (tr && tr.o.visible) {
      if (!tr.go && s.x > tr.x - 300) tr.go = true;
      if (tr.go && (tr.passed || tr.x - s.x < 300)) tr.x += tr.s * dt; // out of sight ahead, it waits for the car to come up behind it
      if (tr.x > tr.off) { tr.passed = true; tr.off = Infinity; s.tweens.add({ targets: tr.o, alpha: 0, duration: 700, onComplete: () => tr.o.setVisible(false) }); if (s.x < tr.x) s.say('The truck turns off'); }
      this.seat(tr);
      if (!tr.passed) {
        const lane = this.inLane(s.x);
        if (s.x - 20 > tr.x + 78) { tr.passed = true; snd.select(); s.say('Past the truck'); }
        else if (!lane && s.x + 20 > tr.x - 3) {
          if (s.x < tr.x + 20) { s.x = tr.x - 23; s.v = Math.min(s.v, tr.s); } // behind it: no way past here
          else { tr.passed = true; tr.x = Math.min(tr.x, s.x - 20 - 84); s.say('The lane ran out, and the truck slowed to let you in'); } // alongside as the lane ends: the driver lets him in
        }
      }
    }
    for (const w of this.weeds) {
      if (!w.go && s.x > w.x - 240) w.go = true;
      if (w.go && !w.hit) { w.x -= 40 * dt; w.o.setPosition(w.x, s.ground(w.x) - 4 - Math.abs(Math.sin(this.t * 6 + w.x)) * 5).setRotation(w.o.rotation - dt * 5); }
      if (!w.hit && Math.abs(w.x - s.x) < 14 && !s.air) { w.hit = true; s.v *= 0.85; snd.click(); s.tweens.add({ targets: w.o, alpha: 0, y: w.o.y - 16, x: w.o.x - 26, angle: -200, duration: 700 }); s.say('Tumbleweed!'); }
    }
    for (const it of this.items) if (it.o.active && Math.abs(it.x - s.x) < 12 && Math.abs(s.y - 7 - it.y) < 11) { it.o.destroy(); this.cards++; snd.pickup(); s.say(`A postcard (${this.cards} of ${this.cardsOf})`); }
    if (this.info) {
      const tw = this.town(s.x), w = this.works.find((q) => s.x > q.x - 240 && s.x < q.x + q.w), parts = [this.cardsOf ? `POSTCARDS ${this.cards}/${this.cardsOf}` : ''];
      if (tw) parts.push(`LIMIT ${Math.round(tw.lim * MPH)} MPH`); else if (w) parts.push(w.stop && s.x < w.x ? 'FLAGGER: STOP' : `WORKS: UNDER ${Math.round(WORKS_LIM * MPH)} MPH`);
      if (this.filling > 0) parts.push('FILLING UP'); else if (this.tow > 0) parts.push('TOWED');
      this.info.setText(parts.filter(Boolean).join('   '));
    }
    if (this.bar) { const b = this.bar, f = Math.max(0, this.fuel), warn = f < 0.25 && Math.floor(this.t * 3) % 2; b.clear(); b.fillStyle(0x000000, 0.5).fillRect(24, 17.6, 24, 3.4); b.fillStyle(f < 0.25 ? (warn ? 0xffffff : 0xff5a3c) : f < 0.45 ? 0xffc23c : 0x7cd65a, 1).fillRect(24.4, 18, 23.2 * f, 2.6); }
  }
  /** What the bot may do here: a throttle no higher than this (undefined: no say). */
  bot(): number | undefined {
    const s = this.s, x = s.x, v = s.v;
    const stopBy = (at: number) => (at - x < 30 ? (v > 3 ? -1 : 0) : (v * v) / (2 * 110) > at - x - 6 ? -1 : undefined), under = (at: number, L: number) => (v > L && (v * v - L * L) / (2 * 110) > at - x - 6 ? -1 : undefined);
    let out: number | undefined;
    const lim = (n: number | undefined) => { if (n !== undefined) out = out === undefined ? n : Math.min(out, n); };
    for (const q of this.gas) if (!q.done && this.burn && this.fuel < 0.8 && x < q.x + BAY) { const mid = q.x + BAY / 2; if (x > q.x - 4) lim(mid - x < 4 ? (v > 0.5 ? -1 : 0) : v > 16 ? -1 : 0.4); else lim(under(q.x, 14)); }
    for (const w of this.works) { if (x + 20 < w.x) { if (w.stop) lim(stopBy(w.x - 24)); else lim(under(w.x, WORKS_LIM * 0.85)); } else if (x < w.x + w.w) lim(v > WORKS_LIM * 0.85 ? -1 : 0.5); }
    for (const tw of this.towns) { if (x < tw.x) lim(under(tw.x, tw.lim * 0.92)); else if (x < tw.x + tw.w) lim(v > tw.lim * 0.92 ? -1 : 0.6); }
    for (const r of this.trains) if (x < r.x && (r.on || r.x - x < XING_AT + 10) && r.t < XING.open) lim(stopBy(r.x - 32));
    const tr = this.truck; if (tr && !tr.passed && tr.o.visible && !this.inLane(x) && x + 20 > tr.x - 70) lim(v > tr.s ? -1 : 0.4);
    return out;
  }
}
