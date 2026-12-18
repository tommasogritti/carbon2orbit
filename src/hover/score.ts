// The score for "A Different Kind of Flight": a small funk-pop band made of oscillators, played live so it follows the
// flight. 112 to the minute, sixteenths with a little swing, in F major, so it sits on the props' F (`loop('evtol')`) and the
// power line's B flat. Its parts: drums with a clap and a shaker, a bass that pops its octaves, an electric piano, a clavinet
// on the off-beats, a marimba, a whistled tune, brass, and bells.
//
// It plays by sections of eight bars, and moves to another on the next half bar (with a beat's fill) when the flight does:
// - `idle`, on the mat and as the motors spin up: the piano and the shaker; a rush of noise into the lift-off;
// - `hover`, the hover check: the bass and a soft kick come in, waiting;
// - `groove`, the open course: the whole band and the tune (on the hook's second time round, the clavinet);
// - `tiptoe`, the low tape gates (the avenue, the tape under the big oak): drums down to a rim and a shaker, the marimba;
// - `lift`, the climb to the balloons: a chorus that starts on B flat, four on the floor, a tambourine, brass and a high tune;
// - `home`, back towards the mat: the groove without the tune; `final`, the last 40 m: the piano, the bass and the shaker.
// A gate passed is a brass "ta-da"; a strike muffles the band for a moment; a soft touchdown ends on a fanfare and bells,
// a hard one on a trombone's "wah-wah" first. The faster it flies, the brighter and busier the hats.
// Everything goes into the game's music bus, so mute still works. Notes are unplugged when they end (`perNote`, audio.ts).
import { musicOut, perNote } from '../audio';

