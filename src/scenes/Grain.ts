import Phaser from 'phaser';
import { W, H, T, held, just, finish, cam, xgOn, hifiOn, who, save, overlayOpen, NO_MUSIC } from '../core';
import type { Help } from '../core';
import { snd, music, stopLoops } from '../audio';
import type { LevelDef } from '../content';
import { D, drawPeter } from '../art';
import { hifi, HiFi, texAt } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { SolidModel, SolidSpec, HybridModel, HybridSpec, Cast, CAST, makeVoids, Design, HDesign, Trace, HTrace, Verdict, HVerdict, Void, CORE_NAME, clamp } from '../grain/model';
import { labBg, cellBg, standBg, castBg, safeBg, stackBg, folderBg, finalBg, finalWin, softTex, LAB, STAND } from '../grain/view2d';
import { BurnSound } from '../grain/sound';
import { PointerTool } from './pointer';
import { Grain3D } from './grain3d';
import { AMBER, DIM, GREEN, RED, WHITE, N, NS, LEAD, CURE_S, AFTER_S, WRECK_S, TURN, TURN_S, SIGN, GAS_OK, drawScene, rowAt, passLine, mpa } from './grainDraw';
import { S_KEYS, H_KEYS, Advice, Change, adviseSolid, adviseHybrid, solidSure, hybridSure, solidChecks, hybridChecks, solidFix, hybridFix, solidChange, hybridChange, jobCard } from '../grain/words';
import { Coach, Line, Pen, headline, jobHtml, jobDetails, showJob } from './guide';
import { GRAIN_STEPS } from './grainGuide';

const AUTO = new URLSearchParams(location.search).has('auto');
type Gfx = Phaser.GameObjects.Graphics; type Txt = Phaser.GameObjects.Text; type Img = Phaser.GameObjects.Image;
const mid = <X>(a: X[]) => a[a.length > 1 ? 1 : 0];
const mm = (x: number, dp = 0) => (x * 1000).toFixed(dp) + ' mm';
const pct = (x: number) => `${Math.abs(Math.round((x - 1) * 100))} % ${x > 1 ? 'faster' : 'slower'}`;
const SHAPE = { progressive: 'its burning surface grows as it burns, so the thrust climbs', neutral: 'its burning surface holds steady, so the thrust is flat', regressive: 'its burning surface shrinks as it burns, so the thrust falls away' } as const;

/** What the scene reads from `params` (spec §10.29). */
export interface GrainParams { theme?: string; solid: SolidSpec; hybrid: HybridSpec }

/**
 * The grey bar (mechanic `grain`, spec §10.29): shape a rocket motor's thrust curve by the shape of its fuel grain. Act
 * one, the laboratory at Parnell in early 2008: a small solid test motor. The player chooses the mandrel that leaves the
 * grain's core (tube, star, slots, rod and tube), its sizes, the grain's length and the nozzle's throat; the section on
 * the left is the rules' own distance field, and the predicted thrust and pressure are drawn against the envelope. Then
 * the cast, by hand (let the bubbles rise out, pour slowly, before the pot life is gone), the cure (two weeks crossed
 * off) and the firing in the game's own test cell: the stand's trace is the read-out, and the burn is heard. Voids left
 * by a poor cast are extra burning surface: a spike, and a big one splits the case. The burn rate is a guess until a
 * firing measures it. The turn: four sourced captions, each over its own picture (the bar in its safe; the bar beside
 * what 197 kg of it would be; the booster cut away, twice). Act two, the hybrid booster on a stand: ports, their
 * starting size, the grain's length, the injector and the oxidiser loaded, inside the launch mass; the fuel regresses
 * with the oxidiser's flux, the mixture drifts, the tank blows down, and the flame must not reach the case.
 *
 * The rules are src/grain/model.ts, the same in every tier; the sound is src/grain/sound.ts. The HUD, the section and
 * the 2D pictures' moving parts are scenes/grainDraw.ts. SD and HD draw the lab, the cell, the stand and the safe in 2D
 * (src/grain/view2d.ts); XG draws them in 3D under Phaser's clear canvas (scenes/grain3d.ts, gfx3d/grain.ts).
 */
export class GrainScene extends Phaser.Scene {
  fixedMusic = NO_MUSIC;   // (core.ts: the soundtrack button is dimmed here, and says this)
  def!: LevelDef; p!: GrainParams; sm!: SolidModel; hm!: HybridModel;
  hf?: HiFi; x3?: Grain3D; ptr?: PointerTool; au?: BurnSound;
  act: 'solid' | 'turn' | 'hybrid' = 'solid'; phase: 'design' | 'cast' | 'cure' | 'fire' | 'sign' = 'design';
  t = 0; ended = false; said = new Set<string>(); call = ''; callT = -9; dtNow = 0;
  /** The guide (scenes/guide.ts): the coach and what it says this frame; the row the model advises while the coach is on, and whether the design is a safe bet (it fits, and would if the guessed rate were a little off); what the last change did, in the checklist's words; whether a row has been changed yet, and when one last was; a job card is due; the graphics over the HUD's words (the dimming and the outline); what the guide draws with. */
  coach!: Coach<GrainScene>; cl?: Line; adv?: Advice; sure = false; note = ''; moved = false; moveT = 0; jobDue = false; dim!: Gfx; pen!: Pen;
  /** The last change: its row and direction, whether it was the step the coach advised (`led`) and, if so, the ticks that step was to cost and whether it was a step back to make room; and whether it won or lost the three-star line. The checklist's lines it turned, and when: they flash once. */
  last?: { row: number; dir: number; led: boolean; cost?: Advice['cost']; done?: string; star?: boolean }; flash: Record<string, { t: number; ok: boolean }> = {};
  /** Act two, after a pass with fewer than three stars while three can still be had (`lead3`): the step towards a booster that would have them. */
  lead3 = false; star?: Advice;
  /** The last firing's verdict: the sentence (it stays as the banner while that firing is on the screen), and one big word for a few seconds. */
  result = ''; resultBad = false; stamp: [string, string] = ['', WHITE]; stampT = -9;
  bg: Img[] = []; back!: Gfx; world!: Gfx; top!: Gfx; glow?: Gfx; hud!: Gfx; tx: Record<string, Txt> = {}; labels: Txt[] = []; li = 0; peter!: Img; peterKey = '';
  disc!: Phaser.Textures.CanvasTexture; discS!: Phaser.Textures.CanvasTexture; discImg!: Img; discData!: ImageData; discDataS!: ImageData; discKey = '';
  /** How far the stand's picture is panned, and which picture was on last frame. */
  pan = 0; view = 0;
  /** The last picture's window, laid over its cell; the pool of soft puffs the pictures' smoke and light are made of, and how many are out this frame. */
  win?: Img; puffs: Img[] = []; pi = 0;
  /** The turn's last picture burns the booster for show: how far through that burn it is, or -1. */
  demo = -1;
  /** The page's buttons cover the right of the picture (a phone): the right-hand panels move left. Looked at twice a second. */
  narrow = false; fitT = 0;
  row = 0; eggSel = false; eggFound = false;
  // act one
  cast?: Cast; voids: Void[] = []; seed = 1; cureT = 0; day = 0; armed = false; pouring = false;
  /** The bubbles a pour has trapped so far, for the picture: where across the mould, how full it was, how big. */
  bub: { u: number; h: number; r: number }[] = [];
  pred: Trace[] = []; predV?: Verdict; fired?: Trace; firedV?: Verdict; showFired = false; fireT = 0; boomT = -1; postT = 0; s1 = 0;
  /** The best pass of act one: its week and its grain. The end card tells of it, whatever is fired afterwards. */
  best1?: { week: number; d: Design };
  // the turn
  turnT = 0;
  // act two
  hpred: HTrace[] = []; hpredV?: HVerdict; hfired?: HTrace; hfiredV?: HVerdict; s2 = 0; signT = -1;
  /** The best pass of act two: the booster, its firing and which firing it was; SIGN OFF signs this one. `called`: the model said the firing now on the stand would pass. `overT`: when its chamber first went over the limit (-1: it has not). */
  best2?: { d: HDesign; tr: HTrace; v: HVerdict; fires: number }; called = true; overT = -1;
  /** The banner is a warning (red), and when a trapped bubble was last heard. */
  callBad = false; blipT = 0;
  // the bot, and the hints: how many asked in each part
  queue: (() => boolean | void)[] = []; botT = 0;
  hints: Record<string, number> = {};
  constructor() { super('Grain'); }

