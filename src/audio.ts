// All sound is synthesised with the Web Audio API: no audio files, nothing to license.
// Three parts: one-shot effects (`snd`), continuous loops (`loop`) and a small step sequencer (`music`).
// The sequencer plays the default score (SONGS, below) or one of the alternative soundtracks in soundtracks.ts.
import { SOUNDTRACKS } from './soundtracks';

const PREF = 'carbon-to-orbit-audio';
let ctx: AudioContext | undefined;
let master: GainNode, out: DynamicsCompressorNode, musicBus: GainNode, sfxBus: GainNode, noiseBuf: AudioBuffer;
let recDest: MediaStreamAudioDestinationNode | undefined;
let isMuted = false;
try { isMuted = localStorage.getItem(PREF) === 'off'; } catch { /* default on */ }
const LEVEL = 0.85;

function ac(): AudioContext {
  if (ctx) return ctx;
  ctx = new AudioContext();
  // iOS treats Web Audio as "ambient" sound, which the ring/silent switch on the side of the phone mutes. A game's
  // music is "playback": it plays whatever the switch says, and the 🔊 button is how a player silences it. (Safari 16.4+.)
  try { const s = (navigator as { audioSession?: { type: string } }).audioSession; if (s) s.type = 'playback'; } catch { /* older browsers: the switch decides */ }
  wire(ctx, isMuted ? 0 : LEVEL);
  return ctx;
}
/** Build the mixer on a context: music and effects buses into the master gain, then a compressor. */
function wire(c: BaseAudioContext, level: number) {
  master = c.createGain(); master.gain.value = level;
  out = c.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 5; out.attack.value = 0.004; out.release.value = 0.2;
  master.connect(out).connect(c.destination);
  musicBus = c.createGain(); musicBus.gain.value = 0.62; musicBus.connect(master);
  sfxBus = c.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
/**
 * Browsers only start audio after a user gesture; call this from every key press, click and tap (it is cheap once the
 * sound is running). Not only "suspended": iOS puts the context in "interrupted" after a phone call or a trip to
 * another app, and it stays silent until the next gesture resumes it.
 */
export function unlock() { const c = ac(); if (c.state !== 'running') c.resume().catch(() => { /* not a gesture the browser accepts; the next one will be */ }); }
/** Back from another tab or app: start the sound again where the browser allows it without a tap. */
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (ctx && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => { /* the next tap resumes it */ }); });
export const muted = () => isMuted;
export function setMuted(m: boolean) {
  isMuted = m; const c = ac(); master.gain.setTargetAtTime(m ? 0 : LEVEL, c.currentTime, 0.03);
  try { localStorage.setItem(PREF, m ? 'off' : 'on'); } catch { /* private mode */ }
  const b = document.getElementById('mute'); if (b) b.textContent = m ? '🔇' : '🔊';
}
/** Audio stream for the dev gameplay recorder: the whole mix, or only the sound effects (for footage that gets its own music). */
export function recStream(sfxOnly = false) {
  const c = ac();
  if (!recDest) { recDest = c.createMediaStreamDestination(); if (sfxOnly) { const g = c.createGain(); g.gain.value = 0.7; sfxBus.connect(g).connect(recDest); } else out.connect(recDest); }
  return recDest.stream;
}
/** For a level that brings its own score (gfx3d/score.ts): the context and the music bus, so mute and the mix still apply. */
export function musicOut() { const c = ac(); return { ctx: c, bus: musicBus as AudioNode }; }
/**
 * For a score that makes new nodes for every note (src/survey/score.ts, src/gfx3d/score.ts): `c` stands in for the context and
 * keeps every node it makes; `drop(end)` says the note just made is over at `end`; `sweep(now)`, from the scheduler, unplugs what
 * is past (`sweep(Infinity)`: all of it). A finished note left plugged in stays in the mix until the browser collects it, and the
 * audio thread works through every one of them, every 128 samples: with some 330 new nodes a second the open ride's score broke
 * up after ten to thirty seconds and then stopped the sound altogether (spec §10.30, 9 Dec 2026).
 */
export function perNote(ctx: AudioContext) {
  const bag: AudioNode[] = []; let trash: [number, AudioNode[]][] = [];
  const c = new Proxy(ctx, { get: (o, k) => { const v = Reflect.get(o, k, o); return typeof v !== 'function' ? v : String(k).startsWith('create') ? (...a: unknown[]) => { const n = v.apply(o, a); if (n instanceof AudioNode) bag.push(n); return n; } : v.bind(o); } });
  return {
    c,
    drop(end: number) { trash.push([end + 0.15, bag.splice(0)]); },
    sweep(now: number) { trash = trash.filter(([at, ns]) => { if (at > now) return true; for (const n of ns) n.disconnect(); return false; }); },
    /** How many nodes are still plugged in. */
    get waiting() { return trash.reduce((k, x) => k + x[1].length, 0) + bag.length; },
  };
}
/** For a level that synthesises its own effects (src/hull/sound.ts): the context and the effects bus, so mute and the mix still apply. */
export function sfxOut() { const c = ac(); return { ctx: c, bus: sfxBus as AudioNode }; }
/** For tests: the context state and how many loops are running. */
export const audioState = () => ({ state: ctx?.state, muted: isMuted, song: playing?.name, loops: loops.size });

// ---------------------------------------------------------------- primitives
interface ToneOpt { f: number; to?: number; dur: number; type?: OscillatorType; vol?: number; at?: number; a?: number; bus?: AudioNode; vib?: number; lp?: number }
function tone(o: ToneOpt) {
  const c = ac(), t = c.currentTime + (o.at || 0), a = o.a ?? 0.005;
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = o.type || 'triangle'; osc.frequency.setValueAtTime(o.f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + o.dur);
  if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.5; lg.gain.value = o.f * o.vib; l.connect(lg).connect(osc.frequency); l.start(t + 0.08); l.stop(t + o.dur + 0.1); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol ?? 0.15, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  let node: AudioNode = osc;
  if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; node.connect(f); node = f; }
  node.connect(g).connect(o.bus || sfxBus);
  osc.start(t); osc.stop(t + o.dur + 0.05);
}
interface NoiseOpt { dur: number; vol?: number; type?: BiquadFilterType; f?: number; to?: number; q?: number; at?: number; a?: number; bus?: AudioNode }
function noise(o: NoiseOpt) {
  const c = ac(), t = c.currentTime + (o.at || 0), a = o.a ?? 0.005;
  const src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noiseBuf; src.loop = true;
  flt.type = o.type || 'lowpass'; flt.frequency.setValueAtTime(o.f || 1000, t); flt.Q.value = o.q ?? 0.7;
  if (o.to) flt.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.vol ?? 0.2, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(flt).connect(g).connect(o.bus || sfxBus);
  src.start(t, Math.random()); src.stop(t + o.dur + 0.05);
}
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
/**
 * One toot of a car's two-tone horn: two horns a major third apart (about 410 and 515 Hz), their buzz from a square and a
 * saw driven a little into clipping, shaped by the horns' resonances (a broad one near 1.5 kHz, a narrower one near 2.6 kHz)
 * and kept off the top so it is not shrill. Quick to sound, quick to stop.
 */
function toot(c: AudioContext, t: number, dur: number) {
  const pre = c.createGain(), shaper = c.createWaveShaper(), curve = new Float32Array(512); pre.gain.value = 0.55;
  for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; curve[i] = Math.tanh(x * 2.4); } shaper.curve = curve;
  const hp = c.createBiquadFilter(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), lp = c.createBiquadFilter(), g = c.createGain();
  hp.type = 'highpass'; hp.frequency.value = 300; f1.type = 'peaking'; f1.frequency.value = 1500; f1.Q.value = 1.1; f1.gain.value = 7; f2.type = 'peaking'; f2.frequency.value = 2600; f2.Q.value = 2.2; f2.gain.value = 4;
  lp.type = 'lowpass'; lp.frequency.value = 3400; lp.Q.value = 0.5;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.085, t + 0.012); g.gain.setValueAtTime(0.085, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.045);
  for (const [f, type] of [[410, 'square'], [515, 'sawtooth']] as [number, OscillatorType][]) {
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.025); // the diaphragm comes up to pitch
    o.connect(pre); o.start(t); o.stop(t + dur + 0.08);
  }
  pre.connect(shaper).connect(hp).connect(f1).connect(f2).connect(lp).connect(g).connect(sfxBus);
}

/** Kept for older call sites: a plain beep with an optional pitch slide in Hz. */
export function beep(freq = 440, dur = 0.08, type: OscillatorType = 'square', vol = 0.04, slide = 0) {
  tone({ f: freq, to: slide ? Math.max(30, freq + slide) : undefined, dur, type, vol: vol * 2.2, lp: type === 'square' || type === 'sawtooth' ? 2600 : undefined });
}

