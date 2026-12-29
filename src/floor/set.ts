// The factory hall as a list of solids, drawn by every tier: traced on the processor for SD and HD (trace.ts), on the
// graphics card for XG (gfx3d/floor.ts). Metres: x to the right, y up, z towards the camera; y 0 is the floor.
// Reference: Rocket Lab's own tour of the Auckland Production Complex (docs/research/factory-floor.md, part 1): white
// steel and walls, a pale sealed floor, red lanes and jigs, black cabinets, glass rooms, silver ducts, red-legged benches
// with stack lights. Where each thing stands is the game's.
export type V = [number, number, number];
export enum M { matte, gloss, metal, carbon, glass, glow, tex, bins, shutter }
/** A solid: a box (half sizes, turned by `yaw` about y), a cylinder along x, y or z (r, half length), or an ellipsoid. */
export interface Prim { k: 'box' | 'cx' | 'cy' | 'cz' | 'ball'; c: V; h: V; yaw: number; m: M; col: V; uv?: [number, number, number, number] }
export interface Group { lo: V; hi: V; p: Prim[] }

export const WHITE: V = [0.83, 0.84, 0.84], RED: V = [0.62, 0.045, 0.03], BLACK: V = [0.022, 0.023, 0.026], STEEL: V = [0.62, 0.64, 0.66], GREY: V = [0.36, 0.38, 0.4], GOLD: V = [0.72, 0.44, 0.08], YEL: V = [0.8, 0.55, 0.03], BLUE: V = [0.04, 0.12, 0.34], SKIN: V = [0.55, 0.34, 0.24];
export const HALL = { x0: -23.6, x1: 25, z0: -15, z1: 13.5, top: 11, lamp: 9 };
export const box = (c: V, h: V, col: V = WHITE, m: M = M.matte, yaw = 0): Prim => ({ k: 'box', c, h, yaw, m, col });
/** A box by its corners. */
export const span = (a: V, b: V, col?: V, m?: M): Prim => box([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, Math.abs(b[2] - a[2]) / 2], col, m);
export const cyl = (ax: 'x' | 'y' | 'z', c: V, r: number, l: number, col: V = STEEL, m: M = M.metal): Prim => ({ k: ('c' + ax) as Prim['k'], c, h: ax === 'x' ? [l, r, r] : ax === 'y' ? [r, l, r] : [r, r, l], yaw: 0, m, col });
export const ball = (c: V, h: V, col: V, m: M = M.matte): Prim => ({ k: 'ball', c, h, yaw: 0, m, col });
export function group(p: Prim[]): Group {
  const lo: V = [1e9, 1e9, 1e9], hi: V = [-1e9, -1e9, -1e9];
  for (const q of p) { const s = Math.abs(Math.sin(q.yaw)), c = Math.abs(Math.cos(q.yaw)), h: V = [q.h[0] * c + q.h[2] * s, q.h[1], q.h[0] * s + q.h[2] * c]; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q.c[i] - h[i] - 0.01); hi[i] = Math.max(hi[i], q.c[i] + h[i] + 0.01); } }
  return { lo, hi, p };
}
/** The same solids turned about y and moved. */
export function place(p: Prim[], at: V, yaw = 0): Prim[] {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return p.map((q) => ({ ...q, c: [at[0] + q.c[0] * c - q.c[2] * s, at[1] + q.c[1], at[2] + q.c[0] * s + q.c[2] * c], yaw: q.k === 'box' ? q.yaw + yaw : q.yaw,
    ...((q.k === 'cx' || q.k === 'cz') && Math.abs(s) > 0.7 ? { k: q.k === 'cx' ? 'cz' : 'cx', h: [q.h[2], q.h[1], q.h[0]] as V } : {}) }) as Prim);
}
const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Someone at work: about 1.75 m, facing +z turned by yaw. `coat` for the laminate room's dark blue coats. */
export function person(at: V, yaw: number, o: { coat?: boolean; reach?: number; step?: number; hair?: V; skin?: V } = {}): Prim[] {
  const top: V = o.coat ? [0.03, 0.06, 0.16] : [0.025, 0.025, 0.028], leg: V = o.coat ? top : [0.05, 0.075, 0.14], st = o.step ?? 0, sk = o.skin || SKIN, rc = o.reach ?? 0.25;
  return place([
    ball([-0.1, 0.45, 0.14 * st], [0.1, 0.47, 0.12], leg), ball([0.1, 0.45, -0.14 * st], [0.1, 0.47, 0.12], leg),
    ball([0, 1.13, 0], [0.23, 0.38, 0.15], top), ball([-0.25, 1.14, rc * 0.5], [0.07, 0.27 - rc * 0.2, 0.08 + rc * 0.45], top), ball([0.25, 1.14, rc * 0.5], [0.07, 0.27 - rc * 0.2, 0.08 + rc * 0.45], top),
    ball([-0.23, 1.0, rc], [0.055, 0.07, 0.09], sk), ball([0.23, 1.0, rc], [0.055, 0.07, 0.09], sk),
    ball([0, 1.6, 0.01], [0.1, 0.135, 0.115], sk), ball([0, 1.66, -0.025], [0.115, 0.11, 0.12], o.hair || [0.05, 0.03, 0.02]),
  ], at, yaw);
}
/** A bench as on the tour: a white top on red legs, a shelf, a black back rail and small things in rows. */
function bench(x: number, z: number, w: number, seed: number, d = 0.45, tall = false): Prim[] {
  const r = rnd(seed), o = [box([x, 0.9, z], [w, 0.035, d], seed % 4 === 3 ? [0.05, 0.052, 0.056] : [0.78, 0.79, 0.8], M.gloss), box([x, 0.32, z], [w - 0.05, 0.02, d - 0.06], GREY)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) o.push(box([x + sx * (w - 0.06), 0.44, z + sz * (d - 0.06)], [0.04, 0.44, 0.04], RED, M.gloss));
  o.push(box([x, 0.78, z + d - 0.05], [w - 0.05, 0.05, 0.025], RED, M.gloss));
  if (tall) { for (const sx of [-1, 1]) o.push(box([x + sx * (w - 0.06), 1.4, z - d + 0.05], [0.035, 0.5, 0.035], RED, M.gloss)); o.push(box([x, 1.52, z - d + 0.16], [w, 0.018, 0.17], [0.78, 0.79, 0.8], M.gloss), box([x, 1.88, z - d + 0.2], [w - 0.1, 0.025, 0.05], [1.5, 1.5, 1.45], M.glow)); for (let i = 0; i < w * 3; i++) o.push(box([x - w + 0.25 + (i * 2 * (w - 0.25)) / Math.max(1, w * 3 - 1), 1.62, z - d + 0.16], [0.1, 0.09, 0.1], [BLUE, RED, [0.55, 0.57, 0.6] as V][i % 3], M.gloss)); }   // red uprights, a shelf of bins and a light, as on the tour
  for (let i = 0; i < w * 3; i++) { const h = 0.05 + r() * 0.14, c: V = [[0.05, 0.05, 0.06], [0.7, 0.71, 0.72], [0.08, 0.2, 0.45], [0.55, 0.05, 0.03], [0.5, 0.52, 0.54]][Math.floor(r() * 5)] as V; o.push(box([x - w + 0.2 + r() * (2 * w - 0.4), 0.935 + h, z - d * 0.5 + r() * d], [0.06 + r() * 0.13, h, 0.06 + r() * 0.1], c, M.gloss, r() * 0.5)); }
  for (let i = 0; i < w; i++) o.push(box([x - w + 0.5 + r() * (2 * w - 1), 0.34 + 0.14, z], [0.2, 0.13, 0.2], r() > 0.5 ? BLACK : [0.55, 0.57, 0.6], M.gloss));
  return o;
}
/** A dark rack of clear and coloured bins. */
function rack(x: number, z: number, w: number, h: number, d = 0.4): Prim[] {
  const o = [box([x, h / 2, z - 0.02], [w - 0.03, h / 2 - 0.05, d - 0.05], [0.6, 0.62, 0.64], M.bins)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) o.push(box([x + sx * w, h / 2, z + sz * d], [0.035, h / 2, 0.035], BLACK));
  for (let y = 0.12; y <= h + 0.01; y += (h - 0.12) / Math.round((h - 0.12) / 0.5)) o.push(box([x, y, z], [w, 0.022, d + 0.02], BLACK));
  return o;
}
/** A black tool cabinet with its drawers. */
const cabinet = (x: number, z: number, w = 0.5, h = 1.0, col: V = BLACK): Prim[] => [box([x, h / 2 + 0.04, z], [w, h / 2, 0.32], col, M.gloss), ...[0.25, 0.5, 0.75].map((k) => box([x, h * k + 0.04, z + 0.325], [w * 0.92, 0.008, 0.006], [0.3, 0.3, 0.32], M.metal)), box([x, h + 0.06, z], [w + 0.02, 0.025, 0.34], [0.1, 0.1, 0.11], M.gloss)];
/** A room of glass in aluminium frames, open to the sky: its front, and a solid back and sides of the height given. */
function room(x0: number, x1: number, z0: number, z1: number, h: number, door: number): Prim[] {
  const o = [span([x0 - 0.06, 0, z0], [x0 + 0.06, h, z1]), span([x1 - 0.06, 0, z0], [x1 + 0.06, h, z1]), span([x0, 0, z0 - 0.06], [x1, h, z0 + 0.06])], n = Math.round((x1 - x0) / 1.5), w = (x1 - x0) / n, al: V = [0.86, 0.87, 0.88];
  for (let i = 0; i <= n; i++) o.push(box([x0 + i * w, h / 2, z1], [0.045, h / 2, 0.05], al, M.metal));
  for (const y of [h - 0.05, 1.05]) o.push(...(y > 2 ? [span([x0, y - 0.05, z1 - 0.05], [x1, y + 0.05, z1 + 0.05], al, M.metal)] : [span([x0, y - 0.03, z1 - 0.04], [x0 + door * w, y + 0.03, z1 + 0.04], al, M.metal), span([x0 + (door + 1) * w, y - 0.03, z1 - 0.04], [x1, y + 0.03, z1 + 0.04], al, M.metal)]));
  for (let i = 0; i < n; i++) if (i !== door) o.push(box([x0 + (i + 0.5) * w, h / 2, z1], [w / 2 - 0.04, h / 2 - 0.05, 0.012], [0.75, 0.88, 0.86], M.glass));
  return o;
}
/** Where the words on the walls sit in the atlas (art of words: atlas.ts), as rows of 16. */
export const SIGN: Record<string, [number, number, number, number]> = {
  complex: [0, 0, 1, 0.14], stores: [0, 0.15, 0.32, 0.25], laminate: [0.34, 0.15, 1, 0.25], rosie: [0, 0.26, 0.3, 0.36], mech: [0.34, 0.26, 1, 0.36], kick: [0, 0.37, 0.48, 0.47], dock: [0.5, 0.37, 0.8, 0.47],
  board: [0, 0.5, 0.48, 0.98], nz: [0.52, 0.5, 0.74, 0.72], us: [0.76, 0.5, 0.98, 0.72], electron: [0.52, 0.74, 1, 0.86],
};
const sign = (c: V, w: number, h: number, id: string): Prim => ({ ...box(c, [w, h, 0.03], WHITE, M.tex), uv: SIGN[id] });