  /** The controls panel (H or the ? button): the job card of the part in hand first, with its details (the limits, what the stars want), then the keys; and a button to turn the coach on or off. */
  help(): Help {
    const h: Help = this.helpKeys(), design = this.phase === 'design' && this.act !== 'turn';
    if (design) { const j = jobCard(this.act === 'hybrid' ? 'hybrid' : 'solid', this.p.solid, this.p.hybrid); h.lead = jobHtml(j) + jobDetails(j); }
    if (this.act !== 'turn' && this.phase !== 'sign') h.btns = [{ label: this.coach.on ? 'Turn the coach off' : 'Turn the coach on', alt: true, fn: () => this.setCoach(!this.coach.on) }];
    return h;
  }
  /** The coach: a white outline on what to look at, green arrows on the steps that help, and what to do next in the banner. On for a first play. */
  setCoach(on: boolean) { this.coach.on = on; this.callT = -9; if (this.phase === 'design' && this.act !== 'turn') this.refresh(); }
  helpKeys(): Help {
    const sp = this.p.solid, hp = this.p.hybrid;
    if (this.act === 'turn' || this.phase === 'sign') return { title: 'Between the acts', rows: [['Space, Enter or a click', 'Next picture']] };
    if (this.act === 'hybrid') return {
      title: 'The hybrid booster',
      rows: [
        ['↑ ↓', 'Choose PORTS, PORT, LENGTH, INJECTOR, OXIDISER, FIRE or SIGN OFF'],
        ['← →', 'Change the chosen value'],
        ['Space', 'On FIRE: fire it on the stand. On SIGN OFF: finish'],
        ['Enter', 'Fire it on the stand'],
        ['Mouse or finger', 'Click a row to choose it; click the left or the right of its value to change it; click FIRE or SIGN OFF again to use it'],
      ],
      note: `Liquid oxidiser is pushed from the tank through the injector and down the ports of the fuel grain; the fuel burns back faster the more oxidiser passes each square centimetre of port, so as a port opens it burns slower. The mixture drifts through the burn: the lowest strip shows it against BEST, LEAN above and RICH below. The tank’s pressure falls as it empties. A bigger INJECTOR is more thrust and more pressure for a shorter time; a longer grain is more fuel for the same oxidiser. More PORTS are more burning surface, which keeps the fuel up with a big injector, but each has less fuel between it and the case, and what is left between them when the flame gets there is dead weight. If the flame reaches the case before the oxidiser is gone, that is a failure. Everything must fit in the ${hp.mass.launch} kg launch mass. The game flies the firing’s thrust on the rocket straight up, with drag and gravity, to get the Mach number at burnout: ${hp.flight.mach} or more passes, under the chamber’s limit. The regression rate is a guess until a firing measures it, and that firing is not counted. Three stars: a booster that is clean (${Math.round(hp.stars.sliver3 * 100)} % of the fuel or less left and the tank empty) or light (${hp.stars.light3} kg or less on the stand: several ports burn harder and shorter, which loses less to gravity), within ${hp.stars.fires3} firings after the measuring one, on a firing the prediction said would pass.`,
    };
    if (this.phase === 'cast' || this.phase === 'cure') return {
      title: 'Casting the fuel',
      rows: [['Space (hold)', 'Pour: the stream thickens while held and thins when let go'], ['Mouse or finger (hold)', 'The same']],
      note: 'The mix sits under vacuum first: wait until the BUBBLES gauge is nearly empty. Then pour a thin, steady stream (the POUR RATE in its green part), and fill the mould before the POT LIFE runs into the red, when the mix is too thick to flow round the mandrel. Bubbles poured in, air folded in by a thick stream, or gaps left by a thick mix stay in the grain as voids: extra burning surface when the flame reaches them, a spike in the pressure. A big void splits the case.',
    };
    return {
      title: 'The grey bar: a solid test motor',
      rows: [
        ['↑ ↓', 'Choose CORE, BORE, POINTS, DEPTH, LENGTH, THROAT, CAST AND FIRE (or GO ON)'],
        ['← →', 'Change the chosen value'],
        ['Space', 'On CAST AND FIRE: cast this grain. On GO ON: the next act'],
        ['Enter', 'Cast this grain and fire it'],
        ['→ from the last row', 'Look along the shelf next door'],
        ['Mouse or finger', 'Click a row to choose it; click the left or the right of its value to change it; click CAST AND FIRE or GO ON again to use it'],
      ],
      note: `The grain burns on its inside surface, outwards, at a rate that rises with pressure; the section on the left shows the core the mandrel leaves. Pressure, and so thrust, follow the burning surface over the throat’s area. A TUBE’s surface grows as it burns (thrust climbs); a STAR’s or SLOTS’ points burn away as the bore opens, which can keep it flat with enough POINTS of the right DEPTH; a ROD AND TUBE burns on two surfaces, the rod’s shrinking as the tube’s grows, which holds it flat while the rod lasts. BORE sets how much web there is to burn, and so for how long; LENGTH how much propellant, and so the impulse; a wider THROAT lowers pressure and thrust and lengthens the burn. The dashed line is the prediction: until a firing has measured the burn rate it is a guess, and the two faint lines show the push if the fuel burns faster or slower than guessed. The thrust must stay in the green box from ${sp.band.t0} to ${sp.band.t1} s, never above it, be over by ${sp.band.end} s, give ${sp.impulse} N·s, and the pressure must stay under the case’s limit. Each cast, cure and firing costs ${sp.weeks.cycle} weeks. Three stars: a firing inside the envelope by week ${sp.weeks.s3}.`,
    };
  }

