import Phaser from 'phaser';
import { W, H, T, held, just, finish, img, fix, panel, who, HX } from '../core';
import { D, S, canvasTex, fadeDraw } from '../art';
import type { LevelDef } from '../content';
import { snd, music, stopLoops, loop, Loop } from '../audio';
import { hifi, HiFi } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { driveLook } from '../looks/roadtrip';
import { RoadEvents } from './roadLeg';

const AUTO = new URLSearchParams(location.search).has('auto');
const G = 430, ACC = 150, VMAX = 132, HOP = 128; // px/s², px/s
const KMH = 0.42; // what one px/s reads as on the speedometer
type Zone = { kind: string; x0: number; x1: number; lim?: number; o?: Phaser.GameObjects.Image; gone?: boolean; out?: boolean; step?: number };
/** A ride played as one leg of a longer level (the road trip, RoadTrip.ts): no name plate and no result card; the result goes back to `done`. */
export interface LegResult { spills: number; secs: number; par: number; egg: boolean; faults: number; cards: number; cardsOf: number }
export interface Leg { done: (scene: Phaser.Scene, r: LegResult) => void; hud?: string; intro?: string }
/** A car on black ice (noHop themes): it slides only well over the sign's speed, and a slide is caught by braking; left alone this long, it ends in the ditch. */
const ICE_SLIDE = 1.3, ICE_CAUGHT = 1.12, ICE_SECS = 0.8;
/** A car: how far ahead a deer by the road steps out, and how long it takes; how fast the nose tips in the air; how far off level it may land (a bump over HARD, a spill over FLIP). */
const STEP_AT = 240, STEP_SECS = 1.3, HONK = 300, CAR_TIP = 1.3, CAR_HARD = 0.32, CAR_FLIP = 0.95;
// a car in the air: it leaves the road where the ground curves away faster than gravity can hold it (v² × curvature > G cos slope),
// flies, pitching with its path, and lands: its speed into the ground over CAR_ROUGH is a jolt, over CAR_CRASH a wreck (WRECK s) and a spill.
// A flight that never rises LIFT above the road is the car staying on it.
const CAR_ROUGH = 30, CAR_CRASH = 64, LIFT = 0.6, WRECK = 1.1, CAR_PULL = 0.4;

/**
 * What changes from one riding level to the next: the look of the ground, the backdrop strips, the vehicle, what the
 * hazards are called and drawn as. Hazard behaviour is by kind and shared:
 *   mob   something alive on the track: go through slower than walking pace or hop it
 *   block something solid: hop it
 *   bog   soft ground: drags, unless the grip power-up is on
 *   slick a slippery stretch (black ice): cross it below its speed limit (the zone's fourth number) or spin off
 *   crest a hill (a car): over it above its speed limit (the zone's fourth number, on a sign before it) the car leaves the road and crashes
 *   gap   a break in the ground (set by the terrain itself): jump it
 * A theme with `noHop` has no hop (a car): an animal in the way is honked off, and a crest taken too fast throws it into the air (it leaves the road where the ground falls away faster than gravity holds it).
 */
