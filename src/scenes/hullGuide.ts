// Quiet the Hull's guide (spec §10.28, "What the screen says"): where its panels and rows are on the screen, and its
// coach's steps for the shared runner (scenes/guide.ts). The rectangles here are the only ones: the scene draws its rows
// from them, tests a click against them, and the coach puts its outline on them. The words and the advice are
// src/hull/words.ts (read from the rules); the scene keeps what the coach reads (`adv`, `sadv`, `ladv`, `note`, `cs`).
// The coach is on for a first play, off for the bot and a replay (H's card switches it). After a change its sentence is:
// what the change did (the scene's `note`), then the next key and row. One order at a time.
import type { ResonanceScene } from './Resonance';
import { Step, Focus, Box, headline } from './guide';
import { TOOL_NAMES, LOOP_ROWS, hullLook, dB, goHull, goStack, goLoop, rungBy, bestLoop } from '../hull/words';

type S = ResonanceScene;
/** The HUD's boxes, in screen units. Part one: the Campbell plot, the cabin's level through a run-up (under the plot, on its speed axis), the checklist, the accelerometer's spectrum and the fixes. The bench: the stack (its height grows with the plies: `stackBox`), the checklist, the spectrum and the patch's rows. */
export const BOX = {
  camp: [212, 27, 104, 73], trace: [212, 102, 104, 40], chk: [212, 144, 104, 32], spec: [5, 113, 101, 63], tools: [110, 113, 98, 63],
  stack: [5, 8, 92, 0], bchk: [5, 124, 95, 52], bspec: [104, 124, 104, 52], loop: [212, 118, 104, 58],
} as const satisfies Record<string, Box>;
/** The rows' pitches: the fixes, the plies, the patch's rows. */
export const TROW = 5.8, PROW = 8.2, LROW = 7.2;
/** A row's rectangle: fix `k` (GO ON is the seventh, whether or not it shows yet); row `i` of the stack (the plies, then ADD A PLY and CURE AND TEST); row `k` of the patch. */
export const toolRow = (k: number): Box => [BOX.tools[0] + 1.5, BOX.tools[1] + 6 + k * TROW, BOX.tools[2] - 3, TROW - 0.4];
export const stackRow = (i: number): Box => [BOX.stack[0] + 2, BOX.stack[1] + 7 + i * PROW, BOX.stack[2] - 4, PROW - 1];
export const loopRow = (k: number): Box => [BOX.loop[0] + 1.5, BOX.loop[1] + 6.4 + k * LROW, BOX.loop[2] - 3, LROW - 0.4];
const rowAt = (row: (i: number) => Box, pitch: number, n: number, x: number, y: number) => { for (let i = 0; i < n; i++) { const b = row(i); if (x >= b[0] && x <= b[0] + b[2] && y >= b[1] && y < b[1] + pitch) return i; } return -1; };
/** The row under a point, of the first `n`; −1 for none. */
export const toolAt = (x: number, y: number, n: number) => rowAt(toolRow, TROW, n, x, y);
export const stackAt = (x: number, y: number, n: number) => rowAt(stackRow, PROW, n, x, y);
export const loopAt = (x: number, y: number) => rowAt(loopRow, LROW, LOOP_ROWS.length, x, y);
/** The stack's box for a number of rows; `tip`: with the line under them that says what the chosen row does. */
export const stackBox = (rows: number, tip: boolean): Box => [BOX.stack[0], BOX.stack[1], BOX.stack[2], 7 + rows * PROW + (tip ? 16.5 : 1)];
/** Where the coach's NEXT tab goes for an outline: at the left end of a fix's or the patch's row, at the right end of a ply's (the stack lies against the screen's left edge), over a panel of the hull. [x, y, the tab's origin in x]. */
export function nextTab(f: Focus): [number, number, number] {
  const [x, y, w, h] = f.box;
  if (x === toolRow(0)[0] || x === loopRow(0)[0]) return [x - 0.6, y + h / 2, 1];
  if (x === stackRow(0)[0]) return [x + w + 0.6, y + h / 2, 0];
  return [x + w / 2, y - 3.4, 0.5];
}

