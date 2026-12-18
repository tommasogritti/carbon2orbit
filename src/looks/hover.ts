import type { Look } from '../hifi';

// ------------------------------------------------------------------ A DIFFERENT KIND OF FLIGHT: a California field in summer, from the video of the flight
// The scene draws the land from above (src/hover/view2d.ts, finer in HD) under the model’s one sun, late in the afternoon and low in
// the west. The look adds nothing of its own: it grades the picture warm and clear, like a dry summer day, lifts the
// gold of the grass, lets the white of the aircraft and the flags bloom a little, and keeps a soft vignette.
export const hoverLook: Look = {
  build() { /* nothing of its own to draw */ },
  layers: [],
  grade: { threshold: 0.86, bloom: 0.45, exposure: 1.04, contrast: 1.08, saturation: 1.12, shadows: [0.92, 0.96, 1.08], highs: [1.06, 1.02, 0.92], vignette: 0.36, grain: 0.025, fringe: 0.003 },
};
