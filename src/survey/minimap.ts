// The rider's map in the corner of the screen in "Go Find the Launch Site" in XG (scenes/Survey.ts draws it, whole, north up, cut
// to the land: landBox): the level's square of land as an image, a pixel to each cell of the land's table, north up. It is coloured from
// what the rules read (model.ts), so what it shows as a wall or a drop is one: the sea by its depth, paler where a bike can wade
// it (DROWN); the dry shore; the pasture, shaded by its slopes under a light from the north-west; the scrub, darkest where it
// stands as a wall (WALL); the wet flats that bog a bike without knobbly tyres; the faces too steep to ride, where a bike going
// at any speed goes over; and the way down west of the site (grade in land.ts). No Phaser here.
import { WALL, type Land } from './land';
import { DROWN } from './model';

const mix = (a: number, b: number, k: number) => a + (b - a) * k, clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The image, RGBA, `L.n` pixels on a side: pixel (i, j) is the table's cell (i, j), x east to the right, z south down. */
export function mapPixels(L: Land): Uint8ClampedArray {
  const N = L.n, T = L.land, s = L.step, px = new Uint8ClampedArray(N * N * 4), h = (i: number, j: number) => T[(clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)) * 4];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, q = k * 4, y = T[q], coast = T[q + 1], grow = Math.max(0, T[q + 2]), wet = T[q + 3];
    const dx = (h(i + 1, j) - h(i - 1, j)) / (2 * s), dz = (h(i, j + 1) - h(i, j - 1)) / (2 * s), grad = Math.hypot(dx, dz);
    let r: number, g: number, b: number;
    if (y < 0) {   // water: deep blue, and paler where it can be waded
      const d = -y, w = clamp(d / DROWN, 0, 1), f = clamp((d - DROWN) / 12, 0, 1);
      r = d <= DROWN ? mix(96, 58, w) : mix(40, 20, f); g = d <= DROWN ? mix(142, 104, w) : mix(76, 46, f); b = d <= DROWN ? mix(148, 124, w) : mix(104, 76, f);
    } else {
      const lit = clamp((dx + dz + 1.2) / (1.2 * Math.sqrt(1 + dx * dx + dz * dz)), 0.45, 1.4), up = clamp(y / 260, 0, 1);
      r = mix(96, 140, up); g = mix(120, 142, up); b = mix(64, 90, up);                                   // the pasture
      if (y < 2.5 && coast < 90) { r = 178; g = 160; b = 120; }                                           // the dry shore: sand and the platform
      if (wet > 0.8 && grad < 0.14 && coast > 40) { r = 86; g = 106; b = 96; }                            // the wet flats (the bog's own test)
      const sc = clamp((grow - 0.4) / (WALL - 0.4), 0, 1); r = mix(r, 64, sc * 0.7); g = mix(g, 90, sc * 0.7); b = mix(b, 52, sc * 0.7);
      if (grow > WALL) { r = 36; g = 60; b = 38; }                                                        // the scrub that stops a bike
      r *= lit; g *= lit; b *= lit;
      if (grad > 1.0) { r = 132; g = 64; b = 44; }                                                         // a face: over it, a bike goes over
      if (L.way[k] < 6) { r = mix(r, 214, 0.45); g = mix(g, 198, 0.45); b = mix(b, 150, 0.45); }          // the way down
    }
    px[q] = r; px[q + 1] = g; px[q + 2] = b; px[q + 3] = 255;
  }
  return px;
}

/** The cells the map shows (first column, first row, and one past the last of each): every cell of dry land, and a margin of
 *  `pad` cells of sea round it, inside the table. */
export function landBox(L: Land, pad: number): [number, number, number, number] {
  const N = L.n, T = L.land; let i0 = N, j0 = N, i1 = 0, j1 = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (T[(j * N + i) * 4] > 0) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
  return i1 < i0 ? [0, 0, N, N] : [Math.max(0, i0 - pad), Math.max(0, j0 - pad), Math.min(N, i1 + 1 + pad), Math.min(N, j1 + 1 + pad)];
}