// ------------------------------------------------------------------ the coach's targets
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const hull = (s: S) => s.act === 'hull', layup = (s: S) => s.act === 'bench' && s.stage === 'layup';
/** The patch's screen, once the cure is over and until the panel is signed off. */
const tuning = (s: S) => s.act === 'bench' && s.stage === 'loop' && s.signT < 0 && !s.curing();
/** A fix's row. The blue row is the player's cursor and the white outline the coach's target: when they are two rows the outline carries NEXT and shows only while the banner names its row (`named`: not asked of a row whose key, Enter, works from anywhere); when they are one, the outline is still. The accelerometer's spectrum is dimmed: a fix shows on the plot, the chart and the checklist. */
const onTool = (s: S, k: number, named = true): Focus => { const here = s.tool === k; return { box: toolRow(k), dim: [BOX.spec], r: 1.6, still: here, tag: here ? undefined : 'NEXT', name: named && !here ? TOOL_NAMES[k].replace(' ▸', '') : undefined }; };
/** A panel of the hull, for the accelerometer to be moved onto. */
const onPanel = (s: S, i: number): Focus => { const [x, y, w, h] = s.prect(i); return { box: [x - 1.5, y - 1.5, w + 3, h + 3], dim: [BOX.tools], r: 1.2, tag: 'NEXT' }; };
const onStack = (s: S, i: number, named = true): Focus => { const here = s.row === i && !s.eggSel, n = s.pm.plies.length; return { box: stackRow(i), r: 1.2, still: here, tag: here ? undefined : 'NEXT', name: named && !here ? (i < n ? `ply ${i + 1}` : i === n ? 'ADD A PLY' : 'CURE') : undefined }; };
const onLoop = (s: S, k: number, named = true): Focus => { const here = s.row === k && !s.eggSel; return { box: loopRow(k), dim: [s.stackBox()], r: 1.6, still: here, tag: here ? undefined : 'NEXT', name: named && !here ? LOOP_ROWS[k].replace(' ▸', '') : undefined }; };

// ------------------------------------------------------------------ the coach's sentences
/** What a change just did, to lead the banner with. */
const note = (s: S) => (s.note ? s.note + ' ' : '');
/** Part one's pass, the way on, and after fewer than three stars the way to three: named after the way on while the cursor is on GO ON, and alone once the player has left that row to take it. */
export function hullPass(s: S): string {
  const sp = s.p.hull, st = hullLook(s.hm), l = s.lighter, go = s.tool === 6 ? 'Space on GO ON ▸' : '↓ to GO ON ▸, then Space,';
  const head = `Passed, with ${s.s1} star${s.s1 === 1 ? '' : 's'}: ${dB(st.db, sp.target)} dB at most, ${Math.round(st.kg)} kg added.`;
  if (s.s1 >= 3) return `${head} ${go} for part two.`;
  if (l && s.tool !== 6 && s.coach.on) return `For 3 stars (${sp.stars.kg3} kg or less; now ${Math.round(st.kg)}): ${low(goHull(sp, l, s.sensor, s.tool))}${l.panel === s.sensor ? ' Then run it up again.' : ''}`;
  const how = !l ? 'the hints (I) give a lighter fix' : s.tool === 6 ? `↑, and take a fix off panel ${l.panel + 1}` : `TAKE OFF a fix from panel ${l.panel + 1}, then run it up again`;
  return `${head} ${go} for part two. Or, for 3 stars (${sp.stars.kg3} kg or less): ${how}.`;
}
/** Part one's next step, after what the last change did. */
function hullSay(s: S): string {
  const sp = s.p.hull, a = s.adv, r = hullSay0(s);
  return s.movedOnce ? r : r.replace('to put the accelerometer on', 'to put the accelerometer (the sensor at the end of the cable) on');
}
function hullSay0(s: S): string {
  const sp = s.p.hull, a = s.adv;
  if (!a) return `${note(s)}${s.fixLine}.`;
  if (a.tool === 5) return `${note(s) || 'It should pass now. '}Enter runs the engine up to prove it.`;
  const three = s.lead3() && a.tool === 2 && !s.note ? 'For 3 stars: ' : '';
  if (a.panel >= 0 && a.panel !== s.sensor) return s.note && a.src ? `${note(s)}Next: ${low(goHull(sp, a, s.sensor, s.tool))}` : `${note(s)}${a.src ? `Next: panel ${a.panel + 1}, ${rungBy(a.src, a.rpm!)}. ` : three}${goHull(sp, a, s.sensor, s.tool)}`;
  if (s.did && s.did.tool === a.tool && (a.panel < 0 || s.did.panel === a.panel) && s.tool === a.tool) return `${note(s)}${goHull(sp, a, s.sensor, s.tool, true)}`;
  const lead = s.note ? '' : a.panel >= 0 ? (a.src ? `Panel ${a.panel + 1}: ${rungBy(a.src, a.rpm!, true)}. ` : three) : s.diagLine + ' ';
  return `${note(s)}${lead}${goHull(sp, a, s.sensor, s.tool)}`;
}
const hullAt = (s: S): Focus | undefined => { const a = s.adv; return !a ? undefined : a.tool === 5 ? onTool(s, 5, false) : a.panel >= 0 && a.panel !== s.sensor ? onPanel(s, a.panel) : onTool(s, a.tool); };
/** The layup's next step. */
function laySay(s: S): string {
  const a = s.sadv; if (!a) return `${note(s)}${s.fixLine}.`;
  if (a.kind === 'turn' && s.didRow === a.row && s.row === a.row) return `${note(s)}${goStack(a, s.row, true)}`;
  return `${note(s)}${a.text ? cap(a.text) + '. ' : ''}${goStack(a, s.row)}`;
}
/** The patch's next step. A gain that makes the panel a little louder on its way up is said to be expected. */
function loopSay(s: S): string {
  const a = s.ladv; if (!a) return `${note(s)}${s.fixLine}.`;
  const st = s.pm.stars(), up = a.row === 0 && a.dir > 0;
  if (s.didRow === a.row && s.row === a.row && a.dir) return `${note(s)}${up && /dB \(up [\d.]+\)/.test(s.note) && !/keep raising/.test(s.note) ? 'That wobble is expected. ' : ''}${goLoop(a, s.row, true)}`;
  return `${note(s)}${st > 0 ? `Quiet enough for ${st} star${st === 1 ? '' : 's'} already (Enter would sign it off). For more: ${low(a.text)}` : a.text}. ${goLoop(a, s.row)}`;
}