const BPM = 112, STEP = 60 / BPM / 4, SWING = 0.16 * STEP;   // a sixteenth; the off sixteenths come late by this
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
type Mode = 'idle' | 'hover' | 'groove' | 'tiptoe' | 'lift' | 'home' | 'final' | 'end';
type Line = [step: number, note: number, len: number][][];
/** Chords, a bar each: the root in the bass (MIDI) and the intervals over it. */
const VERSE = [[41, 4, 7, 11, 14], [38, 3, 7, 10, 14], [34, 4, 7, 11, 14], [36, 5, 7, 10, 14], [41, 4, 7, 11, 14], [38, 3, 7, 10, 14], [34, 4, 7, 11, 14], [36, 4, 7, 10, 14]];
const LOW = [[38, 3, 7, 10], [34, 4, 7, 11], [43, 3, 7, 10], [36, 5, 7, 10], [38, 3, 7, 10], [34, 4, 7, 11], [43, 3, 7, 10], [36, 4, 7, 10]];
const LIFT = [[34, 4, 7, 11, 14], [36, 5, 7, 10, 14], [45, 3, 7, 10], [38, 3, 7, 10, 14], [43, 3, 7, 10, 14], [36, 5, 7, 10, 14], [41, 4, 7, 11, 14], [36, 4, 7, 10]];
/** The hook (over VERSE), the avenue's quiet call (over LOW), and the chorus (over LIFT). */
const HOOK: Line = [
  [[0, 72, 2], [3, 77, 2], [6, 76, 1], [7, 77, 3], [10, 81, 2], [12, 79, 4]], [[2, 77, 2], [4, 76, 2], [6, 74, 2], [8, 72, 6]],
  [[0, 74, 2], [3, 77, 2], [6, 81, 1], [7, 82, 3], [10, 81, 2], [12, 77, 4]], [[0, 79, 6], [8, 74, 2], [10, 76, 2], [12, 79, 4]],
  [[0, 72, 2], [3, 77, 2], [6, 76, 1], [7, 77, 3], [10, 81, 2], [12, 84, 4]], [[0, 86, 4], [4, 84, 2], [6, 81, 2], [8, 77, 4], [12, 81, 4]],
  [[0, 82, 3], [3, 81, 1], [4, 79, 2], [6, 77, 2], [8, 74, 4], [12, 77, 2], [14, 79, 2]], [[0, 76, 6], [6, 79, 2], [8, 82, 4], [12, 76, 4]],
];
const CALL: Line = [
  [[4, 81, 2], [6, 77, 2], [8, 74, 8]], [[4, 82, 2], [6, 77, 2], [8, 74, 8]], [[4, 79, 2], [6, 82, 2], [8, 86, 6], [14, 84, 2]], [[0, 84, 6], [6, 82, 2], [8, 79, 8]],
  [[4, 81, 2], [6, 77, 2], [8, 74, 8]], [[4, 82, 2], [6, 86, 2], [8, 89, 8]], [[4, 86, 2], [6, 82, 2], [8, 79, 6], [14, 82, 2]], [[0, 79, 4], [4, 81, 4], [8, 84, 8]],
];
const CHORUS: Line = [
  [[0, 86, 3], [3, 84, 1], [4, 82, 2], [6, 81, 2], [8, 82, 6], [14, 84, 2]], [[0, 84, 6], [6, 86, 2], [8, 89, 8]],
  [[0, 88, 3], [3, 86, 1], [4, 84, 4], [8, 81, 6], [14, 84, 2]], [[0, 86, 8], [8, 84, 4], [12, 81, 4]],
  [[0, 82, 3], [3, 84, 1], [4, 86, 2], [6, 89, 2], [8, 91, 6], [14, 89, 2]], [[0, 89, 4], [4, 88, 4], [8, 86, 4], [12, 84, 4]],
  [[0, 89, 6], [6, 88, 2], [8, 84, 8]], [[0, 82, 4], [4, 84, 2], [6, 86, 2], [8, 88, 8]],
];
/** Bass lines, [step, semitones over the root, length in sixteenths]; 12 is a popped octave. */
const B_GROOVE = [[0, 0, 3], [3, 0, 1], [6, 12, 1], [7, 7, 1], [8, 0, 2], [10, 12, 1], [11, 10, 1], [13, 7, 1], [14, 12, 1]];
const B_LOW = [[0, 0, 4], [6, 7, 2], [8, 0, 4], [14, 12, 2]];
const B_LIFT = [[0, 0, 2], [2, 0, 1], [4, 12, 1], [6, 0, 2], [8, 0, 2], [10, 12, 1], [12, 7, 2], [14, 12, 1]];

/** What the flight is doing, for the score to follow. */
export interface Flying { mode: Mode; speed: number }   // speed: 0 still to 1 flat out

