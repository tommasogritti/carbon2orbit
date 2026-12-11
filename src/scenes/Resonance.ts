import Phaser from 'phaser';
import { W, H, T, held, just, finish, cam, xgOn, hifiOn, who, save, overlayOpen, NO_MUSIC } from '../core';
import type { Help } from '../core';
import { snd, music, stopLoops } from '../audio';
import type { LevelDef } from '../content';
import { D, drawPeter, drawPeterBack } from '../art';
import { hifi, HiFi, texAt } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { HullModel, HullSpec, HullFix, Loop, PanelModel, PanelBench, Source, ANGLES, GAIN_STEPS, GAIN_DB, gainAt, gainStep, copyFix, clamp } from '../hull/model';
import { shedBg, turnBg, benchBg, engineArt, poolsArt, shadeArt, ENGINE_BOX, sx, sy, CUT, FLOOR, PLATE } from '../hull/view2d';
import { Resonators } from '../hull/sound';
import { PointerTool } from './pointer';
import { Hull3D } from './hull3d';
import { AMBER, DIM, GREEN, RED, WHITE, OFF, Coach, mark, tag, stepLine, checkLine, flashLine, headline, tipLine, drawFocus, keyWords, dot, jobHtml, jobDetails, showJob } from './guide';
import type { Pen, Line, Check } from './guide';
import { BOX, toolRow, stackRow, loopRow, toolAt, stackAt, loopAt, stackBox, nextTab, HULL_STEPS, hullPass } from './hullGuide';
import { TOOL_NAMES, hullLook, hullChecks, hullDiag, hullFix, hullTip, hullChange, adviseHull, lighterHull, loudest, loudWhere, hullNext, stackNext, loopNext, dB, stackChecks, stackTip, stackChange, adviseStack, stackFix, symmetric, openLoop, OPEN_OK, bestLoop, loopChecks, loopTip, loopChange, adviseLoop, loopFix, loopPass, jobCard } from '../hull/words';
import type { Change, HullAdvice, StackAdvice, LoopAdvice } from '../hull/words';

const AUTO = new URLSearchParams(location.search).has('auto');
type Gfx = Phaser.GameObjects.Graphics; type Txt = Phaser.GameObjects.Text; type Img = Phaser.GameObjects.Image;
const INK = 0x0a0e14;
/** The sources are told apart by line style, not hue (the hues are the panels'): the engine solid, the propeller long dashes, the generator dotted. */
const SRC_COL: Record<string, number> = { engine: 0xf2f4f8, prop: 0xf2f4f8, gen: 0x9aa6b8 };
const MOUNT_COL = 0xffcf6b;
const PANEL_COL = [0x7fd4ff, 0xffd166, 0xff8a5c, 0x8fe388, 0xe59bff, 0x6fe3d0, 0xffa0b4, 0xb0c4ff];
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
/** Where the rocket casing stands on the back bench, in act two's screen units (2D; XG asks Hull3D): the egg. */
const CASING = { x: 300, y: 68, r: 11 };
const SWEEP = 9;   // seconds for a run-up through the band

/** What the scene reads from `params` (spec §10.28). */
export interface ResonanceParams { theme?: string; hull: HullSpec; bench: PanelBench }

/**
 * Quiet the hull (mechanic `resonance`, spec §10.28): find what makes a structure ring and quiet it with as little weight as
 * possible, by ear and on a spectrum. Act one: a bare aluminium hull in a build shed, cut away; the player moves an
 * accelerometer from panel to panel, reads each panel's mode off its spectrum onto a Campbell plot (frequency against
 * engine speed: modes as horizontal lines, the orders as rays from the origin), and fits stiffeners, damping tiles,
 * resilient mounts or a generator speed until a run-up keeps the owner's cabin under its target within the weight budget.
 * The turn: the scientists he called in about the vibration, and the vacancy on their noticeboard. Act two, shorter: a
 * carbon panel on a bench, laid up ply by ply, then quietened with a piezo patch in a feedback loop (gain and phase; too
 * much of either and it squeals).
 *
 * The rules are src/hull/model.ts, the same in every tier; the sound is src/hull/sound.ts (each panel a damped resonator
 * driven by the orders). SD and HD draw the shed, the corridor and the bench in 2D (src/hull/view2d.ts); XG draws the hull
 * and the bench in 3D under Phaser's clear canvas (scenes/hull3d.ts, gfx3d/hull.ts). The HUD is Phaser's in every tier.
 */
export class ResonanceScene extends Phaser.Scene {
  fixedMusic = NO_MUSIC;   // (core.ts: the soundtrack button is dimmed here, and says this)
  def!: LevelDef; p!: ResonanceParams; hm!: HullModel; pm!: PanelModel;
  hf?: HiFi; x3?: Hull3D; ptr?: PointerTool; snd?: Resonators; snd2?: Resonators;
  act: 'hull' | 'turn' | 'bench' = 'hull'; t = 0; ended = false; said = new Set<string>(); call = ''; callT = -9; callBad = false;
  bg: Img[] = []; world!: Gfx; hud!: Gfx; dim!: Gfx; pen!: Pen; tx: Record<string, Txt> = {}; peter!: Img; labels: Txt[] = []; li = 0;
  // the guide (scenes/guide.ts, hullGuide.ts; spec §10.28): the coach and its line now; the advice it reads for each part, and after a pass with fewer than three stars the fix that can come off; what the last change did, and the press it was;
  // the checklist of the part in hand and its lines that have just turned; the standing sentences; a job card waiting to be shown; a run-up's verdict in a word; the fixes the last run-up measured
  coach!: Coach<ResonanceScene>; cl?: Line; adv?: HullAdvice; lighter?: HullAdvice; sadv?: StackAdvice; ladv?: LoopAdvice; note = ''; did?: { tool: number; panel: number }; didRow = -1;
  cs: Check[] = []; flash: Record<string, { t: number; ok: boolean; star?: boolean }> = {}; fixLine = ''; nextLine = ''; diagLine = ''; passLine = ''; jobDue = false; stamp: [string, string] = ['', WHITE]; stampT = -9; ranFix = ''; everOn = false;
  // act one
  sensor = 0; movedOnce = false; sxNow = 0; sensAt: [number, number] = [0, 0]; measured: number[] = []; dwell = 0; tool = 0; rpm = 700; sweep = -1; trace: number[] = []; last: number[] = []; runs = 0; result?: { db: number; rpm: number }; s1 = 0; held2 = 0;
  // the turn
  turnT = 0;
  // act two
  stage: 'layup' | 'loop' = 'layup'; row = 0; cured: number[] | null = null; squealT = -1; tripped = 0; s2 = 0; signT = -1; cureT = -1;
  // the egg (the rocket casing on the back bench), and a run-up that passed: the fix it passed with
  eggFound = false; eggSel = false; passed = ''; modeY: number[] = []; dtNow = 0;
  engImg?: Img; pools: Img[] = []; glow?: Gfx;
  // the bot
  queue: (() => boolean | void)[] = []; botT = 0;
  // the hints: how many asked in each part, and the bot's plans they quote (worked out on the first ask)
  hints: Record<string, number> = {}; planH?: HullFix; planB?: { plies: number[]; loop: Loop };
  constructor() { super('Resonance'); }