/** The stack lights by the stations, as on the tour: where each post stands (x, z). Their three lamps sit at ANDON_Y. */
export const BOARD: [number, number] = [-11.5, 2.6];   // where the tug reads the board from
export const ANDON: Record<string, [number, number]> = { laminate: [-0.2, -7.75], rosie: [12.4, -7.75], mech: [19.2, -7.75], kick: [14.4, 8.7] }, ANDON_Y = [2.58, 2.76, 2.94];
/** The visual management board on its stand: SD and HD draw it again over the rocket as it rolls out behind it. */
export const board = (): Prim[] => [sign([0, 1.45, 0.05], 1.15, 0.7, 'board'), box([0, 1.45, 0], [1.2, 0.75, 0.02], STEEL, M.metal), box([-1, 0.45, 0], [0.03, 0.45, 0.03], STEEL, M.metal), box([1, 0.45, 0], [0.03, 0.45, 0.03], STEEL, M.metal), box([-1, 0.03, 0.05], [0.04, 0.03, 0.35], BLACK), box([1, 0.03, 0.05], [0.04, 0.03, 0.35], BLACK)];
/** The front of Rosie's enclosure: SD and HD draw it again over the stage inside. */
export const rosieFront = (): Prim[] => [span([0, 3.1, -9.35], [12.2, 3.25, -9.2], RED, M.gloss), ...[0, 3.05, 9.15, 12.2].map((x) => box([x, 1.6, -9.27], [0.07, 1.6, 0.07], [0.88, 0.89, 0.9], M.gloss)), sign([6.1, 3.5, -9.25], 0.85, 0.24, 'rosie')];
/** The hall and everything in it that never moves. */
export function hall(): Group[] {
  const g: Group[] = [], H = HALL, add = (...p: Prim[]) => { g.push(group(p)); };
  // ---- the shell: back wall, left wall with the roller door's opening (z -3 to 3), a white mezzanine slab, columns
  add(span([H.x0, 0, H.z0 - 0.3], [H.x1, H.top, H.z0], [0.8, 0.81, 0.82]), span([H.x0 - 0.3, 0, H.z0], [H.x0, H.top, -3.1], [0.8, 0.81, 0.82]), span([H.x0 - 0.3, 0, 3.1], [H.x0, H.top, H.z1], [0.8, 0.81, 0.82]), span([H.x0 - 0.3, 4.6, -3.1], [H.x0, H.top, 3.1], [0.8, 0.81, 0.82]));
  add(span([H.x0 - 0.05, 0, -3.3], [H.x0 + 0.12, 4.8, -3.1], RED, M.gloss), span([H.x0 - 0.05, 0, 3.1], [H.x0 + 0.12, 4.8, 3.3], RED, M.gloss), span([H.x0, 4.6, -3.3], [H.x0 + 0.5, 5.2, 3.3], STEEL, M.metal), cyl('y', [H.x0 + 0.5, 0.5, -3.7], 0.09, 0.5, YEL, M.gloss), cyl('y', [H.x0 + 0.5, 0.5, 3.7], 0.09, 0.5, YEL, M.gloss));
  add(span([-10, 4.3, H.z0], [1, 4.45, -12.6], [0.86, 0.87, 0.87]), span([-10, 5.35, -12.65], [1, 5.42, -12.6], STEEL, M.metal), ...[-10, -7.25, -4.5, -1.75, 1].map((x) => box([x, 4.9, -12.62], [0.025, 0.5, 0.025], STEEL, M.metal)), { ...span([-10, 4.45, -12.64], [1, 5.35, -12.62], [0.75, 0.88, 0.86], M.glass) });
  for (const x of [-22, -10.4, 1.2, 11.6, 21.6]) add(box([x, H.top / 2, H.z0 + 0.35], [0.05, H.top / 2, 0.22], [0.88, 0.89, 0.9], M.gloss), box([x, H.top / 2, H.z0 + 0.13], [0.2, H.top / 2, 0.025], [0.88, 0.89, 0.9], M.gloss), box([x, H.top / 2, H.z0 + 0.57], [0.2, H.top / 2, 0.025], [0.88, 0.89, 0.9], M.gloss), box([x, 0.6, H.z0 + 0.6], [0.24, 0.6, 0.04], RED, M.gloss));
  add(span([H.x0, 4.95, H.z0], [-10.6, 8.4, H.z0 + 0.05], [0.035, 0.036, 0.04], M.gloss));
  // overhead: a white truss and round high-bay lamps on their wires, where the grid the light comes from has them (no lower than the light itself, so they shade nothing)
  add(span([H.x0, 10.3, -11.6], [24, 10.45, -11.4], [0.88, 0.89, 0.9], M.gloss), span([H.x0, 9.5, -11.6], [24, 9.62, -11.4], [0.88, 0.89, 0.9], M.gloss), ...Array.from({ length: 25 }, (_, i) => box([-23 + i * 2, 9.96, -11.5], [0.04, 0.36, 0.04], [0.88, 0.89, 0.9], M.gloss)));
  for (const [z, x1] of [[-13.75, 23], [-9.25, 8]]) for (let x = -22.5; x < x1; x += 5) add(cyl('y', [x, 9.42, z], 0.3, 0.16, BLACK, M.gloss), cyl('y', [x, 9.16, z], 0.46, 0.1, [1.9, 1.84, 1.7], M.glow), cyl('y', [x, 10.6, z], 0.015, 1.1, STEEL));
  for (const x of [12.0, 13.6, 14.8, 16.4]) add(cyl('y', [x, 7.0, H.z0 + 1.5], 0.012, 1.7, STEEL));
  // silver ducts along the wall, pipes, a cable tray, hanging flags, the black panel with white lettering, the board
  add(cyl('x', [5.5, 6.5, H.z0 + 0.95], 0.42, 19), cyl('x', [5.5, 5.55, H.z0 + 0.6], 0.16, 19), ...[-9, -3, 3, 9, 15, 21].map((x) => cyl('x', [x + 1, 6.5, H.z0 + 0.95], 0.45, 0.05, [0.5, 0.52, 0.55])), cyl('y', [4.2, 5.2, H.z0 + 1.0], 0.26, 1.2), cyl('y', [19.5, 5.2, H.z0 + 1.0], 0.26, 1.2), cyl('x', [0, 7.15, H.z0 + 0.4], 0.07, 24, RED, M.gloss));
  add(sign([-18.6, 3.95, H.z0 + 0.1], 4.0, 0.6, 'complex'), sign([9.1, 4.6, H.z0 + 0.06], 1.6, 0.62, 'electron'), sign([12.8, 4.7, H.z0 + 1.5], 0.95, 0.62, 'nz'), sign([15.6, 4.7, H.z0 + 1.5], 0.95, 0.62, 'us'));
  // ---- stores: dark racks of bins, and three counters where the tug loads
  add(...rack(-21.2, -13.9, 1.6, 2.9), ...rack(-17.7, -13.9, 1.6, 2.9)); add(...rack(-14.2, -13.9, 1.6, 2.9), ...rack(-22.2, -11.4, 1.0, 2.2)); add(...rack(-18, -11.6, 1.4, 1.9), ...rack(-14.4, -11.6, 1.2, 1.9));
  add(...bench(-19.5, -8.4, 1.25, 3), cyl('x', [-19.9, 1.12, -8.4], 0.17, 0.5, BLACK, M.carbon), cyl('x', [-19.0, 1.12, -8.5], 0.17, 0.4, BLACK, M.carbon), cyl('x', [-19.4, 1.4, -8.45], 0.16, 0.5, BLACK, M.carbon)); add(...bench(-16, -8.4, 1.25, 7)); add(...bench(-12.6, -8.4, 1.15, 11));
  add(sign([-16, 3.35, -13.45], 1.3, 0.3, 'stores'));
  // ---- the laminate room: white walls, a glass front, a long mould on a red and yellow stand, a cutting table
  add(...room(-10.2, -0.4, -14.2, -8.2, 2.9, 3));
  add(cyl('x', [-5.2, 1.15, -11.9], 0.6, 3.9, [0.05, 0.05, 0.055], M.carbon), cyl('x', [-5.2, 1.15, -11.9], 0.12, 4.4, STEEL), ...[-9.4, -1.0].flatMap((x) => [box([x, 0.55, -11.9], [0.09, 0.6, 0.4], RED, M.gloss), box([x, 0.06, -11.9], [0.3, 0.06, 0.6], YEL, M.gloss)]), box([-5.2, 0.12, -11.9], [4.1, 0.05, 0.08], RED, M.gloss));
  add(...bench(-8.0, -9.3, 1.1, 21, 0.4), box([-2.4, 0.9, -9.4], [1.2, 0.05, 0.5], [0.9, 0.9, 0.9], M.gloss), box([-2.4, 0.44, -9.4], [1.1, 0.42, 0.4], [0.5, 0.52, 0.55]), box([-2.5, 0.965, -9.4], [0.8, 0.012, 0.4], BLACK, M.carbon), box([-4.4, 0.012, -7.7], [0.7, 0.01, 0.35], [0.05, 0.25, 0.6], M.gloss));
  add(sign([-5.2, 3.15, -8.15], 2.0, 0.24, 'laminate'));
  // ---- Rosie: a white and glass enclosure, its machine on a rail (the head itself moves), extraction pipes, a black control desk
  add(span([0, 0, -13.6], [12.2, 3.2, -13.4]), span([-0.06, 0, -13.5], [0.06, 3.2, -9.2]), span([12.14, 0, -13.5], [12.26, 3.2, -9.2]), span([0, 3.1, -9.35], [12.2, 3.25, -9.2], RED, M.gloss), ...[0, 3.05, 9.15, 12.2].map((x) => box([x, 1.6, -9.27], [0.07, 1.6, 0.07], [0.88, 0.89, 0.9], M.gloss)), box([1.52, 1.6, -9.27], [1.4, 1.5, 0.012], [0.75, 0.88, 0.86], M.glass), box([10.68, 1.6, -9.27], [1.4, 1.5, 0.012], [0.75, 0.88, 0.86], M.glass));
  add(box([6.1, 0.25, -13.0], [5.6, 0.25, 0.2], GREY, M.metal), box([6.1, 0.54, -13.0], [5.6, 0.04, 0.09], STEEL, M.metal), box([6.1, 2.9, -13.0], [5.8, 0.12, 0.12], RED, M.gloss), cyl('x', [6.1, 3.6, -13.0], 0.2, 5.4), cyl('y', [9.4, 4.6, -13.0], 0.2, 1.1), ...[1.6, 4.6, 7.6, 10.6].map((x) => box([x, 0.28, -11.4], [0.12, 0.28, 0.5], RED, M.gloss)));
  add(...cabinet(10.9, -8.6, 0.4, 1.1), box([10.9, 1.45, -8.65], [0.3, 0.2, 0.04], BLACK, M.gloss), { ...box([10.9, 1.45, -8.6], [0.27, 0.17, 0.008], [0.25, 0.6, 0.95], M.glow) }, sign([6.1, 3.5, -9.25], 0.85, 0.24, 'rosie'));
  // ---- mechanical production: a glass room of small benches
  add(...room(12.7, 21.6, -14.2, -8.2, 2.9, 2)); add(...bench(14.4, -12.9, 1.5, 31, 0.45, true), ...bench(19.4, -12.9, 1.6, 37, 0.45, true)); add(...bench(17.6, -10.2, 1.5, 41), ...cabinet(20.7, -10, 0.45, 1.0, RED), ...cabinet(13.4, -9.6, 0.45, 1.0, RED));
  add(sign([17, 3.15, -8.15], 2.1, 0.24, 'mech'), ...rack(23.4, -13.8, 1.1, 2.6), ...cabinet(23.4, -8.6, 0.8, 1.9));
  // ---- the line: red cradles down the middle, benches and cabinets either side, a hose reel, a red tube-steel stand
  add(box([-8.2, 0.012, 0.9], [16.8, 0.012, 0.03], STEEL, M.metal), box([-8.2, 0.012, -0.9], [16.8, 0.012, 0.03], STEEL, M.metal));
  add(...bench(-6.6, 3.3, 1.3, 51), ...cabinet(-4.4, 3.3)); add(...bench(4.6, 3.3, 1.5, 57), ...cabinet(7.0, 3.3), ...cabinet(2.3, 3.3)); add(...bench(-3.6, -3.4, 1.5, 61), ...cabinet(-6.1, -3.4, 0.5, 1.0, RED)); add(...bench(4.0, -3.4, 1.3, 67), ...cabinet(6.4, -3.4));
  // ---- the aisles' ends: racks and black cabinets between the cross lanes
  add(...rack(-16, -2.0, 1.9, 2.1), ...cabinet(-13.6, -1.9, 0.4, 1.8)); add(...rack(16, -2.2, 1.9, 2.1), ...cabinet(18.7, -2.1, 0.45, 1.8)); add(...bench(16, 2.2, 1.9, 71), ...cabinet(13.4, 2.2, 0.35, 1.0, RED));
  // ---- the dock: pallets, crates, a red pallet jack
  add(...[[-21.2, 10], [-18.6, 10.3]].flatMap(([x, z]) => [box([x, 0.07, z], [0.6, 0.07, 0.6], [0.42, 0.28, 0.14]), box([x, 0.62, z], [0.55, 0.47, 0.55], [0.5, 0.34, 0.18]), box([x, 0.62, z + 0.56], [0.55, 0.05, 0.02], [0.36, 0.23, 0.11])]), box([-15.6, 0.07, 10.2], [1.0, 0.07, 0.65], [0.42, 0.28, 0.14]), box([-15.6, 0.55, 10.2], [0.95, 0.42, 0.6], BLACK, M.gloss), box([-15.6, 0.99, 10.2], [0.98, 0.03, 0.63], STEEL, M.metal), sign([-18.4, 2.6, 11.6], 0.85, 0.26, 'dock'), box([-19.1, 1.3, 11.6], [0.03, 1.3, 0.03], STEEL, M.metal), box([-17.7, 1.3, 11.6], [0.03, 1.3, 0.03], STEEL, M.metal));
  add(box([-22.7, 0.1, 8.5], [0.28, 0.05, 0.6], RED, M.gloss), box([-22.7, 0.6, 7.85], [0.18, 0.55, 0.06], RED, M.gloss), ...rack(-22.3, 12.4, 1.0, 1.5));
  // ---- the kick-stage stand: a round white deck with a gold edge, a red ring fixture behind it, bins
  add(cyl('y', [16, 0.42, 9.9], 0.75, 0.38, RED, M.gloss), cyl('y', [16, 0.86, 9.9], 0.95, 0.05, STEEL), ...[0, 1, 2, 3].map((i) => box([16 + 0.9 * Math.cos(i * 1.57 + 0.78), 0.2, 9.9 + 0.9 * Math.sin(i * 1.57 + 0.78)], [0.09, 0.2, 0.09], RED, M.gloss)));
  add(...Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * Math.PI * 2; return cyl('z', [19.4 + 1.05 * Math.cos(a), 1.5 + 1.05 * Math.sin(a), 10.4], 0.115, 0.07, RED, M.gloss); }), box([18.5, 0.3, 10.4], [0.06, 0.3, 0.5], RED, M.gloss), box([20.3, 0.3, 10.4], [0.06, 0.3, 0.5], RED, M.gloss), sign([16, 2.5, 11.9], 1.3, 0.26, 'kick'), box([14.8, 1.2, 11.9], [0.03, 1.2, 0.03], STEEL, M.metal), box([17.2, 1.2, 11.9], [0.03, 1.2, 0.03], STEEL, M.metal));
  add(...[[14.3, 11.3], [14.3, 8.9], [17.8, 11.3], [17.8, 8.7]].flatMap(([x, z]) => [cyl('y', [x, 0.5, z], 0.035, 0.5, YEL, M.gloss), cyl('y', [x, 0.03, z], 0.16, 0.03, BLACK, M.gloss)]), ...[[14.3, 10.1, 1.2], [17.8, 10, 1.3]].map(([x, z, l]) => cyl('z', [x, 0.86, z], 0.018, l, YEL, M.gloss)), cyl('x', [16.05, 0.86, 11.3], 0.018, 1.75, YEL, M.gloss));
  add(...bench(12.6, 10, 1.0, 81), ...cabinet(22.6, 9.8, 0.6, 1.1)); 
  // ---- in front of the line: benches, a low rack, the board on its stand seen from behind
  add(...bench(-8.4, 9.6, 1.7, 91), ...cabinet(-5.7, 9.6, 0.5, 1.0, RED)); add(...bench(-2.6, 10.2, 1.7, 95, 0.45, true), ...bench(5.2, 10, 1.8, 99)); add(...cabinet(1.2, 10.2, 0.5, 1.1), ...cabinet(8.6, 10, 0.5, 1.0), cyl('y', [9.8, 0.45, 10], 0.28, 0.45, [0.05, 0.2, 0.5], M.gloss));
  for (const [x, z] of Object.values(ANDON)) add(cyl('y', [x, 1.25, z], 0.035, 1.25, STEEL), box([x, 0.03, z], [0.16, 0.03, 0.16], BLACK, M.gloss));
  add(...board().map((p) => ({ ...p, c: [p.c[0] - 14.4, p.c[1], p.c[2] + 2.6] as V })));   // (the easter egg)
  // behind the first row, towards the eye: more of the same, which keeps the hall full
  add(...bench(-13.6, 12.7, 1.8, 103, 0.45, true), ...cabinet(-11.0, 12.7)); add(...bench(-8.2, 12.8, 1.7, 107, 0.45, true), ...cabinet(-5.8, 12.8, 0.5, 1.0, RED)); add(...rack(-3.4, 12.8, 1.4, 1.5), ...bench(0.4, 12.9, 1.7, 111, 0.45, true)); add(...bench(5.0, 12.9, 1.7, 113, 0.45, true), ...rack(8.6, 12.8, 1.3, 1.5)); add(...bench(12.0, 13.0, 1.5, 119, 0.45, true), ...cabinet(20.6, 12.6, 0.5, 1.1), ...cabinet(21.8, 12.6, 0.5, 1.1));
  // grey roller doors in the back wall, and notices on the black cabinets
  for (const x of [-1.9, 14.2]) add({ ...box([x, 5.6, H.z0 + 0.03], [2.3, 2.1, 0.03], [0.42, 0.44, 0.46], M.shutter) }, box([x, 7.8, H.z0 + 0.1], [2.45, 0.16, 0.1], STEEL, M.metal));
  for (const [x, y, z] of [[23.1, 1.4, -8.27], [23.6, 1.3, -8.27], [-13.6, 1.3, -1.57], [18.6, 1.35, -1.77], [18.85, 1.1, -1.77], [-15.9, 0.6, 10.81]]) add(box([x, y, z], [0.1, 0.14, 0.004], [0.85, 0.85, 0.83]));
  // people who stay at their benches
  const P = (x: number, z: number, yaw: number, o = {}) => add(...person([x, 0, z], yaw, o));
  P(-6.7, -10.6, Math.PI, { coat: true, reach: 0.35 }); P(-3.6, -10.7, Math.PI, { coat: true, reach: 0.35, hair: [0.25, 0.14, 0.05] }); P(17.2, -9.2, Math.PI, { reach: 0.3 }); P(14.6, -11.8, Math.PI, { reach: 0.3 }); P(-16.6, -10.0, 0.4, {}); P(-8.8, 8.7, 0, { reach: 0.3 }); P(5.8, 9.0, 0, { reach: 0.3, hair: [0.3, 0.16, 0.05] }); P(12.4, 9.0, 0, { reach: 0.3 }); P(16.4, 1.2, 0, { reach: 0.3 });
  return g;
}

