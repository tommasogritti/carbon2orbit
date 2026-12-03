import Phaser from 'phaser';
import { snd } from '../audio';
import { P } from '../art';

/**
 * The tracking shot's rules (spec §10.15), shared by the scenes that play one: the hat trick's walk (`HatTrick.ts`) and the
 * whiteboard's walk to the board (`Whiteboard.ts`: side-on in SD and HD, one continuous shot in XG). They work along the hall in its own units, whatever the
 * scene draws: the camera's frame glides along at its own pace (`frame`: where it starts, its width, its speed and how much
 * that wavers); the lead walks (`speed`) and has to stay in it while gathering the `items`, each picked up by holding Space
 * beside it (`hold` seconds) in shot. Out of shot for `outMax` seconds and the director calls a cut: back to the start, take
 * two, and after `takes` takes the scene is a wrap (a failure). An item that is pushed (`push`) is not carried: from then on
 * it rolls `gap` units in front of the lead, at `push.speed`, and the shot is done when it is on its `mark` and the frame has
 * reached the end of the hall. Otherwise the shot is done when everything is gathered, the lead is at `end` and so is the frame.
 */
export interface ShotItem { x: number; label: string; verb: string; push?: boolean }
export interface ShotParams { start?: number; end: number; speed: number; hold: number; takes: number; outMax: number; frame: number[]; span?: number; push?: { speed: number; mark: number; gap: number } }
export interface ShotStep { say?: string; picked?: number; cut?: boolean; rolling?: boolean; wrap?: boolean; done?: boolean; /** How far the lead stepped back to take hold of a pushed item. */ back?: number }

export class TrackingShot {
  px = 30; dir = 1; dist = 0; moving = false; fx = 0; got = new Set<number>(); holdT = 0; holding = -1; outT = 0; takes = 1; cutT = 0; t = 0;
  /** The item being pushed, or −1; where its middle is, in the hall's units; when it was taken hold of (the shot's clock). */ pushing = -1; bx = 0; heldAt = 0;
  /**
   * `gap`: how far in front of the lead a pushed item rolls; a scene that draws it larger than the plain one says how far.
   * `reach`: how far past where it waits a pushed item can be taken hold of (standing anywhere along it, not only at its
   * near end); it rolls to the lead's hands, and where that would put it past its mark the lead steps back instead (the step's `back`).
   */
  constructor(readonly p: ShotParams, readonly items: ShotItem[], readonly gap = p.push?.gap ?? 0, readonly onDone = '', readonly reach = 0) { this.reset(); }
  get fw() { return this.p.frame[1]; }
  /** Where the frame's left edge stops: the end of the hall. */ get stop() { return (this.p.span ?? 320) - this.fw; }
  /** Where the pushed item starts: `gap` in front of where it is picked up. */ get bx0() { const i = this.items.findIndex((t) => t.push); return i < 0 ? 0 : this.items[i].x + this.gap; }
  reset() { this.px = this.p.start ?? 30; this.fx = 0; this.t = 0; this.got.clear(); this.outT = 0; this.holdT = 0; this.holding = -1; this.pushing = -1; this.bx = this.bx0; }
  frameSpeed() { const [, , v, wob = 0] = this.p.frame; return v * (1 + wob * Math.sin(this.t * 0.9)); }
  /** Where the lead is heading once everything is gathered. */ goal() { return this.pushing >= 0 ? this.p.push!.mark - this.gap : this.p.end; }
  inShot(x: number) { return x > this.fx && x < this.fx + this.fw; }
  /** The item within reach that is not yet gathered, or −1: beside it, or for a pushed item anywhere along it. */
  near() { return this.items.findIndex((t, i) => !this.got.has(i) && this.px > t.x - 9 && this.px < t.x + (t.push ? Math.max(9, this.reach) : 9)); }
  /** What a careful player presses: keep to the front of the frame, and stop to pick up only with room to spare behind. */
  bot(): [number, boolean] {
    const fw = this.fw, near = this.near(), next = this.items.map((t, i) => ({ t, i })).filter(({ i }) => !this.got.has(i)).sort((a, b) => a.t.x - b.t.x)[0];
    const tx = Math.min(next ? next.t.x : this.goal(), this.fx + fw - 12);
    const room = this.px - this.fx - 6 > this.frameSpeed() * (this.p.hold - this.holdT) + 4;
    const grab = near >= 0 && room && (!next || Math.abs(next.t.x - this.px) < 3 || this.holdT > 0);
    return [grab ? 0 : Math.abs(tx - this.px) < 1.5 ? 0 : Math.sign(tx - this.px), grab];
  }
  /** One step of `dt` seconds with the player's input: `mv` −1, 0 or 1 along the hall, `grab` Space held. Says what happened. */
  step(dt: number, mv: number, grab: boolean): ShotStep {
    const p = this.p, fw = this.fw, out: ShotStep = {};
    if (this.cutT > 0) { // the director has called a cut: everything goes back to its mark
      this.cutT -= dt; if (this.cutT <= 0) { this.reset(); out.rolling = true; out.say = `Take ${this.takes}. Rolling.`; snd.click(); }
      return out;
    }
    this.t += dt;
    this.fx = Math.min(this.stop, this.fx + this.frameSpeed() * dt);
    const near = this.near();
    if (grab && near >= 0) {
      if (this.holding !== near) { this.holding = near; this.holdT = 0; }
      this.holdT += dt; mv = 0;
      if (this.holdT >= p.hold) {
        const t = this.items[near]; this.got.add(near); this.holdT = 0; this.holding = -1; snd.pickup(); out.picked = near;
        if (t.push) { // taken hold of along it: it rolls to his hands, or, too near its mark for that, he steps back to it
          const to = Math.min(this.px, p.push!.mark - this.gap); out.back = this.px - to; this.px = to;
          this.pushing = near; this.bx = this.px + this.gap; this.heldAt = this.t;
        }
        const left = this.items.length - this.got.size;
        out.say = `${t.label}: ${t.verb}.${this.inShot(t.x) ? '' : ' (Just out of shot.)'} ${left ? `${left} to go.` : this.onDone}`;
      }
    } else { this.holdT = Math.max(0, this.holdT - dt * 3); if (!grab) this.holding = -1; }
    this.moving = mv !== 0;
    if (mv) {
      this.dir = mv; const v = this.pushing >= 0 ? p.push!.speed : p.speed;
      this.px = Phaser.Math.Clamp(this.px + mv * v * dt, 8, (p.span ?? 320) - 6);
      if (this.pushing >= 0) { this.px = Math.min(this.px, p.push!.mark - this.gap); this.bx = this.px + this.gap; this.dir = 1; } // the pushed thing rolls in front, and stops on its mark
      this.dist += v * dt;
    }
    const outside = this.px < this.fx + 6 || this.px > this.fx + fw - 6;
    this.outT = outside ? this.outT + dt : Math.max(0, this.outT - dt * 0.6);
    if (outside && this.outT > 0.25 && this.outT - dt <= 0.25) { snd.alarm(); out.say = this.px < this.fx + 6 ? 'You are falling out of shot: keep up with the camera!' : 'Out ahead of the camera: wait for the frame!'; }
    if (this.outT >= p.outMax) {
      this.takes++; snd.deny();
      if (this.takes > p.takes) { out.wrap = true; return out; }
      this.cutT = 1.2; out.cut = true; out.say = `CUT! Out of shot. Back to the start: take ${this.takes}.`;
    }
    const all = this.got.size === this.items.length, frameIn = this.fx >= this.stop - 0.5;
    const settled = this.pushing < 0 || this.t - this.heldAt > 0.4; // taken hold of near its mark, it is seen to roll to his hands first
    if (all && frameIn && settled && this.px >= this.goal() - 2) { out.done = true; snd.select(); } // at the end of the hall, or with what is pushed (near enough) on its mark
    return out;
  }
  /** Stars for the shot: one take 3, two takes 2, more 1. */
  stars() { return this.takes === 1 ? 3 : this.takes === 2 ? 2 : 1; }
  /** The panel's lines: the take, and the list of what to gather. */
  info() { return `● REC · TAKE ${this.takes} of ${this.p.takes}\n${this.items.map((t, i) => `${this.got.has(i) ? '✓' : '☐'} ${t.label}`).join('\n')}`; }
  /** The walk frame to show: 0 standing, 1 to 6 striding. */
  frame() { return !this.moving || this.cutT > 0 ? 0 : 1 + (Math.floor(this.dist / 5) % 6); }
}

