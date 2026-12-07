import Phaser from 'phaser';
import { W, H, T, held, just, finish, cam, xgOn, hifiOn, who, save } from '../core';
import { snd, music, stopLoops } from '../audio';
import type { LevelDef } from '../content';
import { D, drawPeter } from '../art';
import { hifi, HiFi, texAt } from '../hifi';
import { LOOKS } from '../hifiLooks';
import { can3d } from '../gfx3d/engine';
import { SolidModel, SolidSpec, HybridModel, HybridSpec, Cast, CAST, makeVoids, Design, HDesign, Trace, HTrace, Verdict, HVerdict, Void, CORE_NAME, clamp } from '../grain/model';
import { labBg, cellBg, standBg, peterBar, paintSection, paintPorts, DISC, LAB, CELL, STAND } from '../grain/view2d';
import { BurnSound } from '../grain/sound';
import { PointerTool } from './pointer';
import { Grain3D } from './grain3d';

const AUTO = new URLSearchParams(location.search).has('auto');
type Gfx = Phaser.GameObjects.Graphics; type Txt = Phaser.GameObjects.Text; type Img = Phaser.GameObjects.Image;
const AMBER = '#ffcf6b', DIM = '#9fb0c8', GREEN = '#7fe08a', RED = '#ff7a5c', WHITE = '#ffffff', INK = 0x0a0e14;
/** The HUD's boxes, in screen units: the stand's trace, the rows the player sets (the casting gauges while casting), the read-outs under the section. */
const BOX = { trace: [104, 111, 121, 65], rows: [228, 111, 88, 65], cal: [5, 141, 95, 35], disc: [5, 30, 97, 109] } as const;
const ROW = 7;                    // the rows' pitch
const LEAD = 1.3;                 // seconds between FIRE and ignition
const N = 192;                    // the section's picture, pixels across (the solid's is the rules' own grid)
const S_KEYS = ['core', 'bore', 'points', 'depth', 'length', 'throat'] as const;
const H_KEYS = ['ports', 'port', 'length', 'inj', 'ox'] as const;
/** The turn's captions: sourced facts, nobody speaks, and no reason is given for the change (the research notes, O1). */
const TURN: [string, string][] = [
  ['The bendy, mouse-grey bar goes back in its safe. It stood for three months’ work.', 'Metro, April 2008'],
  ['For his next rocket he would need 197 kg of it.', 'Metro, April 2008'],
  ['That April the company had just acquired a provisional patent for a hybrid fuel.', 'Metro, April 2008'],
  ['The Ātea-1 that flew burned a hybrid: solid fuel at the back of the booster, and the rest of the booster full of liquid oxidiser under very high pressure.', 'Peter Beck, Science Learning Hub, 2011'],
];
const TURN_S = 4.6;               // seconds a caption holds
const mm = (x: number, dp = 0) => (x * 1000).toFixed(dp) + ' mm';
const SHAPE = { progressive: 'its burning surface grows as it burns, so the thrust climbs', neutral: 'its burning surface holds steady, so the thrust is flat', regressive: 'its burning surface shrinks as it burns, so the thrust falls away' } as const;

/** What the scene reads from `params` (spec §10.29). */
/** A glow with no edge, for the additive layer: rings laid one in another, each adding a little. */
const soft = (g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, col: number, a: number) => { for (let i = 0; i < 12; i++) g.fillStyle(col, a / 12).fillCircle(x, y, r * (1 - i / 12) ** 1.5); };
export interface GrainParams { theme?: string; solid: SolidSpec; hybrid: HybridSpec }

/**
 * The grey bar (mechanic `grain`, spec §10.29): shape a rocket motor's thrust curve by the shape of its fuel grain. Act
 * one, the laboratory at Parnell in early 2008: a small solid test motor. The player chooses the mandrel that leaves the
 * grain's core (tube, star, slots, rod and tube), its sizes, the grain's length and the nozzle's throat; the section on
 * the left is the rules' own distance field, and the predicted thrust and pressure are drawn against the envelope. Then
 * the cast, by hand (let the bubbles rise out, pour slowly, before the pot life is gone), the cure (weeks) and the firing
 * in the game's own test cell: the stand's trace is the read-out, and the burn is heard. Voids left by a poor cast are
 * extra burning surface: a spike, and a big one splits the case. The burn rate is a guess until the first firing
 * measures it. The turn: the bar back in its safe, and three sourced captions. Act two, the hybrid booster on a stand:
 * ports, their starting size, the grain's length, the injector and the oxidiser loaded, inside the launch mass; the fuel
 * regresses with the oxidiser's flux, the mixture ratio drifts, the tank blows down, and the web must not burn through.
 *
 * The rules are src/grain/model.ts, the same in every tier; the sound is src/grain/sound.ts. SD and HD draw the lab, the
 * cell and the stand in 2D (src/grain/view2d.ts); XG draws them in 3D under Phaser's clear canvas (scenes/grain3d.ts,
 * gfx3d/grain.ts). The HUD and the section are Phaser's in every tier.
 */
export class GrainScene extends Phaser.Scene {
  def!: LevelDef; p!: GrainParams; sm!: SolidModel; hm!: HybridModel;
  hf?: HiFi; x3?: Grain3D; ptr?: PointerTool; au?: BurnSound;
  act: 'solid' | 'turn' | 'hybrid' = 'solid'; phase: 'design' | 'cast' | 'cure' | 'fire' | 'sign' = 'design';
  t = 0; ended = false; coach = 0; said = new Set<string>(); call = ''; callT = -9; dtNow = 0;
  bg: Img[] = []; back!: Gfx; world!: Gfx; glow?: Gfx; hud!: Gfx; tx: Record<string, Txt> = {}; labels: Txt[] = []; li = 0; peter!: Img; peterKey = '';
  disc!: Phaser.Textures.CanvasTexture; discImg!: Img; discData!: ImageData; discKey = '';
  row = 0; eggSel = false; eggFound = false;
  // act one
  cast?: Cast; voids: Void[] = []; seed = 1; cureT = 0; armed = false; pouring = false;
  pred: Trace[] = []; predV?: Verdict; fired?: Trace; firedV?: Verdict; showFired = false; fireT = 0; boomT = -1; postT = 0; s1 = 0;
  // the turn
  turnT = 0;
  // act two
  hpred: HTrace[] = []; hpredV?: HVerdict; hfired?: HTrace; hfiredV?: HVerdict; s2 = 0; signT = -1;
  // the bot, and the hints: how many asked in each part, and the plans they quote
  queue: (() => boolean | void)[] = []; botT = 0;
  hints: Record<string, number> = {}; planS?: { known: boolean; d: Design }; planH?: { known: boolean; d: HDesign };
  constructor() { super('Grain'); }

  help(): { title: string; rows: [keys: string, does: string][]; note?: string } {
    const sp = this.p.solid, hp = this.p.hybrid;
    if (this.act === 'turn' || this.phase === 'sign') return { title: 'Between the acts', rows: [['Space, Enter or a click', 'Next caption']] };
    if (this.act === 'hybrid') return {
      title: 'The hybrid booster',
      rows: [
        ['↑ ↓', 'Choose PORTS, PORT, LENGTH, INJECTOR, OXIDISER, FIRE or SIGN OFF'],
        ['← →', 'Change the chosen value'],
        ['Space', 'On FIRE: fire it on the stand. On SIGN OFF: finish'],
        ['Enter', 'Fire it on the stand'],
        ['Mouse or finger', 'Click a row to choose it; click its ◂ ▸ to change it; click FIRE or SIGN OFF again to use it'],
      ],
      note: `Liquid oxidiser is pushed from the tank through the injector and down the port of the fuel grain; the fuel burns back faster the more oxidiser passes each square centimetre of port, so as a port opens it burns slower. The mixture ratio drifts through the burn, and the engine is best near ${hp.of} to 1 (the green line on the lower strip). The tank’s pressure falls as it empties. A bigger INJECTOR is more thrust and more pressure for a shorter time; a longer grain or a smaller port burns more fuel for the same oxidiser. If a port reaches the case or its neighbour before the oxidiser is gone, the web has burned through: a failure. Everything must fit in the ${hp.mass.launch} kg launch mass. The game flies the firing’s thrust on the ${hp.mass.launch} kg rocket straight up, with drag and gravity, to get the Mach number at burnout: ${hp.flight.mach} or more passes, under the chamber’s limit. Three stars: ${Math.round(hp.stars.sliver3 * 100)} % of the fuel or less left as sliver and the tank empty, within ${hp.stars.fires3} firings. The regression rate is a guess until the first firing measures it.`,
    };
    if (this.phase === 'cast') return {
      title: 'Casting the grain',
      rows: [['Space (hold)', 'Pour: the rate rises while held and falls when let go'], ['Mouse or finger (hold)', 'The same']],
      note: 'The mix sits under vacuum first: wait until the BUBBLES gauge is nearly empty. Then pour, keeping the POUR RATE in its green part, and fill the mould before the POT LIFE runs into the red, when the mix is too thick to flow round the mandrel. Bubbles poured in, air folded in, or gaps left by a thick mix stay in the grain as voids: extra burning surface when the flame reaches them, a spike in the pressure. A big void splits the case.',
    };
    return {
      title: 'The grey bar: a solid test motor',
      rows: [
        ['↑ ↓', 'Choose CORE, BORE, POINTS, DEPTH, LENGTH, THROAT, CAST AND FIRE (or GO ON)'],
        ['← →', 'Change the chosen value'],
        ['Space', 'On CAST AND FIRE: cast this grain. On GO ON: the next act'],
        ['Enter', 'Cast this grain and fire it'],
        ['→ from the last row', 'Look along the shelf next door'],
        ['Mouse or finger', 'Click a row to choose it; click its ◂ ▸ to change it; click CAST AND FIRE or GO ON again to use it'],
      ],
      note: `The grain burns on its inside surface, outwards, at a rate that rises with pressure; the section on the left shows the core the mandrel leaves. Pressure, and so thrust, follow the burning surface over the throat’s area. A TUBE’s surface grows as it burns (thrust climbs); a STAR’s or SLOTS’ points burn away as the bore opens, which can keep it flat; a ROD AND TUBE falls. A wider THROAT lowers pressure and thrust and lengthens the burn; a longer grain raises them. The dashed line is the model’s prediction: until a firing has measured the burn rate it is a guess, drawn with how far off it may be. The thrust must stay in the green band from ${sp.band.t0} to ${sp.band.t1} s, never above it, be over by ${sp.band.end} s, give ${sp.impulse} N·s, and the pressure must stay under the case’s limit. Each cast, cure and firing costs ${sp.weeks.cycle} weeks. Three stars: a firing inside the envelope by week ${sp.weeks.s3}.`,
    };
  }