const THEMES: Record<string, {
  music: string; amb: 'sea' | 'hiss' | 'tyres'; layers: [string, number][]; hifi?: string; vehicle: string; ground: [number, number, number]; goal: string; egg: string;
  art: Record<string, string>; hurt: Record<string, string>; pw: Record<string, { name: string; secs: number; tip: string; vehicle?: string; hop?: number }>;
  title: string; text: (secs: string, crashes: number) => string;
  /** No hop (a car); the speedometer's unit and how many of it one px/s reads as; the flags' and the hazards' own pictures; under what speed a `mob` moves off. */
  noHop?: boolean; unit?: [string, number]; flag?: string; bog?: [number, number]; slick?: [number, number]; mobV?: number; dust?: number;
}> = {
  farm: {
    music: 'mahia', amb: 'sea', layers: [['bg_ride_far', 520], ['bg_ride_mid', 760]], hifi: 'farm', vehicle: 'dirtbike', ground: [0x6fb25a, 0x4f8a45, 0x8a6a3c], goal: 'surveyflag', egg: 'container',
    art: { mob: 'sheep', block: 'stump', bog: 'bog' }, hurt: { mob: 'Sheep on the track! Slow right down, or hop them', block: 'Hit a stump', gap: 'Into the gully!', flip: 'Came down wrong way up' },
    pw: { K: { name: 'KNOBBLY TYRES', secs: 9, tip: 'Knobbly tyres: mud cannot hold you, and they bite for a higher hop', vehicle: 'dirtbike_k', hop: 1.3 } },
    title: 'End of the track', text: (t, c) => `Across the station in ${t} s${c ? `, with ${c} spill${c > 1 ? 's' : ''}` : ' without a spill'}. Past the last fence the land stops, and there is nothing in front of it but ocean.`,
  },
  // The rocket pilgrimage, early 2006 (roadtrip.ts draws it; docs/research/pilgrimage-references.md): a rental car on the
  // roads between, through five kinds of country: the farm country of the plains in late winter, the Mojave, high plains
  // under snowy mountains, red-rock canyon country, and lake country near Minnesota. What happens on each stretch is the
  // track's own (roadLeg.ts).
  prairie: car('prairie', { art: { mob: 'deer' }, hurt: { mob: 'Into a deer on the road! Honk (Space) when one waits by the road' }, bog: [0xdfe6ee, 0xf6f9fc], slick: [0x9fc4e0, 0xe6f4ff], dust: 0xe6ecf2, ground: [0x4a4d55, 0x8c8a74, 0xf2d14a] }),
  mojave: car('mojave', { art: { mob: 'burro' }, hurt: { mob: 'Into a wild burro on the road! Honk (Space) when you see one' }, bog: [0xc9a06a, 0xe8c896], dust: 0xd8bf94, ground: [0x55524e, 0xc8a878, 0xf2d14a] }),
  range: car('range', { art: { mob: 'deer' }, hurt: { mob: 'Into a deer on the road! Honk (Space) when one waits by the road' }, bog: [0xdfe6ee, 0xf6f9fc], slick: [0x9fc4e0, 0xe6f4ff], dust: 0xe0e4e8, ground: [0x4a4d55, 0xa49a7a, 0xf2d14a] }),
  canyon: car('canyon', { art: { mob: 'deer' }, hurt: { mob: 'Into a deer on the road! Honk (Space) when one waits by the road' }, bog: [0xc8805a, 0xe0a07a], dust: 0xd89a70, ground: [0x55524e, 0xc27448, 0xf2d14a] }),
  lakes: car('lakes', { art: { mob: 'deer' }, hurt: { mob: 'Into a deer on the road! Honk (Space) when one waits by the road' }, bog: [0xdfe6ee, 0xf6f9fc], slick: [0x9fc4e0, 0xe6f4ff], dust: 0xe6ecf2, ground: [0x4a4d55, 0xb0aa94, 0xf2d14a] }),
};
/** A rental-car theme: no hop (Space is the horn), mph on the speedometer, mileposts for flags, the exit sign for a goal; an animal on the road is honked off. */
function car(name: string, o: { art: Record<string, string>; hurt: Record<string, string>; bog: [number, number]; slick?: [number, number]; dust: number; ground: [number, number, number] }): (typeof THEMES)[string] {
  return {
    music: 'road', amb: 'tyres', layers: [[`bg_${name}_far`, 520], [`bg_${name}_mid`, 760]], hifi: name, vehicle: 'rentalcar', goal: 'rt_exit', egg: 'airmail', pw: {}, noHop: true, unit: ['mph', 0.6], flag: 'milepost',
    ...o, hurt: { slick: 'Black ice: the slide went on, and off into the ditch', flip: 'Came down wrong way up', crest: 'Too fast over the hill: it flew, and came down too hard', ...o.hurt },
    title: 'On the road', text: (t, c) => `${t} s${c ? `, ${c} spill${c > 1 ? 's' : ''}` : ''}.`,
  };
}

/**
 * A side-on ride over rolling ground. → throttle, ← brake, Space hops; in the air ← → tip the nose so both wheels meet
 * the slope. The level is data: `terrain` control points, `zones` of hazards, `flags` to ride through, a goal.
 */