export const HULL_STEPS: Step<S>[] = [
  // ---- part one: a run-up, the chart, the fixes one at a time, the run-up that proves it, the way on
  { id: 'watch', when: (s) => hull(s) && s.sweep >= 0,
    say: (s) => (s.runs <= 1 ? `Nothing to press: the engine is running up from ${s.p.hull.range[0]} to ${s.p.hull.range[1]} rpm. Watch the orange line: where it climbs over the green LIMIT, the cabin is too loud.` : 'Nothing to press. Watch the orange line: to pass, it must stay under the green LIMIT all the way.'),
    target: () => ({ box: BOX.trace, dim: [BOX.spec, BOX.tools], r: 3 }) },
  { id: 'goon', when: (s) => hull(s) && s.canGoOn(), say: hullPass,
    target: (s) => (s.s1 < 3 && s.lighter && s.tool !== 6 ? (s.lighter.panel !== s.sensor ? onPanel(s, s.lighter.panel) : onTool(s, 2)) : onTool(s, 6)) },
  { id: 'first', when: (s) => hull(s) && s.runs === 0,
    say: (s) => `The checklist (bottom right) is a prediction: the cabin would be ${low(headline(s.cs) || 'quiet enough')} (rpm: the engine’s turns a minute). Press Enter to run the engine up and measure it.`, target: (s) => onTool(s, 5, false) },
  { id: 'chart', once: true, when: (s) => hull(s) && !s.cs[0]?.ok && !!s.result, until: (_s, poked) => poked, bad: () => true,
    say: (s) => `Too loud: ${dB(s.result!.db, s.p.hull.target)} dB at ${Math.round(s.result!.rpm)} rpm, and the limit is ${s.p.hull.target} dB (10 dB less sounds half as loud). The red stretch is over the LIMIT. Press ↓ to go on to the fixes.`,
    target: () => ({ box: BOX.trace, dim: [BOX.spec, BOX.tools], r: 3 }) },
  { id: 'advise', when: hull, say: hullSay, target: hullAt },
  // ---- part two: what the checklist is, the plies one at a time, the cure
  { id: 'curing', when: (s) => s.act === 'bench' && s.curing(), say: () => 'Curing: bagged, baked hard, then tapped. Nothing to press.' },
  { id: 'cure', when: (s) => layup(s) && s.sadv?.kind === 'cure',
    say: (s) => `${note(s) || 'This stack will do: the patch can quiet it, with gain to spare. '}Enter cures it.`, target: (s) => onStack(s, s.pm.plies.length + 1, false) },
  { id: 'stack', once: true, when: (s) => layup(s) && !s.cured && !s.note, until: (_s, poked) => poked,
    say: (s) => `The checklist (bottom left) predicts what the patch will make of this stack: now, ${low(headline(s.cs) || 'it can be quiet enough')}. Turning plies changes that. Press ↓ to begin.`, target: () => ({ box: BOX.bchk, dim: [BOX.bspec], r: 3 }) },
  { id: 'lay', when: layup, say: laySay, target: (s) => (s.sadv ? onStack(s, s.sadv.row) : undefined) },
  // ---- part three: the loop on, a little gain, the phase round, the gain up, the sign-off (or back to the stack)
  { id: 'squeal', when: (s) => tuning(s) && s.squealT >= 0, bad: () => true,
    say: () => 'Squealing: the patch is feeding the panel’s own shaking back into it. The amplifier trips (switches itself off) in a moment; nothing is lost.', target: () => ({ box: BOX.bspec, r: 3 }) },
  { id: 'sign', when: (s) => tuning(s) && s.ladv?.row === 4, say: (s) => `${s.passLine}.`, target: (s) => onLoop(s, 4, false) },
  { id: 'relay', when: (s) => tuning(s) && s.ladv?.row === 3, bad: () => true,
    say: (s) => `${note(s)}No gain and phase make this stack quiet enough: ${dB(bestLoop(s.pm).floor, s.p.bench.target)} dB at best, and it wants ${s.p.bench.target}. ${goLoop(s.ladv!, s.row)}`, target: (s) => onLoop(s, 3) },
  { id: 'tune', when: tuning, say: loopSay, target: (s) => (s.ladv ? onLoop(s, s.ladv.row) : undefined) },
];