// ---------------------------------------------------------------- named effects
export const snd = {
  // interface
  move: () => tone({ f: 620, to: 780, dur: 0.06, vol: 0.1 }),
  select: () => { tone({ f: 660, dur: 0.07, vol: 0.12 }); tone({ f: 990, dur: 0.12, vol: 0.12, at: 0.06 }); },
  deny: () => { tone({ f: 150, dur: 0.14, type: 'sawtooth', vol: 0.12, lp: 900 }); tone({ f: 112, dur: 0.18, type: 'sawtooth', vol: 0.12, lp: 900, at: 0.1 }); },
  step: () => noise({ dur: 0.05, vol: 0.07, type: 'bandpass', f: 500, q: 1.5 }),
  // platform levels
  jump: () => tone({ f: 300, to: 620, dur: 0.14, type: 'sine', vol: 0.16 }),
  land: () => noise({ dur: 0.07, vol: 0.09, f: 320 }),
  /** A gate passed: a small bell, a step further up the F major pentatonic each time (F G A C D F G A, from F5). */
  chime: (i: number) => { const f = hz([77, 79, 81, 84, 86, 89, 91, 93][Math.max(0, Math.min(7, i))]);
    tone({ f, dur: 1.1, type: 'sine', vol: 0.13, a: 0.004 }); tone({ f: f * 2.0, dur: 0.6, type: 'sine', vol: 0.045, a: 0.003 }); tone({ f: f * 2.76, dur: 0.35, type: 'sine', vol: 0.03, a: 0.002 }); tone({ f: f * 0.5, dur: 0.5, type: 'triangle', vol: 0.03, a: 0.01 }); },
  /** The hover check passed: two soft bells rising, A to C, under the gates' chimes. */
  steady: () => { for (const [m, at] of [[69, 0], [72, 0.13]]) { const f = hz(m); tone({ f, dur: 0.9, type: 'sine', vol: 0.1, a: 0.004, at }); tone({ f: f * 2, dur: 0.45, type: 'sine', vol: 0.03, a: 0.003, at }); } },
  /** A cymbal swelling into a moment, for dur seconds, then cut. */
  swell: (dur: number) => { noise({ dur, vol: 0.07, type: 'highpass', f: 4500, to: 7500, a: dur * 0.92 }); noise({ dur: dur * 0.95, vol: 0.03, type: 'bandpass', f: 9000, q: 0.6, a: dur * 0.9 }); },
  /** Between the balloons: the downwash thrums their skins, a low soft knock and a hum that falls. */
  thrum: () => { tone({ f: hz(41), to: hz(36), dur: 0.55, type: 'sine', vol: 0.12, a: 0.01, vib: 0.05 }); noise({ dur: 0.3, vol: 0.05, type: 'bandpass', f: 260, q: 3, a: 0.01 }); tone({ f: hz(53), to: hz(48), dur: 0.4, type: 'sine', vol: 0.05, a: 0.01, at: 0.08 }); },
  /** Skids set down softly on the grass: two quick dry brushes, a little thump under them. */
  scuff: () => { noise({ dur: 0.16, vol: 0.1, type: 'bandpass', f: 1500, to: 650, q: 0.8, a: 0.01 }); noise({ dur: 0.2, vol: 0.08, type: 'bandpass', f: 1200, to: 500, q: 0.8, a: 0.01, at: 0.07 }); tone({ f: 72, to: 46, dur: 0.16, type: 'sine', vol: 0.16 }); },
  /** Under the power line: a fast rush of air, and two notes rising, C to F. */
  under: () => { noise({ dur: 0.45, vol: 0.09, type: 'bandpass', f: 700, to: 2400, q: 0.7, a: 0.12 }); noise({ dur: 0.5, vol: 0.06, type: 'bandpass', f: 2400, to: 600, q: 0.8, a: 0.02, at: 0.38 });
    for (const [m, at] of [[72, 0.12], [77, 0.24]]) { const f = hz(m); tone({ f, dur: 0.9, type: 'sine', vol: 0.11, a: 0.004, at }); tone({ f: f * 2, dur: 0.45, type: 'sine', vol: 0.035, a: 0.003, at }); tone({ f: f * 3.01, dur: 0.25, type: 'sine', vol: 0.02, a: 0.002, at }); } },
  /** A red-tailed hawk, some way off: a hoarse scream that falls away. */
  hawk: () => { tone({ f: 2950, to: 2050, dur: 1.5, type: 'sawtooth', vol: 0.035, lp: 4000, a: 0.09, vib: 0.012 }); tone({ f: 2950 * 1.5, to: 2050 * 1.5, dur: 1.3, type: 'sine', vol: 0.01, a: 0.09 }); noise({ dur: 1.4, vol: 0.035, type: 'bandpass', f: 2700, to: 1900, q: 5, a: 0.1 }); },
  /** A cow lowing, across the field: from A down to F, through a nasal mouth. */
  moo: () => { const c = ac(), t = c.currentTime, o = c.createOscillator(), f1 = c.createBiquadFilter(), f2 = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(hz(45) * 0.97, t); o.frequency.linearRampToValueAtTime(hz(45), t + 0.25); o.frequency.exponentialRampToValueAtTime(hz(41), t + 1.4);
    f1.type = 'bandpass'; f1.frequency.setValueAtTime(420, t); f1.frequency.linearRampToValueAtTime(720, t + 0.5); f1.frequency.linearRampToValueAtTime(380, t + 1.4); f1.Q.value = 2.5; f2.type = 'lowpass'; f2.frequency.value = 1400;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.2); g.gain.setValueAtTime(0.22, t + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.connect(f1).connect(f2).connect(g).connect(sfxBus); o.start(t); o.stop(t + 1.55); },
  /** A tape gate's ribbon, in the downwash as it goes over it: a quick flutter and a snap. */
  tape: () => { const c = ac(), t = c.currentTime, src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), am = c.createGain(), l = c.createOscillator(), lg = c.createGain();
    src.buffer = noiseBuf; src.loop = true; bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 1.2; l.type = 'square'; l.frequency.setValueAtTime(42, t); l.frequency.linearRampToValueAtTime(28, t + 0.4); lg.gain.value = 0.5; am.gain.value = 0.5; l.connect(lg).connect(am.gain);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.11, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    src.connect(bp).connect(am).connect(g).connect(sfxBus); src.start(t, Math.random()); l.start(t); src.stop(t + 0.5); l.stop(t + 0.5);
    noise({ dur: 0.05, vol: 0.08, type: 'highpass', f: 3500, at: 0.02 }); },
  /** Down on the mat: a held chord of F, swelling in and dying slowly. */
  resolve: () => { for (const [m, v] of [[53, 0.07], [57, 0.05], [60, 0.05], [65, 0.05], [72, 0.03]] as [number, number][]) { const f = hz(m);
    tone({ f, dur: 4.5, type: 'sine', vol: v, a: 0.35 }); tone({ f: f * 1.003, dur: 4.2, type: 'triangle', vol: v * 0.35, a: 0.4, lp: 1800 }); } },
  pickup: () => { tone({ f: 880, dur: 0.08, vol: 0.14 }); tone({ f: 1320, dur: 0.16, vol: 0.14, at: 0.07 }); tone({ f: 2640, dur: 0.2, type: 'sine', vol: 0.04, at: 0.07 }); },
  egg: () => [1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone({ f, dur: 0.5, type: 'sine', vol: 0.11, at: i * 0.07 })),
  hurt: () => { tone({ f: 320, to: 90, dur: 0.3, type: 'sawtooth', vol: 0.16, lp: 1400 }); noise({ dur: 0.25, vol: 0.14, type: 'highpass', f: 2500 }); },
  splash: () => { noise({ dur: 0.5, vol: 0.3, type: 'bandpass', f: 1800, to: 300, q: 0.6 }); tone({ f: 160, to: 60, dur: 0.3, type: 'sine', vol: 0.2 }); },
  baa: () => { // a sheep: a nasal, wobbling tone
    const c = ac(), t = c.currentTime, osc = c.createOscillator(), wob = c.createOscillator(), wg = c.createGain(), bp = c.createBiquadFilter(), g = c.createGain();
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(430, t); osc.frequency.linearRampToValueAtTime(360, t + 0.5);
    wob.frequency.value = 11; wg.gain.value = 26; wob.connect(wg).connect(osc.frequency);
    bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = 2.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.05); g.gain.setValueAtTime(0.3, t + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.connect(bp).connect(g).connect(sfxBus); osc.start(t); wob.start(t); osc.stop(t + 0.6); wob.stop(t + 0.6);
  },
  stomp: () => { tone({ f: 420, to: 120, dur: 0.16, type: 'triangle', vol: 0.22 }); noise({ dur: 0.1, vol: 0.2, f: 900 }); tone({ f: 900, to: 1500, dur: 0.1, type: 'sine', vol: 0.08, at: 0.05 }); },
  squawk: () => { tone({ f: 1250, to: 820, dur: 0.16, type: 'sawtooth', vol: 0.09, lp: 3200 }); tone({ f: 1150, to: 760, dur: 0.18, type: 'sawtooth', vol: 0.09, lp: 3200, at: 0.2 }); },
  snort: () => { noise({ dur: 0.22, vol: 0.22, type: 'bandpass', f: 380, q: 1.4 }); tone({ f: 150, to: 95, dur: 0.22, type: 'sawtooth', vol: 0.1, lp: 600 }); },
  sizzle: () => noise({ dur: 0.12, vol: 0.07, type: 'highpass', f: 5000 }),
  power: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ f, dur: 0.14, vol: 0.14, at: i * 0.055 })),
  powerEnd: () => { tone({ f: 660, to: 330, dur: 0.25, vol: 0.12 }); },
  secret: () => { [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => tone({ f, dur: 0.6, type: 'sine', vol: 0.12, at: i * 0.09 })); tone({ f: 196, dur: 1.2, vol: 0.16, at: 0.5 }); },
  whoosh: () => { noise({ dur: 0.35, vol: 0.05, type: 'bandpass', f: 500, to: 900, q: 0.6, a: 0.25 }); noise({ dur: 0.9, vol: 0.09, type: 'bandpass', f: 900, to: 300, q: 0.7, a: 0.02, at: 0.3 }); },   // a car going by the other way
  xg: () => { // the map going into XG: a shimmer as the ring of light opens it, then the air rushing past on the way down out of orbit
    [784, 1175, 1568, 2349].forEach((f, i) => tone({ f, dur: 0.9, type: 'sine', vol: 0.045, at: i * 0.06, vib: 0.004 }));
    tone({ f: 392, to: 784, dur: 0.45, type: 'sine', vol: 0.06 });
    noise({ dur: 2.7, vol: 0.09, type: 'bandpass', f: 3000, to: 380, q: 0.8, a: 0.9, at: 0.45 });
    tone({ f: 46, to: 70, dur: 2.6, type: 'sine', vol: 0.2, a: 1.1, at: 0.45 });
  },
  xgUp: () => { // out of XG: the air rushing past the other way as the camera climbs back up to orbit
    noise({ dur: 1.7, vol: 0.08, type: 'bandpass', f: 420, to: 2600, q: 0.8, a: 0.5 });
    tone({ f: 72, to: 44, dur: 1.6, type: 'sine', vol: 0.18, a: 0.3 });
  },
  xgFold: () => { // and the ring of light closing it in on the marker: the way-in shimmer coming down, settling on a low note
    [2349, 1568, 1175, 784].forEach((f, i) => tone({ f, dur: 0.8, type: 'sine', vol: 0.045, at: i * 0.08, vib: 0.004 }));
    tone({ f: 784, to: 392, dur: 0.5, type: 'sine', vol: 0.06, at: 0.6 });
  },
  crash: () => { noise({ dur: 0.7, vol: 0.5, f: 1800, to: 200 }); tone({ f: 200, to: 60, dur: 0.5, type: 'sawtooth', vol: 0.2, lp: 900 }); },
  // the drive: a truck's two-note air horn, a jolt over a cattle stop
  carHorn: () => { const c = ac(), t = c.currentTime; toot(c, t, 0.12); toot(c, t + 0.19, 0.3); }, // two short toots of a car's horn
  horn: () => { tone({ f: 142, to: 165, dur: 0.6, type: 'sawtooth', vol: 0.16, lp: 2400, a: 0.03 }); tone({ f: 180, to: 208, dur: 0.6, type: 'sawtooth', vol: 0.13, lp: 2400, a: 0.03 }); noise({ dur: 0.5, vol: 0.05, type: 'bandpass', f: 2400, a: 0.03 }); },
  rattle: () => [0, 0.07, 0.15, 0.22].forEach((at) => noise({ dur: 0.07, vol: 0.22, type: 'bandpass', f: 380, q: 1.3, at })),
  // the trail bike of the open ride (scenes/Survey.ts): a spill, by what it went into and how fast (m/s); the bike striking the ground as it goes over; its rider coming down; its wheels leaving the ground and meeting it again
  bikeCrash: (why: string, v = 12) => {
    const hard = 0.6 + 0.4 * Math.min(1, v / 20);
    if (why === 'sea') { noise({ dur: 0.9, vol: 0.5, type: 'bandpass', f: 1700, to: 380, q: 0.5, a: 0.03 }); noise({ dur: 1.5, vol: 0.2, type: 'highpass', f: 3600, a: 0.12, at: 0.08 }); tone({ f: 150, to: 50, dur: 0.45, type: 'sine', vol: 0.4 }); return; }
    // the hit: heavy and dull, with a crack on top of it
    tone({ f: 115, to: 36, dur: 0.34, type: 'sine', vol: 0.6 * hard }); noise({ dur: 0.3, vol: 0.45 * hard, f: 560, to: 140 }); noise({ dur: 0.08, vol: 0.5 * hard, type: 'bandpass', f: 2400, q: 0.7 });
    // what it went into: branches snapping and leaves (a tree, the scrub), a ring of steel on stone, a ewe
    if (why === 'tree' || why === 'scrub') { for (let i = 0; i < (why === 'scrub' ? 10 : 6); i++) noise({ dur: 0.025 + 0.04 * Math.random(), vol: 0.14 + 0.2 * Math.random(), type: 'bandpass', f: 1300 + 3400 * Math.random(), q: 3.5, at: 0.02 + 0.55 * Math.random() ** 1.6 });
      noise({ dur: why === 'scrub' ? 0.8 : 0.45, vol: 0.18, type: 'bandpass', f: 4200, to: 1900, q: 0.6, a: 0.04, at: 0.03 }); tone({ f: 190, to: 120, dur: 0.12, type: 'triangle', vol: 0.3 * hard, at: 0.01 }); }
    else if (why === 'rock') [640, 1490, 2310, 3370].forEach((f, i) => tone({ f: f * (0.96 + 0.08 * Math.random()), dur: 0.4 - i * 0.06, type: 'sine', vol: 0.085 - i * 0.012 }));
    else if (why === 'sheep' || why === 'cow') tone({ f: 380, to: 250, dur: 0.22, type: 'sawtooth', vol: 0.1, lp: 1300, at: 0.05 });
    // and the scrape of it going along the ground
    noise({ dur: 0.7, vol: 0.17 * hard, type: 'bandpass', f: 760, to: 300, q: 0.6, a: 0.1, at: 0.25 });
  },
  bikeKnock: () => { // the bike coming down on its bars, its tank and its guards: plastic, a steel tube ringing, something loose
    const j = 0.85 + 0.3 * Math.random();
    tone({ f: 140 * j, to: 55, dur: 0.16, type: 'triangle', vol: 0.36 }); noise({ dur: 0.07, vol: 0.34, type: 'bandpass', f: 900 + 800 * Math.random(), q: 1.2 }); noise({ dur: 0.05, vol: 0.16, type: 'highpass', f: 3800, at: 0.01 });
    tone({ f: 1250 * j, dur: 0.24, type: 'sine', vol: 0.05 }); tone({ f: 2140 * j, dur: 0.16, type: 'sine', vol: 0.032, at: 0.008 }); noise({ dur: 0.05, vol: 0.14, type: 'bandpass', f: 2600, q: 2.5, at: 0.07 + 0.05 * Math.random() });
  },
  thud: () => { tone({ f: 88, to: 38, dur: 0.24, type: 'sine', vol: 0.55 }); noise({ dur: 0.13, vol: 0.32, f: 430, to: 150 }); noise({ dur: 0.22, vol: 0.09, type: 'bandpass', f: 1900, q: 0.8, at: 0.02 }); }, // a body coming down on turf
  bikeHop: () => { noise({ dur: 0.16, vol: 0.12, type: 'bandpass', f: 520, to: 1500, q: 0.9, a: 0.02 }); tone({ f: 70, to: 120, dur: 0.1, type: 'sine', vol: 0.2 }); }, // the springs letting go
  bikeLand: (k = 0.5) => { // both tyres back on the ground: the forks going down, the chain's slap
    tone({ f: 96, to: 44, dur: 0.2, type: 'sine', vol: 0.25 + 0.32 * k }); noise({ dur: 0.11, vol: 0.14 + 0.2 * k, f: 620, to: 190 }); noise({ dur: 0.04, vol: 0.1 + 0.08 * k, type: 'bandpass', f: 2700, q: 2, at: 0.035 });
  },
  bikeGo: () => { noise({ dur: 1.3, vol: 0.35, type: 'bandpass', f: 600, to: 3200, q: 0.8, a: 0.05 }); tone({ f: 90, to: 380, dur: 1.2, type: 'sawtooth', vol: 0.12, lp: 1200 }); },
  // launch control
  count: () => tone({ f: 880, dur: 0.12, type: 'sine', vol: 0.16 }),
  ignition: () => { noise({ dur: 1.1, vol: 0.4, f: 220, to: 900, a: 0.08 }); tone({ f: 46, dur: 1.0, type: 'sine', vol: 0.35, a: 0.05 }); },
  liftoff: () => { tone({ f: 1320, dur: 0.5, type: 'sine', vol: 0.14 }); noise({ dur: 1.6, vol: 0.4, f: 500, to: 160, a: 0.02 }); },
  abort: () => [0, 0.32, 0.64].forEach((at) => { tone({ f: 370, dur: 0.24, type: 'sawtooth', vol: 0.14, lp: 1500, at }); tone({ f: 277, dur: 0.24, type: 'sawtooth', vol: 0.1, lp: 1500, at }); }),
  alarm: () => { tone({ f: 990, dur: 0.09, type: 'square', vol: 0.07, lp: 3000 }); tone({ f: 740, dur: 0.09, type: 'square', vol: 0.07, lp: 3000, at: 0.11 }); },
  cutoff: () => { tone({ f: 120, to: 40, dur: 0.35, type: 'sine', vol: 0.3 }); noise({ dur: 0.3, vol: 0.12, f: 700, to: 120 }); },
  stage: () => { noise({ dur: 0.09, vol: 0.4, f: 1800 }); tone({ f: 95, to: 50, dur: 0.25, type: 'sine', vol: 0.4 }); noise({ dur: 0.7, vol: 0.12, type: 'highpass', f: 4000, at: 0.08 }); },
  fairing: () => { noise({ dur: 0.06, vol: 0.3, type: 'bandpass', f: 2400 }); noise({ dur: 0.06, vol: 0.3, type: 'bandpass', f: 2000, at: 0.09 }); tone({ f: 1500, to: 700, dur: 0.25, type: 'sine', vol: 0.06, at: 0.02 }); },
  shutter: () => { noise({ dur: 0.03, vol: 0.32, type: 'bandpass', f: 3400, q: 1.5 }); noise({ dur: 0.05, vol: 0.22, type: 'bandpass', f: 2200, q: 1.5, at: 0.06 }); tone({ f: 2200, to: 4200, dur: 0.5, type: 'sine', vol: 0.035, at: 0.12 }); }, // a camera: shutter, then the flash recharging
  door: (open: boolean) => { tone({ f: open ? 1320 : 520, dur: 0.08, type: 'sine', vol: 0.06 }); noise({ dur: 0.22, vol: 0.08, type: 'bandpass', f: open ? 900 : 600, to: open ? 1500 : 380, q: 0.8, at: 0.04 }); }, // a badge beep, and the door sliding
  ring: () => { for (let i = 0; i < 6; i++) tone({ f: i % 2 ? 2350 : 2500, dur: 0.035, type: 'square', vol: 0.025, lp: 4200, at: i * 0.045 }); }, // a wind-up alarm clock
  hoot: () => { tone({ f: 520, to: 470, dur: 0.22, type: 'sine', vol: 0.07 }); tone({ f: 440, to: 400, dur: 0.3, type: 'sine', vol: 0.07, at: 0.3 }); }, // more-pork
  click: () => { noise({ dur: 0.04, vol: 0.25, type: 'bandpass', f: 3000, q: 2 }); noise({ dur: 0.04, vol: 0.25, type: 'bandpass', f: 2600, q: 2, at: 0.1 }); },
  seco: () => { tone({ f: 100, to: 45, dur: 0.3, type: 'sine', vol: 0.25 }); tone({ f: 784, dur: 0.5, type: 'sine', vol: 0.1, at: 0.15 }); tone({ f: 1175, dur: 0.7, type: 'sine', vol: 0.08, at: 0.3 }); },
  staticBurst: () => noise({ dur: 0.07, vol: 0.2, type: 'bandpass', f: 600 + Math.random() * 5000, q: 1.2 }),
  boom: () => { noise({ dur: 1.6, vol: 0.7, f: 2400, to: 90, a: 0.004 }); tone({ f: 140, to: 28, dur: 1.2, type: 'sine', vol: 0.6 }); noise({ dur: 0.5, vol: 0.3, type: 'highpass', f: 3000, at: 0.02 }); },
  far: () => { noise({ dur: 2.6, vol: 0.34, f: 380, to: 60, a: 0.06 }); tone({ f: 62, to: 26, dur: 2.2, type: 'sine', vol: 0.42, a: 0.04 }); noise({ dur: 1.2, vol: 0.08, type: 'bandpass', f: 900, to: 300, q: 0.6, at: 0.3 }); }, // an explosion a long way off: all rumble, no crack
  burn: (q = 1) => { noise({ dur: 0.5, vol: 0.28, type: 'bandpass', f: 500 + q * 500, to: 220, q: 0.7, a: 0.02 }); tone({ f: 70 + q * 40, to: 45, dur: 0.45, type: 'sine', vol: 0.28 }); tone({ f: 520 + q * 520, dur: 0.35, type: 'sine', vol: 0.07, at: 0.05 }); },
  dud: () => { tone({ f: 130, to: 70, dur: 0.2, type: 'sawtooth', vol: 0.14, lp: 700 }); },
  // mini-games
  clank: () => { [1740, 2310, 3120].forEach((f) => tone({ f, dur: 0.5, type: 'sine', vol: 0.07 })); noise({ dur: 0.05, vol: 0.3, type: 'highpass', f: 3500 }); tone({ f: 190, to: 110, dur: 0.2, type: 'triangle', vol: 0.2 }); },
  powerdown: () => { tone({ f: 620, to: 60, dur: 1.1, type: 'sawtooth', vol: 0.14, lp: 1500 }); },
  tick: () => tone({ f: 1400, dur: 0.05, type: 'sine', vol: 0.08 }),
  // the holiday special
  /** Sleigh bells shaken for about a second. */
  sleigh: () => { const c = ac(); for (let i = 0; i < 9; i++) sleighBells(c.currentTime + 0.02 + i * 0.11 + Math.random() * 0.02, i % 2 ? 1.6 : 2.6, sfxBus); },
  /** "Ho ho ho!": a deep, warm laugh (see `laugh`), then sleigh bells. */
  hoho: () => { laugh(ac().currentTime + 0.03, 1); for (let i = 0; i < 8; i++) sleighBells(ac().currentTime + 0.75 + i * 0.12 + Math.random() * 0.02, (i % 2 ? 1.2 : 2) * (1 - i / 12), sfxBus); },
  /** A note of a carol on a church bell: the Chimney Run's chimneys ring the tune. */
  /** A light bell, one oscillator: for runs of many notes at once (the Chimney Run's replay). */
  kick: (v = 1) => tone({ f: 110, to: 45, dur: 0.12, type: 'sine', vol: 0.2 * v, bus: musicBus }), // a soft bass drum, for when the band is in full swing
  phone: () => { for (const at of [0, 0.6]) for (const f of [400, 450]) tone({ f, dur: 0.4, type: 'sine', vol: 0.07, a: 0.01, at }); }, // a telephone's double ring
  ting: (m: number, v = 1, at = 0) => tone({ f: hz(m), dur: 0.7, type: 'sine', vol: 0.1 * v, a: 0.003, bus: musicBus, at }),
  bell: (m: number, v = 1, at = 0) => { const f = hz(m); tone({ f, dur: 1.6, type: 'sine', vol: 0.15 * v, a: 0.003, bus: musicBus, at }); tone({ f: f * 2.01, dur: 0.7, type: 'sine', vol: 0.05 * v, a: 0.002, bus: musicBus, at }); tone({ f: f * 3.0, dur: 0.3, type: 'sine', vol: 0.025 * v, a: 0.002, bus: musicBus, at }); tone({ f: f * 0.5, dur: 0.9, type: 'triangle', vol: 0.05 * v, bus: musicBus, at }); },
  /** The backing under the Chimney Run, played from its own clock: a shake of sleigh bells, and a bass note. */
  jing: (v = 1) => sleighBells(ac().currentTime + 0.005, v, musicBus),
  bass: (m: number) => { tone({ f: hz(m), dur: 0.9, type: 'triangle', vol: 0.22, lp: 700, bus: musicBus }); tone({ f: hz(m + 12), dur: 1.8, type: 'sine', vol: 0.035, bus: musicBus, a: 0.08 }); },
  /** A Christmas cracker pulled: a sharp snap and a little paper rustle. */
  cracker: () => { noise({ dur: 0.05, vol: 0.5, type: 'highpass', f: 1200, a: 0.001 }); tone({ f: 2400, to: 300, dur: 0.06, type: 'square', vol: 0.06, lp: 4000 }); noise({ dur: 0.4, vol: 0.05, type: 'bandpass', f: 3500, q: 0.8, at: 0.05 }); },
  /** "We Wish You a Merry Christmas" (English, traditional), its first lines, for a delivery: the tune on a music box, a waltz
   * bass and chords under it (C · F · D7 · G · E7 · Am · G7 · C), sleigh bells on the beat, and a rolled chord to end. */
  carol: () => {
    stopCarol(0.05); const c = ac(), bus = c.createGain(); bus.connect(musicBus); carolGain = bus; // its own gain, so it can be faded when something else starts (stopCarol)
    setTimeout(() => { if (carolGain === bus) carolGain = undefined; bus.disconnect(); }, 11000);
    const b = 0.3, mel: [number, number][] = [[67, 1], [72, 1], [72, 0.5], [74, 0.5], [72, 0.5], [71, 0.5], [69, 1], [69, 1], [69, 1], [74, 1], [74, 0.5], [76, 0.5], [74, 0.5], [72, 0.5], [71, 1], [67, 1], [67, 1], [76, 1], [76, 0.5], [77, 0.5], [76, 0.5], [74, 0.5], [72, 1], [69, 1], [67, 0.5], [67, 0.5], [69, 1], [74, 1], [71, 1], [72, 3]];
    const bars: [number, number[]][] = [[48, [64, 67, 72]], [41, [65, 69, 72]], [50, [66, 69, 72]], [43, [62, 67, 71]], [40, [64, 68, 71]], [45, [64, 69, 72]], [43, [65, 67, 71]]];
    let at = 0;
    for (const [m, d] of mel) { musicBox(hz(m + 12), at, Math.max(0.6, d * b * 3), 0.11, bus); at += d * b; }
    bars.forEach(([root, ch], k) => {
      const t0 = b * (1 + 3 * k);
      tone({ f: hz(root), dur: 3 * b, type: 'triangle', vol: 0.2, lp: 600, at: t0, bus, a: 0.01 }); // oom
      for (const beat of [1, 2]) for (const m of ch) musicBox(hz(m), t0 + beat * b, 0.45, 0.028, bus); // pah, pah
    });
    for (let k = 0; k < 21; k++) sleighBells(c.currentTime + b * (k + 1), k % 3 === 0 ? 1.3 : 0.7, bus); // up to the last chord
    // the last bar: a chord rolled up the keyboard, a low C under it, and a shake of bells that dies away
    const end = b * 22;
    [48, 55, 60, 64, 67, 72, 76, 79, 84].forEach((m, i) => musicBox(hz(m), end + i * 0.035, 2.6, i < 3 ? 0.05 : 0.06, bus));
    tone({ f: hz(36), dur: 2.6, type: 'sine', vol: 0.22, at: end, bus, a: 0.02 });
    for (let i = 0; i < 14; i++) sleighBells(c.currentTime + end + 0.05 + i * 0.09, 1.6 * (1 - i / 15), bus);
  },
  // results
  win: () => {
    [72, 76, 79, 84].forEach((m, i) => tone({ f: hz(m), dur: 0.22, vol: 0.16, at: i * 0.1, bus: musicBus }));
    [72, 76, 79, 84, 88].forEach((m) => tone({ f: hz(m), dur: 1.3, type: 'sine', vol: 0.1, at: 0.42, bus: musicBus, a: 0.02 }));
    tone({ f: hz(48), dur: 1.3, vol: 0.2, at: 0.42, bus: musicBus });
  },
  lose: () => { [64, 63, 60, 55].forEach((m, i) => tone({ f: hz(m), dur: 0.5, vol: 0.15, at: i * 0.22, bus: musicBus, vib: 0.006 })); tone({ f: hz(31), dur: 1.4, type: 'sine', vol: 0.25, at: 0.66, bus: musicBus }); },
};

