// The grey bar's coach (spec §10.29): its steps for the shared runner (scenes/guide.ts), each with the screen and state it
// belongs to, its sentence, its target and what ends it. The words and the scoring are src/grain/words.ts; the panels'
// places are scenes/grainDraw.ts. The coach is on for a first play, off for the bot and a replay (H's card switches it).
import type { GrainScene } from './Grain';
import { Step, Focus, Box, headline } from './guide';
import { lay, rowBox, gaugeBox, castNow, WATCH, WATCH_H } from './grainDraw';
import { solidChecks, hybridChecks, solidFix, hybridFix } from '../grain/words';

type S = GrainScene;
const mid = <T>(a: T[]) => a[a.length > 1 ? 1 : 0];
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const PANELS = ['disc', 'cal', 'trace', 'rows', 'mach'] as const;
/** The panels to dim: all of them but `keep`. */
const others = (s: S, keep: string[]) => { const L = lay(s) as unknown as Record<string, Box | undefined>; return PANELS.filter((k) => L[k] && !keep.includes(k)).map((k) => L[k]!); };
const onPanel = (s: S, panel: (typeof PANELS)[number], keep: string[] = []): Focus | undefined => { const b = (lay(s) as unknown as Record<string, Box | undefined>)[panel]; return b ? { box: b, dim: others(s, [panel, ...keep]), r: 3 } : undefined; };
/** A row is the target: the chart and the checklist stay lit, since they are where its effect shows. */
const onRow = (s: S, row: number): Focus | undefined => { const b = rowBox(s, row); return b ? { box: b, dim: others(s, ['rows', 'trace', 'cal']), r: 1.6 } : undefined; };
/** The row the model advises, as keys to press, and what the step is. */
const go = (s: S) => { const a = s.adv; if (!a) return ''; const nm = s.rows()[a.row].name.replace(' (AND ROD)', ''), k = a.dir > 0 ? '→' : '←'; return (a.row === s.row ? `Press ${k} on ${nm}` : `${a.row > s.row ? '↓' : '↑'} to ${nm}, then ${k}`) + `: ${a.step}`; };
const design1 = (s: S) => s.act === 'solid' && s.phase === 'design', design2 = (s: S) => s.act === 'hybrid' && s.phase === 'design';
const head1 = (s: S) => headline(solidChecks(s.sm, mid(s.pred), s.predV!)), head2 = (s: S) => headline(hybridChecks(s.hm, mid(s.hpred), s.hpredV!));
const ok2 = (s: S) => !!s.hpredV?.ok && s.hm.light();

export const GRAIN_STEPS: Step<S>[] = [
  // ---- act one: the chart, the core, the rows until it fits, the cast, the firing, the result
  { id: 'chart', once: true, when: (s) => design1(s) && s.sm.fires === 0 && !s.predV!.ok, until: (_s, poked) => poked,
    say: (s) => `This chart is the push your motor will give: the dashed line. It must run through the green box. Yours is ${low(head1(s))}. Press an arrow key`, target: (s) => onPanel(s, 'trace', ['cal']) },
  { id: 'goon', when: (s) => design1(s) && s.s1 > 0,
    say: (s) => (s.row === 7 ? 'It passed. Press Space on GO ON ▸ for part two' : 'It passed. ↓ to GO ON ▸, then Space, for part two'), target: (s) => onRow(s, 7) },
  { id: 'recast', when: (s) => design1(s) && s.showFired && !!s.firedV && !s.firedV.ok && s.voids.length > 0 && s.predV!.ok,
    say: () => 'Air trapped in the cast spoiled that firing; the grain itself fits. Enter casts it again: wait for the bubbles, and pour slower', target: (s) => onRow(s, 6) },
  { id: 'nearly', when: (s) => design1(s) && s.predV!.ok && !s.sure && !!s.adv,
    say: (s) => `It fits on the guessed burn rate, but only just: a little faster or slower and it would miss. Safer: ${low(go(s))}. Or Enter casts it as it is`, target: (s) => onRow(s, s.adv!.row) },
  { id: 'fits', when: (s) => design1(s) && s.predV!.ok,
    say: (s) => `It fits${s.sm.aKnown ? '' : ' on the guessed burn rate'}: every line of the checklist is ticked. Enter casts it`, target: (s) => onRow(s, 6) },
  { id: 'core', once: true, when: (s) => design1(s) && s.sm.fires === 0, until: (s) => s.moved,
    say: (s) => (s.row === 0 ? 'Press → to try another shape for the hole, and watch the dashed line' : '↑ to CORE, then press → to try another shape for the hole'), target: (s) => onRow(s, 0) },
  { id: 'advise', when: design1, bad: (s) => s.predV!.burst,
    say: (s) => `${s.note ? s.note + '. ' : ''}${head1(s)}. ${go(s) || solidFix(s.sm, mid(s.pred), s.predV!)}`, target: (s) => (s.adv ? onRow(s, s.adv.row) : undefined) },
  { id: 'cast', when: (s) => s.act === 'solid' && s.phase === 'cast', say: (s) => castNow(s.cast!).text, target: (s) => { const b = gaugeBox(s, castNow(s.cast!).gauge); return b ? { box: b, r: 1.6 } : undefined; } },
  { id: 'watch', when: (s) => s.act === 'solid' && s.phase === 'fire' && s.fireT >= 0 && s.boomT < 0, say: () => WATCH, target: (s) => onPanel(s, 'trace') },
  // ---- act two: the same pattern on the booster's rows, up to the first pass (the scene then turns the coach off)
  { id: 'chart2', once: true, when: (s) => design2(s) && s.hm.fires === 0 && !ok2(s), until: (_s, poked) => poked,
    say: (s) => `The same again, for the booster: the checklist says what this one will do. Yours is ${low(head2(s))}. Press an arrow key`, target: (s) => onPanel(s, 'cal', ['trace']) },
  { id: 'nearly2', when: (s) => design2(s) && ok2(s) && !s.sure && !!s.adv,
    say: (s) => `It passes on the guessed rate, but only just: a little faster or slower and it would fail. Safer: ${low(go(s))}. Or Enter fires it as it is`, target: (s) => onRow(s, s.adv!.row) },
  { id: 'fits2', when: (s) => design2(s) && ok2(s),
    say: (s) => `Every line is ticked${s.hm.aKnown ? '' : ' on the guessed rate'}. Enter fires it`, target: (s) => onRow(s, 5) },
  { id: 'advise2', when: design2, bad: (s) => !s.hm.light() || s.hpredV!.through,
    say: (s) => `${s.note ? s.note + '. ' : ''}${head2(s)}. ${go(s) || hybridFix(s.hm, mid(s.hpred), s.hpredV!)}`, target: (s) => (s.adv ? onRow(s, s.adv.row) : undefined) },
  { id: 'watch2', when: (s) => s.act === 'hybrid' && s.phase === 'fire' && s.fireT >= 0 && s.boomT < 0, say: () => WATCH_H, target: (s) => onPanel(s, 'trace', ['mach', 'disc']) },
];
