// Everything on the floor that moves or comes and goes, said once for every tier: SD and HD turn each into a sprite
// (sprites.ts), XG traces the same solids live (scenes/floor3d.ts).
import type { FloorModel, FloorSpec } from './model';
import { HALL, board, rosieFront, Prim, V, box, cyl, tug, dollies, part, person, fitted, seat, cradles, M, RED, STEEL, YEL } from './set';
/** What is to be seen now. The replay and the roll-out make their own. */
export interface Show {
  t: number; x: number; z: number; h: number; moving: boolean; carry: string; n: number; /** how far the tug has pulled ahead of its load (m) */ hitch: number;
  fitted: boolean[]; /** seconds since each part was fitted, and where it came from: it is seen going there */ fit: { age: number; x: number; z: number; slot: number }[]; /** delivered, and waiting beside the line in this place (-1 not) */ wait: number[];
  st: Record<string, { left: number; in: number; out: number; /** which stage is being worked on, and which is waiting (0 or 1) */ n: number; o: number; time: number }>; door: number; dx: number; tour: number;
}
export interface Actor { key: string; at: V; make: () => Prim[] }
export const LAB = { laminate: [-5.9, -7.45], rosie: [6.6, -7.45], mech: [16.5, -7.4], kick: [16, 9.9] } as Record<string, [number, number]>;
/** Which of its kind each part of the build is, and of how many. */
export const kind = (build: string[], i: number): [number, number] => [build.slice(0, i).filter((b) => b === build[i]).length, build.filter((b) => b === build[i]).length];
/** A moment of the shift. `after`: seconds since the shift's clock stopped (the last part is still on its way to its place). */
export function showOf(m: FloorModel, after = 0): Show {
  const st: Show['st'] = {}; for (const s of m.sp.stops) if (s.kind === 'work') { const q = m.st[s.id]; st[s.id] = { left: q.left, in: q.in, out: q.out, n: Math.min(1, q.made), o: Math.min(1, Math.max(0, q.made - q.out)), time: s.time! }; }
  return { t: m.t, x: m.x, z: m.z, h: m.head, moving: m.v > 0.2, carry: m.carry, n: Math.min(1, m.cn), hitch: m.hitch, fitted: m.fitted, fit: m.sp.build.map((_, i) => { const f = m.fitAt[i]; return f ? { age: m.t + after - f.t, x: f.x, z: f.z, slot: f.slot } : { age: 99, x: 0, z: 0, slot: -1 }; }), wait: m.sp.build.map((_, i) => (m.given[i] && !m.fitted[i] ? m.fitAt[i].slot : -1)), st, door: 0, dx: 0, tour: m.sp.tour ? m.t - m.sp.tour.at + 4.2 : -1 };
}
/** How long a part takes from the tug to its place on the rocket (s), and where parts wait beside the line. */
export const FIT = 1.4, HOIST = 2.4, SLOT = (q: number): V => [-3.3 + q * 1.15, 0, 2.5];
const TAU = Math.PI * 2, snap = (a: number, n: number) => (Math.round((((a % TAU) + TAU) % TAU) / TAU * n) % n) / n * TAU, ease = (u: number) => u * u * (3 - 2 * u);
/** Rosie's head along its beam (m) with `left` of `time` seconds to go: five passes over the stage. */
export const headAt = (left: number, time: number) => (left > 0 ? 1.4 + 9.4 * (0.5 - 0.5 * Math.cos((1 - left / time) * TAU * 2.5)) : 1.4);
/** People who walk the white bays, never the lanes: to and fro between two places, stopping at each. */
const WALK: [number, number, number, number, number][] = [[-12.5, 7.95, 9.5, 7.95, 0], [-8.2, 1.75, 8.4, 1.75, 7], [13.6, -0.4, 18.6, -0.4, 3], [-21.5, -9.35, -13.2, -9.35, 11]];
/** `fine`: angles and strides as they are (XG), not to the nearest of the few a sprite is drawn at. */
export function actors(s: Show, sp: FloorSpec, fine: boolean): Actor[] {
  const o: Actor[] = [], put = (key: string, at: V, make: () => Prim[]) => o.push({ key, at, make }), tow = !!sp.items[s.carry]?.long, end = s.x >= 900;
  // the cradles, and the rocket on them: a part goes from the tug (or from where it waited) to its place
  put('cradles', [s.dx, 0, 0], cradles); if (!fine && s.dx < -2) put('board', [-14.4, 0, 2.6], board);
  s.fitted.forEach((f, i) => { if (!f) return; const it = sp.build[i], [k, of] = kind(sp.build, i), q = s.fit[i], from = q.slot >= 0 ? SLOT(q.slot) : ([q.x, 0, q.z * 1.1] as V), big = it === 'stage', D = big ? HOIST : FIT, a = Math.max(0, q.age) / D, v = q.age < D ? 1 - ease(a) : 0;
    put(`fit_${it}${k}_${of}`, [s.dx + (from[0] - seat(it, k)) * v, big ? -0.33 * v + 2.7 * Math.sin(Math.PI * v) : -0.6 * v + 1.1 * Math.sin(Math.PI * v), from[2] * v], () => fitted(it, k, of));
    if (big && v > 0.02 && v < 0.98) for (const w of k ? [-0.7, 0.7] : [-3.6, 3.6]) put('sling', [seat(it, k) + (from[0] - seat(it, k)) * v + w, 1.78 - 0.33 * v + 2.7 * Math.sin(Math.PI * v), from[2] * v], () => [cyl('y', [0, 4, 0], 0.03, 4, YEL, M.gloss)]); });   // a stage is lifted over the benches by the crane overhead
  s.wait.forEach((q, i) => { if (q >= 0) put('wait' + sp.build[i], SLOT(q), () => [box([0, 0.07, 0], [0.62, 0.07, 0.42], [0.42, 0.28, 0.14]), ...part(sp.build[i]).map((p) => ({ ...p, c: [p.c[0], p.c[1] + 0.14, p.c[2]] as V }))]); });
  // the tug, what it carries, and the dollies under a stage: it draws a stage behind it, once it has driven round to the front of it
  if (!end) {
    const h = fine ? s.h : snap(s.h, 16), c = Math.cos(h), q = Math.sin(h), full = s.n ? 2.5 : 6.9, pull = s.hitch;
    put('tug' + h.toFixed(2), tugAt(s, tow), () => placed(tug(0), h));
    if (tow) { const y = s.n ? (fine ? s.h : snap(s.h, 16)) : 0, bar = Math.min(1, pull / full); put(s.carry + s.n + (s.n ? 'c' + y.toFixed(2) : ''), [s.x, 0, s.z], () => placed([...dollies(s.n), ...part(s.carry, s.n)], y)); if (bar > 0.9 && fine) put('bar', [s.x + c * (full - 1.1), 0.34, s.z + q * (full - 1.1)], () => placed([box([0, 0, 0], [0.4, 0.03, 0.03], STEEL, M.metal)], h)); }
    if (tow && !s.n) { const e = s.x - Math.sign(c || 1) * 6.5, st = s.moving ? Math.sin(s.t * 6) : 0, q2 = fine ? st : Math.sign(st) * 0.8, yaw = c > 0 ? -Math.PI / 2 : Math.PI / 2; put(`spot${yaw.toFixed(1)}${q2.toFixed(2)}`, [e, 0, s.z + 0.55], () => [...person([0, 0, 0], yaw, { step: q2, reach: 0.3, hair: [0.3, 0.17, 0.06] }), box([0, 1.2, 0], [0.25, 0.22, 0.17], [0.85, 0.5, 0.02])]); }   // someone walks at the tail of the long one
    if (!tow && s.carry) { const y = fine ? s.h : snap(s.h, 8); put(s.carry + 'c' + y.toFixed(2), [s.x + pull * c + 0.42 * c, 0.47, s.z + pull * q + 0.42 * q], () => placed(part(s.carry), y)); }
  }
  // the stations: what is in them, what is done and waiting
  const L = s.st.laminate, R = s.st.rosie, K = s.st.kick, Q = s.st.mech;
  if (L?.out) put('tubeout' + L.o, [LAB.laminate[0], 0, LAB.laminate[1]], () => [...dollies(L.o), ...part('tube', L.o)]);
  if (R) {
    const k = R.left > 0 ? 1 - R.left / R.time : 0, x = headAt(R.left, R.time), dip = R.left > 0 ? 0.28 + 0.06 * (fine ? Math.sin(s.t * 2.2) : Math.floor(s.t * 2) % 2) : 0, W2: V = [0.86, 0.87, 0.88];   // a gantry over the stage: two white posts, a beam, a red carriage and the arm that comes down to the carbon, its dust hose going up
    put('headb', [x, 0, -12.55], () => [box([0, 1.45, 0], [0.13, 1.45, 0.12], W2, M.gloss), box([0, 0.1, 0], [0.3, 0.1, 0.16], RED, M.gloss)]);
    put('head' + dip.toFixed(2), [x, 0, -10.25], () => [box([0, 1.45, 0], [0.13, 1.45, 0.12], W2, M.gloss), box([0, 0.1, 0], [0.3, 0.1, 0.16], RED, M.gloss), box([0, 2.82, -1.15], [0.16, 0.14, 1.3], W2, M.gloss), box([0, 2.66, -1.15], [0.26, 0.22, 0.28], RED, M.gloss), cyl('y', [0, 2.3 - dip, -1.15], 0.1, 0.36, STEEL), cyl('y', [0, 1.86 - dip, -1.15], 0.055, 0.12, [0.1, 0.1, 0.11], M.gloss), cyl('y', [0.24, 3.0, -1.3], 0.08, 0.35, [0.35, 0.36, 0.38], M.gloss)]);
    if (!fine) put('front', [0, 0, -9.2], () => rosieFront().map((p) => ({ ...p, c: [p.c[0], p.c[1], p.c[2] + 9.2] as V })));
    if (R.left > 0) { put('stagein' + R.n, [6.1, 0.05, -11.4], () => part(k < 0.5 ? 'tube' : 'stage', R.n)); }
    if (R.out) put('stageout' + R.o, [LAB.rosie[0], 0, LAB.rosie[1]], () => [...dollies(R.o), ...part('stage', R.o)]);
  }
  if (Q?.out) put('nonopusout', [LAB.mech[0], 0, LAB.mech[1]], () => [box([0, 0.3, 0], [0.4, 0.3, 0.3], RED, M.gloss), ...part('nonopus').map((p) => ({ ...p, c: [p.c[0], p.c[1] + 0.6, p.c[2]] as V }))]);
  if (K && (K.left > 0 || K.in || K.out)) { const built = K.out || (K.left > 0 && K.left < K.time * 0.5); put('kick' + (built ? 1 : 0), [LAB.kick[0], 0.91, LAB.kick[1]], () => (built ? part('kick') : [cyl('y', [0, 0.16, 0], 0.55, 0.16, [0.86, 0.87, 0.87], M.gloss), cyl('y', [0, 0.4, 0], 0.2, 0.05, [0.1, 0.35, 0.7], M.gloss)])); }
  // two at the line and one at the kick stage: they lean in when there is something new to fit, and stand back when there is not
  const n = s.fitted.filter(Boolean).length, w = (id: string, at: V, yaw: number, on: boolean, hair?: V) => { const k = on ? (fine ? 0.34 + 0.12 * Math.sin(s.t * 5 + at[0]) : 0.28 + 0.12 * (Math.floor(s.t * 3 + at[0]) % 2)) : 0.05; put(`${id}${on ? 'w' : 'i'}${k.toFixed(2)}`, on ? at : [at[0], 0, at[2] + 0.35 * Math.sign(at[2] || 1)], () => person([0, 0, 0], yaw, { reach: k, hair })); };
  const on = n > 0 && n < sp.build.length, st2 = s.fitted[sp.build.lastIndexOf('stage')];
  w('a', [st2 ? 6.4 : -4.0, 0, 1.25], Math.PI, on && !end); w('b', [n > 4 ? 3.0 : -6.9, 0, -1.3], 0, on && !end, [0.3, 0.17, 0.06]);
  w('k', [17.5, 0, 9.3], Math.PI / 2 + 0.5, !!K && K.left > 0); w('r', [10.2, 0, -8.0], Math.PI, !!R && R.left > 0);
  // people about the bays; when the rocket goes they stop and turn to watch it
  WALK.forEach(([x0, z0, x1, z1, lag], i) => { const L = Math.hypot(x1 - x0, z1 - z0), go = L / 1.25, T = 2 * (go + 4), c = (s.t + lag) % T, out = c < go + 4, u = Math.min(1, (out ? c : c - go - 4) / go), k = out ? u : 1 - u, walk = u < 1 && !end, st = Math.sin(s.t * 6.5 + i), step = walk ? (fine ? st : Math.sign(st) * 0.8) : 0, yaw = end ? (z0 > 0 ? Math.PI : 0) : walk ? (out ? -1 : 1) * (Math.PI / 2) : i % 2 ? Math.PI : 0, x = end ? [-9.5, 0.5, 14.5, -16.5][i] : x0 + (x1 - x0) * k;
    put(`p${i}${yaw.toFixed(1)}${step.toFixed(2)}`, [x, 0, z0 + (z1 - z0) * k], () => person([0, 0, 0], yaw, { step, reach: walk ? 0.08 : 0.2, hair: HAIR[i] })); });
  // the visitors, crossing behind their guide
  if (s.tour >= 0 && s.tour < 22 && sp.tour) for (let i = 0; i < 5; i++) { const [x, z, dx, dz, go] = stroll(Math.max(0, s.tour - i * 0.55)); if (!go && s.tour > 8 + i * 0.55 && s.tour > 12) continue; const st = go ? Math.sin(s.t * 7 + i * 2) : 0, q = fine ? st : Math.sign(st) * 0.8, yaw = go ? Math.atan2(-dx, dz) : Math.PI / 2;
    put(`v${i}${yaw.toFixed(1)}${q.toFixed(2)}`, [x + (go ? 0 : (i % 3) * 0.5), 0, z + (go ? (i % 2 ? 0.22 : -0.22) : (i - 2) * 0.42)], () => person([0, 0, 0], yaw, { step: q, reach: 0.08, hair: HAIR[i], coat: false })); }
  // the roller door, going up
  if (s.door < 0.995) { const y = fine ? s.door : Math.round(s.door * 14) / 14; put('door' + y.toFixed(2), [HALL.x0 - 0.12, 0, 0], () => [{ ...box([0, (4.6 + 4.6 * y) / 2, 0], [0.05, (4.6 - 4.6 * y) / 2, 3.1], [0.5, 0.52, 0.54], M.shutter) }]); }
  return o;
}
const HAIR: V[] = [[0.05, 0.03, 0.02], [0.35, 0.2, 0.07], [0.4, 0.38, 0.36], [0.05, 0.03, 0.02], [0.2, 0.1, 0.04]];
function placed(p: Prim[], yaw: number): Prim[] {   // turned about y; a wheel (a short cylinder) stays round, near enough
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return p.map((q) => { const o = { ...q, c: [q.c[0] * c - q.c[2] * s, q.c[1], q.c[0] * s + q.c[2] * c] as V }; if (q.k === 'box' || q.k === 'cx' || q.k === 'cz') o.yaw = q.yaw + yaw; return o; });
}
/** Where the tug is drawn: beside a stage as it hitches up, then ahead of it; where it was, otherwise. */
export function tugAt(s: Show, tow: boolean): V {
  const full = s.n ? 2.5 : 6.9, c = Math.cos(s.h), q = Math.sin(s.h), side = tow ? 1.25 * (1 - Math.min(1, s.hitch / full)) : 0, long = tow && !s.n;   // round the end of the long one, not through it
  return [s.x + s.hitch * c, 0, s.z + (long ? 1.25 * Math.abs(q) : s.hitch * q) + side];
}
/** The visitors' way: out from behind the rack, over the lane to look at the line, and back. Seconds since they set out: where, which way, and whether they are walking. */
const WAY: [number, number][] = [[17, -3.2], [13.75, -3.2], [13.75, 0], [9.6, 0]];
function stroll(t: number): [number, number, number, number, number] {
  const len = WAY.slice(1).map((p, i) => Math.hypot(p[0] - WAY[i][0], p[1] - WAY[i][1])), L = len.reduce((a, b) => a + b, 0), d = t * 1.6, back = d > L + 3.2, still = d >= L && !back; let u = still ? L : back ? Math.max(0, 2 * L + 3.2 - d) : d; const end = back && u <= 0;
  for (let i = 0; i < len.length; i++) { if (u <= len[i] || i === len.length - 1) { const k = Math.min(1, u / len[i]), dx = (WAY[i + 1][0] - WAY[i][0]) / len[i], dz = (WAY[i + 1][1] - WAY[i][1]) / len[i], s = back ? -1 : 1; return [WAY[i][0] + (WAY[i + 1][0] - WAY[i][0]) * k, WAY[i][1] + (WAY[i + 1][1] - WAY[i][1]) * k, dx * s, dz * s, still || end ? 0 : 1]; } u -= len[i]; }
  return [WAY[0][0], WAY[0][1], 1, 0, 0];
}
