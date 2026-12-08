// The guide: what a level made of panels and rows shows a newcomer, shared by the scenes that have one (the grey bar is
// the first; spec §10.29). Its parts: a job card at the start of each part of a level (the page's card: three short lines
// in big type, back under H); a step line along the top (where the player is, the step in hand lit, the steps done
// ticked); a checklist of verdicts in words (a tick or a cross, the verdict first, the numbers after); a line saying what
// the chosen row does; a pulsing outline on the one thing being talked about, with the other panels dimmed; the coach,
// a list of steps, each with a target, a sentence and a condition that ends it; and the keys' names as a touch screen
// has them. A level supplies its own words,
// targets and scoring: nothing here knows a level's rules, and nothing here decides a pass.
import Phaser from 'phaser';
import { showCard } from '../core';
import { snd } from '../audio';

type Gfx = Phaser.GameObjects.Graphics; type Txt = Phaser.GameObjects.Text;
export type Box = readonly [number, number, number, number];
export const AMBER = '#ffcf6b', DIM = '#9fb0c8', GREEN = '#7fe08a', RED = '#ff7a5c', WHITE = '#ffffff', OFF = '#5a6678';
/** What the guide draws with: the scene's HUD graphics, and its pooled labels (a label for this frame at a place, with a colour and an origin; it returns the text object, for its width). */
export interface Pen { g: Gfx; lab: (x: number, y: number, s: string, col?: string, ox?: number, oy?: number) => Txt | undefined }

// ------------------------------------------------------------------ small marks
/** A tick or a cross, drawn (a font may lack them); `off`: a dash, for a line with nothing to say. */
export function mark(g: Gfx, x: number, y: number, ok: boolean, off = false) {
  if (off) return void g.lineStyle(0.5, 0x5a6678, 1).lineBetween(x - 1.2, y, x + 1.2, y);
  if (ok) g.lineStyle(0.75, 0x7fe08a, 1).lineBetween(x - 1.5, y + 0.1, x - 0.4, y + 1.2).lineBetween(x - 0.4, y + 1.2, x + 1.6, y - 1.3);
  else g.lineStyle(0.75, 0xff7a5c, 1).lineBetween(x - 1.2, y - 1.2, x + 1.2, y + 1.2).lineBetween(x + 1.2, y - 1.2, x - 1.2, y + 1.2);
}
/** A five-pointed star. */
export function star(g: Gfx, x: number, y: number, r: number, col: number, hollow = false) {
  const pts: Phaser.Math.Vector2[] = []; for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.45 : r; pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * q, y + Math.sin(a) * q)); }
  if (hollow) g.lineStyle(0.45, col, 1).strokePoints(pts, true); else g.fillStyle(col, 1).fillPoints(pts, true);
}
/** An arrow with a head. */
export function arrow(g: Gfx, x0: number, y0: number, x1: number, y1: number, col: number, wd = 0.7) {
  const a = Math.atan2(y1 - y0, x1 - x0), h = 2;
  g.lineStyle(wd, col, 1).lineBetween(x0, y0, x1 - Math.cos(a) * h * 0.6, y1 - Math.sin(a) * h * 0.6);
  g.fillStyle(col, 1).fillTriangle(x1, y1, x1 - h * Math.cos(a - 0.5), y1 - h * Math.sin(a - 0.5), x1 - h * Math.cos(a + 0.5), y1 - h * Math.sin(a + 0.5));
}
/** Is this a touch screen? The page then shows its pad (core.ts): ◀ ▶ ▲ ▼, and B and A for Enter and Space. */
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const PAD: [RegExp, string][] = [[/\bPress\b/g, 'Tap'], [/\bpress\b/g, 'tap'], [/\bEnter\b/g, 'B'], [/\bSpace\b/g, 'A'], [/\bSPACE\b/g, 'A'], [/→/g, '▶'], [/←/g, '◀'], [/↑/g, '▲'], [/↓/g, '▼'], [/\bH or \? shows your job and the keys/g, '? shows your job and the buttons'], [/\barrow key\b/g, 'arrow button'], [/\bA CLICK\b/g, 'A TAP'], [/\ba click\b/g, 'a tap']];
/** A sentence that names keys, as it reads on this screen: on a touch screen the pad's buttons are named instead. */
export const keyWords = (s: string) => (TOUCH ? PAD.reduce((x, [a, b]) => x.replace(a, b), s) : s);
/** A sentence with its full stop. */
export const dot = (s: string) => (!s || /[.!?:▸]$/.test(s) ? s : s + '.');
/** A word on a dark ground of its own, so that whatever is drawn under it does not strike it through. */
export function tag(p: Pen, x: number, y: number, s: string, col: string, ox = 0, oy = 0.5, ground = 0x10151d) {
  const l = p.lab(x, y, s, col, ox, oy); if (!l) return 0;
  p.g.fillStyle(ground, 0.88).fillRect(x - ox * l.width - 0.9, y - oy * l.height - 0.1, l.width + 1.8, l.height + 0.2); return l.width;
}