// ---------------------------------------------------------------- continuous loops
export interface Loop { set(level: number, tone?: number): void; stop(): void }
/** Which of the eVTOL's sounds plays: A, four buzzing voices; B, eight props pulsing and the air they throw; C, B softer and airier. Dev: `__g2o.evtolVoice`. */
export let evtolVoice: 'A' | 'B' | 'C' = 'B';
export function setEvtolVoice(v: 'A' | 'B' | 'C') { evtolVoice = v; }
type LoopKind = 'rumble' | 'rotor' | 'sea' | 'hiss' | 'whine' | 'diesel' | 'tyres' | 'airhorn' | 'car' | 'evtol' | 'grass' | 'hum';
const loops = new Set<Loop>();
export function loop(kind: LoopKind): Loop {
  const c = ac(), t = c.currentTime, g = c.createGain(); g.gain.value = 0; g.connect(sfxBus);
  const nodes: (AudioScheduledSourceNode)[] = [];
  const src = () => { const s = c.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t, Math.random()); nodes.push(s); return s; };
  const osc = (type: OscillatorType, f: number) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); nodes.push(o); return o; };
  let tune: (x: number) => void = () => {}, peak = 0.5;
  if (kind === 'rumble') { // rocket engine: low roar plus crackle
    const lp = c.createBiquadFilter(), lp2 = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp2.type = 'lowpass'; lp2.frequency.value = 700; src().connect(lp).connect(lp2).connect(g);
    const bp = c.createBiquadFilter(), cg = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 1.2; cg.gain.value = 0.08; src().connect(bp).connect(cg).connect(g);
    const sub = osc('sine', 48), sg = c.createGain(); sg.gain.value = 0.5; sub.connect(sg).connect(g);
    tune = (x) => { lp.frequency.setTargetAtTime(120 + 300 * x, c.currentTime, 0.1); cg.gain.setTargetAtTime(0.02 + 0.09 * x, c.currentTime, 0.1); }; peak = 0.6;
  } else if (kind === 'rotor') { // helicopter: chopped low noise
    const lp = c.createBiquadFilter(), chop = c.createGain(), lfo = osc('sawtooth', 21), lg = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 520;
    chop.gain.value = 0.55; lg.gain.value = 0.45; lfo.connect(lg).connect(chop.gain); src().connect(lp).connect(chop).connect(g);
    const hum = osc('sawtooth', 63), hf = c.createBiquadFilter(), hg = c.createGain(); hf.type = 'lowpass'; hf.frequency.value = 240; hg.gain.value = 0.25; hum.connect(hf).connect(hg).connect(g);
    tune = (x) => lfo.frequency.setTargetAtTime(19 + 5 * x, c.currentTime, 0.2); peak = 0.28;
  } else if (kind === 'sea') { // waves: slow swell of filtered noise
    const lp = c.createBiquadFilter(), sw = c.createGain(), lfo = osc('sine', 0.13), lg = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 650;
    sw.gain.value = 0.6; lg.gain.value = 0.4; lfo.connect(lg).connect(sw.gain); src().connect(lp).connect(sw).connect(g); peak = 0.11;
  } else if (kind === 'grass') { // wind over dry grass and through oaks: a low breath that rises and falls in gusts, the stalks' dry rustle riding on the gusts, a leafy hush above. set(level): how hard it blows, 0..1
    const lo = c.createBiquadFilter(), lg0 = c.createGain(), gust = c.createGain(); lo.type = 'lowpass'; lo.frequency.value = 380; lo.Q.value = 0.3; lg0.gain.value = 0.55; gust.gain.value = 0.5;
    src().connect(lo).connect(lg0).connect(gust).connect(g);
    // two slow swells, not in step, so the gusts never repeat
    for (const [f, k] of [[0.071, 0.28], [0.173, 0.18]]) { const l = osc('sine', f), lgn = c.createGain(); lgn.gain.value = k; l.connect(lgn).connect(gust.gain); }
    const rs = c.createBiquadFilter(), rs2 = c.createBiquadFilter(), rg = c.createGain(); rs.type = 'bandpass'; rs.frequency.value = 2600; rs.Q.value = 0.7; rs2.type = 'highshelf'; rs2.frequency.value = 6000; rs2.gain.value = -9;
    rg.gain.value = 0.0; src().connect(rs).connect(rs2).connect(rg).connect(g);
    for (const [f, k] of [[0.071, 0.05], [0.31, 0.025], [2.3, 0.012]]) { const l = osc('sine', f), lgn = c.createGain(); lgn.gain.value = k; l.connect(lgn).connect(rg.gain); }
    const cst = c.createConstantSource(); cst.offset.value = 0.06; cst.connect(rg.gain); cst.start(t); nodes.push(cst);
    const hu = c.createBiquadFilter(), hg2 = c.createGain(); hu.type = 'bandpass'; hu.frequency.value = 900; hu.Q.value = 0.5; hg2.gain.value = 0.18; src().connect(hu).connect(hg2).connect(gust);
    tune = (x) => { lo.frequency.setTargetAtTime(300 + 250 * x, c.currentTime, 0.5); cst.offset.setTargetAtTime(0.04 + 0.08 * x, c.currentTime, 0.5); };
    peak = 0.38;
  } else if (kind === 'hum') { // a power line close by: the buzz of the wires (pitched on B flat, in the music's F, rather than the mains' 60 Hz) and the crackle of the corona. set(level)
    const b = osc('sawtooth', 116.5), bf = c.createBiquadFilter(), bg = c.createGain(); bf.type = 'bandpass'; bf.frequency.value = 350; bf.Q.value = 0.9; bg.gain.value = 0.22; b.connect(bf).connect(bg).connect(g);
    const f0 = osc('sine', 58.27), f0g = c.createGain(); f0g.gain.value = 0.3; f0.connect(f0g).connect(g);
    const wob = osc('sine', 0.37), wg = c.createGain(); wg.gain.value = 0.06; wob.connect(wg).connect(bg.gain);
    const cr = c.createBiquadFilter(), crg = c.createGain(), am = osc('square', 116.5), amg = c.createGain(); cr.type = 'highpass'; cr.frequency.value = 3800; crg.gain.value = 0.05; amg.gain.value = 0.05; am.connect(amg).connect(crg.gain); src().connect(cr).connect(crg).connect(g);
    peak = 0.16;
  } else if (kind === 'hiss') { // steam
    const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 5200; hp.Q.value = 0.9; src().connect(hp).connect(g); peak = 0.05;
  } else if (kind === 'diesel') { // a six-cylinder truck engine: firing pulses, a deep hum, the turbo's whistle; tone is rpm 0..1 (idle to governed)
    const pulse = osc('sawtooth', 40), pf = c.createBiquadFilter(), pg = c.createGain(); pf.type = 'lowpass'; pf.frequency.value = 320; pf.Q.value = 2; pg.gain.value = 0.55; pulse.connect(pf).connect(pg).connect(g);
    const sub = osc('triangle', 20), sg = c.createGain(); sg.gain.value = 0.45; sub.connect(sg).connect(g);
    const lp = c.createBiquadFilter(), ng = c.createGain(); lp.type = 'bandpass'; lp.frequency.value = 180; lp.Q.value = 0.8; ng.gain.value = 0.25; src().connect(lp).connect(ng).connect(g);
    const turbo = osc('sine', 2400), tg = c.createGain(); tg.gain.value = 0; turbo.connect(tg).connect(g);
    tune = (x) => { const f = 36 + 74 * x, n = c.currentTime; pulse.frequency.setTargetAtTime(f, n, 0.12); sub.frequency.setTargetAtTime(f / 2, n, 0.12); pf.frequency.setTargetAtTime(240 + 520 * x, n, 0.12); lp.frequency.setTargetAtTime(140 + 260 * x, n, 0.12); turbo.frequency.setTargetAtTime(1800 + 2600 * x, n, 0.3); tg.gain.setTargetAtTime(0.012 * x, n, 0.3); }; peak = 0.32;
  } else if (kind === 'tyres') { // tyres on the road: a hiss on seal that rises with speed, a crunch on gravel; tone 0..1 is speed, above 1 gravel
    const bp = c.createBiquadFilter(), hp = c.createBiquadFilter(), cr = c.createGain(), lfo = osc('square', 23), lg = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6; hp.type = 'highpass'; hp.frequency.value = 1200;
    src().connect(bp).connect(g); cr.gain.value = 0; lg.gain.value = 0; lfo.connect(lg).connect(cr.gain); src().connect(hp).connect(cr).connect(g);
    tune = (x) => { const n = c.currentTime, v = Math.min(x, 1), gr = x > 1 ? 1 : 0; bp.frequency.setTargetAtTime(400 + 900 * v, n, 0.2); lg.gain.setTargetAtTime(0.5 * gr * v, n, 0.2); lfo.frequency.setTargetAtTime(12 + 30 * v, n, 0.2); }; peak = 0.2;
  } else if (kind === 'airhorn') { // a truck's air horn: two brass trumpets a third apart, overdriven by the air, with the rush of it
    // set(1) blows it, set(0) lets go. The pitch sags a little as the air comes in, then settles; the two trumpets beat against each other.
    const shaper = c.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 3.2) * 0.9; } shaper.curve = curve;
    const pre = c.createGain(); pre.gain.value = 0.9;
    const t1 = osc('sawtooth', 165), t2 = osc('sawtooth', 208), t3 = osc('square', 330); const g3 = c.createGain(); g3.gain.value = 0.25;
    t1.connect(pre); t2.connect(pre); t3.connect(g3).connect(pre);
    const bell = c.createBiquadFilter(); bell.type = 'peaking'; bell.frequency.value = 820; bell.Q.value = 1.1; bell.gain.value = 9;   // the trumpets' bells
    const body = c.createBiquadFilter(); body.type = 'bandpass'; body.frequency.value = 520; body.Q.value = 0.5;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3600;
    pre.connect(shaper).connect(body).connect(bell).connect(lp).connect(g);
    const air = c.createBiquadFilter(); air.type = 'bandpass'; air.frequency.value = 2400; air.Q.value = 0.7; const ag = c.createGain(); ag.gain.value = 0.12; src().connect(air).connect(ag).connect(g);
    const wob = osc('sine', 5.3), wg = c.createGain(); wg.gain.value = 1.6; wob.connect(wg); wg.connect(t1.frequency); wg.connect(t2.frequency);
    let on = false;
    const blow = (level: number) => {
      const n = c.currentTime, want = level > 0.5;
      if (want && !on) { for (const [o, f] of [[t1, 165], [t2, 208], [t3, 330]] as [OscillatorNode, number][]) { o.frequency.cancelScheduledValues(n); o.frequency.setValueAtTime(f * 0.86, n); o.frequency.linearRampToValueAtTime(f * 1.02, n + 0.09); o.frequency.linearRampToValueAtTime(f, n + 0.25); } g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0.5, n, 0.025); }
      if (!want && on) { g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, 0.06); for (const [o, f] of [[t1, 165], [t2, 208]] as [OscillatorNode, number][]) o.frequency.linearRampToValueAtTime(f * 0.93, n + 0.18); }
      on = want;
    };
    const me: Loop = { set(level) { blow(level); }, stop() { if (!loops.delete(me)) return; g.gain.setTargetAtTime(0, c.currentTime, 0.05); nodes.forEach((x) => x.stop(c.currentTime + 0.4)); } };
    loops.add(me); return me;
  } else if (kind === 'car') { // a mid-size saloon on the road: its engine, its tyres and the wind. set(load, speed): load 0..1 is the throttle, speed 0..1 of the car's top speed
    // The engine is a four-cylinder: it fires twice a turn of the crank, so its note is rpm / 30 Hz, with a rougher half-order under it. Revs follow
    // the speed through a four-speed automatic (they climb in each gear and drop at each change up, the throttle easing for a moment), and
    // never fall below a quiet idle; at low speed under throttle the torque converter lets them rise ahead of the car. Load (the throttle)
    // makes it louder and brighter, and its exhaust breathes harder. Tyres roar more the faster it goes; past about half speed the wind joins in.
    const UP = [0.19, 0.38, 0.61], DOWN = [0.14, 0.3, 0.51], RPM = [20500, 11000, 6700, 4100], IDLE = 800; // shift points (of top speed), revs per unit of speed in each gear
    const shaper = c.createWaveShaper(), curve = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; curve[i] = Math.tanh(x * 1.8); } shaper.curve = curve;
    const fire = osc('sawtooth', 27), half = osc('triangle', 13), hg = c.createGain(), lp = c.createBiquadFilter(), eg = c.createGain(); hg.gain.value = 0.4; lp.type = 'lowpass'; lp.Q.value = 1.3; lp.frequency.value = 320; eg.gain.value = 0.2;
    fire.connect(shaper).connect(lp); half.connect(hg).connect(lp); lp.connect(eg).connect(g);
    const ex = c.createBiquadFilter(), chop = c.createGain(), beat = osc('square', 27), bg = c.createGain(), xg = c.createGain(); ex.type = 'bandpass'; ex.frequency.value = 300; ex.Q.value = 0.9; chop.gain.value = 0.5; bg.gain.value = 0.5; xg.gain.value = 0.1; // the exhaust: noise breathed out on each firing
    beat.connect(bg).connect(chop.gain); src().connect(ex).connect(chop).connect(xg).connect(g);
    const road = c.createBiquadFilter(), rg = c.createGain(), roar = c.createBiquadFilter(), og = c.createGain(); road.type = 'bandpass'; road.frequency.value = 500; road.Q.value = 0.6; roar.type = 'lowpass'; roar.frequency.value = 160; rg.gain.value = 0; og.gain.value = 0;
    src().connect(road).connect(rg).connect(g); src().connect(roar).connect(og).connect(g);
    const wind = c.createBiquadFilter(), wg = c.createGain(); wind.type = 'bandpass'; wind.frequency.value = 1100; wind.Q.value = 0.4; wg.gain.value = 0; src().connect(wind).connect(wg).connect(g);
    let gear = 0, shift = 0, sp = 0, last = c.currentTime;
    g.gain.setTargetAtTime(0.42, t, 0.1);
    const me: Loop = {
      set(level, tn) {
        const n = c.currentTime, dt = Math.min(0.1, n - last); last = n; if (tn !== undefined) sp = Math.max(0, Math.min(1, tn));
        if (gear < 3 && sp > UP[gear]) { gear++; shift = 0.16; } else if (gear > 0 && sp < DOWN[gear - 1]) gear--;
        shift = Math.max(0, shift - dt); const load = Math.max(0, Math.min(1, level)) * (shift > 0 ? 0.15 : 1);
        const rpm = Math.min(6200, Math.max(IDLE + (gear === 0 ? 1500 * load * (1 - sp / UP[0]) : 0), sp * RPM[gear] + (gear === 0 ? IDLE * 0.5 : 0))), r = (rpm - IDLE) / 5400;
        const k = shift > 0 ? 0.03 : 0.09; // revs drop fast at a change, and follow the road a little more slowly
        fire.frequency.setTargetAtTime(rpm / 30, n, k); half.frequency.setTargetAtTime(rpm / 60, n, k); beat.frequency.setTargetAtTime(rpm / 30, n, k);
        lp.frequency.setTargetAtTime(220 + 900 * r + 700 * load, n, 0.06); eg.gain.setTargetAtTime((0.1 + 0.25 * load) * (0.65 + 0.5 * r), n, 0.06);
        ex.frequency.setTargetAtTime(180 + 520 * r, n, 0.08); xg.gain.setTargetAtTime(0.03 + 0.12 * load, n, 0.06);
        rg.gain.setTargetAtTime(0.22 * sp, n, 0.15); road.frequency.setTargetAtTime(300 + 700 * sp, n, 0.15); og.gain.setTargetAtTime(0.5 * sp, n, 0.15);
        wg.gain.setTargetAtTime(0.5 * Math.max(0, (sp - 0.45) / 0.55) ** 2, n, 0.2);
      },
      stop() { if (!loops.delete(me)) return; g.gain.setTargetAtTime(0, c.currentTime, 0.05); nodes.forEach((x) => x.stop(c.currentTime + 0.4)); },
    };
    loops.add(me); return me;
  } else if (kind === 'evtol' && evtolVoice !== 'A') { // a personal eVTOL (the hover level), as its eight props sound: four coaxial pairs, the upper and the lower prop of a pair turning opposite ways at a little different speeds. Each prop's blades pass at its blade rate with a pulsing, buzzing tone rich in harmonics, beating against the others; the air they throw down roars and swishes at the same rate; the motors whine faintly above. tone 0..1 is thrust: about 0.55 hovers, with the blade rate on F (174.6 Hz, an octave over the level's music's F)
    const soft = evtolVoice === 'C', H = 28, re = new Float32Array(H + 1), im = new Float32Array(H + 1), rr = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
    for (let n = 1; n <= H; n++) { const a = (soft ? 1 / n ** 1.35 : 1 / n ** 0.95) * (n % 2 ? 1 : 0.75); const ph = rr() * 6.283; re[n] = a * Math.cos(ph); im[n] = a * Math.sin(ph); }
    const wave = c.createPeriodicWave(re, im), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5; lp.frequency.value = 2400; lp.connect(g);
    const det = [0, 0.011, -0.009, 0.021, -0.016, 0.006, -0.004, 0.015], rot: OscillatorNode[] = [], chops: OscillatorNode[] = [];
    det.forEach((d, i) => {
      const o = c.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = 175 * (1 + d); o.start(t); nodes.push(o); rot.push(o);
      const og = c.createGain(); og.gain.value = soft ? 0.035 : 0.05; o.connect(og).connect(lp);
      const ch = osc('sine', 87.5 * (1 + d)), cg = c.createGain(); cg.gain.value = 0.012 + 0.006 * (i % 3); ch.connect(cg).connect(og.gain); chops.push(ch);   // each blade a little unlike its twin: the prop's own turning rate shows
    });
    // the downwash: noise roaring low, and swishing at the blade rate
    const roar = c.createBiquadFilter(), rg2 = c.createGain(); roar.type = 'lowpass'; roar.frequency.value = 380; rg2.gain.value = soft ? 0.5 : 0.36; src().connect(roar).connect(rg2).connect(g);
    const sw = c.createBiquadFilter(), sg = c.createGain(), am = osc('sine', 175), amg = c.createGain(); sw.type = 'bandpass'; sw.frequency.value = 1300; sw.Q.value = 0.7; sg.gain.value = soft ? 0.3 : 0.2; amg.gain.value = soft ? 0.18 : 0.12;
    am.connect(amg).connect(sg.gain); src().connect(sw).connect(sg).connect(g);
    const wh = osc('sine', 175 * 6.5), wg = c.createGain(); wg.gain.value = 0.008; wh.connect(wg).connect(g);
    tune = (x) => {
      const n = c.currentTime, f = 175 * Math.pow(2, (x - 0.55) * 0.9);   // thrust goes as the square of the props' speed: ±0.45 of thrust is about ±5 semitones
      rot.forEach((o, i) => o.frequency.setTargetAtTime(f * (1 + det[i]), n, 0.09)); chops.forEach((o, i) => o.frequency.setTargetAtTime(f * 0.5 * (1 + det[i]), n, 0.09));
      am.frequency.setTargetAtTime(f, n, 0.09); wh.frequency.setTargetAtTime(f * 6.5, n, 0.09);
      lp.frequency.setTargetAtTime((soft ? 1400 : 1800) + 1800 * x, n, 0.12); roar.frequency.setTargetAtTime(260 + 300 * x, n, 0.12);
      rg2.gain.setTargetAtTime((soft ? 0.3 : 0.2) + 0.45 * x, n, 0.12); sw.frequency.setTargetAtTime(900 + 900 * x, n, 0.12);
    };
    peak = soft ? 0.5 : 0.54;   // as loud as A at a hover
  } else if (kind === 'evtol') { // a personal eVTOL (the hover level): eight props in four stacked pairs. Each pair buzzes at its blade rate, a little off the others so they beat; the motors whine above; the air they push hisses. tone 0..1 is thrust: about 0.55 hovers, on F (87 Hz), the key of the level's music
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.7; lp.connect(g);
    const det = [1, 1.013, 0.988, 1.024], os = det.map((d) => { const o = osc('sawtooth', 87 * d), og = c.createGain(); og.gain.value = 0.16; o.connect(og).connect(lp); return o; });
    const wh = osc('triangle', 700), wg = c.createGain(); wg.gain.value = 0.022; wh.connect(wg).connect(g);
    const bp = c.createBiquadFilter(), ng = c.createGain(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6; ng.gain.value = 0.35; src().connect(bp).connect(ng).connect(g);
    tune = (x) => { const n = c.currentTime, f = 66 + 38 * x; os.forEach((o, i) => o.frequency.setTargetAtTime(f * det[i], n, 0.12)); wh.frequency.setTargetAtTime(f * 8.03, n, 0.12); lp.frequency.setTargetAtTime(600 + 900 * x, n, 0.15); ng.gain.setTargetAtTime(0.18 + 0.4 * x, n, 0.15); bp.frequency.setTargetAtTime(700 + 700 * x, n, 0.15); };
    peak = 0.3;
  } else { // whine: electric pump motor
    const o = osc('sawtooth', 300), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 3; o.connect(bp).connect(g);
    tune = (x) => { o.frequency.setTargetAtTime(160 + 900 * x, c.currentTime, 0.06); bp.frequency.setTargetAtTime(500 + 1800 * x, c.currentTime, 0.06); }; peak = 0.12;
  }
  const me: Loop = {
    set(level, tn) { g.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * peak, c.currentTime, 0.08); if (tn !== undefined) tune(tn); },
    stop() { if (!loops.delete(me)) return; g.gain.setTargetAtTime(0, c.currentTime, 0.05); nodes.forEach((n) => n.stop(c.currentTime + 0.4)); },
  };
  loops.add(me);
  return me;
}
export function stopLoops() { [...loops].forEach((l) => l.stop()); stopCarol(); }
let carolGain: GainNode | undefined;
/** Fade out the result card's carol (snd.carol), if it is still playing: another tune is about to start. */
export function stopCarol(fade = 0.3) { const g = carolGain; if (!g || !ctx) return; carolGain = undefined; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); }

