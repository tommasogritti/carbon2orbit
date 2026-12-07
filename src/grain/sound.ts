// The sound of the `grain` mechanic, synthesised as the rules say it happens: a motor's burn is noise, a low rumble and a
// brighter roar whose loudness and brightness follow the chamber's pressure (nothing at no pressure, and a spike is
// heard as it is drawn); a hybrid's chuffs a few times a second and its injector whistles over it, so the two motors do
// not sound alike; the vacuum pump is a hum while the mix degasses; the pour is a soft hiss whose pitch rises with the
// rate. Round them: the count and the igniter before a firing, the tank coming up to pressure and its valve, the tail
// of the roar when a motor burns out (short in the game's little cell, none in the open quarry, long in the jet-engine
// cell of the last picture), a case splitting and its pieces landing, a flame through a case's side, the pen crossing
// off each day a grain cures, a bubble going into the mould, the thrust entering the envelope, Mach 5 reached, the
// chamber over its limit, and a quiet held chord under the turn's captions (the acts themselves have no music: the
// burn is the read-out). Every cue is also on the screen. `hush` silences all of it while a card pauses the scene.
import { sfxOut } from '../audio';

export class BurnSound {
  private c: AudioContext; private out: GainNode; private level: number; private nodes: AudioScheduledSourceNode[] = []; private dead = false; private buf: AudioBuffer; private pad?: { g: GainNode; o: OscillatorNode[] };
  private whistle: GainNode; private whistleF: BiquadFilterNode;
  private low: GainNode; private roar: GainNode; private roarF: BiquadFilterNode; private lfo: OscillatorNode; private lfoG: GainNode;
  private pumpG: GainNode; private pourG: GainNode; private pourF: BiquadFilterNode;
  constructor(level = 0.6) {
    const { ctx: c, bus } = sfxOut(); this.c = c; const t = c.currentTime;
    this.level = level; this.out = c.createGain(); this.out.gain.value = level; this.out.connect(bus);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.buf = buf; const ns = c.createBufferSource(); ns.buffer = buf; ns.loop = true; ns.start(t); this.nodes.push(ns);
    const shaper = c.createWaveShaper(), curve = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; curve[i] = Math.tanh(x * 1.3) / Math.tanh(1.3); } shaper.curve = curve; shaper.connect(this.out);
    const lowF = c.createBiquadFilter(); lowF.type = 'lowpass'; lowF.frequency.value = 170; lowF.Q.value = 0.8; this.low = c.createGain(); this.low.gain.value = 0; ns.connect(lowF).connect(this.low).connect(shaper);
    this.roarF = c.createBiquadFilter(); this.roarF.type = 'bandpass'; this.roarF.frequency.value = 700; this.roarF.Q.value = 0.5; this.roar = c.createGain(); this.roar.gain.value = 0; ns.connect(this.roarF).connect(this.roar).connect(shaper);
    // a hybrid's chuffing, six or seven times a second, on the roar; and its injector's whistle, a narrow band well above it
    this.whistleF = c.createBiquadFilter(); this.whistleF.type = 'bandpass'; this.whistleF.frequency.value = 2400; this.whistleF.Q.value = 22; this.whistle = c.createGain(); this.whistle.gain.value = 0; ns.connect(this.whistleF).connect(this.whistle).connect(this.out);
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 6.5; this.lfo.start(t); this.nodes.push(this.lfo); this.lfoG = c.createGain(); this.lfoG.gain.value = 0; this.lfo.connect(this.lfoG).connect(this.roar.gain);
    // the vacuum pump, and the pour
    const pump = c.createOscillator(); pump.type = 'sawtooth'; pump.frequency.value = 49; pump.start(t); this.nodes.push(pump); const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 260;
    this.pumpG = c.createGain(); this.pumpG.gain.value = 0; pump.connect(pf).connect(this.pumpG).connect(this.out);
    this.pourF = c.createBiquadFilter(); this.pourF.type = 'bandpass'; this.pourF.frequency.value = 500; this.pourF.Q.value = 2.4; this.pourG = c.createGain(); this.pourG.gain.value = 0; ns.connect(this.pourF).connect(this.pourG).connect(this.out);
  }
  private set(p: AudioParam, v: number, tc = 0.04) { if (!(v === v)) v = 0; p.setTargetAtTime(v, this.c.currentTime, tc); }
  /** The burn: `k` the pressure as a share of the limit (0 for none), which is what makes it loud; `chuff` 0..1 for a hybrid. */
  burn(k: number, chuff = 0) {
    const a = Math.max(0, Math.min(1.6, k)), roar = 0.24 * a * a;
    this.set(this.low.gain, 0.42 * a ** 1.4, 0.03); this.set(this.roar.gain, roar, 0.03); this.set(this.roarF.frequency, (chuff ? 300 : 420) + (chuff ? 520 : 900) * a, 0.05);
    this.set(this.lfoG.gain, 0.55 * chuff * roar, 0.1); this.set(this.lfo.frequency, 5.5 + 2.5 * a, 0.2);
    this.set(this.whistle.gain, 0.5 * chuff * a, 0.08); this.set(this.whistleF.frequency, 2100 + 1100 * a, 0.08);
  }
  /** A card has paused the scene (or closed again): everything stops with it, the cues already on their way too. */
  hush(on: boolean) { if (this.dead) return; const n = this.c.currentTime; this.out.gain.cancelScheduledValues(n); this.out.gain.setTargetAtTime(on ? 0 : this.level, n, on ? 0.03 : 0.12); }
  pump(on: number) { this.set(this.pumpG.gain, 0.05 * on, 0.15); }
  pour(rate: number) { this.set(this.pourG.gain, 0.1 * rate, 0.05); this.set(this.pourF.frequency, 320 + 700 * rate, 0.05); }
  // ---- one-shots
  /** A burst of filtered noise: from `f` to `to` Hz over `dur` seconds, `at` seconds from now. */
  private hiss(dur: number, vol: number, f: number, to = f, at = 0, type: BiquadFilterType = 'lowpass', q = 0.7, attack = 0.005) {
    if (this.dead) return; const c = this.c, t = c.currentTime + at, src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.buf; src.loop = true; flt.type = type; flt.Q.value = q; flt.frequency.setValueAtTime(f, t); flt.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(this.out); src.start(t, Math.random()); src.stop(t + dur + 0.05);
  }
  private note(f: number, dur: number, vol: number, at = 0, type: OscillatorType = 'sine', to = f) {
    if (this.dead) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  }
  /** The count over the `lead` seconds before ignition: three pips, then the igniter's fizz and crack. */
  count(lead: number) { for (let k = 0; k < 3; k++) this.note(660, 0.07, 0.07, (lead - 0.3) * (k / 3), 'square'); this.hiss(0.28, 0.12, 5200, 2600, lead - 0.3, 'bandpass', 1.2, 0.02); this.hiss(0.09, 0.3, 1800, 500, lead - 0.03); }
  /** The tank coming up to pressure (a rising hiss), and its valve opening as the count ends. */
  press(lead: number) { this.hiss(lead - 0.15, 0.07, 900, 4200, 0, 'bandpass', 1.6, lead * 0.6); this.note(140, 0.05, 0.12, lead - 0.12, 'square', 70); this.hiss(0.22, 0.16, 6000, 2400, lead - 0.1, 'highpass', 0.7); }
  /** A motor burns out: the roar's tail round the room. `room` 0.5 for the game's little cell, 1 for the big jet-engine cell; outdoors there is none, and this is not called. */
  echo(room = 0.5) { const k = 0.6 + 2.4 * room; this.hiss(0.75 * k, 0.07 + 0.08 * room, 520, 140); this.hiss(0.45 * k, 0.04 + 0.03 * room, 1500, 400, 0.06 + 0.1 * room); this.hiss(0.4 * k, 0.03 + 0.02 * room, 900, 300, 0.16 + 0.3 * room); if (room > 0.8) this.hiss(1.6, 0.03, 420, 160, 0.9); }
  /** A case splits: the bang, the thump of it, and its pieces landing. */
  bang() { this.hiss(0.9, 0.9, 2600, 120); this.note(92, 0.7, 0.5, 0, 'sine', 34); this.hiss(0.14, 0.5, 7000, 3000, 0, 'highpass');
    for (let k = 0; k < 7; k++) { const at = 0.42 + k * 0.13 + ((k * 37) % 11) * 0.012; this.hiss(0.07, 0.11 - k * 0.01, 2400 + ((k * 53) % 7) * 420, 900, at, 'bandpass', 4); this.note(180 + ((k * 29) % 5) * 60, 0.05, 0.05, at, 'triangle'); } }
  /** The flame through a booster's side: a hard, bright jet for a second and a half. */
  jet() { this.hiss(1.5, 0.4, 3200, 1400, 0, 'bandpass', 0.9, 0.03); this.hiss(1.3, 0.2, 7000, 4000, 0, 'highpass'); this.note(70, 0.5, 0.3, 0, 'sine', 40); }
  /** A day crossed off: two short strokes of a pen. */
  tick(k = 0) { const f = 2600 + (k % 5) * 160; this.hiss(0.045, 0.05, f, f * 0.62, 0, 'bandpass', 2.2, 0.008); this.hiss(0.045, 0.045, f * 0.7, f * 1.1, 0.06, 'bandpass', 2.2, 0.008); }
  /** A bubble folded into the mould: a small, low gulp. */
  blip() { this.note(230, 0.09, 0.07, 0, 'sine', 120); }
  /** The stand's thrust is in the envelope: two soft notes up. */
  inBox() { this.note(660, 0.12, 0.05); this.note(880, 0.16, 0.05, 0.1); }
  /** The rocket this booster would push has reached the Mach number wanted: a clear rising pair, over the roar. */
  mach() { this.note(784, 0.14, 0.09, 0, 'triangle'); this.note(1175, 0.3, 0.09, 0.12, 'triangle'); }
  /** The chamber is over its limit: two low, rough notes. */
  over() { this.note(196, 0.16, 0.12, 0, 'sawtooth'); this.note(185, 0.22, 0.12, 0.2, 'sawtooth'); }
  /** A quiet held chord under the turn: on, and off again. */
  bed(on: boolean) {
    if (this.dead || on === !!this.pad) return; const c = this.c, n = c.currentTime;
    if (!on) { const p = this.pad!; this.pad = undefined; p.g.gain.cancelScheduledValues(n); p.g.gain.setTargetAtTime(0, n, 0.5); p.o.forEach((o) => { try { o.stop(n + 2.5); } catch { /* already stopped */ } }); return; }
    const g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; g.gain.value = 0; g.gain.setTargetAtTime(0.05, n, 1.2); lp.connect(g).connect(this.out);
    const o = [110, 164.8, 220.6, 277.2].map((f, i) => { const x = c.createOscillator(); x.type = i ? 'sine' : 'triangle'; x.frequency.value = f; x.detune.value = (i - 1.5) * 4; x.connect(lp); x.start(n); return x; }); this.nodes.push(...o); this.pad = { g, o };
  }
  stop() {

    if (this.dead) return; this.dead = true; const n = this.c.currentTime;
    this.out.gain.cancelScheduledValues(n); this.out.gain.setTargetAtTime(0, n, 0.05); this.nodes.forEach((x) => { try { x.stop(n + 0.4); } catch { /* already stopped */ } });
  }
}