// ------------------------------------------------------------------ the step line
/** The step line: `head` (which part of the level), then the steps by name. Step `cur` is lit and numbered; the steps before it are ticked; `cur` past the last ticks them all. Returns its width. */
export function stepLine(p: Pen, x: number, y: number, head: string, names: string[], cur: number): number {
  const h = 5, ym = y + h / 2, cells: [number, number, boolean, boolean][] = []; let cx = x + 2.4;
  const hl = p.lab(cx, ym, head, DIM, 0, 0.5); cx += (hl ? hl.width : 0) + 2.6;
  names.forEach((nm, i) => {
    const done = i < cur, on = i === cur, pad = done ? 5 : 2.2, l = p.lab(cx + pad, ym, done ? nm : `${i + 1} ${nm}`, done ? GREEN : on ? AMBER : '#6c7a90', 0, 0.5), w = pad + (l ? l.width : 0) + 2.2;
    cells.push([cx, w, done, on]); cx += w + 0.8;
  });
  p.g.fillStyle(0x0a0e14, 0.88).fillRoundedRect(x, y, cx - x + 0.6, h, 2).lineStyle(0.35, 0x3a4658, 1).strokeRoundedRect(x, y, cx - x + 0.6, h, 2);
  for (const [bx, w, done, on] of cells) { if (on) p.g.fillStyle(0x3a4c6a, 1).fillRoundedRect(bx, y + 0.6, w, h - 1.2, 1.5); if (done) mark(p.g, bx + 2.6, ym, true); }
  return cx - x + 0.6;
}

// ------------------------------------------------------------------ the checklist
/** One line of a checklist: a thing the design must do, whether it does, the verdict in a word or two, and the numbers. `off`: nothing to say of it. `star`: wanted for three stars only (a star, not a tick). `say`: the verdict as part of a sentence; `first`: it leads the headline. */
export interface Check { key: string; name: string; ok: boolean; word: string; nums: string; say: string; off?: boolean; star?: boolean; first?: boolean }
/** A checklist line across `w`: the mark, the name, the verdict in its colour, the numbers at the right. A verdict that would run into the numbers is left out when the line is ticked (the tick says it). */
export function checkLine(p: Pen, x: number, y: number, w: number, c: Check) {
  const ym = y + 1.9, col = c.off ? OFF : c.ok ? GREEN : c.star ? AMBER : RED;
  if (c.star && !c.off) star(p.g, x + 1.9, ym, 1.9, c.ok ? 0x7fe08a : 0xffcf6b, !c.ok); else mark(p.g, x + 1.9, ym, c.ok, c.off);   // a star line: a full star once it is had, an empty one until then (not a cross: nothing is wrong)
  const a = p.lab(x + 5, y, c.name, c.off ? OFF : WHITE), ax = x + 5 + (a ? a.width : 0) + 1.3;
  const n = p.lab(x + w, y, c.nums, c.off ? OFF : c.ok ? GREEN : WHITE, 1, 0), b = c.word ? p.lab(ax, y, c.word, col) : undefined;
  if (b && n && ax + b.width + 1.5 > x + w - n.width) { if (c.ok) b.setVisible(false); else n.setText(c.nums.split(', wants')[0]); }
}
/** A checklist line whose verdict has just changed flashes once: green for a new tick, red for a new cross (amber: a star lost). `age`: seconds since. */
export function flashLine(g: Gfx, x: number, y: number, w: number, col: number, age: number, life = 1.1) {
  if (age < 0 || age >= life) return; const k = 1 - age / life;
  g.fillStyle(col, 0.5 * k).fillRoundedRect(x, y - 0.5, w, 4.8, 1.2); g.lineStyle(0.5, col, k).strokeRoundedRect(x, y - 0.5, w, 4.8, 1.2);
}
/** The failing lines in a few words: "Too weak, and burns too long". Empty when every line is ticked (the three-star lines aside). */
export function headline(cs: Check[]): string {
  const bad = cs.filter((c) => !c.ok && !c.off && !c.star).sort((a, b) => (b.first ? 1 : 0) - (a.first ? 1 : 0)).map((c) => c.say); if (!bad.length) return '';
  const s = bad.slice(0, 2).join(', and '); return s.charAt(0).toUpperCase() + s.slice(1);
}
/** Every line that must be ticked is. */
export const allTicked = (cs: Check[]) => cs.every((c) => c.ok || c.star);

