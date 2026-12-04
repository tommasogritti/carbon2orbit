import { snd } from '../audio';
import { rng } from '../art';

/**
 * The table's rules (spec §10.15), the way trackingShot.ts holds the walk's: the dish made by hand at the table, in steps.
 * `serve`: the cap comes off onto the plate. `snip`: the scissors cross the cap by themselves along each cut line in turn,
 * and the player steers the blade up and down onto the line (`cuts`: amplitude, waves, phase, offset, in the close-up
 * panel's units; `snipSpeed`). `blend`: Space pulses the blender; a pulse is good when the pieces have fallen back onto the
 * blades, and with them in the air it is wasted and heats the motor (`pulses` good ones to do). `pour`: → tips the jar, ←
 * stands it back up, and the pieces keep sliding out for a moment after (`pour.band`: the glass's green band, `pour.jar`:
 * how much is in the jar). `taste`: Space, a pinch, eaten. Overheat the motor, overfill the glass or run the jar dry short
 * of the band and the scene is ruined. No Phaser objects here: the scene draws (HatTrick.ts), in every tier.
 */
export type Step = 'serve' | 'snip' | 'blend' | 'pour' | 'taste' | 'done';
export const STEPS: Step[] = ['serve', 'snip', 'blend', 'pour', 'taste', 'done'];
export interface TableParams { cuts: number[][]; snipSpeed: number; pulses: number; pour: { band: [number, number]; jar: number } }
/** What the player does this step: the blade up or down (−1, 0, 1), Space just pressed, the jar tipped (1) or stood up (−1). */
export interface TableInput { dy: number; space: boolean; tip: number }
/** What happened this step, for the scene to show and sound. */
export interface TableStep { say?: string; serve?: boolean; blend?: boolean; pour?: boolean; reach?: boolean; eaten?: boolean; fail?: { title: string; text: string } }
/** The close-up panel at the table, in the scene's units: the cut lines are laid out in it. */
export const IX = 210, IY = 24, IW = 104, IH = 92;

