// A pen or marker steered freehand over a drawing surface, shared by the whiteboard (Whiteboard.ts) and the napkin on the
// flight home (RoadTrip.ts): how its tip moves under the arrows, how a traced figure is scored, and how a bot follows a
// planned route with it. No Phaser objects here: each scene draws its own ink.

export type Pt = [number, number];
/** The tip of a pen: where it is, and how fast it is moving (units a second). */
export interface Tip { x: number; y: number; vx: number; vy: number }
/** One step of a bot's route: where the tip goes next, and whether it is pressed to the surface on the way. */
export interface Move { to: Pt; pen: boolean }

/**
 * Moves the tip one step: `ix`, `iy` are the arrows (−1 to 1), `speed` the top speed in units a second (slower while it
 * draws), smoothed so it starts and stops over about a twelfth of a second, and kept inside the box `[x0, y0, x1, y1]`.
 * Returns where the tip was, so the scene can lay ink from there.
 */
export function steerTip(m: Tip, ix: number, iy: number, speed: number, dt: number, box: [number, number, number, number]): Pt {
  const n = Math.hypot(ix, iy); if (n > 1) { ix /= n; iy /= n; }
  const k = Math.min(1, dt * 12); m.vx += (ix * speed - m.vx) * k; m.vy += (iy * speed - m.vy) * k;
  const ox = m.x, oy = m.y;
  m.x = Math.min(box[2], Math.max(box[0], m.x + m.vx * dt)); m.y = Math.min(box[3], Math.max(box[1], m.y + m.vy * dt));
  return [ox, oy];
}

/** Whether any of `pts` lies within `r` of (x, y). */
export const nearAny = (pts: Pt[], x: number, y: number, r: number) => pts.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 <= r * r);
/** Points every `step` units along a line through `pts`, for a dotted figure to trace. */
export function along(pts: Pt[], step = 1.2): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], d = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(d / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}
/**
 * How well a figure has been traced: `cover`, the share of its dots with ink within `rc` of them; `acc`, the share of the
 * ink within `ra` of the figure. A stroke with no point within `rFar` of the figure is not an attempt at it (`stray`).
 */
export function traceScore(figure: Pt[], strokes: Pt[][], rc = 3.2, ra = 3): { cover: number; acc: number } {
  const all = strokes.flat();
  if (!all.length || !figure.length) return { cover: 0, acc: 0 };
  return { cover: figure.filter(([x, y]) => nearAny(all, x, y, rc)).length / figure.length, acc: all.filter(([x, y]) => nearAny(figure, x, y, ra)).length / all.length };
}
export const stray = (figure: Pt[], stroke: Pt[], rFar = 6) => !stroke.some(([x, y]) => nearAny(figure, x, y, rFar));

/**
 * A bot's hand: follows `s.bot`, a route of moves, as a careful hand would (lift, move to the start, press, follow, lift),
 * at the same speeds as a player. It asks `plan` for a new route when the last is done, and pauses `s.botWait` seconds
 * between lifting and pressing. Returns the arrows and whether the pen is pressed.
 */
export function steerBot(s: { bot: Move[]; botWait: number }, m: Tip, dt: number, plan: () => Move[]): [number, number, boolean] {
  if (s.botWait > 0) { s.botWait -= dt; return [0, 0, false]; }
  if (!s.bot.length) s.bot = plan();
  if (!s.bot.length) return [0, 0, false];
  const mv = s.bot[0], dx = mv.to[0] - m.x, dy = mv.to[1] - m.y, d = Math.hypot(dx, dy);
  if (d < (mv.pen ? 1.2 : 0.7) && (mv.pen || Math.hypot(m.vx, m.vy) < 8)) { s.bot.shift(); if (s.bot.length && s.bot[0].pen !== mv.pen) s.botWait = 0.08; return [0, 0, mv.pen && !!s.bot.length && s.bot[0].pen]; }
  const last = !s.bot[1] || s.bot[1].pen !== mv.pen, slow = last ? Math.min(1, d / 5) : 1;
  return [(dx / d) * slow, (dy / d) * slow, mv.pen];
}