  /**
   * The hint button (or I): free, staged per part, and read from the level as it stands. The grain: what the curve says,
   * which knob to turn, then the grain that fits with the fewest changes from the player's. The cast: how, then what to
   * do this second. The booster: what the model says, how to make the fuel and the oxidiser finish together, then the
   * booster that passes with the fewest changes.
   */
  hint(): { title: string; text: string; cost?: string } | undefined {
    if (this.ended || this.phase === 'sign') return undefined;
    if (this.act === 'turn') return { title: 'Between the acts', text: 'Nothing to work out here: this is the story between the two acts. Space, Enter or a click shows the next picture.' };
    if (this.phase === 'fire' || this.phase === 'cure') return { title: 'On the test stand', text: 'Nothing to do but watch: the white line is the test stand’s trace, the dashed one the prediction.' };
    const key = this.act === 'hybrid' ? 'hybrid' : this.phase === 'cast' ? 'cast' : 'solid';
    const steps = key === 'solid' ? this.solidHints() : key === 'cast' ? this.castHints() : this.hybridHints();
    const k = Math.min(this.hints[key] || 0, steps.length - 1); this.hints[key] = k + 1;
    return { ...steps[k](), cost: `Hint ${k + 1} of ${steps.length} for ${key === 'solid' ? 'the grain' : key === 'cast' ? 'the cast' : 'the booster'}. Hints are free${k + 1 < steps.length ? '; I again shows the next' : ': this is the last, and I shows it again'}.` };
  }
  solidHints() {
    const sp = this.p.solid, m = this.sm, d = m.d, k = m.kind(), sh = m.shape(), v = this.predV!, tr = this.pred[this.pred.length > 1 ? 1 : 0];
    const guess = m.aKnown ? '' : ` The burn rate is still a guess: the two faint lines show the push if the fuel burns faster or slower than guessed. A design whose dashed line sits well inside the box is the safer bet, and a firing (${sp.weeks.cycle} weeks) measures the rate.`;
    const says = v.ok ? 'On the prediction it fits the envelope' : `On the prediction: <b>${v.why}</b>`;
    const nums = `peak ${(tr.peak / 1e6).toFixed(1)} MPa (limit ${(sp.pLimit / 1e6).toFixed(1)}), thrust ${Math.round(v.fMin)} to ${Math.round(v.fMax)} N across the box (${sp.band.lo} to ${sp.band.hi}), burnt out at ${tr.tb.toFixed(1)} s, ${Math.round(tr.impulse)} N·s (${sp.impulse} wanted)`;
    const word = (p: Design) => { const kk = sp.cores[p.core]; return `${CORE_NAME[kk]}, bore ${mm(2 * m.rb(p), kk === 'rod' ? 1 : 0)}${kk === 'star' || kk === 'slots' ? `, ${sp.points[p.points]} ${kk === 'star' ? 'points' : 'slots'}` : ''}${kk === 'tube' ? '' : kk === 'rod' ? `, rod ${mm(2 * m.ro(p), 1)}` : `, depth ${Math.round(sp.depth[p.depth] * 100)} %`}, length ${mm(sp.length[p.length])}, throat ${mm(sp.throat[p.throat])}`; };
    const flat = k === 'tube' ? 'a core whose surface holds steady: a STAR or SLOTS, whose points burn away as the bore opens, or a ROD AND TUBE' : k === 'rod' ? 'the rod and the tube to burn out together: change ROD or BORE until the word under the section reads NEUTRAL' : `more ${k === 'star' ? 'POINTS' : 'SLOTS'} or a different DEPTH, until the word under the section reads NEUTRAL`;
    let knob: string;
    if (this.s1 > 0) knob = 'A firing has passed: GO ON ▸ with Space.';
    else if (sh !== 'neutral' && (!v.hiOk || !v.loOk)) knob = `The curve is not flat: its ${sh === 'progressive' ? 'start is low and its end high' : 'start is high and its end low'}. Flatten it first (${flat}), then set its height with THROAT.`;
    else if (!v.peakOk) knob = 'Pressure follows the burning surface over the throat’s area: open the THROAT a step (lower pressure and thrust, a longer burn), or shorten the grain.';
    else if (!v.hiOk) knob = 'The whole curve is high: a wider THROAT lowers it (and lengthens the burn); so does a shorter LENGTH, at a cost in impulse.';
    else if (!v.loOk) knob = tr.tb < sp.band.t1 + 0.1 ? `It burns out before the box ends at ${sp.band.t1} s: more web burns for longer (a smaller BORE), and a wider THROAT burns it slower.` : 'The whole curve is low: a narrower THROAT raises it (and shortens the burn); so does a longer LENGTH.';
    else if (!v.endOk) knob = `It is still burning after ${sp.band.end} s: less web burns out sooner (a bigger BORE), and a narrower THROAT burns it faster.`;
    else if (!v.impOk) knob = 'Too little propellant for the impulse: a longer LENGTH (then a wider THROAT to bring the thrust back down).';
    else knob = 'Cast it: Enter. Let the bubbles rise out first, and pour a thin stream.';
    return [
      () => ({ title: 'What the curve says', text: `A ${CORE_NAME[k].toLowerCase()} core like this one is <b>${sh}</b>: ${SHAPE[sh]}. ${sh === 'neutral' ? 'That is what the flat box wants.' : `The box is flat, so it wants ${flat}.`} ${says}.${guess}` }),
      () => ({ title: 'Which knob', text: `${says}: ${nums}. ${knob}${guess}` }),
      () => { const n = m.nearest(d), same = n && m.apart(d, n.d) === 0; return { title: 'The nearest grain that fits', text: !n ? 'No design fits on this prediction.' : same ? `Yours fits ${m.aKnown ? 'with the burn rate measured' : 'on the guessed burn rate'}: Enter casts it.` : `${m.aKnown ? 'With the burn rate measured' : 'On the guessed burn rate (a firing may still move it)'}, the fewest changes from yours: <b>${word(n.d)}</b>. Yours is ${word(d)}. Other grains fit too.` }; },
    ];
  }
  castHints() {
    const c = this.cast!, C = c.c;
    const now = c.poured <= 0 && c.gas > GAS_OK ? `Bubbles are still rising (${Math.round(c.gas * 100)} %): wait.` : c.pot > C.thick ? 'The pot life is nearly gone: pour what is left now, a little faster.' : c.rate > C.ok ? 'Too thick a stream: let go a moment, so the rate falls back into the green.' : 'Now pour: hold Space, and let go whenever the stream thickens past the green.';
    return [
      () => ({ title: 'Three ways to leave a void', text: 'Pour too soon and the bubbles go into the mould; pour too fast and air is folded in; pour too late and the mix is too thick to flow round the mandrel. So: wait for the BUBBLES gauge to empty, then hold Space in short presses to keep a thin stream (the POUR RATE in the green), and be done before POT LIFE reaches the red.' }),
      () => ({ title: 'Right now', text: now }),
    ];
  }
  hybridHints() {
    const sp = this.p.hybrid, m = this.hm, d = m.d, tr = this.hpred[this.hpred.length > 1 ? 1 : 0], v = this.hpredV!, n = sp.ports[d.ports];
    const guess = m.aKnown ? '' : ' The regression rate is still a guess (the faint lines): a firing measures it.';
    const word = (p: HDesign) => `${sp.ports[p.ports]} port${sp.ports[p.ports] > 1 ? 's' : ''} of ${mm(sp.port[p.port])}, grain ${sp.length[p.length].toFixed(1)} m, injector ${(sp.inj[p.inj] * 1e6).toFixed(0)} mm², ${sp.ox[p.ox]} kg of oxidiser`;
    const mix = (of: number) => (of < sp.of * 0.85 ? 'rich' : of > sp.of * 1.18 ? 'lean' : 'near the best');
    const mass = m.launch(), web = m.web() * 1000, web1 = m.web({ ...d, ports: 0 }) * 1000;
    let says: string;
    if (!m.light()) says = `It is over the launch mass: <b>${mass.toFixed(1)} of ${sp.mass.launch} kg</b>. Less OXIDISER, or a shorter grain.`;
    else if (v.through) says = `On the prediction <b>the flame reaches the case</b> after ${tr.tb.toFixed(0)} s, with ${Math.round(tr.oxLeft * 100)} % of the oxidiser still in the tank. ${n > 1 ? `With ${n} ports there are ${web.toFixed(0)} mm of fuel between a port and the case, against ${web1.toFixed(0)} mm for one port in the middle: a thinner web wants a shorter, harder burn (a bigger INJECTOR, less OXIDISER), or fewer PORTS.` : 'A bigger INJECTOR burns the oxidiser in less time, so the port opens less; so does less OXIDISER; a smaller PORT to start from leaves more web.'}`;
    else if (!v.peakOk) says = `On the prediction the chamber goes over its limit: <b>${mpa(tr.peak, sp.pLimit)} of ${(sp.pLimit / 1e6).toFixed(1)} MPa</b>. A smaller INJECTOR passes less oxidiser: less pressure, for longer.`;
    else if (!v.machOk) says = `On the prediction it reaches <b>Mach ${tr.mach.toFixed(2)}</b> of the ${sp.flight.mach} wanted, with ${Math.round(tr.sliver * 100)} % of the fuel left. More OXIDISER is more impulse, if the mass allows (${mass.toFixed(1)} of ${sp.mass.launch} kg) and the web lasts; a mixture nearer BEST gets more from each kilogram (it is ${mix(tr.OF[Math.floor(tr.OF.length / 2)] || 0)} at mid-burn: a longer grain makes it richer, a bigger injector leaner); and fuel left unburned is dead weight.`;
    else says = `On the prediction it passes: Mach ${tr.mach.toFixed(2)}, ${Math.round(tr.sliver * 100)} % of the fuel left, ${Math.round(tr.oxLeft * 100)} % of the oxidiser left.`;
    const of0 = tr.OF[Math.min(tr.OF.length - 1, 30)] || 0, of1 = tr.OF[Math.max(0, tr.OF.length - 3)] || 0;
    return [
      () => ({ title: 'What the prediction says', text: `${says}${guess}` }),
      () => ({ title: 'Clean, or light', text: `Three stars want one of two things. Clean: the tank empty and ${Math.round(sp.stars.sliver3 * 100)} % of the fuel or less left (now ${Math.round(tr.oxLeft * 100)} % of the oxidiser and ${Math.round(tr.sliver * 100)} % of the fuel would be left); one port in the middle does that, since several ports leave slivers of fuel between them. Or light: ${sp.stars.light3} kg or less on the stand (now ${mass.toFixed(1)} kg); three or four ports do that, since they burn harder for a shorter time and lose less to gravity, so they need less oxidiser. The mixture starts ${mix(of0)} and ends ${mix(of1)}. Fuel left over: a shorter grain or a bigger port to start from. The flame at the case too early: a bigger injector, less oxidiser, or a smaller port.${guess}` }),
      () => { const n1 = m.nearest(d), n3 = m.nearest(d, true), how = m.aKnown ? 'With the regression rate measured' : 'On the guessed regression rate (a firing may still move it)';
        return { title: 'The nearest booster that passes', text: !n1 ? 'No booster passes on this prediction.' : `${how}, the fewest changes from yours: <b>${word(n1.d)}</b>${n1.q3 ? ', which would have three stars' : n3 ? `. The nearest that would have three stars: <b>${word(n3.d)}</b>` : ''}. Yours is ${word(d)}. Others pass too.` }; },
    ];
  }