  /**
   * The hint button (or I): free, staged per part, and read from the level as it stands. The grain: what the curve says,
   * which knob to turn, then a grain that fits (the bot's plan). The cast: how, then what to do this second. The booster:
   * what the model says, how to make the fuel and the oxidiser finish together, then a booster that passes.
   */
  hint(): { title: string; text: string; cost?: string } | undefined {
    if (this.ended || this.phase === 'sign') return undefined;
    if (this.act === 'turn') return { title: 'Between the acts', text: 'Nothing to work out here: this is the story between the two acts. Space, Enter or a click shows the next caption.' };
    if (this.phase === 'fire' || this.phase === 'cure') return { title: 'On the stand', text: 'Nothing to do but watch: the solid line is the stand’s trace, the dashed one what the model expected.' };
    const key = this.act === 'hybrid' ? 'hybrid' : this.phase === 'cast' ? 'cast' : 'solid';
    const steps = key === 'solid' ? this.solidHints() : key === 'cast' ? this.castHints() : this.hybridHints();
    const k = Math.min(this.hints[key] || 0, steps.length - 1); this.hints[key] = k + 1;
    return { ...steps[k](), cost: `Hint ${k + 1} of ${steps.length} for ${key === 'solid' ? 'the grain' : key === 'cast' ? 'the cast' : 'the booster'}. Hints are free; I again shows the next.` };
  }
  solidHints() {
    const sp = this.p.solid, m = this.sm, d = m.d, k = m.kind(), sh = m.shape(), v = this.predV!, tr = this.pred[this.pred.length > 1 ? 1 : 0];
    const guess = m.aKnown ? '' : ` The burn rate is still a guess: the two faint lines show how far off the model may be, and one firing (${sp.weeks.cycle} weeks) measures it.`;
    const says = v.ok ? 'On the model it fits the envelope' : `On the model: <b>${v.why}</b>`;
    const nums = `peak ${(tr.peak / 1e6).toFixed(1)} MPa (limit ${(sp.pLimit / 1e6).toFixed(1)}), thrust ${Math.round(v.fMin)} to ${Math.round(v.fMax)} N across the band (${sp.band.lo} to ${sp.band.hi}), burnt out at ${tr.tb.toFixed(1)} s, ${Math.round(tr.impulse)} N·s`;
    const plan = () => { if (!this.planS || this.planS.known !== m.aKnown) this.planS = { known: m.aKnown, d: m.plan().d }; return this.planS.d; };
    const word = (p: Design) => { const kk = sp.cores[p.core]; return `${CORE_NAME[kk]}, bore ${mm(sp.bore[p.bore])}${kk === 'star' || kk === 'slots' ? `, ${sp.points[p.points]} ${kk === 'star' ? 'points' : 'slots'}` : ''}${kk === 'tube' ? '' : `, depth ${Math.round(sp.depth[p.depth] * 100)} %`}, length ${mm(sp.length[p.length])}, throat ${mm(sp.throat[p.throat])}`; };
    let knob: string;
    if (this.s1 > 0) knob = 'A firing has passed: GO ON ▸ with Space.';
    else if (!v.peakOk) knob = 'Pressure follows the burning surface over the throat’s area: open the THROAT a step (lower pressure and thrust, a longer burn), or shorten the grain.';
    else if (!v.hiOk) knob = sh === 'neutral' ? 'The whole curve is high: a wider THROAT or a shorter LENGTH lowers it.' : `Its ${sh === 'progressive' ? 'end' : 'start'} is over the band: flatten the curve first (a STAR or SLOTS, more POINTS, or a different DEPTH), then set its height with THROAT and LENGTH.`;
    else if (!v.loOk) knob = sh === 'neutral' ? 'The whole curve is low or too short: a narrower THROAT or a longer LENGTH raises it; a smaller BORE leaves more web, so it burns for longer.' : `It sags under the band at its ${sh === 'progressive' ? 'start' : 'end'}: flatten the curve first (a STAR or SLOTS, more POINTS, or a different DEPTH), then set its height with THROAT and LENGTH.`;
    else if (!v.endOk) knob = `It is still burning after ${sp.band.end} s: less web burns out sooner (a bigger BORE, deeper points), and a narrower THROAT burns it faster.`;
    else if (!v.impOk) knob = 'Too little propellant: a longer LENGTH or a smaller BORE.';
    else knob = 'Cast it: Enter. Let the bubbles rise out first, and pour slowly.';
    return [
      () => ({ title: 'What the curve says', text: `A ${CORE_NAME[k].toLowerCase()} core like this one is <b>${sh}</b>: ${SHAPE[sh]}. ${sh === 'neutral' ? 'That is what the flat band wants.' : k === 'star' || k === 'slots' ? `The band is flat: change ${k === 'star' ? 'POINTS' : 'SLOTS'}, DEPTH or BORE until the word under the section reads NEUTRAL.` : 'The band is flat, so it wants a core whose surface holds steady: a STAR or SLOTS, whose points burn away as the bore opens.'} ${says}.${guess}` }),
      () => ({ title: 'Which knob', text: `${says}: ${nums}. ${knob}${guess}` }),
      () => ({ title: 'A grain that fits', text: `${m.aKnown ? 'With the burn rate measured' : 'On the guessed burn rate (it may miss in truth: fire it once, then ask again)'}: <b>${word(plan())}</b>. Other grains fit too. Yours is ${word(d)}.` }),
    ];
  }
  castHints() {
    const c = this.cast!, C = c.c;
    const now = c.poured <= 0 && c.gas > 0.12 ? `Bubbles are still rising (${Math.round(c.gas * 100)} %): wait.` : c.pot > C.thick ? 'The pot life is nearly gone: pour what is left now, a little faster.' : c.rate > C.ok ? 'Too fast: let go a moment, so the rate falls back into the green.' : 'Now pour: hold Space, and let go whenever the rate leaves the green.';
    return [
      () => ({ title: 'Three ways to leave a void', text: 'Pour too soon and the bubbles go into the mould; pour too fast and air is folded in; pour too late and the mix is too thick to flow round the mandrel. So: wait for the BUBBLES gauge to empty, then hold Space in short presses to keep the POUR RATE in the green, and be done before POT LIFE reaches the red.' }),
      () => ({ title: 'Right now', text: now }),
    ];
  }
  hybridHints() {
    const sp = this.p.hybrid, m = this.hm, d = m.d, tr = this.hpred[this.hpred.length > 1 ? 1 : 0], v = this.hpredV!, n = sp.ports[d.ports];
    const guess = m.aKnown ? '' : ' The regression rate is still a guess (the faint lines): one firing measures it.';
    const plan = () => { if (!this.planH || this.planH.known !== m.aKnown) this.planH = { known: m.aKnown, d: m.plan().d }; return this.planH.d; };
    const word = (p: HDesign) => `${sp.ports[p.ports]} port${sp.ports[p.ports] > 1 ? 's' : ''} of ${mm(sp.port[p.port])}, grain ${sp.length[p.length].toFixed(1)} m, injector ${(sp.inj[p.inj] * 1e6).toFixed(0)} mm², ${sp.ox[p.ox]} kg of oxidiser`;
    const mass = m.launch(), web = (m.rEnd(n) - sp.port[d.port] / 2) * 1000;
    let says: string;
    if (!m.light()) says = `It is over the launch mass: <b>${mass.toFixed(1)} of ${sp.mass.launch} kg</b>. Less OXIDISER, or a shorter grain.`;
    else if (v.through) says = `On the model <b>the web burns through</b> after ${tr.tb.toFixed(0)} s, with ${Math.round(tr.oxLeft * 100)} % of the oxidiser still in the tank. ${n > 1 ? `With ${n} ports there are only ${web.toFixed(0)} mm of fuel between a port and its neighbour or the case; one port in the middle has the whole radius to burn.` : 'Less OXIDISER, a smaller INJECTOR (a slower, cooler burn) or a smaller PORT to start from leaves more web.'}`;
    else if (!v.peakOk) says = `On the model the chamber goes over its limit: <b>${(tr.peak / 1e6).toFixed(1)} of ${(sp.pLimit / 1e6).toFixed(1)} MPa</b>. A smaller INJECTOR passes less oxidiser: less pressure, for longer.`;
    else if (!v.machOk) says = `On the model it reaches <b>Mach ${tr.mach.toFixed(1)}</b> of the ${sp.flight.mach} wanted. More OXIDISER is more impulse, if the mass allows (${mass.toFixed(1)} of ${sp.mass.launch} kg); so is a mixture nearer ${sp.of} to 1, and a bigger INJECTOR, which wastes less of the burn on gravity.`;
    else says = `On the model it passes: Mach ${tr.mach.toFixed(1)}, ${Math.round(tr.sliver * 100)} % of the fuel left, ${Math.round(tr.oxLeft * 100)} % of the oxidiser left.`;
    const of0 = tr.OF[Math.min(tr.OF.length - 1, 30)] || 0, of1 = tr.OF[Math.max(0, tr.OF.length - 3)] || 0;
    return [
      () => ({ title: 'What the model says', text: `${says}${guess}` }),
      () => ({ title: 'Finish together', text: `Three stars want the tank empty and ${Math.round(sp.stars.sliver3 * 100)} % of the fuel or less left: now ${Math.round(tr.oxLeft * 100)} % of the oxidiser and ${Math.round(tr.sliver * 100)} % of the fuel would be left. The mixture runs from ${of0.toFixed(1)} to ${of1.toFixed(1)} to 1 (best near ${sp.of}). Fuel left over: a shorter grain, or a bigger port to start from (less fuel loaded). The web gone too early: a smaller port, or less oxidiser. A longer grain makes the mixture richer in fuel; a bigger injector leaner.${guess}` }),
      () => ({ title: 'A booster that passes', text: `${m.aKnown ? 'With the regression rate measured' : 'On the guessed regression rate (it may burn through in truth: fire it once, then ask again)'}: <b>${word(plan())}</b>. Others pass too. Yours is ${word(d)}.` }),
    ];
  }

  init(d: { def: LevelDef }) {
    this.def = d.def; this.p = d.def.params as GrainParams; this.hints = {}; this.planS = undefined; this.planH = undefined;
    Object.assign(this, { act: 'solid', phase: 'design', t: 0, ended: false, coach: AUTO || save.done[d.def.id] ? 0 : 1, said: new Set(), call: '', callT: -9, bg: [], tx: {}, labels: [], li: 0, peterKey: '', discKey: '',
      row: 0, eggSel: false, eggFound: false, cast: undefined, voids: [], seed: 1, cureT: 0, armed: false, pouring: false, pred: [], predV: undefined, fired: undefined, firedV: undefined, showFired: false, fireT: 0, boomT: -1, postT: 0, s1: 0,
      turnT: 0, hpred: [], hpredV: undefined, hfired: undefined, hfiredV: undefined, s2: 0, signT: -1, queue: [], botT: 0, x3: undefined, hf: undefined, glow: undefined, au: undefined });
  }
  create() {
    cam(this); stopLoops(); this.cameras.main.setBackgroundColor('#0b0d12');
    this.sm = new SolidModel(this.p.solid); this.hm = new HybridModel(this.p.hybrid);
    if (xgOn() && can3d()) try { this.x3 = new Grain3D(this); } catch (e) { console.error(e); this.x3 = undefined; }
    const hd = !this.x3 && hifiOn(), res = hd || this.x3 ? D : 2;
    if (!this.x3) for (const [key, fn] of [['grain_lab', labBg], ['grain_cell', cellBg], ['grain_stand', standBg]] as const) {
      const k = key + res; if (!this.textures.exists(k)) texAt(this, k, W, H, res, (c) => fn(c, hd));
      this.bg.push(this.add.image(0, 0, k).setOrigin(0).setScale(1 / res).setVisible(key === 'grain_lab'));
    }   // XG: the 3D picture is the lab (the turn's too), the cell and the stand
    for (const [key, fn] of [['grain_peter', (c: any) => drawPeter(c, 0.1, '', 0.3)], ['grain_peter_g', (c: any) => peterBar(c, false, 2.0)], ['grain_peter_bar', (c: any) => peterBar(c, true)]] as const)
      if (!this.textures.exists(key)) texAt(this, key, 24, 34, D * 2, fn);
    if (this.textures.exists('grain_disc')) this.textures.remove('grain_disc');
    this.disc = this.textures.createCanvas('grain_disc', N, N)!; this.discData = this.disc.getContext().createImageData(N, N);
    this.back = this.add.graphics().setDepth(7);
    this.discImg = this.add.image(DISC.x, DISC.y, 'grain_disc').setDisplaySize(DISC.r * 2, DISC.r * 2).setDepth(8);
    if (hd) this.glow = this.add.graphics().setDepth(9).setBlendMode(Phaser.BlendModes.ADD);
    this.world = this.add.graphics().setDepth(10);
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
    this.events.once('shutdown', () => { this.au?.stop(); });
    const plate = who(this, this.def, 4, 4); if (this.hf) this.hf.hud(...plate);
    this.refresh();
    this.say(AUTO ? 'Week 1: the parcel from the United States is in' : 'Week 1: the parcel from the United States is in. Local supplies of one ingredient had run out (Metro, 2008)', AUTO ? 3 : 6);
    if (AUTO) this.planSolid();
    (window as any).__grain = this;
  }

  // ------------------------------------------------------------------ the HUD
  buildHud() {
    const f = (x: number, y: number, s: string, col = WHITE, size = 3.2, wt = '700') => T(this, x, y, s, col, size, wt).setDepth(52);
    this.hud = this.add.graphics().setDepth(50);
    const t = this.tx;
    t.call = f(208, 4.5, '', AMBER, 4.6, '600').setOrigin(0.5, 0).setStroke('#000000', 1.4).setWordWrapWidth(196).setAlign('center');   // clear of the name plate at the top left
    for (let i = 0; i < 70; i++) this.labels.push(f(0, 0, '', WHITE, 3.1));
    t.big = f(214, 60, '', WHITE, 8, '700').setOrigin(0.5).setStroke('#000000', 2);
    t.cap = f(160, 136, '', WHITE, 5.2, '600').setOrigin(0.5, 0).setStroke('#000000', 1.6).setWordWrapWidth(270).setAlign('center');
    t.src = f(160, 170, '', DIM, 3.4, '600').setOrigin(0.5, 0).setStroke('#000000', 1);
  }
  hudList() { return [this.hud, ...Object.values(this.tx), ...this.labels]; }
  say(s: string, hold = 4) { this.call = s; this.callT = this.t + hold; }
  once(key: string, s: string, hold = 4.5, sound?: () => void) { if (this.said.has(key)) return; this.said.add(key); this.say(s, hold); sound?.(); }
  /** A label from the pool, for this frame. */
  lab(x: number, y: number, s: string, col = WHITE, ox = 0, oy = 0) { const l = this.labels[this.li++]; if (!l) return; if (l.text !== s) l.setText(s); if (l.style.color !== col) l.setColor(col); l.setOrigin(ox, oy).setPosition(x, y).setVisible(true); }