  /** The controls panel (H or the ? button): the job card of the part in hand first, with its details (the limits, what the stars want), then the keys; and a button to turn the coach on or off. */
  help(): Help {
    const h: Help = this.helpKeys();
    if (this.act !== 'turn' && this.signT < 0) {
      const j = jobCard(this.part(), this.p.hull, this.p.bench); h.lead = jobHtml(j) + jobDetails(j);
      h.btns = [{ label: this.coach.on ? 'Turn the coach off' : 'Turn the coach on', alt: true, fn: () => this.setCoach(!this.coach.on) }];
    }
    return h;
  }
  /** Which of the level's three parts is in hand. */
  part(): 'hull' | 'layup' | 'loop' { return this.act === 'bench' ? this.stage : 'hull'; }
  /** The coach: a white outline on the thing to use next, and what to do next in the banner. On for a first play. */
  setCoach(on: boolean) { this.coach.on = on; this.refresh(); this.callT = -9; }
  helpKeys(): Help {
    if (this.act === 'bench') return {
      title: 'Quiet the panel',
      rows: [
        ['↑ ↓', this.stage === 'layup' ? 'Choose a ply, ADD A PLY, or CURE AND TEST' : 'Choose GAIN, PHASE, the loop, RE-LAY, or SIGN OFF'],
        ['← →', this.stage === 'layup' ? 'Turn the chosen ply: 0°, 45°, 90°, −45°' : 'Turn the gain or the phase down or up'],
        ['Space', this.stage === 'layup' ? 'Take the chosen ply off; add one; cure and test' : 'Loop on or off; re-lay the panel; sign it off'],
        ['Enter', this.stage === 'layup' ? 'Cure the panel and tap-test it' : 'Sign the panel off'],
        ['Mouse or finger', 'Click a row to choose it; click it again to do it'],
      ],
      note: 'A ply laid along the panel (0°) stiffens it lengthways, across it (90°) widthways, ±45° against twisting; the outer plies count most. Keep the stack symmetric, or a real panel warps as it cures. While you lay it up, the spectrum shows where its modes will be and its level with the loop off: the patch can take about 14 dB off that, and a mode on the shaker’s hum is loud until the patch damps it. Thicker is stiffer, but the patch moves it less: six plies is the sweet spot. The patch pushes back on what it feels, through a controller that is late: lead it, with phases past +90° towards 180°, and it damps the modes. Then find the gain, in 1.5 dB steps: more is quieter, until a mode loses its damping and squeals; with the wrong phase that comes sooner. Three stars: the target, and a gain margin of ' + this.p.bench.stars.gm3 + ' dB or more.',
    };
    return {
      title: 'Quiet the hull',
      rows: [
        ['← →', 'Move the accelerometer to the next panel; it measures where it sits'],
        ['↑ ↓', 'Choose a fix: stiffener, damping tile, take off, mounts, generator; or RUN UP'],
        ['Space', 'Fit the chosen fix to the panel under the accelerometer (mounts and generator: change them)'],
        ['Enter', 'Run the engine up through its speeds and record the cabin'],
        ['Mouse or finger', 'Click a panel to move the accelerometer; click a fix to fit it; click the plot or the trace to hold the engine at that speed'],
      ],
      note: 'The Campbell plot: frequency up, engine speed along. Each panel you have measured is a flat line at its mode; the engine’s and propeller’s orders are rays from the corner; the generator’s are flat lines. A mode crossing a ray inside the shaded speeds rings there (a circle: filled red where the cabin is too loud at that speed, amber where the panel is loud but the cabin is under the limit). A stiffener raises a mode, a tile damps it, soft mounts cut what the engine’s orders put into the hull above about 1.4 times their own frequency, but ring where the first order crosses them; the very soft ones carry the generator too, on a raft; and the generator gives the owner’s choice of 50 or 60 Hz power. Each fix adds weight. Three stars: the cabin under the target all the way through, with ' + this.p.hull.stars.kg3 + ' kg or less.',
    };
  }
  /**
   * The hint button (or I): three hints for each part of the level, from a reading of where it stands now to the answer.
   * Act one: what is loudest and why, then the mounts and generator the lightest fix uses, then the whole fix. The layup:
   * the open-loop guide and what this stack does, then a stack that works. The loop: the phase, then a phase and gain for
   * this stack (or word that it cannot get three stars). They cost nothing; the last one of each repeats, from the state now.
   */
  hint(): { title: string; text: string; cost?: string } | undefined {
    if (this.ended || this.signT >= 0) return undefined;
    if (this.act === 'turn') return { title: 'Between the acts', text: 'Nothing to fix here: this is the story between the two acts. Space, Enter or a click goes on to the bench.' };
    const key = this.act === 'hull' ? 'hull' : this.stage, steps = key === 'hull' ? this.hullHints() : key === 'layup' ? this.layupHints() : this.loopHints();
    const k = Math.min(this.hints[key] || 0, steps.length - 1); this.hints[key] = k + 1;
    return { ...steps[k](), cost: `Hint ${k + 1} of ${steps.length} for ${key === 'hull' ? 'the hull' : key === 'layup' ? 'the layup' : 'the loop'}. Hints are free; I again shows the next.` };
  }
  hullHints() {
    const sp = this.p.hull, m = this.hm, fx = m.fix, r = m.worst(), w = m.weight(), mt = sp.mounts[fx.mount];
    const srcName = (s: Source) => s.kind === 'gen' ? 'the generator' : s.kind === 'prop' ? 'the propeller’s blades' : s.order === 1 ? 'the engine’s once-a-turn shake' : 'the engine’s firing, three times a turn';
    // what is loudest at the loudest speed (words.ts, which the banner reads too): a panel driven by a source, the engine through its feet, or its airborne noise
    const lo = loudest(m), src = lo.src;
    let diag: string;
    if (lo.kind === 'air') diag = 'Most of what is left is the engine’s own noise through the bulkhead, which no fix here touches: you are close to as quiet as it gets.';
    else if (lo.kind === 'bed') diag = fx.mount === 0
      ? `Most of it is ${srcName(src!)} at ${Math.round(m.freq(src!, r.rpm))} Hz, coming straight through the engine’s feet into the hull. Bolted down, only a stiffer seat (stiffeners on the floors under the engine) and a lot of weight help: try MOUNTS.`
      : `Most of it is the engine rocking on its ${mt.name.toLowerCase()}, driven by ${srcName(src!)} near their own ${mt.f} Hz: softer mounts move that boom below the band, firmer ones shake less but isolate less.`;
    else {
      const i = lo.i, pn = sp.panels[i], q = m.panel(i), f = m.freq(src!, r.rpm), seen = this.measured.includes(i);
      diag = `Most of it is the <b>${pn.name.toLowerCase()}</b>${seen ? `, its mode at ${Math.round(q.f)} Hz,` : ' (not measured yet: move the accelerometer onto it)'} ringing with ${srcName(src!)} at ${Math.round(f)} Hz.`;
      if (src!.kind === 'gen') diag += ` That is the generator, so the engine’s speed does not move it: run the generator at the other speed, or put it on the raft with the engine (the very soft mounts).`;
      else if (src!.kind === 'engine' && fx.mount === 0) diag += ' It is the engine’s own shake, and bolted down the hull takes all of it: mounts would cut it.';
      else diag += ` A stiffener raises its mode, so the crossing moves up the speeds (past ${sp.range[1]} rpm it is out of the band); a tile damps the peak where it is.`;
    }
    const where = this.runs ? `The last run-up peaked at <b>${r.db.toFixed(1)} dB at ${Math.round(r.rpm)} rpm</b> (target ${sp.target}), with ${Math.round(w)} kg added.` : `Run it up first (Enter) to see the cabin across the speeds. As it stands it would peak at <b>${r.db.toFixed(1)} dB at ${Math.round(r.rpm)} rpm</b> (target ${sp.target}).`;
    const n = (x: number, one: string) => `${x} ${one}${x > 1 ? 's' : ''}`;
    const plan = () => (this.planH ||= m.plan());
    const list = (pl: HullFix) => pl.stiff.map((st, i) => [st ? n(st, 'stiffener') : '', pl.tile[i] ? n(pl.tile[i], 'tile') : ''].filter(Boolean).join(' and ')).map((t, i) => t && `${t} on the ${sp.panels[i].name.toLowerCase()}`).filter(Boolean);
    const passed = this.canGoOn(), first = passed && this.s1 === 3
      ? { title: 'Three stars on the hull', text: `It passes with ${Math.round(w)} kg, inside the ${sp.stars.kg3} kg for three stars: GO ON ▸ with Space.` }
      : passed ? { title: 'Lighter', text: `It passes with ${Math.round(w)} kg; three stars want ${sp.stars.kg3} kg or less. Take off what the cabin can do without (TAKE OFF), a fix at a time, and run it up after each; the next hints give a light fix.` }
      : { title: 'What is loudest', text: `${where} ${diag}` };
    return [
      () => first,
      () => { const pl = plan(), mo = sp.mounts[pl.mount]; return { title: 'Start under the engine', text: `The lightest fix found starts with <b>${mo.name}</b> and the generator at <b>${sp.gen[pl.gen]} rpm (${pl.gen ? 60 : 50} Hz)</b>. Change those first (MOUNTS and GENERATOR), run it up, and see which peaks are left. ${where}` }; },
      () => { const pl = plan(), mo = sp.mounts[pl.mount], l = list(pl), st = m.stars(pl); return { title: 'A fix that works', text: `${mo.name}, the generator at ${pl.gen ? 60 : 50} Hz${l.length ? ', and ' + l.join('; ') : ''}: <b>${Math.round(m.weight(pl))} kg</b>, ${st} star${st === 1 ? '' : 's'}. Fit it, then run it up. Lighter ones may exist.` }; },
    ];
  }
  layupHints() {
    const B = this.p.bench, pm = this.pm, pl = pm.plies, open = pm.level(pm.modes(pl, null)), plan = () => (this.planB ||= pm.plan());
    const sym = pl.every((a, i) => a === pl[pl.length - 1 - i]), onHum = pm.modes(pl, null).some((md) => Math.abs(md.f / B.hum - 1) < 0.08);
    const notes = [!sym ? 'It is not symmetric, so a real one would warp as it cures: mirror the top half in the bottom half.' : '', pl.length !== 6 ? `It has ${pl.length} plies: six is the sweet spot (thinner is floppy, thicker the patch moves it less).` : '', onHum ? 'A mode sits on the shaker’s hum (the amber tick): turn a ply to move it off.' : ''].filter(Boolean).join(' ');
    return [
      () => ({ title: 'The open-loop guide', text: `The spectrum’s title is this stack’s level with the loop off: now <b>${open.toFixed(1)} dB</b>. The patch takes about 14 dB off that, and the target is ${B.target}, so the lower it is the easier: green (66 dB or less) is a safe start, and a little over can still make it. ${notes || 'This stack is symmetric, six plies, and clear of the hum: turn plies and watch the number.'}` }),
      () => ({ title: 'Which way to turn them', text: 'A ply along the panel (0°) stiffens it lengthways, across (90°) widthways, ±45° against twisting, and the outer plies count most. Turn the outer plies first: they move the number most. Each change shows at once in the spectrum’s title.' }),
      () => { const pp = plan().plies; return { title: 'A stack that works', text: `<b>${pp.map((a) => (a > 0 ? '+' : '') + a + '°').join(' · ')}</b>, top to bottom (${pm.level(pm.modes(pp, null)).toFixed(1)} dB open loop). Then Enter cures it, and the loop’s hints take over.` }; },
    ];
  }
  loopHints() {
    const B = this.p.bench, pm = this.pm, lp = pm.loop, L = pm.level(), gm = pm.margin();
    const { best } = bestLoop(pm);   // the best the cured stack can do on the knobs' grid (words.ts): three stars if it can, then the widest margin
    const now = !lp.on ? 'The loop is off: choose LOOP and press Space to turn it on.' : L === Infinity ? 'It is squealing.' : `With the loop on it is at <b>${L.toFixed(1)} dB</b> (target ${B.target}), gain margin ${gm === Infinity ? 'unlimited' : gm.toFixed(1) + ' dB'} (three stars want ${B.stars.gm3}).`;
    return [
      () => ({ title: 'Lead the controller', text: `${now} The controller is late, so the patch’s push arrives turned round: set the phase past +90° towards 180° (−180° is the same), and the low modes gain damping. Then raise the gain a step at a time: each step is quieter, until a mode squeals.` }),
      () => best && best.st === 3
        ? { title: 'This panel can do it', text: `Try phase <b>${best.phase > 0 ? '+' : ''}${best.phase}°</b> and gain <b>+${(best.j * GAIN_DB).toFixed(1)} dB</b>: ${best.L.toFixed(1)} dB with a margin of ${best.gm === Infinity ? 'any gain' : best.gm.toFixed(1) + ' dB'}. Other settings work too. ${now}` }
        : { title: 'This stack falls short', text: `No phase and gain give this stack three stars${best ? `: the best is ${best.st} star${best.st === 1 ? '' : 's'}, at ${best.phase}° and +${(best.j * GAIN_DB).toFixed(1)} dB` : ', or even reach the target'}. RE-LAY THE PANEL and try <b>${(this.planB ||= pm.plan()).plies.map((a) => (a > 0 ? '+' : '') + a + '°').join(' · ')}</b>.` },
    ];
  }
  init(d: { def: LevelDef }) {
    this.def = d.def; this.p = d.def.params as ResonanceParams; this.hints = {}; this.planH = undefined; this.planB = undefined;
    Object.assign(this, { act: 'hull', t: 0, ended: false, said: new Set(), call: '', callT: -9, callBad: false, bg: [], tx: {}, labels: [], li: 0,
      sensor: 3, movedOnce: false, measured: [], dwell: 0, tool: 0, rpm: d.def.params.hull.range[0], sweep: -1, trace: [], last: [], runs: 0, result: undefined, s1: 0, held2: 0, turnT: 0,
      stage: 'layup', row: 0, cured: null, squealT: -1, tripped: 0, s2: 0, signT: -1, cureT: -1, queue: [], botT: 0, x3: undefined, hf: undefined,
      eggFound: false, eggSel: false, passed: '', modeY: [], dtNow: 0, engImg: undefined, pools: [], glow: undefined,
      cl: undefined, adv: undefined, lighter: undefined, sadv: undefined, ladv: undefined, note: '', did: undefined, didRow: -1, cs: [], flash: {}, fixLine: '', nextLine: '', diagLine: '', passLine: '',
      jobDue: !AUTO, stamp: ['', WHITE], stampT: -9, ranFix: '', everOn: false });
    this.coach = new Coach<ResonanceScene>(HULL_STEPS); this.coach.on = !(AUTO || save.done[d.def.id]);   // the coach: on for a first play, off for the bot and a replay
  }
  create() {
    cam(this); stopLoops(); this.cameras.main.setBackgroundColor('#0b0d12');
    this.hm = new HullModel(this.p.hull); this.pm = new PanelModel(this.p.bench);
    this.sensor = Math.min(this.sensor, this.p.hull.panels.length - 1); this.sxNow = this.sensor;
    if (xgOn() && can3d()) try { this.x3 = new Hull3D(this); } catch (e) { console.error(e); this.x3 = undefined; }
    const hd = !this.x3 && hifiOn(), res = hd || this.x3 ? D : 2;
    if (!this.x3) {
      for (const [key, fn] of [['hull_shed', (c: any) => shedBg(c, this.p.hull, hd)], ['hull_turn', (c: any) => turnBg(c)], ['hull_bench', (c: any) => benchBg(c, hd)]] as const) {
        const k = key + res; if (!this.textures.exists(k)) texAt(this, k, W, H, res, fn);
        this.bg.push(this.add.image(0, 0, k).setOrigin(0).setScale(1 / res).setVisible(key === 'hull_shed'));
      }
      // the main engine and its gearbox on a layer of their own, so they shake on their bearers (or their mounts)
      const ek = 'hull_engine' + res; if (!this.textures.exists(ek)) texAt(this, ek, ENGINE_BOX.w, ENGINE_BOX.h, res, (c) => { c.translate(-ENGINE_BOX.x, -ENGINE_BOX.y); engineArt(c); });
      this.engImg = this.add.image(ENGINE_BOX.x, ENGINE_BOX.y, ek).setOrigin(0).setScale(1 / res).setDepth(1);
      if (hd) {   // HD: the lamps' pools of light added over the hull, and the hull's and cradles' shadow multiplied under it
        for (const [key, fn, mode] of [['hull_shade', shadeArt, Phaser.BlendModes.MULTIPLY], ['hull_pools', poolsArt, Phaser.BlendModes.ADD]] as const) {
          if (!this.textures.exists(key)) texAt(this, key, W, H, 2, (c) => fn(c));
          this.pools.push(this.add.image(0, 0, key).setOrigin(0).setScale(1 / 2).setDepth(key === 'hull_shade' ? 0.5 : 2).setBlendMode(mode));
        }
        this.glow = this.add.graphics().setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
      }
    } else {
      // XG: the 3D picture is the shed and the bench; the turn is still a drawing, laid over it
      const k = 'hull_turn' + res; if (!this.textures.exists(k)) texAt(this, k, W, H, res, (c) => turnBg(c));
      this.bg = [this.add.image(0, 0, k).setOrigin(0).setScale(1 / res).setVisible(false)];
    }
    if (!this.textures.exists('hull_peter')) texAt(this, 'hull_peter', 24, 34, D, (c) => drawPeter(c, 0.1, '', 0.4));
    if (!this.textures.exists('hull_peter_big')) texAt(this, 'hull_peter_big', 24, 34, D * 3, (c) => drawPeterBack(c));   // the turn's, at the corridor's scale: from behind, at the noticeboard
    this.world = this.add.graphics().setDepth(10);
    this.peter = this.add.image(0, 0, 'hull_peter').setOrigin(0.5, 1).setDepth(11).setScale(19 / 34 / D * D / D);
    this.peter.setDisplaySize(13.4, 19);
    this.buildHud();
    if (!this.x3) {
      this.hf = hifi(this, LOOKS.hull);
      this.hf?.tag({ shed: this.bg[0], world: this.world });
      this.hf?.ready({ hud: this.hudList() });
    } else this.x3.ready();
    this.ptr = new PointerTool(this);
    this.snd = new Resonators(this.p.hull.sources.length, this.p.hull.panels.length + 1, 0.55);   // the panels, and the engine on its mounts
    // no music in the acts: the level is played by ear
    this.events.once('shutdown', () => { this.snd?.stop(); this.snd2?.stop(); });
    const plate = who(this, this.def, 4, 20.5); if (this.hf) this.hf.hud(...plate);   // under the step line, and under two lines of the banner beside it
    this.refresh();
    if (AUTO) { this.say('Surveying the hull', 4); this.planHull(); }
    (window as any).__hull = this;
  }

  // ------------------------------------------------------------------ the HUD
  buildHud() {
    const f = (x: number, y: number, s: string, col = WHITE, size = 3.1, wt = '700') => T(this, x, y, s, col, size, wt).setDepth(52);
    this.hud = this.add.graphics().setDepth(50);
    const t = this.tx;
    t.call = f(203, 4.5, '', AMBER, 4.2, '600').setOrigin(0.5, 0).setStroke('#000000', 1.3).setWordWrapWidth(186).setAlign('center').setDepth(54);   // clear of the step line and the name plate at the top left, and of the round buttons at the top right; over the coach's dimming
    for (let i = 0; i < 150; i++) this.labels.push(f(0, 0, '', WHITE, 3.1).setPadding(0, 0, 0, 0.8));   // every small word on the screen is one of these, taken afresh each frame (lab); the padding keeps the tails of g, p, q and y, which this small a font's measured height cuts off
    t.big = f(104, 46.5, '', WHITE, 8, '700').setOrigin(0.5).setStroke('#000000', 2).setDepth(54);
    t.cap = f(160, 150, '', WHITE, 5, '600').setOrigin(0.5).setStroke('#000000', 1.6).setWordWrapWidth(280).setAlign('center');
    t.name = f(0, 0, '', WHITE, 3.2).setOrigin(0.5, 1).setStroke('#000000', 1);
    t.tip = f(0, 0, '', '#c9d4e6', 3.1, '600').setWordWrapWidth(90).setLineSpacing(0);
    t.next = f(0, 0, 'NEXT', '#10151d', 3.1).setDepth(54);
    this.dim = this.add.graphics().setDepth(53);   // over the HUD's words: the coach's dimming, its outline and its NEXT tab
    this.pen = { g: this.hud, lab: (x, y, s, col, ox, oy) => this.lab(x, y, s, col, ox, oy) };
  }
  hudList() { return [this.hud, this.dim, ...Object.values(this.tx), ...this.labels]; }
  say(s: string, hold = 4, bad = false) { this.call = s; this.callT = this.t + hold; this.callBad = bad; }
  once(key: string, s: string, hold = 4.5, sound?: () => void) { if (this.said.has(key)) return; this.said.add(key); this.say(s, hold); sound?.(); }
  /** A label from the pool, for this frame (its colour is set only when it changes: a text is drawn again each time it is). */
  lab(x: number, y: number, s: string, col = WHITE, ox = 0, oy = 0): Txt | undefined { const l = this.labels[this.li++]; if (!l) return undefined; if (l.text !== s) l.setText(s); if (l.style.color !== col) l.setColor(col); l.setOrigin(ox, oy).setPosition(x, y).setVisible(true); return l; }
  /** With the coach on, its line answers a key at once. */
  touch() { if (this.coach.on) this.callT = -9; }
  /** After a change: what it did (the banner leads with it; with the coach off it is the banner for a while), the lines of the checklist it turned (they flash), and the advice from the new state. */
  changed(ch: Change) { this.note = ch.text; for (const f of ch.flips) this.flash[f.key] = { t: this.t, ok: f.ok, star: f.star }; this.refresh(); if (this.coach.on) this.callT = -9; else this.say(ch.says ? ch.text : this.next(ch.text), 6); }
  /** With the coach off, a result or a change is followed by what to try next, by row name (the coach's own advice, without its counts). */
  next(s: string) { return this.nextLine ? `${s} ${this.nextLine}` : s; }
  /** The first time a squeal is named with the coach off: what one is. */
  squealWord() { if (this.said.has('sq-word')) return ''; this.said.add('sq-word'); return ' (The patch fed the panel’s shaking back into it.)'; }
  /** The checklist, the standing sentences and the coach's advice, from the state as it is now (worked out when the state changes, not each frame). */
  refresh() {
    const on = this.coach.on;
    if (this.act === 'hull') {
      const m = this.hm, st = hullLook(m); this.cs = hullChecks(m, st); this.diagLine = hullDiag(m); this.fixLine = `${this.diagLine} ${hullFix(m)}`;
      this.lighter = st.ok && st.stars < 3 ? lighterHull(m) : undefined;
      this.adv = !on ? undefined : st.ok ? (this.lead3() && this.lighter ? this.lighter : { tool: 5, panel: -1, n: 1, why: '' }) : adviseHull(m, this.did);
      this.nextLine = on || AUTO ? '' : st.ok ? 'Next: RUN UP (Enter) to prove it.' : hullNext(m, adviseHull(m), this.sensor, this.did);
    } else if (this.act === 'bench') {
      const pm = this.pm;
      if (this.stage === 'layup') { this.cs = stackChecks(pm); this.sadv = on ? adviseStack(pm) : undefined; this.nextLine = on || AUTO ? '' : stackNext(adviseStack(pm), this.didRow); this.fixLine = this.nextLine && adviseStack(pm)?.kind !== 'cure' ? `${stackFix(pm, true)}. ${this.nextLine.replace(/\.$/, '')}` : stackFix(pm); }
      else { this.cs = loopChecks(pm); this.fixLine = loopFix(pm); this.passLine = pm.level() <= this.p.bench.target ? loopPass(pm) : ''; this.ladv = on ? adviseLoop(pm) : undefined; this.nextLine = on || AUTO ? '' : loopNext(adviseLoop(pm), this.didRow, this.p.bench.target); }
    }
  }
  /** A run-up has passed with fewer than three stars: the coach then leads the way to three. */
  lead3() { return this.s1 > 0 && this.s1 < 3 && this.passed !== ''; }
  /** The cure's second or so, between the layup and the patch: nothing to press. */
  curing() { return this.act === 'bench' && this.stage === 'loop' && this.cureT >= 0 && this.cureT < 0.9; }
  /** The stack's box now: it grows with the plies, and while laying up it holds the line that says what the chosen row does. */
  stackBox() { const lay = this.stage === 'layup'; return stackBox(this.pm.plies.length + (lay ? 2 : 1), lay); }
  /** Is the checklist what the last run-up measured (nothing has changed since), and not a prediction? */
  measuredNow() { return this.sweep < 0 && this.ranFix !== '' && this.ranFix === JSON.stringify(this.hm.fix); }