// ---------------------------------------------------------------- music
type Note = [step: number, midi: number, len: number];
interface Song {
  name: string; bpm: number;
  chords: number[][]; // per bar: [root (bass octave), ...intervals]
  bass: (number | null)[]; // 16 steps: semitones above the root
  arp?: (number | null)[]; // 16 steps: index into the chord tones
  drums?: { k: string; s: string; h: string };
  lead?: Note[][]; // per bar
  bell?: boolean; // play the lead as bells
  layers?: Partial<Record<'drums' | 'arp' | 'lead', number>>; // minimum intensity for a layer to sound
  pad?: number;
  jingle?: string; // 16 steps of sleigh bells, 'x' a shake and 'o' a soft one
}
const _ = null;
/** Jingle Bells (James Lord Pierpont, 1857), the chorus in G, as [midi, sixteenths]: the holiday special's song, and the Chimney Run's chimneys. */
export const JINGLE_BELLS: [number, number][] = [[83, 4], [83, 4], [83, 8], [83, 4], [83, 4], [83, 8], [83, 4], [86, 4], [79, 6], [81, 2], [83, 16],
  [84, 4], [84, 4], [84, 6], [84, 2], [84, 4], [83, 4], [83, 4], [83, 2], [83, 2], [83, 4], [81, 4], [81, 4], [83, 4], [81, 8], [86, 8],
  [83, 4], [83, 4], [83, 8], [83, 4], [83, 4], [83, 8], [83, 4], [86, 4], [79, 6], [81, 2], [83, 16],
  [84, 4], [84, 4], [84, 6], [84, 2], [84, 4], [83, 4], [83, 4], [83, 2], [83, 2], [86, 4], [86, 4], [84, 4], [81, 4], [79, 16]];