// ------------------------------------------------------------------ the line under the rows
/** What the chosen row does: a rule, and the sentence under it in a wrapped text of the scene's. */
export function tipLine(g: Gfx, txt: Txt, x: number, y: number, w: number, s: string) {
  g.lineStyle(0.3, 0x3a4658, 1).lineBetween(x, y, x + w, y);
  if (txt.text !== s) txt.setText(s); txt.setWordWrapWidth(w).setPosition(x, y + 1.2).setVisible(true);
}

// ------------------------------------------------------------------ the outline
/** The one thing being talked about (`box`), and the panels to dim meanwhile. `still`: the outline does not pulse (the player's cursor is already on it, and something inside it pulses instead). `tag`: a word the level draws on it ("NEXT"). `name`: the outline is shown only while the banner names this, so that it never sits on a thing the sentence on the screen does not speak of. */
export interface Focus { box: Box; dim?: Box[]; r?: number; still?: boolean; tag?: string; name?: string }
/** Dim the other panels and pulse an outline round the thing talked about. `g` lies over the HUD's words. */
export function drawFocus(g: Gfx, t: number, f: Focus, shade = 0.55) {
  for (const b of f.dim || []) g.fillStyle(0x05070b, shade).fillRoundedRect(b[0], b[1], b[2], b[3], 3);
  const k = f.still ? 0.45 : 0.5 + 0.5 * Math.sin(t * 5.5), [x, y, w, h] = f.box, r = f.r ?? 2.4;
  g.lineStyle(2, 0x0a0e14, 0.5).strokeRoundedRect(x - 0.4, y - 0.4, w + 0.8, h + 0.8, r); g.lineStyle(1.1, 0xffffff, 0.4 + 0.6 * k).strokeRoundedRect(x - 0.4 - k * 0.5, y - 0.4 - k * 0.5, w + 0.8 + k, h + 0.8 + k, r);
}

// ------------------------------------------------------------------ the job card
/** A job card: which part of the level it opens, the job, how, and what comes then, each a short sentence. `small` (what the stars want, the limits and the like) and `src` (a sourced line) are not on the card: they are the details, for the help card. */
export interface Job { kicker: string; job: string; how: string; then: string; small?: string; src?: string }
/** The card's three lines, and nothing else. */
export const jobHtml = (j: Job) => `<div class="job"><p><b>YOUR JOB</b>${j.job}</p><p><b>HOW</b>${j.how}</p><p><b>THEN</b>${j.then}</p></div>`;
/** The details, under a heading of their own, for the help card. */
export const jobDetails = (j: Job) => (j.small || j.src ? `<h1>The details</h1>${j.small ? `<p class="how">${j.small}</p>` : ''}${j.src ? `<p class="src">${j.src}</p>` : ''}` : '');
/** Show a job card over a scene: the scene pauses, and Space, Enter or a click on the button takes the card down. */
export function showJob(scene: Phaser.Scene, j: Job) {
  scene.scene.pause(); snd.select();
  showCard(`<div class="kicker">${j.kicker}</div>${jobHtml(j)}`, [{ label: 'Start', fn: () => scene.scene.resume() }]);
}

// ------------------------------------------------------------------ the coach
/** A step of the coach over a scene `S`: the step applies `when` its screen and state hold; it says a sentence and may point at a target. It is over when `until` holds (`poked`: the player has pressed something since the step came up); a step that is `once` then never returns. A step with no `until` lasts as long as `when` holds. */
export interface Step<S> { id: string; when: (s: S) => boolean; until?: (s: S, poked: boolean) => boolean; once?: boolean; say: (s: S) => string; bad?: (s: S) => boolean; target?: (s: S) => Focus | undefined }
/** What the coach says now, and what it points at. */
export interface Line { id: string; text: string; bad: boolean; focus?: Focus }
/**
 * The coach: it runs down its list each frame and takes the first step that applies and is not over, so it never blocks
 * input: a player who goes their own way is followed to whichever step their state now answers. The scene calls `poke()`
 * when the player presses something, and reads `now(scene)` for the banner and the outline.
 */
export class Coach<S> {
  on = false; private gone = new Set<string>(); private cur = ''; private poked = false;
  constructor(private steps: Step<S>[]) {}
  poke() { this.poked = true; }
  now(s: S): Line | undefined {
    if (!this.on) return undefined;
    for (const st of this.steps) {
      if (this.gone.has(st.id) || !st.when(s)) continue;
      if (st.until?.(s, this.cur === st.id && this.poked)) { if (st.once) this.gone.add(st.id); continue; }
      if (this.cur !== st.id) { this.cur = st.id; this.poked = false; }
      return { id: st.id, text: st.say(s), bad: !!st.bad?.(s), focus: st.target?.(s) };
    }
    this.cur = ''; return undefined;
  }
}
