// The sound of the `grain` mechanic, synthesised as the rules say it happens: a motor's burn is noise, a low rumble and a
// brighter roar whose loudness and brightness follow the chamber's pressure (a spike is heard as it is drawn), and a
// hybrid's has a slow chuffing in it; the vacuum pump is a hum while the mix degasses; the pour is a soft hiss whose
// pitch rises with the rate. Every cue is also on the screen (the level reads with the sound off).
import { sfxOut } from '../audio';

export class BurnSound {
  private c: AudioContext; private out: GainNode; private nodes: AudioScheduledSourceNode[] = []; private dead = false;
  private low: GainNode; private roar: GainNode; private roarF: BiquadFilterNode; private lfo: OscillatorNode; private lfoG: GainNode;
  private pumpG: GainNode; private pourG: GainNode; private pourF: BiquadFilterNode;
  constructor(level = 0.6) {
    const { ctx: c, bus } = sfxOut(); this.c = c; const t = c.currentTime;
    this.out = c.createGain(); this.out.gain.value = level; this.out.connect(bus);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ns = c.createBufferSource(); ns.buffer = buf; ns.loop = true; ns.start(t); this.nodes.push(ns);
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
  stop() {
    if (this.dead) return; this.dead = true; const n = this.c.currentTime;
    this.out.gain.cancelScheduledValues(n); this.out.gain.setTargetAtTime(0, n, 0.05); this.nodes.forEach((x) => { try { x.stop(n + 0.4); } catch { /* already stopped */ } });
  }
}