/** Its chords, a bar each: [root (bass octave), ...intervals]. */
export const JINGLE_CHORDS = [[43, 4, 7], [43, 4, 7], [43, 4, 7], [43, 4, 7], [48, 4, 7], [43, 4, 7], [45, 4, 7, 10], [50, 4, 7, 10], [43, 4, 7], [43, 4, 7], [43, 4, 7], [43, 4, 7], [48, 4, 7], [43, 4, 7], [50, 4, 7, 10], [43, 4, 7]];
/** A tune written as [midi, sixteenths] one after another (0: a rest), cut into the bars `lead` wants. */
function tune(...notes: [number, number][]): Note[][] {
  const bars: Note[][] = []; let at = 0;
  for (const [m, len] of notes) { const b = Math.floor(at / 16); (bars[b] ||= []); if (m) bars[b].push([at % 16, m, len]); at += len; }
  return bars;
}
const SONGS: Record<string, Song> = {
  // World map: bright, adventurous, C major
  map: {
    name: 'map', bpm: 108, pad: 1,
    chords: [[48, 4, 7], [43, 4, 7], [45, 3, 7], [41, 4, 7], [48, 4, 7], [43, 4, 7], [41, 4, 7], [43, 4, 7]],
    bass: [0, _, _, _, 0, _, 7, _, 0, _, _, _, 12, _, 7, _],
    arp: [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 1, 2, 3],
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx' },
    lead: [
      [[0, 76, 4], [4, 79, 4], [8, 84, 6], [14, 79, 2]], [[0, 83, 6], [6, 81, 2], [8, 79, 8]],
      [[0, 81, 4], [4, 84, 4], [8, 88, 6], [14, 84, 2]], [[0, 81, 6], [6, 79, 2], [8, 77, 8]],
      [[0, 76, 4], [4, 79, 4], [8, 84, 4], [12, 88, 4]], [[0, 86, 6], [6, 83, 2], [8, 79, 8]],
      [[0, 81, 4], [4, 84, 4], [8, 89, 4], [12, 88, 4]], [[0, 86, 8], [8, 79, 4], [12, 83, 4]],
    ],
  },
  // 1990s workshop: after-hours tinkering, A minor, a bit funky
  workshop: {
    name: 'workshop', bpm: 118, pad: 0.7,
    chords: [[45, 3, 7], [45, 3, 7], [41, 4, 7], [43, 4, 7], [45, 3, 7], [45, 3, 7], [41, 4, 7], [40, 4, 7]],
    bass: [0, _, 0, _, _, 12, _, 0, _, 0, 7, _, 10, _, 12, _],
    arp: [_, _, 2, _, 3, _, 2, _, _, 1, _, 2, _, 3, _, 2],
    drums: { k: 'x..x......x.x...', s: '....x.......x..x', h: 'x.xxx.xxx.xxx.xx' },
    lead: [
      [[0, 69, 2], [2, 72, 2], [4, 76, 4], [8, 74, 2], [10, 72, 2], [12, 69, 4]], [[4, 72, 2], [6, 74, 2], [8, 76, 6]],
      [[0, 77, 4], [4, 76, 2], [6, 72, 2], [8, 69, 8]], [[0, 67, 2], [2, 71, 2], [4, 74, 4], [8, 71, 8]],
      [[0, 69, 2], [2, 72, 2], [4, 76, 4], [8, 74, 2], [10, 72, 2], [12, 69, 4]], [[0, 76, 2], [2, 79, 2], [4, 81, 6], [10, 79, 2], [12, 76, 4]],
      [[0, 77, 4], [4, 81, 4], [8, 84, 8]], [[0, 83, 4], [4, 80, 4], [8, 76, 8]],
    ],
  },
  // Māhia: open air, pastoral, G major
  mahia: {
    name: 'mahia', bpm: 112, pad: 1,
    chords: [[43, 4, 7], [38, 4, 7], [40, 3, 7], [36, 4, 7], [43, 4, 7], [38, 4, 7], [36, 4, 7], [38, 4, 7]],
    bass: [0, _, _, 0, _, _, 7, _, 0, _, _, 0, _, _, 7, _],
    arp: [0, _, 2, _, 3, _, 2, _, 1, _, 2, _, 3, _, 2, _],
    drums: { k: 'x.....x.x.......', s: '....x.......x...', h: '..x...x...x...x.' },
    lead: [
      [[0, 71, 4], [4, 74, 4], [8, 79, 8]], [[0, 78, 4], [4, 76, 4], [8, 74, 8]],
      [[0, 76, 4], [4, 79, 4], [8, 83, 6], [14, 81, 2]], [[0, 79, 8], [8, 76, 8]],
      [[0, 71, 4], [4, 74, 4], [8, 79, 4], [12, 83, 4]], [[0, 81, 6], [6, 78, 2], [8, 74, 8]],
      [[0, 76, 4], [4, 79, 4], [8, 84, 4], [12, 83, 4]], [[0, 81, 12], [12, 74, 4]],
    ],
  },
  // The ride to find the launch site: a gallop in E minor (i · VI · III · VII), fast, with a tune to ride to. In XG the level plays its own score on the same tune (survey/score.ts)
  ride: {
    name: 'ride', bpm: 150, pad: 0.8,
    chords: [[40, 3, 7], [36, 4, 7], [43, 4, 7], [38, 4, 7], [40, 3, 7], [36, 4, 7], [38, 4, 7], [38, 4, 7]],
    bass: [0, _, 0, 0, 0, _, 0, 0, 0, _, 0, 0, 7, _, 12, 7],
    arp: [0, 2, 1, 2, 3, 2, 1, 2, 0, 2, 1, 2, 3, 2, 1, 2],
    drums: { k: 'x.....x.x.....x.', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
    lead: [
      [[0, 76, 3], [3, 79, 1], [4, 83, 6], [10, 81, 2], [12, 79, 4]], [[0, 76, 3], [3, 79, 1], [4, 84, 6], [10, 83, 2], [12, 79, 4]],
      [[0, 74, 3], [3, 79, 1], [4, 83, 4], [8, 86, 6], [14, 83, 2]], [[0, 81, 6], [6, 78, 2], [8, 74, 8]],
      [[0, 76, 3], [3, 79, 1], [4, 83, 6], [10, 86, 2], [12, 88, 4]], [[0, 91, 4], [4, 88, 4], [8, 84, 6], [14, 83, 2]],
      [[0, 81, 3], [3, 83, 1], [4, 86, 4], [8, 90, 4], [12, 86, 4]], [[0, 86, 6], [6, 83, 2], [8, 81, 4], [12, 78, 2], [14, 74, 2]],
    ],
  },
  // The open road (the pilgrimage's drives): D major, a steady eighth-note bass, a brushed backbeat, a tune that looks down the road
  road: {
    name: 'road', bpm: 116, pad: 0.8,
    chords: [[38, 4, 7], [38, 4, 7], [43, 4, 7], [38, 4, 7], [35, 3, 7], [43, 4, 7], [45, 4, 7], [45, 4, 7]],
    bass: [0, _, 0, _, 7, _, 0, _, 0, _, 0, _, 7, _, 12, _],
    arp: [0, _, 1, 2, _, 1, 2, _, 0, _, 1, 2, _, 1, 2, _],
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    lead: [
      [[0, 74, 3], [3, 76, 1], [4, 78, 4], [8, 81, 6], [14, 78, 2]], [[0, 76, 4], [4, 74, 4], [8, 69, 8]],
      [[0, 71, 3], [3, 74, 1], [4, 79, 4], [8, 78, 4], [12, 76, 4]], [[0, 78, 6], [6, 76, 2], [8, 74, 8]],
      [[0, 74, 3], [3, 76, 1], [4, 78, 4], [8, 83, 6], [14, 81, 2]], [[0, 79, 4], [4, 78, 4], [8, 76, 4], [12, 74, 4]],
      [[0, 76, 6], [6, 78, 2], [8, 81, 8]], [[0, 79, 4], [4, 76, 4], [8, 73, 8]],
    ],
  },
  // The Auckland factory: bright and mechanical, F major, a steady machine pulse
  factory: {
    name: 'factory', bpm: 122, pad: 0.8,
    chords: [[41, 4, 7], [45, 3, 7], [46, 4, 7], [48, 4, 7], [41, 4, 7], [45, 3, 7], [46, 4, 7], [43, 3, 7]],
    bass: [0, _, 12, _, 0, _, 12, _, 0, _, 12, _, 7, _, 12, _],
    arp: [0, 2, 1, 2, 0, 2, 1, 3, 0, 2, 1, 2, 0, 3, 1, 2],
    drums: { k: 'x...x...x...x...', s: '....x.......x.x.', h: 'xxx.xxx.xxx.xxx.' },
    lead: [
      [[0, 77, 2], [2, 81, 2], [4, 84, 4], [8, 81, 2], [10, 84, 2], [12, 89, 4]], [[0, 88, 4], [4, 84, 4], [8, 81, 8]],
      [[0, 82, 2], [2, 86, 2], [4, 89, 4], [8, 86, 4], [12, 82, 4]], [[0, 84, 6], [6, 88, 2], [8, 91, 8]],
      [[0, 77, 2], [2, 81, 2], [4, 84, 4], [8, 89, 4], [12, 93, 4]], [[0, 91, 4], [4, 88, 4], [8, 84, 8]],
      [[0, 89, 4], [4, 86, 4], [8, 82, 4], [12, 86, 4]], [[0, 86, 8], [8, 82, 4], [12, 79, 4]],
    ],
  },
  // A beach party: four on the floor in C major, an octave-hopping bass and a tune to whistle
  party: {
    name: 'party', bpm: 124, pad: 0.6,
    chords: [[48, 4, 7], [45, 3, 7], [41, 4, 7], [43, 4, 7], [48, 4, 7], [45, 3, 7], [41, 4, 7], [43, 4, 7]],
    bass: [0, _, 12, _, 0, _, 12, 7, 0, _, 12, _, 0, 7, 12, 7],
    arp: [_, 1, 2, _, 1, 2, _, 1, 2, _, 1, 2, 3, 2, 1, _],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...xx' },
    lead: [
      [[0, 76, 2], [2, 79, 2], [4, 84, 3], [8, 81, 2], [10, 79, 2], [12, 76, 4]], [[0, 81, 3], [4, 84, 2], [6, 81, 2], [8, 79, 4], [12, 76, 2], [14, 79, 2]],
      [[0, 77, 2], [2, 81, 2], [4, 84, 4], [8, 81, 2], [10, 77, 2], [12, 81, 4]], [[0, 79, 3], [4, 83, 2], [6, 86, 2], [8, 83, 4], [12, 79, 4]],
      [[0, 84, 2], [2, 88, 2], [4, 84, 2], [6, 79, 2], [8, 84, 4], [12, 88, 4]], [[0, 88, 3], [4, 84, 2], [6, 81, 2], [8, 84, 6], [14, 81, 2]],
      [[0, 81, 2], [2, 84, 2], [4, 89, 4], [8, 88, 2], [10, 84, 2], [12, 81, 4]], [[0, 86, 4], [4, 83, 4], [8, 79, 2], [10, 83, 2], [12, 86, 4]],
    ],
  },
  // Stennis to Wallops: a slow shuffle in E, for the Gulf coast and the long wait
  delta: {
    name: 'delta', bpm: 96, pad: 1,
    chords: [[40, 4, 7, 10], [40, 4, 7, 10], [45, 4, 7, 10], [40, 4, 7, 10], [47, 4, 7, 10], [45, 4, 7, 10], [40, 4, 7, 10], [47, 4, 7, 10]],
    bass: [0, _, _, 0, 4, _, _, 4, 7, _, _, 7, 9, _, 7, _],
    arp: [_, _, 2, _, _, _, 3, _, _, _, 2, _, _, 1, _, _],
    drums: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x..xx..xx..xx..x' },
    lead: [
      [[0, 76, 3], [3, 79, 3], [6, 80, 2], [8, 83, 8]], [[0, 86, 3], [3, 83, 3], [6, 79, 2], [8, 76, 8]],
      [[0, 81, 3], [3, 84, 3], [6, 85, 2], [8, 88, 8]], [[0, 83, 3], [3, 79, 3], [6, 76, 10]],
      [[0, 83, 3], [3, 86, 3], [6, 87, 2], [8, 90, 8]], [[0, 88, 3], [3, 85, 3], [6, 81, 10]],
      [[0, 76, 3], [3, 79, 3], [6, 80, 2], [8, 83, 4], [12, 79, 4]], [[0, 78, 6], [6, 75, 2], [8, 71, 8]],
    ],
  },
  // Launch: D minor pulse that builds with intensity (0 countdown, 1 ascent, 2 stage two)
  launch: {
    name: 'launch', bpm: 128, pad: 1, layers: { drums: 1, arp: 1, lead: 2 },
    chords: [[38, 3, 7], [38, 3, 7], [34, 4, 7], [36, 4, 7]],
    bass: [0, _, 0, 0, _, 0, 0, _, 0, _, 0, 0, _, 0, 12, _],
    arp: [0, 2, 3, 2, 1, 2, 3, 2, 0, 2, 3, 2, 1, 2, 3, 2],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
    lead: [[[0, 74, 2], [4, 77, 2], [8, 81, 6]], [[0, 79, 2], [4, 77, 2], [8, 74, 8]], [[0, 74, 2], [4, 77, 2], [8, 82, 6]], [[0, 81, 4], [4, 79, 4], [8, 76, 8]]],
  },
  // Helicopter catch: fast, E minor
  heli: {
    name: 'heli', bpm: 138, pad: 0.8,
    chords: [[40, 3, 7], [36, 4, 7], [43, 4, 7], [38, 4, 7]],
    bass: [0, 0, _, 0, 0, _, 0, _, 0, 0, _, 0, 7, _, 12, _],
    arp: [0, 2, 1, 2, 3, 2, 1, 2, 0, 2, 1, 2, 3, 2, 1, 2],
    drums: { k: 'x.....x.x.....x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    lead: [[[0, 76, 2], [2, 79, 2], [4, 83, 4], [8, 79, 2], [10, 76, 2], [12, 71, 4]], [[0, 72, 2], [2, 76, 2], [4, 79, 4], [8, 76, 8]], [[0, 74, 2], [2, 79, 2], [4, 83, 4], [8, 86, 8]], [[0, 81, 4], [4, 78, 4], [8, 74, 8]]],
  },
  // Space: slow and still, for the Moon and for orbit
  space: {
    name: 'space', bpm: 76, pad: 1.7, bell: true,
    chords: [[48, 4, 7, 11], [45, 3, 7, 10], [41, 4, 7, 11], [43, 4, 7, 9]],
    bass: [0, _, _, _, _, _, _, _, _, _, _, _, 7, _, _, _],
    arp: [_, _, _, _, 2, _, _, _, _, _, 3, _, _, _, 1, _],
    lead: [[[0, 79, 8], [8, 88, 8]], [[4, 84, 10]], [[0, 81, 8], [8, 88, 8]], [[4, 86, 12]]],
  },
  // The holiday special (Sleigh Stage): public-domain carols, as melodies only.
  // Jingle Bells (James Lord Pierpont, 1857), the chorus, in G: Act 1, the title in December, the Chimney Run.
  xmas: {
    name: 'xmas', bpm: 118, pad: 0.8, bell: true, jingle: 'x.o.x.o.x.o.x.oo',
    chords: JINGLE_CHORDS,
    bass: [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, _, _],
    arp: [_, _, 1, _, _, _, 2, _, _, _, 1, _, _, _, 2, _],
    drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },
    lead: tune(...JINGLE_BELLS),
  },
  // Deck the Halls (Welsh, 16th century), in C, with drums under it: the Christmas launch.
  'xmas-launch': {
    name: 'xmas-launch', bpm: 132, pad: 0.9, layers: { drums: 1, arp: 1, lead: 0 }, jingle: 'x.x.x.x.x.x.x.x.',
    chords: [[48, 4, 7], [48, 4, 7], [41, 4, 7], [43, 4, 7, 10], [48, 4, 7], [48, 4, 7], [41, 4, 7], [43, 4, 7, 10], [43, 4, 7], [43, 4, 7], [50, 4, 7], [43, 4, 7], [48, 4, 7], [48, 4, 7], [41, 4, 7], [43, 4, 7, 10]],
    bass: [0, _, 0, _, 7, _, 0, _, 0, _, 0, _, 7, _, 12, _],
    arp: [0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 3, 2],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
    lead: tune([79, 6], [77, 2], [76, 4], [74, 4], [72, 4], [74, 4], [76, 4], [72, 4], [74, 2], [76, 2], [77, 2], [74, 2], [76, 6], [74, 2], [72, 4], [71, 4], [72, 8],
      [79, 6], [77, 2], [76, 4], [74, 4], [72, 4], [74, 4], [76, 4], [72, 4], [74, 2], [76, 2], [77, 2], [74, 2], [76, 6], [74, 2], [72, 4], [71, 4], [72, 8],
      [74, 6], [76, 2], [77, 4], [74, 4], [76, 6], [77, 2], [79, 4], [74, 4], [76, 2], [78, 2], [79, 4], [81, 2], [83, 2], [84, 4], [83, 4], [81, 4], [79, 8],
      [79, 6], [77, 2], [76, 4], [74, 4], [72, 4], [74, 4], [76, 4], [72, 4], [81, 2], [81, 2], [81, 2], [81, 2], [79, 6], [77, 2], [76, 4], [74, 4], [72, 8]),
  },
  // Joy to the World (Lowell Mason's tune, 1839), slow, on bells: orbit, and the presents going down.
  'xmas-space': {
    name: 'xmas-space', bpm: 76, pad: 1.5, bell: true, jingle: 'o.......o.......',
    chords: [[48, 4, 7, 11], [41, 4, 7], [43, 4, 7], [48, 4, 7]],
    bass: [0, _, _, _, _, _, _, _, 7, _, _, _, _, _, _, _],
    arp: [_, _, _, _, 2, _, _, _, _, _, 3, _, _, _, 1, _],
    lead: tune([84, 6], [83, 2], [81, 6], [79, 2], [77, 4], [76, 4], [74, 4], [72, 4], [79, 2], [81, 6], [81, 2], [83, 6], [83, 2], [84, 14]),
  },
};
/** A song that has been set up to play: the default score's, or the current soundtrack's tune of the same name. */
interface Cued { name: string; bpm: number; steps: number; play(step: number, t: number, spb: number): void }
let playing: Cued | undefined, step = 0, nextT = 0, timer: number | undefined, intensity = 2, songGain: GainNode | undefined;

// The soundtrack: the default score, or one of the alternatives. The choice is remembered.
const TRACK_PREF = 'carbon-to-orbit-soundtrack';
const ORIGINAL = { id: 'original', name: 'Original', style: 'the first score' };
let trackId = ORIGINAL.id;
try { const s = localStorage.getItem(TRACK_PREF); if (SOUNDTRACKS.some((x) => x.id === s)) trackId = s!; } catch { /* default score */ }
export const soundtracks = () => [ORIGINAL, ...SOUNDTRACKS].map(({ id, name, style }) => ({ id, name, style }));
export const soundtrack = () => soundtracks().find((s) => s.id === trackId)!;
/** Change soundtrack. Whatever is playing starts again in the new one. */
export function setSoundtrack(id: string) {
  if (!soundtracks().some((s) => s.id === id)) return soundtrack();
  trackId = id;
  try { localStorage.setItem(TRACK_PREF, id); } catch { /* private mode */ }
  if (playing) { const name = playing.name, level = intensity; music.stop(0.2); music.play(name, level); }
  return soundtrack();
}
export function nextSoundtrack() { const all = soundtracks(); return setSoundtrack(all[(all.findIndex((s) => s.id === trackId) + 1) % all.length].id); }
/** A song's tune in an alternative soundtrack, if that soundtrack is known and has one. */
function tuneOf(name: string, track: string) { const alt = SOUNDTRACKS.find((s) => s.id === track), tune = alt?.tunes[name]; return alt && tune ? { alt, tune } : undefined; }
/** Set a song up to play into `dest`. A soundtrack with no tune of that name falls back to the default score, so no level is ever silent. */
function cue(name: string, c: BaseAudioContext, dest: AudioNode, track = trackId): Cued | undefined {
  const t = tuneOf(name, track);
  if (t) {
    const { alt, tune } = t, n = tune.steps ?? 16, trim = c.createGain(); trim.gain.value = alt.gain * (tune.vol ?? 1); trim.connect(dest);
    const kit = { c, noise: noiseBuf, ...(alt.fx ? alt.fx(c, trim, tune, noiseBuf) : { dry: trim, wet: trim }) };
    return { name, bpm: tune.bpm, steps: n, play: (st, at, spb) => alt.step(kit, tune, Math.floor(st / n) % tune.chords.length, st % n, at, spb, intensity) };
  }
  const song = SONGS[name];
  return song && { name, bpm: song.bpm, steps: 16, play: (st, at, spb) => classicStep(song, st, at, spb, dest) };
}

/** A music-box or celesta note on the music bus: a bright strike that rings and fades, a little stretched in its partials. */
function musicBox(f: number, at: number, dur: number, vol: number, bus: AudioNode = musicBus) {
  tone({ f, dur, type: 'sine', vol, a: 0.003, at, bus });
  tone({ f: f * 2.005, dur: dur * 0.45, type: 'sine', vol: vol * 0.32, a: 0.002, at, bus });
  tone({ f: f * 3.01, dur: dur * 0.18, type: 'sine', vol: vol * 0.12, a: 0.002, at, bus });
  tone({ f: f * 4.2, dur: 0.06, type: 'sine', vol: vol * 0.08, a: 0.001, at, bus }); // the tine's click
}
/**
 * Father Christmas laughing, "HO, ho, HOOO": a sung voice, not a buzz. Each syllable is a glottal pulse (a periodic wave whose
 * harmonics fall off like a voice's) shaped by the formants of a deep "o" (about 430, 760, 2500 and 3300 Hz), with a breathy
 * "h" of noise through the same formants before it, a pitch that drops through the syllable and across the laugh, a little
 * vibrato and jitter, a chest resonance, and a short room behind it. Every node is unplugged when its syllable ends.
 */
function laugh(t0: number, v: number) {
  const c = ac(), n = 48, re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) im[k] = Math.pow(k, -1.25) * (k % 2 ? 1 : 0.8);
  const wave = c.createPeriodicWave(re, im);
  // the room: a short tail shared by the three syllables
  const room = c.createDelay(0.2), fb = c.createGain(), rlp = c.createBiquadFilter(), wet = c.createGain();
  room.delayTime.value = 0.067; fb.gain.value = 0.32; rlp.type = 'lowpass'; rlp.frequency.value = 2200; wet.gain.value = 0.22;
  room.connect(rlp).connect(fb).connect(room); rlp.connect(wet).connect(sfxBus);
  const syl: [at: number, len: number, f0: number, f1: number, vol: number][] = [[0, 0.24, 128, 108, 1], [0.33, 0.22, 120, 100, 0.85], [0.64, 0.5, 124, 84, 1.05]];
  let last = t0;
  for (const [at, len, fa, fb2, vol] of syl) {
    const t = t0 + at, vt = t + 0.05, end = vt + len, all: AudioNode[] = [];
    const mk = <T extends AudioNode>(x: T) => { all.push(x); return x; };
    const sum = mk(c.createGain()), out = mk(c.createGain()); sum.gain.value = 1;
    for (const [f, q, g] of [[430, 5, 1], [760, 7, 0.55], [2500, 10, 0.14], [3300, 12, 0.07]] as const) {
      const bp = mk(c.createBiquadFilter()), gg = mk(c.createGain()); bp.type = 'bandpass'; bp.frequency.setValueAtTime(f * 1.06, vt); bp.frequency.linearRampToValueAtTime(f * 0.94, end); bp.Q.value = q; gg.gain.value = g * 3.2;
      sum.connect(bp).connect(gg).connect(out);
    }
    const chest = mk(c.createBiquadFilter()), cg = mk(c.createGain()); chest.type = 'lowpass'; chest.frequency.value = 260; cg.gain.value = 0.5; sum.connect(chest).connect(cg).connect(out);
    // the voice
    const o = mk(c.createOscillator()), og = mk(c.createGain()), vib = mk(c.createOscillator()), vg = mk(c.createGain()), jit = mk(c.createBufferSource()), jf = mk(c.createBiquadFilter()), jg = mk(c.createGain());
    o.setPeriodicWave(wave); o.frequency.setValueAtTime(fa, vt); o.frequency.exponentialRampToValueAtTime(fb2, end);
    vib.frequency.value = 5.2; vg.gain.value = fa * 0.012; vib.connect(vg).connect(o.frequency);
    jit.buffer = noiseBuf; jit.loop = true; jf.type = 'lowpass'; jf.frequency.value = 30; jg.gain.value = fa * 0.04; jit.connect(jf).connect(jg).connect(o.frequency);
    og.gain.setValueAtTime(0.0001, vt); og.gain.linearRampToValueAtTime(0.5 * vol, vt + 0.035); og.gain.setValueAtTime(0.5 * vol, end - len * 0.45); og.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(og).connect(sum);
    // the "h", breath through the same mouth, running into the vowel
    const h = mk(c.createBufferSource()), hg = mk(c.createGain()), hp = mk(c.createBiquadFilter()); h.buffer = noiseBuf; h.loop = true; hp.type = 'highpass'; hp.frequency.value = 300;
    hg.gain.setValueAtTime(0.0001, t); hg.gain.linearRampToValueAtTime(0.5 * vol, t + 0.04); hg.gain.exponentialRampToValueAtTime(0.03 * vol, vt + 0.06); hg.gain.exponentialRampToValueAtTime(0.0001, end);
    h.connect(hp).connect(hg).connect(sum);
    out.gain.value = 0.1 * v; /* about as loud as the bells and the baa around it */ out.connect(sfxBus); out.connect(room);
    for (const x of [o, vib, jit, h]) { x.start(t, x === jit || x === h ? Math.random() : 0); x.stop(end + 0.05); }
    o.onended = () => setTimeout(() => all.forEach((x) => x.disconnect()), 200);
    last = end;
  }
  setTimeout(() => [room, fb, rlp, wet].forEach((x) => x.disconnect()), (last - c.currentTime + 1.5) * 1000);
}
function voicePad(f: number, t: number, dur: number, vol: number, bus: AudioNode) {
  const c = ac(), lp = c.createBiquadFilter(), g = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 1100;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.25); g.gain.setValueAtTime(vol, t + dur - 0.1); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.3);
  for (const det of [-7, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + 0.35); }
  lp.connect(g).connect(bus);
}
function voice(type: OscillatorType, f: number, t: number, dur: number, vol: number, bus: AudioNode, lpf?: number, vib = 0) {
  const c = ac(), o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
  if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.5; lg.gain.value = f * vib; l.connect(lg).connect(o.frequency); l.start(t + 0.12); l.stop(t + dur + 0.1); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.5), t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let n: AudioNode = o; if (lpf) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lpf; o.connect(fl); n = fl; }
  n.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function drum(kind: 'k' | 's' | 'h', t: number, bus: AudioNode) {
  const c = ac();
  if (kind === 'k') { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); o.connect(g).connect(bus); o.start(t); o.stop(t + 0.2); return; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuf; s.loop = true;
  if (kind === 's') { f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8; g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13); }
  else { f.type = 'highpass'; f.frequency.value = 7500; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04); }
  s.connect(f).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + 0.2);
}
/** A shake of sleigh bells: a bright noise tick and a few small bells, slightly out of tune with each other. */
function sleighBells(t: number, v: number, bus: AudioNode) {
  const c = ac(), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = noiseBuf; s.loop = true;
  f.type = 'highpass'; f.frequency.value = 6500; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  s.connect(f).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + 0.12);
  for (const fr of [2630, 3490, 4210]) voice('sine', fr * (0.99 + Math.random() * 0.02), t + Math.random() * 0.012, 0.16, 0.012 * v, bus);
}
/** One sixteenth of the default score. */
function classicStep(song: Song, step: number, t: number, spb: number, bus: AudioNode) {
  const bar = Math.floor(step / 16) % song.chords.length, s = step % 16, [root, ...iv] = song.chords[bar];
  const tones = [root + 12, ...iv.map((i) => root + 12 + i), root + 24];
  const on = (layer: 'drums' | 'arp' | 'lead') => intensity >= (song.layers?.[layer] ?? 0);
  if (s === 0) for (const m of [root + 12, ...iv.map((i) => root + 12 + i)]) voicePad(hz(m + 12), t, spb * 16, 0.022 * (song.pad ?? 1), bus);
  const b = song.bass[s]; if (b !== null && b !== undefined) voice('triangle', hz(root + b), t, spb * 2.2, 0.26, bus, 700);
  const a = song.arp?.[s]; if (a !== null && a !== undefined && on('arp')) voice(song.bell ? 'sine' : 'square', hz(tones[a % tones.length] + 12), t, song.bell ? 1.2 : spb * 1.6, song.bell ? 0.05 : 0.045, bus, song.bell ? undefined : 2400);
  const j = song.jingle?.[s]; if (j === 'x' || j === 'o') sleighBells(t, j === 'x' ? 1 : 0.5, bus);
  if (song.drums && on('drums')) { if (song.drums.k[s] === 'x') drum('k', t, bus); if (song.drums.s[s] === 'x') drum('s', t, bus); if (song.drums.h[s] === 'x') drum('h', t, bus); }
  if (on('lead')) for (const [ls, m, len] of song.lead?.[bar % (song.lead?.length || 1)] || []) if (ls === s) {
    if (song.bell) { voice('sine', hz(m), t, 2.4, 0.11, bus); voice('sine', hz(m) * 2.01, t, 1.2, 0.025, bus); }
    else { voice('triangle', hz(m), t, spb * len * 0.95, 0.15, bus, undefined, 0.004); voice('sine', hz(m) * 2, t, spb * len * 0.6, 0.03, bus); }
  }
}
function schedule() {
  const c = ac(), p = playing;
  if (!p || !songGain) return;
  const spb = 60 / p.bpm / 4; // seconds per 16th
  while (nextT < c.currentTime + 0.18) { p.play(step, nextT, spb); step++; nextT += spb; }
}
export const music = {
  /** Start a song (no-op if it is already playing). */
  play(name: keyof typeof SONGS | string, level = 2) {
    intensity = level; stopCarol();
    if (playing?.name === name) return;
    this.stop(0.25);
    const c = ac(); if (!SONGS[name]) return;
    songGain = c.createGain(); songGain.gain.setValueAtTime(0.0001, c.currentTime); songGain.gain.linearRampToValueAtTime(1, c.currentTime + 0.4); songGain.connect(musicBus);
    playing = cue(name, c, songGain);
    step = 0; nextT = c.currentTime + 0.12;
    timer = window.setInterval(schedule, 40);
  },
  /** True while a song plays that no other soundtrack has a tune for: changing the soundtrack would change nothing. */
  fixed() { return !!playing && !SOUNDTRACKS.some((s) => s.tunes[playing!.name]); },
  /** 0 = sparse, 1 = with drums, 2 = everything. Only some songs use it. */
  intensity(n: number) { intensity = n; },
  stop(fade = 0.4) {
    if (timer !== undefined) { clearInterval(timer); timer = undefined; }
    if (songGain && ctx) { const g = songGain; g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, fade / 3); setTimeout(() => g.disconnect(), fade * 1000 + 600); }
    songGain = undefined; playing = undefined;
  },
};