export class FlightScore {
  private c: AudioContext; private n: ReturnType<typeof perNote>; private out: GainNode; private tone: BiquadFilterNode; private wet: GainNode; private echo: GainNode; private noise: AudioBuffer;
  private timer?: number; private next = 0; private step = 0; private bar = -1;
  private mode: Mode = 'idle'; private want: Mode = 'idle'; private speed = 0; private fill = false; private crashAt = -1; private lastLead = 77; private turn = 0;
  private stabs: number[] = []; private ending?: 'soft' | 'hard'; private endAt = -1;
  constructor() {
    const { ctx, bus } = musicOut(), c = ctx; this.n = perNote(ctx); this.c = this.n.c;
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000; this.tone.Q.value = 0.6; this.tone.connect(bus);
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(this.tone);
    // a bright little room, and an echo of three sixteenths for the tune and the piano
    const len = Math.floor(c.sampleRate * 1.3), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += (0.7 * (1 - t) + 0.1) * (Math.random() * 2 - 1 - lp); d[i] = lp * (1 - t) ** 3.5 * (i < 150 ? i / 150 : 1); } }
    const room = c.createConvolver(); room.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.9; this.wet.connect(room).connect(this.out);
    const dl = c.createDelay(1), fb = c.createGain(), dlp = c.createBiquadFilter(); dl.delayTime.value = STEP * 3; fb.gain.value = 0.3; dlp.type = 'lowpass'; dlp.frequency.value = 3200;
    this.echo = c.createGain(); this.echo.connect(dl); dl.connect(dlp).connect(fb).connect(dl); dlp.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }
  start() { const c = this.c; this.out.gain.setTargetAtTime(0.6, c.currentTime, 0.4); this.next = c.currentTime + 0.1; this.step = 0; this.bar = -1; this.timer = window.setInterval(() => this.tick(), 40); }
  stop(fade = 1.2) {
    if (this.timer !== undefined) clearInterval(this.timer); this.timer = undefined;
    const c = this.c, o = this.out, f = this.tone; o.gain.cancelScheduledValues(c.currentTime); o.gain.setTargetAtTime(0, c.currentTime, fade / 3); setTimeout(() => { o.disconnect(); f.disconnect(); this.n.sweep(Infinity); }, (fade + 3) * 1000);
  }
  /** Follow the flight (each frame). */
  set(f: Flying) { if (this.ending) return; this.want = f.mode; this.speed = f.speed; }
  /** Something that happened: the motors starting, the hover check passed, a gate, a strike, the touchdown. */
  hit(k: 'spin' | 'hover' | 'gate' | 'strike' | 'soft' | 'hard') {
    const c = this.c, t = this.next;
    if (k === 'spin') this.rise(c.currentTime + 0.05, 1.5, 0.7);
    else if (k === 'hover') { this.crashAt = this.downbeat(); }
    else if (k === 'gate') this.stabs.push(t);
    else if (k === 'strike') { const f = this.tone.frequency, n = c.currentTime; f.cancelScheduledValues(n); f.setValueAtTime(f.value, n); f.exponentialRampToValueAtTime(420, n + 0.06); f.setTargetAtTime(18000, n + 0.7, 0.3); this.bend(n, 74, 62, 0.5, 0.8); }
    else { this.ending = k; this.endAt = this.step; }
  }

  private downbeat() { return this.next + STEP * ((16 - (this.step % 16)) % 16); }
  private tick() { const c = this.c; while (this.next < c.currentTime + 0.2) { this.play(this.next + (this.step % 2 ? SWING : 0)); this.step++; this.next += STEP; } this.n.sweep(c.currentTime); }
  private drop(end: number) { this.n.drop(end); }

  // ---- instruments
  private env(g: GainNode, t: number, a: number, peak: number, hold: number, rel: number) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel); }
  private send(n: AudioNode, dry: number, wet = 0, echo = 0, pan = 0) {
    const c = this.c, p = c.createStereoPanner(); p.pan.value = pan; n.connect(p);
    for (const [v, to] of [[dry, this.out], [wet, this.wet], [echo, this.echo]] as [number, AudioNode][]) if (v > 0) { const g = c.createGain(); g.gain.value = v; p.connect(g).connect(to); }
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, det = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(end); return o; }
  private hiss(t: number, end: number) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(t, Math.random()); s.stop(end); return s; }
  private band(t: number, dur: number, type: BiquadFilterType, f: number, q: number, peak: number, rel: number, dry: number, wet = 0, pan = 0) {
    const fl = this.c.createBiquadFilter(), g = this.c.createGain(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; this.hiss(t, t + dur).connect(fl).connect(g); this.env(g, t, 0.001, peak, 0.004, rel); this.send(g, dry, wet, 0, pan); this.drop(t + dur);
  }
  private kick(t: number, v: number) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09); o.start(t); o.stop(t + 0.35); o.connect(g); this.env(g, t, 0.002, 0.6 * v, 0.02, 0.2); this.send(g, 1); this.drop(t + 0.35);
  }
  private snare(t: number, v: number) {
    this.band(t, 0.25, 'bandpass', 1800, 0.7, 0.22 * v, 0.12, 1, 0.25);
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(160, t + 0.06); o.start(t); o.stop(t + 0.15); o.connect(g); this.env(g, t, 0.001, 0.15 * v, 0.01, 0.07); this.send(g, 1, 0.1); this.drop(t + 0.15);
  }
  /** Hands: three quick bursts and a tail. */
  private clap(t: number, v: number) { for (const [d, a] of [[0, 0.7], [0.011, 0.8], [0.023, 1]]) this.band(t + d, 0.2, 'bandpass', 1250, 1.1, 0.2 * v * a, d < 0.02 ? 0.012 : 0.11, 0.9, 0.5, 0.1); }
  private shaker(t: number, v: number, bright: number) { this.band(t, 0.1, 'bandpass', 5200 + 2600 * bright, 1.6, 0.06 * v, 0.045, 1, 0, 0.35); }
  private hat(t: number, v: number, open: boolean) { this.band(t, 0.4, 'highpass', 7600, 0.7, 0.06 * v, open ? 0.2 : 0.03, 1, 0, -0.25); }
  private tamb(t: number, v: number) { this.band(t, 0.15, 'bandpass', 9500, 2.5, 0.07 * v, 0.07, 1, 0.1, 0.45); }
  private rim(t: number, v: number) { const o = this.osc('square', 1700, t, t + 0.05), f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 4; o.connect(f).connect(g); this.env(g, t, 0.001, 0.09 * v, 0.003, 0.025); this.send(g, 1, 0.3, 0, -0.15); this.drop(t + 0.05); }
  private tom(t: number, n: number, v: number) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(hz(n) * 1.5, t); o.frequency.exponentialRampToValueAtTime(hz(n), t + 0.07); o.start(t); o.stop(t + 0.45); o.connect(g); this.env(g, t, 0.002, 0.3 * v, 0.02, 0.22); this.send(g, 1, 0.3, 0, (n - 45) / 14); this.drop(t + 0.45); }
  private crash(t: number, v: number) { this.band(t, 2.4, 'highpass', 5000, 0.7, 0.14 * v, 2.0, 0.8, 0.4); }
  private rise(t: number, dur: number, v: number) { const f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(8000, t + dur); this.hiss(t, t + dur + 0.1).connect(f).connect(g); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12 * v, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05); this.send(g, 0.8, 0.4); this.drop(t + dur + 0.1); }
  /** The bass: a round sine under a short, bright pluck; a popped note is all pluck and a click. */
  private bass(t: number, n: number, dur: number, v: number, pop: boolean, dark: boolean) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(), end = t + dur + 0.08; f.type = 'lowpass'; f.Q.value = pop ? 5 : 2;
    f.frequency.setValueAtTime(dark ? 500 : pop ? 3200 : 1700, t); f.frequency.exponentialRampToValueAtTime(dark ? 220 : 380, t + Math.min(dur, 0.18));
    this.osc('sawtooth', hz(n), t, end).connect(f); const sub = c.createGain(); sub.gain.value = pop ? 0.2 : 0.9; this.osc('sine', hz(n), t, end).connect(sub).connect(g);
    f.connect(g); this.env(g, t, 0.003, (pop ? 0.16 : 0.2) * v, dur * 0.55, dur * 0.45); this.send(g, 1); this.drop(end);
  }
  /** The electric piano: a sine struck by a sine at its own pitch (the bark fades fast), and a faint bell over it. */
  private piano(notes: number[], t: number, dur: number, v: number) {
    const c = this.c, g = c.createGain(), end = t + dur + 0.6;
    for (const m of notes) {
      const car = this.osc('sine', hz(m), t, end), mod = this.osc('sine', hz(m), t, end), mg = c.createGain(); mg.gain.setValueAtTime(hz(m) * 1.6, t); mg.gain.exponentialRampToValueAtTime(hz(m) * 0.15, t + 0.35); mod.connect(mg).connect(car.frequency);
      car.connect(g); const b = c.createGain(); b.gain.value = 0.12; this.osc('sine', hz(m) * 4.01, t, t + 0.4).connect(b).connect(g);
    }
    this.env(g, t, 0.004, (0.07 * v) / Math.sqrt(notes.length), dur * 0.35, dur * 0.65 + 0.5); this.send(g, 0.9, 0.35, 0.15, -0.2); this.drop(end);
  }
  /** The clavinet: a thin square, nasal, cut short. */
  private clav(notes: number[], t: number, v: number) {
    const c = this.c, f = c.createBiquadFilter(), h = c.createBiquadFilter(), g = c.createGain(), end = t + 0.16; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.8; h.type = 'highpass'; h.frequency.value = 500;
    for (const m of notes) this.osc('square', hz(m), t, end, (m % 3) * 4).connect(h); h.connect(f).connect(g); this.env(g, t, 0.002, 0.05 * v, 0.03, 0.08); this.send(g, 1, 0.1, 0, 0.3); this.drop(end);
  }
  private marimba(t: number, n: number, v: number) {
    const c = this.c, g = c.createGain(), end = t + 0.7; this.osc('sine', hz(n), t, end).connect(g); const o4 = c.createGain(); o4.gain.setValueAtTime(0.5, t); o4.gain.exponentialRampToValueAtTime(0.01, t + 0.06); this.osc('sine', hz(n) * 3.93, t, t + 0.1).connect(o4).connect(g);
    this.env(g, t, 0.002, 0.11 * v, 0.01, 0.45); this.send(g, 0.9, 0.4, 0.2, 0.4 - (n % 12) / 15); this.drop(end);
  }
  /** The tune: whistled, a sine with a breath of noise, sliding up into each note from the last, with a late vibrato. */
  private whistle(t: number, n: number, dur: number, v: number) {
    const c = this.c, g = c.createGain(), end = t + dur + 0.25, o = this.osc('sine', hz(n), t, end), slide = Math.min(0.06, dur * 0.3);
    o.frequency.setValueAtTime(hz(this.lastLead), t); o.frequency.exponentialRampToValueAtTime(hz(n), t + slide); this.lastLead = n;
    const vib = this.osc('sine', 5.4, t, end), vg = c.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(14, t + Math.min(dur, 0.4)); vib.connect(vg).connect(o.detune);
    const tri = c.createGain(); tri.gain.value = 0.18; this.osc('triangle', hz(n) * 2, t, end).connect(tri).connect(g); o.connect(g);
    const bf = c.createBiquadFilter(), bg = c.createGain(); bf.type = 'bandpass'; bf.frequency.value = hz(n) * 2; bf.Q.value = 6; bg.gain.value = 0.25; this.hiss(t, end).connect(bf).connect(bg).connect(g);
    this.env(g, t, 0.02, 0.085 * v, dur * 0.75, dur * 0.25 + 0.15); this.send(g, 1, 0.3, 0.32, 0.1); this.drop(end);
  }
  /** Brass: saws that open as they swell, a stab or a held chord. */
  private brass(notes: number[], t: number, dur: number, v: number) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(), end = t + dur + 0.4; f.type = 'lowpass'; f.Q.value = 1; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(3200, t + 0.06); f.frequency.linearRampToValueAtTime(1300, t + dur);
    for (const m of notes) for (const d of [-6, 6]) this.osc('sawtooth', hz(m), t, end, d).connect(f);
    f.connect(g); this.env(g, t, 0.025, (0.07 * v) / Math.sqrt(notes.length), dur * 0.7, dur * 0.3 + 0.25); this.send(g, 0.9, 0.4, 0, -0.1); this.drop(end);
  }
  /** A trombone's slide: from one note down (or up) to another. */
  private bend(t: number, a: number, b: number, dur: number, v: number) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(), end = t + dur + 0.3, o = this.osc('sawtooth', hz(a), t, end); o.frequency.setValueAtTime(hz(a), t + dur * 0.25); o.frequency.exponentialRampToValueAtTime(hz(b), t + dur);
    f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(1800, t + dur * 0.3); f.frequency.linearRampToValueAtTime(500, t + dur);
    const vib = this.osc('sine', 6, t, end), vg = c.createGain(); vg.gain.value = 18; vib.connect(vg).connect(o.detune); o.connect(f).connect(g); this.env(g, t, 0.03, 0.1 * v, dur * 0.7, 0.25); this.send(g, 1, 0.3); this.drop(end);
  }
  private bell(t: number, n: number, v: number) { const c = this.c, g = c.createGain(), end = t + 2.6; this.osc('sine', hz(n), t, end).connect(g); const p = c.createGain(); p.gain.value = 0.3; this.osc('sine', hz(n) * 2.76, t, t + 1).connect(p).connect(g); this.env(g, t, 0.002, 0.06 * v, 0.01, 2.4); this.send(g, 0.6, 0.6, 0.3, 0.3); this.drop(end); }

  // ---- the band
  private play(t: number) {
    const s = this.step % 16;
    if (s === 0) this.bar++;
    // the end: a soft touchdown lands on a fanfare and bells; a hard one gets a "wah-wah" first
    if (this.ending) return this.coda(t, this.step - this.endAt);
    // a new section starts on the next half bar (the new one begins at its first bar there), and a beat's fill takes it there
    if (this.want !== this.mode && !this.fill && (s === 4 || s === 12)) this.fill = true;
    if (this.fill) {
      const f = s % 8 - 4;   // 0 to 3
      if (f === 0 && this.mode !== 'idle' && this.mode !== 'final') this.rise(t, STEP * 4, 0.6);
      if (this.mode !== 'idle') { this.tom(t, [55, 52, 48, 45][f], 0.8); if (f % 2) this.snare(t, 0.6); }
      if (f === 3) { this.fill = false; const up = this.want !== 'final' && this.want !== 'home'; this.mode = this.want; this.bar = -1; this.step = -1; this.turn = 0; if (up) this.crashAt = this.next + STEP; }
      return;
    }
    if (this.crashAt > 0 && t >= this.crashAt - 0.002) { this.crash(t, 0.9); this.kick(t, 1); this.crashAt = -1; }
    // a gate passed: "ta-da", on the next eighth and the beat after
    if (this.stabs.length && s % 2 === 0) { this.stabs.shift(); const ch = this.chord(); this.brass(ch.map((m) => m + 24), t, STEP * 1.2, 1.1); this.brass(ch.map((m) => m + 24), t + STEP * 3, STEP * 3, 1.1); }
    const m = this.mode, b = ((this.bar % 8) + 8) % 8, ch = this.chord(), root = ch[0] - 12, sp = this.speed;
    if (b === 0 && s === 0) this.turn++;
    // drums
    if (m === 'idle') { if (s % 2 === 0) this.shaker(t, s % 4 ? 0.8 : 1.3, 0); if (s === 0 && this.bar % 2 === 1) this.bass(t, ch[0] - 12, STEP * 6, 0.7, false, true); }
    else if (m === 'hover' || m === 'final') { if (s === 0 || s === 10) this.kick(t, 0.6); if (s % 2 === 0) this.shaker(t, s % 4 ? 0.6 : 1, 0.2); if (m === 'hover' && (s === 4 || s === 12)) this.rim(t, 0.8); }
    else if (m === 'tiptoe') { if (s === 0 || s === 8) this.kick(t, 0.55); if (s === 4 || s === 12 || s === 15) this.rim(t, s === 15 ? 0.5 : 0.9); this.shaker(t, s % 2 ? 0.5 : 0.8, sp); }
    else if (m === 'lift') {
      if (s % 4 === 0 || s === 10) this.kick(t, 1); if (s === 4 || s === 12) { this.snare(t, 0.9); this.clap(t, 1); }
      this.tamb(t, s % 2 ? 0.6 : 1); if (s % 4 === 2) this.hat(t, 0.9, true);
    } else {   // groove, home
      if (s === 0 || s === 7 || s === 8 || (s === 10 && b % 2)) this.kick(t, 1); if (s === 4 || s === 12) { this.snare(t, 0.85); this.clap(t, 0.8); } if (s === 9 || s === 15) this.snare(t, 0.18);
      this.shaker(t, (s % 2 ? 0.55 : 0.9) * (0.6 + 0.4 * sp), sp); if (s % 4 === 2 && sp > 0.3) this.hat(t, 0.4 + 0.6 * sp, s === 14);
    }
    // bass
    if (m !== 'idle') for (const [at, iv, len] of m === 'tiptoe' || m === 'hover' || m === 'final' ? B_LOW : m === 'lift' ? B_LIFT : B_GROOVE) if (at === s) this.bass(t, root + iv, STEP * len * 0.9, m === 'hover' ? 0.8 : 1, iv === 12, m === 'tiptoe' || m === 'final');
    // keys: the piano comps; the clavinet answers on the off-beats; the marimba runs through the avenue
    const keys = ch.slice(1).map((n) => n + 12);
    if (m === 'idle' || m === 'final') { const k = m === 'idle' ? 2.2 : 1; if (s === 0) this.piano(keys, t, STEP * 14, 0.9 * k); if (s === 6 || s === 10) this.piano(keys.slice(1), t, STEP * 3, 0.5 * k); }
    else if (m === 'tiptoe') { if (s === 0) this.piano(keys, t, STEP * 15, 0.7); this.marimba(t, [ch[1], ch[2], ch[3], ch[2]][(s >> 1) % 4] + 24 + (s % 2 ? 12 : 0), s % 2 ? 0.5 : 0.9); }
    else if (m === 'lift') { if (s === 0) { this.piano(keys, t, STEP * 6, 1); this.brass(ch.slice(1).map((n) => n + 12), t, STEP * 14, 0.5); } if (s === 6 || s === 10) this.piano(keys, t, STEP * 2, 0.8); }
    else { if (s === 0 || s === 6 || s === 10) this.piano(keys, t, STEP * (s ? 2 : 4), s ? 0.75 : 1); if (m === 'groove' && this.turn % 2 === 0 && (s === 3 || s === 13)) this.clav(keys.slice(0, 3).map((n) => n + 12), t, 1); }
    // the tune
    const line = m === 'groove' ? HOOK : m === 'tiptoe' ? CALL : m === 'lift' ? CHORUS : undefined;
    if (line) for (const [at, n, len] of line[b]) if (at === s) { this.whistle(t, n, STEP * len * 0.92, 1); if (m === 'lift' && len >= 4) this.brass([n - 12], t, STEP * len * 0.85, 0.45); }
    if (m === 'final' && s === 0 && b % 2 === 0) this.bell(t, ch[2] + 36, 0.6);
  }
  /** The chord of this bar, as MIDI notes from the bass up. */
  private chord() {
    const b = ((this.bar % 8) + 8) % 8, [r, ...iv] = (this.mode === 'tiptoe' ? LOW : this.mode === 'lift' ? LIFT : VERSE)[b];
    return [r + 12, ...iv.map((i) => r + 12 + i)];
  }
  /** After the touchdown. */
  private coda(t: number, e: number) {
    const F = [53, 57, 60, 64, 67];
    if (this.ending === 'hard' && e === 0) { this.bend(t, 70, 69, STEP * 2, 1); this.bend(t + STEP * 2.5, 69, 68, STEP * 2, 1); this.bend(t + STEP * 5, 68, 64, STEP * 5, 1.1); }
    const at = this.ending === 'hard' ? 10 : 0;
    if (e === at) { this.crash(t, 1); this.kick(t, 1); this.bass(t, 41, STEP * 14, 1, false, false); this.brass(F.map((n) => n + 12), t, STEP * 14, 1); this.piano(F.map((n) => n + 12), t, STEP * 16, 1); }
    if (e > at && e <= at + 10 && (e - at) % 2 === 0) this.bell(t, [77, 81, 84, 88, 89][(e - at) / 2 - 1], 0.8);
    if (e === at + 2 && this.ending === 'soft') this.whistle(t, 84, STEP * 12, 0.9);
  }
}