  init(d: { def: LevelDef }) {
    this.def = d.def; this.p = d.def.params as GrainParams; this.hints = {};
    Object.assign(this, { act: 'solid', phase: 'design', t: 0, ended: false, said: new Set(), call: '', callT: -9, bg: [], tx: {}, labels: [], li: 0, peterKey: '', discKey: '', win: undefined, puffs: [], pi: 0, demo: -1, narrow: false, fitT: 0,
      row: 0, eggSel: false, eggFound: false, pan: 0, view: 0, bub: [], cast: undefined, voids: [], seed: 1, cureT: 0, day: 0, armed: false, pouring: false, pred: [], predV: undefined, fired: undefined, firedV: undefined, showFired: false, fireT: 0, boomT: -1, postT: 0, s1: 0, best1: undefined,
      turnT: 0, hpred: [], hpredV: undefined, hfired: undefined, hfiredV: undefined, s2: 0, signT: -1, best2: undefined, called: true, overT: -1, callBad: false, blipT: 0, queue: [], botT: 0, x3: undefined, hf: undefined, glow: undefined, au: undefined });
    Object.assign(this, { cl: undefined, adv: undefined, note: '', moved: false, moveT: 0, last: undefined, flash: {}, lead3: false, star: undefined, jobDue: !AUTO, result: '', resultBad: false, stamp: ['', WHITE], stampT: -9 });
    this.coach = new Coach<GrainScene>(GRAIN_STEPS); this.coach.on = !(AUTO || save.done[d.def.id]);
  }
  create() {
    cam(this); stopLoops(); this.cameras.main.setBackgroundColor('#0b0d12');
    this.sm = new SolidModel(this.p.solid); this.hm = new HybridModel(this.p.hybrid);
    if (xgOn() && can3d()) try { this.x3 = new Grain3D(this); } catch (e) { console.error(e); this.x3 = undefined; }
    const hd = !this.x3 && hifiOn(), res = hd || this.x3 ? D : 2;
    // the pictures, in the order of grainDraw's `Lay.view`: the lab, the cell, the stand in its quarry (wider: the scene pans along it), the cast's close-up, the safe, the stack, the folder, the last test's cell (and, over what burns in it, the window it is seen through)
    if (!this.x3) {
      const tex = (key: string, fn: (c: CanvasRenderingContext2D, hd: boolean) => void, wide = W) => { const k = key + res + (hd ? 'h' : ''); if (!this.textures.exists(k)) texAt(this, k, wide, H, res, (c) => fn(c, hd)); return this.add.image(0, 0, k).setOrigin(0).setScale(1 / res).setVisible(false); };
      for (const [key, fn] of [['grain_lab', labBg], ['grain_cell', cellBg], ['grain_stand', standBg], ['grain_cast', castBg], ['grain_safe', safeBg], ['grain_stack', stackBg], ['grain_folder', folderBg], ['grain_final', finalBg]] as const) this.bg.push(tex(key, fn, key === 'grain_stand' ? STAND.wide : W));
      this.bg[0].setVisible(true); this.win = tex('grain_finalw', finalWin).setDepth(10.8);
      if (!this.textures.exists('grain_soft')) texAt(this, 'grain_soft', 16, 16, D, (c, w) => softTex(c, w));
      for (let i = 0; i < 300; i++) this.puffs.push(this.add.image(0, 0, 'grain_soft').setVisible(false).setDepth(10.5));
    }   // XG: the 3D picture is all of them
    if (!this.textures.exists('grain_peter')) texAt(this, 'grain_peter', 24, 34, D * 2, (c) => drawPeter(c, 0.1, '', 0.3));
    for (const k of ['grain_disc', 'grain_disc_s']) if (this.textures.exists(k)) this.textures.remove(k);
    this.disc = this.textures.createCanvas('grain_disc', N, N)!; this.discData = this.disc.getContext().createImageData(N, N);
    this.discS = this.textures.createCanvas('grain_disc_s', NS, NS)!; this.discDataS = this.discS.getContext().createImageData(NS, NS);
    this.back = this.add.graphics().setDepth(7);
    this.discImg = this.add.image(53, 81, 'grain_disc').setDisplaySize(76, 76).setDepth(51);
    if (hd) this.glow = this.add.graphics().setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
    this.world = this.add.graphics().setDepth(10); this.top = this.add.graphics().setDepth(10.6);   // top: what must show over the smoke (the burst's pieces)
    this.peter = this.add.image(LAB.peter, LAB.floor, 'grain_peter').setOrigin(0.5, 1).setDepth(11); this.peter.setDisplaySize(26.8, 38);
    this.buildHud();
    if (!this.x3) {
      this.hf = hifi(this, LOOKS.grain);
      this.hf?.tag({ lab: this.bg[0], world: this.world });
      this.hf?.ready({ hud: this.hudList() });
    } else this.x3.ready();
    this.ptr = new PointerTool(this);
    this.au = new BurnSound(0.6);
    // no music in the acts: the burn is the read-out
    // the help, hint and menu cards pause the scene: its sound stops with it, and comes back with it
    const hush = () => this.au?.hush(true), unhush = () => this.au?.hush(false);
    this.events.on('pause', hush); this.events.on('resume', unhush);
    this.events.once('shutdown', () => { this.events.off('pause', hush); this.events.off('resume', unhush); this.au?.stop(); });
    const plate = who(this, this.def, 4, 7); if (this.hf) this.hf.hud(...plate);   // under the step line
    this.refresh();
    if (AUTO) this.planSolid();
    (window as any).__grain = this;
  }