// ------------------------------------------------------------------ what moves
export const S1: [number, number] = [-6.1, 5.3], S2: [number, number] = [5.4, 7.85], RY = 1.18;   // the stages on the line (x), the axis's height
/** The electric tug, facing +x: low, black and red, with a driver standing at the back. */
export const tug = (lean = 0): Prim[] => [box([0, 0.24, 0], [0.93, 0.07, 0.42], BLACK, M.gloss), box([0, 0.36, 0], [0.95, 0.07, 0.45], [0.86, 0.87, 0.88], M.gloss), box([0.93, 0.3, 0], [0.04, 0.05, 0.46], YEL, M.gloss), box([0.42, 0.445, 0], [0.52, 0.02, 0.43], [0.09, 0.09, 0.1]), box([-0.22, 0.66, 0], [0.07, 0.26, 0.34], [0.86, 0.87, 0.88], M.gloss), box([-0.27, 0.98, 0], [0.03, 0.12, 0.05], BLACK), box([-0.3, 1.1, 0], [0.03, 0.025, 0.27], BLACK), ...[-0.62, 0.62].flatMap((x) => [-0.41, 0.41].map((z) => cyl('z', [x, 0.16, z], 0.16, 0.06, BLACK, M.gloss))), box([0.955, 0.33, 0.26], [0.01, 0.05, 0.09], [1.6, 1.5, 1.3], M.glow), box([0.955, 0.33, -0.26], [0.01, 0.05, 0.09], [1.6, 1.5, 1.3], M.glow), cyl('y', [-0.9, 1.35, 0.3], 0.02, 0.95, BLACK), ball([-0.9, 2.32, 0.3], [0.07, 0.07, 0.07], [2.2, 1.0, 0.1], M.glow), ...place(person([0, 0, 0], 0, { reach: 0.34, step: lean }), [-0.62, 0.43, 0], -Math.PI / 2)];
/** The pair of low red dollies a long load rides on. */
export const dollies = (n: number): Prim[] => [-1, 1].flatMap((k) => { const x = k * (n ? 0.75 : 3.9); return [box([x, 0.18, 0], [0.45, 0.06, 0.5], RED, M.gloss), box([x, 0.27, 0.36], [0.4, 0.06, 0.05], RED, M.gloss), box([x, 0.27, -0.36], [0.4, 0.06, 0.05], RED, M.gloss), ...[-0.32, 0.32].flatMap((a) => [-0.4, 0.4].map((b) => cyl('z', [x + a, 0.09, b], 0.09, 0.04, BLACK, M.gloss)))]; });
/** What a thing looks like, its middle at the origin (a stage: its middle; `n` 0 stage one, 1 stage two). */
export function part(item: string, n = 0): Prim[] {
  const L = n ? 1.22 : 5.7;
  switch (item) {
    case 'roll': return [cyl('x', [0, 0.2, 0], 0.2, 0.5, BLACK, M.carbon), cyl('x', [0, 0.2, 0], 0.06, 0.6, [0.6, 0.45, 0.28], M.matte)];
    case 'fittings': return [box([0, 0.15, 0], [0.34, 0.15, 0.26], [0.1, 0.25, 0.5], M.gloss), cyl('x', [0, 0.33, 0.05], 0.05, 0.26), cyl('z', [0.12, 0.34, 0], 0.045, 0.2), ball([-0.16, 0.34, -0.06], [0.08, 0.08, 0.08], GOLD, M.metal)];
    case 'harness': return [box([0, 0.12, 0], [0.32, 0.12, 0.26], BLACK, M.gloss), cyl('y', [0, 0.28, 0], 0.2, 0.05, RED, M.gloss), cyl('y', [0, 0.36, 0], 0.13, 0.04, [0.1, 0.35, 0.7], M.gloss)];
    case 'tube': case 'stage': return [cyl('x', [0, 0.85, 0], 0.6, L, item === 'tube' ? [0.05, 0.05, 0.052] : BLACK, item === 'tube' ? M.matte : M.carbon), ...(item === 'stage' ? [cyl('x', [-L + 0.06, 0.85, 0], 0.607, 0.05, STEEL), cyl('x', [L - 0.06, 0.85, 0], 0.607, 0.05, STEEL)] : [])];
    case 'nonopus': return [cyl('y', [0, 0.16, 0], 0.2, 0.16, STEEL), cyl('y', [0, 0.4, 0], 0.1, 0.1, STEEL), ...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 6.283; return [cyl('y', [0.4 * Math.cos(a), 0.2, 0.34 * Math.sin(a)], 0.075, 0.13, GOLD, M.gloss), ball([0.24 * Math.cos(a), 0.13, 0.2 * Math.sin(a)], [0.13, 0.05, 0.11], [0.75, 0.6, 0.35], M.metal)]; }).flat()];
    case 'engines': return [box([0, 0.05, 0], [0.6, 0.05, 0.3], [0.42, 0.28, 0.14]), ...[-0.4, 0, 0.4].flatMap((x) => [cyl('y', [x, 0.22, 0], 0.16, 0.12, [0.45, 0.3, 0.2]), cyl('y', [x, 0.38, 0], 0.08, 0.06, [0.45, 0.3, 0.2]), cyl('y', [x, 0.52, 0], 0.11, 0.1, STEEL)])];
    default: return [cyl('y', [0, 0.16, 0], 0.55, 0.16, [0.86, 0.87, 0.87], M.gloss), cyl('y', [0, 0.3, 0], 0.57, 0.03, GOLD, M.metal), box([0.15, 0.42, 0.1], [0.14, 0.1, 0.12], GOLD, M.metal), ball([-0.2, 0.44, -0.1], [0.15, 0.15, 0.15], STEEL, M.metal), cyl('y', [0, -0.04, 0], 0.09, 0.05, [0.45, 0.3, 0.2])];
  }
}
/** A part as the tags show it: the same solids, but a stage cut short and its carbon lighter, so that both read on a dark plate a few units across. */
export function icon(item: string, n = 0): Prim[] {
  const lift = (p: Prim): Prim => (p.m === M.carbon || (p.col[0] < 0.06 && p.m !== M.glow) ? { ...p, m: M.gloss, col: [0.17, 0.19, 0.23] } : p); if (item !== 'tube' && item !== 'stage') return part(item, n).map(lift);
  const L = n ? 0.8 : 1.9; return [cyl('x', [0, 0.6, 0], 0.6, L, item === 'tube' ? [0.3, 0.33, 0.38] : [0.12, 0.14, 0.18], item === 'tube' ? M.matte : M.gloss), ...(item === 'stage' ? [cyl('x', [-L + 0.12, 0.6, 0], 0.61, 0.12, STEEL, M.gloss), cyl('x', [L - 0.12, 0.6, 0], 0.61, 0.12, STEEL, M.gloss)] : [cyl('x', [L, 0.6, 0], 0.45, 0.01, [0.03, 0.03, 0.03], M.matte)])];
}
/** The four red cradles on the line's rails, which roll out with the rocket. */
export const cradles = (): Prim[] => [-5.4, -2.1, 1.2, 4.5, 6.9].flatMap((x) => [box([x, 0.14, 0], [0.35, 0.09, 0.95], RED, M.gloss), box([x, 0.42, -0.62], [0.07, 0.32, 0.07], RED, M.gloss), box([x, 0.42, 0.62], [0.07, 0.32, 0.07], RED, M.gloss), box([x, 0.46, 0], [0.09, 0.07, 0.6], RED, M.gloss), ...[-0.9, 0.9].flatMap((z) => [-0.25, 0.25].map((k) => cyl('z', [x + k, 0.09, z], 0.08, 0.04, BLACK, M.gloss)))]);
/** One part of the build as it sits on the rocket: `k` which of its kind, of `of`. */
export function fitted(item: string, k: number, of: number): Prim[] {
  switch (item) {
    case 'stage': { const S = k ? S2 : S1, mid = (S[0] + S[1]) / 2, len = (S[1] - S[0]) / 2;
      return k ? [cyl('x', [mid, RY, 0], 0.6, len, BLACK, M.carbon), cyl('x', [S[0] + 0.1, RY, 0], 0.606, 0.09, [0.75, 0.76, 0.77], M.gloss)]
        : [cyl('x', [mid, RY, 0], 0.6, len, BLACK, M.carbon), cyl('x', [S[1] - 0.25, RY, 0], 0.606, 0.22, [0.2, 0.2, 0.21], M.gloss), { ...box([1.2, RY, 0.602], [2.6, 0.24, 0.004], WHITE, M.tex), uv: SIGN.electron }, cyl('x', [S[0] + 0.05, RY, 0], 0.61, 0.05, STEEL)]; }
    case 'nonopus': return [cyl('x', [S1[0] - 0.12, RY, 0], 0.2, 0.12, [0.75, 0.6, 0.35]), cyl('x', [S1[0] - 0.05, RY, 0], 0.46, 0.04, STEEL)];
    case 'engines': return Array.from({ length: 9 }, (_, i) => i).filter((i) => Math.floor((i * of) / 9) === k).flatMap((i) => { const a = (i / 8) * 6.283, r = i === 8 ? 0 : 0.42; return [cyl('x', [S1[0] - 0.55, RY + r * Math.sin(a), r * Math.cos(a)], 0.115, 0.14, [0.42, 0.27, 0.18]), cyl('x', [S1[0] - 0.3, RY + r * Math.sin(a), r * Math.cos(a)], 0.065, 0.14, STEEL)]; });
    default: return [cyl('x', [S2[1] + 0.2, RY, 0], 0.55, 0.18, [0.86, 0.87, 0.87], M.gloss), cyl('x', [S2[1] + 0.4, RY, 0], 0.57, 0.03, GOLD), ball([S2[1] + 0.6, RY, 0.1], [0.16, 0.16, 0.16], STEEL, M.metal)];
  }
}
/** The middle of a part's place on the rocket (x). */
export const seat = (item: string, k: number) => (item === 'stage' ? (k ? 6.6 : -0.4) : item === 'kick' ? 8.1 : -6.4);
