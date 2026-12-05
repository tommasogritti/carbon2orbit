import type { Look } from '../hifi';

// ------------------------------------------------------------------ EYES OVER THE HILL: a scrub fire in hill country, the game's own
// The scenario is invented (see the level's `after`), so the hour and the weather are the game's choice: a dry summer
// afternoon, about four o'clock, the sun high in the north-west, a warm wind from the south-west that turns, and the air
// hazy with the fire's smoke. The look adds no backdrop of its own: the scene draws the hilltop and the camera's picture
// (src/eyes/view2d.ts, at a finer grain in HD). It grades them warm and smoky, lets the burning edge bloom, and bends the
// air over the fire's hottest stretch (the scene says where, `hf.set({ hx, hy, heat })`).
export const eyesLook: Look = {
  build() { /* nothing of its own to draw */ },
  layers: [],
  grade: { threshold: 0.8, bloom: 0.7, exposure: 1.02, contrast: 1.1, saturation: 1.08, shadows: [0.94, 0.95, 1.08], highs: [1.07, 1.0, 0.9], vignette: 0.42, grain: 0.035, fringe: 0.005 },
  step(hf) {
    const s = hf.state;
    hf.heat(s.hx ?? 160, s.hy ?? 90, 26, s.heat ?? 0);
  },
};