  // ------------------------------------------------------------------ the HUD's objects (grainDraw.ts draws with them)
  buildHud() {
    const f = (x: number, y: number, s: string, col = WHITE, size = 3.2, wt = '700') => T(this, x, y, s, col, size, wt).setDepth(52);
    this.hud = this.add.graphics().setDepth(50);
    const t = this.tx;
    t.call = f(208, 4.5, '', AMBER, 4.6, '600').setOrigin(0.5, 0).setStroke('#000000', 1.4).setWordWrapWidth(196).setAlign('center').setDepth(54);   // clear of the step line and the name plate at the top left; over the coach's dimming
    for (let i = 0; i < 96; i++) this.labels.push(f(0, 0, '', WHITE, 3.1).setPadding(0, 0, 0, 0.8));   // the padding keeps the tails of g, p, q and y, which this small a font's measured height cuts off
    t.big = f(214, 60, '', WHITE, 8, '700').setOrigin(0.5).setStroke('#000000', 2).setDepth(54);
    t.tip = f(0, 0, '', '#c9d4e6', 3.1, '600').setWordWrapWidth(82).setLineSpacing(0);
    this.dim = this.add.graphics().setDepth(53);
    this.pen = { g: this.hud, lab: (x, y, s, col, ox, oy) => this.lab(x, y, s, col, ox, oy) };
    t.cap = f(160, 143, '', WHITE, 5.2, '600').setOrigin(0.5, 0).setStroke('#000000', 1.6).setWordWrapWidth(276).setAlign('center');
    t.src = f(160, 170, '', DIM, 3.4, '600').setOrigin(0.5, 0).setStroke('#000000', 1);
    t.tagA = f(0, 0, '', WHITE, 5.6, '700').setOrigin(0.5, 1).setStroke('#000000', 1.6); t.tagB = f(0, 0, '', WHITE, 5.6, '700').setOrigin(0.5, 1).setStroke('#000000', 1.6);
  }
  hudList() { return [this.hud, this.dim, this.discImg, ...Object.values(this.tx), ...this.labels]; }
  /** Do the page's round buttons, a column 46 px wide down the stage's right edge, lie over the picture's right-hand panels? On a phone they do. */
  fit() { const c = this.game.canvas.getBoundingClientRect(), st = (this.game.canvas.closest('#stage') || document.body).getBoundingClientRect(); this.narrow = c.width > 0 && ((46 - (st.right - c.right)) * W) / c.width >= 8; }
  say(s: string, hold = 4, bad = false) { this.call = s; this.callT = this.t + hold; this.callBad = bad; }
  once(key: string, s: string, hold = 4.5, sound?: () => void) { if (this.said.has(key)) return; this.said.add(key); this.say(s, hold); sound?.(); }
  /** A label from the pool, for this frame. */
  lab(x: number, y: number, s: string, col = WHITE, ox = 0, oy = 0): Txt | undefined { const l = this.labels[this.li++]; if (!l) return undefined; if (l.text !== s) l.setText(s); if (l.style.color !== col) l.setColor(col); l.setOrigin(ox, oy).setPosition(x, y).setVisible(true); return l; }