export class HatTable {
  step: Step = 'serve'; stepT = 0; ci = 0; sx = 0; sy = 0; onLine = 0; total = 0; accs: number[] = []; trail: [number, number, boolean][] = [];
  /** The pieces in the jar: how high each is (0 on the blades), how fast it moves, across the jar (0 to 1), and its size. */
  bits: { h: number; v: number; x: number; r: number }[] = []; shred = 0; wasted = 0; heat = 0; pulseT = 0;
  tilt = 0; flow = 0; fill = 0; left: number; reach = 0; botT = 0;
  constructor(readonly p: TableParams) {
    this.left = p.pour.jar;
    this.bits = Array.from({ length: 9 }, (_, i) => ({ h: 0, v: 0, x: (i + 0.5) / 9, r: 1 }));
  }
  /** Which step it is, 0 (serve) to 5 (done). */ get at() { return STEPS.indexOf(this.step); }
  /** The middle of the green band. */ get mid() { const [lo, hi] = this.p.pour.band; return (lo + hi) / 2; }
  /** How much of the pieces lie on the blades. */ down() { return this.bits.filter((b) => b.h < 0.08).length / this.bits.length; }
  /** The cut line being snipped, at x. */
  cutY(x: number) { const [a, f, ph, off] = this.p.cuts[this.ci]; return IY + 50 + off + a * Math.sin(((x - (IX + 18)) / (IW - 36)) * f * Math.PI * 2 + ph); }
  private next(s: Step) { this.step = s; this.stepT = 0; }
  private startCut() { this.sx = IX + 18; this.sy = this.cutY(this.sx); this.onLine = 0; this.total = 0; this.trail = []; }
  /** What a careful player presses. */
  bot(dt: number): TableInput {
    const inp: TableInput = { dy: 0, space: false, tip: 0 };
    if (this.step === 'snip') { const want = this.cutY(this.sx + this.p.snipSpeed * 0.03); inp.dy = Math.abs(want - this.sy) < 0.6 ? 0 : Math.sign(want - this.sy); }
    else if (this.step === 'blend') { this.botT -= dt; inp.space = this.botT <= 0 && this.down() > 0.95 && this.stepT > 0.6; if (inp.space && this.pulseT <= 0) this.botT = 0.4; }
    else if (this.step === 'pour') inp.tip = this.fill + this.flow * 0.55 >= this.mid ? -1 : this.tilt < 0.78 ? 1 : 0;
    else if (this.step === 'taste') inp.space = this.stepT > 0.6;
    return inp;
  }
  /** One step of `dt` seconds with the player's input. */
  update(dt: number, inp: TableInput): TableStep {
    const p = this.p, out: TableStep = {};
    this.stepT += dt; this.heat = Math.max(0, this.heat - dt * 0.12); this.pulseT = Math.max(0, this.pulseT - dt);
    if (this.step === 'serve') {
      if (this.stepT > 0.3 && this.stepT - dt <= 0.3) { out.serve = true; snd.move(); }
      if (this.stepT > 1.2) { this.startCut(); this.next('snip'); out.say = `Cut 1 of ${p.cuts.length}: ↑ ↓ keep the scissors on the dashed line.`; }
    } else if (this.step === 'snip') {
      const x1 = IX + IW - 18;
      this.sy = Math.min(IY + IH - 10, Math.max(IY + 10, this.sy + inp.dy * 46 * dt)); this.sx += p.snipSpeed * dt;
      const ok = Math.abs(this.sy - this.cutY(this.sx)) < 2.4; this.total += dt; if (ok) this.onLine += dt;
      this.trail.push([this.sx, this.sy, ok]); if (Math.floor(this.stepT * 9) !== Math.floor((this.stepT - dt) * 9)) snd.sizzle();
      if (this.sx >= x1) {
        this.accs.push(this.onLine / Math.max(0.01, this.total)); snd.click(); this.ci++;
        if (this.ci < p.cuts.length) { this.startCut(); out.say = `Cut ${this.ci + 1} of ${p.cuts.length}: ${Math.round(this.accs[this.ci - 1] * 100)}% on the line last time.`; }
        else { this.ci = p.cuts.length - 1; this.next('blend'); out.blend = true; out.say = `Into the blender. SPACE pulses it: wait for the pieces to fall back onto the blades. ${p.pulses} good pulses.`; }
      }
    } else if (this.step === 'blend') {
      const down = this.down();
      if (this.shred >= p.pulses && this.pulseT <= 0 && down > 0.95) { this.next('pour'); out.pour = true; out.say = '→ tip the jar over the glass, ← stand it back up. Fill it to the green band, and mind the lag.'; return out; }
      if (inp.space && this.pulseT <= 0 && this.shred < p.pulses) {
        this.pulseT = 0.32;
        const good = down >= 0.7;
        if (good) { this.shred++; snd.burn(0.4); if (this.shred < p.pulses) out.say = `Good pulse: ${this.shred} of ${p.pulses}.`; }
        else { this.wasted++; this.heat += 0.34; snd.dud(); out.say = this.heat > 0.6 ? 'The motor is getting hot! Let the pieces settle.' : 'The pieces were still in the air: that pulse was wasted.'; }
        const r = rng(this.shred * 7 + this.wasted * 3 + 1);
        for (const b of this.bits) if (good || b.h < 0.08) b.v = 1.5 + r() * 0.9;
        if (good && this.bits.length < 22) for (let i = 0; i < 2; i++) this.bits.push({ h: 0, v: 1.4 + r() * 0.9, x: r(), r: 1 });
        for (const b of this.bits) b.r = Math.max(0.35, 1 - this.shred * 0.11);
      }
      for (const b of this.bits) { b.v -= 3.2 * dt; b.h += b.v * dt; if (b.h <= 0) { b.h = 0; b.v = 0; } }
      if (this.heat >= 1) { snd.powerdown(); out.fail = { title: 'The motor gave up', text: 'Pulsing with the pieces still in the air spins the blades in nothing and heats the motor. Wait for them to land on the blades, then pulse.' }; }
    } else if (this.step === 'pour') {
      const lo = p.pour.band[0];
      this.tilt = Math.min(1, Math.max(0, this.tilt + (inp.tip > 0 ? 0.7 : inp.tip < 0 ? -1.2 : 0) * dt));
      const want = this.left > 0 ? Math.max(0, this.tilt - 0.4) * 1.8 : 0; this.flow += (want - this.flow) * Math.min(1, dt / 0.35);
      const q = Math.min(this.left, this.flow * dt); this.fill += q; this.left -= q;
      if (this.flow > 0.05 && Math.floor(this.stepT * 7) !== Math.floor((this.stepT - dt) * 7)) snd.step();
      if (this.fill >= 1) { snd.splash(); out.fail = { title: 'All over the tablecloth', text: 'The glass overflowed. The shredded cap keeps sliding out for a moment after you stand the jar up: start tipping it back before the glass reaches the line.' }; }
      else if (this.tilt < 0.15 && this.flow < 0.02 && this.fill >= lo) { snd.select(); this.next('taste'); out.say = `${Math.round(this.fill * 100)}% full. SPACE: take a pinch.`; }
      else if (this.tilt < 0.15 && this.flow < 0.02 && this.left <= 0.001) out.fail = { title: 'Not enough hat', text: 'The jar is empty and the glass is not full enough.' };
    } else if (this.step === 'taste') {
      if (inp.space && this.reach === 0) { this.reach = 0.01; snd.move(); out.reach = true; }
      if (this.reach > 0) { this.reach = Math.min(1, this.reach + dt * 2.2); if (this.reach >= 1) { this.next('done'); snd.egg(); out.eaten = true; out.say = ''; } }
    }
    return out;
  }
  /** How much of the snipping was on the line, 0 to 1. */ acc() { return this.accs.reduce((a, b) => a + b, 0) / Math.max(1, this.accs.length); }
  /** Faults: the snipping (0 to 2), the wasted pulses (0 to 2), the fill away from the band's middle (0 or 1). */
  faults() { const [lo, hi] = this.p.pour.band, acc = this.acc(); return (acc >= 0.8 ? 0 : acc >= 0.6 ? 1 : 2) + (this.wasted <= 1 ? 0 : this.wasted <= 3 ? 1 : 2) + (Math.abs(this.fill - this.mid) <= (hi - lo) * 0.3 ? 0 : 1); }
  /** At most one fault three stars, at most three two, else one. */ stars() { const f = this.faults(); return f <= 1 ? 3 : f <= 3 ? 2 : 1; }
  /** The panel's list of the steps, with the one under way marked. */
  steps() { const all: [Step, string][] = [['snip', 'SNIP'], ['blend', 'BLEND'], ['pour', 'POUR'], ['taste', 'TASTE']], at = this.at; return all.map(([s, n], i) => `${i + 1 < at ? '✓' : i + 1 === at ? '▶' : '·'} ${n}${s === 'blend' && at >= 2 ? `  ${this.shred}/${this.p.pulses}` : ''}`).join('\n'); }
  /** The controls panel's rows for this step, and its note. */
  help(): { rows: [string, string][]; note: string } {
    const rows: Record<Step, [string, string][]> = {
      serve: [], snip: [['↑ ↓', 'Steer the scissors onto the dashed cut line as they move across the cap.'], ['Mouse or finger', 'The scissors follow the pointer up and down, as fast as the arrows move them.']],
      blend: [['Space or click', 'Pulse the blender (a click or a tap is Space). Wait until the pieces have fallen back onto the blades: a pulse with them in the air only heats the motor.']],
      pour: [['→', 'Tip the jar towards the glass: the further, the faster it pours.'], ['←', 'Stand it back up. The pieces keep sliding out for a moment after you do.']],
      taste: [['Space or click', 'Take a pinch and eat it.']], done: [],
    };
    return { rows: rows[this.step], note: 'Snip, blend, pour, taste. Snip on the line, waste no pulses, and fill the glass to the middle of the green band for three stars. Overheat the motor or overfill the glass and it is a mess.' };
  }
}

// the vessels' geometry: what a tipped jar or a glass holds, settled flat
export type Pt = [number, number];
const areaOf = (pts: Pt[]) => Math.abs(pts.reduce((a, [x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return a + x * y2 - x2 * y; }, 0)) / 2;
/** The part of a polygon below the line y = h (screen y grows downwards). */
export function below(pts: Pt[], h: number): Pt[] {
  const out: Pt[] = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length], ina = a[1] >= h, inb = b[1] >= h;
    if (ina) out.push(a);
    if (ina !== inb) { const t = (h - a[1]) / (b[1] - a[1]); out.push([a[0] + (b[0] - a[0]) * t, h]); }
  });
  return out;
}
/** What `k` of a vessel holds, settled flat however the vessel is tipped: the filled polygon and the height of its surface. */
export function settle(pts: Pt[], k: number): { fill: Pt[]; y: number } {
  const ys = pts.map((p) => p[1]); let lo = Math.min(...ys), hi = Math.max(...ys); const want = areaOf(pts) * k;
  for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (areaOf(below(pts, m)) > want) lo = m; else hi = m; }
  return { fill: below(pts, hi), y: hi };
}
