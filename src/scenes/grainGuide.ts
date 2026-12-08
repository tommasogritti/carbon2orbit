// The grey bar's coach (spec §10.29): its steps for the shared runner (scenes/guide.ts), each with the screen and state it
// belongs to, its sentence, its target and what ends it. The words and the scoring are src/grain/words.ts; the panels'
// places are scenes/grainDraw.ts. The coach is on for a first play, off for the bot and a replay (H's card switches it).
// After a change its sentence is: what the change did, in the checklist's words (the scene's `note`); whether a tick
// lost was expected; then the next key and row. One message at a time: a design that fits is told only how to cast it.
import type { GrainScene } from './Grain';
import { Step, Focus, Box, headline } from './guide';
import { lay, rowBox, gaugeBox, castNow, goWords, passLine, WATCH, WATCH_H } from './grainDraw';
import { solidChecks, hybridChecks, solidFix, hybridFix, H_KEYS } from '../grain/words';

type S = GrainScene;
const mid = <T>(a: T[]) => a[a.length > 1 ? 1 : 0];
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const PANELS = ['disc', 'cal', 'trace', 'rows', 'mach'] as const;
/** The panels to dim: all of them but `keep`. */
const others = (s: S, keep: string[]) => { const L = lay(s) as unknown as Record<string, Box | undefined>; return PANELS.filter((k) => L[k] && !keep.includes(k)).map((k) => L[k]!); };
const onPanel = (s: S, panel: (typeof PANELS)[number], keep: string[] = []): Focus | undefined => { const b = (lay(s) as unknown as Record<string, Box | undefined>)[panel]; return b ? { box: b, dim: others(s, [panel, ...keep]), r: 3 } : undefined; };
/** A row is the target: the chart and the checklist stay lit, since they are where its effect shows. The blue row is the player's cursor and the white outline the coach's target: when they are two rows the outline carries NEXT and is shown only while the banner names its row (`named`: not asked of a row whose key, Enter, works from anywhere); when they are one row the outline is still and only the arrow to press pulses. */
const onRow = (s: S, row: number, named = true): Focus | undefined => { const b = rowBox(s, row); if (!b) return undefined; const here = s.row === row && !s.eggSel;
  return { box: b, dim: others(s, ['rows', 'trace', 'cal']), r: 1.6, still: here, tag: here ? undefined : 'NEXT', name: named && !here ? s.rows()[row]?.name.replace(' (AND ROD)', '').replace(' ▸', '') : undefined }; };
const design1 = (s: S) => s.act === 'solid' && s.phase === 'design', design2 = (s: S) => s.act === 'hybrid' && s.phase === 'design';
const head1 = (s: S) => headline(solidChecks(s.sm, mid(s.pred), s.predV!)), head2 = (s: S) => headline(hybridChecks(s.hm, mid(s.hpred), s.hpredV!));
const ok2 = (s: S) => !!s.hpredV?.ok && s.hm.light();
/** The step advised, as keys to press. */
const go = (s: S) => (s.adv ? goWords(s, s.adv, !!s.adv.why) : '');
/** Of the step just taken, if it was the coach's and it cost a tick: that this was expected. */
const after = (s: S) => { const c = s.last?.cost; return c && s.adv ? `That is expected: the next step${c.back > 1 ? 's get' : ' gets'} it back. ` : ''; };
/** Of the step advised, if it will cost a tick: that it will, and that the way on gets it back. */
const warn = (s: S) => { const c = s.adv?.cost; if (!c) return ''; const what = `the tick on ${c.names.join(' and ')}`; return c.back === 1 ? `Two steps now: the first loses ${what}, the second gets it back. ` : c.back > 1 ? `${c.back + 1} steps now: the first loses ${what}, the rest get it back. ` : `This step loses ${what} for now. `; };
/** Of a step that looks like a step back (the design misses by more after it): before it, what it is for (the words' `why`: the line of the checklist it saves for the step after it); after it, what is now so. */
const prep = (s: S) => (s.adv?.why ? s.adv.why + ' ' : ''), prepped = (s: S) => (s.last?.done && s.adv ? s.last.done + ' Next: ' : '');
/** After what the last change did: whether a lost tick was expected, what a step back was for, and the next keys. */
const tail = (s: S) => `${after(s)}${prepped(s)}${warn(s)}${prep(s)}${prepped(s) && !s.adv?.why && !warn(s) ? go(s).replace(/^Press/, 'press') : go(s)}`;
/** Act two, after a pass with fewer than three stars: is the booster on the screen one that would have three, and not the one already fired? Then FIRE is the row. */
const fire3 = (s: S) => s.lead3 && ok2(s) && !!s.hpredV!.q3 && !(s.best2 && H_KEYS.every((k) => s.best2!.d[k] === s.hm.d[k]));
/** A design that fits on the guess but is no safe bet: after a pause, the safer step is offered, as an option. */
const safer = (s: S, fits: string) => { const a = s.adv; return a && a.led && !s.sure && s.t - s.moveT > 5 ? `\nOr safer first: ${s.rows()[a.row].name.replace(' (AND ROD)', '')} ${a.dir > 0 ? '→' : '←'}, so it ${fits} even if the guess is off.` : ''; };
/** What the banner leads with after a change: what it did; before any, what is wrong. */
const lead = (s: S, head: string) => (s.note ? s.note + ' ' : head ? head + '. ' : '');

