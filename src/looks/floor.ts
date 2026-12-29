import type { Look } from '../hifi';
// ------------------------------------------------------------------ FEED THE LINE: the Auckland hall under its own lamps
// The tour shows an even, white LED light with no daylight on the floor (docs/research/factory-floor.md §1.1). The scene
// brings its own lit picture of the hall (src/floor/trace.ts) and its own glows; the look only grades it: clean
// whites, a little cool in the shadows, the lamps and stack lights blooming.
export const floorLook: Look = {
  build() { /* the scene draws its own pictures */ }, layers: [],
  grade: { threshold: 0.93, bloom: 0.28, exposure: 1.0, contrast: 1.07, saturation: 1.05, shadows: [0.93, 0.98, 1.07], highs: [1.03, 1.0, 0.95], vignette: 0.2, grain: 0.02, fringe: 0.002 },
};