  // ------------------------------------------------------------------ the loop
  update(_t: number, dms: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, dms / 1000); this.t += dt; this.dtNow = dt;
    const ix = (just('right') ? 1 : 0) - (just('left') ? 1 : 0), iy = (just('down') ? 1 : 0) - (just('up') ? 1 : 0), ptr = this.ptr!;
    ptr.keys(ix, iy); const tp = ptr.tap(), tap = !AUTO && tp, a = !AUTO && just('a'), b = !AUTO && just('b');
    if (!AUTO && (ix || iy || tap || a || b)) { this.coach.poke(); if (this.coach.on) this.callT = Math.min(this.callT, this.t); }   // a key: the coach's line answers it at once
    if (AUTO) this.bot(dt);
    if (this.act === 'hull') this.stepHull(dt, AUTO ? 0 : ix, AUTO ? 0 : iy, a, b, tap);
    else if (this.act === 'turn') this.stepTurn(dt, a || b || tap);
    else this.stepBench(dt, AUTO ? 0 : ix, AUTO ? 0 : iy, a, b, tap);
    this.draw();
    // the job card of the part in hand, once its screen has been drawn behind it
    if (this.jobDue && !this.ended && this.act !== 'turn' && !overlayOpen()) { this.jobDue = false; showJob(this, jobCard(this.part(), this.p.hull, this.p.bench)); }
  }

  // ------------------------------------------------------------------ act one: the hull
  /** Move the accelerometer by one panel, or to panel i. */
  moveSensor(d: number, to?: number) {
    const n = this.p.hull.panels.length, i = to ?? (this.sensor + d + n) % n;
    if (i === this.sensor) return; this.sensor = i; if (!AUTO) this.movedOnce = true; this.dwell = 0; snd.move(); this.note = ''; this.did = undefined; this.touch();
  }
  /** Fit the chosen fix (or change mounts, generator; run up; or go on, once a run-up has passed). */
  useTool(k = this.tool) {
    const sp = this.p.hull, fx = this.hm.fix, i = this.sensor, pn = sp.panels[i];
    if (k === 6) { if (this.canGoOn()) this.toTurn(); else snd.deny(); return; }
    if (this.sweep >= 0 && k !== 5) return void snd.deny();
    const next = copyFix(fx);
    if (k === 0 || k === 1) {
      const key = k === 0 ? 'stiff' : 'tile';
      if (next[key][i] >= pn.max) { snd.deny(); return void this.say(`No room for another ${k === 0 ? 'stiffener' : 'tile'} on panel ${i + 1}, the ${pn.name.toLowerCase()}`, 3, true); }
      next[key][i]++;
    } else if (k === 2) {
      if (next.tile[i] > 0) next.tile[i]--; else if (next.stiff[i] > 0) next.stiff[i]--; else { snd.deny(); return void this.say(`Nothing fitted on panel ${i + 1}, the ${pn.name.toLowerCase()}`, 3, true); }
    } else if (k === 3) next.mount = (fx.mount + 1) % sp.mounts.length;
    else if (k === 4) next.gen = 1 - fx.gen;
    else return void this.runUp();
    const w = this.hm.weight(next);
    if (w > sp.budget + 1e-9) { snd.deny(); return void this.say(`Over the owner’s budget: that would make ${Math.round(w)} of ${sp.budget} kg`, 3.5, true); }
    this.hm.fix = next; snd.select();
    this.did = { tool: k, panel: k <= 2 ? i : -1 }; this.changed(hullChange(this.hm, fx, k, i));   // what it did, in the banner; the checklist is a prediction until the next run-up
  }
  /** A run-up has passed and nothing has changed since: the player may go on. */
  canGoOn() { return this.sweep < 0 && this.passed !== '' && this.passed === JSON.stringify(this.hm.fix); }
  /** How many tool rows show: GO ON only once it can be used. */
  nTools() { return this.canGoOn() ? TOOL_NAMES.length : TOOL_NAMES.length - 1; }
  runUp() {
    if (this.sweep >= 0) return;
    this.sweep = 0; this.trace = []; this.result = undefined; snd.select(); this.runs++; this.note = ''; this.did = undefined; this.callT = -9;
  }
  stepHull(dt: number, ix: number, iy: number, a: boolean, b: boolean, tap: boolean) {
    const sp = this.p.hull, ptr = this.ptr!, [lo, hi] = sp.range;
    if (ix) this.moveSensor(ix);
    if (iy) { const n = this.nTools(); this.tool = (Math.min(this.tool, n - 1) + iy + n) % n; snd.move(); }
    if (this.tool >= this.nTools()) this.tool = 5;
    if (a) this.useTool();
    if (b) this.runUp();
    if (tap) this.click(ptr.x, ptr.y);
    else if (ptr.down && this.sweep < 0) this.drag(ptr.x, ptr.y);
    // the sensor settles, then the panel's mode is known
    this.sxNow += (this.sensor - this.sxNow) * Math.min(1, dt * 8);
    this.dwell += dt;
    if (this.dwell > 1.1 && !this.measured.includes(this.sensor)) { this.measured.push(this.sensor); snd.tick(); }
    // the run-up
    if (this.sweep >= 0) {
      this.sweep += dt; const k = clamp(this.sweep / SWEEP, 0, 1); this.rpm = lo + (hi - lo) * k;
      const bin = Math.round(k * 110); while (this.trace.length <= bin) this.trace.push(this.hm.level(lo + (hi - lo) * (this.trace.length / 110)));
      if (k >= 1) this.endRun();
    } else if (this.held2 > 0) { this.held2 -= dt; }
    this.soundHull();
  }
  endRun() {
    const sp = this.p.hull; this.sweep = -1; this.last = this.trace.slice(); this.ranFix = JSON.stringify(this.hm.fix);
    const r = (this.result = this.hm.worst()), w = this.hm.weight();
    this.rpm = r.rpm;   // the engine is held where it was loudest, so the spectrum shows what rings there
    this.did = undefined; this.stampT = this.t + 3.2;
    if (r.db <= sp.target + 1e-9 && w <= sp.budget) {
      // it never moves on by itself (only the bot does): GO ON, or lighten it and run up again; the banner says which key (hullGuide's hullPass)
      this.s1 = this.hm.stars(); this.passed = this.ranFix; this.tool = 6; snd.power(); this.stamp = ['QUIET ENOUGH', GREEN]; this.note = '';
      if (AUTO) this.time.delayedCall(600, () => this.toTurn());
    } else {
      snd.dud(); this.passed = ''; this.stamp = ['TOO LOUD', RED];
      const first = !this.said.has('fail1'); this.said.add('fail1');   // the coach says the first miss itself, with the chart (its step `chart`)
      this.note = this.coach.on && first ? '' : `Too loud: ${dB(r.db, sp.target)} dB at ${Math.round(r.rpm)} rpm (the limit is ${sp.target}), ${loudWhere(loudest(this.hm))}.`;
      if (!this.coach.on) this.say(this.next(this.note), 7, true);
      // the engine's own orders reach the hull through its feet: after a second failed run-up bolted down, the cursor goes to MOUNTS
      if (this.runs >= 2 && this.hm.fix.mount === 0 && !this.said.has('mounts')) { this.said.add('mounts'); this.tool = 3; }
    }
    this.refresh(); this.touch();
  }
  click(x: number, y: number) {
    const sp = this.p.hull;
    // a panel in the cut-away
    for (let i = 0; i < sp.panels.length; i++) { const [px, py, pw, ph] = this.prect(i); if (x >= px - 2 && x <= px + pw + 2 && y >= py - 2 && y <= py + ph + 2) return void this.moveSensor(0, i); }
    // a fix (GO ON among them, once a run-up has passed)
    const k = toolAt(x, y, this.nTools()); if (k >= 0) { this.tool = k; return void this.useTool(k); }
    this.drag(x, y);
  }
  /** Hold the engine at the speed under the pointer, on the plot or the trace (they share the speed axis). */
  drag(x: number, y: number) {
    const sp = this.p.hull, [cx, cy, cw, ch] = BOX.camp, [, ty, , th] = BOX.trace;
    if (x >= cx && x <= cx + cw && ((y >= cy && y <= cy + ch) || (y >= ty && y <= ty + th))) { this.rpm = clamp(this.campX2rpm(x), sp.range[0], sp.range[1]); this.held2 = 2.5; }   // and for a moment the fixes' line says what a held speed shows
  }
  /** A panel's box on the screen (from its place in the cut-away, in metres). */
  prect(i: number): [number, number, number, number] { const [X, Y, w, h] = this.p.hull.panels[i].at; return [sx(X), sy(Y + h), w * CUT.k, h * CUT.k]; }
  campX2rpm(x: number) { const [cx, , cw] = BOX.camp; return ((x - cx - 8) / (cw - 11)) * 2000; }
  soundHull() {
    const s = this.snd!, sp = this.p.hull, m = this.hm, on = this.act === 'hull' ? 1 : 0, K = 0.05, n = sp.panels.length;
    sp.sources.forEach((src, k) => s.tone(k, m.freq(src, this.rpm)));
    sp.panels.forEach((pn, i) => {
      const q = m.panel(i); s.mode(i, q.f, q.zeta, on * pn.cab * q.amp * 2 * q.zeta);   // band-pass × Q × 2ζ: the mode's mobility (see sound.ts)
      sp.sources.forEach((src, k) => s.drive(k, i, K * m.force(src, this.rpm) * pn.c[src.kind] * (src.kind === 'engine' || (src.kind === 'gen' && sp.mounts[m.fix.mount].raft) ? transmitOf(m, src, this.rpm) : 1) / (2 * q.zeta)));
      s.noiseTo(i, 0.004 * on);
    });
    // the engine rocking on its mounts: a resonator at the mounts' own frequency, driven by the first order (the bed path)
    const mt = sp.mounts[m.fix.mount], e1 = sp.sources.findIndex((q) => q.kind === 'engine' && q.order === 1);
    if (mt.f > 0 && e1 >= 0) { s.mode(n, mt.f, mt.zeta, on * 0.5 * 2 * mt.zeta); s.drive(e1, n, K * m.force(sp.sources[e1], this.rpm) * m.bedNow() / (2 * mt.zeta)); }
    else { s.mode(n, 20, 0.1, 0); if (e1 >= 0) s.drive(e1, n, 0); }
    s.engine((3 * this.rpm) / 60, 0.06 * on * (0.4 + 0.6 * (this.rpm / sp.rpm[1])));
  }

  // ------------------------------------------------------------------ the turn
  toTurn() {
    if (this.act !== 'hull') return;
    this.act = 'turn'; this.turnT = 0; this.snd?.level(0); snd.select();
    // the first caption is still New Plymouth, so the shed stays for a moment; then the corridor at Industrial Research
  }
  stepTurn(dt: number, skip: boolean) {
    const was = this.turnT; this.turnT += dt;
    if (was < 3.4 && this.turnT >= 3.4) {
      const tb = this.x3 ? this.bg[0] : this.bg[1]; tb.setVisible(true).setAlpha(0).setDepth(30);
      this.tweens.add({ targets: tb, alpha: 1, duration: 600, onComplete: () => { if (this.act !== 'turn') return; if (!this.x3) { this.bg[0].setVisible(false); this.engImg?.setVisible(false); this.pools.forEach((p) => p.setVisible(false)); } this.x3?.dim(1); } });
    }
    if ((skip && this.turnT > 1.2) || this.turnT > 11) this.toBench();
  }
  toBench() {
    if (this.act !== 'turn') return;
    this.act = 'bench'; this.stage = 'layup'; this.row = 0; this.snd?.stop(); this.snd = undefined;
    const tb = this.x3 ? this.bg[0] : this.bg[1];
    if (tb.visible) this.tweens.add({ targets: tb, alpha: 0, duration: 500, onComplete: () => tb.setVisible(false) });
    if (!this.x3) { this.bg[0].setVisible(false); this.engImg?.setVisible(false); this.pools.forEach((p) => p.setVisible(false)); this.glow?.clear(); this.bg[2].setVisible(true); }
    this.x3?.dim(0);
    this.snd2 = new Resonators(1, 9, 0.5);
    if (this.hf) this.hf.tag({ bench: this.bg[2] });
    this.note = ''; this.did = undefined; this.didRow = -1; this.refresh(); this.callT = -9;
    if (AUTO) { this.say('Laying up the panel', 3); this.planBench(); } else this.jobDue = true;   // part two's job card says where this is and what to do
  }

  // ------------------------------------------------------------------ act two: the bench
  rows(): string[] { return this.stage === 'layup' ? [...this.pm.plies.map((_, i) => 'ply' + i), 'add', 'cure'] : ['gain', 'phase', 'loop', 'relay', 'sign']; }
  stepBench(dt: number, ix: number, iy: number, a: boolean, b: boolean, tap: boolean) {
    const pm = this.pm, rows = this.rows();
    if (this.cureT >= 0) { const was = this.cureT; this.cureT += dt;
      // out of the oven: with the coach off, what the tap found; and, the first time, part three's job card
      if (was < 0.9 && this.cureT >= 0.9 && this.stage === 'loop') { if (!this.coach.on && this.note) this.say(this.next(this.note), 6); if (!AUTO && !this.said.has('job3')) { this.said.add('job3'); this.jobDue = true; } } }
    // the rocket casing on the back bench (the egg): → from the last row looks over at it, Space there finds it
    if (this.eggSel) { if (a) this.findEgg(); if (ix < 0 || iy || b) { this.eggSel = false; snd.move(); } ix = 0; iy = 0; a = false; b = false; }
    else if (ix > 0 && this.row === rows.length - 1) { this.eggSel = true; snd.move(); ix = 0; }
    if (iy) { this.row = (this.row + iy + rows.length) % rows.length; snd.move(); }
    if (ix) this.adjust(ix);
    if (a) this.press();
    if (b) { if (this.stage === 'layup') this.cure(); else this.signOff(); }
    if (tap) { const c = this.casingAt(), px = this.ptr!.x, py = this.ptr!.y; if (Math.hypot(px - c.x, py - c.y) < c.r) this.findEgg();
      else { const i = this.rowAt(px, py); if (i >= 0) { this.eggSel = false; if (i === this.row) this.press(); else { this.row = i; snd.move(); } } } }
    this.row = clamp(this.row, 0, this.rows().length - 1);
    // a squeal grows until the amplifier trips
    const sq = this.stage === 'loop' ? pm.squeal() : undefined;
    if (sq) { if (this.squealT < 0) { this.squealT = 0; snd.alarm(); } this.squealT += dt;
      if (this.squealT > 1.4) { pm.loop.on = false; this.squealT = -1; this.tripped++; snd.powerdown(); this.didRow = -1;
        this.note = `The amplifier tripped (cut out): the ${Math.round(sq.f)} Hz mode squealed.`; this.refresh();
        if (this.coach.on) this.callT = -9; else { const a = adviseLoop(pm), fix = a?.row === 1 ? 'bring the PHASE round (← → on PHASE)' : 'lower the GAIN (← on GAIN)'; this.say(`${this.note}${this.squealWord()} Next: ${fix}, then LOOP back on (Space).`, 8, true); } } }
    else this.squealT = -1;
    if (this.signT >= 0) { this.signT += dt; if (this.signT > (AUTO ? 0.8 : 2.2)) this.end(); }
    this.soundBench(sq?.f);
  }
  adjust(d: number) {
    const pm = this.pm, B = this.p.bench, r = this.rows()[this.row];
    if (this.stage === 'layup') {
      if (!r.startsWith('ply')) return;
      const i = +r.slice(3), k = ANGLES.indexOf(pm.plies[i]), was = pm.plies.slice(); pm.plies[i] = ANGLES[(k + d + 4) % 4]; snd.move();
      this.didRow = this.row; this.changed(stackChange(pm, was, i));
    } else if (r === 'gain' || r === 'phase') {
      const was = { ...pm.loop };
      if (r === 'gain') pm.loop.gain = gainAt(B.gainMax, clamp(gainStep(B.gainMax, pm.loop.gain) + d, 0, GAIN_STEPS));   // the knob turns in 1.5 dB steps
      else pm.loop.phase = ((pm.loop.phase + d * 15 + 540) % 360) - 180;
      snd.tick(); this.didRow = this.row; this.changed(loopChange(pm, was, r === 'gain' ? 0 : 1));
    }
  }
  press() {
    const pm = this.pm, B = this.p.bench, r = this.rows()[this.row];
    if (this.stage === 'layup') {
      const was = pm.plies.slice();
      if (r === 'add') { if (pm.plies.length >= B.plies[1]) { snd.deny(); return void this.say(`${B.plies[1]} plies is as thick as this panel goes`, 3, true); } pm.plies.push(0); snd.select(); this.didRow = -1; this.changed(stackChange(pm, was, 'add')); }
      else if (r === 'cure') this.cure();
      else { if (pm.plies.length <= B.plies[0]) { snd.deny(); return void this.say(`It needs at least ${B.plies[0]} plies`, 3, true); } pm.plies.splice(+r.slice(3), 1); snd.select(); this.row = Math.min(this.row, pm.plies.length - 1); this.didRow = -1; this.changed(stackChange(pm, was, 'off')); }
    } else if (r === 'gain' || r === 'phase') this.adjust(1);
    else if (r === 'loop') { const was = { ...pm.loop }; pm.loop.on = !pm.loop.on; if (pm.loop.on) this.everOn = true; snd.select(); this.didRow = this.row; this.changed(loopChange(pm, was, 2)); }
    else if (r === 'relay') { this.stage = 'layup'; this.row = pm.plies.length + 1; pm.loop.on = false; snd.select(); this.note = ''; this.didRow = -1; this.refresh(); this.callT = -9; }
    else if (r === 'sign') this.signOff();
  }
  cure() {
    if (this.stage !== 'layup') return;
    this.cured = this.pm.plies.slice(); this.stage = 'loop'; this.row = 0; this.cureT = 0; this.eggSel = false; snd.pickup();   // bagged, into the oven, out (0.8 s)
    const ms = this.pm.modes(this.pm.plies, null).slice(0, 3).map((m) => Math.round(m.f));
    // what the tap found leads the patch's first line (and is the banner for a while with the coach off)
    this.note = `Cured and tapped: it rings at ${ms.slice(0, -1).join(', ')} and ${ms[ms.length - 1]} Hz, and higher.`; this.didRow = -1; this.refresh(); this.callT = -9;
  }
  signOff() {
    const pm = this.pm, B = this.p.bench, L = pm.level(), gm = pm.margin();
    if (this.signT >= 0) return;
    if (this.stage !== 'loop') return void this.say('Cure and test it first (Enter)', 3, true);
    if (!(L <= B.target)) { snd.deny(); return void this.say(this.next(L === Infinity ? 'It is squealing: it cannot be signed off.' : `Too loud to sign off: ${dB(L, B.target)} dB, and it wants ${B.target}.`), 6, true); }
    this.s2 = pm.stars(); this.signT = 0; snd.power();
    this.say(`Signed off: ${dB(L, B.target)} dB, ${pm.plies.length} plies, ${gm === Infinity ? 'no squeal within reach' : gm.toFixed(1) + ' dB of gain to spare'}: ${this.s2} star${this.s2 === 1 ? '' : 's'} for the panel`, 6);
  }
  /** The row under a point (the rows' rectangles are hullGuide's). */
  rowAt(x: number, y: number) { return this.stage === 'layup' ? stackAt(x, y, this.rows().length) : loopAt(x, y); }
  /** The rocket casing on the back bench, on the screen: the 2D bench's, or where the 3D bench puts it. */
  casingAt() { return this.x3?.casing() ?? CASING; }
  findEgg() {
    if (this.eggFound) return; this.eggFound = true; this.eggSel = false; snd.pickup();
    this.say('A rocket casing on the back bench: he kept building rockets in his own time, through all his years at Industrial Research (NZ Herald, 2016)', 7);
  }
  soundBench(squeal?: number) {
    const s = this.snd2; if (!s) return; const pm = this.pm, B = this.p.bench;
    const ms = this.stage === 'loop' ? pm.modes() : pm.modes(pm.plies, null), on = this.stage === 'loop' ? 1 : 0.35;
    s.tone(0, B.hum);
    ms.forEach((m, i) => { const z = Math.max(m.zeta, 0.004); s.mode(i, m.f, z, on * Math.abs(m.w) * 0.0009 * 2 * z); s.drive(0, i, B.humAmp * 0.08 / (2 * z)); s.noiseTo(i, 0.05 / (2 * z)); });
    s.squeal(squeal || 300, squeal ? 0.05 + 0.25 * clamp(this.squealT / 1.2, 0, 1) : 0, squeal ? clamp(this.squealT / 1.4, 0, 1) : 0);
  }
  end() {
    if (this.ended) return; this.ended = true; this.snd?.stop(); this.snd2?.stop(); music.stop(0.5);
    const sp = this.p.hull, B = this.p.bench, w = this.hm.weight(), stars = Math.min(this.s1, this.s2), egg = this.eggFound;
    const title = stars === 3 ? 'Quiet as a library' : stars === 2 ? 'Quiet enough' : 'Signed off';
    const text = `The cabin under ${sp.target} dB with ${Math.round(w)} kg added (${this.s1} star${this.s1 === 1 ? '' : 's'}); the panel at ${this.pm.level().toFixed(1)} dB with ${this.pm.plies.length} plies and a gain margin of ${this.pm.margin() === Infinity ? 'any gain' : this.pm.margin().toFixed(1) + ' dB'} (${this.s2} star${this.s2 === 1 ? '' : 's'}).${stars < 3 ? ` Three stars want ${sp.stars.kg3} kg or less on the hull, and on the bench a margin of ${B.stars.gm3} dB.` : ''}`;
    finish(this, this.def, { success: true, stars, egg, title, text });
  }

  // ------------------------------------------------------------------ the bot: the same calls as the keys
  planHull() {
    const plan = this.hm.plan(), sp = this.p.hull, q = this.queue, wait = (s: number) => { let t = 0; q.push(() => (t += 1 / 60) >= s); };
    q.push(() => { this.runUp(); }); q.push(() => this.sweep < 0);
    for (let i = 0; i < sp.panels.length; i++) { q.push(() => this.moveSensor(0, i)); q.push(() => this.measured.includes(i)); }
    const toTool = (k: number) => q.push(() => { this.tool = k; });
    if (plan.mount !== 0) { toTool(3); for (let k = 0; k < plan.mount; k++) { q.push(() => this.useTool(3)); wait(0.3); } }
    if (plan.gen !== 0) { toTool(4); q.push(() => this.useTool(4)); wait(0.3); }
    plan.stiff.forEach((n, i) => { if (!n && !plan.tile[i]) return; q.push(() => this.moveSensor(0, i)); wait(0.4); toTool(0); for (let k = 0; k < n; k++) { q.push(() => this.useTool(0)); wait(0.3); } toTool(1); for (let k = 0; k < plan.tile[i]; k++) { q.push(() => this.useTool(1)); wait(0.3); } });
    toTool(5); q.push(() => { this.runUp(); });
  }
  planBench() {
    const plan = this.pm.plan(), q = this.queue, pm = this.pm, wait = (s: number) => { let t = 0; q.push(() => (t += 1 / 60) >= s); };
    wait(1);
    q.push(() => { // lay up: change the stack ply by ply to the plan, through the same rows the keys choose
      if (pm.plies.length < plan.plies.length) { this.row = pm.plies.length; this.press(); return false; }
      if (pm.plies.length > plan.plies.length) { this.row = pm.plies.length - 1; this.press(); return false; }
      const i = pm.plies.findIndex((a, k) => a !== plan.plies[k]); if (i < 0) return true;
      this.row = i; this.adjust(1); return false;
    });
    wait(0.5); q.push(() => { this.cure(); }); wait(1.5);
    q.push(() => { this.row = 1; const d = ((((plan.loop.phase - pm.loop.phase) % 360) + 540) % 360) - 180; if (Math.abs(d) < 1) return true; this.adjust(d > 0 ? 1 : -1); return false; });
    q.push(() => { this.row = 2; if (!pm.loop.on) this.press(); });
    q.push(() => { this.row = 0; const B = this.p.bench, j = gainStep(B.gainMax, pm.loop.gain), k = gainStep(B.gainMax, plan.loop.gain); if (j === k) return true; this.adjust(j < k ? 1 : -1); return false; });
    wait(0.5); q.push(() => { this.row = 4; }); q.push(() => { this.eggSel = true; }); wait(0.6); q.push(() => this.findEgg()); wait(0.6);   // over to the back bench: the casing
    q.push(() => { this.row = 4; this.signOff(); });
  }
  bot(dt: number) {
    this.botT += dt; if (this.botT < 0.12 || !this.queue.length) return; this.botT = 0;
    if (this.act === 'turn') return;
    const r = this.queue[0](); if (r === undefined || r === true) this.queue.shift();
  }

  // ------------------------------------------------------------------ drawing
  draw() {
    const g = this.hud, w = this.world, tx = this.tx, story = this.act === 'turn'; g.clear(); w.clear(); this.dim.clear(); this.glow?.clear(); this.li = 0;
    for (const l of this.labels) l.setVisible(false);
    for (const k of Object.keys(tx)) tx[k].setVisible(false);
    // the banner: what was last said, for as long as it holds; then the coach's line, or with the coach off what the screen is for and what is wrong
    this.cl = story ? undefined : this.coach.now(this);
    if (this.t > this.callT) { const [c, bad] = this.idleCall(); this.call = c; this.callBad = bad; }
    if (this.call && !story && !this.jobDue) { const col = this.callBad ? RED : AMBER; tx.call.setText(keyWords(dot(this.call))); if (tx.call.style.color !== col) tx.call.setColor(col); tx.call.setVisible(true);
      const b = tx.call.getBounds(); g.fillStyle(INK, 0.72).fillRoundedRect(b.x - 2.5, b.y - 1, b.width + 5, b.height + 2, 2.5); }   // a backing, so it reads on the clerestory
    this.drawSteps();
    if (this.act === 'hull') { this.drawCut(w); this.drawCamp(g); this.drawSpec(g); this.drawTrace(g); this.drawChecks(g); this.drawTools(g); }
    else if (story) this.drawTurn(g, w);
    else this.drawBench(g, w);
    // a run-up's verdict in a word, for a few seconds after it
    if (this.t < this.stampT && this.act === 'hull') { if (tx.big.style.color !== this.stamp[1]) tx.big.setColor(this.stamp[1]); tx.big.setText(this.stamp[0]).setVisible(true); }
    // the coach's outline on the one thing it speaks of, and NEXT on it when that is not where the cursor is; only while the banner names it
    const f = this.cl?.focus;
    if (f && !this.jobDue && (!f.name || this.call.includes(f.name))) {
      drawFocus(this.dim, this.t, f);
      if (f.tag) { const [x, y, ox] = nextTab(f), l = tx.next.setOrigin(ox, 0.5).setPosition(x - (ox - 0.5) * 1.8, y).setVisible(true); this.dim.fillStyle(0xffffff, 0.95).fillRoundedRect(x - ox * (l.width + 1.8), y - 2.3, l.width + 1.8, 4.6, 1.1); }
    }
    this.peter.setVisible(this.act !== 'bench').setDepth(story && this.turnT > 3.4 ? 31 : 11);
    this.hf?.set({ act: this.act === 'hull' || (story && this.turnT < 3.4) ? 0 : story ? 1 : 2, ring: this.act === 'hull' ? Math.max(...this.p.hull.panels.map((_, i) => this.ring(i))) : 0 });
    this.x3?.set(this);
  }
  /** The step line along the top: which part of the level this is, and where in it the player is. */
  drawSteps() {
    const p = this.pen;
    if (this.act !== 'bench') stepLine(p, 4, 1, 'PART 1 OF 3', ['RUN UP', 'FIX', 'PROVE IT', 'GO ON'], this.act === 'turn' ? 4 : this.runs === 0 || (this.runs === 1 && this.sweep >= 0) ? 0 : this.canGoOn() ? 3 : this.cs[0]?.ok ? 2 : 1);
    else if (this.stage === 'layup' || this.curing()) stepLine(p, 4, 1, 'PART 2 OF 3', ['LAY UP', 'CURE'], this.curing() ? 2 : this.cs[0]?.ok ? 1 : 0);
    else stepLine(p, 4, 1, 'PART 3 OF 3', ['SWITCH ON', 'TUNE', 'SIGN OFF'], this.signT >= 0 ? 3 : !this.everOn ? 0 : this.cs[0]?.ok ? 2 : 1);
  }
  /** What the banner says when nothing else has just been said, and whether it is a warning: the coach's line if it has one; else what there is to press, or what is wrong in words and the rows that answer it. */
  idleCall(): readonly [string, boolean] {
    if (this.cl) return [this.cl.text, this.cl.bad];
    if (this.act === 'hull') {
      if (this.sweep >= 0) return [`Running up: ${Math.round(this.rpm)} rpm. Nothing to press: watch the orange line against the green LIMIT`, false];
      if (this.canGoOn()) return [hullPass(this), false];
      if (AUTO) return ['Surveying the hull', false];
      if (this.runs === 0) return ['Enter runs the engine up and records the cabin. ← → move the accelerometer; ↑ ↓ choose a fix and Space fits it', false];
      if (this.cs[0]?.ok && this.cs[1]?.ok) return ['It should pass now: Enter runs the engine up to prove it', false];
      return [`${headline(this.cs)}. ${this.fixLine}`, false];
    }
    if (this.act === 'bench') {
      if (this.curing()) return ['Curing: bagged, baked hard, then tapped. Nothing to press', false];
      if (this.signT >= 0 || AUTO) return ['', false];
      return [this.fixLine, this.stage === 'loop' && this.squealT >= 0];
    }
    return ['', false];
  }
  /** The checklist's lines from a place down, each flashing once when its verdict has just turned. */
  checks(g: Gfx, x: number, y: number, w: number) { this.cs.forEach((c, i) => { const yy = y + i * 5.3, fl = this.flash[c.key]; if (fl) flashLine(g, x - 1, yy, w + 2, fl.ok ? 0x7fe08a : fl.star ? 0xffcf6b : 0xff7a5c, this.t - fl.t); checkLine(this.pen, x, yy, w, c); }); }
  /** How hard panel i rings now (0..1, for its colour). */
  ring(i: number) { let e = 0; for (const s of this.p.hull.sources) e += (this.hm.part(i, s, this.rpm) * this.p.hull.panels[i].cab) ** 2; const db = 10 * Math.log10(e + 1e-12) + this.p.hull.ref; return clamp((db - (this.p.hull.target - 14)) / 22, 0, 1); }
  /** SD and HD: the propeller turning under the stern (two or three blades seen side on, foreshortened), and the exhaust's shimmer. */
  drawProp(w: Gfx, run: number) {
    const hx = sx(3.3), hy = sy(-0.15), a0 = this.t * (1.5 + 6 * run);
    for (let k = 0; k < 3; k++) { const a = a0 + (k * 2 * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a), L = 3.6, wd = 0.5 + 1.6 * Math.abs(s);   // a blade's length foreshortened by the turn, its face by the pitch
      w.fillStyle(s > 0 ? 0xc99a52 : 0x9c7638, 1).fillTriangle(hx - wd * 0.5, hy, hx + wd * 0.5, hy, hx + 0.3 * s, hy - L * c); w.fillEllipse(hx + 0.3 * s, hy - L * c * 0.82, wd * 1.3, Math.max(0.6, Math.abs(c) * 1.4)); }
    w.fillStyle(0x8a6a34, 1).fillCircle(hx, hy, 0.95);
    const ex = sx(8.8), ey = sy(4.4 + 0.018 * 8.8) - 1; w.lineStyle(0.5, 0xe8eef2, 0.08 + 0.12 * run);
    for (let j = 0; j < 3; j++) { w.beginPath(); for (let k = 0; k <= 8; k++) { const y = ey - k * 1.1, x = ex - 1 + j + Math.sin(this.t * 5 + k * 0.9 + j * 2) * 0.6 * (k / 8); if (k) w.lineTo(x, y); else w.moveTo(x, y); } w.strokePath(); }
  }
  drawCut(w: Gfx) {
    const sp = this.p.hull, fx = this.hm.fix, run = clamp(this.rpm / sp.rpm[1], 0, 1), gl = this.glow;
    // SD and HD: the engine shakes on its bearers (a third as much on mounts), the propeller turns, the exhaust shimmers
    if (this.engImg) { const a = 0.3 * run * (fx.mount ? 1 / 3 : 1); this.engImg.setPosition(ENGINE_BOX.x + a * Math.sin(this.t * 61), ENGINE_BOX.y + a * Math.sin(this.t * 47 + 1)); }
    if (!this.x3) this.drawProp(w, run);
    // HD: dust in the lamps' cones
    if (gl) for (const lx of [40, 110, 180]) for (let k = 0; k < 10; k++) { const h1 = Math.sin(lx * 12.9 + k * 78.2) * 43758.5 % 1, h2 = Math.sin(lx * 3.1 + k * 17.7) * 9631.3 % 1; const yy = 20 + (((Math.abs(h2) * 58 + this.t * (1.2 + Math.abs(h1))) % 58)); const xx = lx + (h1) * (4 + yy * 0.45) + Math.sin(this.t * 0.7 + k) * 1.2;
      gl.fillStyle(0xfff0d0, 0.18 + 0.12 * Math.sin(this.t * 2 + k)).fillCircle(xx, yy, 0.28); }
    sp.panels.forEach((pn, i) => {
      const [x, y, ww, hh] = this.prect(i), k = this.ring(i), sel = i === this.sensor, col = PANEL_COL[i % PANEL_COL.length];
      // ringing: a warm fill (in XG too, fainter, under the 3D glow) and in 2D a stroboscopic ripple across the panel (the mode shape, slowed down to be seen)
      w.fillStyle(0xff5a2a, this.x3 ? 0.3 * k * k : 0.08 + 0.5 * k * k); w.fillRect(x, y, ww, hh);
      if (!this.x3) { const n = 6, ph = this.t * 7; w.lineStyle(0.5, 0xffe0b0, 0.15 + 0.6 * k);
        for (let j = 1; j < n; j++) { if (ww > hh) { const xx = x + (ww * j) / n, a = Math.sin(ph + j) * hh * 0.35 * k; w.lineBetween(xx, y + hh / 2 - a, xx, y + hh / 2 + a); } else { const yy = y + (hh * j) / n, a = Math.sin(ph + j) * ww * 0.4 * k; w.lineBetween(x + ww / 2 - a, yy, x + ww / 2 + a, yy); } } }
      if (gl && k > 0.15) gl.fillStyle(0xff6a30, 0.3 * k * k).fillEllipse(x + ww / 2, Math.min(y + hh, sy(FLOOR)) + 1, ww + 12, 4);   // the ring's glow spilled on the floor below it
      w.lineStyle(sel ? 0.9 : 0.5, col, sel ? 1 : 0.7); w.strokeRect(x, y, ww, hh);
      // the fixes on it: stiffeners as bars across, tiles as dark patches (in XG the 3D set draws them on the panel itself)
      if (!this.x3) for (let s = 0; s < fx.stiff[i]; s++) { if (ww > hh) { const xx = x + (ww * (s + 1)) / (fx.stiff[i] + 1); w.fillStyle(0xdfe6ea, 1).fillRect(xx - 0.7, y - 0.5, 1.4, hh + 1); } else { const yy = y + (hh * (s + 1)) / (fx.stiff[i] + 1); w.fillStyle(0xdfe6ea, 1).fillRect(x - 0.5, yy - 0.7, ww + 1, 1.4); } }
      if (!this.x3) for (let s = 0; s < fx.tile[i]; s++) { const tw2 = Math.min(ww * 0.28, 9), th2 = Math.min(hh * 0.6, 6); const xx = x + ww * (0.12 + 0.3 * s), yy = y + hh * 0.2; w.fillStyle(0x1b1d21, 0.95).fillRect(xx, yy, ww > hh ? tw2 : ww * 0.7, ww > hh ? th2 : Math.min(hh * 0.2, 8)); }
      this.lab(x + 3, y + 2.8, String(i + 1), hex(col), 0.5, 0.5);
    });
    // the mounts under the engine (6 × 3 units, rubber), and what they are, on the engine
    const mt = sp.mounts[fx.mount];
    if (fx.mount > 0 && !this.x3) for (const X of [6.2, 8.6]) { const x = sx(X), y = sy(FLOOR);   // a resilient mount (R5a): a steel flange with its ears, black rubber, a painted cap
      w.fillStyle(0x5a6066, 1).fillRect(x - 3.4, y - 0.8, 6.8, 0.8); w.fillStyle(0x16171a, 1).fillRect(x - 2.2, y - 1.8, 4.4, 1.0);
      w.fillStyle(0x2d5a86, 1).fillPoints([{ x: x - 2.8, y: y - 1.7 }, { x: x + 2.8, y: y - 1.7 }, { x: x + 2, y: y - 3.2 }, { x: x - 2, y: y - 3.2 }], true); w.fillStyle(0x4a7cae, 1).fillRect(x - 2, y - 3.2, 4, 0.4); }
    if (fx.mount > 0) tag(this.pen, sx(7.45), sy(2.4), `${mt.raft ? 'RAFT' : mt.id.toUpperCase()} ${mt.f} HZ`, WHITE, 0.5, 0.5);
    // the accelerometer (a small cube) on its panel, its slack cable to the analyser on its trolley, and Peter beside it
    const i0 = Math.floor(this.sxNow), i1 = Math.min(i0 + 1, sp.panels.length - 1), f = this.sxNow - i0, [ax, ay, aw, ah] = this.prect(i0), [bx, by, bw, bh] = this.prect(i1);
    const cx = (ax + aw / 2) * (1 - f) + (bx + bw / 2) * f, cy = (ay + ah / 2) * (1 - f) + (by + bh / 2) * f;
    const px = clamp(cx + 9, sx(0.6), sx(17.0)), py = sy(FLOOR) - 0.4, tx = clamp(px + 7, sx(0.9), sx(17.6)); this.sensAt = [cx, cy];
    w.fillStyle(0x000000, this.x3 ? 0.5 : 0.35).fillEllipse(px, py, this.x3 ? 7 : 6, this.x3 ? 1.8 : 1.5); w.fillEllipse(tx, py, this.x3 ? 8.5 : 7, this.x3 ? 1.6 : 1.2);   // contact shadows
    w.lineStyle(0.4, 0x2a2c2e, 1).lineBetween(tx - 2.6, py - 3, tx - 2.6, py - 0.6).lineBetween(tx + 2.6, py - 3, tx + 2.6, py - 0.6); w.fillStyle(0x161616, 1).fillCircle(tx - 2.6, py - 0.5, 0.6).fillCircle(tx + 2.6, py - 0.5, 0.6);
    w.fillStyle(0xc99b62, 1).fillRect(tx - 3.6, py - 3.4, 7.2, 0.8); w.fillStyle(0x7d7a72, 1).fillRect(tx - 3.3, py - 7.2, 6.6, 3.8); w.fillStyle(0xd6d7d4, 1).fillRect(tx - 3.0, py - 6.9, 6.0, 3.2);   // a beech-topped trolley; the analyser's grey case and silver front
    w.fillStyle(0x0b120e, 1).fillRect(tx - 2.8, py - 6.6, 2.4, 2.0); w.fillStyle(0xe8e4d6, 1); for (let k = 0; k < 6; k++) w.fillRect(tx - 0.1 + (k % 3) * 1.0, py - 6.5 + Math.floor(k / 3) * 1.1, 0.7, 0.7); w.fillStyle(0xe08a3a, 1).fillRect(tx + 1.9, py - 5.4, 0.7, 0.7);
    for (let k = 0; k < 3; k++) w.fillStyle(0x5fe07a, 1).fillRect(tx - 2.6 + k * 0.7, py - 4.8 - (0.2 + Math.abs(Math.sin(this.t * 3 + k * 1.7)) * 1.2), 0.35, 0.2 + Math.abs(Math.sin(this.t * 3 + k * 1.7)) * 1.2);
    { const ex = tx + 3, ey = py - 5.5, mx = (cx + ex) / 2, my = Math.max(cy, ey) + 5; w.lineStyle(0.45, 0x101010, 1).beginPath();
      for (let k = 0; k <= 14; k++) { const u = k / 14, x = (1 - u) ** 2 * cx + 2 * u * (1 - u) * mx + u * u * ex, y = (1 - u) ** 2 * cy + 2 * u * (1 - u) * my + u * u * ey; if (k) w.lineTo(x, y); else w.moveTo(x, y); } w.strokePath(); }
    w.fillStyle(0x0b0b0b, 1).fillRect(cx - 1.2, cy + 0.2, 2.4, 0.9); w.fillStyle(0x16171a, 1).fillRect(cx - 1.0, cy + 0.3, 2.0, 0.7);                       // the hex base, black
    w.fillStyle(0x0b0b0b, 1).fillRect(cx - 0.95, cy - 1.5, 1.9, 1.8); w.fillStyle(0x9aa0a6, 1).fillRect(cx - 0.8, cy - 1.35, 1.6, 1.6); w.fillStyle(0xd4d8dc, 1).fillRect(cx - 0.8, cy - 1.35, 0.5, 1.6);   // the steel can
    w.fillStyle(0x6a7076, 1).fillRect(cx + 0.8, cy - 0.1, 0.8, 0.6);                                                                                         // the connector on its side
    w.fillStyle(0x7fd4ff, 0.6 + 0.4 * Math.sin(this.t * 6)).fillCircle(cx, cy - 0.6, 0.3);
    this.peter.setPosition(px, py).setFlipX(px > cx);
    const pn = sp.panels[this.sensor], [nx, ny, nw] = this.prect(this.sensor);
    const nm = this.tx.name.setText(pn.name.toUpperCase()).setPosition(clamp(nx + nw / 2, 30, 180), Math.max(36, ny - 1.5)).setVisible(true);
    w.fillStyle(0x10151d, 0.85).fillRoundedRect(nm.x - nm.width / 2 - 1.2, nm.y - nm.height - 0.2, nm.width + 2.4, nm.height + 0.4, 1);   // a backing, so it reads over the panels' outlines and the chalk
  }
  // ---- the Campbell plot
  cX(rpm: number) { const [cx, , cw] = BOX.camp; return cx + 8 + (rpm / 2000) * (cw - 11); }
  cY(hz: number) { const [, cy, , ch] = BOX.camp; return cy + ch - 16.5 - (Math.min(hz, 110) / 110) * (ch - 26); }
  drawCamp(g: Gfx) {
    const sp = this.p.hull, m = this.hm, [x0, y0, w0, h0] = BOX.camp;
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    this.lab(x0 + 2, y0 + 1.4, 'CAMPBELL PLOT', WHITE); this.lab(x0 + w0 - 6, y0 + 1.4, 'WHICH SPEED RINGS WHICH PANEL', DIM, 1, 0); this.lab(x0 + 2, y0 + 6.2, 'HZ', DIM);
    // the legend: what the dots are (a panel's pitch meeting a shake), and what the lines are
    { let yl = y0 + h0 - 7.4, x = x0 + 4; const dotAt = (col: number) => { if (col) g.fillStyle(col, 0.9).fillCircle(x, yl, 1.4); g.lineStyle(0.5, col ? 0xffffff : 0x9aa4b4, 1).strokeCircle(x, yl, 1.6); };
      const say = (s: string, col = DIM) => { const l = this.lab(x, yl, s, col, 0, 0.5); x += (l ? l.width : s.length * 1.6) + 3.4; };
      dotAt(0xff4a3a); x += 2.6; say('RINGS: CABIN TOO LOUD'); dotAt(0xffb347); x += 2.6; say('LOUD, UNDER LIMIT'); dotAt(0); x += 2.6; say('FAINT');
      yl = y0 + h0 - 3.4; x = x0 + 2; say('1–6: PANELS'); say('E1 E3: ENGINE', hex(SRC_COL.engine)); say('P: PROPELLER', hex(SRC_COL.prop)); say('G: GENERATOR', hex(SRC_COL.gen)); }
    const X0 = this.cX(0), X1 = this.cX(2000), Y0 = this.cY(0), Y1 = this.cY(110);
    g.fillStyle(0x3a4a66, 0.5).fillRect(this.cX(sp.range[0]), Y1, this.cX(sp.range[1]) - this.cX(sp.range[0]), Y0 - Y1);   // the speeds the engine is run at
    g.lineStyle(0.3, 0xffffff, 0.12); for (let hz = 20; hz <= 100; hz += 20) g.lineBetween(X0, this.cY(hz), X1, this.cY(hz)); for (let r = 500; r <= 2000; r += 500) g.lineBetween(this.cX(r), Y0, this.cX(r), Y1);
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(X0, Y0, X1, Y0).lineBetween(X0, Y0, X0, Y1);
    const lab = (s: string, x: number, y: number, col: string, ox = 0.5) => this.lab(x, y, s, col, ox, 0.5);
    for (const hz of [50, 100]) lab(String(hz), X0 - 1.2, this.cY(hz), DIM, 1);
    for (const r of [1000, 2000]) lab(String(r), this.cX(r) - (r === 2000 ? 3 : 0), Y0 + 2.6, DIM); lab('RPM', this.cX(1500), Y0 + 2.6, DIM);
    // the generator's lines (dotted), and the mounts' own frequency (dashed, amber)
    // the lines' names in one column at the right edge, each on a backing and kept 3.4 units from the next (drawn after the lines)
    const names: { s: string; y: number; col: string }[] = [];
    for (const s of sp.sources.filter((q) => q.kind === 'gen')) { const y = this.cY(m.freq(s, 0)); this.dash(g, X0, y, X1, y, SRC_COL.gen, 0.8, 0.9, 0.7); names.push({ s: `${s.id} ${Math.round(m.freq(s, 0))}`, y, col: hex(SRC_COL.gen) }); }   // short, so it stays right of 1800 rpm, clear of the dots in the band
    const mf = m.mountMode(); if (mf) { const y = this.cY(mf); this.dash(g, X0, y, X1, y, MOUNT_COL, 0.7, 0.7); names.push({ s: `ENGINE BOUNCES ON MOUNTS ${mf} HZ`, y, col: hex(MOUNT_COL) }); }
    // the rays: the engine's orders solid, the propeller's blade rate in long dashes
    for (const s of sp.sources.filter((q) => q.kind !== 'gen')) { const r1 = Math.min(2000, (110 * 60) / s.order), xe = this.cX(r1), ye = this.cY(m.freq(s, r1));
      if (s.kind === 'engine') g.lineStyle(0.8, SRC_COL.engine, 0.8).lineBetween(X0, Y0, xe, ye); else this.dash(g, X0, Y0, xe, ye, SRC_COL.prop, 0.8, 0.9, 4.2);
      if (r1 < 2000) lab(s.id, xe, ye - 2.4, hex(SRC_COL[s.kind])); else names.push({ s: s.id, y: ye, col: hex(SRC_COL[s.kind]) }); }
    // the measured panels' modes (a fix moves the line over 0.4 s; the bare mode stays as a faint dashed ghost), and where they meet a ray in the band
    const used: number[] = [];   // labels' heights so far: a label within 3 units of another moves 5 units right per clash
    for (const i of this.measured) {
      const q = m.panel(i), yT = this.cY(q.f), col = PANEL_COL[i % PANEL_COL.length], sel = i === this.sensor;
      const y = (this.modeY[i] = this.modeY[i] === undefined ? yT : this.modeY[i] + (yT - this.modeY[i]) * Math.min(1, this.dtNow / 0.12));
      const yb = this.cY(sp.panels[i].f); if (Math.abs(yb - yT) > 0.3) this.dash(g, X0, yb, X1, yb, col, 0.6, 0.35);
      g.lineStyle(sel ? 1.3 : 0.8, col, 1).lineBetween(X0, y, X1, y); const clash = used.filter((u) => Math.abs(u - y) < 3).length; used.push(y); lab(String(i + 1), X0 + 2.4 + 5 * clash, y - 2.4, hex(col));
      for (const c of m.crossings(i)) { if (!c.inBand) continue; const cx = this.cX(c.rpm), loud = (m.part(i, c.s, c.rpm) * sp.panels[i].cab) > 10 ** ((sp.target - 3 - sp.ref) / 20);
        if (loud) g.fillStyle(m.level(c.rpm) > sp.target ? 0xff4a3a : 0xffb347, 0.9).fillCircle(cx, y, 1.7); g.lineStyle(0.6, loud ? 0xffffff : col, 1).strokeCircle(cx, y, 1.9); }   // red where the cabin is over its limit at that speed; amber where the panel is loud and the cabin still under it
      for (const s of sp.sources.filter((q2) => q2.kind === 'gen')) { const r = m.freq(s, 0) / q.f; if (r > 0.9 && r < 1.1 && !(s.kind === 'gen' && sp.mounts[m.fix.mount].raft)) { g.lineStyle(1.6, 0xff4a3a, 0.35 + 0.3 * Math.sin(this.t * 6)).lineBetween(X0, y, X1, y); } }
    }
    // where the engine is now: a white cursor, carried on through the trace below
    g.lineStyle(0.7, 0xffffff, 0.9).lineBetween(this.cX(this.rpm), Y0, this.cX(this.rpm), Y1);
    lab(`${Math.round(this.rpm)}`, this.cX(this.rpm), Y1 - 2.4, WHITE);
    { names.sort((a, b) => b.y - a.y); let floor = Y0 - 1.6; const ys = names.map((n) => { const y = Math.min(n.y - 1.9, floor); floor = y - 3.4; return y; });
      names.forEach((n, k) => tag(this.pen, X1 - 1.8, ys[k], n.s, n.col, 1, 0.5, 0x0b0f16)); }   // last, over the lines and the cursor
  }
  dash(g: Gfx, x0: number, y0: number, x1: number, y1: number, col: number, w: number, a: number, seg = 2.4) { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.floor(L / seg)); g.lineStyle(w, col, a); for (let i = 0; i < n; i += 2) { const k0 = i / n, k1 = Math.min(1, (i + 1) / n); g.lineBetween(x0 + (x1 - x0) * k0, y0 + (y1 - y0) * k0, x0 + (x1 - x0) * k1, y0 + (y1 - y0) * k1); } }
  // ---- the accelerometer's spectrum
  drawSpec(g: Gfx) {
    const m = this.hm, i = this.sensor, [x0, y0, w0, h0] = BOX.spec, settle = clamp(this.dwell / 1.1, 0, 1), seen = this.measured.includes(i);
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    this.lab(x0 + 2, y0 + 1.4, `ACCELEROMETER ON PANEL ${i + 1} · ${Math.round(this.rpm)} RPM`, WHITE); this.lab(x0 + w0 - 2, y0 + h0 - 4.0, 'HZ', DIM, 1, 0);
    const X = (f: number) => x0 + 4 + (f / 110) * (w0 - 8), Y = (db: number) => y0 + h0 - 8 - clamp((db - 20) / 70, 0, 1) * (h0 - 21);
    g.lineStyle(0.3, 0xffffff, 0.12); for (let f = 20; f <= 100; f += 20) g.lineBetween(X(f), y0 + 12, X(f), Y(20));
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(X(0), Y(20), X(110), Y(20));
    // the floor: the sea and flow shake it everywhere, so its mode shows as a hump (averaged in as the sensor settles)
    g.lineStyle(0.8, 0x5fe07a, 0.9); g.beginPath();
    for (let f = 2; f <= 110; f += 1) { const n = (Math.sin(f * 7.1 + this.t * 13) + Math.sin(f * 3.3 - this.t * 9)) * (1 - settle) * 4; const y = Y(m.panelFloor(i, f) + n); if (f === 2) g.moveTo(X(f), y); else g.lineTo(X(f), y); }
    g.strokePath();
    // the tones: a spike at each source's frequency now, as tall as this panel answers it
    const lab = (s: string, x: number, y: number, col: string, oy = 1) => this.lab(x, y, s, col, 0.5, oy), tones = m.panelTones(i, this.rpm), placed: [number, number][] = [];
    for (const t of tones.slice().sort((a, b) => b.db - a.db)) { if (t.f > 110) continue; const x = X(t.f), y0t = Y(t.db + 8); let y = y0t; const spikes = tones.filter((o) => o !== t && o.f <= 110).map((o) => [X(o.f), Y(o.db + 8)] as const);
      while (y > y0 + 12 && (placed.some(([px, py]) => Math.abs(px - x) < 5 && Math.abs(py - y) < 3.2) || spikes.some(([sx2, top]) => Math.abs(sx2 - x) < 2.5 && y > top - 0.5))) y -= 3.2; placed.push([x, y]); if (t.s.kind === 'prop') this.dash(g, x, Y(20), x, y0t, SRC_COL.prop, 1, 0.95, 1.6); else if (t.s.kind === 'gen') this.dash(g, x, Y(20), x, y0t, SRC_COL.gen, 1, 0.95, 0.8); else g.lineStyle(1, SRC_COL.engine, 0.9).lineBetween(x, Y(20), x, y0t); lab(t.s.id, x, y - 0.4, hex(SRC_COL[t.s.kind])); }   // a label that would sit on another's goes up a line
    // the axis: 50 and 100 Hz, and the panel's mode (once measured) under it
    const mf = seen ? m.panel(i).f : -99;
    if (mf > 0) { const col = PANEL_COL[i % PANEL_COL.length]; this.dash(g, X(mf), y0 + 12, X(mf), Y(20), col, 0.6, 0.8); lab(`${Math.round(mf)} HZ`, X(mf), Y(20) + 0.8, hex(col), 0); }
    for (const f of [50, 100]) if (Math.abs(X(f) - X(mf)) > 10) lab(String(f), X(f), Y(20) + 0.8, DIM, 0);
    // in words: is one of the shakes on this panel's pitch at this speed? Then it rings, and the red says whether the cabin hears it
    if (!seen) this.lab(x0 + 2, y0 + 6, 'MEASURING ITS PITCH…', DIM);
    else { const on = tones.filter((t) => Math.abs(t.f / mf - 1) < 0.1).sort((a, b) => b.db - a.db)[0], k = this.ring(i), p = `ITS PITCH (${Math.round(mf)} HZ)`;
      this.lab(x0 + 2, y0 + 6, !on ? `NO SHAKE IS ON ${p} AT THIS SPEED` : k > 0.5 ? `${on.s.id} IS ON ${p}: IT RINGS LOUD` : k > 0.12 ? `${on.s.id} IS ON ${p}: IT RINGS` : `${on.s.id} IS ON ${p}, BUT FAINTLY`, !on ? DIM : k > 0.5 && m.level(this.rpm) > m.sp.target ? RED : k > 0.12 ? AMBER : DIM); }   // red only where the cabin is over its limit at this speed
  }
  // ---- the cabin's level through the run-up, on the plot's speed axis
  drawTrace(g: Gfx) {
    const sp = this.p.hull, [x0, y0, w0, h0] = BOX.trace, [lo, hi] = sp.range, T0 = sp.target, B0 = T0 - 12, run = this.sweep >= 0, fresh = this.measuredNow(), pred = hullLook(this.hm).trace;
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    const X = (r: number) => this.cX(r), Y = (db: number) => y0 + h0 - 7 - clamp((db - B0) / 34, 0, 1) * (h0 - 15), Xk = (k: number) => X(lo + ((hi - lo) * k) / 110);
    const now = this.hm.level(this.rpm);
    this.lab(x0 + 2, y0 + 1.3, `CABIN AT ${Math.round(this.rpm)} RPM: ${dB(now, T0)} dB`, now > T0 ? RED : GREEN); this.lab(x0 + w0 - 2, y0 + 1.3, keyWords('DRAG: HOLD A SPEED'), '#6c7a90', 1, 0);
    // the limit, named; and what the lines are
    g.lineStyle(0.6, 0x7fe08a, 0.9).lineBetween(X(lo), Y(T0), X(hi), Y(T0)); this.lab(X(lo) - 1.5, Y(T0), `LIMIT ${T0} dB`, GREEN, 1, 0.5);
    { const ly = y0 + h0 - 11.6; g.lineStyle(0.7, 0xffffff, 0.9).lineBetween(x0 + 2.5, ly, x0 + 8, ly); this.lab(x0 + 9.5, ly, 'MEASURED', this.last.length ? DIM : OFF, 0, 0.5);
      this.dash(g, x0 + 2.5, ly + 4.6, x0 + 8.4, ly + 4.6, 0x9fd0ff, 0.7, 1, 1.2); this.lab(x0 + 9.5, ly + 4.6, 'PREDICTED', DIM, 0, 0.5); }
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(X(lo), Y(B0), X(hi), Y(B0));
    for (const r of [lo, (lo + hi) / 2, hi]) { g.lineStyle(0.5, 0xffffff, 0.6).lineBetween(X(r), Y(B0), X(r), Y(B0) + 1.2); this.lab(X(r), Y(B0) + 3.2, String(r), DIM, 0.5, 0.5); }
    this.lab(x0 + w0 - 1, y0 + h0 - 4.0, 'RPM', DIM, 1, 0);
    // the last run-up (white); what a run-up would record now (dashed), when the fixes have changed since it; the run-up in hand (orange)
    const plot = (tr: number[], col: number, a: number, wd: number, gap = false) => { g.lineStyle(wd, col, a); for (let k = 1; k < tr.length; k++) if (!gap || k % 2) g.lineBetween(Xk(k - 1), Y(tr[k - 1]), Xk(k), Y(tr[k])); };
    plot(this.last, 0xffffff, run || !fresh ? 0.3 : 0.9, 0.7);
    if (!run && !fresh) plot(pred, 0x9fd0ff, 1, 0.8, true);
    if (run) plot(this.trace, 0xffb347, 1, 1);
    // of the line that counts now, what is over the limit in red, and TOO LOUD over its highest point
    const cur = run ? this.trace : fresh ? this.last : pred, gap = !run && !fresh;
    g.lineStyle(1.2, 0xff4a3a, 1); for (let k = 1; k < cur.length; k++) if (cur[k] > T0 && cur[k - 1] > T0 && (!gap || k % 2)) g.lineBetween(Xk(k - 1), Y(cur[k - 1]), Xk(k), Y(cur[k]));
    { let km = 0; cur.forEach((db, k) => { if (db > cur[km]) km = k; }); if (cur.length && cur[km] > T0) { const right = Xk(km) < X(hi) - 20; tag(this.pen, Xk(km) + (right ? 3 : -3), Math.max(y0 + 8.4, Y(cur[km]) - 0.6), 'TOO LOUD', RED, right ? 0 : 1, 0.5); } }   // beside the peak, clear of the cursor that is held on it after a run-up
    g.lineStyle(0.7, 0xffffff, 0.9).lineBetween(X(this.rpm), y0 + 6, X(this.rpm), Y(B0));   // the plot's cursor, carried on
    g.fillStyle(now > T0 ? 0xff7a5c : 0x7fe08a, 1).fillCircle(X(clamp(this.rpm, lo, hi)), Y(now), 1.3);
  }
  // ---- the checklist: the cabin and the weight in words, a prediction until a run-up has measured these fixes
  drawChecks(g: Gfx) {
    const sp = this.p.hull, [x0, y0, w0, h0] = BOX.chk, w = this.hm.weight();
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    this.lab(x0 + 2, y0 + 1.3, this.sweep >= 0 ? 'CHECKLIST · THIS RUN-UP IS MEASURING IT' : this.measuredNow() ? 'CHECKLIST · AS THE LAST RUN-UP MEASURED IT' : 'CHECKLIST · PREDICTED (THE DASHED LINE)', DIM);
    this.checks(g, x0 + 2.5, y0 + 6.4, w0 - 5);
    // the weight added, a bar against the owner's budget, with a tick at what three stars allow
    const by = y0 + h0 - 4.4, wl = this.lab(x0 + 2.5, by + 0.9, 'WEIGHT ADDED', DIM, 0, 0.5), bx = x0 + 4.5 + (wl ? wl.width : 20), bw = x0 + w0 - 3 - bx;
    g.fillStyle(0x2a3040, 1).fillRect(bx, by, bw, 1.8); g.fillStyle(w > sp.stars.kg3 ? 0xffb347 : 0x7fe08a, 1).fillRect(bx, by, (bw * Math.min(w, sp.budget)) / sp.budget, 1.8);
    g.fillStyle(0xffffff, 0.9).fillRect(bx + (bw * sp.stars.kg3) / sp.budget - 0.3, by - 0.8, 0.6, 3.4); this.lab(bx + (bw * sp.stars.kg3) / sp.budget + 1, by - 2.2, `${sp.stars.kg3} KG: 3 STARS`, DIM, 0, 0.5); this.lab(x0 + w0 - 3, by - 2.2, `${sp.budget}`, DIM, 1, 0.5);
  }
  drawTools(g: Gfx) {
    const sp = this.p.hull, fx = this.hm.fix, [x0, y0, w0, h0] = BOX.tools, i = this.sensor, pn = sp.panels[i], mt = sp.mounts[fx.mount], n = this.nTools();
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    this.lab(x0 + 2.5, y0 + 1.3, 'FIXES', WHITE); this.lab(x0 + w0 - 2.5, y0 + 1.3, keyWords('↑ ↓ choose · Space uses it'), DIM, 1, 0);
    const val = [`PANEL ${i + 1}: ${fx.stiff[i]} OF ${pn.max} FITTED · +${pn.kg[0]} KG`, `PANEL ${i + 1}: ${fx.tile[i]} OF ${pn.max} FITTED · +${pn.kg[1]} KG`, fx.tile[i] || fx.stiff[i] ? `FROM PANEL ${i + 1}` : `NOTHING ON PANEL ${i + 1}`, mt.f ? `${mt.raft ? 'RAFT' : mt.id.toUpperCase()} ${mt.f} HZ · ${mt.kg} KG` : 'BOLTED DOWN', `${sp.gen[fx.gen]} RPM · ${fx.gen ? 60 : 50} HZ`, this.sweep >= 0 ? 'RUNNING…' : 'Enter', 'Space'];
    // seven rows always, so nothing moves when GO ON comes: until a run-up has passed it is there in grey, saying so
    for (let k = 0; k < TOOL_NAMES.length; k++) {
      const [rx, ry, rw, rh] = toolRow(k), sel = k === this.tool, go = k === 6, off = k >= n, ym = ry + rh / 2;
      if (go && !off) g.fillStyle(0x2f7a3e, 0.95).fillRoundedRect(rx, ry, rw, rh, 1.5);
      if (sel) { if (!go) g.fillStyle(0x2a3c5a, 0.95).fillRoundedRect(rx, ry, rw, rh, 1.5); g.lineStyle(0.5, 0xffcf6b, 1).strokeRoundedRect(rx, ry, rw, rh, 1.5); }
      this.lab(rx + 2, ym, TOOL_NAMES[k], off ? OFF : sel ? AMBER : WHITE, 0, 0.5); this.lab(rx + rw - 1.5, ym, off ? 'ONCE A RUN-UP HAS PASSED' : keyWords(val[k]), off ? OFF : sel || go ? WHITE : DIM, 1, 0.5);
    }
    tipLine(g, this.tx.tip, x0 + 2.5, toolRow(TOOL_NAMES.length)[1] + 0.2, w0 - 5, keyWords(hullTip(this.hm, this.held2 > 0 && this.sweep < 0 ? 7 : this.tool, i)));   // what the chosen row does (or, while the pointer holds a speed, what that shows)
    void h0;
  }
  // ---- the turn: captions over the shed, then the corridor; no one speaks
  drawTurn(g: Gfx, w: Gfx) {
    const t = this.turnT, tx = this.tx;
    const caps = [
      [0.6, 'New Plymouth. About acoustic vibration on the yacht, he consults scientists from Industrial Research Ltd'],
      [4.0, 'and he spots a job vacancy there (Metro, 2008)'],
      [7.4, '2001: he joins Industrial Research in Auckland: smart materials, composites, superconductors'],
    ] as const;
    let s = ''; for (const [at, c] of caps) if (t > at) s = c;
    const a = clamp((t - 0.6) * 2, 0, 1);
    g.fillStyle(0x000000, 0.55 * a).fillRect(0, 154, 320, 22);
    tx.cap.setText(s).setAlpha(a).setPosition(160, 165).setVisible(true);
    // Peter in the corridor, at the corridor's scale, turned to the noticeboard; before it, still in the shed
    if (t > 3.4) { this.peter.setTexture('hull_peter_big').setDisplaySize(13.4 * 3.6, 19 * 3.6).setPosition(158, 152).setFlipX(false); w.setDepth(30.5); w.fillStyle(0x000000, 0.3).fillEllipse(158, 152, 26, 4); }   // from behind, turned to the board
    else { w.setDepth(10); if (!this.x3) this.drawProp(w, 0); }
    if (t > 4) { const k = 0.5 + 0.5 * Math.sin(t * 5); g.lineStyle(1, 0xffcf6b, 0.5 + 0.5 * k).strokeRect(213, 46, 44, 58); }
    if (t > 1.2) this.lab(306, 172, keyWords('SPACE OR A CLICK: GO ON'), DIM, 1, 0.5);
  }
  // ---- act two
  drawBench(g: Gfx, w: Gfx) {
    const pm = this.pm, B = this.p.bench, loop = this.stage === 'loop', cure = this.cureT >= 0 && this.cureT < 0.8 ? this.cureT / 0.8 : -1;
    const ms = loop ? pm.modes() : pm.modes(pm.plies, null), L = loop ? pm.level(ms) : NaN;
    w.setDepth(10);
    if (!this.x3) {
      const { x, y, w: pw, h: ph } = PLATE;
      if (!loop || cure >= 0) {
        // laid up flat on the tool plate, ply on ply, each edge a little staggered; on cure, bagged, then into the oven
        const n = pm.plies.length, by = 104, col: Record<number, number> = { 0: 0x30343b, 90: 0x24272c, 45: 0x3a3e45, [-45]: 0x1d2025 };
        w.fillStyle(0xaab0b6, 1).fillRect(x - 4, by, pw + 8, 1.6); w.fillStyle(0xe8b820, 1).fillRect(x - 2.6, by - 0.6, 2, 0.6).fillRect(x + pw + 0.6, by - 0.6, 2, 0.6);   // the tool plate and its sealant tape
        pm.plies.forEach((a, k) => { const st = ((k * 37) % 5) * 0.5 - 1, yy = by - (n - k) * 0.85; w.fillStyle(col[a] ?? 0x30343b, 1).fillRect(x + 2 + st, yy, pw - 4 - st * 0.6, 0.85); w.lineStyle(0.2, 0x5a606a, 0.8).lineBetween(x + 2 + st, yy, x + pw - 2 - st * 0.6, yy); });
        if (cure >= 0) { const bag = clamp(cure * 2, 0, 1), oven = clamp(cure * 2 - 1, 0, 1), top = by - n * 0.85, a = bag * (1 - oven);
          w.fillStyle(0x2f7a4a, 0.85 * a).fillRect(x + 1, top - 0.8, pw - 2, 0.8);   // a green peel ply over the stack
          w.fillStyle(0xe8eef4, 0.35 * a).fillRoundedRect(x - 2, top - 3, pw + 4, n * 0.85 + 3, 2); w.lineStyle(0.4, 0xffffff, 0.5 * a).strokeRoundedRect(x - 2, top - 3, pw + 4, n * 0.85 + 3, 2);
          w.lineStyle(0.3, 0xffffff, 0.55 * a); for (let k = 0; k < 7; k++) { const xx = x + 4 + k * 11; w.lineBetween(xx, top - 2.6, xx + 3, top - 0.4); }   // the bag's wrinkles
          w.fillStyle(0x8a9096, a).fillRect(x + pw - 12, top - 5.5, 3, 2.6); w.lineStyle(0.6, 0x1a1a1a, a).lineBetween(x + pw - 10.5, top - 5.5, x + pw - 6, top - 12);   // its vacuum port and hose
          w.fillStyle(0xff7a2a, 0.35 * Math.sin(Math.PI * oven)).fillRect(x - 10, y - 10, pw + 20, by - y + 12); }
      }
      if (loop && cure < 0) {
        // the plate in its frame: its weave runs with the top ply; it shimmers as hard as it rings
        const top = pm.plies[0] ?? 0, k = clamp(((L === Infinity ? 90 : L) - (B.target - 12)) / 24, 0, 1), sq = this.squealT >= 0 ? clamp(this.squealT / 1.2, 0, 1) : 0;
        w.fillStyle(0x15171a, 1).fillRect(x, y, pw, ph);
        w.lineStyle(0.35, 0x3a3f46, 1); const ang = (top * Math.PI) / 180, ca = Math.cos(ang), sa = Math.sin(ang);
        for (let s = -100; s <= 100; s += 2.2) { const cx = x + pw / 2 + s * -sa, cy = y + ph / 2 + s * ca; const x1 = cx - ca * 120, y1 = cy - sa * 120, x2 = cx + ca * 120, y2 = cy + sa * 120; const c = this.clipSeg(x1, y1, x2, y2, x, y, pw, ph); if (c) w.lineBetween(c[0], c[1], c[2], c[3]); }
        w.fillStyle(0xff5a2a, 0.12 * k + 0.5 * sq); w.fillRect(x, y, pw, ph);
        const ph2 = this.t * 6; w.lineStyle(0.5, sq ? 0xff6a4a : 0xffe0b0, 0.15 + 0.5 * Math.max(k, sq)); for (let j = 1; j < 8; j++) { const xx = x + (pw * j) / 8, a = Math.sin(ph2 + j * 0.8) * ph * 0.25 * Math.max(k, sq); w.lineBetween(xx, y + ph / 2 - a, xx, y + ph / 2 + a); }
        const [qx, qy] = B.patch, px0 = x + qx * pw, py0 = y + qy * ph;   // the patch: a PZT wafer, its silvered electrode in a white ceramic margin, two solder dots (R9c)
        w.fillStyle(0xe6e2d6, 1).fillRect(px0 - 5, py0 - 3.5, 10, 7); w.fillStyle(0xb8bcc0, 1).fillRect(px0 - 4.1, py0 - 2.6, 8.2, 5.2); w.fillStyle(0xdfe3e6, 1).fillRect(px0 - 4.1, py0 - 2.6, 8.2, 1.2);
        w.fillStyle(0xf4f6f8, 1).fillCircle(px0 + 3.2, py0 - 1, 0.7).fillCircle(px0 + 3.2, py0 + 1, 0.7); w.lineStyle(0.4, 0x6f6a5c, 1).strokeRect(px0 - 5, py0 - 3.5, 10, 7);
        w.lineStyle(0.8, 0x9aa1a6, 1).strokeRect(x, y, pw, ph);
        tag(this.pen, x + pw / 2, y + ph + 3.2, 'THE STREAKS: HOW HARD THE PANEL SHAKES', DIM, 0.5, 0.5);
      }
    } else if (cure >= 0) g.fillStyle(0xff7a2a, 0.18 * Math.sin(Math.PI * cure)).fillRect(0, 0, 320, 180);   // XG: the oven's glow
    // the casing on the back bench: a glint now and then; a ring round it when the keys have it
    const cs = this.casingAt();
    if (this.eggSel) { g.lineStyle(0.8, 0xffcf6b, 0.6 + 0.4 * Math.sin(this.t * 6)).strokeCircle(cs.x, cs.y, cs.r); }
    else if (!this.eggFound && this.t % 6 < 0.35) { const k = Math.sin(((this.t % 6) / 0.35) * Math.PI); g.lineStyle(0.4, 0xffffff, 0.8 * k).lineBetween(cs.x - 2 * k, cs.y - 5, cs.x + 2 * k, cs.y - 5).lineBetween(cs.x, cs.y - 5 - 2 * k, cs.x, cs.y - 5 + 2 * k); }
    // the stack: its rows (their rectangles are hullGuide's), whether it is symmetric and which plies break the mirror, and under the rows what the chosen one does
    const [sx0, sy0, sw, sh] = this.stackBox(), n = pm.plies.length, sym = symmetric(pm.plies), lay = this.stage === 'layup';
    g.fillStyle(INK, this.x3 ? 0.92 : 0.86).fillRoundedRect(sx0, sy0, sw, sh, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(sx0, sy0, sw, sh, 2);
    this.lab(sx0 + 2.5, sy0 + 1.5, `${lay ? 'LAYUP' : 'CURED'} · ${n} PLIES`, WHITE); this.lab(sx0 + sw - 2.5, sy0 + 1.5, sym ? 'SYMMETRIC' : 'NOT SYMMETRIC', sym ? GREEN : AMBER, 1, 0);
    pm.plies.forEach((a, i) => {
      const [rx, y, rw, rh] = stackRow(i), sel = lay && this.row === i && !this.eggSel, ym = y + rh / 2;
      g.fillStyle(sel ? 0x2a3c5a : 0x1a1e26, 0.95).fillRect(rx, y, rw, rh); if (sel) g.lineStyle(0.5, 0xffcf6b, 1).strokeRect(rx, y, rw, rh);
      // the ply's fibres, at its angle, in a little window
      const bx = rx + 2, by = y + 0.6, bw = 18, bh = rh - 1.2, an = (a * Math.PI) / 180; g.fillStyle(0x101114, 1).fillRect(bx, by, bw, bh); g.lineStyle(0.3, 0x8a929c, 1);
      for (let s = -14; s <= 14; s += 1.6) { const cx = bx + bw / 2 - Math.sin(an) * s, cy = by + bh / 2 + Math.cos(an) * s, c = this.clipSeg(cx - Math.cos(an) * 30, cy - Math.sin(an) * 30, cx + Math.cos(an) * 30, cy + Math.sin(an) * 30, bx, by, bw, bh); if (c) g.lineBetween(c[0], c[1], c[2], c[3]); }
      this.lab(rx + 22, ym, `${i + 1}`, DIM, 0, 0.5); this.lab(rx + 27, ym, `${a > 0 ? '+' : a < 0 ? '−' : ''}${Math.abs(a)}°`, sel ? AMBER : WHITE, 0, 0.5); if (sel) this.lab(rx + 40, ym, '◂ ▸', DIM, 0, 0.5);
      if (a !== pm.plies[n - 1 - i]) this.lab(rx + rw - 1.5, ym, `NOT LIKE PLY ${n - i}`, AMBER, 1, 0.5);
    });
    if (lay) {
      for (const [k, name] of [[n, '+ ADD A PLY'], [n + 1, 'CURE AND TEST ▸']] as [number, string][]) { const [rx, y, rw, rh] = stackRow(k), sel = this.row === k && !this.eggSel;
        g.fillStyle(sel ? 0x2a3c5a : 0x1a1e26, 0.95).fillRect(rx, y, rw, rh); if (sel) g.lineStyle(0.5, 0xffcf6b, 1).strokeRect(rx, y, rw, rh); this.lab(rx + 3, y + rh / 2, name, sel ? AMBER : WHITE, 0, 0.5); this.lab(rx + rw - 1.5, y + rh / 2, keyWords(k === n ? 'Space' : 'Enter'), DIM, 1, 0.5); }
      const r = this.rows()[this.row]; tipLine(g, this.tx.tip, sx0 + 2.5, stackRow(n + 2)[1] + 0.2, sw - 5, keyWords(stackTip(B, this.eggSel ? 'egg' : r === 'add' ? 'add' : r === 'cure' ? 'cure' : 'ply', this.row)));
    } else this.lab(sx0 + 4.5, stackRow(n)[1] + 3.2, 'TOP PLY IS 1 · RE-LAY TO CHANGE IT', DIM, 0, 0.5);
    // the checklist. Laying up it is a prediction (can the patch quiet this stack?), with the guides under it, which are not rules; cured, it is the panel now, with its level against the limit and its margin as bars
    const [cx0, cy0, cw0, ch0] = BOX.bchk;
    g.fillStyle(INK, this.x3 ? 0.92 : 0.86).fillRoundedRect(cx0, cy0, cw0, ch0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(cx0, cy0, cw0, ch0, 2);
    this.lab(cx0 + 2, cy0 + 1.3, lay ? 'CHECKLIST · PREDICTED FOR THIS STACK' : 'CHECKLIST · THE PANEL NOW', DIM);
    this.checks(g, cx0 + 2.5, cy0 + 6.4, cw0 - 5);
    const open = openLoop(pm);
    if (lay) {
      const hum = pm.modes(pm.plies, null).some((md) => Math.abs(md.f / B.hum - 1) < 0.08), y1 = cy0 + 18.6;
      g.lineStyle(0.3, 0x3a4658, 1).lineBetween(cx0 + 2.5, y1 - 0.9, cx0 + cw0 - 2.5, y1 - 0.9); this.lab(cx0 + 2.5, y1, 'GUIDES: NOT SCORED, BUT EACH ONE HELPS', '#6c7a90');
      const guide = (k: number, ok: boolean, a: string, b: string) => { const y = y1 + 5 + k * 5.3; if (ok) mark(g, cx0 + 4.4, y + 1.9, true); else g.fillStyle(0xffcf6b, 1).fillCircle(cx0 + 4.4, y + 1.9, 0.9); this.lab(cx0 + 7.5, y, a, ok ? WHITE : AMBER); this.lab(cx0 + cw0 - 2.5, y, b, DIM, 1, 0); };
      guide(0, open <= OPEN_OK, `OPEN LOOP ${open.toFixed(1)} dB`, `${OPEN_OK} or less is a safe start`);
      guide(1, sym, sym ? 'SYMMETRIC' : 'NOT SYMMETRIC', 'or a real panel warps');
      guide(2, n === 6, `${n} PLIES`, 'six is the sweet spot');
      guide(3, !hum, hum ? 'A MODE ON THE HUM' : 'NO MODE ON THE HUM', hum ? 'loud until the patch calms it' : '');
    } else {
      const T0 = B.target, gm = pm.margin(), live = pm.loop.on && pm.loop.gain > 0, y1 = cy0 + 24.2, bx = cx0 + 20, bw = cw0 - 24, d0 = T0 - 6, px = (db: number) => bx + bw * clamp((db - d0) / 26, 0, 1);
      g.lineStyle(0.3, 0x3a4658, 1).lineBetween(cx0 + 2.5, y1 - 1.2, cx0 + cw0 - 2.5, y1 - 1.2);
      // the level: green up to the limit, red past it; the panel now (the white mark), and with the patch off (the faint one)
      this.lab(cx0 + 2.5, y1, 'LEVEL', DIM); g.fillStyle(0x1f4a2c, 1).fillRect(bx, y1 + 0.5, px(T0) - bx, 2.8); g.fillStyle(0x4a2420, 1).fillRect(px(T0), y1 + 0.5, bx + bw - px(T0), 2.8);
      g.fillStyle(0xffffff, 0.45).fillRect(px(open) - 0.3, y1, 0.6, 3.8); { const x = px(L === Infinity ? 999 : L); g.fillStyle(L <= T0 ? 0x7fe08a : 0xff7a5c, 1).fillRect(x - 0.7, y1 - 0.4, 1.4, 4.6); }
      this.lab(px(T0), y1 + 4.3, `LIMIT ${T0}`, GREEN, 0.5, 0); this.lab(Math.min(px(open), cx0 + cw0 - 10), y1 + 4.3, 'PATCH OFF', '#6c7a90', 0.5, 0);
      // the margin: the gain there is to spare before a squeal, with a tick at what three stars want
      const y2 = y1 + 11.4, mx = (db: number) => bx + bw * clamp(db / 12, 0, 1);
      this.lab(cx0 + 2.5, y2, 'MARGIN', DIM); g.fillStyle(0x2a3040, 1).fillRect(bx, y2 + 0.5, bw, 2.8);
      if (live && gm > 0) g.fillStyle(gm >= B.stars.gm3 ? 0x7fe08a : 0xffb347, 1).fillRect(bx, y2 + 0.5, mx(gm) - bx, 2.8);
      g.fillStyle(0xffffff, 0.9).fillRect(mx(B.stars.gm3) - 0.3, y2 - 0.3, 0.6, 4.4); this.lab(mx(B.stars.gm3) + 1.2, y2 + 4.3, `3 STARS: ${B.stars.gm3} dB OR MORE`, DIM, 0, 0); this.lab(bx, y2 + 4.3, 'SQUEAL', '#6c7a90', 0, 0);
    }
    // the spectrum: laying up, the pitches the stack will ring at and its level with the patch off; cured, the patch off (faint dashes) and the panel as it is now
    const [bx0, by0, bw0, bh0] = BOX.bspec;
    g.fillStyle(INK, this.x3 ? 0.92 : 0.86).fillRoundedRect(bx0, by0, bw0, bh0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(bx0, by0, bw0, bh0, 2);
    const fx = (f: number) => bx0 + 4 + (Math.log(f / 20) / Math.log(30)) * (bw0 - 8), base = by0 + bh0 - 6.5, fy = (db: number) => base - clamp((db - (B.ref - 70)) / 80, 0, 1) * (bh0 - 19);
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(fx(20), base, fx(600), base);
    for (const f of [50, 100, 200, 400]) this.lab(fx(f), base + 1.0, String(f), DIM, 0.5, 0); this.lab(bx0 + bw0 - 2, base + 1.0, 'HZ', DIM, 1, 0);
    const onHum = (!loop || cure >= 0) && ms.some((md) => Math.abs(md.f / B.hum - 1) < 0.08);   // a mode on the hum is loud until the patch damps it: information, not a rule
    this.dash(g, fx(B.hum), by0 + 11, fx(B.hum), base, 0xc79bff, 0.6, 0.9); this.lab(fx(B.hum) + 1, by0 + 6.4, `SHAKER’S HUM ${B.hum}`, '#c79bff'); if (onHum) this.lab(fx(B.hum) - 1.5, by0 + 6.4, 'A MODE ON THE HUM: LOUD', AMBER, 1, 0);   // amber, as in the guides: loud until the patch calms it
    if (!loop || cure >= 0) {
      this.lab(bx0 + 2.5, by0 + 1.3, `OPEN LOOP (PATCH OFF): ${open.toFixed(1)} dB`, open <= OPEN_OK ? GREEN : WHITE); this.lab(bx0 + bw0 - 2.5, by0 + 1.3, 'WHERE IT WILL RING', DIM, 1, 0);
      for (const md of pm.modes(pm.plies, null)) { if (md.f < 20 || md.f > 600) continue; const near = Math.abs(md.f / B.hum - 1) < 0.08, x = fx(md.f), hgt = 6 + 16 * clamp(Math.abs(md.w) / Math.abs(ms[0].w || 1), 0, 1);
        g.lineStyle(near ? 1.4 : 1, near ? 0xffb347 : 0x7fd4ff, 1).lineBetween(x, base, x, base - hgt); }
    } else {
      this.lab(bx0 + 2.5, by0 + 1.3, `PANEL NOW: ${L === Infinity ? 'SQUEALING' : dB(L, B.target) + ' dB'}`, L <= B.target ? GREEN : RED); this.lab(bx0 + bw0 - 9, by0 + 1.3, 'FAINT DASHES: PATCH OFF', DIM, 1, 0);   // clear of the coach's NEXT tab on the patch's first row
      const fs: number[] = []; for (let f = 20; f <= 600; f *= 1.025) fs.push(f);
      const s0 = pm.spectrum(fs, pm.modes(pm.plies, null)), s1 = pm.spectrum(fs, ms.map((m) => ({ ...m, zeta: Math.max(m.zeta, 0.002) })));
      g.lineStyle(0.5, 0xffffff, 0.35); fs.forEach((f, k) => { if (k % 2 === 0 && k + 1 < fs.length) g.lineBetween(fx(f), fy(s0[k]), fx(fs[k + 1]), fy(s0[k + 1])); });
      g.lineStyle(0.9, this.squealT >= 0 ? 0xff5a3a : 0x5fe07a, 1); g.beginPath(); fs.forEach((f, k) => (k ? g.lineTo(fx(f), fy(s1[k])) : g.moveTo(fx(f), fy(s1[k])))); g.strokePath();
      if (this.squealT >= 0) { const sq = pm.squeal(); if (sq) { const x = fx(clamp(sq.f, 20, 600)); g.lineStyle(1.6, 0xff3a2a, 0.6 + 0.4 * Math.sin(this.t * 30)).lineBetween(x, by0 + 11, x, base); tag(this.pen, clamp(x + 2.5, bx0 + 4, bx0 + bw0 - 18), by0 + 13, 'SQUEAL', RED, 0, 0.5); } }
    }
    // the patch's rows: only once the panel is cured. SIGN IT OFF turns green when the panel can be signed off
    if (!loop) return;
    const [lx, ly, lw, lh] = BOX.loop;
    g.fillStyle(INK, this.x3 ? 0.92 : 0.86).fillRoundedRect(lx, ly, lw, lh, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(lx, ly, lw, lh, 2);
    this.lab(lx + 2.5, ly + 1.3, 'THE PATCH', WHITE); this.lab(lx + lw - 2.5, ly + 1.3, keyWords('↑ ↓ choose · ← → change'), DIM, 1, 0);
    const gj = gainStep(B.gainMax, pm.loop.gain), items: [string, string][] = [['GAIN', gj ? '+' + (gj * GAIN_DB).toFixed(1) + ' dB' : 'ZERO'], ['PHASE', `${pm.loop.phase > 0 ? '+' : pm.loop.phase < 0 ? '−' : ''}${Math.abs(pm.loop.phase)}°`], ['LOOP', pm.loop.on ? 'ON' : 'OFF'], ['RE-LAY THE PANEL', 'Space'], ['SIGN IT OFF ▸', 'Enter']];
    items.forEach(([name, v], k) => {
      const [rx, y, rw, rh] = loopRow(k), sel = this.row === k && !this.eggSel, ym = y + rh / 2, go = k === 4 && L <= B.target;
      if (go) g.fillStyle(0x2f7a3e, 0.95).fillRoundedRect(rx, y, rw, rh, 1.5);
      if (sel) { if (!go) g.fillStyle(0x2a3c5a, 0.95).fillRoundedRect(rx, y, rw, rh, 1.5); g.lineStyle(0.5, 0xffcf6b, 1).strokeRoundedRect(rx, y, rw, rh, 1.5); }
      this.lab(rx + 2.5, ym, name, sel ? AMBER : WHITE, 0, 0.5);
      if (k < 3) this.lab(rx + 22, ym, v, k === 2 ? (pm.loop.on ? GREEN : DIM) : WHITE, 0, 0.5); else this.lab(rx + rw - 2, ym, keyWords(v), sel || go ? WHITE : DIM, 1, 0.5);
      if (k === 0) { g.fillStyle(0x2a3040, 1).fillRect(rx + 48.5, ym - 1, rw - 53, 2); g.fillStyle(0x7fd4ff, 1).fillRect(rx + 48.5, ym - 1, ((rw - 53) * gj) / GAIN_STEPS, 2); }
      if (k === 1) { const cx = rx + rw - 8.5, a = (pm.loop.phase * Math.PI) / 180; g.lineStyle(0.4, 0xffffff, 0.4).strokeCircle(cx, ym, 3.1); g.lineStyle(0.9, 0x7fd4ff, 1).lineBetween(cx, ym, cx + Math.cos(a) * 3.1, ym - Math.sin(a) * 3.1); }
      if (k === 2) this.lab(rx + rw - 2, ym, keyWords('Space'), sel ? WHITE : DIM, 1, 0.5);
    });
    tipLine(g, this.tx.tip, lx + 2.5, loopRow(items.length)[1] + 0.2, lw - 5, keyWords(loopTip(B, this.row, this.eggSel)));   // what the chosen row does
    void lh;
  }
  /** A segment clipped to a box (Liang–Barsky), or null. */
  clipSeg(x1: number, y1: number, x2: number, y2: number, bx: number, by: number, bw: number, bh: number): [number, number, number, number] | null {
    let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
    for (const [p, q] of [[-dx, x1 - bx], [dx, bx + bw - x1], [-dy, y1 - by], [dy, by + bh - y1]]) { if (p === 0) { if (q < 0) return null; continue; } const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; } }
    return [x1 + dx * t0, y1 + dy * t0, x1 + dx * t1, y1 + dy * t1];
  }
  /** For checking by hand: the picture with the HUD over it, as a JPEG data URL. */
  shot(): Promise<string> {
    if (this.x3) return this.x3.shot();
    return new Promise((done) => (this.game.renderer as any).snapshot((img: HTMLImageElement) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d')!.drawImage(img, 0, 0); done(c.toDataURL('image/jpeg', 0.9)); }));
  }
}
/** The mounts' transmissibility for an engine source at a speed (the sound's drive). */
function transmitOf(m: HullModel, s: Source, rpm: number) { const mt = m.sp.mounts[m.fix.mount]; if (!mt || !mt.f) return 1; const r = m.freq(s, rpm) / mt.f, z = 2 * mt.zeta * r; return Math.sqrt((1 + z * z) / ((1 - r * r) ** 2 + z * z)); }
void held;
