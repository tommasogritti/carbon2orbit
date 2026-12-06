import Phaser from 'phaser';
import { W, H, T, held, just, finish, cam, xgOn, hifiOn, who, save } from '../core';
import { snd, music, stopLoops } from '../audio';
import type { LevelDef } from '../content';
import { D, drawPeter, drawPeterBack } from '../art';
import { hifi, HiFi, texAt } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { HullModel, HullSpec, HullFix, Loop, PanelModel, PanelBench, Source, ANGLES, transmit, GAIN_STEPS, GAIN_DB, gainAt, gainStep, copyFix, clamp } from '../hull/model';
import { shedBg, turnBg, benchBg, engineArt, poolsArt, shadeArt, ENGINE_BOX, sx, sy, CUT, FLOOR, PLATE } from '../hull/view2d';
import { Resonators } from '../hull/sound';
import { PointerTool } from './pointer';
import { Hull3D } from './hull3d';

const AUTO = new URLSearchParams(location.search).has('auto');
type Gfx = Phaser.GameObjects.Graphics; type Txt = Phaser.GameObjects.Text; type Img = Phaser.GameObjects.Image;
const AMBER = '#ffcf6b', DIM = '#9fb0c8', GREEN = '#7fe08a', RED = '#ff7a5c', INK = 0x0a0e14;
/** The HUD's boxes, in screen units: act one's Campbell plot, spectrum, cabin trace and tools; act two's stack, spectrum and loop. */
const BOX = {
  camp: [212, 15, 104, 84], spec: [5, 113, 101, 62], trace: [212, 101, 104, 36], tools: [110, 113, 98, 62],   // the trace sits under the plot, on its speed axis
  stack: [5, 15, 92, 160], bspec: [104, 124, 104, 52], loop: [212, 124, 104, 52],
} as const;
/** The sources are told apart by line style, not hue (the hues are the panels'): the engine solid, the propeller long dashes, the generator dotted. */
const SRC_COL: Record<string, number> = { engine: 0xf2f4f8, prop: 0xf2f4f8, gen: 0x9aa6b8 };
const MOUNT_COL = 0xffcf6b;
const PANEL_COL = [0x7fd4ff, 0xffd166, 0xff8a5c, 0x8fe388, 0xe59bff, 0x6fe3d0, 0xffa0b4, 0xb0c4ff];
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const TOOLS = ['STIFFENER', 'DAMPING TILE', 'TAKE OFF', 'MOUNTS', 'GENERATOR', 'RUN UP', 'GO ON ▸'] as const;   // GO ON shows once a run-up has passed
const ROW = 7.4;   // the tools' row pitch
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
  def!: LevelDef; p!: ResonanceParams; hm!: HullModel; pm!: PanelModel;
  hf?: HiFi; x3?: Hull3D; ptr?: PointerTool; snd?: Resonators; snd2?: Resonators;
  act: 'hull' | 'turn' | 'bench' = 'hull'; t = 0; ended = false; coach = 0; said = new Set<string>(); call = ''; callT = -9;
  bg: Img[] = []; world!: Gfx; hud!: Gfx; tx: Record<string, Txt> = {}; peter!: Img; labels: Txt[] = []; toolTx: Txt[] = []; rowTx: Txt[] = [];
  // act one
  sensor = 0; sxNow = 0; sensAt: [number, number] = [0, 0]; measured: number[] = []; dwell = 0; tool = 0; rpm = 700; sweep = -1; trace: number[] = []; last: number[] = []; runs = 0; result?: { db: number; rpm: number }; s1 = 0; held2 = 0;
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

  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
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
      note: 'The Campbell plot: frequency up, engine speed along. Each panel you have measured is a flat line at its mode; the engine’s and propeller’s orders are rays from the corner; the generator’s are flat lines. A mode crossing a ray inside the shaded speeds rings there (a circle; filled red when it is loud in the cabin). A stiffener raises a mode, a tile damps it, soft mounts cut what the engine’s orders put into the hull above about 1.4 times their own frequency, but ring where the first order crosses them; the very soft ones carry the generator too, on a raft; and the generator gives the owner’s choice of 50 or 60 Hz power. Each fix adds weight. Three stars: the cabin under the target all the way through, with ' + this.p.hull.stars.kg3 + ' kg or less.',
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
    // what is loudest at the loudest speed: a panel driven by a source, the engine through its feet, or its airborne noise
    let best = 0, what = '';
    const consider = (e: number, s: string) => { if (e > best) { best = e; what = s; } };
    consider((sp.air * (r.rpm / sp.rpm[1]) ** 1.5) ** 2, 'air');
    for (const s of sp.sources) {
      sp.panels.forEach((_, i) => consider((m.part(i, s, r.rpm) * sp.panels[i].cab) ** 2, `${i}|${s.id}`));
      if (s.kind === 'engine') consider((m.force(s, r.rpm) * transmit(m.freq(s, r.rpm), mt) * m.bedNow()) ** 2, `bed|${s.id}`);
    }
    let diag: string;
    const [a, b] = what.split('|'), src = sp.sources.find((s) => s.id === b);
    if (what === 'air') diag = 'Most of what is left is the engine’s own noise through the bulkhead, which no fix here touches: you are close to as quiet as it gets.';
    else if (a === 'bed') diag = fx.mount === 0
      ? `Most of it is ${srcName(src!)} at ${Math.round(m.freq(src!, r.rpm))} Hz, coming straight through the engine’s feet into the hull. Bolted down, only a stiffer seat (stiffeners on the floors under the engine) and a lot of weight help: try MOUNTS.`
      : `Most of it is the engine rocking on its ${mt.name.toLowerCase()}, driven by ${srcName(src!)} near their own ${mt.f} Hz: softer mounts move that boom below the band, firmer ones shake less but isolate less.`;
    else {
      const i = +a, pn = sp.panels[i], q = m.panel(i), f = m.freq(src!, r.rpm), seen = this.measured.includes(i);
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
    const notes = [!sym ? 'It is not symmetric, so a real one would warp as it cures: mirror the top half in the bottom half.' : '', pl.length !== 6 ? `It has ${pl.length} plies: six is the sweet spot (thinner is floppy, thicker the patch moves it less).` : '', onHum ? 'A mode sits on the shaker’s hum (the red tick): turn a ply to move it off.' : ''].filter(Boolean).join(' ');
    return [
      () => ({ title: 'The open-loop guide', text: `The spectrum’s title is this stack’s level with the loop off: now <b>${open.toFixed(1)} dB</b>. The patch takes about 14 dB off that, and the target is ${B.target}, so the lower it is the easier: green (66 dB or less) is a safe start, and a little over can still make it. ${notes || 'This stack is symmetric, six plies, and clear of the hum: turn plies and watch the number.'}` }),
      () => ({ title: 'Which way to turn them', text: 'A ply along the panel (0°) stiffens it lengthways, across (90°) widthways, ±45° against twisting, and the outer plies count most. Turn the outer plies first: they move the number most. Each change shows at once in the spectrum’s title.' }),
      () => { const pp = plan().plies; return { title: 'A stack that works', text: `<b>${pp.map((a) => (a > 0 ? '+' : '') + a + '°').join(' · ')}</b>, top to bottom (${pm.level(pm.modes(pp, null)).toFixed(1)} dB open loop). Then Enter cures it, and the loop’s hints take over.` }; },
    ];
  }
  loopHints() {
    const B = this.p.bench, pm = this.pm, lp = pm.loop, L = pm.level(), gm = pm.margin();
    // the best the cured stack can do on the knob's grid: three stars if it can, then the widest margin
    let bestK = -1e9, best: { phase: number; j: number; st: number; gm: number; L: number } | undefined;
    for (let ph = -180; ph < 180; ph += 15) for (let j = 1; j <= GAIN_STEPS; j++) {
      const l = { gain: gainAt(B.gainMax, j), phase: ph, on: true }, st = pm.stars(pm.plies, l); if (!st) continue;
      const g = pm.margin(l), k = st * 1000 + Math.min(g, 30) * 10; if (k > bestK) { bestK = k; best = { phase: ph, j, st, gm: g, L: pm.level(pm.modes(pm.plies, l)) }; }
    }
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
    Object.assign(this, { act: 'hull', t: 0, ended: false, coach: AUTO || save.done[d.def.id] ? 0 : 1, said: new Set(), call: '', callT: -9, bg: [], tx: {}, labels: [], toolTx: [], rowTx: [],
      sensor: 3, measured: [], dwell: 0, tool: 0, rpm: d.def.params.hull.range[0], sweep: -1, trace: [], last: [], runs: 0, result: undefined, s1: 0, held2: 0, turnT: 0,
      stage: 'layup', row: 0, cured: null, squealT: -1, tripped: 0, s2: 0, signT: -1, cureT: -1, queue: [], botT: 0, x3: undefined, hf: undefined,
      eggFound: false, eggSel: false, passed: '', modeY: [], dtNow: 0, engImg: undefined, pools: [], glow: undefined });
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
    const plate = who(this, this.def, 4, 4); if (this.hf) this.hf.hud(...plate);
    this.say(AUTO ? 'Surveying the hull' : 'Enter runs the engine up through its speeds: watch the cabin’s level', 99);
    if (AUTO) this.planHull();
    (window as any).__hull = this;
  }

  // ------------------------------------------------------------------ the HUD
  buildHud() {
    const f = (x: number, y: number, s: string, col = '#ffffff', size = 3.6, wt = '700') => T(this, x, y, s, col, size, wt).setDepth(52);
    this.hud = this.add.graphics().setDepth(50);
    const t = this.tx;
    t.call = f(208, 4.5, '', AMBER, 4.6, '600').setOrigin(0.5, 0).setStroke('#000000', 1.4).setWordWrapWidth(196).setAlign('center');   // clear of the name plate at the top left
    t.campT = f(BOX.camp[0] + 2, BOX.camp[1] + 1.5, 'CAMPBELL PLOT', '#ffffff', 3.2); t.campX = f(this.cX(1000), BOX.camp[1] + BOX.camp[3] - 4.0, 'RPM', DIM, 3.0).setOrigin(0.5, 0); t.campY = f(BOX.camp[0] + 2, BOX.camp[1] + 6, 'HZ', DIM, 3.0);
    t.specT = f(BOX.spec[0] + 2, BOX.spec[1] + 1.5, '', '#ffffff', 3.0); t.specX = f(BOX.spec[0] + BOX.spec[2] - 2, BOX.spec[1] + BOX.spec[3] - 4.0, 'HZ', DIM, 3.0).setOrigin(1, 0);
    t.trT = f(BOX.trace[0] + 2, BOX.trace[1] + 1.2, '', '#ffffff', 3.0); t.trX = f(this.cX(1000), BOX.trace[1] + BOX.trace[3] - 4.0, 'RPM', DIM, 3.0).setOrigin(0.5, 0);
    t.trTarget = f(0, 0, 'TARGET', GREEN, 3.0).setOrigin(1, 1);
    t.weight = f(BOX.tools[0] + 2, BOX.tools[1] + BOX.tools[3] - 7.6, '', '#ffffff', 3.0);
    for (let i = 0; i < 8; i++) this.toolTx.push(f(0, 0, '', '#ffffff', 3.2));
    for (let i = 0; i < 64; i++) this.rowTx.push(f(0, 0, '', '#ffffff', 3.2));
    for (let i = 0; i < 70; i++) this.labels.push(f(0, 0, '', '#ffffff', 3.0).setOrigin(0.5, 0.5));
    t.big = f(160, 80, '', '#ffffff', 8, '700').setOrigin(0.5).setStroke('#000000', 2);
    t.cap = f(160, 150, '', '#ffffff', 5, '600').setOrigin(0.5).setStroke('#000000', 1.6).setWordWrapWidth(280).setAlign('center');
    t.name = f(0, 0, '', '#ffffff', 3.2).setOrigin(0.5, 1).setStroke('#000000', 1);
  }
  hudList() { return [this.hud, ...Object.values(this.tx), ...this.toolTx, ...this.rowTx, ...this.labels]; }
  say(s: string, hold = 4) { this.call = s; this.callT = this.t + hold; }
  once(key: string, s: string, hold = 4.5, sound?: () => void) { if (this.said.has(key)) return; this.said.add(key); this.say(s, hold); sound?.(); }

  // ------------------------------------------------------------------ the loop
  update(_t: number, dms: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, dms / 1000); this.t += dt; this.dtNow = dt;
    const ix = (just('right') ? 1 : 0) - (just('left') ? 1 : 0), iy = (just('down') ? 1 : 0) - (just('up') ? 1 : 0), ptr = this.ptr!;
    ptr.keys(ix, iy); const tap = ptr.tap();
    if (AUTO) this.bot(dt);
    if (this.act === 'hull') this.stepHull(dt, AUTO ? 0 : ix, AUTO ? 0 : iy, !AUTO && just('a'), !AUTO && just('b'), AUTO ? false : tap);
    else if (this.act === 'turn') this.stepTurn(dt, !AUTO && (just('a') || just('b') || tap));
    else this.stepBench(dt, AUTO ? 0 : ix, AUTO ? 0 : iy, !AUTO && just('a'), !AUTO && just('b'), AUTO ? false : tap);
    this.draw();
  }

  // ------------------------------------------------------------------ act one: the hull
  /** Move the accelerometer by one panel, or to panel i. */
  moveSensor(d: number, to?: number) {
    const n = this.p.hull.panels.length, i = to ?? (this.sensor + d + n) % n;
    if (i === this.sensor) return; this.sensor = i; this.dwell = 0; snd.move();
  }
  /** Fit the chosen fix (or change mounts, generator; run up; or go on, once a run-up has passed). */
  useTool(k = this.tool) {
    const sp = this.p.hull, fx = this.hm.fix, i = this.sensor, pn = sp.panels[i];
    if (k === 6) { if (this.canGoOn()) this.toTurn(); else snd.deny(); return; }
    if (this.sweep >= 0 && k !== 5) return void snd.deny();
    const next = copyFix(fx);
    if (k === 0 || k === 1) {
      const key = k === 0 ? 'stiff' : 'tile';
      if (next[key][i] >= pn.max) { snd.deny(); return void this.say(`No room for another ${k === 0 ? 'stiffener' : 'tile'} on the ${pn.name.toLowerCase()}`, 3); }
      next[key][i]++;
    } else if (k === 2) {
      if (next.tile[i] > 0) next.tile[i]--; else if (next.stiff[i] > 0) next.stiff[i]--; else { snd.deny(); return void this.say(`Nothing fitted on the ${pn.name.toLowerCase()}`, 3); }
    } else if (k === 3) next.mount = (fx.mount + 1) % sp.mounts.length;
    else if (k === 4) next.gen = 1 - fx.gen;
    else return void this.runUp();
    const w = this.hm.weight(next);
    if (w > sp.budget + 1e-9) { snd.deny(); return void this.say(`Over the owner’s budget: ${Math.round(w)} of ${sp.budget} kg`, 3.5); }
    this.hm.fix = next; snd.select();
    if (k === 3) { const mt = sp.mounts[next.mount]; this.say(`${mt.name}${mt.f ? `: the engine now rides at ${mt.f} Hz${mt.raft ? ', and the generator with it' : ''}` : ''}`, 3.5); }
    if (k === 4) this.say(`Generator at ${sp.gen[next.gen]} rpm (${next.gen ? 60 : 50} Hz)`, 3);
    if (this.coach === 4 && k <= 4) { this.coach = 5; this.say('Now Enter: run it up again and see what changed', 5); }
  }
  /** A run-up has passed and nothing has changed since: the player may go on. */
  canGoOn() { return this.sweep < 0 && this.passed !== '' && this.passed === JSON.stringify(this.hm.fix); }
  /** How many tool rows show: GO ON only once it can be used. */
  nTools() { return this.canGoOn() ? TOOLS.length : TOOLS.length - 1; }
  runUp() {
    if (this.sweep >= 0) return;
    this.sweep = 0; this.trace = []; this.result = undefined; snd.select(); this.runs++;
    this.say(`Running up: ${this.p.hull.range[0]} to ${this.p.hull.range[1]} rpm`, SWEEP);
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
    if (this.dwell > 1.1 && !this.measured.includes(this.sensor)) {
      this.measured.push(this.sensor); snd.tick();
      if (this.coach === 2) { this.coach = 3; this.say(`Its mode, ${Math.round(this.hm.panel(this.sensor).f)} Hz, is a line on the plot now. Where it crosses a ray inside the shaded speeds, it rings`, 6); }
    }
    // the run-up
    if (this.sweep >= 0) {
      this.sweep += dt; const k = clamp(this.sweep / SWEEP, 0, 1); this.rpm = lo + (hi - lo) * k;
      const bin = Math.round(k * 110); while (this.trace.length <= bin) this.trace.push(this.hm.level(lo + (hi - lo) * (this.trace.length / 110)));
      if (k >= 1) this.endRun();
    } else if (this.held2 > 0) { this.held2 -= dt; }
    // the coach, on a first play: each step waits for the player
    if (this.coach === 1 && this.runs > 0 && this.sweep < 0) { this.coach = 2; this.say('Those peaks are resonances. Move the accelerometer ← → onto a panel to measure its mode', 7); }
    if (this.coach === 3 && this.t > this.callT) { this.coach = 4; this.say('Choose a fix with ↑ ↓ and fit it with Space: a stiffener moves a mode up, a tile damps it', 7); }
    this.soundHull();
  }
  endRun() {
    const sp = this.p.hull; this.sweep = -1; this.last = this.trace.slice();
    const r = (this.result = this.hm.worst()), w = this.hm.weight();
    this.rpm = r.rpm;   // the engine is held where it was loudest, so the spectrum shows what rings there
    if (r.db <= sp.target + 1e-9 && w <= sp.budget) {
      this.s1 = this.hm.stars(); this.passed = JSON.stringify(this.hm.fix); this.tool = 6; snd.power();
      // it never moves on by itself (only the bot does): GO ON, or lighten it and run up again
      this.say(`Under ${sp.target} dB all the way, with ${Math.round(w)} kg added. ${this.s1 === 3 ? 'Space: GO ON ▸' : `Three stars want ${sp.stars.kg3} kg or less: lighten it and run up again, or GO ON ▸`}`, 7);
      if (AUTO) this.time.delayedCall(600, () => this.toTurn());
    } else {
      snd.dud(); this.passed = '';
      let peaks = 0; this.last.forEach((db, k) => { if (db > sp.target && !(k && this.last[k - 1] > sp.target)) peaks++; });   // the headline barely moves per fix: the count of peaks does
      let s = `Loudest ${r.db.toFixed(0)} dB at ${Math.round(r.rpm)} rpm; peaks over the ${sp.target} dB target: ${peaks}. The engine is held there`;
      // the engine's own orders reach the hull through its feet: bolted down, only a stiffer seat and a lot of weight get there
      if (this.runs >= 2 && this.hm.fix.mount === 0 && !this.said.has('mounts')) { this.said.add('mounts'); s = `${r.db.toFixed(0)} dB, ${peaks} peak${peaks === 1 ? '' : 's'} over. The engine’s own orders come in through its feet: try MOUNTS`; this.tool = 3; }
      this.say(s, 7);
    }
  }
  click(x: number, y: number) {
    const sp = this.p.hull;
    // a panel in the cut-away
    for (let i = 0; i < sp.panels.length; i++) { const [px, py, pw, ph] = this.prect(i); if (x >= px - 2 && x <= px + pw + 2 && y >= py - 2 && y <= py + ph + 2) return void this.moveSensor(0, i); }
    // a tool (GO ON among them, once a run-up has passed)
    const [tx, ty, tw] = BOX.tools; for (let k = 0; k < this.nTools(); k++) { const ry = ty + 2 + k * ROW; if (x >= tx && x <= tx + tw && y >= ry && y < ry + ROW) { this.tool = k; return void this.useTool(k); } }
    this.drag(x, y);
  }
  /** Hold the engine at the speed under the pointer, on the plot or the trace (they share the speed axis). */
  drag(x: number, y: number) {
    const sp = this.p.hull, [cx, cy, cw, ch] = BOX.camp, [, ty, , th] = BOX.trace;
    if (x >= cx && x <= cx + cw && ((y >= cy && y <= cy + ch) || (y >= ty && y <= ty + th))) this.rpm = clamp(this.campX2rpm(x), sp.range[0], sp.range[1]);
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
    this.say(AUTO ? 'Laying up the panel' : this.coach ? 'A carbon panel to quiet. Each ply’s angle sets its stiffness: ← → turns the chosen ply, Enter cures and taps it' : 'Lay the panel up, cure and tap it, then quiet it with the patch', AUTO ? 3 : 8);
    if (AUTO) this.planBench();
  }

  // ------------------------------------------------------------------ act two: the bench
  rows(): string[] { return this.stage === 'layup' ? [...this.pm.plies.map((_, i) => 'ply' + i), 'add', 'cure'] : ['gain', 'phase', 'loop', 'relay', 'sign']; }
  stepBench(dt: number, ix: number, iy: number, a: boolean, b: boolean, tap: boolean) {
    const B = this.p.bench, pm = this.pm, rows = this.rows();
    if (this.cureT >= 0) this.cureT += dt;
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
    if (sq) { if (this.squealT < 0) { this.squealT = 0; snd.alarm(); if (this.coach) this.once('squeal', 'Squeal: that mode has lost its damping. Change the phase, or lower the gain', 6); } this.squealT += dt;
      if (this.squealT > 1.4) { pm.loop.on = false; this.squealT = -1; this.tripped++; snd.powerdown(); this.say(`The amplifier tripped: the ${Math.round(sq.f)} Hz mode squealed. Loop off`, 5); } }
    else this.squealT = -1;
    if (this.signT >= 0) { this.signT += dt; if (this.signT > (AUTO ? 0.8 : 2.2)) this.end(); }
    this.soundBench(sq?.f);
    void B;
  }
  adjust(d: number) {
    const pm = this.pm, B = this.p.bench, r = this.rows()[this.row];
    if (this.stage === 'layup') {
      if (!r.startsWith('ply')) return;
      const i = +r.slice(3), k = ANGLES.indexOf(pm.plies[i]); pm.plies[i] = ANGLES[(k + d + 4) % 4]; snd.move();
    } else if (r === 'gain') { pm.loop.gain = gainAt(B.gainMax, clamp(gainStep(B.gainMax, pm.loop.gain) + d, 0, GAIN_STEPS)); snd.tick(); }   // the knob turns in 1.5 dB steps
    else if (r === 'phase') { pm.loop.phase = ((pm.loop.phase + d * 15 + 540) % 360) - 180; snd.tick(); }
  }
  press() {
    const pm = this.pm, B = this.p.bench, r = this.rows()[this.row];
    if (this.stage === 'layup') {
      if (r === 'add') { if (pm.plies.length >= B.plies[1]) { snd.deny(); return void this.say(`${B.plies[1]} plies is as thick as this panel goes`, 3); } pm.plies.push(0); snd.select(); }
      else if (r === 'cure') this.cure();
      else { if (pm.plies.length <= B.plies[0]) { snd.deny(); return void this.say(`It needs at least ${B.plies[0]} plies`, 3); } pm.plies.splice(+r.slice(3), 1); snd.select(); this.row = Math.min(this.row, pm.plies.length - 1); }
    } else if (r === 'gain' || r === 'phase') this.adjust(1);
    else if (r === 'loop') { pm.loop.on = !pm.loop.on; snd.select(); if (pm.loop.on && this.coach) this.once('loopon', 'Loop on. The controller is late, so lead it: try phases past +90° towards 180°. Then find the gain: too little does nothing, too much eats the margin', 8); }
    else if (r === 'relay') { this.stage = 'layup'; this.row = pm.plies.length + 1; pm.loop.on = false; snd.select(); }
    else if (r === 'sign') this.signOff();
  }
  cure() {
    if (this.stage !== 'layup') return;
    this.cured = this.pm.plies.slice(); this.stage = 'loop'; this.row = 0; this.cureT = 0; this.eggSel = false; snd.pickup();   // bagged, into the oven, out (0.8 s)
    const ms = this.pm.modes(this.pm.plies, null);
    if (this.pm.plies.length <= 4) this.once('floppy', 'Four plies is too floppy: re-lay it and add plies', 6);
    else this.say(`Cured and tapped: its first modes are ${ms.slice(0, 3).map((m) => Math.round(m.f)).join(', ')} Hz. The dashed line is the shaker’s hum`, 6);
    if (this.coach) this.time.delayedCall(6200, () => { if (this.stage === 'loop') this.once('loop', 'Now the patch: ↑ ↓ to LOOP, Space turns it on; then the gain and the phase', 6); });
  }
  signOff() {
    const pm = this.pm, B = this.p.bench, L = pm.level();
    if (this.signT >= 0) return;
    if (this.stage !== 'loop') return void this.say('Cure and test it first (Enter)', 3);
    if (!(L <= B.target)) { snd.deny(); return void this.say(`${L === Infinity ? 'It is squealing' : `${L.toFixed(1)} dB`}: over the ${B.target} dB target`, 4); }
    this.s2 = pm.stars(); this.signT = 0; snd.power();
    this.say(`Signed off: ${L.toFixed(1)} dB, ${pm.plies.length} plies, gain margin ${pm.margin() === Infinity ? 'unlimited' : pm.margin().toFixed(1) + ' dB'}`, 6);
  }
  rowAt(x: number, y: number) {
    const [bx, by, bw] = BOX.stack, n = this.rows().length;
    if (this.stage === 'layup') { if (x < bx || x > bx + bw) return -1; for (let i = 0; i < n; i++) { const ry = this.rowY(i); if (y >= ry - 0.5 && y < ry + 7.5) return i; } return -1; }
    const [lx, ly, lw] = BOX.loop; if (x < lx || x > lx + lw) return -1; for (let i = 0; i < n; i++) { const ry = ly + 9 + i * 8.2; if (y >= ry && y < ry + 8.2) return i; } return -1;
  }
  rowY(i: number) { return BOX.stack[1] + 12 + i * 8.2; }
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
    const g = this.hud, w = this.world; g.clear(); w.clear(); this.glow?.clear();
    for (const l of this.labels) l.setVisible(false);
    for (const l of this.toolTx) l.setVisible(false);
    for (const l of this.rowTx) l.setVisible(false);
    const tx = this.tx; for (const k of Object.keys(tx)) if (k !== 'call') tx[k].setVisible(false);
    if (this.t > this.callT) this.call = this.idleCall();
    tx.call.setText(this.call).setVisible(this.act !== 'turn');
    if (this.call && this.act !== 'turn') { const b = tx.call.getBounds(); g.fillStyle(INK, 0.6).fillRoundedRect(b.x - 2.5, b.y - 1, b.width + 5, b.height + 2, 2.5); }   // a backing, so it reads on the clerestory
    if (this.act === 'hull') { this.drawCut(w); this.drawCamp(g); this.drawSpec(g); this.drawTrace(g); this.drawTools(g); }
    else if (this.act === 'turn') this.drawTurn(g, w);
    else this.drawBench(g, w);
    this.peter.setVisible(this.act !== 'bench').setDepth(this.act === 'turn' && this.turnT > 3.4 ? 31 : 11);
    this.hf?.set({ act: this.act === 'hull' || (this.act === 'turn' && this.turnT < 3.4) ? 0 : this.act === 'turn' ? 1 : 2, ring: this.act === 'hull' ? Math.max(...this.p.hull.panels.map((_, i) => this.ring(i))) : 0 });
    this.x3?.set(this);
  }
  idleCall() {
    if (this.act === 'hull') { if (this.sweep >= 0) return `Running up · ${Math.round(this.rpm)} rpm`; if (this.canGoOn()) return 'Passed: GO ON ▸ with Space, or lighten it and run up again'; return this.measured.length < 2 ? 'Move the accelerometer ← → to measure the panels; Enter runs the engine up' : 'Fit fixes where a mode meets a ray inside the shaded speeds; Enter runs up'; }
    if (this.act === 'bench') return this.stage === 'layup' ? 'Lay it up: ← → turns a ply · the open-loop level is your guide · Enter cures and taps it' : 'The patch: GAIN and PHASE with ← →, the loop with Space · Enter signs it off';
    return '';
  }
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
      const L = this.labels[i]; L.setText(String(i + 1)).setPosition(x + 3, y + 2.8).setColor(hex(col)).setVisible(true);
    });
    // the mounts under the engine (6 × 3 units, rubber), and what they are, on the engine
    const mt = sp.mounts[fx.mount];
    if (fx.mount > 0 && !this.x3) for (const X of [6.2, 8.6]) { const x = sx(X), y = sy(FLOOR);   // a resilient mount (R5a): a steel flange with its ears, black rubber, a painted cap
      w.fillStyle(0x5a6066, 1).fillRect(x - 3.4, y - 0.8, 6.8, 0.8); w.fillStyle(0x16171a, 1).fillRect(x - 2.2, y - 1.8, 4.4, 1.0);
      w.fillStyle(0x2d5a86, 1).fillPoints([{ x: x - 2.8, y: y - 1.7 }, { x: x + 2.8, y: y - 1.7 }, { x: x + 2, y: y - 3.2 }, { x: x - 2, y: y - 3.2 }], true); w.fillStyle(0x4a7cae, 1).fillRect(x - 2, y - 3.2, 4, 0.4); }
    if (fx.mount > 0) { const L = this.labels[16]; L.setText(`${mt.raft ? 'RAFT' : mt.id.toUpperCase()} ${mt.f} HZ`).setPosition(sx(7.45), sy(2.4)).setColor('#ffffff').setOrigin(0.5, 0.5).setStroke('#000000', 1).setVisible(true); }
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
    this.tx.name.setText(pn.name.toUpperCase()).setPosition(clamp(nx + nw / 2, 30, 180), Math.max(36, ny - 1.5)).setVisible(true);
  }
  // ---- the Campbell plot
  cX(rpm: number) { const [cx, , cw] = BOX.camp; return cx + 8 + (rpm / 2000) * (cw - 11); }
  cY(hz: number) { const [, cy, , ch] = BOX.camp; return cy + ch - 9 - (Math.min(hz, 110) / 110) * (ch - 16); }
  drawCamp(g: Gfx) {
    const sp = this.p.hull, m = this.hm, [x0, y0, w0, h0] = BOX.camp, tx = this.tx; let li = 24;   // labels: 0-7 panels, 8-15 tools, 16 the mounts' tag, 24-47 the plot, 48-63 the spectrum, 64-69 the trace
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    tx.campT.setVisible(true); tx.campX.setVisible(true); tx.campY.setVisible(true);
    const X0 = this.cX(0), X1 = this.cX(2000), Y0 = this.cY(0), Y1 = this.cY(110);
    g.fillStyle(0x3a4a66, 0.5).fillRect(this.cX(sp.range[0]), Y1, this.cX(sp.range[1]) - this.cX(sp.range[0]), Y0 - Y1);   // the speeds the engine is run at
    g.lineStyle(0.3, 0xffffff, 0.12); for (let hz = 20; hz <= 100; hz += 20) g.lineBetween(X0, this.cY(hz), X1, this.cY(hz)); for (let r = 500; r <= 2000; r += 500) g.lineBetween(this.cX(r), Y0, this.cX(r), Y1);
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(X0, Y0, X1, Y0).lineBetween(X0, Y0, X0, Y1);
    const lab = (s: string, x: number, y: number, col: string, ox = 0.5) => { const L = li < 48 ? this.labels[li++] : undefined; if (L) L.setText(s).setPosition(x, y).setColor(col).setOrigin(ox, 0.5).setVisible(true); };
    for (const hz of [50, 100]) lab(String(hz), X0 - 1.2, this.cY(hz), DIM, 1);
    for (const r of [1000, 2000]) lab(String(r), this.cX(r) - (r === 2000 ? 3 : 0), Y0 + 2.6, DIM);
    // the generator's lines (dotted), and the mounts' own frequency (dashed, amber)
    for (const s of sp.sources.filter((q) => q.kind === 'gen')) { const y = this.cY(m.freq(s, 0)); this.dash(g, X0, y, X1, y, SRC_COL.gen, 0.8, 0.9, 0.7); lab(`${s.id} ${Math.round(m.freq(s, 0))}`, X1 - 7, y - 2.4, hex(SRC_COL.gen)); }
    const mf = m.mountMode(); if (mf) { const y = this.cY(mf); this.dash(g, X0, y, X1, y, MOUNT_COL, 0.7, 0.7); lab(`MOUNTS ${mf}`, X1 - 10, y - 2.4, hex(MOUNT_COL)); }
    // the rays: the engine's orders solid, the propeller's blade rate in long dashes
    for (const s of sp.sources.filter((q) => q.kind !== 'gen')) { const r1 = Math.min(2000, (110 * 60) / s.order), xe = this.cX(r1), ye = this.cY(m.freq(s, r1));
      if (s.kind === 'engine') g.lineStyle(0.8, SRC_COL.engine, 0.8).lineBetween(X0, Y0, xe, ye); else this.dash(g, X0, Y0, xe, ye, SRC_COL.prop, 0.8, 0.9, 4.2);
      lab(s.id, xe + (r1 < 2000 ? 0 : -2), ye - 2.4, hex(SRC_COL[s.kind])); }
    // the measured panels' modes (a fix moves the line over 0.4 s; the bare mode stays as a faint dashed ghost), and where they meet a ray in the band
    const used: number[] = [];   // labels' heights so far: a label within 3 units of another moves 5 units right per clash
    for (const i of this.measured) {
      const q = m.panel(i), yT = this.cY(q.f), col = PANEL_COL[i % PANEL_COL.length], sel = i === this.sensor;
      const y = (this.modeY[i] = this.modeY[i] === undefined ? yT : this.modeY[i] + (yT - this.modeY[i]) * Math.min(1, this.dtNow / 0.12));
      const yb = this.cY(sp.panels[i].f); if (Math.abs(yb - yT) > 0.3) this.dash(g, X0, yb, X1, yb, col, 0.6, 0.35);
      g.lineStyle(sel ? 1.3 : 0.8, col, 1).lineBetween(X0, y, X1, y); const clash = used.filter((u) => Math.abs(u - y) < 3).length; used.push(y); lab(String(i + 1), X0 + 2.4 + 5 * clash, y - 2.4, hex(col));
      for (const c of m.crossings(i)) { if (!c.inBand) continue; const cx = this.cX(c.rpm), loud = (m.part(i, c.s, c.rpm) * sp.panels[i].cab) > 10 ** ((sp.target - 3 - sp.ref) / 20);
        if (loud) g.fillStyle(0xff4a3a, 0.9).fillCircle(cx, y, 1.7); g.lineStyle(0.6, loud ? 0xffffff : col, 1).strokeCircle(cx, y, 1.9); }
      for (const s of sp.sources.filter((q2) => q2.kind === 'gen')) { const r = m.freq(s, 0) / q.f; if (r > 0.9 && r < 1.1 && !(s.kind === 'gen' && sp.mounts[m.fix.mount].raft)) { g.lineStyle(1.6, 0xff4a3a, 0.35 + 0.3 * Math.sin(this.t * 6)).lineBetween(X0, y, X1, y); } }
    }
    // where the engine is now: a white cursor, carried on through the trace below
    g.lineStyle(0.7, 0xffffff, 0.9).lineBetween(this.cX(this.rpm), Y0, this.cX(this.rpm), Y1);
    lab(`${Math.round(this.rpm)}`, this.cX(this.rpm), Y1 - 2.4, '#ffffff');
  }
  dash(g: Gfx, x0: number, y0: number, x1: number, y1: number, col: number, w: number, a: number, seg = 2.4) { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.floor(L / seg)); g.lineStyle(w, col, a); for (let i = 0; i < n; i += 2) { const k0 = i / n, k1 = Math.min(1, (i + 1) / n); g.lineBetween(x0 + (x1 - x0) * k0, y0 + (y1 - y0) * k0, x0 + (x1 - x0) * k1, y0 + (y1 - y0) * k1); } }
  // ---- the accelerometer's spectrum
  drawSpec(g: Gfx) {
    const m = this.hm, i = this.sensor, [x0, y0, w0, h0] = BOX.spec, settle = clamp(this.dwell / 1.1, 0, 1);
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    this.tx.specT.setText(`ACCELEROMETER · ${i + 1} · ${Math.round(this.rpm)} RPM`).setVisible(true); this.tx.specX.setVisible(true);
    const X = (f: number) => x0 + 4 + (f / 110) * (w0 - 8), Y = (db: number) => y0 + h0 - 8 - clamp((db - 20) / 70, 0, 1) * (h0 - 17);
    g.lineStyle(0.3, 0xffffff, 0.12); for (let f = 20; f <= 100; f += 20) g.lineBetween(X(f), y0 + 8, X(f), Y(20));
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(X(0), Y(20), X(110), Y(20));
    // the floor: the sea and flow shake it everywhere, so its mode shows as a hump (averaged in as the sensor settles)
    g.lineStyle(0.8, 0x5fe07a, 0.9); g.beginPath();
    for (let f = 2; f <= 110; f += 1) { const n = (Math.sin(f * 7.1 + this.t * 13) + Math.sin(f * 3.3 - this.t * 9)) * (1 - settle) * 4; const y = Y(m.panelFloor(i, f) + n); if (f === 2) g.moveTo(X(f), y); else g.lineTo(X(f), y); }
    g.strokePath();
    // the tones: a spike at each source's frequency now, as tall as this panel answers it
    let li = 0; const lab = (s: string, x: number, y: number, col: string, oy = 1) => { const L = this.labels[48 + li++]; if (L && li <= 16) L.setText(s).setPosition(x, y).setColor(col).setOrigin(0.5, oy).setVisible(true); };
    for (const t of m.panelTones(i, this.rpm)) { if (t.f > 110) continue; const x = X(t.f), y = Y(t.db + 8); if (t.s.kind === 'prop') this.dash(g, x, Y(20), x, y, SRC_COL.prop, 1, 0.95, 1.6); else if (t.s.kind === 'gen') this.dash(g, x, Y(20), x, y, SRC_COL.gen, 1, 0.95, 0.8); else g.lineStyle(1, SRC_COL.engine, 0.9).lineBetween(x, Y(20), x, y); lab(t.s.id, x, y - 0.4, hex(SRC_COL[t.s.kind])); }
    // the axis: 50 and 100 Hz, and the panel's mode (once measured) under it
    const mf = this.measured.includes(i) ? m.panel(i).f : -99;
    if (mf > 0) { const col = PANEL_COL[i % PANEL_COL.length]; this.dash(g, X(mf), y0 + 8, X(mf), Y(20), col, 0.6, 0.8); lab(`${Math.round(mf)} HZ`, X(mf), Y(20) + 0.8, hex(col), 0); }
    for (const f of [50, 100]) if (Math.abs(X(f) - X(mf)) > 10) lab(String(f), X(f), Y(20) + 0.8, DIM, 0);
  }
  // ---- the cabin's level through the run-up, on the plot's speed axis
  drawTrace(g: Gfx) {
    const sp = this.p.hull, [x0, y0, w0, h0] = BOX.trace, [lo, hi] = sp.range, tx = this.tx;
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    const X = (r: number) => this.cX(r), Y = (db: number) => y0 + h0 - 7 - clamp((db - (sp.target - 16)) / 32, 0, 1) * (h0 - 13);
    const now = this.hm.level(this.rpm);
    tx.trT.setText(`CABIN ${now.toFixed(0)} DB`).setColor(now > sp.target ? RED : GREEN).setVisible(true); tx.trX.setVisible(true).setPosition(x0 + w0 - 1, y0 + h0 - 4.0).setOrigin(1, 0);
    g.lineStyle(0.6, 0x7fe08a, 0.9).lineBetween(X(lo), Y(sp.target), X(hi), Y(sp.target)); tx.trTarget.setText(`TARGET ${sp.target}`).setPosition(x0 + w0 - 2, Y(sp.target) - 0.4).setVisible(true);
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(X(lo), Y(sp.target - 16), X(hi), Y(sp.target - 16));
    let li = 64; for (const r of [700, 1250, 1800]) { g.lineStyle(0.5, 0xffffff, 0.6).lineBetween(X(r), Y(sp.target - 16), X(r), Y(sp.target - 16) + 1.2); const L = this.labels[li++]; L.setText(String(r)).setPosition(X(r), Y(sp.target - 16) + 3.2).setColor(DIM).setOrigin(0.5, 0.5).setVisible(true); }
    const plot = (tr: number[], col: number, a: number, w: number) => { if (tr.length < 2) return; g.lineStyle(w, col, a); g.beginPath(); tr.forEach((db, k) => { const x = X(lo + ((hi - lo) * k) / 110), y = Y(db); if (k) g.lineTo(x, y); else g.moveTo(x, y); }); g.strokePath(); };
    plot(this.last, 0xffffff, this.sweep >= 0 ? 0.25 : 0.85, 0.7);
    if (this.sweep >= 0) plot(this.trace, 0xffb347, 1, 1);
    // what is over the target in the last run, in red
    if (this.sweep < 0 && this.last.length) { g.lineStyle(1.2, 0xff4a3a, 1); this.last.forEach((db, k) => { if (k && db > sp.target && this.last[k - 1] > sp.target) g.lineBetween(X(lo + ((hi - lo) * (k - 1)) / 110), Y(this.last[k - 1]), X(lo + ((hi - lo) * k) / 110), Y(db)); }); }
    g.lineStyle(0.7, 0xffffff, 0.9).lineBetween(X(this.rpm), y0 + 1, X(this.rpm), Y(sp.target - 16));   // the plot's cursor, carried on
    g.fillStyle(now > sp.target ? 0xff7a5c : 0x7fe08a, 1).fillCircle(X(clamp(this.rpm, lo, hi)), Y(now), 1.3);
  }
  drawTools(g: Gfx) {
    const sp = this.p.hull, fx = this.hm.fix, [x0, y0, w0, h0] = BOX.tools, i = this.sensor, pn = sp.panels[i], mt = sp.mounts[fx.mount];
    g.fillStyle(INK, this.x3 ? 0.92 : 0.82).fillRoundedRect(x0, y0, w0, h0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(x0, y0, w0, h0, 2);
    const val = [`+${pn.kg[0]} KG · ${fx.stiff[i]}/${pn.max}`, `+${pn.kg[1]} KG · ${fx.tile[i]}/${pn.max}`, fx.tile[i] || fx.stiff[i] ? 'FROM THIS PANEL' : '—', mt.f ? `${mt.raft ? 'RAFT' : mt.id.toUpperCase()} ${mt.f} HZ · ${mt.kg} KG` : 'BOLTED DOWN', `${sp.gen[fx.gen]} RPM · ${fx.gen ? 60 : 50} HZ`, this.sweep >= 0 ? 'RUNNING…' : 'ENTER', 'SPACE'];
    for (let k = 0; k < this.nTools(); k++) {
      const ry = y0 + 2 + k * ROW, sel = k === this.tool, go = k === 6;
      if (go) g.fillStyle(0x2f7a3e, 0.95).fillRoundedRect(x0 + 1.5, ry, w0 - 3, ROW - 0.4, 1.5);
      if (sel) { if (!go) g.fillStyle(0x2a3c5a, 0.95).fillRoundedRect(x0 + 1.5, ry, w0 - 3, ROW - 0.4, 1.5); g.lineStyle(0.5, 0xffcf6b, 1).strokeRoundedRect(x0 + 1.5, ry, w0 - 3, ROW - 0.4, 1.5); }
      this.toolTx[k].setText(`${TOOLS[k]}  `).setPosition(x0 + 3.5, ry + 1.8).setColor(sel ? AMBER : '#ffffff').setFontSize(3.0).setVisible(true);
      const L = this.labels[k + 8]; L.setText(val[k]).setPosition(x0 + w0 - 3, ry + 3.6).setOrigin(1, 0.5).setColor(sel ? '#ffffff' : DIM).setVisible(true);
    }
    // the weight: a bar against the owner's budget, a tick at three stars, and the three-star weight beside it
    const w = this.hm.weight(), [bx, by, bw] = [x0 + 3, y0 + h0 - 3.2, w0 - 6];
    g.fillStyle(0x2a3040, 1).fillRect(bx, by, bw, 1.8); g.fillStyle(w > sp.stars.kg3 ? 0xffb347 : 0x7fe08a, 1).fillRect(bx, by, (bw * w) / sp.budget, 1.8);
    g.fillStyle(0xffffff, 0.9).fillRect(bx + (bw * sp.stars.kg3) / sp.budget - 0.3, by - 0.8, 0.6, 3.4);
    this.tx.weight.setText(`ADDED ${Math.round(w)} / ${sp.budget} KG`).setVisible(true);
    const S = this.labels[15]; S.setText(`★★★ ≤ ${sp.stars.kg3} KG`).setPosition(x0 + w0 - 3, y0 + h0 - 6.0).setOrigin(1, 0.5).setColor(w <= sp.stars.kg3 ? GREEN : DIM).setVisible(true);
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
    if (t > 1.2) { const L = this.labels[0]; L.setText('Space ▸').setPosition(306, 172).setColor(DIM).setOrigin(1, 0.5).setVisible(true); }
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
      }
    } else if (cure >= 0) g.fillStyle(0xff7a2a, 0.18 * Math.sin(Math.PI * cure)).fillRect(0, 0, 320, 180);   // XG: the oven's glow
    // the casing on the back bench: a glint now and then; a ring round it when the keys have it
    const cs = this.casingAt();
    if (this.eggSel) { g.lineStyle(0.8, 0xffcf6b, 0.6 + 0.4 * Math.sin(this.t * 6)).strokeCircle(cs.x, cs.y, cs.r); }
    else if (!this.eggFound && this.t % 6 < 0.35) { const k = Math.sin(((this.t % 6) / 0.35) * Math.PI); g.lineStyle(0.4, 0xffffff, 0.8 * k).lineBetween(cs.x - 2 * k, cs.y - 5, cs.x + 2 * k, cs.y - 5).lineBetween(cs.x, cs.y - 5 - 2 * k, cs.x, cs.y - 5 + 2 * k); }
    // the stack
    const [sx0, sy0, sw] = BOX.stack, sh = this.rowY(pm.plies.length + 2) - sy0 + 2;   // the box grows with the stack
    g.fillStyle(INK, this.x3 ? 0.92 : 0.86).fillRoundedRect(sx0, sy0, sw, sh, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(sx0, sy0, sw, sh, 2);
    let ri = 0; const rt = (s: string, x: number, y: number, col: string, size = 3.0) => { const T2 = this.rowTx[ri++]; if (T2) T2.setText(s).setPosition(x, y).setColor(col).setFontSize(size).setVisible(true); };
    rt(`LAYUP · ${pm.plies.length} PLIES · ${pm.weight().toFixed(2)} KG`, sx0 + 2.5, sy0 + 2, '#ffffff', 3.0);
    pm.plies.forEach((a, i) => {
      const y = this.rowY(i), sel = this.stage === 'layup' && this.row === i && !this.eggSel;
      g.fillStyle(sel ? 0x2a3c5a : 0x1a1e26, 0.95).fillRect(sx0 + 2, y, sw - 4, 7.2); if (sel) g.lineStyle(0.5, 0xffcf6b, 1).strokeRect(sx0 + 2, y, sw - 4, 7.2);
      // the ply's fibres, at its angle, in a little window
      const bx = sx0 + 4, by = y + 0.6, bw = 18, bh = 6, an = (a * Math.PI) / 180; g.fillStyle(0x101114, 1).fillRect(bx, by, bw, bh); g.lineStyle(0.3, 0x8a929c, 1);
      for (let s = -14; s <= 14; s += 1.6) { const cx = bx + bw / 2 - Math.sin(an) * s, cy = by + bh / 2 + Math.cos(an) * s, c = this.clipSeg(cx - Math.cos(an) * 30, cy - Math.sin(an) * 30, cx + Math.cos(an) * 30, cy + Math.sin(an) * 30, bx, by, bw, bh); if (c) g.lineBetween(c[0], c[1], c[2], c[3]); }
      rt(`${i + 1}`, sx0 + 24, y + 1.6, DIM); rt(`${a > 0 ? '+' : ''}${a}°`, sx0 + 31, y + 1.6, sel ? AMBER : '#ffffff'); if (sel) rt('◂ ▸ · SPACE: OFF', sx0 + 45, y + 1.6, DIM, 3.0);
    });
    if (this.stage === 'layup') {
      for (const [k, name] of [[pm.plies.length, '+ ADD A PLY'], [pm.plies.length + 1, 'CURE AND TEST ▸']] as [number, string][]) { const y = this.rowY(k), sel = this.row === k && !this.eggSel; g.fillStyle(sel ? 0x2a3c5a : 0x1a1e26, 0.95).fillRect(sx0 + 2, y, sw - 4, 7.2); if (sel) g.lineStyle(0.5, 0xffcf6b, 1).strokeRect(sx0 + 2, y, sw - 4, 7.2); rt(name, sx0 + 5, y + 1.6, sel ? AMBER : '#ffffff'); }
    } else rt(`CURED · TOP PLY IS 1`, sx0 + 5, this.rowY(pm.plies.length) + 1.6, DIM);
    // the spectrum: laying up, the modes it will have and its level with the loop off (the guide to three stars); cured, open-loop dashed and as it is now solid
    const [bx0, by0, bw0, bh0] = BOX.bspec;
    g.fillStyle(INK, this.x3 ? 0.92 : 0.86).fillRoundedRect(bx0, by0, bw0, bh0, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(bx0, by0, bw0, bh0, 2);
    const fx = (f: number) => bx0 + 4 + (Math.log(f / 20) / Math.log(30)) * (bw0 - 8), base = by0 + bh0 - 6.5, fy = (db: number) => base - clamp((db - (B.ref - 70)) / 80, 0, 1) * (bh0 - 15);
    g.lineStyle(0.5, 0xffffff, 0.5).lineBetween(fx(20), base, fx(600), base);
    for (const f of [50, 100, 200, 400]) rt(String(f), fx(f) - 2, base + 1.0, DIM, 3.0);
    this.dash(g, fx(B.hum), by0 + 8, fx(B.hum), base, 0xc79bff, 0.6, 0.9); rt(`HUM ${B.hum}`, fx(B.hum) + 1, by0 + 7.5, '#c79bff', 3.0);
    if (!loop || cure >= 0) {
      const open = pm.level(pm.modes(pm.plies, null));   // a mode on the hum is loud until the patch damps it: the red tick is information, not a rule
      rt(`OPEN LOOP ${open.toFixed(1)} DB · PATCH TAKES ~14`, bx0 + 2.5, by0 + 2, open <= 66 ? GREEN : '#ffffff');
      for (const md of pm.modes(pm.plies, null)) { if (md.f < 20 || md.f > 600) continue; const near = Math.abs(md.f / B.hum - 1) < 0.08, x = fx(md.f), hgt = 6 + 16 * clamp(Math.abs(md.w) / Math.abs(ms[0].w || 1), 0, 1);
        g.lineStyle(near ? 1.4 : 1, near ? 0xff4a3a : 0x7fd4ff, 1).lineBetween(x, base, x, base - hgt); }
    } else {
      rt(`PANEL ${L === Infinity ? 'SQUEAL' : L.toFixed(1) + ' DB'} · TARGET ${B.target}`, bx0 + 2.5, by0 + 2, L <= B.target ? GREEN : RED);
      const fs: number[] = []; for (let f = 20; f <= 600; f *= 1.025) fs.push(f);
      const s0 = pm.spectrum(fs, pm.modes(pm.plies, null)), s1 = pm.spectrum(fs, ms.map((m) => ({ ...m, zeta: Math.max(m.zeta, 0.002) })));
      g.lineStyle(0.5, 0xffffff, 0.35); fs.forEach((f, k) => { if (k % 2 === 0 && k + 1 < fs.length) g.lineBetween(fx(f), fy(s0[k]), fx(fs[k + 1]), fy(s0[k + 1])); });
      g.lineStyle(0.9, this.squealT >= 0 ? 0xff5a3a : 0x5fe07a, 1); g.beginPath(); fs.forEach((f, k) => (k ? g.lineTo(fx(f), fy(s1[k])) : g.moveTo(fx(f), fy(s1[k])))); g.strokePath();
      if (this.squealT >= 0) { const sq = pm.squeal(); if (sq) { const x = fx(clamp(sq.f, 20, 600)); g.lineStyle(1.6, 0xff3a2a, 0.6 + 0.4 * Math.sin(this.t * 30)).lineBetween(x, by0 + 8, x, base); } }
    }
    // the loop: only once the panel is cured
    if (!loop) return;
    const [lx, ly, lw, lh] = BOX.loop;
    g.fillStyle(INK, this.x3 ? 0.92 : 0.86).fillRoundedRect(lx, ly, lw, lh, 2); g.lineStyle(0.5, 0xd8e0f0, 0.3).strokeRoundedRect(lx, ly, lw, lh, 2);
    const gm = pm.margin();
    rt(`PIEZO LOOP · MARGIN ${!pm.loop.on ? '—' : gm === Infinity ? 'ANY GAIN' : gm.toFixed(1) + ' DB'}`, lx + 2.5, ly + 2, !pm.loop.on ? DIM : gm >= B.stars.gm3 ? GREEN : gm > 0 ? AMBER : RED);
    const gj = gainStep(B.gainMax, pm.loop.gain), items = [`GAIN  ${gj ? '+' + (gj * GAIN_DB).toFixed(1) + ' DB' : 'ZERO'}`, `PHASE  ${pm.loop.phase > 0 ? '+' : ''}${pm.loop.phase}°`, `LOOP  ${pm.loop.on ? 'ON' : 'OFF'}`, 'RE-LAY THE PANEL', 'SIGN IT OFF ▸'];
    items.forEach((s, k) => {
      const y = ly + 9 + k * 8.2, sel = this.row === k && !this.eggSel;
      if (sel) { g.fillStyle(0x2a3c5a, 0.95).fillRoundedRect(lx + 1.5, y, lw - 3, 7.8, 1.5); g.lineStyle(0.5, 0xffcf6b, 1).strokeRoundedRect(lx + 1.5, y, lw - 3, 7.8, 1.5); }
      rt(s, lx + 4, y + 1.9, sel ? AMBER : '#ffffff');
      if (k === 0) { g.fillStyle(0x2a3040, 1).fillRect(lx + 50, y + 3, lw - 56, 2); g.fillStyle(0x7fd4ff, 1).fillRect(lx + 50, y + 3, ((lw - 56) * gj) / GAIN_STEPS, 2); }
      if (k === 1) { const cx = lx + lw - 10, cy = y + 4, a = (pm.loop.phase * Math.PI) / 180; g.lineStyle(0.4, 0xffffff, 0.4).strokeCircle(cx, cy, 3.4); g.lineStyle(0.9, 0x7fd4ff, 1).lineBetween(cx, cy, cx + Math.cos(a) * 3.4, cy - Math.sin(a) * 3.4); }
    });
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