/** The card when every take is used up. */
export const wrapCard = (p: ShotParams) => ({ success: false, title: 'That’s a wrap', text: `${p.takes} takes and none of them in shot. Walk at the camera’s pace, and stop to pick things up only with room behind you in the frame.` });
/** The controls panel's rows for a tracking shot, and its note; `goal` says how the shot ends. */
export function shotHelp(p: ShotParams, goal: string): { rows: [string, string][]; note: string } {
  return { rows: [['← →', 'Walk along the hall.'], ['Space', 'Hold beside something to pick it up or put it on: it has to happen in shot.']], note: `Stay inside the camera’s frame: out of shot for too long and the director calls a cut, and the take starts again (${p.takes} takes at most). ${goal}` };
}

/** The viewfinder over a scene: what is outside the frame (x0 to x1) dimmed, the frame's corners, the REC lamp, the out-of-shot meter. */
export function drawViewfinder(g: Phaser.GameObjects.Graphics, s: TrackingShot, x0: number, x1: number, y0: number, y1: number, now: number, w = 320) {
  const warn = s.outT > 0.05;
  g.fillStyle(0x05070d, 0.42).fillRect(0, y0, x0, y1 - y0).fillRect(x1, y0, w - x1, y1 - y0);
  g.lineStyle(1.1, warn ? P.red : 0xffffff, 0.95);
  for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) g.beginPath().moveTo(x, y + sy * 10).lineTo(x, y).lineTo(x + sx * 10, y).strokePath();
  g.fillStyle(P.red, Math.sin(now / 180) > 0 ? 1 : 0.3).fillCircle(x0 + 6, y0 + 6, 1.8);
  if (s.outT > 0) { g.fillStyle(0x000000, 0.6).fillRoundedRect(x0 + 12, y0 + 3.6, 40, 4, 2); g.fillStyle(P.red).fillRoundedRect(x0 + 12, y0 + 3.6, Math.max(3, 40 * Math.min(1, s.outT / s.p.outMax)), 4, 2); }
}
/** The picture darkened while a cut is called. */
export function drawCut(g: Phaser.GameObjects.Graphics, s: TrackingShot, w = 320, h = 180) { if (s.cutT > 0) g.fillStyle(0x000000, 0.35).fillRect(0, 0, w, h); }
/** The ring that fills while Space is held beside something. */
export function drawHold(g: Phaser.GameObjects.Graphics, s: TrackingShot, x: number, y: number, r = 5) {
  if (s.holding < 0 || s.holdT <= 0) return;
  const k = s.holdT / s.p.hold;
  g.lineStyle(1.4, 0x000000, 0.5).strokeCircle(x, y, r); g.lineStyle(1.4, P.lgreen, 1).beginPath().arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2).strokePath();
}
