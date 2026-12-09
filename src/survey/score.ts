// The score for "Go Find the Launch Site" in XG: a band made of oscillators, written here and played live, so it can follow
// the ride. A gallop at 150 to the minute in E minor (i · VI · III · VII): drums, a bass that gallops with them, a chugging
// rhythm part, strings, and a tune over the top with an answer and a bridge. It plays harder the faster the bike goes and
// thins out when it stands; each mark found brings another part in (the plucked run, then horns under the tune); with every
// mark found it turns to G major for the run to the site; a spill pulls it under until the rider is up again; and when the
// stake goes in it lands on one chord and leaves bells and strings for the last shot.
// Everything goes into the game's music bus, so mute still works. (In SD and HD the level's tune is the song `ride` in audio.ts.)
import { musicOut, perNote } from '../audio';

const BPM = 150, STEP = 60 / BPM / 4;   // a sixteenth
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** A bar: its root (MIDI, in the bass), and whether its third is minor (3) or major (4). */
type Bar = [number, number];
type Tune = [step: number, note: number, len: number][][];
const VERSE: Bar[] = [[40, 3], [36, 4], [43, 4], [38, 4], [40, 3], [36, 4], [38, 4], [38, 4]];
const BRIDGE: Bar[] = [[45, 3], [40, 3], [36, 4], [38, 4], [45, 3], [40, 3], [36, 4], [35, 4]];
const HOME: Bar[] = [[43, 4], [38, 4], [40, 3], [36, 4], [43, 4], [38, 4], [36, 4], [38, 4]];
/** The tune, its answer, the bridge's slower line, and the tune of the run home. */
const T1: Tune = [
  [[0, 76, 3], [3, 79, 1], [4, 83, 6], [10, 81, 2], [12, 79, 4]], [[0, 76, 3], [3, 79, 1], [4, 84, 6], [10, 83, 2], [12, 79, 4]],
  [[0, 74, 3], [3, 79, 1], [4, 83, 4], [8, 86, 6], [14, 83, 2]], [[0, 81, 6], [6, 78, 2], [8, 74, 8]],
  [[0, 76, 3], [3, 79, 1], [4, 83, 6], [10, 86, 2], [12, 88, 4]], [[0, 91, 4], [4, 88, 4], [8, 84, 6], [14, 83, 2]],
  [[0, 81, 3], [3, 83, 1], [4, 86, 4], [8, 90, 4], [12, 86, 4]], [[0, 86, 6], [6, 83, 2], [8, 81, 4], [12, 78, 2], [14, 74, 2]],
];
const T2: Tune = [
  [[0, 83, 3], [3, 81, 1], [4, 79, 4], [8, 76, 4], [12, 79, 2], [14, 81, 2]], [[0, 84, 6], [6, 83, 2], [8, 79, 4], [12, 76, 4]],
  [[0, 79, 3], [3, 83, 1], [4, 86, 4], [8, 91, 6], [14, 90, 2]], [[0, 90, 4], [4, 86, 4], [8, 81, 8]],
  [[0, 88, 3], [3, 86, 1], [4, 83, 4], [8, 88, 3], [11, 86, 1], [12, 83, 4]], [[0, 84, 3], [3, 86, 1], [4, 88, 6], [10, 91, 2], [12, 88, 4]],
  [[0, 86, 6], [6, 88, 2], [8, 90, 8]], [[0, 90, 4], [4, 93, 4], [8, 86, 8]],
];
const TB: Tune = [
  [[0, 72, 8], [8, 76, 8]], [[0, 71, 8], [8, 67, 8]], [[0, 67, 8], [8, 72, 8]], [[0, 74, 12], [12, 78, 4]],
  [[0, 76, 8], [8, 81, 8]], [[0, 79, 8], [8, 76, 8]], [[0, 72, 4], [4, 76, 4], [8, 79, 8]], [[0, 78, 8], [8, 75, 4], [12, 78, 4]],
];
const TH: Tune = [
  [[0, 79, 3], [3, 83, 1], [4, 86, 6], [10, 83, 2], [12, 86, 4]], [[0, 90, 6], [6, 86, 2], [8, 81, 8]],
  [[0, 79, 3], [3, 83, 1], [4, 88, 6], [10, 86, 2], [12, 83, 4]], [[0, 84, 6], [6, 88, 2], [8, 91, 8]],
  [[0, 91, 3], [3, 90, 1], [4, 86, 4], [8, 83, 4], [12, 86, 4]], [[0, 90, 4], [4, 93, 4], [8, 90, 4], [12, 86, 4]],
  [[0, 88, 6], [6, 86, 2], [8, 84, 4], [12, 88, 4]], [[0, 86, 8], [8, 90, 4], [12, 93, 4]],
];
/** The order of the sections, eight bars each: the tune, its answer, the tune, the bridge. */
const ORDER = [0, 1, 0, 2];
type Part = 'drum' | 'bass' | 'chug' | 'pad' | 'lead' | 'arp' | 'horn';