  // ------------------------------------------------------------------ the loop
  update(_t: number, dms: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, dms / 1000); this.t += dt; this.dtNow = dt;
    const ix = (just('right') ? 1 : 0) - (just('left') ? 1 : 0), iy = (just('down') ? 1 : 0) - (just('up') ? 1 : 0), ptr = this.ptr!;
    ptr.keys(ix, iy); const tap = ptr.tap(), a = !AUTO && just('a'), b = !AUTO && just('b');
    if (!AUTO && (ix || iy || tap || a || b)) this.coach.poke();
    if (AUTO) this.bot(dt);
    if ((this.fitT -= dt) < 0) { this.fitT = 0.5; this.fit(); }
    if (this.boomT >= 0) this.boomT += dt;
    // the designs that pass (for the last hint and the bot) are looked for a little each frame, so asking never stalls
    if (this.phase !== 'fire') {
      const solid = this.act === 'solid', f = solid ? this.sm.search() : this.hm.search(), ms = this.act === 'turn' || this.phase === 'cure' ? 6 : 2.5;
      if (!f.done) { f.step(ms); if (f.done && (this.coach.on || this.lead3) && this.phase === 'design' && this.act !== 'turn') this.refresh(); }   // found: the coach may now head for the nearest
      else { const k = solid ? this.sm.finder(this.p.solid.a) : this.hm.finder(this.p.hybrid.a); if (!k.done) k.step(ms); }   // then the same search at the rate the first firing will measure, so that the advice after that firing does not wait (nothing is shown from it before then)
    }
    if (this.phase === 'sign') this.stepSign(dt, !AUTO && (a || b || tap));
    else if (this.act === 'turn') this.stepTurn(dt, !AUTO && (a || b || tap));
    else if (this.phase === 'design') this.stepDesign(AUTO ? 0 : ix, AUTO ? 0 : iy, a, b, AUTO ? false : tap);
    else if (this.phase === 'cast') { const c = this.cast!; this.stepCast(dt, AUTO ? c.gas < 0.04 && c.rate < 0.42 : held('a') || ptr.down); }
    else if (this.phase === 'cure') this.stepCure(dt);
    else if (this.act === 'solid') this.stepFire(dt);
    else this.stepHFire(dt);
    drawScene(this);
    // the job card of the part in hand, once its screen has been drawn behind it
    if (this.jobDue && !overlayOpen()) { this.jobDue = false; showJob(this, jobCard(this.act === 'hybrid' ? 'hybrid' : 'solid', this.p.solid, this.p.hybrid)); }
  }

  // ------------------------------------------------------------------ the rows: both acts' designs
  rows(): { name: string; val: string; act?: boolean; off?: boolean }[] {
    if (this.act === 'hybrid') {
      const sp = this.p.hybrid, d = this.hm.d;
      const r = [{ name: 'PORTS', val: '' + sp.ports[d.ports] }, { name: 'PORT', val: mm(sp.port[d.port]) }, { name: 'LENGTH', val: sp.length[d.length].toFixed(1) + ' m' }, { name: 'INJECTOR', val: (sp.inj[d.inj] * 1e6).toFixed(0) + ' mm²' }, { name: 'OXIDISER', val: sp.ox[d.ox] + ' kg' }, { name: 'FIRE ▸', val: '', act: true }];
      if (this.s2 > 0) r.push({ name: 'SIGN OFF ▸', val: '', act: true }); return r;
    }
    const sp = this.p.solid, d = this.sm.d, k = this.sm.kind();
    const r = [
      { name: 'CORE', val: CORE_NAME[k] }, { name: k === 'rod' ? 'BORE (AND ROD)' : 'BORE', val: mm(2 * this.sm.rb(), k === 'rod' ? 1 : 0) },
      { name: k === 'slots' ? 'SLOTS' : 'POINTS', val: k === 'tube' || k === 'rod' ? '–' : '' + sp.points[d.points], off: k === 'tube' || k === 'rod' },
      { name: k === 'rod' ? 'ROD' : 'DEPTH', val: k === 'tube' ? '–' : k === 'rod' ? mm(2 * this.sm.ro(), 1) : Math.round(sp.depth[d.depth] * 100) + ' %', off: k === 'tube' },
      { name: 'LENGTH', val: mm(sp.length[d.length]) }, { name: 'THROAT', val: mm(sp.throat[d.throat]) }, { name: 'CAST AND FIRE ▸', val: '', act: true },
    ];
    if (this.s1 > 0) r.push({ name: 'GO ON ▸', val: '', act: true }); return r;
  }
  /** Change the chosen row's value by a step: true when it changed. */
  adjust(dir: number, row = this.row): boolean {
    if (this.phase !== 'design') return false;
    const rows = this.rows(); if (!rows[row] || rows[row].act) return false;
    const prevS = mid(this.pred), prevH = mid(this.hpred), pvS = this.predV!, pvH = this.hpredV!, a = this.adv, led = !!a && a.led && a.row === row && a.dir === dir, solid = this.act === 'solid'; let ch: Change;
    if (rows[row].off) { snd.deny(); this.say(`A ${CORE_NAME[this.sm.kind()]} has no ${rows[row].name} to set: ↑ ↓ to another row`, 3); return false; }
    if (this.act === 'solid') {
      const sp = this.p.solid, key = S_KEYS[row], list = key === 'core' ? sp.cores : sp[key], d = { ...this.sm.d };
      const v = key === 'core' ? (d.core + dir + list.length) % list.length : clamp(d[key] + dir, 0, list.length - 1);
      if (v === d[key]) { snd.deny(); return false; }
      d[key] = v; if (!this.sm.fits(d)) { snd.deny(); this.say(this.sm.kind(d) === 'rod' ? 'That is as far as it goes: the hole would reach the case, with no fuel left between' : 'That is as far as it goes: the points would reach the case, with no fuel left between', 3); return false; }
      const was = this.sm.d; this.sm.d = d; this.showFired = false; this.refresh(led);
      ch = solidChange(this.sm, key, dir, was, prevS, pvS, mid(this.pred), this.predV!);
    } else {
      const sp = this.p.hybrid, key = H_KEYS[row], list = sp[key], d = { ...this.hm.d }, v = clamp(d[key] + dir, 0, list.length - 1);
      if (v === d[key]) { snd.deny(); return false; }
      d[key] = v; if (!this.hm.fits(d)) { snd.deny(); this.say('That is as far as it goes: the holes would run into each other', 3); return false; }
      this.hm.d = d; this.showFired = false; this.refresh(led);
      ch = hybridChange(this.hm, key, dir, prevH, pvH, mid(this.hpred), this.hpredV!);
    }
    snd.move(); this.moved = true; this.moveT = this.t; this.note = ch.text;
    for (const f of ch.flips) this.flash[f.key] = { t: this.t, ok: f.ok };   // the lines whose verdict it turned flash once
    const star = ch.flips.find((f) => f.star), fits = solid ? this.predV!.ok : this.hpredV!.ok && this.hm.light();
    this.last = { row, dir, led, cost: led ? a!.cost : undefined, done: led ? a!.done : undefined, star: star?.ok };
    // the banner answers a change at once: with the coach on, its line (which begins with what the change did); with it off, what the change did, and no more. A design that now fits is told how to cast it instead
    if (this.coach.on || fits) this.callT = -9;
    else this.say(ch.text + (star ? (star.ok ? ' It would now have three stars.' : ' It would no longer have three stars.') : ''), 5, solid ? this.predV!.burst : !this.hm.light() || this.hpredV!.through);
    return true;
  }
  /** Space on the chosen row. */
  press(row = this.row) {
    const rows = this.rows(), r = rows[row]; if (!r) return;
    if (!r.act) { snd.move(); return void this.say(`Space works on ${rows.filter((q) => q.act).map((q) => q.name).join(' and ')}: ↑ ↓ go there. ← → change ${r.name.replace(' (AND ROD)', '')}`, 3.5); }
    if (this.act === 'solid') { if (row === 6) this.startCast(); else this.goOn(); }
    else if (row === 5) this.fireHybrid(); else this.signOff();
  }
  /** The prediction for the design as it stands, and the section's picture; with the coach on, the row it advises. `keep`: the change that led here was the step the coach advised, so it goes on to the same design. */
  refresh(keep = false) {
    const coach = this.coach.on && this.phase === 'design';
    if (this.act === 'hybrid') {
      const m = this.hm, sp = this.p.hybrid, a = m.aEst();
      this.hpred = m.aKnown ? [m.fire(m.d, a)] : [m.fire(m.d, a * sp.aBand[0]), m.fire(m.d, a), m.fire(m.d, a * sp.aBand[1])];
      this.hpredV = m.judge(mid(this.hpred));
      const ok = this.hpredV.ok && m.light(), ready = m.search().done; this.sure = ok && hybridSure(m);
      // after a pass with fewer than three stars, while a firing can still have three: the step towards a booster that would (said with the coach off too)
      this.lead3 = this.s2 > 0 && this.s2 < 3 && m.counted < sp.stars.fires3;
      this.star = this.lead3 && !(ok && this.hpredV.q3) ? adviseHybrid(m, ready, this.row, true, keep) : undefined;
      this.adv = !coach ? undefined : this.lead3 ? this.star : this.s2 > 0 || this.sure ? undefined : adviseHybrid(m, ready, this.row, false, keep);
    } else {
      const m = this.sm, sp = this.p.solid, a = m.aEst();
      const one = m.fire(m.d, [], a);   // on the firing's own grid, so that once the rate is measured the dashed line is the clean firing exactly
      this.pred = m.aKnown ? [one] : [m.predict(m.d, a * sp.aBand[0]), one, m.predict(m.d, a * sp.aBand[1])];
      this.predV = m.judge(one);
      const ok = this.predV.ok; this.sure = ok && solidSure(m);
      this.adv = coach && !this.sure ? adviseSolid(m, m.search().done, this.row, keep) : undefined;
    }
    this.discKey = '';
  }
  stepDesign(ix: number, iy: number, a: boolean, b: boolean, tap: boolean) {
    const n = this.rows().length, ptr = this.ptr!, lab = this.act === 'solid';
    if (this.row >= n) this.row = n - 1;
    if (this.eggSel) { if (a) this.findEgg(); if (ix < 0 || iy || b) { this.eggSel = false; snd.move(); } ix = 0; iy = 0; a = false; b = false; }
    else if (ix > 0 && lab && this.row === n - 1 && !this.eggFound) { this.eggSel = true; snd.move(); ix = 0; }
    if (iy) { const rows = this.rows(); do this.row = (this.row + iy + n) % n; while (rows[this.row].off); snd.move(); if (this.coach.on) this.callT = -9; }   // with the coach on, its line (which names the keys from the row the cursor is now on) answers at once
    if (ix) this.adjust(ix);
    if (a) this.press();
    if (b) { if (lab) this.startCast(); else this.fireHybrid(); }
    if (tap) {
      const px = ptr.x, py = ptr.y, e = this.eggAt();
      if (lab && Math.hypot(px - e.x, py - e.y) < e.r + 2) this.findEgg();
      else { const [i, z] = rowAt(this, px, py); if (i >= 0) { this.eggSel = false; const r = this.rows()[i]; if (z && !r.act) { this.row = i; this.adjust(z, i); } else if (i === this.row && r.act) this.press(i); else { this.row = i; snd.move(); if (this.coach.on) this.callT = -9; } } }
    }
    this.au?.burn(0); this.au?.pump(0); this.au?.pour(0);
  }
  /** The rocket pack on the shelf, on the screen: the 2D lab's, or where the 3D lab puts it. */
  eggAt() { return this.x3 ? this.x3.pack() : LAB.pack; }
  findEgg() {
    if (this.eggFound) return; this.eggFound = true; this.eggSel = false; snd.pickup();
    this.say('The rocket pack on the shelf next door: in his Fisher & Paykel years in Dunedin he tried it on roller blades in the car park, and fell over (Metro, 2008)', 7);
  }

  // ------------------------------------------------------------------ act one: cast, cure, fire
  startCast() {
    if (this.phase !== 'design' || this.act !== 'solid') return;
    this.phase = 'cast'; this.cast = new Cast(CAST); this.armed = false; this.pouring = false; this.bub = []; this.eggSel = false; this.showFired = false; snd.select();
    this.callT = -9;   // the banner goes straight to what the cast wants now
  }
  /** One step of the cast: `hold` is Space or the pointer held. A press that began before the cast did does not pour. */
  stepCast(dt: number, hold: boolean) {
    const c = this.cast!, sp = this.p.solid;
    if (!hold) this.armed = true;
    this.pouring = hold && this.armed; c.step(dt, this.pouring);
    while (this.bub.length < Math.min(26, Math.floor(c.trapped * 60))) { const k = this.bub.length; this.bub.push({ u: (k * 0.618 + 0.21) % 1, h: Math.max(0.02, c.poured - 0.03 * ((k * 7) % 3)), r: 0.9 + 0.5 * ((k * 5) % 4) }); if (this.t - this.blipT > 0.14) { this.blipT = this.t; this.au?.blip(); } }
    this.au?.pump(c.poured < 1 ? 1 : 0); this.au?.pour(c.rate > 0.02 && !c.done ? c.rate : 0);
    if (c.rate > c.c.ok + 0.02) this.once('fast' + this.sm.fires, 'Too thick a stream: it is folding air in. Let go until it thins', 3.5, () => snd.deny());
    if (c.done) {
      this.voids = makeVoids(this.sm, this.sm.d, c.trapped, this.seed++); this.sm.weeks += sp.weeks.cycle; this.phase = 'cure'; this.cureT = 0; this.day = 0; snd.select();
      this.say(c.fault() ? `Air got in: ${c.fault()}. The firing may spike. Curing now: nothing to press` : `A clean cast: no air in it. Curing, ${sp.weeks.cycle} weeks, then it is fired: nothing to press`, CURE_S);
    } else if (c.set) {
      this.sm.weeks += 1; this.phase = 'design'; snd.deny(); this.au?.pump(0); this.au?.pour(0);
      this.say('The mix set in the pot before the mould was full: scrapped, and a week gone. Enter casts it again: fill the MOULD before POT LIFE reaches the red', 6, true);
    }
  }
  /** The cure: the weeks go by on the wall calendar, a day a tick. */
  stepCure(dt: number) {
    this.cureT += dt; this.au?.pump(0); this.au?.pour(0);
    const days = this.p.solid.weeks.cycle * 7, day = Math.min(days, Math.floor((this.cureT / (CURE_S - 0.5)) * days)); if (day > this.day) { this.day = day; this.au?.tick(day); }
    if (this.cureT > CURE_S) this.startFire();
  }
  startFire() {
    const m = this.sm, sp = this.p.solid;
    this.fired = m.fire(m.d, this.voids, sp.a); this.firedV = m.judge(this.fired); m.fires++; this.phase = 'fire'; this.fireT = -LEAD; this.boomT = -1; this.postT = 0; this.showFired = true; this.au?.count(LEAD);
    // a firing that splits its case measures nothing: it is not said to
    this.say(`In the game’s own test cell. Nothing to press: the white line is the real push, the dashed one the prediction${m.aKnown || this.firedV.burst ? '' : '. This first firing also measures how fast the fuel burns'}.`, LEAD + 1.2);
  }
  /** Which sample of the firing is on the screen. */
  fireIdx() { const tr = this.act === 'solid' ? this.fired : this.hfired; return tr ? clamp(Math.floor(this.fireT / tr.dt), 0, tr.F.length - 1) : 0; }
  stepFire(dt: number) {
    const tr = this.fired!, sp = this.p.solid, t0 = this.fireT, burst = tr.burst >= 0; this.fireT += dt;
    const i = this.fireIdx(), on = this.fireT >= 0 && this.fireT <= tr.tb + 0.05 && this.boomT < 0;
    if (burst && this.fireT >= tr.burst && this.boomT < 0) { this.boomT = 0; this.callT = -9; this.au?.bang(); }
    if (!burst && t0 < sp.band.t0 && this.fireT >= sp.band.t0 && tr.F[i] >= sp.band.lo && tr.F[i] <= sp.band.hi) this.au?.inBox();
    if (!burst && t0 <= tr.tb && this.fireT > tr.tb) this.au?.echo();
    this.au?.burn(on ? tr.P[i] / sp.pLimit : 0);
    if (this.fireT > (burst ? tr.burst + WRECK_S : tr.tb + AFTER_S)) this.endFire();
  }
  /** The firing is over: its verdict in words and what to do next, as the banner (it stays while this firing is on the screen) and as one big word. */
  endFire() {
    const m = this.sm, sp = this.p.solid, tr = this.fired!, v = this.firedV!; this.phase = 'design'; this.au?.burn(0); this.note = ''; this.last = undefined;
    const first = !m.aKnown && !v.burst; if (first) m.aKnown = true;
    const rate = first ? ` Now measured: this fuel burns ${pct(sp.a / sp.aGuess)} than the guess, so the prediction is exact from here.` : '';
    const clean = this.voids.length ? m.judge(m.fire(m.d, [], sp.a)).ok : false, head = headline(solidChecks(m, tr, v)), again = ' Cast it again: wait for the bubbles, and pour slower', peak = (tr.peak / 1e6).toFixed(1);
    let msg: string;
    if (v.ok) {
      const st = m.stars(); if (st > this.s1) { this.s1 = st; this.best1 = { week: m.weeks, d: { ...m.d } }; } this.row = 7; snd.power();
      msg = `Passed in week ${m.weeks}: ${st} star${st === 1 ? '' : 's'}.${st < 3 ? ` Three wanted week ${sp.weeks.s3}.` : ''} Space on GO ON ▸ for part two.${rate}`; this.stamp = ['IT FITS', GREEN];
    } else if (v.burst) {
      if (this.row > 6) this.row = 6; this.stamp = ['THE CASE SPLIT', RED];
      msg = this.voids.length ? `The case split at ${peak} MPa: air trapped in the cast is a great deal of burning surface at once.${again}.` : `The case split at ${peak} MPa: too much burning surface for this throat. A wider THROAT, or a shorter LENGTH.`;
    } else {
      if (first) snd.select(); else snd.deny(); if (this.row > 6) this.row = 6; this.stamp = ['IT MISSED', RED];
      msg = this.voids.length && clean ? `${head}, but only because of the air trapped in the cast: the design itself fits.${again}.${rate}` : `${head}${this.voids.length ? ' (air trapped in the cast made it worse)' : ''}. ${solidFix(m, tr, v)}.${rate}`;
    }
    this.result = msg; this.resultBad = v.burst; this.stampT = this.t + 3.2; this.say(msg, 9, v.burst);
    this.refresh();
  }
  goOn() {
    if (this.act !== 'solid' || this.phase !== 'design') return; if (this.s1 <= 0) return void snd.deny();
    this.act = 'turn'; this.turnT = 0; this.eggSel = false; this.call = ''; this.callT = -9; this.au?.burn(0); this.au?.bed(true);
  }

  // ------------------------------------------------------------------ the turn
  stepTurn(dt: number, skip: boolean) {
    const k0 = Math.floor(this.turnT / TURN_S); this.turnT += dt;
    if (skip && this.turnT - k0 * TURN_S > 1.0) { this.turnT = (k0 + 1) * TURN_S; snd.move(); }
    if (this.turnT >= TURN.length * TURN_S) this.toHybrid();
  }
  toHybrid() {
    if (this.act !== 'turn') return;
    this.act = 'hybrid'; this.phase = 'design'; this.row = 0; this.showFired = false; this.discKey = ''; this.au?.bed(false); this.note = ''; this.last = undefined; this.flash = {}; this.moved = false; this.result = ''; this.refresh();
    if (AUTO) { this.say('The hybrid booster', 3); this.planHybrid(); } else this.jobDue = true;   // part two's job card says where this is and what to do
  }

  // ------------------------------------------------------------------ act two: the booster
  fireHybrid() {
    if (this.act !== 'hybrid' || this.phase !== 'design') return;
    const m = this.hm, sp = this.p.hybrid;
    if (!m.light()) { snd.deny(); return void this.say(`Too heavy to fire: ${m.launch().toFixed(1)} of ${sp.mass.launch} kg. Less OXIDISER, or a shorter LENGTH.`, 4, true); }
    this.called = !!this.hpredV?.ok; this.overT = -1; if (m.aKnown) m.counted++;
    this.hfired = m.fire(m.d, sp.a); this.hfiredV = m.judge(this.hfired); m.fires++; this.phase = 'fire'; this.fireT = -LEAD; this.boomT = -1; this.postT = 0; this.showFired = true; this.au?.press(LEAD);
    this.say(`Firing ${m.fires}. Nothing to press: the white lines are the real firing, the dashed ones the prediction${m.aKnown ? '' : '. This first one also measures how fast the fuel burns back'}.`, LEAD + 1.2);
  }
  stepHFire(dt: number) {
    const tr = this.hfired!, sp = this.p.hybrid, was = this.fireT;
    if (this.fireT < 0) this.fireT = Math.min(0, this.fireT + dt); else if (this.fireT < tr.tb) this.fireT = Math.min(tr.tb, this.fireT + dt * sp.speed); else this.postT += dt;
    const i = this.fireIdx(), on = this.fireT >= 0 && this.fireT < tr.tb;
    if (!on && this.fireT >= tr.tb && tr.end === 'through' && this.boomT < 0) { this.boomT = 0; this.callT = -9; this.au?.jet(); }
    if (on && this.overT < 0 && tr.P[i] > sp.pLimit) { this.overT = this.fireT; this.au?.over(); this.say('The pressure is over the chamber’s limit: this firing fails', 3, true); }
    if (on && was >= 0) { const want = sp.flight.mach, i0 = clamp(Math.floor(was / tr.dt), 0, tr.M.length - 1); if (tr.M[i0] < want && tr.M[i] >= want) this.au?.mach(); }
    this.au?.burn(on ? tr.P[i] / sp.pLimit : 0, 1);
    if (this.postT > (tr.end === 'through' ? 2.2 : 1.6)) this.endHFire();
  }
  endHFire() {
    const m = this.hm, sp = this.p.hybrid, tr = this.hfired!, v = this.hfiredV!; this.phase = 'design'; this.au?.burn(0); this.note = ''; this.last = undefined;
    const first = !m.aKnown && tr.tb > 2; if (first) m.aKnown = true;
    const rate = first ? ` Now measured: this fuel burns back ${pct(sp.a / sp.aGuess)} than the guess, so the prediction is exact from here.` : '';
    let msg: string; const bad = v.through || !v.peakOk;
    if (v.ok) {
      const st = m.stars(tr, m.counted, this.called); if (st > this.s2) { this.s2 = st; this.best2 = { d: { ...m.d }, tr, v, fires: m.fires }; } this.row = 6; snd.power();
      // with fewer than three stars, and a firing still to be had that could have them: the one step towards a booster that would, which wants the search at the measured rate finished (it has been stepped since before the firing)
      if (this.s2 < 3 && m.counted < sp.stars.fires3) m.search().finish();
      this.refresh();
      msg = (st < 3 && v.q3 && !this.called ? `Passed: ${st} star${st === 1 ? '' : 's'}, since the prediction had said it would fail. Fire it again for 3 (Enter), or Space on SIGN OFF ▸.` : passLine(this)) + rate;
      this.stamp = ['IT PASSED', GREEN];
    } else {
      if (first && !v.through) snd.select(); else if (!v.through) snd.deny(); if (this.row > 5) this.row = 5;
      const what = v.through ? `after ${tr.tb.toFixed(0)} s, with ${Math.round(tr.oxLeft * 100)} % of the oxidiser still in the tank` : !v.peakOk ? `${mpa(tr.peak, sp.pLimit)} of ${(sp.pLimit / 1e6).toFixed(1)} MPa` : `Mach ${tr.mach.toFixed(2)} of the ${sp.flight.mach} wanted`;
      msg = `${headline(hybridChecks(m, tr, v))}: ${what}. ${hybridFix(m, tr, v)}.${rate}`; this.stamp = [v.through ? 'BURNED THROUGH' : 'IT MISSED', RED];
    }
    this.result = msg; this.resultBad = bad; this.stampT = this.t + 3.2; this.say(msg, 10, bad);
    this.discKey = ''; this.refresh();
  }
  signOff() {
    if (this.act !== 'hybrid' || this.phase !== 'design') return; if (this.s2 <= 0) return void snd.deny();
    const b = this.best2; if (b) { this.hm.d = { ...b.d }; this.hfired = b.tr; this.hfiredV = b.v; this.showFired = true; this.discKey = ''; }
    this.phase = 'sign'; this.signT = 0; this.call = ''; this.callT = -9; snd.select();
  }
  /** The last picture: the final ground test, seen through the cell's window. A puff of grey smoke, then the plume, then quiet. */
  stepSign(dt: number, skip: boolean) {
    const t0 = this.signT; this.signT += dt; const t = this.signT, on = t > SIGN.lit && t < SIGN.out;
    if (t0 <= SIGN.lit - 0.6 && t > SIGN.lit - 0.6) this.au?.press(0.6);
    this.au?.burn(on ? 0.55 * Math.min(1, (t - SIGN.lit) / 0.3) : 0, 1);
    if (t0 < SIGN.out && t >= SIGN.out) this.au?.echo(1);
    if ((skip && t > 1.2) || t > SIGN.end) this.end();
  }
  end() {
    if (this.ended) return; this.ended = true; this.au?.stop(); music.stop(0.5);
    const sp = this.p.solid, hp = this.p.hybrid, b = this.best2, tr = b ? b.tr : this.hfired!, fires = b ? b.fires : this.hm.fires, week = this.best1 ? this.best1.week : this.sm.weeks, stars = Math.min(this.s1, this.s2), egg = this.eggFound;
    const title = stars === 3 ? 'To the exact thrust' : stars === 2 ? 'Inside the envelope' : 'Signed off';
    const text = `The bar’s motor inside its envelope in week ${week} (${this.s1} star${this.s1 === 1 ? '' : 's'}); the booster good for Mach ${tr.mach.toFixed(1)} on firing ${fires} (${this.s2} star${this.s2 === 1 ? '' : 's'}).${stars < 3 ? ` Three stars want a passing firing by week ${sp.weeks.s3}, and a booster that is clean (${Math.round(hp.stars.sliver3 * 100)} % of its fuel or less left, the tank empty) or light (${hp.stars.light3} kg or less), within ${hp.stars.fires3} firings of the one that measures the fuel.` : ''}`;
    finish(this, this.def, { success: true, stars, egg, title, text });
  }

  // ------------------------------------------------------------------ the bot: the same calls as the keys
  /** Step the design towards a plan through the rows, a change at a time: true when it is there (or can get no nearer). */
  toward<K extends string>(keys: readonly K[], now: () => Record<K, number>, target: Record<K, number>, skip: (k: K) => boolean, wrap?: K) {
    const d = now();
    for (let i = 0; i < keys.length; i++) { const k = keys[i]; if (skip(k) || d[k] === target[k]) continue; this.row = i; if (this.adjust(k === wrap ? 1 : d[k] < target[k] ? 1 : -1, i)) return false; }
    return true;
  }
  planSolid() {
    const q = this.queue, sp = this.p.solid, wait = (s: number) => { let t = 0; q.push(() => (t += 1 / 60) >= s); };
    /** Set the planned grain, cast it and fire it; again with the rate measured if that did not pass (up to four times), then go on. */
    const attempt = (n: number) => {
      let plan: Design | undefined;
      q.push(() => { plan ||= this.sm.plan().d; const k = sp.cores[plan.core]; return this.toward(S_KEYS, () => this.sm.d, plan, (key) => (key === 'points' && (k === 'tube' || k === 'rod')) || (key === 'depth' && k === 'tube'), 'core'); });
      wait(0.5);
      if (n === 0) { q.push(() => { this.row = this.rows().length - 1; }); q.push(() => { this.eggSel = true; }); wait(0.6); q.push(() => this.findEgg()); wait(0.6); }   // along the shelf: the rocket pack
      q.push(() => { this.row = 6; this.press(); }); q.push(() => this.phase === 'design'); wait(1);
      q.push(() => { if (this.s1 > 0 || n >= 3) { this.row = 7; this.press(); } else attempt(n + 1); return true; });
    };
    wait(1.2); attempt(0);
  }
  planHybrid() {
    const q = this.queue, wait = (s: number) => { let t = 0; q.push(() => (t += 1 / 60) >= s); };
    /** Set the planned booster and fire it; again with the rate measured until one has three stars (up to three firings), then sign off. */
    const attempt = (n: number) => {
      let plan: HDesign | undefined; q.push(() => { plan ||= this.hm.plan().d; return this.toward(H_KEYS, () => this.hm.d, plan, () => false); }); wait(0.5);
      q.push(() => { this.row = 5; this.press(); }); q.push(() => this.phase === 'design'); wait(1);
      q.push(() => { if (this.s2 >= 3 || n >= 2) { this.row = 6; this.press(); } else attempt(n + 1); return true; });
    };
    wait(1.2); attempt(0);
  }
  bot(dt: number) {
    this.botT += dt; if (this.botT < 0.12 || !this.queue.length) return; this.botT = 0;
    if (this.act === 'turn' || this.phase === 'sign') return;
    const r = this.queue[0](); if (r === undefined || r === true) this.queue.shift();
  }

  /** For checking by hand: the picture with the HUD over it, as a JPEG data URL. */
  shot(): Promise<string> {
    if (this.x3) return this.x3.shot();
    return new Promise((done) => (this.game.renderer as any).snapshot((img: HTMLImageElement) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d')!.drawImage(img, 0, 0); done(c.toDataURL('image/jpeg', 0.9)); }));
  }
}
