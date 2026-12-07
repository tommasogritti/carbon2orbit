// The sound of the `grain` mechanic, synthesised as the rules say it happens: a motor's burn is noise, a low rumble and a
// brighter roar whose loudness and brightness follow the chamber's pressure (a spike is heard as it is drawn), and a
// hybrid's has a slow chuffing in it; the vacuum pump is a hum while the mix degasses; the pour is a soft hiss whose
// pitch rises with the rate. Round them: the count and the igniter before a firing, the tank coming up to pressure and
// its valve, the echo in the cell when a motor burns out, a case splitting and its pieces landing, a flame through a
// case's side, a tick for each day a grain cures, the safe's door, and a quiet held chord under the turn's captions
// (the acts themselves have no music: the burn is the read-out). Every cue is also on the screen.
import { sfxOut } from '../audio';

export class BurnSound {
  private c: AudioContext; private out: GainNode; private nodes: AudioScheduledSourceNode[] = []; private dead = false; private buf: AudioBuffer; private pad?: { g: GainNode; o: OscillatorNode[] };
  private low: GainNode; private roar: GainNode; private roarF: BiquadFilterNode; private lfo: OscillatorNode; private lfoG: GainNode;
  private pumpG: GainNode; private pourG: GainNode; private pourF: BiquadFilterNode;
  constructor(level = 0.6) {
    const { ctx: c, bus } = sfxOut(); this.c = c; const t = c.currentTime;
    this.out = c.createGain(); this.out.gain.value = level; this.out.connect(bus);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.buf = buf; const ns = c.createBufferSource(); ns.buffer = buf; ns.loop = true; ns.start(t); this.nodes.push(ns);
    const shaper = c.createWaveShaper(), curve = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; curve[i] = Math.tanh(x * 2.6) / Math.tanh(2.6); } shaper.curve = curve; shaper.connect(this.out);
    const lowF = c.createBiquadFilter(); lowF.type = 'lowpass'; lowF.frequency.value = 170; lowF.Q.value = 0.8; this.low = c.createGain(); this.low.gain.value = 0; ns.connect(lowF).connect(this.low).connect(shaper);
    this.roarF = c.createBiquadFilter(); this.roarF.type = 'bandpass'; this.roarF.frequency.value = 700; this.roarF.Q.value = 0.5; this.roar = c.createGain(); this.roar.gain.value = 0; ns.connect(this.roarF).connect(this.roar).connect(shaper);
    // a hybrid's chuffing: a slow wobble on the roar
    this.lfo = c.createOscillator(); this.lfo.frequency.value = 27; this.lfo.start(t); this.nodes.push(this.lfo); this.lfoG = c.createGain(); this.lfoG.gain.value = 0; this.lfo.connect(this.lfoG).connect(this.roar.gain);
    // the vacuum pump, and the pour
    const pump = c.createOscillator(); pump.type = 'sawtooth'; pump.frequency.value = 49; pump.start(t); this.nodes.push(pump); const pf = c.createBiquadFilter(); pf.type = 'lowpass'; pf.frequency.value = 260;
    this.pumpG = c.createGain(); this.pumpG.gain.value = 0; pump.connect(pf).connect(this.pumpG).connect(this.out);
    this.pourF = c.createBiquadFilter(); this.pourF.type = 'bandpass'; this.pourF.frequency.value = 500; this.pourF.Q.value = 2.4; this.pourG = c.createGain(); this.pourG.gain.value = 0; ns.connect(this.pourF).connect(this.pourG).connect(this.out);
  }
  private set(p: AudioParam, v: number, tc = 0.04) { if (!(v === v)) v = 0; p.setTargetAtTime(v, this.c.currentTime, tc); }
  /** The burn: `k` the pressure as a share of the limit (0 for none); `chuff` 0..1 for a hybrid. */
  burn(k: number, chuff = 0) { const a = Math.min(1.6, k); this.set(this.low.gain, a > 0 ? 0.5 + 1.1 * a : 0, 0.03); this.set(this.roar.gain, 0.9 * a * a, 0.03); this.set(this.roarF.frequency, 380 + 900 * a, 0.05); this.set(this.lfoG.gain, 0.25 * chuff * a, 0.1); }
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
  /** A motor burns out: the roar's echo round the cell. */
  echo() { this.hiss(1.5, 0.16, 520, 140); this.hiss(0.9, 0.07, 1500, 400, 0.12); this.hiss(0.8, 0.045, 900, 300, 0.33); }
  /** A case splits: the bang, the thump of it, and its pieces landing. */
  bang() { this.hiss(0.9, 0.9, 2600, 120); this.note(92, 0.7, 0.5, 0, 'sine', 34); this.hiss(0.14, 0.5, 7000, 3000, 0, 'highpass');
    for (let k = 0; k < 7; k++) { const at = 0.42 + k * 0.13 + ((k * 37) % 11) * 0.012; this.hiss(0.07, 0.11 - k * 0.01, 2400 + ((k * 53) % 7) * 420, 900, at, 'bandpass', 4); this.note(180 + ((k * 29) % 5) * 60, 0.05, 0.05, at, 'triangle'); } }
  /** The flame through a booster's side: a hard, bright jet for a second and a half. */
  jet() { this.hiss(1.5, 0.4, 3200, 1400, 0, 'bandpass', 0.9, 0.03); this.hiss(1.3, 0.2, 7000, 4000, 0, 'highpass'); this.note(70, 0.5, 0.3, 0, 'sine', 40); }
  /** A day crossed off. */
  tick(k = 0) { this.note(k % 7 === 6 ? 1500 : 1900, 0.03, 0.05, 0, 'square'); this.hiss(0.02, 0.05, 5000, 3000, 0, 'highpass'); }
  /** The safe's door: a heavy clunk and its latch. */
  clunk() { this.note(84, 0.3, 0.4, 0, 'sine', 46); this.hiss(0.12, 0.28, 900, 220); this.hiss(0.04, 0.12, 4200, 2600, 0.11, 'bandpass', 3); this.note(310, 0.05, 0.05, 0.11, 'triangle'); }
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