/**
 * Dev tool: render music offline, through the same mixer the game uses, and return it as a WAV file. `plan` lists
 * [song, bars, intensity]; consecutive entries for the same song carry on without a break, a new song follows a short
 * pause. Used to export the soundtrack previews in recordings/ (see `__g2o.renderMusic` in main.ts).
 */
export async function renderMusic(track: string, plan: [song: string, bars: number, level?: number][], tail = 2): Promise<Blob> {
  const SR = 48000, GAP = 0.5, T0 = 0.05;
  const len = (name: string, bars: number) => { const t = tuneOf(name, track)?.tune; return (bars * (t?.steps ?? 16) * 60) / (t?.bpm ?? SONGS[name].bpm) / 4; };
  const total = plan.reduce((sum, [name, bars], i) => sum + len(name, bars) + (i && plan[i - 1][0] !== name ? GAP : 0), T0) + tail;
  const off = new OfflineAudioContext(2, Math.ceil(total * SR), SR);
  const live = { ctx, master, out, musicBus, sfxBus, noiseBuf, intensity };
  ctx = off as unknown as AudioContext; wire(off, LEVEL); // every voice asks ac() for the context, so lend it the offline one while the notes are laid out
  try {
    let t = T0, cur: Cued | undefined, g: GainNode | undefined, st = 0;
    for (const [name, bars, level = 2] of plan) {
      if (cur?.name !== name) {
        if (g) { g.gain.setValueAtTime(1, t); g.gain.linearRampToValueAtTime(0.0001, t + GAP * 0.8); t += GAP; }
        g = off.createGain(); g.gain.setValueAtTime(0.0001, Math.max(0, t - 0.03)); g.gain.linearRampToValueAtTime(1, t); g.connect(musicBus);
        cur = cue(name, off, g, track); st = 0;
        if (!cur) throw new Error('no such song: ' + name);
      }
      intensity = level;
      const spb = 60 / cur.bpm / 4;
      for (let i = 0; i < bars * cur.steps; i++) { cur.play(st++, t, spb); t += spb; }
    }
    if (g) { g.gain.setValueAtTime(1, t); g.gain.linearRampToValueAtTime(0.0001, t + tail * 0.9); }
  } finally { ({ ctx, master, out, musicBus, sfxBus, noiseBuf, intensity } = live); }
  return wavOf(await off.startRendering());
}
/** A rendered buffer as a 16-bit stereo WAV file. */
function wavOf(buf: AudioBuffer): Blob {
  const SR = buf.sampleRate, n = buf.length, ch = [buf.getChannelData(0), buf.getChannelData(1)];
  const view = new DataView(new ArrayBuffer(44 + n * 4)), str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); view.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 2, true);
  view.setUint32(24, SR, true); view.setUint32(28, SR * 4, true); view.setUint16(32, 4, true); view.setUint16(34, 16, true); str(36, 'data'); view.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) view.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, ch[c][i])) * 32767, true);
  return new Blob([view], { type: 'audio/wav' });
}
/**
 * Dev tool: one engine loop played offline through the game's mixer and returned as a WAV file, driven by `plan`, a list
 * of [seconds, level, tone] that is followed in straight lines, set sixty times a second as a scene would.
 */