/** What the ride is doing, for the score to follow: how fast (0 standing to 1 flat out), how many marks are found of how many, a spill, the stake in. */
export interface Riding { heat: number; found: number; marks: number; down: boolean; staked: boolean }

export class RideScore {
  /** What the instruments make notes with: the context, through `perNote()` (audio.ts), which unplugs each note when it is over. */
  private c: AudioContext; private n: ReturnType<typeof perNote>; private out: GainNode; private tone: BiquadFilterNode; private wet: GainNode; private echo: GainNode; private noise: AudioBuffer;
  private timer?: number; private next = 0; private step = 0; private crashAt = -1; private curve = Float32Array.from({ length: 256 }, (_, i) => Math.tanh(((i / 255) * 2 - 1) * 3.5));
  private lvl: Record<Part, number> = { drum: 0, bass: 0, chug: 0, pad: 0, lead: 0, arp: 0, horn: 0 };
  private r: Riding = { heat: 0, found: 0, marks: 5, down: false, staked: false }; private home = false; private end = -1; private still = 0; private fill = 0; private was = { found: 0, down: false };
  constructor() {
    const { ctx, bus } = musicOut(), c = ctx; this.n = perNote(ctx); this.c = this.n.c;
    // everything through one filter (a spill shuts it), then to the music bus; a short room and an echo of three sixteenths beside it
    this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 18000; this.tone.Q.value = 0.5; this.tone.connect(bus);
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(this.tone);
    const len = Math.floor(c.sampleRate * 1.7), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += (0.55 * (1 - t) + 0.06) * (Math.random() * 2 - 1 - lp); d[i] = lp * (1 - t) ** 3 * (i < 200 ? i / 200 : 1); } }
    const room = c.createConvolver(); room.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 1.1; this.wet.connect(room).connect(this.out);
    const dl = c.createDelay(1), fb = c.createGain(), dlp = c.createBiquadFilter(); dl.delayTime.value = STEP * 3; fb.gain.value = 0.34; dlp.type = 'lowpass'; dlp.frequency.value = 2600;
    this.echo = c.createGain(); this.echo.gain.value = 1; this.echo.connect(dl); dl.connect(dlp).connect(fb).connect(dl); dlp.connect(this.out);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }
  start() { const c = this.c; this.out.gain.setTargetAtTime(0.62, c.currentTime, 0.3); this.next = c.currentTime + 0.1; this.step = 0; this.timer = window.setInterval(() => this.tick(), 40); }
  /** Follow the ride. */
  set(r: Riding) { this.r = r; }
  stop(fade = 1.2) {
    if (this.timer !== undefined) clearInterval(this.timer); this.timer = undefined;
    const c = this.c, o = this.out, f = this.tone; o.gain.cancelScheduledValues(c.currentTime); o.gain.setTargetAtTime(0, c.currentTime, fade / 3); setTimeout(() => { o.disconnect(); f.disconnect(); this.n.sweep(Infinity); }, (fade + 3) * 1000);
  }

  /** The note just made is over at `end` (each instrument ends with this). */
  private drop(end: number) { this.n.drop(end); }

  // ---- instruments
  private env(g: GainNode, t: number, a: number, peak: number, hold: number, rel: number) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel); }
  private send(n: AudioNode, dry: number, wet = 0, echo = 0, pan = 0) {
    const c = this.c, p = c.createStereoPanner(); p.pan.value = pan; n.connect(p);
    for (const [v, to] of [[dry, this.out], [wet, this.wet], [echo, this.echo]] as [number, AudioNode][]) if (v > 0) { const g = c.createGain(); g.gain.value = v; p.connect(g).connect(to); }
  }
  private osc(type: OscillatorType, f: number, t: number, end: number, det = 0) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(end); return o; }
  private hiss(t: number, end: number) { const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(t, Math.random()); s.stop(end); return s; }
  private kick(t: number, v: number) {
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(43, t + 0.1); o.start(t); o.stop(t + 0.4); o.connect(g); this.env(g, t, 0.002, 0.62 * v, 0.03, 0.22); this.send(g, 1);
    const f = c.createBiquadFilter(), g2 = c.createGain(); f.type = 'highpass'; f.frequency.value = 2200; this.hiss(t, t + 0.05).connect(f).connect(g2); this.env(g2, t, 0.001, 0.12 * v, 0.004, 0.02); this.send(g2, 1); this.drop(t + 0.4);
  }
  private snare(t: number, v: number) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.frequency.value = 2000; f.Q.value = 0.6; this.hiss(t, t + 0.3).connect(f).connect(g); this.env(g, t, 0.001, 0.3 * v, 0.02, 0.16); this.send(g, 1, 0.3);
    const o = c.createOscillator(), g2 = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.08); o.start(t); o.stop(t + 0.2); o.connect(g2); this.env(g2, t, 0.001, 0.22 * v, 0.01, 0.09); this.send(g2, 1, 0.15); this.drop(t + 0.3);
  }
  private hat(t: number, v: number, open = false) { const f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'highpass'; f.frequency.value = 7200; this.hiss(t, t + 0.4).connect(f).connect(g); this.env(g, t, 0.001, 0.075 * v, 0.004, open ? 0.22 : 0.035); this.send(g, 1, 0, 0, 0.25); this.drop(t + 0.4); }
  private tom(t: number, n: number, v: number) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(hz(n) * 1.5, t); o.frequency.exponentialRampToValueAtTime(hz(n), t + 0.07); o.start(t); o.stop(t + 0.5); o.connect(g); this.env(g, t, 0.002, 0.36 * v, 0.02, 0.24); this.send(g, 1, 0.3, 0, (n - 45) / 14); this.drop(t + 0.5); }
  private crash(t: number, v: number) { const f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'highpass'; f.frequency.value = 4600; this.hiss(t, t + 2.6).connect(f).connect(g); this.env(g, t, 0.004, 0.17 * v, 0.05, 2.2); this.send(g, 0.8, 0.5); this.drop(t + 2.6); }
  private rise(t: number, dur: number, v: number) { const f = this.c.createBiquadFilter(), g = this.c.createGain(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur); this.hiss(t, t + dur + 0.1).connect(f).connect(g); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * v, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.05); this.send(g, 0.8, 0.4); this.drop(t + dur + 0.1); }
  /** The bass: a saw with a square under it, the filter snapping shut on each note. */
  private bass(t: number, n: number, dur: number, v: number) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 3; f.frequency.setValueAtTime(1300, t); f.frequency.exponentialRampToValueAtTime(240, t + dur);
    this.osc('sawtooth', hz(n), t, t + dur + 0.1).connect(f); const sq = c.createGain(); sq.gain.value = 0.7; this.osc('square', hz(n - 12), t, t + dur + 0.1).connect(sq).connect(f);
    f.connect(g); this.env(g, t, 0.004, 0.2 * v, dur * 0.6, dur * 0.4); this.send(g, 1); this.drop(t + dur + 0.1);
  }
  /** The rhythm part: a root and its fifth, overdriven. Short and shut for the chug, let ring for an accent. */
  private chug(t: number, n: number, v: number, ring: boolean) {
    const c = this.c, pre = c.createGain(), sh = c.createWaveShaper(), f = c.createBiquadFilter(), g = c.createGain(); sh.curve = this.curve;
    pre.gain.value = 0.5; f.type = 'lowpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(ring ? 3400 : 1500, t); f.frequency.exponentialRampToValueAtTime(ring ? 1500 : 600, t + (ring ? 0.5 : 0.1));
    const end = t + (ring ? 0.7 : 0.16); for (const [m, d] of [[n + 12, -7], [n + 19, 6], [n + 24, 3]]) this.osc('sawtooth', hz(m), t, end, d).connect(pre);
    pre.connect(sh).connect(f).connect(g); this.env(g, t, 0.003, (ring ? 0.085 : 0.07) * v, ring ? 0.2 : 0.03, ring ? 0.4 : 0.07); this.send(g, 1, ring ? 0.25 : 0.08, 0, -0.3); this.drop(end);
  }
  private pad(notes: number[], t: number, dur: number, v: number) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1900, t + dur * 0.5); f.frequency.linearRampToValueAtTime(1100, t + dur + 0.6);
    for (const n of notes) for (const d of [-9, 8]) this.osc('sawtooth', hz(n), t, t + dur + 0.9, d).connect(f);
    f.connect(g); this.env(g, t, 0.25, (0.16 * v) / notes.length, dur - 0.25, 0.7); this.send(g, 0.6, 0.5, 0, 0.2); this.drop(t + dur + 0.9);
  }
  /** The tune's voice: two saws and a square an octave down, a little late vibrato, bright, with the echo behind it. */
  private lead(t: number, n: number, dur: number, v: number) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(), end = t + dur + 0.3; f.type = 'lowpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(3600, t + 0.05); f.frequency.linearRampToValueAtTime(2000, t + dur);
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.8; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(9, t + Math.min(dur, 0.35)); vib.connect(vg); vib.start(t); vib.stop(end);
    for (const [type, m, d, a] of [['sawtooth', n, -6, 1], ['sawtooth', n, 7, 1], ['square', n - 12, 0, 0.5]] as [OscillatorType, number, number, number][]) { const o = this.osc(type, hz(m), t, end, d), og = c.createGain(); og.gain.value = a; vg.connect(o.detune); o.connect(og).connect(f); }
    f.connect(g); this.env(g, t, 0.012, 0.075 * v, dur * 0.8, dur * 0.2 + 0.1); this.send(g, 1, 0.3, 0.3, 0.12); this.drop(end);
  }
  /** Horns under the tune: saws that open as the note swells. */
  private horn(t: number, n: number, dur: number, v: number) {
    const c = this.c, f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(1900, t + 0.12); f.frequency.linearRampToValueAtTime(800, t + dur + 0.3);
    for (const [m, d] of [[n, -5], [n, 5], [n - 12, 0]]) this.osc('sawtooth', hz(m), t, t + dur + 0.5, d).connect(f);
    f.connect(g); this.env(g, t, 0.05, 0.06 * v, dur * 0.8, dur * 0.2 + 0.2); this.send(g, 0.8, 0.5, 0, -0.2); this.drop(t + dur + 0.5);
  }
  private pluck(t: number, n: number, v: number, long = false) {
    const g = this.c.createGain(), end = t + (long ? 3 : 0.5); this.osc('triangle', hz(n), t, end).connect(g); const g2 = this.c.createGain(); g2.gain.value = 0.3; this.osc('sine', hz(n + 12) * 1.002, t, end).connect(g2).connect(g);
    this.env(g, t, 0.003, 0.07 * v, 0.01, long ? 2.4 : 0.22); this.send(g, long ? 0.5 : 0.8, long ? 0.9 : 0.2, long ? 0.4 : 0.25, 0.35); this.drop(end);
  }

  private tick() {
    const c = this.c;
    while (this.next < c.currentTime + 0.2) { this.play(this.next); this.step++; this.next += STEP; }
    this.n.sweep(c.currentTime);
  }
  /** One sixteenth. */
  private play(t: number) {
    const r = this.r, L = this.lvl;
    // things that happen once: a mark found, a spill and the getting up from it, the turn for home, the stake
    if (r.found > this.was.found) { this.crash(t, 0.8); (this.home ? [79, 83, 86, 91, 95] : [76, 79, 83, 88, 91]).forEach((n, i) => this.pluck(t + i * STEP * 0.5, n, 1.2)); if (r.found >= r.marks && !this.home) this.fill = 1; }
    if (r.down !== this.was.down) { const n = this.c.currentTime; this.tone.frequency.cancelScheduledValues(n); this.tone.frequency.setTargetAtTime(r.down ? 360 : 18000, n, r.down ? 0.07 : 0.25); if (!r.down) { this.fill = 1; } }
    this.was = { found: r.found, down: r.down };
    if (r.staked && this.end < 0) { this.end = this.step; this.crash(t, 1); this.kick(t, 1); [43, 55, 62, 67, 71, 74, 79].forEach((n) => this.horn(t, n, 2.6, 0.55)); }
    // a fill sends the bar home, so the next thing starts on a one
    if (this.fill && this.step % 16 >= 12 && this.end < 0) { const s = this.step % 16; this.tom(t, [52, 50, 47, 43][s - 12], 0.9); this.snare(t, 0.5 + 0.1 * (s - 12)); if (s === 12) this.rise(t, STEP * 4, 1);
      if (s === 15) { this.fill = 0; if (r.found >= r.marks) this.home = true; this.step = -1; this.lvl.drum = 1; this.crashAt = this.next + STEP; } return; }
    if (this.crashAt > 0 && t >= this.crashAt - 0.001) { this.crash(t, 0.9); this.crashAt = -1; }
    const s = this.step % 16, bar = Math.floor(this.step / 16), sec = this.home ? 3 : ORDER[Math.floor(bar / 8) % 4], [root, third] = (sec === 3 ? HOME : sec === 2 ? BRIDGE : VERSE)[bar % 8];
    const chord = [root + 12, root + 12 + third, root + 19, root + 24];
    if (this.end >= 0) {   // after the stake: bells up the chord over held strings, and nothing else
      const e = this.step - this.end, hb = HOME[Math.floor(e / 32) % 8], hc = [hb[0] + 24, hb[0] + 24 + hb[1], hb[0] + 31, hb[0] + 36, hb[0] + 36 + hb[1]];
      if (e % 32 === 0) this.pad([hb[0], hb[0] + 12, hb[0] + 12 + hb[1], hb[0] + 19, hb[0] + 24], t, STEP * 32, 1.5);
      if (e > 16 && e % 4 === 0) this.pluck(t, hc[[0, 2, 1, 3, 2, 4, 3, 1][(e / 4) % 8]] + 12, 0.75, true);
      return;
    }
    // how loud each part wants to be: by the speed, the marks found, and whether the rider is on the bike
    this.still = r.heat < 0.06 ? this.still + STEP : 0; const go = r.down ? 0 : this.still > 2.5 ? 0.3 : 1, found = this.home ? r.marks : r.found;
    const want: Record<Part, number> = { drum: go * (0.6 + 0.4 * r.heat), bass: r.down ? 0.5 : 0.85, chug: go >= 1 ? Math.min(1, Math.max(0, (r.heat - 0.15) / 0.45)) : 0, pad: 0.7, lead: go >= 1 ? Math.min(1, 0.6 + 0.14 * found) : 0, arp: go >= 1 && found >= 1 ? 0.8 : 0, horn: go >= 1 && (found >= 3 || this.home) ? 0.9 : 0 };
    for (const k of Object.keys(L) as Part[]) L[k] += (want[k] - L[k]) * 0.09;
    // the drums: a gallop on the kick and the hats, the snare on two and four, a crash on each eighth bar
    if (L.drum > 0.05) { const d = L.drum;
      if (s === 0 || s === 6 || s === 8 || s === 14 || (r.heat > 0.7 && (s === 4 || s === 12))) this.kick(t, d);
      if (s === 4 || s === 12) this.snare(t, d); if (s % 4 !== 1) this.hat(t, d * (s % 4 ? 0.55 : 1), s === 14 && bar % 2 === 1);
      if (s === 0 && bar % 8 === 0 && d > 0.5) this.crash(t, 0.6); if (bar % 8 === 7 && s >= 12 && d > 0.5) this.tom(t, [52, 50, 47, 43][s - 12], 0.7); }
    if (L.bass > 0.05 && s % 4 !== 1) this.bass(t, root + (s === 12 ? 7 : s === 14 ? 12 : s === 15 ? 7 : 0), STEP * (s % 4 === 0 ? 1.6 : 0.9), L.bass * (s % 4 ? 0.8 : 1));
    if (L.chug > 0.05 && s % 2 === 0) this.chug(t, root, L.chug, s === 0 || s === 10);
    if (s === 0 && L.pad > 0.05) this.pad(chord, t, STEP * 16, L.pad);
    if (L.arp > 0.05) this.pluck(t, chord[[0, 2, 1, 2, 3, 2, 1, 2][s % 8]] + 12, L.arp * 0.6);
    for (const [at, n, len] of (sec === 3 ? TH : sec === 2 ? TB : sec === 1 ? T2 : T1)[bar % 8]) if (at === s) {
      if (L.lead > 0.05) this.lead(t, n, STEP * len * 0.92, L.lead); if (L.horn > 0.05 && len >= 3) this.horn(t, n - 12, STEP * len * 0.9, L.horn);
    }
  }
}