  // ------------------------------------------------------------------ the loop
  update(_t: number, dms: number) {
    if (this.ended) return;
    const dt = Math.min(0.05, dms / 1000); this.t += dt; this.dtNow = dt;
    const ix = (just('right') ? 1 : 0) - (just('left') ? 1 : 0), iy = (just('down') ? 1 : 0) - (just('up') ? 1 : 0), ptr = this.ptr!;
    ptr.keys(ix, iy); const tap = ptr.tap(), a = !AUTO && just('a'), b = !AUTO && just('b');
    if (AUTO) this.bot(dt);
    if (this.boomT >= 0) this.boomT += dt;
    if (this.phase === 'sign') this.stepSign(dt, !AUTO && (a || b || tap));
    else if (this.act === 'turn') this.stepTurn(dt, !AUTO && (a || b || tap));
    else if (this.phase === 'design') this.stepDesign(AUTO ? 0 : ix, AUTO ? 0 : iy, a, b, AUTO ? false : tap);
    else if (this.phase === 'cast') { const c = this.cast!; this.stepCast(dt, AUTO ? c.gas < 0.04 && c.rate < 0.45 : held('a') || ptr.down); }
    else if (this.phase === 'cure') this.stepCure(dt);
    else if (this.act === 'solid') this.stepFire(dt);
    else this.stepHFire(dt);
    this.draw();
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
      { name: 'CORE', val: CORE_NAME[k] }, { name: 'BORE', val: mm(sp.bore[d.bore]) },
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
    if (rows[row].off) { snd.deny(); this.say(`A ${CORE_NAME[this.sm.kind()].toLowerCase()} core has no ${rows[row].name.toLowerCase()} to set`, 3); return false; }
    if (this.act === 'solid') {
      const sp = this.p.solid, key = S_KEYS[row], list = key === 'core' ? sp.cores : sp[key], d = { ...this.sm.d };
      const v = key === 'core' ? (d.core + dir + list.length) % list.length : clamp(d[key] + dir, 0, list.length - 1);
      if (v === d[key]) { snd.deny(); return false; }
      d[key] = v; if (!this.sm.fits(d)) { snd.deny(); this.say('No web left: the points would reach the case', 3); return false; }
      this.sm.d = d;
      if (this.coach === 1 && key === 'core') { this.coach = 2; this.say('The section and the dashed prediction follow the core. ↑ ↓ choose another row; the curve must sit in the green band', 7); }
    } else {
      const sp = this.p.hybrid, key = H_KEYS[row], list = sp[key], d = { ...this.hm.d }, v = clamp(d[key] + dir, 0, list.length - 1);
      if (v === d[key]) { snd.deny(); return false; }
      d[key] = v; if (!this.hm.fits(d)) { snd.deny(); this.say('No room: the ports would run into each other or the case', 3); return false; }
      this.hm.d = d;
    }
    snd.move(); this.showFired = false; this.refresh(); return true;
  }
  /** Space on the chosen row. */
  press(row = this.row) {
    const rows = this.rows(), r = rows[row]; if (!r) return;
    if (!r.act) return void this.adjust(1, row);
    if (this.act === 'solid') { if (row === 6) this.startCast(); else this.goOn(); }
    else if (row === 5) this.fireHybrid(); else this.signOff();
  }
  /** The prediction for the design as it stands, and the section's picture. */
  refresh() {
    if (this.act === 'hybrid') {
      const m = this.hm, sp = this.p.hybrid, a = m.aEst();
      this.hpred = m.aKnown ? [m.fire(m.d, a)] : [m.fire(m.d, a * sp.aBand[0]), m.fire(m.d, a), m.fire(m.d, a * sp.aBand[1])];
      this.hpredV = m.judge(this.hpred[this.hpred.length > 1 ? 1 : 0]);
    } else {
      const m = this.sm, sp = this.p.solid, a = m.aEst();
      this.pred = m.aKnown ? [m.predict(m.d, a)] : [m.predict(m.d, a * sp.aBand[0]), m.predict(m.d, a), m.predict(m.d, a * sp.aBand[1])];
      this.predV = m.judge(this.pred[this.pred.length > 1 ? 1 : 0]);
    }
    this.paintDisc();
  }
  /** The row under a point, and which of its arrows (−1, +1; 0 for neither). */
  rowAt(x: number, y: number): [number, number] {
    const [bx, by, bw] = BOX.rows, n = this.rows().length; if (x < bx || x > bx + bw) return [-1, 0];
    for (let i = 0; i < n; i++) { const ry = by + 7.5 + i * ROW; if (y >= ry && y < ry + ROW) return [i, x > bx + bw - 12 ? 1 : x > bx + 34 && x < bx + 46 ? -1 : 0]; }
    return [-1, 0];
  }
  stepDesign(ix: number, iy: number, a: boolean, b: boolean, tap: boolean) {
    const n = this.rows().length, ptr = this.ptr!, lab = this.act === 'solid';
    if (this.row >= n) this.row = n - 1;
    if (this.eggSel) { if (a) this.findEgg(); if (ix < 0 || iy || b) { this.eggSel = false; snd.move(); } ix = 0; iy = 0; a = false; b = false; }
    else if (ix > 0 && lab && this.row === n - 1 && !this.eggFound) { this.eggSel = true; snd.move(); ix = 0; }
    if (iy) { this.row = (this.row + iy + n) % n; snd.move(); if (this.coach === 2) { this.coach = 3; this.say('Enter casts this grain and fires it: the first firing measures the burn rate, which is only a guess so far', 7); } }
    if (ix) this.adjust(ix);
    if (a) this.press();
    if (b) { if (lab) this.startCast(); else this.fireHybrid(); }
    if (tap) {
      const px = ptr.x, py = ptr.y, e = this.eggAt();
      if (lab && Math.hypot(px - e.x, py - e.y) < e.r + 2) this.findEgg();
      else { const [i, z] = this.rowAt(px, py); if (i >= 0) { this.eggSel = false; const r = this.rows()[i]; if (z && !r.act) { this.row = i; this.adjust(z, i); } else if (i === this.row && r.act) this.press(i); else { this.row = i; snd.move(); } } }
    }
    this.au?.burn(0); this.au?.pump(0); this.au?.pour(0);
  }
  /** The rocket pack on the shelf, on the screen: the 2D lab's, or where the 3D lab puts it. */
  eggAt() { return this.x3 ? this.x3.pack() : LAB.pack; }
  findEgg() {
    if (this.eggFound) return; this.eggFound = true; this.eggSel = false; snd.pickup();
    this.say('The rocket pack on the shelf next door: he tried it on roller blades in the Fisher & Paykel car park, and fell over (Metro, 2008)', 7);
  }

  // ------------------------------------------------------------------ act one: cast, cure, fire
  startCast() {
    if (this.phase !== 'design' || this.act !== 'solid') return;
    this.phase = 'cast'; this.cast = new Cast(CAST); this.armed = false; this.pouring = false; this.eggSel = false; this.showFired = false; snd.select();
    this.say('Under vacuum: wait for the bubbles to rise out. Then hold Space to pour, slowly', 6);
    if (this.coach && this.coach < 4) this.coach = 4;
  }
  /** One step of the cast: `hold` is Space or the pointer held. A press that began before the cast did does not pour. */
  stepCast(dt: number, hold: boolean) {
    const c = this.cast!, sp = this.p.solid;
    if (!hold) this.armed = true;
    this.pouring = hold && this.armed; c.step(dt, this.pouring);
    this.au?.pump(c.poured < 1 ? 1 : 0); this.au?.pour(c.rate > 0.02 && !c.done ? c.rate : 0);
    if (c.rate > c.c.ok + 0.02) this.once('fast' + this.sm.fires, 'Too fast: it is folding air in. Let go until the rate is back in the green', 3.5, () => snd.deny());
    if (c.done) {
      this.voids = makeVoids(this.sm, this.sm.d, c.trapped, this.seed++); this.sm.weeks += sp.weeks.cycle; this.phase = 'cure'; this.cureT = 0; snd.select();
      this.say(c.fault() ? `Cast, but it ${c.fault()}. Curing: ${sp.weeks.cycle} weeks` : `A clean cast. Curing, then to the cell: ${sp.weeks.cycle} weeks`, 4);
    } else if (c.set) {
      this.sm.weeks += 1; this.phase = 'design'; snd.deny(); this.au?.pump(0); this.au?.pour(0);
      this.say('The mix set in the pot before the mould was full: scrapped, and a week gone', 5);
    }
  }
  stepCure(dt: number) { this.cureT += dt; this.au?.pump(0); this.au?.pour(0); if (this.cureT > 1.8) this.startFire(); }
  startFire() {
    const m = this.sm, sp = this.p.solid;
    this.fired = m.fire(m.d, this.voids, sp.a); this.firedV = m.judge(this.fired); m.fires++; this.phase = 'fire'; this.fireT = -LEAD; this.boomT = -1; this.postT = 0; this.showFired = true;
    this.say('The game’s own test cell, from behind the blast wall: firing', LEAD + 1);
  }
  /** Which sample of the firing is on the screen. */
  fireIdx() { const tr = this.act === 'solid' ? this.fired : this.hfired; return tr ? clamp(Math.floor(this.fireT / tr.dt), 0, tr.F.length - 1) : 0; }
  stepFire(dt: number) {
    const tr = this.fired!, sp = this.p.solid; this.fireT += dt;
    const i = this.fireIdx(), on = this.fireT >= 0 && this.fireT <= tr.tb + 0.05 && this.boomT < 0;
    if (tr.burst >= 0 && this.fireT >= tr.burst && this.boomT < 0) { this.boomT = 0; snd.crash(); this.cameras.main.shake(350, 0.012); }
    this.au?.burn(on ? tr.P[i] / sp.pLimit : 0);
    if (this.fireT >= 0) this.paintDisc();
    if (this.fireT > (tr.burst >= 0 ? tr.burst : tr.tb) + 1.6) this.endFire();
  }
  endFire() {
    const m = this.sm, sp = this.p.solid, tr = this.fired!, v = this.firedV!; this.phase = 'design'; this.au?.burn(0);
    const first = !m.aKnown && !v.burst; if (first) m.aKnown = true;
    const rate = first ? ` Burn rate measured: ${Math.round((sp.a / sp.aGuess - 1) * 100)} % ${sp.a > sp.aGuess ? 'faster' : 'slower'} than the guess; the prediction is exact now.` : '';
    const clean = this.voids.length ? m.judge(m.fire(m.d, [], sp.a)).ok : false;
    if (v.ok) {
      const st = m.stars(); this.s1 = Math.max(this.s1, st); this.row = 7; snd.power();
      this.say(`Inside the envelope in week ${m.weeks}: ${st} star${st === 1 ? '' : 's'}. GO ON ▸ with Space.${rate}`, 8);
    } else {
      snd.deny(); if (this.row > 6) this.row = 6;
      this.say(v.burst ? `The case split at ${(tr.peak / 1e6).toFixed(1)} MPa: a void that size is a great deal of burning surface at once. Week ${m.weeks}.` : `Week ${m.weeks}: ${v.why}.${this.voids.length ? (clean ? ' The voids did it: cast clean, this grain fits.' : ' The voids made it worse.') : ''}${rate}`, 8);
    }
    this.refresh();
  }
  goOn() {
    if (this.act !== 'solid' || this.phase !== 'design') return; if (this.s1 <= 0) return void snd.deny();
    this.act = 'turn'; this.turnT = 0; this.eggSel = false; this.au?.burn(0); snd.select();
  }

