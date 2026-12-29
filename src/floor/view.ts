import type { V } from './set';
/** The one view, in every tier: parallel rays from high up at the front and to the right, as from the hall's mezzanine. Screen units (320 x 180). */
const YAW = 0.2, PITCH = 0.68;
export const K = 6.55, CX = 0.4, CY = 1.55;                                  // units to the metre; what stands in the middle of the picture (along the right and up axes, m)
const cy = Math.cos(YAW), sy = Math.sin(YAW), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
export const RIGHT: V = [cy, 0, -sy], UP: V = [-sy * sp, cp, -cy * sp], AHEAD: V = [-sy * cp, -sp, -cy * cp];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where a point of the hall is on the screen. */
export const at = (x: number, y: number, z: number): [number, number] => [160 + (dot([x, y, z], RIGHT) - CX) * K, 90 - (dot([x, y, z], UP) - CY) * K];
/** How near the camera a point is (bigger is nearer): the order things are drawn in. */
export const near = (x: number, y: number, z: number) => -dot([x, y, z], AHEAD);
/** The ray through a place on the screen: a point well in front of the hall. */
export const ray = (sx: number, sy2: number): V => { const a = (sx - 160) / K + CX, b = (90 - sy2) / K + CY, t = -60; return [RIGHT[0] * a + UP[0] * b + AHEAD[0] * t, RIGHT[1] * a + UP[1] * b + AHEAD[1] * t, RIGHT[2] * a + UP[2] * b + AHEAD[2] * t]; };
