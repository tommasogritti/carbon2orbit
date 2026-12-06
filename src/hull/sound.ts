// The sound of the `resonance` mechanic, synthesised as the rules say it happens: each panel (or, in act two, each of the
// plate's modes) is a damped resonator, and the sources drive it. A resonator is a band-pass filter at the mode's frequency
// with Q = 1/(2ζ), scaled by Q: that is exactly a single mode's velocity per unit force, r/|1 − r² + 2iζr| (model.ts
// `mobility`), so a tone at the mode rings Q times louder than far from it, and dies away over about Q/(πf) seconds when
// the tone moves on. The sources are sine waves at the orders' frequencies with the rules' strengths. Since a hull's boom is
// mostly below 100 Hz, which small speakers hardly play, the sum goes through a soft clipper, as a cabin's joinery buzzes
// when it is shaken hard: the louder the resonance, the more it rattles in frequencies a laptop can play. Every cue here is
// also on the screen (the level reads with the sound off).
import { sfxOut } from '../audio';

type Osc = OscillatorNode; type G = GainNode; type F = BiquadFilterNode;

/** A bank of resonators driven by a few tones and some noise. `tones` sources, `modes` resonators, a gain from each tone to each mode. */
export class Resonators {
  private c: AudioContext; private out: G; private nodes: AudioScheduledSourceNode[] = []; private dead = false;
  private osc: Osc[] = []; private send: G[][] = []; private filt: F[] = []; private mg: G[] = []; private noise: G[] = [];
  private squealO: Osc; private squealG: G; private squeal8: Osc; private squeal8G: G; private eng: Osc; private engG: G; private engF: F;
  constructor(tones: number, modes: number, level = 0.5) {
    const { ctx: c, bus } = sfxOut(); this.c = c; const t = c.currentTime;
    this.out = c.createGain(); this.out.gain.value = 0; this.out.gain.setTargetAtTime(level, t, 0.3);
    const shaper = c.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } shaper.curve = curve;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.5;
    const sum = c.createGain(); sum.gain.value = 1; sum.connect(shaper).connect(lp).connect(this.out); this.out.connect(bus);
    // the broadband excitation (the sea and the flow under the hull; the shaker's noise on the bench)
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = c.createBufferSource(); ns.buffer = buf; ns.loop = true; ns.start(t); this.nodes.push(ns);
    for (let k = 0; k < tones; k++) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 40; o.start(t); this.nodes.push(o); this.osc.push(o); this.send.push([]); }
    for (let m = 0; m < modes; m++) {
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 50; f.Q.value = 10;
      const g = c.createGain(); g.gain.value = 0; f.connect(g).connect(sum); this.filt.push(f); this.mg.push(g);
      for (let k = 0; k < tones; k++) { const s = c.createGain(); s.gain.value = 0; this.osc[k].connect(s).connect(f); this.send[k].push(s); }
      const n = c.createGain(); n.gain.value = 0; ns.connect(n).connect(f); this.noise.push(n);
    }
    // a squeal (an unstable mode growing until the amplifier trips), and the engine's own airborne note
    this.squealO = c.createOscillator(); this.squealO.type = 'triangle'; this.squealO.start(t); this.nodes.push(this.squealO);
    this.squealG = c.createGain(); this.squealG.gain.value = 0; this.squealO.connect(this.squealG).connect(sum);   // through the clipper, so it buzzes as it grows
    // and its eighth harmonic, rising as the squeal grows: the whistle a laptop's speaker can play
    this.squeal8 = c.createOscillator(); this.squeal8.type = 'sine'; this.squeal8.start(t); this.nodes.push(this.squeal8);
    this.squeal8G = c.createGain(); this.squeal8G.gain.value = 0; this.squeal8.connect(this.squeal8G).connect(this.out);
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth'; this.eng.frequency.value = 40; this.eng.start(t); this.nodes.push(this.eng);
    this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 300; this.engF.Q.value = 1.5;
    this.engG = c.createGain(); this.engG.gain.value = 0; this.eng.connect(this.engF).connect(this.engG).connect(this.out);
  }
  private set(p: AudioParam, v: number, tc = 0.05) { if (!(v === v)) v = 0; p.setTargetAtTime(v, this.c.currentTime, tc); }
  /** A source's frequency (Hz). */
  tone(k: number, f: number) { this.set(this.osc[k].frequency, Math.max(1, f), 0.04); }
  /** A mode: its frequency, damping ratio and how much of it is heard; the band-pass is scaled by Q so it is the mode's mobility. */
  mode(m: number, f: number, zeta: number, heard: number) {
    const q = 1 / (2 * Math.max(zeta, 0.004)); this.set(this.filt[m].frequency, Math.max(5, f), 0.06); this.set(this.filt[m].Q, Math.min(q, 120), 0.06); this.set(this.mg[m].gain, heard * Math.min(q, 120), 0.06);
  }
  /** How hard source k drives mode m, and how much noise reaches mode m. */
  drive(k: number, m: number, a: number) { this.set(this.send[k][m].gain, a, 0.05); }
  noiseTo(m: number, a: number) { this.set(this.noise[m].gain, a, 0.1); }
  /** The engine's own note: firing frequency (Hz) and loudness. */
  engine(f: number, a: number) { this.set(this.eng.frequency, Math.max(5, f), 0.08); this.set(this.engF.frequency, 150 + f * 5, 0.1); this.set(this.engG.gain, a, 0.1); }
  /** A squeal at f, loudness a (0 for none); `k` (0..1, over the 1.4 s before the amplifier trips) brings in its eighth harmonic. */
  squeal(f: number, a: number, k = 0) {
    this.set(this.squealO.frequency, Math.max(20, f), 0.02); this.set(this.squealG.gain, a, a > 0 ? 0.08 : 0.03);
    this.set(this.squeal8.frequency, Math.max(160, 8 * f), 0.02); this.set(this.squeal8G.gain, a > 0 ? 0.12 * k * k : 0, a > 0 ? 0.08 : 0.03);
  }
  /** Overall level (0 silences it, e.g. for the turn). */
  level(v: number) { this.set(this.out.gain, v, 0.25); }
  stop() {
    if (this.dead) return; this.dead = true; const n = this.c.currentTime;
    this.out.gain.cancelScheduledValues(n); this.out.gain.setTargetAtTime(0, n, 0.05); this.nodes.forEach((x) => { try { x.stop(n + 0.4); } catch { /* already stopped */ } });
  }
}