  // ------------------------------------------------------------------ the turn
  stepTurn(dt: number, skip: boolean) {
    const k0 = Math.floor(this.turnT / TURN_S); this.turnT += dt;
    if (skip) { const px = this.ptr!.x, py = this.ptr!.y, e = this.eggAt(); if (this.ptr!.down && Math.hypot(px - e.x, py - e.y) < e.r + 2 && !this.eggFound) this.findEgg(); else if (this.turnT - k0 * TURN_S > 1.2) { this.turnT = (k0 + 1) * TURN_S; snd.move(); } }
    if (this.turnT >= TURN.length * TURN_S) this.toHybrid();
  }
  toHybrid() {
    if (this.act !== 'turn') return;
    this.act = 'hybrid'; this.phase = 'design'; this.row = 0; this.showFired = false; this.discKey = ''; this.refresh();
    this.say(AUTO ? 'The hybrid booster' : 'The booster on the game’s own stand: the liquid oxidiser’s tank ahead, the fuel grain and its port at the back. Enter fires it', 7);
    if (AUTO) this.planHybrid();
  }

  // ------------------------------------------------------------------ act two: the booster
  fireHybrid() {
    if (this.act !== 'hybrid' || this.phase !== 'design') return;
    const m = this.hm, sp = this.p.hybrid;
    if (!m.light()) { snd.deny(); return void this.say(`Over the launch mass: ${m.launch().toFixed(1)} of ${sp.mass.launch} kg. Less oxidiser, or a shorter grain`, 4); }
    this.hfired = m.fire(m.d, sp.a); this.hfiredV = m.judge(this.hfired); m.fires++; this.phase = 'fire'; this.fireT = -LEAD; this.boomT = -1; this.postT = 0; this.showFired = true; snd.select();
    this.say(`Firing ${m.fires}: tank up to pressure, igniter`, LEAD + 1);
  }
  stepHFire(dt: number) {
    const tr = this.hfired!, sp = this.p.hybrid;
    if (this.fireT < 0) this.fireT = Math.min(0, this.fireT + dt); else if (this.fireT < tr.tb) this.fireT = Math.min(tr.tb, this.fireT + dt * sp.speed); else this.postT += dt;
    const i = this.fireIdx(), on = this.fireT >= 0 && this.fireT < tr.tb;
    if (!on && this.fireT >= tr.tb && tr.end === 'through' && this.boomT < 0) { this.boomT = 0; snd.crash(); this.cameras.main.shake(350, 0.01); }
    this.au?.burn(on ? tr.P[i] / sp.pLimit : 0, 0.6);
    if (this.fireT >= 0) this.paintDisc();
    if (this.postT > 1.6) this.endHFire();
  }
  endHFire() {
    const m = this.hm, sp = this.p.hybrid, tr = this.hfired!, v = this.hfiredV!; this.phase = 'design'; this.au?.burn(0);
    const first = !m.aKnown && tr.tb > 2; if (first) m.aKnown = true;
    const rate = first ? ` Regression measured: ${Math.round((sp.a / sp.aGuess - 1) * 100)} % ${sp.a > sp.aGuess ? 'faster' : 'slower'} than the guess; the prediction is exact now.` : '';
    if (v.ok) {
      const st = m.stars(tr); this.s2 = Math.max(this.s2, st); this.row = 6; snd.power();
      const more = st === 3 ? '' : !v.q3 ? ` Three stars want ${Math.round(sp.stars.sliver3 * 100)} % of the fuel or less left and the tank empty.` : ` Three stars wanted it within ${sp.stars.fires3} firings.`;
      this.say(`Mach ${tr.mach.toFixed(1)} at burnout, ${Math.round(tr.sliver * 100)} % of the fuel and ${Math.round(tr.oxLeft * 100)} % of the oxidiser left: ${st} star${st === 1 ? '' : 's'}. SIGN OFF ▸ with Space.${more}${rate}`, 9);
    } else {
      snd.deny(); if (this.row > 5) this.row = 5;
      const what = v.through ? `The web burned through after ${tr.tb.toFixed(0)} s, with ${Math.round(tr.oxLeft * 100)} % of the oxidiser still in the tank` : !v.peakOk ? `The chamber went over its limit: ${(tr.peak / 1e6).toFixed(1)} of ${(sp.pLimit / 1e6).toFixed(1)} MPa` : `Only Mach ${tr.mach.toFixed(1)} of the ${sp.flight.mach} wanted${tr.end === 'starved' ? ': the tank could no longer push the oxidiser in' : ''}`;
      this.say(`${what}.${rate}`, 8);
    }
    this.discKey = ''; this.refresh();
  }
  signOff() {
    if (this.act !== 'hybrid' || this.phase !== 'design') return; if (this.s2 <= 0) return void snd.deny();
    this.phase = 'sign'; this.signT = 0; snd.select();
  }
  stepSign(dt: number, skip: boolean) { this.signT += dt; if ((skip && this.signT > 1.2) || this.signT > 6.5) this.end(); }
  end() {
    if (this.ended) return; this.ended = true; this.au?.stop(); music.stop(0.5);
    const sp = this.p.solid, hp = this.p.hybrid, tr = this.hfired!, stars = Math.min(this.s1, this.s2), egg = this.eggFound;
    const title = stars === 3 ? 'To the exact thrust' : stars === 2 ? 'Inside the envelope' : 'Signed off';
    const text = `The bar’s motor inside its envelope by week ${this.sm.weeks} (${this.s1} star${this.s1 === 1 ? '' : 's'}); the booster good for Mach ${tr.mach.toFixed(1)} after ${this.hm.fires} firing${this.hm.fires === 1 ? '' : 's'} (${this.s2} star${this.s2 === 1 ? '' : 's'}).${stars < 3 ? ` Three stars want a passing firing by week ${sp.weeks.s3}, and a booster that leaves ${Math.round(hp.stars.sliver3 * 100)} % of its fuel or less and an empty tank within ${hp.stars.fires3} firings.` : ''}`;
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
    const round = () => {
      let plan: Design | undefined;
      q.push(() => { plan ||= this.sm.plan().d; const k = sp.cores[plan.core]; return this.toward(S_KEYS, () => this.sm.d, plan, (key) => (key === 'points' && (k === 'tube' || k === 'rod')) || (key === 'depth' && k === 'tube'), 'core'); });
      wait(0.5);
    };
    wait(1.2); round();
    q.push(() => { this.row = this.rows().length - 1; }); q.push(() => { this.eggSel = true; }); wait(0.6); q.push(() => this.findEgg()); wait(0.6);   // along the shelf: the rocket pack
    q.push(() => { this.row = 6; this.press(); }); q.push(() => this.phase === 'design'); wait(1);
    q.push(() => { if (this.s1 > 0) return true; round(); q.push(() => { this.row = 6; this.press(); }); q.push(() => this.phase === 'design'); wait(1); q.push(() => { this.row = 7; this.press(); }); return true; });
    q.push(() => { if (this.act === 'solid' && this.s1 > 0 && this.queue.length <= 1) { this.row = 7; this.press(); } });
  }
  planHybrid() {
    const q = this.queue, wait = (s: number) => { let t = 0; q.push(() => (t += 1 / 60) >= s); };
    const round = () => { let plan: HDesign | undefined; q.push(() => { plan ||= this.hm.plan().d; return this.toward(H_KEYS, () => this.hm.d, plan, () => false); }); wait(0.5); q.push(() => { this.row = 5; this.press(); }); q.push(() => this.phase === 'design'); wait(1); };
    wait(1.2); round();
    q.push(() => { if (this.s2 < 3) { round(); q.push(() => { this.row = 6; this.press(); }); } else q.push(() => { this.row = 6; this.press(); }); return true; });
  }
  bot(dt: number) {
    this.botT += dt; if (this.botT < 0.12 || !this.queue.length) return; this.botT = 0;
    if (this.act === 'turn' || this.phase === 'sign') return;
    const r = this.queue[0](); if (r === undefined || r === true) this.queue.shift();
  }