/** Dev tool: render one-shot effects offline, through the game's mixer: `fx` is called at each of `at` (s) with its index. */
export async function renderFx(fx: (i: number) => void, at: number[], dur: number): Promise<Blob> {
  const SR = 48000, off = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
  let now = 0;
  const lent = new Proxy(off, { get(o, k) { if (k === 'currentTime') return now; const v = Reflect.get(o, k, o); return typeof v === 'function' ? v.bind(o) : v; } });
  const live = { ctx, master, out, musicBus, sfxBus, noiseBuf };
  ctx = lent as unknown as AudioContext; wire(off, LEVEL);
  try { at.forEach((t, i) => { now = t; fx(i); }); } finally { ({ ctx, master, out, musicBus, sfxBus, noiseBuf } = live); }
  return wavOf(await off.startRendering());
}
export async function renderLoop(kind: LoopKind, plan: [t: number, level: number, tone: number][], dur: number): Promise<Blob> {
  const SR = 48000, off = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
  let now = 0;
  const lent = new Proxy(off, { get(o, k) { if (k === 'currentTime') return now; const v = Reflect.get(o, k, o); return typeof v === 'function' ? v.bind(o) : v; } });
  const live = { ctx, master, out, musicBus, sfxBus, noiseBuf };
  ctx = lent as unknown as AudioContext; wire(off, LEVEL);
  try {
    const l = loop(kind);
    for (let t = 0; t < dur; t += 1 / 60) {
      now = t; let k = 0; while (k + 1 < plan.length && plan[k + 1][0] <= t) k++;
      const a = plan[k], b = plan[Math.min(k + 1, plan.length - 1)], u = b[0] > a[0] ? Math.min(1, (t - a[0]) / (b[0] - a[0])) : 0;
      l.set(a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
    }
    loops.delete(l);
  } finally { ({ ctx, master, out, musicBus, sfxBus, noiseBuf } = live); }
  return wavOf(await off.startRendering());
}