export class RideScene extends Phaser.Scene {
  def!: LevelDef; p: any; th!: (typeof THEMES)[string]; pts: number[][] = []; len = 0;
  x = 30; y = 0; v = 0; vx = 0; vy = 0; rot = 0; air = false; t = 0; crashes = 0; got = 0; egg = false; secret = false; done = false; stun = 0; safe = 30; power = ''; powerT = 0;
  bike!: Phaser.GameObjects.Image; zones: Zone[] = []; flags: { x: number; name: string; o: Phaser.GameObjects.Image; got: boolean }[] = []; items: { x: number; y: number; kind: string; o: Phaser.GameObjects.Image }[] = [];
  hf?: HiFi; hud!: Phaser.GameObjects.Text; msg!: Phaser.GameObjects.Text; pwT!: Phaser.GameObjects.Text; dust!: Phaser.GameObjects.Particles.ParticleEmitter; eng!: Loop; hits: string[] = [];
  constructor() { super('Ride'); }
  /** The controls panel (H or the ? button): what the keys do right now, in this level and this phase. Shape agreed with core's showHelp. */
  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    const TH = this.th, rows: [string, string][] = [['→', 'Throttle.'], ['←', 'Brake.'], ...(TH.noHop ? [['Space', 'Horn: honk an animal off the road.'] as [string, string]] : [['Space or ↑', 'Hop.'] as [string, string]]), ['← → in the air', 'Tip the vehicle so that both wheels meet the slope.']];
    for (const [code] of (this.p.powerups || []) as [string, number, number][]) if (TH.pw[code]) rows.push(['Pick-up', `${TH.pw[code].tip}. Lasts ${TH.pw[code].secs} seconds.`]);
    if (this.leg) {
      const ev = new Set(((this.p.events || []) as (string | number)[][]).map((e) => e[0])), has = (k: string) => ev.has(k);
      if (has('gas')) rows.push(['← in a gas bay', 'Stop between the white lines to fill up.']);
      return { title: 'Driving', rows, note: [
        'Drive to the exit sign.',
        this.zones.some((z) => z.kind === 'mob') && `A yellow sign warns of ${TH.art.mob === 'deer' ? 'deer: one waits by the road and steps out as you come' : 'wild burros on the road'}. Honk the horn (Space) when you see it and it runs off; drive into it and it is a spill.`,
        this.zones.some((z) => z.kind === 'slick') && 'Black ice is signed with its speed: well over it the car slides; tap ← to catch the slide.',
        this.zones.some((z) => z.kind === 'bog') && 'Sand and drifts across the road drag.',
        this.zones.some((z) => z.kind === 'crest') && 'A hill sign gives the speed for the crest after it. A little over, the car hops off the top and lands with a jolt; well over, it flies and comes down hard enough to crash.',
        has('gas') && 'Watch the fuel gauge: an empty tank means a tow, half a day.',
        has('works') && 'At road works the flagger’s paddle says STOP or SLOW: wait on STOP, go through under 36 mph on SLOW.',
        has('truck') && 'A slow truck can only be passed in a passing lane.',
        has('town') && 'Keep to a town’s speed limit, or the patrol car pulls you over.',
        has('train') && 'Stop at the crossing while the lights flash.',
        has('wind') && 'Gusts push against the car.',
        has('card') && 'Postcards by the road are yours to pick up.',
        `A spill, a ticket or a tow costs half a day on the trip’s clock, and so does every 10 s over the drive’s par of ${this.p.par} s.`,
      ].filter(Boolean).join(' ') };
    }
    return { title: 'Riding', rows, note: `Ride through every ${(this.p.flagWord || 'flag').toLowerCase()} flag to finish. Three stars for no spills inside ${this.p.par} seconds.` };
  }
  /** A drive through two kinds of country: where each lies (RoadTrip.ts `join`); the plain far layers that cross over, and how far they have. */
  parts?: { theme: string; x0: number; x1: number }[]; far?: Phaser.GameObjects.Image[]; mixK = 0; dustOf = -1;
  /** The kind of country at x: its colours and its creatures. */
  country(x: number) { const q = this.parts?.find((u) => x < u.x1); return q ? THEMES[q.theme] : this.th; }
  leg?: Leg; road?: RoadEvents; slide = 0; hornT = 0; lift = 0; wreck = 0; spin = 0; shade?: Phaser.GameObjects.Ellipse;
  /** The horn (a car): an animal within earshot ahead runs off the road. */
  honk() {
    this.hornT = 0.4; snd.carHorn();
    const z = this.zones.find((q) => q.kind === 'mob' && !q.gone && q.x1 - this.x > -4 && q.x0 - this.x < HONK);
    if (!z) return;
    z.gone = true; const o = z.o!; this.tweens.killTweensOf(o);
    this.tweens.add({ targets: o, x: o.x + 30, y: this.ground(o.x + 30) - 9, scale: S * 0.8, alpha: 0, duration: 900, ease: 'Sine.easeIn' });
    this.say(this.th.art.mob === 'deer' ? 'Honk! The deer bounds off' : 'Honk! The burro trots off the road');
  }
  init(d: { def: LevelDef }) { this.def = d.def; this.p = d.def.params; this.leg = this.p.leg; this.road = undefined; this.slide = 0; this.hornT = 0; this.lift = 0; this.wreck = 0; this.th = THEMES[this.p.theme]; this.parts = this.p.parts; this.far = undefined; this.mixK = 0; this.dustOf = -1; this.pts = this.p.terrain; this.len = this.pts[this.pts.length - 1][0]; this.x = 30; this.v = 0; this.air = false; this.t = 0; this.crashes = 0; this.got = 0; this.egg = false; this.secret = false; this.done = false; this.stun = 0; this.safe = 30; this.zones = []; this.flags = []; this.items = []; this.hits = []; this.power = ''; this.powerT = 0; this.rot = 0; }
  /** Height of the ground at x: smooth through the control points, and bottomless inside a gap. */
  ground(x: number): number {
    if ((this.p.gaps as number[][] | undefined)?.some(([a, b]) => x > a && x < b)) return H + 60;
    const p = this.pts; let i = 1; while (i < p.length - 1 && p[i][0] < x) i++;
    const a = p[i - 1], b = p[i], f = Phaser.Math.Clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1), s = f * f * (3 - 2 * f);
    return a[1] + (b[1] - a[1]) * s;
  }
  /** Curvature of the ground at x, positive where it falls away (y grows downward). */
  bend(x: number) { const a = this.ground(x - 2), b = this.ground(x), c = this.ground(x + 2), d = (c - a) / 4; return a > H || c > H ? 0 : (a - 2 * b + c) / 4 / Math.pow(1 + d * d, 1.5); }
  slope(x: number) { const a = this.ground(x - 1.5), b = this.ground(x + 1.5); return a > H || b > H ? 0 : Math.atan2(b - a, 3); }
  inGap(x: number) { return this.ground(x) > H; }
  create() {
    const p = this.p, TH = this.th, LW = this.len;
    stopLoops(); music.play(TH.music); if (TH.noHop) this.eng = loop('car'); else { loop(TH.amb).set(0.5); this.eng = loop('whine'); } // a car's loop has its own tyres and wind
    this.cameras.main.setZoom(D).setBounds(0, 0, LW, H);
    // a theme with a `hifi` look gets the cinematic layer (hifi.ts): its own backdrop and ground, the same ride
    // a drive through two kinds of country (`parts`, joined by RoadTrip.ts) changes its scenery halfway (see `country`)
    const parts = this.parts, look = parts ? driveLook(parts.map((q) => THEMES[q.theme].hifi!)) : LOOKS[TH.hifi || ''];
    const hf = (this.hf = hifi(this, look, { LW, height: (x) => this.ground(x), gaps: p.gaps || [], seam: parts?.[1].x0 })), deco: Phaser.GameObjects.Image[] = [];
    const layer = (key: string, w: number, x: number, d: number) => { const f = (w - W) / (LW - W); return img(this, HX * (1 - f) + x, 0, key).setOrigin(0).setScrollFactor(f, 1).setDepth(d); };
    if (hf) hf.backdrop();
    else if (parts) { // the far hills cross over as the camera passes the middle; the near country is both laid end to end, overlapping by BAND, its seam passing in the middle
      const [A, B] = parts.map((q) => THEMES[q.theme].layers), BAND = 120, [far, mid] = [A[0][0], A[1][0]], [farB, midB] = [B[0][0], B[1][0]];
      for (const [src, side] of [[mid, 'r'], [midB, 'l']] as [string, 'l' | 'r'][]) if (!this.textures.exists(src + '_' + side)) canvasTex(this, src + '_' + side, 760, 180, D, fadeDraw(this, src, 760, 180, side, BAND));
      this.far = [layer(far, 520, 0, -10), layer(farB, 520, 0, -9.5).setAlpha(0)];
      layer(mid + '_r', 2 * 760 - BAND, 0, -9); layer(midB + '_l', 2 * 760 - BAND, 760 - BAND, -8.9);
    } else TH.layers.forEach(([key, w], i) => layer(key, w, 0, -10 + i));
    // the ground: one filled shape, a lighter top edge, a worn line where the bike goes (a look draws its own, from the same heights)
    const g = this.add.graphics().setDepth(0).setVisible(!hf);
    // a drive through two kinds of country goes from one's colours to the other's over 240 units, in 12 runs
    const lerp = (c0: number, c1: number, k: number) => [16, 8, 0].reduce((o, sh) => o | (Math.round(((c0 >> sh) & 255) + (((c1 >> sh) & 255) - ((c0 >> sh) & 255)) * k) << sh), 0);
    const spans: [number, number, [number, number, number]][] = [[0, LW, TH.ground]];
    if (parts) { const [A, B] = parts.map((q) => THEMES[q.theme].ground), x = parts[1].x0, N = 12, BL = 120; spans.splice(0, 1, [0, x - BL, A], ...Array.from({ length: N }, (_, i) => [x - BL + (i * 2 * BL) / N, x - BL + ((i + 1) * 2 * BL) / N, A.map((c, j) => lerp(c, B[j], (i + 0.5) / N))] as [number, number, [number, number, number]]), [x + BL, LW, B]); }
    const flush = (u0: number, u1: number) => { for (const [a0, a1, col] of spans) { const x0 = Math.max(u0, a0), x1 = Math.min(u1, a1); if (x1 > x0) run(x0, x1, col); } };
    const run = (x0: number, x1: number, [top, body, track]: [number, number, number]) => {
      g.fillStyle(body).beginPath().moveTo(x0, H + 4); for (let x = x0; x < x1; x += 4) g.lineTo(x, this.ground(x)); g.lineTo(x1, this.ground(x1)).lineTo(x1, H + 4).closePath().fillPath();
      g.lineStyle(3, top, 1).beginPath().moveTo(x0, this.ground(x0) + 1.2); for (let x = x0 + 4; x < x1; x += 4) g.lineTo(x, this.ground(x) + 1.2); g.lineTo(x1, this.ground(x1) + 1.2).strokePath();
      g.lineStyle(0.8, track, 0.7).beginPath().moveTo(x0, this.ground(x0) + 0.4); for (let x = x0 + 4; x < x1; x += 4) g.lineTo(x, this.ground(x) + 0.4); g.lineTo(x1, this.ground(x1) + 0.4).strokePath();
    };
    let start = 0; // the ground is drawn in runs, broken at each gap; a gap shows water at the bottom
    for (const [a, b] of [...((p.gaps || []) as number[][])].sort((u, w) => u[0] - w[0])) { flush(start, a - 0.01); g.fillStyle(0x2f7fd0, 0.9).fillRect(a, H - 14, b - a, 18); g.fillStyle(0xbfe3ff, 0.6).fillRect(a, H - 14, b - a, 0.8); start = b + 0.01; }
    flush(start, LW);
    for (const [kind, x0, w, lim] of (p.zones || []) as [string, number, number, number?][]) {
      const z: Zone = { kind, x0, x1: x0 + w, lim };
      if (kind === 'crest') deco.push(img(this, x0 - 110, this.ground(x0 - 110), 'rt_crestsign').setOrigin(0.5, 1).setDepth(1)); // a HILL sign with the speed to take it at
      else if (kind === 'bog' || kind === 'slick') { // soft ground, or a slick stretch: drawn on the road itself, in the theme's colours
        const Z = this.country(x0), [deep, spot] = (kind === 'bog' ? Z.bog : Z.slick) || [0x4a3620, 0x7a5a34], drift = kind === 'bog' && !!Z.bog, bg = this.add.graphics().setDepth(1);
        bg.fillStyle(deep, kind === 'slick' ? 0.7 : 0.9).beginPath().moveTo(x0, this.ground(x0)); for (let x = x0; x <= x0 + w; x += 4) bg.lineTo(x, this.ground(x) + 0.4 - (drift ? 2.6 * Math.sin(((x - x0) / w) * Math.PI) : 0)); for (let x = x0 + w; x >= x0; x -= 4) bg.lineTo(x, this.ground(x) + 3.4); bg.closePath().fillPath();
        for (let x = x0 + 5; x < x0 + w; x += 11) bg.fillStyle(spot, 0.9).fillEllipse(x, this.ground(x) + (kind === 'slick' ? 0.6 : 1.6) - (drift ? 2 * Math.sin(((x - x0) / w) * Math.PI) : 0), kind === 'slick' ? 7 : 4, kind === 'slick' ? 0.5 : 1);
        if (kind === 'slick' && lim) deco.push(img(this, x0 - 40, this.ground(x0 - 40), 'rt_icesign').setOrigin(0.5, 1).setDepth(1)); // a sign before it
      }
      else if (kind !== 'crest') deco.push((z.o = img(this, (z.x0 + z.x1) / 2, this.ground((z.x0 + z.x1) / 2), this.country(x0).art[kind] ?? TH.art[kind]).setOrigin(0.5, 1).setDepth(2).setRotation(this.slope((z.x0 + z.x1) / 2))));
      z.out = true;
      if (kind === 'mob' && TH.noHop) { // a car: a yellow sign well before, and a deer waits by the road until the car comes near, then steps out
        deco.push(img(this, x0 - 150, this.ground(x0 - 150), TH.art.mob === 'deer' ? 'rt_deersign' : 'rt_burrosign').setOrigin(0.5, 1).setDepth(1));
        if (TH.art.mob === 'deer') { z.out = false; z.o!.setY(z.o!.y - 7).setScale(S * 0.85).setDepth(0.5).setRotation(0); }
      }
      this.zones.push(z);
    }
    for (const [x, name] of p.flags as [number, string][]) { const o = img(this, x, this.ground(x), TH.flag || 'rideflag').setOrigin(0.2, 1).setDepth(1); deco.push(o); this.flags.push({ x, name, got: false, o }); }
    const solid = (x: number) => { const gp = ((p.gaps || []) as number[][]).find(([a, b]) => x > a && x < b); return this.ground(gp ? gp[0] - 0.5 : x); }; // something hanging over a gully is measured from its lip
    const float = (kind: string, a: number[] | undefined, key: string) => { if (!a) return; const o = img(this, a[0], solid(a[0]) - a[1], key).setDepth(3); this.tweens.add({ targets: o, y: o.y - 3, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); hf?.glow(o, kind.startsWith('pw') ? 0x9fe6ff : 0xffe98a, 2.4, 0.4); this.items.push({ x: a[0], y: o.y, kind, o }); };
    float('egg', p.egg, TH.egg); float('secret', p.secret, 'secret'); for (const [code, x, hgt] of (p.powerups || []) as [string, number, number][]) float('pw:' + code, [x, hgt], 'pw_' + code);
    deco.push(img(this, LW - 40, this.ground(LW - 40), TH.goal).setOrigin(0.5, 1).setDepth(1));
    if (this.leg) this.road = new RoadEvents(this as any, p, deco); // what else happens on this stretch of road (roadLeg.ts)
    this.dust = this.add.particles(0, 0, 'puff', { speedX: { min: -50, max: -10 }, speedY: { min: -30, max: -4 }, lifespan: 420, scale: { start: S * 0.25, end: S * 0.8 }, alpha: { start: 0.55, end: 0 }, tint: TH.dust ?? 0xcdbf9a, frequency: 30, emitting: false }).setDepth(3);
    this.y = this.ground(this.x);
    this.bike = img(this, this.x, this.y, TH.vehicle).setOrigin(0.5, 0.92).setDepth(4);
    if (TH.noHop && !hf) this.shade = this.add.ellipse(0, 0, 28, 3, 0x000000, 0.3).setDepth(3.9).setVisible(false); // its shadow on the road while it flies (HD has its own)
    this.cameras.main.startFollow(this.bike, false, 0.14, 0.1, -46, 26);
    fix(panel(this, 4, 4, this.leg ? 176 : 132, this.road?.shows() ? 24 : 14)).setDepth(10); this.hud = fix(T(this, 9, 6.5, '', '#ffffff', 6.4, '700')).setDepth(11);
    this.road?.hud();
    this.msg = fix(T(this, W / 2, 36, '', '#ffe98a', 9, '700')).setOrigin(0.5).setDepth(11).setShadow(0, 1, '#000000', 3).setAlign('center');
    this.pwT = fix(T(this, 9, 22, '', '#bfe9ff', 5.6, '700')).setDepth(11);
    if (!this.leg) who(this, this.def, W - 104, 4, false, fix);
    this.say(this.leg ? `${this.leg.intro ?? ''}\n→ accelerate · ← brake${this.zones.some((z) => z.kind === 'mob') ? ' · SPACE horn' : ''}` : TH.noHop ? '→ accelerate · ← brake · SPACE horn' : '→ throttle · ← brake · SPACE hop');
    if (hf) { hf.set({ x: this.x, y: this.y, v: 0, air: 0, thr: 0, rot: 0 }); hf.tag({ bike: this.bike }); hf.ready({ props: [this.bike], deco }); }
  }
  say(s: string) { this.msg.setText(s).setAlpha(1); this.tweens.killTweensOf(this.msg); this.tweens.add({ targets: this.msg, alpha: 0, delay: 1500, duration: 400 }); }
  /** A car comes down too hard: it bounces and rolls along the road in dust and sparks, then the spill puts it back before the hill. */
  crashLand(th: number, vn: number) {
    this.air = false; this.y = this.ground(this.x); this.v = Math.max(20, this.vx * Math.cos(th) + this.vy * Math.sin(th)) * 0.7; this.wreck = WRECK; this.spin = 7 + Math.min(6, vn / 20); this.stun = WRECK;
    snd.crash(); this.cameras.main.shake(260, 0.012); this.hf?.shake(0.6);
    this.dust.emitParticleAt(this.x, this.y, 26); this.sparks(this.x, this.y, 18);
    if (this.shade) this.shade.setVisible(false);
  }
  sparks(x: number, y: number, n: number) { const e = this.add.particles(x, y, 'puff', { speedX: { min: -30, max: 120 }, speedY: { min: -90, max: -20 }, gravityY: 320, lifespan: { min: 200, max: 500 }, scale: { start: S * 0.12, end: 0 }, tint: [0xfff2b0, 0xffc04a, 0xff8a2a], blendMode: 'SCREEN', emitting: false }).setDepth(4.5); e.explode(n); this.time.delayedCall(700, () => e.destroy()); }
  wrecking(dt: number) {
    this.t += dt; this.wreck -= dt; const k = this.wreck / WRECK;
    this.v = Math.max(0, this.v - 110 * dt); this.x += this.v * dt; const gy = this.ground(this.x);
    this.rot += this.spin * k * dt; this.y = gy - Math.abs(Math.sin((1 - k) * Math.PI * 3)) * 7 * k; // it rolls, and bounces lower each time
    if (this.v > 8 && Math.random() < 0.5) { this.dust.emitParticleAt(this.x, gy, 2); if (Math.random() < 0.4) this.sparks(this.x, gy, 3); }
    const o = this.bike, e = (Math.abs(o.displayWidth * Math.sin(this.rot)) + Math.abs(o.displayHeight * Math.cos(this.rot))) / 2; // turning about its middle, its lowest corner on the road
    o.setOrigin(0.5, 0.5).setPosition(this.x, this.y - e).setRotation(this.rot); this.dust.emitting = false; this.eng.set(0.1, 0);
    this.hf?.set({ x: this.x, y: this.y, v: this.v, air: 0, thr: 0, rot: this.rot }); this.road?.after(dt);
    if (this.wreck <= 0) this.spill(this.th.hurt.crest);
  }
  spill(why: string) {
    if (this.done) return;
    this.crashes++; this.hits.push(why + '@' + Math.round(this.x)); snd.crash(); this.say(why); this.cameras.main.shake(180, 0.006); this.cameras.main.flash(120, 255, 255, 255);
    this.x = this.safe; this.y = this.ground(this.x); this.v = 0; this.air = false; this.wreck = 0; this.lift = 0; this.bike?.setOrigin(0.5, 0.92); this.slide = 0; this.rot = this.slope(this.x); this.stun = 0.5;
  }
  bot() {
    let thr = 1, hop = false, lean = 0; const v = this.v, honk = false;
    if (this.air) { const want = this.slope(this.x + this.vx * 0.22); lean = Math.abs(want - this.rot) > 0.08 ? Math.sign(want - this.rot) : 0; return { thr, hop, lean, honk }; }
    if (this.th.noHop) { // a car: brake in time for whatever has to be crossed slowly, and hold under its limit across it
      for (const z of this.zones) {
        if (z.gone || (z.kind !== 'crest' && z.kind !== 'slick')) continue;
        const L = (z.lim ?? 60) * (z.kind === 'crest' ? 0.88 : 0.8), k = z.x0 - this.x;
        if (this.x > z.x1 || k > 220) continue;
        if (k <= 0) { thr = v > L ? -1 : v < L * 0.8 ? 1 : 0; break; }
        if (v > L && (v * v - L * L) / (2 * 120) > k - 6) { thr = -1; break; }
      }
      const r = this.road?.bot(); if (r !== undefined) thr = Math.min(thr, r);
      const honk = this.zones.some((z) => z.kind === 'mob' && !z.gone && z.x0 - this.x < 220 && z.x0 - this.x > 0);
      return { thr, hop, lean, honk };
    }
    for (const z of this.zones) {
      if (z.gone || z.kind === 'bog') continue; const k = z.x0 - this.x; if (k < -6 || k > 90) continue;
      const air = (2 * HOP) / G, reach = v * air; // how far a hop carries
      if (reach > z.x1 - z.x0 + 20) { if (k < Math.max(4, (reach - (z.x1 - z.x0)) / 2 - 2) && k > -2) hop = true; } else thr = 1; // too slow to clear it: keep building speed
    }
    for (const [a] of (this.p.gaps || []) as number[][]) { const k = a - this.x; if (k < 9 && k > -1) hop = true; } // off the lip
    return { thr, hop, lean };
  }
  update(_t: number, dms: number) {
    if (this.done) return;
    const dt = Math.min(0.04, dms / 1000), TH = this.th; this.t += dt; this.stun = Math.max(0, this.stun - dt);
    if (this.wreck > 0) return this.wrecking(dt);
    const b: { thr: number; hop: boolean; lean: number; honk?: boolean } = AUTO ? this.bot() : { honk: !!TH.noHop && just('a'), thr: (held('right') ? 1 : 0) - (held('left') ? 1 : 0), hop: !TH.noHop && (just('a') || just('up')), lean: (held('right') ? 1 : 0) - (held('left') ? 1 : 0) };
    if (this.stun > 0) { b.thr = 0; b.hop = false; }
    this.hornT = Math.max(0, this.hornT - dt);
    if (b.honk && this.hornT <= 0) this.honk();
    if (this.road) b.thr = this.road.before(dt, b.thr);
    const ice = TH.noHop && !this.air ? this.zones.find((z) => z.kind === 'slick' && this.x > z.x0 && this.x < z.x1) : undefined;
    if (!ice) this.slide = 0;
    else if (this.slide > 0) { // sliding on black ice: braking catches it; left alone, it ends in the ditch
      if (b.thr < 0) { this.v = Math.max(0, this.v - 95 * dt); this.slide = Math.max(0.01, this.slide - dt); if (this.v <= (ice.lim ?? 60) * ICE_CAUGHT) { this.slide = 0; snd.select(); this.say('Caught it'); } }
      else if ((this.slide += dt) > ICE_SECS) { this.slide = 0; return this.spill(TH.hurt.slick); }
      b.thr = Math.min(b.thr, 0) * 0.4; // on ice the brakes bite gently, and the throttle does nothing
    } else if (Math.abs(this.v) > (ice.lim ?? 60) * ICE_SLIDE) { this.slide = 0.01; snd.hurt(); this.say('Sliding on the ice! Tap ← to catch it'); }
    if (this.power) { this.powerT -= dt; if (this.powerT <= 0) { this.power = ''; this.pwT.setText(''); this.bike.setTexture(TH.vehicle); snd.powerEnd(); } else this.pwT.setText(`${TH.pw[this.power].name} ${'▮'.repeat(Math.ceil(this.powerT))}`); }
    const bog = !this.air && this.power !== 'K' && this.zones.some((z) => z.kind === 'bog' && this.x > z.x0 && this.x < z.x1);
    if (!this.air) {
      const th = this.slope(this.x);
      this.v += (b.thr * ACC * (bog ? 0.55 : 1) + G * Math.sin(th) * (TH.noHop ? CAR_PULL : 0.8) - this.v * (bog ? 2.6 : 0.5) - Math.sign(this.v) * 6) * dt;
      this.v = Phaser.Math.Clamp(this.v, -40, VMAX);
      const nx = this.x + this.v * Math.cos(th) * dt, ng = this.ground(nx);
      this.vx = this.v * Math.cos(th); this.vy = this.v * Math.sin(th);
      const fly = this.y + this.vy * dt + 0.5 * G * dt * dt; // where a thrown bike would be: above the ground means the ground has fallen away
      if (b.hop) { this.air = true; this.vy -= HOP * (TH.pw[this.power]?.hop || 1); snd.jump(); }
      else if (ng > H || ng - fly > 0.9 || (TH.noHop && this.v * this.v * this.bend(this.x) > G * Math.cos(th))) { this.air = true; this.lift = 0; } // a car goes light over a crest and leaves the road along it
      else { this.x = Math.max(8, nx); this.y = ng; this.rot = th; }
      if (!this.air && Math.abs(this.v) < 3 && !this.inGap(this.x) && !this.zones.some((z) => !z.gone && this.x > z.x0 - 30 && this.x < z.x1 + 12)) this.safe = this.x;
      if (!this.air && this.v > 40 && Math.floor(this.x / 90) !== Math.floor((this.x - this.v * dt) / 90) && !this.inGap(this.x - 40) && !this.zones.some((z) => !z.gone && this.x - 40 > z.x0 - 30 && this.x - 40 < z.x1 + 12)) this.safe = this.x - 40;
    } else {
      if (TH.noHop) { this.y += this.vy * dt + 0.5 * G * dt * dt; this.vy += G * dt; this.x += this.vx * dt; this.rot += (Math.atan2(this.vy, this.vx) - this.rot) * Math.min(1, 3 * dt) + b.lean * CAR_TIP * dt; } // a car pitches with its path: nose up off the crest, nose down as it falls
      else { this.vy += G * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.rot += b.lean * 2.6 * dt; }
      const gy = this.ground(this.x); this.lift = Math.max(this.lift, gy - this.y);
      if (this.y > H + 30) return this.spill(TH.hurt.gap);
      if (this.y >= gy && gy < H) {
        const th = this.slope(this.x), off = Math.abs(Phaser.Math.Angle.Wrap(this.rot - th));
        const vn = -this.vx * Math.sin(th) + this.vy * Math.cos(th); // its speed into the ground
        if (TH.noHop && this.lift <= LIFT) { this.air = false; this.y = gy; this.v = this.vx * Math.cos(th) + this.vy * Math.sin(th); this.rot = th; } // it barely left the road: still driving
        else if (TH.noHop && (vn > CAR_CRASH || off > CAR_FLIP)) return this.crashLand(th, vn);
        else {
        if (off > (TH.noHop ? CAR_FLIP : 0.85)) return this.spill(TH.hurt.flip);
        this.air = false; this.y = gy; this.v = this.vx * Math.cos(th) + this.vy * Math.sin(th); this.rot = th; snd.land(); this.dust.emitParticleAt(this.x, this.y, 6);
        if (TH.noHop && (vn > CAR_ROUGH || off > CAR_HARD)) { this.v *= 0.6; this.cameras.main.shake(140, 0.005); this.dust.emitParticleAt(this.x, this.y, 10); this.say('A rough landing: ease off before the hills'); } // a short hop that came down hard: a jolt, not a spill
        }
      }
    }
    // hazards on the ground
    if (TH.noHop) for (const z of this.zones) { // a deer by the road steps out as the car comes, on the ride's own clock
      if (z.kind !== 'mob' || z.out || z.gone) continue;
      if (z.step === undefined) { if (z.x0 - this.x < STEP_AT && this.x < z.x0) z.step = 0; else continue; }
      z.step += dt; const o = z.o!, mid = (z.x0 + z.x1) / 2, k = Math.min(1, z.step / STEP_SECS), e = 0.5 - 0.5 * Math.cos(Math.PI * k), y = this.ground(mid);
      o.setY(y - 7 * (1 - e)).setScale(S * (0.85 + 0.15 * e));
      if (k >= 1) { z.out = true; o.setDepth(2).setRotation(this.slope(mid)); }
    }
    if (!this.air) for (const z of this.zones) {
      if (z.gone || z.kind === 'bog' || this.x < z.x0 || this.x > z.x1) continue;
      if (z.kind === 'slick') { if (!TH.noHop && Math.abs(this.v) > (z.lim ?? 60)) return this.spill(TH.hurt.slick); continue; }
      if (z.kind === 'crest') continue; // the hill itself throws a car that is too fast (see the take-off above); the zone is its sign and the bot's limit
      if (z.kind === 'mob' && !z.out) continue; // still by the road
      if (z.kind === 'mob' && TH.noHop) return this.spill(TH.hurt.mob); // a car: only the horn moves it
      if (z.kind === 'mob' && Math.abs(this.v) < (TH.mobV ?? 26)) { z.gone = true; snd.baa(); this.tweens.add({ targets: z.o, y: z.o!.y - 4, x: z.o!.x + 14, alpha: 0.5, duration: 500 }); continue; } // slow enough: they wander off
      return this.spill(TH.hurt[z.kind]);
    }
    for (const f of this.flags) if (!f.got && Math.abs(this.x - f.x) < 10) { f.got = true; this.got++; snd.pickup(); f.o.setTint(0x7cc56b); this.say(f.name); }
    for (const it of this.items) if (it.o.active && Math.abs(this.x - it.x) < 11 && Math.abs(this.y - 8 - it.y) < 13) {
      it.o.destroy();
      if (it.kind === 'egg') { this.egg = true; snd.egg(); this.say('Easter egg!'); } else if (it.kind === 'secret') { this.secret = true; snd.secret(); this.say('Blueprint found! Secret unlocked'); }
      else { const code = it.kind.slice(3), pw = TH.pw[code]; this.power = code; this.powerT = pw.secs; snd.power(); this.say(pw.tip); if (pw.vehicle) this.bike.setTexture(pw.vehicle); }
    }
    this.road?.after(dt);
    if (TH.noHop && !this.air) { // a car sits on its two wheels: tilted to the road under them, and over a crest on top of it, never sunk into a dip
      const a = this.ground(this.x - 11), c = this.ground(this.x + 11), mid = Math.min((a + c) / 2, this.ground(this.x));
      this.bike.setPosition(this.x, mid).setRotation(Math.atan2(c - a, 22) + (this.slide ? Math.sin(this.t * 22) * 0.08 : 0));
    } else this.bike.setPosition(this.x, this.y).setRotation(this.rot + (this.slide ? Math.sin(this.t * 22) * 0.08 : 0));
    if (this.shade) { const gy = this.ground(this.x), gap = gy - this.y; this.shade.setVisible(this.air && gap > 0.5).setPosition(this.x, gy + 0.6).setScale(1 / (1 + gap / 30), 1).setAlpha(0.3 / (1 + gap / 16)); }
    this.hf?.set({ x: this.x, y: this.y, v: this.v, air: this.air ? 1 : 0, thr: b.thr, rot: this.rot });
    this.dust.emitting = !this.air && Math.abs(this.v) > 50; this.dust.setPosition(this.x - 9, this.y);
    if (this.parts) {
      const d = this.country(this.x).dust ?? 0xcdbf9a; if (d !== this.dustOf) { this.dustOf = d; this.dust.setParticleTint(d); }
      if (this.far) { const v = this.cameras.main.worldView, f = Phaser.Math.Clamp(((v.centerX - W / 2) / (this.len - W) - 0.42) / 0.16, 0, 1), k = f * f * (3 - 2 * f); if (k !== this.mixK) { this.mixK = k; this.far[0].setAlpha(1 - k); this.far[1].setAlpha(k); } }
    }
    this.eng.set(TH.noHop ? Math.max(0, b.thr) : 0.25 + 0.5 * Math.abs(b.thr), Math.min(1, Math.abs(this.v) / VMAX)); // a car's engine is loaded by the throttle alone, and idles under the brake
    const [unit, uk] = TH.unit || ['km/h', KMH];
    this.hud.setText(`${this.leg?.hud ? this.leg.hud + '   ' : ''}${Math.round(Math.abs(this.v) * uk)} ${unit}   ${this.flags.length && !this.leg ? `${this.p.flagWord || 'FLAGS'} ${this.got}/${this.flags.length}   ` : ''}${this.t.toFixed(0)} s${this.leg ? ` / ${this.p.par} s` : ''}`);
    if (this.x >= this.len - 46) {
      if (this.got < this.flags.length) { this.x = this.len - 47; this.v = Math.min(this.v, 0); this.say(`${this.flags.length - this.got} still to find: go back`); return; }
      this.done = true; this.eng.set(0); this.dust.emitting = false;
      if (this.leg) { const leg = this.leg, r: LegResult = { spills: this.crashes, secs: this.t, par: this.p.par, egg: this.egg, faults: this.road?.faults ?? 0, cards: this.road?.cards ?? 0, cardsOf: this.road?.cardsOf ?? 0 }; this.time.delayedCall(700, () => leg.done(this, r)); return; }
      const stars = this.crashes === 0 && this.t <= this.p.par ? 3 : this.crashes <= 2 ? 2 : 1;
      this.time.delayedCall(900, () => finish(this, this.def, { success: true, stars, egg: this.egg, secret: this.secret, title: TH.title, text: TH.text(this.t.toFixed(0), this.crashes) + (stars < 3 ? ` Three stars for no spills inside ${this.p.par} s.` : '') }));
    }
  }
}