  // ------------------------------------------------------------------ drawing
  /** Paint the section through the grain: the design's, or the firing's as it burns. */
  paintDisc() {
    const firing = this.phase === 'fire' && this.fireT >= 0, i = this.fireIdx();
    if (this.act === 'hybrid') {
      const sp = this.p.hybrid, d = this.hm.d, n = sp.ports[d.ports], r0 = sp.port[d.port] / 2, tr = this.hfired;
      const key = firing ? '' : `h${d.ports}|${d.port}|${this.showFired}`; if (key && key === this.discKey) return; this.discKey = key;
      const r = (firing || this.showFired) && tr ? tr.R[firing ? i : tr.R.length - 1] : r0;
      paintPorts(this.discData, N, sp.rg, this.hm.centres(n), r, r0, firing && this.fireT < tr!.tb, this.t, this.hm.rEnd(n));
    } else {
      const m = this.sm, d = m.d, g = m.geo(d, N), tr = this.fired;
      const key = firing ? '' : `s${d.core}|${d.bore}|${d.points}|${d.depth}`; if (key && key === this.discKey) return; this.discKey = key;
      const burst = !!tr && tr.burst >= 0 && this.fireT >= tr.burst;
      paintSection(this.discData, g, m.sp.rc, firing ? (burst ? tr!.W[tr!.W.length - 1] : tr!.W[i]) : -1, firing ? this.voids : [], this.t);
    }
    this.disc.getContext().putImageData(this.discData, 0, 0); this.disc.refresh();
  }
  draw() {
    const g = this.hud, w = this.world, gl = this.glow; g.clear(); w.clear(); gl?.clear(); this.back.clear(); this.li = 0;
    for (const l of this.labels) l.setVisible(false);
    const tx = this.tx; for (const k of Object.keys(tx)) if (k !== 'call') tx[k].setVisible(false);
    const story = this.act === 'turn' || this.phase === 'sign';
    if (this.t > this.callT) this.call = this.idleCall();
    tx.call.setText(this.call).setVisible(!story);
    if (this.call && !story) { const b = tx.call.getBounds(); g.fillStyle(INK, 0.6).fillRoundedRect(b.x - 2.5, b.y - 1, b.width + 5, b.height + 2, 2.5); }
    const view = this.act === 'hybrid' ? 2 : this.act === 'solid' && this.phase === 'fire' ? 1 : 0;
    if (!this.x3) this.bg.forEach((b, i) => b.setVisible(i === view));
    const firing = this.phase === 'fire' && this.fireT >= 0, trS = this.fired, trH = this.hfired;
    const burn = !firing ? 0 : this.act === 'solid' ? (this.boomT >= 0 ? 0 : clamp(trS!.P[this.fireIdx()] / this.p.solid.pLimit, 0, 1.5) * (this.fireT <= trS!.tb ? 1 : 0)) : this.fireT < trH!.tb ? clamp(trH!.P[this.fireIdx()] / this.p.hybrid.pLimit, 0, 1.5) : 0;
    this.hf?.set({ act: view, burn, boom: this.boomT >= 0 ? Math.max(0, 1 - this.boomT / 0.5) : 0 });
    this.discImg.setVisible(!story);
    const pk = this.act === 'turn' ? 'grain_peter_bar' : this.phase === 'cast' ? 'grain_peter_g' : 'grain_peter';
    if (pk !== this.peterKey || this.x3) { this.peterKey = pk; this.peter.setTexture(pk); this.peter.setDisplaySize(26.8, 38); }
    const p3 = this.x3 ? this.x3.peter(this.act === 'turn') : undefined;   // XG: where the 3D lab's floor puts him, at its scale; out of the picture in the close-up on the bench
    if (p3) { this.peter.setDisplaySize(1.73 * p3.k * (26.8 / 38), 1.73 * p3.k); this.back.fillStyle(0x000000, 0.22).fillEllipse(p3.x, p3.y - 0.4, 0.62 * p3.k, 0.1 * p3.k); }
    const pour = !this.x3 && this.act === 'solid' && this.phase === 'cast';   // SD and HD: he stands at the casting stand, turned to it
    this.peter.setFlipX(pour).setVisible(view === 0 && (!this.x3 || !!p3)).setPosition(p3 ? p3.x : this.act === 'turn' ? 207 : pour ? LAB.pour : LAB.peter, p3 ? p3.y : LAB.floor + (this.act === 'turn' ? 3 : 0)).setDepth(this.act === 'turn' ? 31 : 11);
    if (story) { this.drawStory(g); this.x3?.set(this, view, burn); return; }
    this.drawDisc(w);
    if (this.act === 'solid') {
      if (this.phase === 'fire') { if (!this.x3) this.drawMotor(w, gl); } else this.drawLab(w, g);
      this.drawTraceS(g); this.drawCalS(g);
      if (this.phase === 'cast' || this.phase === 'cure') this.drawCast(g); else this.drawRows(g);
    } else { if (!this.x3) this.drawBooster(w, gl); this.drawTraceH(g); this.drawCalH(g); this.drawRows(g); }
    if (this.boomT >= 0 && this.boomT < 0.35) g.fillStyle(0xfff4d8, 0.55 * (1 - this.boomT / 0.35)).fillRect(0, 0, W, H);
    this.x3?.set(this, view, burn);
  }
  idleCall() {
    if (this.act === 'solid') {
      if (this.phase === 'cast') { const c = this.cast!; return c.poured <= 0 && c.gas > 0.12 ? 'Wait: bubbles are still rising out of the mix' : 'Hold Space to pour: keep the rate in the green, and finish before the pot life is gone'; }
      if (this.phase === 'cure') return `Curing · week ${this.sm.weeks}`;
      if (this.phase === 'fire') return this.fireT < 0 ? 'Firing' : '';
      if (this.s1 > 0) return 'It passed: GO ON ▸ with Space, or cast another';
      return this.predV?.ok ? (this.sm.aKnown ? 'The model says it fits: Enter casts and fires it' : 'It fits on a guessed burn rate: Enter casts and fires it, and measures the rate') : `The model says: ${this.predV?.why}. ← → change the chosen row`;
    }
    if (this.act === 'hybrid') {
      if (this.phase === 'fire') return '';
      if (this.s2 > 0) return this.s2 === 3 ? 'It passed with three stars: SIGN OFF ▸ with Space' : 'It passed: SIGN OFF ▸ with Space, or fire a better one';
      if (!this.hm.light()) return `Over the launch mass: ${this.hm.launch().toFixed(1)} of ${this.p.hybrid.mass.launch} kg`;
      return this.hpredV?.ok ? 'The model says it passes: Enter fires it' : `The model says: ${this.hpredV?.why}. ← → change the chosen row`;
    }
    return '';
  }
  /** The frame round the section: a backing, the liner and the case, a title, and what the core's shape does. */
  drawDisc(w: Gfx) {
    const [bx, by, bw, bh] = BOX.disc, r = DISC.r, solid = this.act === 'solid', b = this.back;
    b.fillStyle(INK, 0.86).fillRoundedRect(bx, by, bw, bh, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(bx, by, bw, bh, 3);
    if (solid) { w.lineStyle(1.3, 0xc4aa78, 1).strokeCircle(DISC.x, DISC.y, r + 0.65); w.lineStyle(3.2, 0x9aa4b0, 1).strokeCircle(DISC.x, DISC.y, r + 2.9); w.lineStyle(0.5, 0xe6ecf2, 0.8).strokeCircle(DISC.x, DISC.y, r + 3.6); w.lineStyle(0.4, 0x3a4048, 1).strokeCircle(DISC.x, DISC.y, r + 4.5); }
    else { w.lineStyle(1.1, 0x963c2e, 1).strokeCircle(DISC.x, DISC.y, r + 0.55); w.lineStyle(3.4, 0x17191d, 1).strokeCircle(DISC.x, DISC.y, r + 2.8); w.lineStyle(0.35, 0x565c68, 0.9); for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; w.lineBetween(DISC.x + Math.cos(a) * (r + 1.3), DISC.y + Math.sin(a) * (r + 1.3), DISC.x + Math.cos(a + 0.09) * (r + 4.3), DISC.y + Math.sin(a + 0.09) * (r + 4.3)); } w.lineStyle(0.4, 0x6a7280, 0.9).strokeCircle(DISC.x, DISC.y, r + 4.5); }
    this.lab(bx + 3, by + 2, solid ? 'THE GRAIN, CUT ACROSS' : 'THE FUEL GRAIN, CUT ACROSS');
    if (solid) { const sh = this.sm.shape(); this.lab(bx + bw / 2, by + bh - 2, `${CORE_NAME[this.sm.kind()]} · ${sh.toUpperCase()}`, sh === 'neutral' ? GREEN : AMBER, 0.5, 1); }
    else { const sp = this.p.hybrid, d = this.hm.d, n = sp.ports[d.ports]; this.lab(bx + bw / 2, by + bh - 2, `WEB ${((this.hm.rEnd(n) - sp.port[d.port] / 2) * 1000).toFixed(0)} mm`, n > 1 ? AMBER : GREEN, 0.5, 1); }
  }
  /** Act one's lab, alive: the bubbles in the jar and the pour while casting, the parcel's and the shelf's glints. */
  drawLab(w: Gfx, g: Gfx) {
    const e = this.eggAt(), t = this.t;
    if (this.eggSel) g.lineStyle(0.8, 0xffcf6b, 0.6 + 0.4 * Math.sin(t * 6)).strokeCircle(e.x, e.y, e.r);
    else if (!this.eggFound && t % 6 < 0.35) { const k = Math.sin(((t % 6) / 0.35) * Math.PI); g.lineStyle(0.4, 0xffffff, 0.8 * k).lineBetween(e.x - 2 * k, e.y - 5, e.x + 2 * k, e.y - 5).lineBetween(e.x, e.y - 5 - 2 * k, e.x, e.y - 5 + 2 * k); }
    const c = this.cast, B = LAB.bench - 1.8, x3 = this.x3;
    // where the mix's surface in the pot and the mould's foot are, and the scale there (units to the metre)
    const pot = { x: 138, y: B - 7.6, k: 21 }, mo = x3 ? x3.mould() : { x: LAB.mould.x, y: LAB.mould.y - 0.8, k: 24 }, mh = 10.4, mw = 4.2;
    if (this.phase === 'cast' && c) {
      // the beaker tipping over the mould (XG: in his gloved hand, close up; the 3D pot and mould bubble and fill themselves)
      if (x3) return this.drawPour(w, mo, c.rate, c.poured, true);
      const n = Math.round(c.gas * 14 * (1 - c.poured)); for (let k = 0; k < n; k++) { const ph = (t * (0.7 + (k % 5) * 0.13) + k * 0.37) % 1; w.fillStyle(0xe8f0f4, 0.8 * (1 - ph)).fillCircle(pot.x + (((k * 2.7) % 6.4) / 6.4 - 0.5) * 0.3 * pot.k, pot.y - ph * 0.3 * pot.k, 0.35 + 0.25 * (k % 3)); }
      w.fillStyle(0x8e8688, 1).fillRect(mo.x - mw / 2, mo.y - mh * c.poured, mw, mh * c.poured); w.fillStyle(0xb8c0cc, 1).fillRect(mo.x - 0.45, mo.y - mh, 0.9, mh);
      this.drawPour(w, mo, c.rate, c.poured, false);
    } else if (this.phase === 'cure' && !x3) { w.fillStyle(0x8e8688, 1).fillRect(mo.x - mw / 2, mo.y - mh, mw, mh); w.fillStyle(0xb8c0cc, 1).fillRect(mo.x - 0.45, mo.y - mh, 0.9, mh); }
  }
  /** XG's close-up on the bench: his gloved hand holding the beaker over the mould, tipping it as the pour quickens, and the stream down to the mix. */
  drawPour(w: Gfx, mo: { x: number; y: number; k: number }, rate: number, poured: number, hand: boolean) {
    const k = mo.k * 1.5, lx = mo.x + 0.03 * mo.k, ly = mo.y - 0.44 * mo.k - (hand ? 0.06 : 0.09) * mo.k, th = 0.22 + 1.05 * clamp(rate / 0.7, 0, 1), cs = Math.cos(th), sn = Math.sin(th);
    const P = (x: number, y: number): [number, number] => [lx + (x * cs + y * sn) * k, ly + (-x * sn + y * cs) * k];
    const quad = (col: number, a: number, pts: [number, number][]) => { w.fillStyle(col, a).beginPath(); pts.forEach(([x, y], i) => { const [px, py] = P(x, y); if (i) w.lineTo(px, py); else w.moveTo(px, py); }); w.closePath().fillPath(); };
    const bw = 0.1, bh = 0.125;
    if (rate > 0.02 && poured < 1) w.fillStyle(0x5c5658, 1).fillRect(lx - 0.3 - 0.6 * rate, ly, 0.6 + 1.2 * rate, mo.y - 0.42 * mo.k * poured - ly);
    // the sleeve and the glove's cuff behind the beaker, the palm
    if (hand) { const [wx, wy] = P(bw + 0.05, bh * 0.55), [ex, ey] = [wx + 0.95 * k, wy + 0.5 * k];
    w.lineStyle(0.105 * k, 0x15171c, 1).lineBetween(wx + 0.06 * k, wy + 0.032 * k, ex, ey).lineStyle(0.1 * k, 0x6fb0e6, 1).lineBetween(wx - 0.02 * k, wy - 0.01 * k, wx + 0.07 * k, wy + 0.037 * k);
    w.fillStyle(0x6fb0e6, 1).fillCircle(...P(bw + 0.012, bh * 0.52), 0.056 * k); }
    // the beaker: its glass, the mix left in it, a pale rim
    quad(0xe9eef2, 0.92, [[0, 0], [bw, 0], [bw * 0.94, bh], [bw * 0.06, bh]]);
    const left = 1 - 0.8 * poured; quad(0x5c5658, 1, [[bw * 0.04, bh * (1 - 0.8 * left)], [bw * 0.97, bh * (1 - 0.8 * left)], [bw * 0.93, bh * 0.97], [bw * 0.08, bh * 0.97]]);
    if (rate > 0.02) quad(0x5c5658, 1, [[0, 0], [bw * 0.3, bh * 0.05], [bw * 0.08, bh * (1 - 0.8 * left) + 0.004], [bw * 0.02, bh * 0.2]]);
    const [r0x, r0y] = P(0, 0), [r1x, r1y] = P(bw, 0); w.lineStyle(0.012 * k, 0xffffff, 0.9).lineBetween(r0x, r0y, r1x, r1y);
    // four fingers round its front, and their shading
    if (hand) for (let j = 0; j < 4; j++) { const y = bh * (0.2 + 0.2 * j), [ax, ay] = P(bw * (0.3 + 0.03 * j), y), [bx, by] = P(bw * 1.02, y + 0.004);
      w.lineStyle(0.024 * k, 0x6fb0e6, 1).lineBetween(ax, ay, bx, by); w.fillStyle(0x6fb0e6, 1).fillCircle(ax, ay, 0.012 * k); w.lineStyle(0.004 * k, 0x3f7fba, 0.8).lineBetween(...P(bw * (0.3 + 0.03 * j), y + 0.011), ...P(bw * 1.02, y + 0.015)); }
  }
  /** Act one's motor in the cell, cut along its length: the case, the grain burning back from its core, the nozzle and the plume. */
  drawMotor(w: Gfx, gl?: Gfx) {
    const sp = this.p.solid, d = this.sm.d, tr = this.fired!, k = CELL.k, y = CELL.y, x0 = CELL.x0, L = sp.length[d.length] * k, R = sp.rc * k, t = this.t;
    const i = this.fireIdx(), burst = this.boomT >= 0, lit = this.fireT >= 0 && this.fireT <= tr.tb && !burst, wb = this.fireT < 0 ? 0 : tr.W[i], F = lit ? tr.F[i] : 0, kind = this.sm.kind(), rb = this.sm.rb(), ro = this.sm.ro();
    const xg = x0 + 3, xn = xg + L, rt = (sp.throat[d.throat] / 2) * k, re = R * 0.72, xe = xn + 16;
    // the cradles on the rail, and the lamp
    for (const cx of [x0 + L * 0.28, x0 + L * 0.82]) { w.fillStyle(0x2f63b4, 1).fillRect(cx - 2.2, y + R + 2.4, 4.4, 86 - (y + R + 2.4)); w.fillStyle(0x1d2026, 1).fillRect(cx - 4, y + R + 1.4, 8, 1.6); }
    if (this.fireT > -LEAD && Math.sin(t * 9) > 0) { w.fillStyle(0xff4a34, 1).fillCircle(128.5, 20, 2.6); if (gl) soft(gl, 128.5, 20, 9, 0xff3020, 0.5); }
    // the case, the liner, the propellant
    w.fillStyle(0x8f98a4, 1).fillRect(x0, y - R - 1.8, L + 7, 2 * R + 3.6); w.fillStyle(0xd4dae2, 1).fillRect(x0, y - R - 1.8, L + 7, 0.7); w.fillStyle(0x596069, 1).fillRect(x0, y + R + 1.1, L + 7, 0.7);
    w.fillStyle(0x596069, 1).fillRect(x0, y - R - 1.8, 3, 2 * R + 3.6);
    w.fillStyle(0xc4aa78, 1).fillRect(xg, y - R, L, 2 * R); w.fillStyle(0x857d80, 1).fillRect(xg, y - R + 0.6, L, 2 * R - 1.2);
    for (let j = 0; j < 46; j++) { const hx = xg + ((j * 37.7) % L), hy = y - R + 1 + ((j * 13.3) % (2 * R - 2)); w.fillStyle(0xb9b3b6, 0.5).fillRect(hx, hy, 0.4, 0.4); }
    // the core: hollow where the mandrel was and where it has burnt; a star's or slots' points reach further, part hollow
    const hot = (a: number) => (lit ? [0xff9a30, 0xffd070, 0xfff2c0][a] : this.fireT >= 0 ? 0x2b2622 : 0x16181d);
    const band = (r0: number, r1: number, col: number, al: number) => { const a = Math.min(R - 0.6, Math.max(0, r0 * k)), b = Math.min(R - 0.6, Math.max(0, r1 * k)); if (b <= a) return; w.fillStyle(col, al).fillRect(xg, y - b, L, b - a).fillRect(xg, y + a, L, b - a); };
    if (kind === 'rod') { band(Math.max(0, ro - wb), rb + wb, hot(0), 1); if (lit) band(Math.max(0, ro - wb) + 0.002, rb + wb - 0.002, hot(1), 1); }
    else { if (kind !== 'tube') band(rb + wb, ro + wb, hot(0), 0.55); band(0, rb + wb, hot(0), 1); if (lit) { band(0, (rb + wb) * 0.7, hot(1), 1); band(0, (rb + wb) * 0.35, hot(2), 1); } }
    // the nozzle: a steel closure, a graphite throat, a cone
    w.fillStyle(0x596069, 1).fillRect(xn, y - R - 1.8, 4, 2 * R + 3.6); w.fillStyle(0x24262b, 1).fillRect(xn, y - R + 1.5, 6, 2 * R - 3);
    w.fillStyle(lit ? 0xffe0a0 : 0x0c0d10, 1).fillRect(xn, y - rt, 6, 2 * rt);
    w.fillStyle(0x34373e, 1).fillTriangle(xn + 6, y - rt, xe, y - re, xe, y - re - 1.5).fillTriangle(xn + 6, y - rt, xn + 6, y - rt - 2.6, xe, y - re - 1.5).fillTriangle(xn + 6, y + rt, xe, y + re, xe, y + re + 1.5).fillTriangle(xn + 6, y + rt, xn + 6, y + rt + 2.6, xe, y + re + 1.5);
    if (lit) w.fillStyle(0xffd070, 0.9).fillTriangle(xn + 6, y - rt, xn + 6, y + rt, xe, y - re + 0.3).fillTriangle(xn + 6, y + rt, xe, y - re + 0.3, xe, y + re - 0.3);
    // the plume: a white-hot core, an orange sheath, and the white smoke of a metallised propellant
    if (lit) {
      const f = clamp(F / sp.band.hi, 0, 1.4), Lp = 96 * Math.sqrt(f), fl = 0.9 + 0.1 * Math.sin(t * 43) + 0.06 * Math.sin(t * 71), p = gl || w, al = gl ? 0.55 : 0.8;
      p.fillStyle(0xff7a1e, al * 0.6).fillTriangle(xe, y - re - 1, xe, y + re + 1, xe + Lp * fl, y); p.fillStyle(0xffb040, al).fillTriangle(xe, y - re, xe, y + re, xe + Lp * 0.78 * fl, y);
      w.fillStyle(0xfff4d0, 0.95).fillTriangle(xe, y - re * 0.6, xe, y + re * 0.6, xe + Lp * 0.5 * fl, y);
      for (let j = 0; j < 40; j++) { const ph = (t * 0.5 + j / 40 + (j % 7) * 0.13) % 1, px = xe + 22 + ph * 118 + Math.sin(j * 3.3) * 5, py = y - ph * ph * (16 + (j % 5) * 6) + Math.sin(j * 5.1) * (3 + 5 * ph); w.fillStyle(0xe9e7e2, 0.07 * (1 - ph) * Math.min(1, f * 1.5)).fillCircle(px, py, 4 + ph * 12 + (j % 3)); }
      if (gl) soft(gl, xe + 14, y, 44, 0xffc070, 0.2 * f);
    }
    if (burst) {   // the case split along its length: a black tear, the smoke of it, pieces bent out
      const xm = xg + L * 0.5, bt = this.boomT;
      w.fillStyle(0x0c0d10, 1).fillTriangle(xm - L * 0.3, y - R - 1.8, xm + L * 0.32, y - R - 1.8, xm + 2, y + R * 0.3).fillTriangle(xm - L * 0.2, y - R - 1.8, xm - 4, y + 3, xm + L * 0.1, y - R - 1.8);
      w.fillStyle(0x8f98a4, 1).fillTriangle(xm - L * 0.3, y - R - 1.8, xm - L * 0.12, y - R - 9, xm - L * 0.1, y - R - 1.8).fillTriangle(xm + L * 0.32, y - R - 1.8, xm + L * 0.2, y - R - 8, xm + L * 0.12, y - R - 1.8);
      for (let j = 0; j < 60; j++) { const ph = clamp(bt / 1.6, 0, 1), a = j * 2.4, rr = (4 + ph * (22 + (j % 7) * 5)) * (0.4 + ((j * 0.37) % 0.6)); w.fillStyle(j % 3 ? 0x3a3835 : 0x77726a, 0.09 * (1 - ph * 0.5)).fillCircle(xm + Math.cos(a) * rr * 1.3, y - 6 - ph * (14 + (j % 4) * 5) + Math.sin(a) * rr * 0.6, 5 + ph * 9 + (j % 4)); }
    }
  }
  /** Act two's booster on its stand, cut along its length: the carbon tank and its oxidiser, the injector, the grain and its port, the nozzle and the plume. */
  drawBooster(w: Gfx, gl?: Gfx) {
    const sp = this.p.hybrid, d = this.hm.d, tr = this.hfired, k = STAND.k, kr = STAND.kr, y = STAND.y, x1 = STAND.x1, t = this.t;
    const R = sp.rg * kr, Ro = R + 1.2, Lg = sp.length[d.length] * k, Lt = (sp.ox[d.ox] / (sp.rhoOx * Math.PI * sp.rg * sp.rg)) * k, nz = 11, inj = 2.6;
    const xg1 = x1 - nz, xg0 = xg1 - Lg, xt1 = xg0 - inj, xt0 = xt1 - Lt, firing = this.phase === 'fire', i = this.fireIdx(), lit = firing && this.fireT >= 0 && this.fireT < tr!.tb;
    const shown = (firing || this.showFired) && !!tr, frac = !shown ? 1 : firing ? 1 - (1 - tr!.oxLeft) * clamp(this.fireT / tr!.tb, 0, 1) : tr!.oxLeft, rNow = !shown ? sp.port[d.port] / 2 : tr!.R[firing ? i : tr!.R.length - 1], F = lit ? tr!.F[i] : 0;
    const through = shown && tr!.end === 'through' && (!firing || this.fireT >= tr!.tb);
    // saddles on the rail, the thrust post and its load cell at the head
    for (const cx of [xt0 + Lt * 0.25, xg0 + Lg * 0.5]) w.fillStyle(0x1d2026, 1).fillRect(cx - 3, y + Ro, 6, STAND.rail - (y + Ro));
    w.fillStyle(0x2f63b4, 1).fillRect(xt0 - Ro - 6.5, y - Ro - 1, 3.4, STAND.rail - (y - Ro - 1)); w.fillStyle(0xc9ced4, 1).fillRect(xt0 - Ro - 3.1, y - 2, 2.6, 4);
    // the carbon case: black, wound; a domed head
    w.fillStyle(0x15171b, 1).fillRoundedRect(xt0 - Ro, y - Ro, xg1 - (xt0 - Ro) + 2, 2 * Ro, { tl: Ro, bl: Ro, tr: 0.5, br: 0.5 });
    w.lineStyle(0.3, 0x4e5562, 0.7); for (let x = xt0 - Ro + 4; x < xg1; x += 3.2) w.lineBetween(x, y - Ro + 0.3, x + 2.2, y - R - 0.1);
    w.fillStyle(0x596069, 0.9).fillRect(xt0 - Ro + 3, y - Ro + 0.5, xg1 - xt0 + Ro - 4, 0.45);
    // the tank, cut open: gas above, the liquid lying along the bottom and falling as it is used
    w.fillStyle(0x222a34, 1).fillRoundedRect(xt0 - R * 0.75, y - R, Lt + R * 0.75, 2 * R, { tl: R * 0.9, bl: R * 0.9, tr: 0, br: 0 });
    if (frac > 0.005) { const hL = 2 * R * frac; w.fillStyle(0x86bfe6, 0.95).fillRoundedRect(xt0 - R * 0.75 * Math.min(1, frac * 1.6), y + R - hL, Lt + R * 0.75 * Math.min(1, frac * 1.6), hL, { tl: frac > 0.6 ? R * 0.9 : 0, bl: R * 0.9 * Math.min(1, frac * 1.6), tr: 0, br: 0 }); w.fillStyle(0xd4ecfa, 0.9).fillRect(xt0, y + R - hL, Lt, 0.5 + (lit ? 0.25 * Math.sin(t * 17) : 0)); }
    // the injector: a metal plate with its holes
    w.fillStyle(0xaab2bc, 1).fillRect(xt1, y - R, inj, 2 * R); for (const dy of [-R * 0.5, 0, R * 0.5]) w.fillStyle(0x1a1c20, 1).fillRect(xt1, y + dy - 0.35, inj, 0.7);
    // the grain: pale fuel, a liner, its ports (one, or the two or three the cut passes through)
    w.fillStyle(0x963c2e, 1).fillRect(xg0, y - R, Lg, 2 * R); w.fillStyle(0xe6d8b4, 1).fillRect(xg0, y - R + 0.5, Lg, 2 * R - 1);
    const n = sp.ports[d.ports], cs = n === 1 ? [0] : n === 7 ? [-2 * sp.rg / 3, 0, 2 * sp.rg / 3] : [-sp.rg / (1 + Math.sin(Math.PI / n)), sp.rg / (1 + Math.sin(Math.PI / n))];
    for (const c of cs) { const cy = y + c * kr, pr = Math.max(0.5, rNow * kr), top = Math.max(y - R + 0.5, cy - pr), bot = Math.min(y + R - 0.5, cy + pr);
      w.fillStyle(lit ? 0xff9a30 : shown ? 0x3a2c22 : 0x16181d, 1).fillRect(xg0, top, Lg, bot - top); if (lit) { w.fillStyle(0xffd070, 1).fillRect(xg0, cy - pr * 0.6, Lg, pr * 1.2); w.fillStyle(0xfff2c0, 1).fillRect(xg0, cy - pr * 0.25, Lg, pr * 0.5); } }
    // the nozzle: an ablative block, a throat, a bell
    const rt = Math.max(1.1, (sp.throat / 2) * kr * 0.6), re = R * 0.95;
    w.fillStyle(0x8e3a2c, 1).fillRect(xg1, y - R, 4, 2 * R); w.fillStyle(lit ? 0xffe0a0 : 0x0c0d10, 1).fillRect(xg1, y - rt, 4, 2 * rt);
    w.fillStyle(0x2a2c31, 1).fillTriangle(xg1 + 4, y - rt, x1, y - re, x1, y - re - 1.3).fillTriangle(xg1 + 4, y - rt, xg1 + 4, y - rt - 2.4, x1, y - re - 1.3).fillTriangle(xg1 + 4, y + rt, x1, y + re, x1, y + re + 1.3).fillTriangle(xg1 + 4, y + rt, xg1 + 4, y + rt + 2.4, x1, y + re + 1.3);
    if (lit) {   // an orange-yellow plume with its shock diamonds
      const sFl = clamp(F / (sp.cf * sp.pLimit * Math.PI * sp.throat * sp.throat / 4), 0, 1.3), Lp = 64 * Math.sqrt(sFl), fl = 0.92 + 0.08 * Math.sin(t * 37) + 0.05 * Math.sin(t * 61), p = gl || w, al = gl ? 0.55 : 0.8;
      w.fillStyle(0xffd070, 0.9).fillTriangle(xg1 + 4, y - rt, xg1 + 4, y + rt, x1, y - re + 0.3).fillTriangle(xg1 + 4, y + rt, x1, y - re + 0.3, x1, y + re - 0.3);
      p.fillStyle(0xff6a18, al * 0.55).fillTriangle(x1, y - re - 1, x1, y + re + 1, x1 + Lp * fl, y); p.fillStyle(0xffa838, al).fillTriangle(x1, y - re, x1, y + re, x1 + Lp * 0.8 * fl, y);
      for (let j = 0; j < 5; j++) { const dx = 5 + j * (7.5 + 2 * sFl), s = 1 - j / 5.5; if (dx > Lp * 0.75) break; w.fillStyle(0xfff0c0, 0.9 * s).fillEllipse(x1 + dx, y, 4.6 * s + 0.6 * Math.sin(t * 50 + j), re * 1.1 * s); }
      if (gl) soft(gl, x1 + 12, y, 40, 0xffb060, 0.2 * sFl);
      for (let j = 0; j < 18; j++) { const ph = (t * 0.45 + j / 18 + (j % 5) * 0.11) % 1; w.fillStyle(0xd8d4cc, 0.04 * (1 - ph)).fillCircle(x1 + 36 + ph * 44 + Math.sin(j * 3.3) * 3, y - ph * 14 + Math.sin(j * 5.1) * 3, 4 + ph * 9); }
    }
    if (through) {   // the web gone: flame out through the case's side
      const xm = xg0 + Lg * 0.55, bt = this.boomT < 0 ? 9 : this.boomT, live = bt < 1.4;
      w.fillStyle(0x0c0d10, 1).fillTriangle(xm - 4, y - Ro, xm + 4, y - Ro, xm, y - R * 0.3);
      if (live) { const p = gl || w, fl = 0.85 + 0.15 * Math.sin(t * 41); p.fillStyle(0xff7a1e, 0.75).fillTriangle(xm - 3, y - Ro, xm + 3, y - Ro, xm + 6, y - Ro - 26 * fl * (1 - bt / 1.4)); w.fillStyle(0xfff0c0, 0.9).fillTriangle(xm - 1.4, y - Ro, xm + 1.4, y - Ro, xm + 3, y - Ro - 13 * fl * (1 - bt / 1.4)); }
      else w.fillStyle(0x2a2622, 0.7).fillEllipse(xm + 1, y - Ro - 1, 9, 2.2);
    }
  }
  /** A curve of n samples through `at` (which gives a point, or nothing to break the line), solid or dashed. */
  curve(g: Gfx, n: number, at: (i: number) => [number, number] | undefined, dash = 0) {
    let prev: [number, number] | undefined, k = 0;
    for (let i = 0; i < n; i++) { const p = at(i); if (p && prev && (!dash || Math.floor(k / dash) % 2 === 0)) g.lineBetween(prev[0], prev[1], p[0], p[1]); prev = p; k++; }
  }
  /** Act one's trace: thrust against time with the envelope, the model's prediction dashed and the stand's trace solid; under it the chamber's pressure with the case's limit. */
  drawTraceS(g: Gfx) {
    const sp = this.p.solid, b = sp.band, [bx, by, bw, bh] = BOX.trace, x0 = bx + 13, x1 = bx + bw - 3, yT = by + 8, yB = by + 39, pT = by + 44, pB = by + 58, tMax = Math.max(4, b.end + 0.6), fMax = b.hi * 1.35, pMax = sp.pBurst * 1.04;
    const X = (t: number) => x0 + ((x1 - x0) * Math.min(t, tMax)) / tMax, Y = (f: number) => yB - (yB - yT) * clamp(f / fMax, 0, 1), YP = (p: number) => pB - (pB - pT) * clamp(p / pMax, 0, 1);
    g.fillStyle(INK, 0.86).fillRoundedRect(bx, by, bw, bh, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(bx, by, bw, bh, 3);
    g.fillStyle(0x10151d, 1).fillRect(x0, yT, x1 - x0, yB - yT).fillRect(x0, pT, x1 - x0, pB - pT);
    // the envelope: the band, never over its top, over by `end`
    g.fillStyle(0x3fae5a, 0.3).fillRect(X(b.t0), Y(b.hi), X(b.t1) - X(b.t0), Y(b.lo) - Y(b.hi)); g.lineStyle(0.35, 0x7fe08a, 0.9).strokeRect(X(b.t0), Y(b.hi), X(b.t1) - X(b.t0), Y(b.lo) - Y(b.hi));
    g.lineStyle(0.35, 0xff7a5c, 0.8); for (let x = x0; x < x1 - 1; x += 3) g.lineBetween(x, Y(b.hi), x + 1.5, Y(b.hi));
    g.fillStyle(0xff7a5c, 0.22).fillRect(X(b.end), yT, x1 - X(b.end), yB - yT); g.lineStyle(0.35, 0xff7a5c, 0.8).lineBetween(X(b.end), yT, X(b.end), yB);
    g.lineStyle(0.35, 0xff7a5c, 0.8); for (let x = x0; x < x1 - 1; x += 3) g.lineBetween(x, YP(sp.pLimit), x + 1.5, YP(sp.pLimit));
    for (let s = 0; s <= tMax; s++) { g.lineStyle(0.3, 0x5a6a80, 0.8).lineBetween(X(s), pB, X(s), pB + 1.2); this.lab(X(s), pB + 1.4, '' + s, DIM, 0.5, 0); }
    this.lab(bx + 2.5, by + 1.6, 'THRUST, N'); this.lab(x1, by + 1.6, 'THE STAND’S TRACE', DIM, 1, 0); this.lab(x0 - 1, Y(b.hi), '' + b.hi, DIM, 1, 0.5); this.lab(x0 - 1, Y(b.lo), '' + b.lo, DIM, 1, 0.5);
    this.lab(x0 - 1, (pT + pB) / 2, 'MPa', DIM, 1, 0.5); this.lab(x1 - 1, YP(sp.pLimit) - 0.4, `LIMIT ${(sp.pLimit / 1e6).toFixed(0)}`, RED, 1, 1); this.lab(x1, pB + 1.4, 's', DIM, 0, 0);
    // the prediction: dashed; before a firing, with how far off it may be
    const step = 4;
    this.pred.forEach((tr, j) => { const mid = this.pred.length === 1 || j === 1; g.lineStyle(mid ? 0.5 : 0.3, 0xffcf6b, mid ? 0.95 : 0.45);
      const n = Math.min(Math.ceil(tr.F.length / step), Math.floor(tMax / (step * tr.dt)) + 1);
      this.curve(g, n, (i) => [X(i * step * tr.dt), Y(tr.F[Math.min(tr.F.length - 1, i * step)])], mid ? 3 : 0);
      this.curve(g, n, (i) => [X(i * step * tr.dt), YP(tr.P[Math.min(tr.P.length - 1, i * step)])], mid ? 3 : 0); });
    // the firing: as far as it has got
    const tr = this.fired;
    if (tr && this.showFired) { const upto = this.phase === 'fire' ? (this.fireT < 0 ? 0 : this.fireIdx() + 1) : tr.F.length, n = Math.min(Math.ceil(upto / 2), Math.floor(tMax / (2 * tr.dt)) + 1);
      g.lineStyle(0.7, 0xffffff, 1); this.curve(g, n, (i) => [X(i * 2 * tr.dt), Y(tr.F[i * 2])]); g.lineStyle(0.6, 0xffffff, 1); this.curve(g, n, (i) => [X(i * 2 * tr.dt), YP(tr.P[i * 2])]);
      if (tr.burst >= 0 && upto >= tr.F.length - 1) { const xb = X(tr.burst); g.lineStyle(0.6, 0xff7a5c, 1).lineBetween(xb - 2, pT + 1, xb + 2, pT + 5).lineBetween(xb + 2, pT + 1, xb - 2, pT + 5); } }
  }
  /** Act one's read-outs: the weeks, and what the model (or the firing) gives against each limit. */
  drawCalS(g: Gfx) {
    const sp = this.p.solid, m = this.sm, [bx, by, bw, bh] = BOX.cal, fired = this.showFired && this.fired && this.phase !== 'fire', tr = fired ? this.fired! : this.pred[this.pred.length > 1 ? 1 : 0], v = fired ? this.firedV! : this.predV!;
    g.fillStyle(INK, 0.86).fillRoundedRect(bx, by, bw, bh, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(bx, by, bw, bh, 3);
    const wk = m.weeks + (this.phase === 'cure' ? -sp.weeks.cycle * (1 - clamp(this.cureT / 1.6, 0, 1)) : 0);
    this.lab(bx + 3, by + 2, `WEEK ${Math.max(1, Math.round(wk))}`, m.weeks <= sp.weeks.s3 ? GREEN : m.weeks <= sp.weeks.s2 ? AMBER : RED);
    for (let i = 0; i < sp.weeks.budget; i++) { const x = bx + 27 + i * 5, on = i < wk; g.fillStyle(on ? (i < sp.weeks.s3 ? 0x7fe08a : i < sp.weeks.s2 ? 0xffcf6b : 0xff7a5c) : 0x1c2430, on ? 0.95 : 1).fillRect(x, by + 2.4, 4, 3.2); if (i === sp.weeks.s3 - 1) g.lineStyle(0.35, 0xffffff, 0.8).lineBetween(x + 4.5, by + 1.6, x + 4.5, by + 6.4); }
    const line = (i: number, name: string, val: string, ok: boolean) => { this.lab(bx + 3, by + 8.4 + i * 5.2, name, DIM); this.lab(bx + bw - 3, by + 8.4 + i * 5.2, val, ok ? GREEN : RED, 1, 0); };
    this.lab(bx + bw - 3, by + 8.4, fired ? 'THE FIRING' : m.aKnown ? 'THE MODEL' : 'THE MODEL, ON A GUESS', fired ? WHITE : AMBER, 1, 0);
    line(1, 'PEAK PRESSURE', `${(tr.peak / 1e6).toFixed(1)} / ${(sp.pLimit / 1e6).toFixed(1)} MPa`, v.peakOk && !v.burst);
    line(2, 'THRUST IN THE BAND', `${Math.round(v.fMin)} to ${Math.round(v.fMax)} N`, v.hiOk && v.loOk);
    line(3, 'BURNT OUT', `${tr.tb.toFixed(1)} / ${sp.band.end} s`, v.endOk);
    line(4, 'IMPULSE', `${Math.round(tr.impulse)} / ${sp.impulse} N·s`, v.impOk);
  }
  /** Act two's trace: thrust against time, the chamber's limit as a thrust; under it the mixture ratio and the best one. */
  drawTraceH(g: Gfx) {
    const sp = this.p.hybrid, [bx, by, bw, bh] = BOX.trace, x0 = bx + 13, x1 = bx + bw - 3, yT = by + 8, yB = by + 39, pT = by + 44, pB = by + 58, tMax = 36, At = (Math.PI * sp.throat * sp.throat) / 4, fLim = sp.cf * (sp.pLimit - 1e5) * At, fMax = fLim * 1.25, oMax = sp.of * 2.5;
    const X = (t: number) => x0 + ((x1 - x0) * Math.min(t, tMax)) / tMax, Y = (f: number) => yB - (yB - yT) * clamp(f / fMax, 0, 1), YO = (o: number) => pB - (pB - pT) * clamp(o / oMax, 0, 1);
    g.fillStyle(INK, 0.86).fillRoundedRect(bx, by, bw, bh, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(bx, by, bw, bh, 3);
    g.fillStyle(0x10151d, 1).fillRect(x0, yT, x1 - x0, yB - yT).fillRect(x0, pT, x1 - x0, pB - pT);
    g.lineStyle(0.35, 0xff7a5c, 0.8); for (let x = x0; x < x1 - 1; x += 3) g.lineBetween(x, Y(fLim), x + 1.5, Y(fLim));
    g.lineStyle(0.35, 0x7fe08a, 0.9); for (let x = x0; x < x1 - 1; x += 3) g.lineBetween(x, YO(sp.of), x + 1.5, YO(sp.of));
    for (let s = 0; s <= tMax; s += 6) { g.lineStyle(0.3, 0x5a6a80, 0.8).lineBetween(X(s), pB, X(s), pB + 1.2); this.lab(X(s), pB + 1.4, '' + s, DIM, 0.5, 0); }
    this.lab(bx + 2.5, by + 1.6, 'THRUST, kN'); this.lab(x1, by + 1.6, 'THE STAND’S TRACE', DIM, 1, 0); this.lab(x1 - 1, Y(fLim) - 0.4, `THE CHAMBER’S LIMIT, ${(sp.pLimit / 1e6).toFixed(0)} MPa`, RED, 1, 1);
    for (const f of [2000, 4000]) { g.lineStyle(0.25, 0x5a6a80, 0.5).lineBetween(x0, Y(f), x1, Y(f)); this.lab(x0 - 1, Y(f), '' + f / 1000, DIM, 1, 0.5); }
    this.lab(x0 - 1, (pT + pB) / 2, 'MIX', DIM, 1, 0.5); this.lab(x1 - 1, YO(sp.of) - 0.4, `BEST ${sp.of} : 1`, GREEN, 1, 1); this.lab(x1, pB + 1.4, 's', DIM, 0, 0);
    const step = 5;
    this.hpred.forEach((tr, j) => { const mid = this.hpred.length === 1 || j === 1; g.lineStyle(mid ? 0.5 : 0.3, 0xffcf6b, mid ? 0.95 : 0.45); const n = Math.ceil(tr.F.length / step);
      this.curve(g, n, (i) => [X(i * step * tr.dt), Y(tr.F[Math.min(tr.F.length - 1, i * step)])], mid ? 3 : 0); this.curve(g, n - 1, (i) => [X(i * step * tr.dt), YO(tr.OF[Math.min(tr.OF.length - 1, i * step)])], mid ? 3 : 0);
      if (mid && tr.end === 'through') { const xb = X(tr.tb); g.lineStyle(0.5, 0xffcf6b, 1).lineBetween(xb - 1.6, yT + 1, xb + 1.6, yT + 4.2).lineBetween(xb + 1.6, yT + 1, xb - 1.6, yT + 4.2); } });
    const tr = this.hfired;
    if (tr && this.showFired) { const upto = this.phase === 'fire' ? (this.fireT < 0 ? 0 : this.fireIdx() + 1) : tr.F.length, n = Math.ceil(upto / 3);
      g.lineStyle(0.7, 0xffffff, 1); this.curve(g, n, (i) => [X(i * 3 * tr.dt), Y(tr.F[i * 3])]); g.lineStyle(0.6, 0xffffff, 1); this.curve(g, Math.max(0, n - 1), (i) => [X(i * 3 * tr.dt), YO(tr.OF[i * 3])]);
      if (tr.end === 'through' && upto >= tr.F.length - 1) { const xb = X(tr.tb); g.lineStyle(0.6, 0xff7a5c, 1).lineBetween(xb - 2, yT + 1, xb + 2, yT + 5).lineBetween(xb + 2, yT + 1, xb - 2, yT + 5); } }
  }
  /** Act two's read-outs: the launch mass, and what the model (or the firing) gives. */
  drawCalH(g: Gfx) {
    const sp = this.p.hybrid, m = this.hm, [bx, by, bw, bh] = BOX.cal, fired = this.showFired && this.hfired && this.phase !== 'fire', tr = fired ? this.hfired! : this.hpred[this.hpred.length > 1 ? 1 : 0], v = fired ? this.hfiredV! : this.hpredV!;
    g.fillStyle(INK, 0.86).fillRoundedRect(bx, by, bw, bh, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(bx, by, bw, bh, 3);
    const mass = m.launch(), ok = m.light(), mx = bx + 40, mw = bw - 43;
    this.lab(bx + 3, by + 2, `MASS ${mass.toFixed(1)} / ${sp.mass.launch} kg`, ok ? GREEN : RED);
    g.fillStyle(0x1c2430, 1).fillRect(mx, by + 2.4, mw, 3.2); g.fillStyle(ok ? 0x7fe08a : 0xff7a5c, 0.95).fillRect(mx, by + 2.4, mw * clamp(mass / (sp.mass.launch * 1.15), 0, 1), 3.2); g.lineStyle(0.35, 0xffffff, 0.8).lineBetween(mx + mw / 1.15, by + 1.6, mx + mw / 1.15, by + 6.4);
    const line = (i: number, name: string, val: string, good: boolean, col?: string) => { this.lab(bx + 3, by + 8.4 + i * 5.2, name, DIM); this.lab(bx + bw - 3, by + 8.4 + i * 5.2, val, col || (good ? GREEN : RED), 1, 0); };
    this.lab(bx + bw - 3, by + 8.4, fired ? `FIRING ${m.fires}` : m.aKnown ? 'THE MODEL' : 'THE MODEL, ON A GUESS', fired ? WHITE : AMBER, 1, 0);
    line(1, 'MACH AT BURNOUT', `${tr.mach.toFixed(1)} / ${sp.flight.mach}`, v.machOk);
    line(2, 'PEAK PRESSURE', `${(tr.peak / 1e6).toFixed(1)} / ${(sp.pLimit / 1e6).toFixed(1)} MPa`, v.peakOk);
    line(3, v.through ? 'WEB' : 'FUEL LEFT', v.through ? 'BURNED THROUGH' : `${Math.round(tr.sliver * 100)} %`, !v.through, v.through ? RED : tr.sliver <= sp.stars.sliver3 ? GREEN : AMBER);
    line(4, 'OXIDISER LEFT', `${Math.round(tr.oxLeft * 100)} %`, true, tr.oxLeft <= sp.stars.ox3 ? GREEN : AMBER);
  }
  drawRows(g: Gfx) {
    const [bx, by, bw, bh] = BOX.rows, rows = this.rows(), on = this.phase === 'design';
    g.fillStyle(INK, 0.86).fillRoundedRect(bx, by, bw, bh, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(bx, by, bw, bh, 3);
    this.lab(bx + 3, by + 1.8, this.act === 'solid' ? 'THE MANDREL AND THE NOZZLE' : `THE BOOSTER · FIRINGS ${this.hm.fires}`, DIM);
    rows.forEach((r, i) => {
      const y = by + 7.5 + i * ROW, sel = on && this.row === i && !this.eggSel;
      if (r.act) { g.fillStyle(sel ? 0x2f5a3a : 0x1a2620, 0.95).fillRoundedRect(bx + 2, y + 0.4, bw - 4, ROW - 0.9, 1.4); if (sel) g.lineStyle(0.4, 0x7fe08a, 1).strokeRoundedRect(bx + 2, y + 0.4, bw - 4, ROW - 0.9, 1.4); this.lab(bx + bw / 2, y + ROW / 2, r.name, sel ? WHITE : GREEN, 0.5, 0.5); return; }
      if (sel) g.fillStyle(0x2a3c5a, 0.95).fillRoundedRect(bx + 2, y + 0.4, bw - 4, ROW - 0.9, 1.4);
      this.lab(bx + 4, y + ROW / 2, r.name, r.off ? '#5a6678' : sel ? WHITE : DIM, 0, 0.5); this.lab(bx + (bw + 40 - 12) / 2 + 3, y + ROW / 2, r.val, r.off ? '#5a6678' : sel ? AMBER : WHITE, 0.5, 0.5);
      if (!r.off) { const c = sel ? 0xffcf6b : 0x5a6a80, xl = bx + 40, xr = bx + bw - 6, ym = y + ROW / 2; g.fillStyle(c, 1).fillTriangle(xl - 1.6, ym, xl + 1, ym - 1.7, xl + 1, ym + 1.7).fillTriangle(xr + 1.6, ym, xr - 1, ym - 1.7, xr - 1, ym + 1.7); }
    });
  }
  /** The casting step's gauges, where the rows were. */
  drawCast(g: Gfx) {
    const [bx, by, bw, bh] = BOX.rows, c = this.cast!, C = c.c, x0 = bx + 34, bwid = bw - 38;
    g.fillStyle(INK, 0.86).fillRoundedRect(bx, by, bw, bh, 3).lineStyle(0.4, 0x3a4658, 1).strokeRoundedRect(bx, by, bw, bh, 3);
    this.lab(bx + 3, by + 1.8, this.phase === 'cure' ? 'CURING' : 'CASTING THE GRAIN', DIM);
    const bar = (i: number, name: string, v: number, col: number, zone?: [number, number, number]) => { const y = by + 9 + i * 10; this.lab(bx + 3, y + 2, name, WHITE, 0, 0.5); g.fillStyle(0x1c2430, 1).fillRect(x0, y, bwid, 4); if (zone) g.fillStyle(zone[2], 0.35).fillRect(x0 + bwid * zone[0], y, bwid * (zone[1] - zone[0]), 4); g.fillStyle(col, 1).fillRect(x0, y + 0.7, bwid * clamp(v, 0, 1), 2.6); };
    bar(0, 'BUBBLES', c.gas * (c.poured < 1 ? 1 : 0), c.gas > 0.12 ? 0xff7a5c : 0x7fe08a, [0, 0.12, 0x7fe08a]);
    bar(1, 'POT LIFE', c.pot, c.pot > C.thick ? 0xff7a5c : 0xffcf6b, [C.thick, 1, 0xff7a5c]);
    bar(2, 'POUR RATE', c.rate, c.rate > C.ok ? 0xff7a5c : 0x7fe08a, [0, C.ok, 0x7fe08a]);
    bar(3, 'MOULD', c.poured, 0x8e8688);
    const y = by + 50; const tr = c.trapped;
    this.lab(bx + 3, y, 'VOIDS', WHITE); this.lab(bx + bw - 3, y, tr < C.clean ? 'NONE' : tr < 0.2 ? 'SOME' : 'MANY', tr < C.clean ? GREEN : tr < 0.2 ? AMBER : RED, 1, 0);
    if (this.phase === 'cure') { g.fillStyle(0x1c2430, 1).fillRect(bx + 3, y + 7, bw - 6, 3); g.fillStyle(0xffcf6b, 1).fillRect(bx + 3, y + 7, (bw - 6) * clamp(this.cureT / 1.6, 0, 1), 3); }
    else this.lab(bx + bw / 2, y + 7, this.pouring ? 'POURING' : c.poured > 0 ? 'HOLD SPACE TO POUR ON' : c.gas > 0.12 ? 'WAIT FOR THE BUBBLES' : 'HOLD SPACE TO POUR', this.pouring ? AMBER : c.gas > 0.12 && c.poured <= 0 ? DIM : GREEN, 0.5, 0);
  }
  /** The turn's captions over the lab, and the dated caption when the booster is signed off. */
  drawStory(g: Gfx) {
    const tx = this.tx; let cap: string, src: string, k: number;
    if (this.phase === 'sign') { cap = '7 October 2009: the final ground-based test of Ātea-1, at Air New Zealand’s engineering base in Auckland, the NZ Herald reported.'; src = 'NZ Herald, 8 October 2009 · this stand, and the numbers on it, are the game’s'; k = clamp(Math.min(this.signT, 6.5 - this.signT) / 0.5, 0, 1); if (!this.x3) this.drawBooster(this.world, this.glow); }
    else { const i = Math.min(TURN.length - 1, Math.floor(this.turnT / TURN_S)), u = this.turnT - i * TURN_S; [cap, src] = TURN[i]; k = clamp(Math.min(u, TURN_S - u) / 0.4, 0, 1);
      const e = this.eggAt(), t = this.t; if (!this.eggFound && t % 6 < 0.35) { const s = Math.sin(((t % 6) / 0.35) * Math.PI); g.lineStyle(0.4, 0xffffff, 0.8 * s).lineBetween(e.x - 2 * s, e.y - 5, e.x + 2 * s, e.y - 5).lineBetween(e.x, e.y - 5 - 2 * s, e.x, e.y - 5 + 2 * s); } }
    g.fillStyle(INK, 0.72).fillRect(0, 130, W, 50);
    tx.cap.setText(cap).setAlpha(k).setVisible(true); tx.src.setText(src).setAlpha(k).setVisible(true).setY(tx.cap.y + tx.cap.height + 2);
    if (this.call && this.t <= this.callT) { tx.call.setVisible(true); const b = tx.call.getBounds(); g.fillStyle(INK, 0.6).fillRoundedRect(b.x - 2.5, b.y - 1, b.width + 5, b.height + 2, 2.5); }
  }
  /** For checking by hand: the picture with the HUD over it, as a JPEG data URL. */
  shot(): Promise<string> {
    if (this.x3) return this.x3.shot();
    return new Promise((done) => (this.game.renderer as any).snapshot((img: HTMLImageElement) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d')!.drawImage(img, 0, 0); done(c.toDataURL('image/jpeg', 0.9)); }));
  }
}