export const GRAIN_STEPS: Step<S>[] = [
  // ---- act one: the chart, the core, the rows until it fits, the cast, the firing, the result
  { id: 'chart', once: true, when: (s) => design1(s) && s.sm.fires === 0 && !s.predV!.ok, until: (_s, poked) => poked,
    say: (s) => `This chart is the push your motor will give: the dashed line. It must run through the green box. Yours is ${low(head1(s))}. Press an arrow key. (H or ? shows your job and the keys again)`, target: (s) => onPanel(s, 'trace', ['cal']) },
  { id: 'goon', when: (s) => design1(s) && s.s1 > 0,
    say: (s) => (s.row === 7 ? 'Passed. Space on GO ON ▸ for part two.' : 'Passed. ↓ to GO ON ▸, then Space, for part two.'), target: (s) => onRow(s, 7) },
  { id: 'recast', when: (s) => design1(s) && s.showFired && !!s.firedV && !s.firedV.ok && s.voids.length > 0 && s.predV!.ok,
    say: () => 'Air trapped in the cast spoiled that firing; the design itself fits. Enter casts it again: wait for the bubbles, and pour slower.', target: (s) => onRow(s, 6, false) },
  { id: 'fits', when: (s) => design1(s) && s.predV!.ok,
    say: (s) => `It fits. Enter casts it.${safer(s, 'fits')}`, target: (s) => onRow(s, 6, false) },
  { id: 'core', once: true, when: (s) => design1(s) && s.sm.fires === 0, until: (s) => s.moved,
    say: (s) => { const what = s.adv?.flat ? 'to try the shapes of the hole, until one says the push stays flat' : 'to try another shape for the hole, and watch the dashed line'; return s.row === 0 ? `Press → ${what}.` : `↑ to CORE, then press → ${what}.`; }, target: (s) => onRow(s, 0) },
  { id: 'advise', when: design1, bad: (s) => s.predV!.burst,
    say: (s) => `${lead(s, head1(s))}${s.last?.led && s.last.row === 0 && s.adv && s.adv.row !== 0 ? 'Keep this shape. ' : ''}${s.adv ? tail(s) : solidFix(s.sm, mid(s.pred), s.predV!) + '.'}`, target: (s) => (s.adv ? onRow(s, s.adv.row) : undefined) },
  { id: 'cast', when: (s) => s.act === 'solid' && s.phase === 'cast', say: (s) => castNow(s.cast!).text, target: (s) => { const b = gaugeBox(s, castNow(s.cast!).gauge); return b ? { box: b, r: 1.6 } : undefined; } },
  { id: 'watch', when: (s) => s.act === 'solid' && s.phase === 'fire' && s.fireT >= 0 && s.boomT < 0, say: () => WATCH, target: (s) => onPanel(s, 'trace') },
  // ---- act two: the same pattern on the booster's rows; after the first pass, the step towards three stars while they can be had, and the way out
  { id: 'chart2', once: true, when: (s) => design2(s) && s.hm.fires === 0 && !ok2(s), until: (_s, poked) => poked,
    say: (s) => `The same again, for the booster: the checklist says what this one will do. Yours is ${low(head2(s))}. Press an arrow key.`, target: (s) => onPanel(s, 'cal', ['trace']) },
  { id: 'sign3', when: (s) => design2(s) && s.s2 >= 3,
    say: (s) => (s.row === 6 ? 'Passed, with 3 stars. Space on SIGN OFF ▸ ends the level.' : 'Passed, with 3 stars. ↓ to SIGN OFF ▸, then Space.'), target: (s) => onRow(s, 6) },
  { id: 'star2', when: (s) => design2(s) && s.s2 > 0 && s.lead3,
    // one order at a time: on SIGN OFF (where a pass leaves the cursor) the way out, with the way to three named after it; once the player has left that row, the step towards three and nothing else; and FIRE once the booster on the screen would have them
    say: (s) => (fire3(s) ? (s.note ? `${s.note} This one would have 3 stars. Enter fires it.` : passLine(s)) : s.row === 6 || !s.adv ? passLine(s) : `${s.note ? s.note + ' ' : 'For 3 stars: '}${s.note || s.adv.why ? tail(s) : go(s).replace(/^Press/, 'press')}`),
    target: (s) => (fire3(s) ? onRow(s, 5, false) : onRow(s, s.row === 6 || !s.adv ? 6 : s.adv.row)) },
  { id: 'sign2', when: (s) => design2(s) && s.s2 > 0, say: (s) => passLine(s), target: (s) => onRow(s, 6) },
  { id: 'fits2', when: (s) => design2(s) && ok2(s),
    say: (s) => `It passes on paper. Enter fires it.${safer(s, 'passes')}`, target: (s) => onRow(s, 5, false) },
  { id: 'advise2', when: design2, bad: (s) => !s.hm.light() || s.hpredV!.through,
    say: (s) => `${lead(s, head2(s))}${s.last?.star === false ? 'The third star can wait: first make it pass. ' : ''}${s.adv ? tail(s) : hybridFix(s.hm, mid(s.hpred), s.hpredV!) + '.'}`, target: (s) => (s.adv ? onRow(s, s.adv.row) : undefined) },
  { id: 'watch2', when: (s) => s.act === 'hybrid' && s.phase === 'fire' && s.fireT >= 0 && s.boomT < 0, say: () => WATCH_H, target: (s) => onPanel(s, 'trace', ['mach', 'disc']) },
];
