// The grey bar, for the 3D engine (engine.ts): the XG telling of the `grain` level (scenes/Grain.ts, scenes/grain3d.ts).
// A program of its own, not built on SCENE: three small sets, each seen by a camera that never moves.
//
// View 0, the laboratory at Parnell (Metro, 2008: a laboratory adjoining Rocket Lab's quarters): a long room under
// fluorescent tubes, seen from well back through a long lens. Along the back wall a fume hood, a sink, the main bench with
// the mixer, the bell jar and its pump and the casting stand; the safe with the bar in it and the parcel on it; the door
// to the corridor; a yellow cabinet. Over the bench an opening into the quarters next door, with his earlier machines on
// a shelf (first engine, rocket scooter, rocket pack, water rocket, dragster engine), and above it the 5.5 m by 200 mm
// mock-up on brackets. Nobody is modelled: Peter is the scene's own sprite, and the chemists are a door.
//
// View 1, the game's own test cell: the little motor on a rail against a block wall, its case cut away along its length,
// so the grain's core and its burn-back show (the same core shapes as the rules: `coreD` mirrors model.ts `coreSDF`),
// with the plume, its smoke and its light.
//
// View 2, the game's own stand outdoors: the hybrid booster lying on a rail on trestles, seen from its aft quarter, cut
// away along its length: the carbon case, the liquid lying in the tank and falling as it is used, the injector, the fuel
// grain and its ports opening as they burn, the nozzle and the plume with its shock diamonds.
//
// The picture is shifted on the lens (uGrS.xy) so that what matters sits in the part of the screen the HUD leaves clear.
// Units: metres, y up. Depth for the temporal filter rides in alpha, km. No isnan()/isinf(): guard with comparisons.
// Every shape is generic: no real laboratory, product or site is drawn.

export const GRAIN = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV; out vec4 o;
uniform vec2 uRes, uJit; uniform float uTime, uFrame;
uniform vec3 uCam; uniform mat3 uCamM; uniform float uTan;
uniform sampler2D uN2;
uniform vec4 uGrK;   // the view (0 the lab, 1 the cell, 2 the stand); quality 0..1; the burn 0..1.5 (the chamber's pressure over its limit); the bang 1..0 after a case splits or a web burns through
uniform vec4 uGrS;   // the lens shift (x, y, in half-heights of the screen); the thrust 0..1.4; 1 while lit
uniform vec4 uGrA;   // the cell: the core (0 tube, 1 star, 2 slots, 3 rod), its bore's radius, how far its points, slots or rod reach, how many. The stand: ports, a port's radius now, the grain's length, the tank's length
uniform vec4 uGrB;   // the cell: the web burnt, the grain's length, the throat's radius, a slot's half width. The stand: the oxidiser left 0..1, 1 once it has been fired, 0, 1 when the web has burned through
uniform vec4 uGrC;   // the cell: 1 while the warning lamp is on, 1 when the case has split, 0, the grain's outer radius. The stand: the grain's outer radius, the throat's radius, 0, 0. The lab: the mould's fill 0..1, the bubbles 0..1, 1 while pouring, 0

#define PI 3.14159265
float sq(float x){ return x * x; }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float n2(vec2 p){ return textureLod(uN2, p, 0.0).r; }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdRBox(vec3 p, vec3 b, float r){ return sdBox(p, b - r) - r; }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sdCylX(vec3 p, float r, float h){ vec2 d = vec2(length(p.yz) - r, abs(p.x) - h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdCylY(vec3 p, float r, float h){ vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdCylZ(vec3 p, float r, float h){ vec2 d = vec2(length(p.xy) - r, abs(p.z) - h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
float sdSeg2(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
vec2 U(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
bool gNoGlass = false;   // the second march, through the bell jar

// ================================================================ view 0: the laboratory
const float BT = 0.92;   // the bench's top
vec2 labMap(vec3 p){
  vec2 r = vec2(p.y, 1.0);
  r = U(r, vec2(2.9 - p.y, 3.0));
  r = U(r, vec2(p.x + 6.6, 2.0)); r = U(r, vec2(6.1 - p.x, 2.0));
  // the back wall, with the opening into the quarters next door; that room's own back wall
  r = U(r, vec2(max(sdBox(p - vec3(0.0, 1.45, -2.125), vec3(8.0, 1.6, 0.125)), -sdBox(p - vec3(-0.65, 1.9, -2.125), vec3(1.95, 0.5, 0.4))), 2.0));
  r = U(r, vec2(p.z + 3.4, 32.0));
  // the tubes on the ceiling: two rows of three
  { vec3 q = p; q.x = p.x - 3.6 * clamp(round((p.x - 0.4) / 3.6), -1.0, 1.0) - 0.4; q.z = abs(p.z - 2.1) - 1.5; r = U(r, vec2(sdBox(q - vec3(0.0, 2.875, 0.0), vec3(0.62, 0.025, 0.085)), 4.0)); }
  // his earlier machines on the shelf in the quarters
  { float bs = sdBox(p - vec3(-0.65, 1.75, -2.5), vec3(2.0, 0.42, 0.22));
    if (bs < 0.25) {
      float z = -2.48, y = 1.49;
      r = U(r, vec2(sdBox(p - vec3(-0.65, 1.47, -2.5), vec3(1.92, 0.02, 0.2)), 27.0));
      // the first engine: a little chamber and its cone, on a block
      r = U(r, vec2(sdBox(p - vec3(-2.25, y + 0.03, z), vec3(0.13, 0.03, 0.08)), 27.0));
      r = U(r, vec2(sdCylX(p - vec3(-2.28, y + 0.13, z), 0.06, 0.07), 28.0));
      r = U(r, vec2(sdSeg2(vec2(p.x, length(p.yz - vec2(y + 0.13, z))), vec2(-2.21, 0.03), vec2(-2.08, 0.08)) - 0.008, 31.0));
      // the rocket scooter
      r = U(r, vec2(min(sdCylZ(p - vec3(-1.86, y + 0.07, z), 0.07, 0.02), sdCylZ(p - vec3(-1.2, y + 0.07, z), 0.07, 0.02)), 31.0));
      r = U(r, vec2(sdRBox(p - vec3(-1.53, y + 0.11, z), vec3(0.3, 0.016, 0.055), 0.01), 29.0));
      r = U(r, vec2(sdCap(p, vec3(-1.22, y + 0.12, z), vec3(-1.15, y + 0.52, z), 0.012), 28.0));
      r = U(r, vec2(sdCap(p, vec3(-1.15, y + 0.52, z - 0.11), vec3(-1.15, y + 0.52, z + 0.11), 0.012), 31.0));
      r = U(r, vec2(sdCap(p, vec3(-1.76, y + 0.22, z), vec3(-1.42, y + 0.22, z), 0.055), 28.0));
      r = U(r, vec2(sdSeg2(vec2(p.x, length(p.yz - vec2(y + 0.22, z))), vec2(-1.82, 0.02), vec2(-1.9, 0.05)) - 0.006, 31.0));
      // the rocket pack: twin tanks, a frame, a nozzle under each (the egg)
      { vec3 q = p - vec3(-0.75, 0.0, z); q.x = abs(q.x) - 0.1;
        r = U(r, vec2(sdCap(q, vec3(0.0, y + 0.13, 0.0), vec3(0.0, y + 0.42, 0.0), 0.068), 28.0));
        r = U(r, vec2(sdSeg2(vec2(q.y, length(q.xz)), vec2(y + 0.07, 0.022), vec2(y, 0.05)) - 0.006, 31.0)); }
      r = U(r, vec2(sdRBox(p - vec3(-0.75, y + 0.28, z - 0.06), vec3(0.07, 0.12, 0.02), 0.01), 33.0));
      // the water rocket, lying in two cradles
      r = U(r, vec2(sdCap(p, vec3(-0.25, y + 0.1, z), vec3(0.35, y + 0.1, z), 0.045), 35.0));
      r = U(r, vec2(sdCap(p, vec3(0.38, y + 0.1, z), vec3(0.47, y + 0.1, z), 0.022) - 0.012 * (1.0 - smoothstep(0.38, 0.47, p.x)), 30.0));
      r = U(r, vec2(min(sdBox(p - vec3(-0.22, y + 0.1, z), vec3(0.06, 0.1, 0.006)), sdBox(p - vec3(-0.22, y + 0.1, z), vec3(0.06, 0.006, 0.1))), 29.0));
      r = U(r, vec2(min(sdBox(p - vec3(-0.08, y + 0.03, z), vec3(0.02, 0.03, 0.05)), sdBox(p - vec3(0.24, y + 0.03, z), vec3(0.02, 0.03, 0.05))), 27.0));
      // the dragster's engine on its frame
      r = U(r, vec2(sdCylX(p - vec3(0.85, y + 0.2, z), 0.1, 0.13), 28.0));
      r = U(r, vec2(sdSeg2(vec2(p.x, length(p.yz - vec2(y + 0.2, z))), vec2(0.98, 0.05), vec2(1.22, 0.15)) - 0.008, 31.0));
      r = U(r, vec2(min(sdCap(p, vec3(0.74, y, z), vec3(0.8, y + 0.1, z), 0.012), sdCap(p, vec3(0.98, y, z), vec3(0.92, y + 0.1, z), 0.012)), 33.0));
    } else r = U(r, vec2(bs, 27.0)); }
  // the mock-up on its brackets, high on the wall: a plain tube, a grey nose, four fins
  { vec3 c = vec3(0.0, 2.62, -1.86); float rr = length(p.yz - c.yz);
    r = U(r, vec2(sdCylX(p - vec3(-0.75, c.y, c.z), 0.1, 2.4), 30.0));
    r = U(r, vec2(max(rr - 0.1 * (1.0 - (p.x - 1.65) / 0.7), 1.65 - p.x) * 0.95, 31.0));
    r = U(r, vec2(min(sdBox(p - vec3(-3.0, c.y, c.z), vec3(0.14, 0.24, 0.008)), sdBox(p - vec3(-3.0, c.y, c.z), vec3(0.14, 0.008, 0.24))), 31.0));
    vec3 q = p; q.x = p.x - 1.8 * clamp(round((p.x + 0.75) / 1.8), -1.0, 1.0) + 0.75; r = U(r, vec2(sdBox(q - vec3(0.0, 2.49, -1.93), vec3(0.02, 0.035, 0.07)), 33.0)); }
  // the fume hood: a white carcass with blue edges, a working chamber with bottles in it, a duct
  { float bs = sdBox(p - vec3(-5.0, 1.45, -1.6), vec3(0.9, 1.45, 0.42));
    if (bs < 0.25) {
      r = U(r, vec2(max(sdBox(p - vec3(-5.0, 1.15, -1.6), vec3(0.8, 1.15, 0.4)), -sdBox(p - vec3(-5.0, 1.52, -1.4), vec3(0.68, 0.46, 0.5))), 23.0));
      { vec3 q = p - vec3(-5.0, 1.15, -1.6); q.x = abs(q.x) - 0.83; r = U(r, vec2(sdBox(q, vec3(0.03, 1.15, 0.41)), 24.0)); }
      { vec3 q = p; q.x = p.x - 0.22 * clamp(round((p.x + 5.1) / 0.22), -1.0, 1.0) + 5.1; r = U(r, vec2(sdCylY(q - vec3(0.0, 1.16, -1.55), 0.045, 0.09) - 0.008, 26.0)); r = U(r, vec2(sdCylY(q - vec3(0.0, 1.29, -1.55), 0.022, 0.025), 36.0)); }
      r = U(r, vec2(sdBox(p - vec3(-5.3, 2.6, -1.6), vec3(0.25, 0.3, 0.25)), 33.0));
    } else r = U(r, vec2(bs, 23.0)); }
  // the sink bench and the main bench
  r = U(r, vec2(sdBox(p - vec3(-3.55, 0.44, -1.65), vec3(0.5, 0.44, 0.33)), 5.0));
  r = U(r, vec2(sdBox(p - vec3(-3.55, 0.9, -1.63), vec3(0.53, 0.02, 0.36)), 6.0));
  r = U(r, vec2(sdCap(p, vec3(-3.55, 0.92, -1.85), vec3(-3.55, 1.2, -1.85), 0.014), 14.0)); r = U(r, vec2(sdCap(p, vec3(-3.55, 1.2, -1.85), vec3(-3.55, 1.17, -1.68), 0.014), 14.0));
  r = U(r, vec2(sdBox(p - vec3(-0.65, 0.44, -1.65), vec3(1.95, 0.44, 0.33)), 5.0));
  r = U(r, vec2(sdBox(p - vec3(-0.65, 0.9, -1.63), vec3(2.0, 0.02, 0.36)), 6.0));
  { float bs = sdBox(p - vec3(-0.75, 1.27, -1.62), vec3(1.75, 0.37, 0.3));
    if (bs < 0.2) {
      // the mixer: a pale box, a dark panel, a round smoked lid with a handle
      r = U(r, vec2(sdRBox(p - vec3(-2.15, BT + 0.2, -1.65), vec3(0.23, 0.2, 0.2), 0.025), 8.0));
      r = U(r, vec2(sdCylY(p - vec3(-2.07, BT + 0.415, -1.65), 0.13, 0.015), 9.0));
      r = U(r, vec2(sdCap(p, vec3(-2.12, BT + 0.45, -1.65), vec3(-2.02, BT + 0.45, -1.65), 0.012), 9.0));
      // the bell jar on its base plate, the pot of mix inside; the hose and the pump
      r = U(r, vec2(sdCylY(p - vec3(-1.2, BT + 0.012, -1.6), 0.27, 0.012), 11.0));
      { vec3 q = p - vec3(-1.2, BT + 0.11, -1.6); float rr = length(q.xz), lvl = -0.08 + 0.13 * (1.0 - 0.85 * uGrC.x);   // the pot, cut away like the mould: the mix in it, and the bubbles the vacuum draws up through it
        r = U(r, vec2(min(max(max(abs(rr - 0.099) - 0.003, abs(q.y) - 0.086), q.z), sdCylY(q + vec3(0.0, 0.083, 0.0), 0.1, 0.004)), 12.0));
        r = U(r, vec2(max(max(rr - 0.096, max(q.y - lvl, -0.08 - q.y)), q.z), 38.0)); }
      if (!gNoGlass) { float jar = abs(sdCap(p, vec3(-1.2, BT + 0.02, -1.6), vec3(-1.2, BT + 0.33, -1.6), 0.215)) - 0.005; jar = max(jar, BT + 0.024 - p.y); r = U(r, vec2(min(jar, length(p - vec3(-1.2, BT + 0.57, -1.6)) - 0.03), 10.0)); }
      r = U(r, vec2(sdCap(p, vec3(-0.93, BT + 0.02, -1.55), vec3(-0.62, BT + 0.03, -1.55), 0.012), 9.0));
      r = U(r, vec2(sdRBox(p - vec3(-0.5, BT + 0.09, -1.6), vec3(0.13, 0.09, 0.1), 0.02), 13.0));
      r = U(r, vec2(sdCylZ(p - vec3(-0.5, BT + 0.22, -1.6), 0.04, 0.015), 34.0));
      // the casting stand: a base, a rod and a clamp, the mould with the mandrel's rod out of its top
      r = U(r, vec2(sdBox(p - vec3(0.35, BT + 0.012, -1.6), vec3(0.14, 0.012, 0.09)), 9.0));
      r = U(r, vec2(min(sdCap(p, vec3(0.46, BT, -1.63), vec3(0.46, BT + 0.72, -1.63), 0.01), sdCap(p, vec3(0.46, BT + 0.38, -1.63), vec3(0.32, BT + 0.38, -1.6), 0.012)), 14.0));
      { vec3 q = p - vec3(0.3, BT + 0.245, -1.6); float rr = length(q.xz), lvl = -0.214 + 0.42 * uGrC.x;   // the mould, cut away toward the room: a tube on a foot, the mandrel down its middle, the grey mix rising round it
        r = U(r, vec2(min(max(max(abs(rr - 0.045) - 0.003, abs(q.y) - 0.22), q.z), sdCylY(q + vec3(0.0, 0.224, 0.0), 0.056, 0.008)), 15.0));
        r = U(r, vec2(sdCylY(q - vec3(0.0, 0.07, 0.0), 0.011, 0.29), 14.0));
        if (uGrC.x > 0.004) r = U(r, vec2(max(max(rr - 0.042, max(q.y - lvl, -0.216 - q.y)), q.z), 37.0)); }
    } else r = U(r, vec2(bs, 8.0)); }
  // the safe, its door ajar, the bar on its shelf, the parcel on top
  { float bs = sdBox(p - vec3(2.75, 0.6, -1.3), vec3(0.8, 0.62, 0.75));
    if (bs < 0.2) {
      r = U(r, vec2(max(sdRBox(p - vec3(2.55, 0.45, -1.55), vec3(0.36, 0.45, 0.32), 0.015), -sdBox(p - vec3(2.55, 0.45, -1.3), vec3(0.3, 0.39, 0.5))), 16.0));
      r = U(r, vec2(sdBox(p - vec3(2.55, 0.42, -1.5), vec3(0.3, 0.008, 0.24)), 17.0));
      r = U(r, vec2(sdRBox(p - vec3(2.5, 0.458, -1.42), vec3(0.13, 0.018, 0.032), 0.012), 18.0));
      { vec3 q = p - vec3(2.91, 0.45, -1.23); float c = cos(1.25), s = sin(1.25); q.xz = vec2(c * q.x - s * q.z, s * q.x + c * q.z);
        r = U(r, vec2(sdRBox(q - vec3(-0.36, 0.0, 0.03), vec3(0.36, 0.45, 0.03), 0.012), 16.0)); r = U(r, vec2(sdCylZ(q - vec3(-0.5, 0.05, 0.07), 0.035, 0.012), 34.0)); }
      r = U(r, vec2(sdBox(p - vec3(2.45, 0.99, -1.55), vec3(0.17, 0.09, 0.13)), 19.0));
    } else r = U(r, vec2(bs, 16.0)); }
  // the door to the corridor in its frame; a yellow cabinet
  r = U(r, vec2(sdBox(p - vec3(3.95, 1.07, -1.995), vec3(0.52, 1.07, 0.03)), 21.0));
  r = U(r, vec2(sdBox(p - vec3(3.95, 1.02, -1.97), vec3(0.45, 1.02, 0.025)), 20.0));
  r = U(r, vec2(sdCap(p, vec3(4.24, 1.02, -1.93), vec3(4.32, 1.02, -1.93), 0.012), 14.0));
  r = U(r, vec2(sdRBox(p - vec3(5.2, 0.8, -1.68), vec3(0.45, 0.8, 0.3), 0.012), 22.0));
  return r;
}

// ================================================================ view 1: the test cell
const float AX = 0.9;   // the motor's axis over the floor
/** How far a point of the cross-section is from the core's wall: negative inside the core. Mirrors src/grain/model.ts coreSDF. */
float coreD(vec2 q){
  float kind = uGrA.x, rb = uGrA.y, ro = uGrA.z, n = max(uGrA.w, 2.0), hw = uGrB.w, r = length(q);
  if (kind < 0.5) return r - rb;
  if (kind > 2.5) return r < ro ? ro - r : r - rb;
  float s = PI / n, a = atan(q.y, q.x); a = abs(mod(a, 2.0 * s) - s);
  vec2 pp = r * vec2(cos(s - a), sin(s - a)); float dc = r - rb;
  if (kind > 1.5) { float t = clamp(pp.x, 0.0, ro - hw); return min(dc, length(pp - vec2(t, 0.0)) - hw); }
  vec2 v = rb * vec2(cos(s), sin(s)), e = vec2(v.x - ro, v.y), w = vec2(pp.x - ro, pp.y);
  float h = clamp(dot(w, e) / dot(e, e), 0.0, 1.0), d = length(w - e * h);
  return min(dc, e.x * w.y - e.y * w.x > 0.0 ? -d : d);
}
vec2 cellMap(vec3 p){
  float L = uGrB.y, rc = uGrC.w, rt = uGrB.z;
  vec2 r = vec2(p.y, 60.0);
  r = U(r, vec2(p.z + 0.9, 61.0));
  r = U(r, vec2(sdBox(p - vec3(0.45, 0.4, -0.2), vec3(0.95, 0.41, 0.5)), 62.0));
  r = U(r, vec2(sdBox(p - vec3(0.45, 0.82, 0.0), vec3(0.9, 0.012, 0.05)), 63.0));
  r = U(r, vec2(min(sdBox(p - vec3(-0.115, 0.92, 0.0), vec3(0.025, 0.11, 0.09)), sdBox(p - vec3(-0.2, 0.85, 0.0), vec3(0.07, 0.04, 0.012))), 64.0));
  r = U(r, vec2(sdCylX(p - vec3(-0.051, AX, 0.0), 0.02, 0.039), 65.0));
  r = U(r, vec2(min(sdBox(p - vec3(L * 0.28, 0.848, 0.0), vec3(0.012, 0.02, 0.036)), sdBox(p - vec3(L * 0.82, 0.848, 0.0), vec3(0.012, 0.02, 0.036))), 66.0));
  vec3 q = p - vec3(0.0, AX, 0.0); float rr = length(q.yz);
  float bb = sdCylX(q - vec3(L * 0.5 + 0.03, 0.0, 0.0), rc + 0.012, L * 0.5 + 0.05);
  if (bb < 0.04) {
    float tube = max(max(rr - (rc + 0.004), rc - rr), abs(q.x - (L * 0.5 + 0.004)) - (L * 0.5 + 0.016));
    float head = sdCylX(q - vec3(-0.006, 0.0, 0.0), rc + 0.004, 0.006);
    float aft = max(sdCylX(q - vec3(L + 0.01, 0.0, 0.0), rc + 0.004, 0.01), rt - rr);
    float steel = min(min(tube, head), aft);
    if (uGrC.y > 0.5) steel = max(steel, -sdBox(q - vec3(L * 0.5, rc, -0.01), vec3(L * 0.3 * (0.8 + 0.2 * sin(q.x * 90.0)), 0.03, 0.022)));   // the case, split along its top
    float cone = sdSeg2(vec2(q.x, rr), vec2(L + 0.02, rt + 0.003), vec2(L + 0.07, 0.024)) - 0.003;
    float grain = max(max(rr - rc, uGrB.x - coreD(vec2(q.y, q.z))), abs(q.x - L * 0.5) - L * 0.5);
    r = U(r, vec2(max(steel, p.z), 67.0)); r = U(r, vec2(max(cone, p.z), 68.0)); r = U(r, vec2(max(grain, p.z) * 0.8, 69.0));
  } else r = U(r, vec2(bb, 67.0));
  { vec3 d = p - vec3(1.3, 0.9, -0.25); d.x -= d.y * 0.3; r = U(r, vec2(sdBox(d, vec3(0.015, 0.7, 0.55)) * 0.9, 70.0)); }
  r = U(r, vec2(length(p - vec3(-0.19, 1.065, -0.87)) - 0.022, 71.0));
  return r;
}

// ================================================================ view 2: the stand
const float AY = 1.0;   // the booster's axis over the apron
/** How far a point of the fuel grain's cross-section is from the nearest port's wall: negative inside a port. Mirrors model.ts HybridModel.centres. */
float portD(vec2 c){
  float n = uGrA.x, rp = uGrA.y, rg = uGrC.x, r = length(c);
  if (n < 1.5) return r - rp;
  float ring = n > 6.5 ? 6.0 : n, rho = n > 6.5 ? 2.0 * rg / 3.0 : rg / (1.0 + sin(PI / ring));
  float s = 2.0 * PI / ring, a = atan(c.y, c.x) - 0.5 * PI; a = mod(a + 0.5 * s, s) - 0.5 * s;
  float d = length(r * vec2(cos(a), sin(a)) - vec2(rho, 0.0)) - rp;
  return n > 6.5 ? min(d, r - rp) : d;
}
vec2 standMap(vec3 p){
  float Lg = uGrA.z, Lt = uGrA.w, rg = uGrC.x, rt = uGrC.y, frac = uGrB.x;
  float x0 = -0.16, xg = x0 - Lg, xi = xg - 0.03, xt = xi - Lt;
  vec2 r = vec2(p.y, 80.0);
  // the rail the booster lies on, its saddles, three trestles
  r = U(r, vec2(sdBox(p - vec3(-2.3, AY - rg - 0.075, 0.0), vec3(2.7, 0.03, 0.05)), 81.0));
  r = U(r, vec2(min(sdBox(p - vec3(xg + Lg * 0.5, AY - rg - 0.026, 0.0), vec3(0.04, 0.02, 0.06)), sdBox(p - vec3(xi - Lt * 0.6, AY - rg - 0.026, 0.0), vec3(0.04, 0.02, 0.06))), 82.0));
  { vec3 q = p; q.z = abs(q.z); q.x = p.x - 1.9 * clamp(round((p.x + 2.3) / 1.9), -1.0, 1.0) + 2.3;
    r = U(r, vec2(sdCap(q, vec3(0.0, AY - rg - 0.1, 0.03), vec3(0.0, 0.0, 0.42), 0.028), 81.0)); r = U(r, vec2(sdCap(q, vec3(0.0, 0.32, 0.0), vec3(0.0, 0.32, 0.3), 0.02), 81.0)); }
  vec3 q = p - vec3(0.0, AY, 0.0); float rr = length(q.yz);
  float bb = sdCylX(q - vec3((xt - rg) * 0.5, 0.0, 0.0), rg + 0.012, (rg - xt) * 0.5 + 0.01);
  if (bb < 0.04) {
    float shell = max(max(rr - (rg + 0.006), rg - rr), max(q.x - (x0 + 0.04), xt - q.x));
    float dome = max(abs(length(q - vec3(xt, 0.0, 0.0)) - (rg + 0.003)) - 0.003, q.x - xt);
    float carbon = min(shell, dome);
    if (uGrB.w > 0.5) carbon = max(carbon, 0.035 - length(q - vec3(xg + Lg * 0.55, rg, -0.01)));   // the web gone: a hole burnt in the case
    float injp = sdCylX(q - vec3((xi + xg) * 0.5, 0.0, 0.0), rg, 0.015);
    float liq = max(max(rr - (rg - 0.0015), q.y - (2.0 * frac - 1.0) * rg), max(q.x - xi, xt - q.x));
    float fuel = max(max(rr - rg, -portD(vec2(q.z, q.y))), max(q.x - x0, xg - q.x));
    float blk = max(sdCylX(q - vec3(x0 + 0.02, 0.0, 0.0), rg, 0.02), rt - rr);
    float bell = sdSeg2(vec2(q.x, rr), vec2(x0 + 0.04, rt + 0.004), vec2(0.0, rg * 0.95)) - 0.004;
    r = U(r, vec2(max(carbon, p.z), 83.0)); r = U(r, vec2(max(injp, p.z), 84.0)); if (frac > 0.004) r = U(r, vec2(max(liq, p.z), 85.0));
    r = U(r, vec2(max(fuel, p.z) * 0.85, 86.0)); r = U(r, vec2(max(blk, p.z), 87.0)); r = U(r, vec2(max(bell, p.z), 88.0));
  } else r = U(r, vec2(bb, 83.0));
  // sandbags downrange, three courses
  { vec3 c = p - vec3(2.3, 0.0, -2.2);
    for (int j = 0; j < 3; j++) { vec3 s = c - vec3(0.17 * float(j), 0.075 + 0.14 * float(j), 0.0); s.x -= 0.34 * clamp(round(s.x / 0.34), -2.0, 2.0 - float(j)); r = U(r, vec2(sdRBox(s, vec3(0.16, 0.065, 0.11), 0.055), 89.0)); } }
  return r;
}

vec2 map(vec3 p){ return uGrK.x < 0.5 ? labMap(p) : uGrK.x < 1.5 ? cellMap(p) : standMap(p); }
vec3 normalAt(vec3 p, float e){ vec2 k = vec2(1.0, -1.0); return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }
float shadow(vec3 p, vec3 L, float tmax, int n){
  float s = 1.0, t = 0.02, ph = 1e3;
  for (int i = 0; i < 40; i++) { if (i >= n || t > tmax) break; float h = map(p + L * t).x; float y = h * h / (2.0 * ph), d = sqrt(max(h * h - y * y, 0.0));
    s = min(s, 10.0 * d / max(t - y, 1e-3)); ph = h; if (s < 0.02) break; t += clamp(h, 0.02, 0.5); }
  return clamp(s, 0.0, 1.0);
}
float ao(vec3 p, vec3 n, float k){ float a = 0.0, w = 1.0; for (int i = 1; i <= 4; i++) { float h = k * float(i); a += w * max(h - map(p + n * h).x, 0.0); w *= 0.6; } return clamp(1.0 - (0.13 / k) * a, 0.0, 1.0); }
/** The overcast sky over the stand, and the tree line under it. */
vec3 sky(vec3 rd){
  float k = clamp(rd.y * 2.6, 0.0, 1.0); vec3 c = mix(vec3(0.8, 0.84, 0.86), vec3(0.4, 0.55, 0.74), k);
  float cl = smoothstep(0.42, 0.8, n2(rd.xz / max(rd.y + 0.12, 0.05) * 0.035 + 0.2)); c = mix(c, vec3(0.94, 0.95, 0.96), 0.55 * cl);
  float az = atan(rd.x, -rd.z), th = 0.03 + 0.03 * n2(vec2(az * 0.35, 0.3)) + 0.008 * n2(vec2(az * 3.0, 0.7));
  if (rd.y < th) c = mix(vec3(0.17, 0.24, 0.2), vec3(0.26, 0.33, 0.27), n2(vec2(az * 2.0, rd.y * 9.0)));
  return c;
}
/** A ray against a cylinder round an axis along x through (cy, cz): the two distances along the ray, or (1, 0) when it misses. */
vec2 cylX(vec3 ro, vec3 rd, float cy, float cz, float R){
  vec2 o2 = ro.yz - vec2(cy, cz), d2 = rd.yz; float a = dot(d2, d2), b = dot(o2, d2), c = dot(o2, o2) - R * R, h = b * b - a * c;
  if (h < 0.0 || a < 1e-6) return vec2(1.0, 0.0); h = sqrt(h); return vec2((-b - h) / a, (-b + h) / a);
}

void main(){
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y) + uGrS.xy;
  vec3 ro = uCam, rd = normalize(uCamM * vec3(pc * uTan, 1.0));
  int view = int(uGrK.x + 0.5); float Q = uGrK.y;
  float t = 0.0, tmax = view == 0 ? 40.0 : view == 1 ? 9.0 : 90.0; vec2 h = vec2(1.0, 0.0); int N = int(84.0 + 36.0 * Q);
  for (int i = 0; i < 120; i++) { if (i >= N) break; h = map(ro + rd * t); if (h.x < 0.0006 * (1.0 + t * 0.6) || t > tmax) break; t += h.x * 0.9; }
  // the bell jar: note the glass, then march on through it
  vec3 glassC = vec3(0.0); float glassK = 0.0;
  if (view == 0 && h.y > 9.5 && h.y < 10.5 && t < tmax) {
    vec3 pg = ro + rd * t, ng = normalAt(pg, 0.002); float fr = pow(1.0 - abs(dot(ng, -rd)), 3.0);
    vec3 rf = reflect(rd, ng); float tube = smoothstep(0.75, 0.98, rf.y) * smoothstep(0.5, 0.0, abs(fract(rf.x * 1.3 + 0.5) - 0.5) - 0.2);
    glassC = vec3(0.62, 0.74, 0.8) * (0.25 + 0.6 * fr) + vec3(1.6, 1.7, 1.6) * tube * (0.3 + 0.7 * fr); glassK = 0.2 + 0.6 * fr;
    gNoGlass = true; t += 0.012;
    for (int i = 0; i < 60; i++) { h = map(ro + rd * t); if (h.x < 0.0006 * (1.0 + t * 0.6) || t > tmax) break; t += h.x * 0.9; }
  }
  vec3 p = ro + rd * t, col = vec3(0.0); float m = h.y; bool miss = t > tmax;
  vec3 n = miss ? vec3(0.0, 1.0, 0.0) : normalAt(p, 0.0006 + 0.0003 * t);
  vec3 alb = vec3(0.5), E = vec3(0.0); float spec = 0.04, gloss = 16.0, F0 = 0.04;
  float grain = n2(p.xy * 0.9 + p.z * 0.7), fine = n2(p.xy * 6.0 + p.zx * 3.0);
  float burn = uGrK.z, lit = uGrS.w, fl = 0.86 + 0.14 * sin(uTime * 43.0) + 0.08 * sin(uTime * 71.0);
  if (view == 0) {
    if (m < 1.5) { alb = vec3(0.34, 0.37, 0.35) * (0.86 + 0.2 * grain); spec = 0.35; gloss = 26.0; F0 = 0.05; alb *= 1.0 - 0.1 * smoothstep(0.6, 0.85, n2(p.xz * 0.35)); }   // a grey-green vinyl floor, scuffed
    else if (m < 2.5) { alb = vec3(0.74, 0.77, 0.73) * (0.95 + 0.06 * fine); if (p.y < 0.1) alb = vec3(0.4, 0.43, 0.42); }                                               // pale walls, a skirting
    else if (m < 3.5) { alb = vec3(0.6, 0.63, 0.61); vec2 g = abs(fract(p.xz / 0.6) - 0.5); alb *= 1.0 - 0.3 * smoothstep(0.47, 0.5, max(g.x, g.y)); }                   // a suspended ceiling's tiles
    else if (m < 4.5) { alb = vec3(0.0); E = n.y < -0.5 ? vec3(7.0, 7.6, 7.0) : vec3(0.5, 0.52, 0.5); }                                                                  // the tubes
    else if (m < 5.5) { alb = vec3(0.86, 0.88, 0.86); spec = 0.2; gloss = 30.0;                                                                                         // the benches: white doors, pulls, a blue plinth
      if (n.z > 0.6) { float dx = abs(fract((p.x + 2.6) / 0.65 + 0.5) - 0.5) * 0.65; alb *= 1.0 - 0.35 * smoothstep(0.012, 0.004, dx); if (abs(p.y - 0.78) < 0.012 && dx > 0.2) alb = vec3(0.45, 0.48, 0.5); if (p.y < 0.09) alb = vec3(0.16, 0.34, 0.66); } }
    else if (m < 6.5) { alb = vec3(0.9, 0.91, 0.88) * (0.96 + 0.05 * fine); spec = 0.3; gloss = 40.0; }
    else if (m < 8.5) { alb = vec3(0.82, 0.8, 0.74); spec = 0.25; gloss = 30.0;                                                                                         // the mixer: its panel, a small blue screen, a red stop
      if (n.z > 0.6) { vec2 u = vec2(p.x + 2.38, p.y - BT); if (u.x > 0.03 && u.x < 0.2 && u.y > 0.04 && u.y < 0.33) { alb = vec3(0.28, 0.3, 0.32); if (u.x > 0.05 && u.x < 0.18 && u.y > 0.2 && u.y < 0.3) { alb = vec3(0.0); E = vec3(0.12, 0.34, 0.75); } if (length(u - vec2(0.115, 0.1)) < 0.028) alb = vec3(0.75, 0.1, 0.08); } } }
    else if (m < 9.5) { alb = vec3(0.07, 0.075, 0.08); spec = 0.5; gloss = 50.0; }
    else if (m < 11.5) { alb = vec3(0.6, 0.63, 0.66); spec = 0.6; gloss = 50.0; F0 = 0.5; }
    else if (m < 12.5) { alb = vec3(0.6, 0.63, 0.66); spec = 0.6; gloss = 50.0; F0 = 0.5; if (n.z > 0.6) alb = vec3(0.8, 0.82, 0.85); }                                    // the pot
    else if (m < 13.5) { alb = vec3(0.12, 0.3, 0.62); spec = 0.4; gloss = 40.0; }
    else if (m < 14.5) { alb = vec3(0.62, 0.65, 0.68); spec = 0.7; gloss = 60.0; F0 = 0.5; }
    else if (m < 15.5) { alb = vec3(0.86, 0.8, 0.62) * (0.95 + 0.05 * fine); spec = 0.2; if (n.z > 0.6) alb = vec3(0.93, 0.9, 0.78); else if (length(p.xz - vec2(0.3, -1.6)) < 0.044) alb *= 0.6; }                                                                              // the mould: a cardboard-coloured casting tube
    else if (m < 16.5) { alb = vec3(0.3, 0.33, 0.36) * (0.9 + 0.12 * grain); spec = 0.4; gloss = 30.0; F0 = 0.2; }
    else if (m < 17.5) { alb = vec3(0.1, 0.11, 0.12); }
    else if (m < 18.5) { alb = vec3(0.56, 0.53, 0.54) * (0.92 + 0.14 * fine); spec = 0.15; }                                                                            // the bar: mouse-grey
    else if (m < 19.5) { alb = vec3(0.66, 0.5, 0.3) * (0.9 + 0.12 * n2(vec2(p.x * 6.0, p.y * 40.0))); if (abs(p.x - 2.45) < 0.025 || (n.y > 0.5 && abs(p.z + 1.55) < 0.025)) alb = vec3(0.8, 0.74, 0.58); }   // the parcel, taped
    else if (m < 20.5) { alb = vec3(0.5, 0.36, 0.2) * (0.85 + 0.2 * n2(vec2(p.x * 9.0, p.y * 0.7))); spec = 0.25; gloss = 30.0;                                         // the door, its narrow window lit from the corridor
      if (abs(p.x - 3.75) < 0.08 && abs(p.y - 1.5) < 0.3) { alb = vec3(0.0); E = vec3(0.75, 0.72, 0.56); } }
    else if (m < 21.5) { alb = vec3(0.62, 0.65, 0.62); }
    else if (m < 22.5) { alb = vec3(0.86, 0.68, 0.1) * (0.94 + 0.08 * fine); spec = 0.35; gloss = 36.0;                                                                 // the cabinet: yellow, a black pull, a blank label
      if (n.z > 0.6) { if (abs(p.x - 5.2) < 0.008) alb *= 0.5; vec2 u = vec2(p.x - 5.2, p.y); if (abs(u.x + 0.2) < 0.09 && abs(u.y - 1.1) < 0.05) alb = vec3(0.05); if (abs(u.x) < 0.3 && abs(u.y - 0.55) < 0.12) alb = vec3(0.88, 0.85, 0.7); } }
    else if (m < 23.5) { alb = vec3(0.85, 0.87, 0.85); spec = 0.25; gloss = 30.0; if (p.z > -1.25 && p.y > 1.06 && p.y < 1.98 && abs(p.x + 5.0) < 0.68) alb = vec3(0.7, 0.66, 0.56); }   // the hood: its chamber's liner
    else if (m < 24.5) { alb = vec3(0.14, 0.32, 0.66); spec = 0.3; gloss = 30.0; }
    else if (m < 26.5) { alb = vec3(0.3, 0.16, 0.06); spec = 0.6; gloss = 60.0; if (abs(p.y - 1.15) < 0.04) alb = vec3(0.85, 0.84, 0.78); }                              // brown bottles, a blank label on each
    else if (m < 27.5) { alb = vec3(0.5, 0.38, 0.22) * (0.85 + 0.2 * n2(vec2(p.x * 1.2, p.z * 14.0))); spec = 0.15; }
    else if (m < 28.5) { alb = vec3(0.68, 0.7, 0.73); spec = 0.7; gloss = 50.0; F0 = 0.5; if (abs(fract(p.y * 7.0) - 0.5) < 0.06 && p.x > -1.0 && p.x < -0.5) alb = vec3(0.75, 0.2, 0.12); }   // his machines: bare metal, a red band on the pack's tanks
    else if (m < 29.5) { alb = vec3(0.75, 0.2, 0.12); spec = 0.3; gloss = 30.0; }
    else if (m < 30.5) { alb = vec3(0.9, 0.91, 0.92); spec = 0.3; gloss = 40.0; if (abs(p.x + 2.2) < 0.03) alb = vec3(0.14, 0.15, 0.17); }                                // the mock-up: plain white, one dark band, no marking
    else if (m < 31.5) { alb = vec3(0.16, 0.17, 0.2); spec = 0.4; gloss = 40.0; }
    else if (m < 32.5) { alb = vec3(0.2, 0.2, 0.24) * (0.9 + 0.1 * step(0.5, fract(p.x / 0.5))); }
    else if (m < 33.5) { alb = vec3(0.36, 0.39, 0.42); spec = 0.2; }
    else if (m < 34.5) { alb = vec3(0.85, 0.86, 0.84); spec = 0.5; gloss = 50.0; }
    else if (m < 35.5) { alb = vec3(0.45, 0.68, 0.8); spec = 0.8; gloss = 70.0; F0 = 0.1; E = vec3(0.02, 0.05, 0.07); }                                                  // the water rocket: clear blue
    else if (m < 36.5) { alb = fract(p.x * 4.55) < 0.33 ? vec3(0.14, 0.32, 0.66) : fract(p.x * 4.55) < 0.66 ? vec3(0.7, 0.14, 0.14) : vec3(0.8, 0.66, 0.1); }                         // the bottles' caps
    else if (m > 37.5) { alb = vec3(0.34, 0.32, 0.33) * (0.9 + 0.16 * fine); spec = 0.35; gloss = 30.0;                                                                  // the mix in the pot: bubbles rising through it while there is gas left in it
      vec2 c = vec2(p.x * 170.0, p.y * 170.0 - uTime * 2.6 - 3.0 * hash12(vec2(floor(p.x * 170.0), 1.0))), f = fract(c) - 0.5; float h1 = hash12(floor(c));
      float b = step(1.0 - 0.5 * uGrC.y, h1) * smoothstep(0.2 + 0.25 * fract(h1 * 7.0), 0.1, length(f)); alb = mix(alb, vec3(0.9, 0.91, 0.94), 0.9 * b * (n.z > 0.6 ? 1.0 : 0.5)); }
    else { alb = vec3(0.34, 0.32, 0.33) * (0.9 + 0.16 * fine); spec = 0.35; gloss = 30.0;                                                                                // the mix in the mould: grey, wet; the voids cast into it show where it is cut
      vec2 c = p.xy * 260.0, f = fract(c) - 0.5; float v = step(1.0 - 0.3 * uGrC.w, hash12(floor(c))) * smoothstep(0.45, 0.25, length(f)); if (n.z > 0.6) alb = mix(alb, vec3(0.9, 0.9, 0.92), v); }
  } else if (view == 1) {
    float L = uGrB.y, rc = uGrC.w; vec3 q = p - vec3(0.0, AX, 0.0); float rr = length(q.yz);
    if (m < 60.5) { alb = vec3(0.26, 0.26, 0.25) * (0.8 + 0.3 * grain); }
    else if (m < 61.5) {                                                                                                                                                // the block wall: courses of blocks, their joints, soot downrange
      vec2 b = vec2(p.x / 0.39 + 0.5 * floor(p.y / 0.19), p.y / 0.19), f = abs(fract(b) - 0.5); float joint = smoothstep(0.012, 0.004, min((0.5 - f.x) * 0.39, (0.5 - f.y) * 0.19));
      alb = vec3(0.33, 0.34, 0.35) * (0.85 + 0.25 * hash12(floor(b)) * 0.5 + 0.12 * fine) * (1.0 - 0.45 * joint); alb *= 1.0 - 0.6 * smoothstep(0.5, 1.6, p.x) * (0.6 + 0.4 * grain); }
    else if (m < 62.5) { alb = vec3(0.42, 0.42, 0.4) * (0.8 + 0.3 * grain) * (1.0 - 0.25 * smoothstep(0.6, 0.85, n2(p.xz * 1.5))); spec = 0.05; }
    else if (m < 63.5) { alb = vec3(0.5, 0.53, 0.56); spec = 0.6; gloss = 40.0; F0 = 0.5; }
    else if (m < 64.5) { alb = vec3(0.3, 0.33, 0.37) * (0.9 + 0.15 * fine); spec = 0.4; gloss = 30.0; F0 = 0.3; }
    else if (m < 65.5) { alb = vec3(0.75, 0.77, 0.8); spec = 0.8; gloss = 70.0; F0 = 0.6; }
    else if (m < 66.5) { alb = vec3(0.14, 0.32, 0.66); spec = 0.3; gloss = 30.0; }
    else if (m < 67.5) { alb = vec3(0.56, 0.6, 0.64) * (0.9 + 0.12 * n2(vec2(p.x * 2.0, atan(q.z, q.y) * 3.0))); spec = 0.7; gloss = 50.0; F0 = 0.55;                   // the case: steel; where it is cut, bright; inside, a tan liner
      if (abs(p.z) < 0.0015) { alb = vec3(0.7, 0.73, 0.76); if (rr < rc + 0.0012 && q.x > 0.0 && q.x < L) alb = vec3(0.7, 0.6, 0.4); }
      if (uGrC.y > 0.5) alb *= 0.35 + 0.4 * grain; }
    else if (m < 68.5) { alb = vec3(0.09, 0.09, 0.1); spec = 0.3; gloss = 20.0; if (lit > 0.5) E = vec3(1.6, 0.5, 0.1) * burn * smoothstep(0.0, 0.03, L + 0.07 - q.x) * 0.5; }   // the graphite cone, glowing dully
    else {                                                                                                                                                              // the grain: mouse-grey, glinting; its burning surface
      float sp = step(0.93, hash12(floor(p.xy * 2600.0) + floor(p.z * 2600.0))); alb = vec3(0.5, 0.47, 0.48) * (0.9 + 0.14 * fine) + 0.3 * sp; spec = 0.15 + 0.6 * sp; gloss = 40.0;
      float d = coreD(vec2(q.y, q.z)) - uGrB.x;
      if (lit > 0.5) { float front = smoothstep(0.004, 0.0, d), cut = step(abs(p.z), 0.0015), st = n2(vec2(p.x * 5.0 - uTime * 6.0, atan(q.z, q.y) * 0.8 + p.y * 9.0));
        E = (cut > 0.5 ? mix(vec3(1.6, 0.5, 0.08), vec3(5.0, 3.4, 1.6), front * front) * front : vec3(1.7, 0.72, 0.16) * (0.45 + 1.1 * st) * mix(0.55, 1.0, smoothstep(0.0, 0.05, q.x))) * (0.7 + 0.5 * burn) * fl; alb *= 1.0 - 0.6 * front; }
      else if (uGrB.x > 1e-4) alb = mix(alb, vec3(0.1, 0.09, 0.08), smoothstep(0.004, 0.0, d)); }
    if (m > 69.5 && m < 70.5) { alb = vec3(0.36, 0.38, 0.41) * (0.75 + 0.3 * grain) * (1.0 - 0.5 * smoothstep(0.7, 0.3, n2(vec2(p.z * 2.0, p.y * 0.5)))); spec = 0.4; gloss = 20.0; F0 = 0.3; }   // the blast deflector, sooted in streaks
    if (m > 70.5) { alb = vec3(0.2, 0.03, 0.02); E = vec3(6.0, 0.5, 0.25) * step(0.0, sin(uTime * 9.0)) * uGrC.x; }   // the warning lamp: lit from the count to the end
  } else {
    float Lg = uGrA.z, Lt = uGrA.w, rg = uGrC.x, x0 = -0.16, xg = x0 - Lg, xi = xg - 0.03; vec3 q = p - vec3(0.0, AY, 0.0); float rr = length(q.yz);
    if (m < 80.5) {                                                                                                                                                     // the apron: concrete slabs, their joints, stains, scorched downrange; grass beyond
      vec2 g = abs(fract(p.xz / 3.0) - 0.5) * 3.0; alb = vec3(0.4, 0.4, 0.37) * (0.78 + 0.3 * grain + 0.1 * (hash12(floor(p.xz / 3.0)) - 0.5)) * (1.0 - 0.55 * smoothstep(0.035, 0.012, min(1.5 - g.x, 1.5 - g.y)));
      alb *= 1.0 - 0.25 * smoothstep(0.6, 0.85, n2(p.xz * 0.12)); alb *= 1.0 - 0.6 * smoothstep(2.6, 0.6, length(p.xz - vec2(1.8, 0.0)) * (p.x > 0.0 ? 1.0 : 4.0)) * (0.5 + 0.5 * fine);
      float far = length(p.xz - vec2(-2.0, 0.0)); alb = mix(alb, vec3(0.26, 0.31, 0.2) * (0.8 + 0.4 * grain), smoothstep(13.0, 15.0, far)); spec = 0.03; }
    else if (m < 81.5) { alb = vec3(0.12, 0.3, 0.62) * (0.9 + 0.14 * fine); spec = 0.35; gloss = 30.0; }                                                                // the rail and its trestles: blue painted steel
    else if (m < 82.5) { alb = vec3(0.08, 0.085, 0.09); spec = 0.2; }
    else if (m < 83.5) {                                                                                                                                                // the carbon case: black, wound in a helix that catches the sky; where it is cut, its plies
      float a = atan(q.z, q.y), w1 = abs(fract((p.x * 1.0 + a * rg * 2.2) / 0.014) - 0.5), w2 = abs(fract((p.x * 1.0 - a * rg * 2.2) / 0.014) - 0.5);
      float tow = smoothstep(0.1, 0.4, w1) * 0.5 + smoothstep(0.1, 0.4, w2) * 0.5; alb = vec3(mix(0.02, 0.075, tow)); spec = 0.45 + 0.5 * tow; gloss = 60.0; F0 = 0.08;
      if (abs(p.z) < 0.0015) { alb = vec3(0.07) + 0.05 * step(0.5, fract(rr / 0.0015)); spec = 0.2; }
      if (rr < rg - 0.0005 && abs(p.z) > 0.0015) { alb = vec3(0.045, 0.05, 0.06); spec = 0.5; gloss = 30.0; }                                                           // the tank's inside wall
      if (uGrB.w > 0.5) alb = mix(alb, vec3(0.02), smoothstep(0.2, 0.03, length(q - vec3(xg + Lg * 0.55, rg, 0.0)))); }
    else if (m < 84.5) { alb = vec3(0.62, 0.65, 0.68); spec = 0.7; gloss = 50.0; F0 = 0.5; if (abs(p.z) < 0.0015 && abs(fract(q.y / 0.036 + 0.5) - 0.5) < 0.12) alb = vec3(0.05); }   // the injector: a metal plate, drilled
    else if (m < 85.5) { alb = vec3(0.34, 0.6, 0.8); spec = 0.9; gloss = 80.0; F0 = 0.08; E = vec3(0.05, 0.11, 0.16); if (n.y > 0.7) { alb = vec3(0.6, 0.8, 0.92); n = normalize(n + 0.12 * vec3(sin(p.x * 60.0 + uTime * (2.0 + 9.0 * lit)), 0.0, cos(p.z * 80.0 + uTime * 3.0))); } }   // the liquid, lying in the tank
    else if (m < 86.5) {                                                                                                                                                // the fuel grain: pale and waxy; its ports' walls burning
      alb = vec3(0.86, 0.8, 0.62) * (0.94 + 0.08 * fine); spec = 0.25; gloss = 30.0; float d = -portD(vec2(q.z, q.y));
      if (rr > rg - 0.002) alb = vec3(0.5, 0.2, 0.14);
      if (lit > 0.5) { float front = smoothstep(0.012, 0.0, -d), cut = step(abs(p.z), 0.0015), st = n2(vec2(p.x * 2.5 - uTime * 7.0, atan(q.z, q.y) * 0.8 + p.y * 5.0));
        E = (cut > 0.5 ? mix(vec3(1.5, 0.45, 0.07), vec3(4.6, 3.0, 1.3), front * front) * front : vec3(1.6, 0.62, 0.12) * (0.4 + 1.2 * st) * mix(1.25, 0.7, smoothstep(xg, x0, q.x))) * (0.7 + 0.5 * burn) * fl; alb *= 1.0 - 0.5 * front; }
      else if (uGrB.y > 0.5) alb = mix(alb, vec3(0.16, 0.12, 0.09), smoothstep(0.008, 0.0, -d)); }
    else if (m < 87.5) { alb = vec3(0.5, 0.2, 0.14) * (0.9 + 0.15 * fine); spec = 0.1; if (lit > 0.5) E = vec3(1.8, 0.6, 0.12) * burn * smoothstep(rg, uGrC.y, rr); }      // the nozzle's ablative block
    else if (m < 88.5) { alb = vec3(0.09, 0.09, 0.1); spec = 0.3; gloss = 20.0; if (lit > 0.5) E = vec3(1.4, 0.4, 0.08) * burn * 0.5; }
    else { alb = vec3(0.6, 0.52, 0.36) * (0.85 + 0.25 * n2(p.xy * 5.0 + p.z * 3.0)); n = normalize(n + 0.25 * (vec3(n2(p.yz * 14.0), n2(p.xz * 14.0), n2(p.xy * 14.0)) - 0.5)); }   // sandbags
  }
  // ---- light
  vec3 V = -rd; float occ = miss ? 1.0 : ao(p, n, view == 0 ? 0.05 : view == 1 ? 0.012 : 0.03);
  spec *= mix(F0, 1.0, pow(1.0 - max(dot(n, V), 0.0), 5.0));
  if (view == 0) {
    // the tubes: the row over the room, the nearest one casting a soft shadow; the quarters next door, dimmer and warmer
    for (int i = 0; i < 3; i++) { vec3 Lp = vec3(float(i - 1) * 3.6 + 0.4, 2.8, 0.6), Lv = Lp - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0);
      float s = abs(p.x - Lp.x) < 1.8 && m > 4.5 ? shadow(p + n * 0.006, L, sqrt(d2) - 0.3, int(14.0 + 12.0 * Q)) : 1.0;
      col += (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl * 2.0) * vec3(0.95, 1.0, 0.95) * 9.5 * s / (d2 + 2.0); }
    { vec3 Lv = vec3(-0.65, 2.4, -2.75) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0), in2 = smoothstep(-2.1, -2.3, p.z);
      col += in2 * (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl * 2.0) * vec3(1.0, 0.84, 0.62) * 1.5 / (d2 + 0.25); }
    col += alb * mix(vec3(0.12, 0.125, 0.12), vec3(0.26, 0.27, 0.26), 0.5 + 0.5 * n.y) * occ * (p.z < -2.2 ? 0.35 : 1.0) + E;
    if (m < 1.5) { vec3 rf = reflect(rd, n); col += 0.05 * vec3(0.9, 1.0, 0.9) * smoothstep(0.2, 0.6, rf.y) * occ; }   // the floor's sheen
  } else if (view == 1) {
    // one cool lamp overhead; then the motor's own light, from the plume and from inside the case
    { vec3 Lv = vec3(0.5, 2.3, 0.9) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0), s = shadow(p + n * 0.003, L, 2.5, int(14.0 + 12.0 * Q));
      col += (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl * 2.0) * vec3(0.9, 0.95, 1.0) * 4.2 * s / (d2 + 1.0); }
    if (lit > 0.5) { vec3 Lv = vec3(uGrB.y + 0.16, AX, 0.02) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0);
      col += (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl) * vec3(1.0, 0.7, 0.4) * (0.1 + 0.2 * uGrS.z) * fl / (d2 + 0.1); }
    col += vec3(1.0, 0.8, 0.55) * alb * 1.1 * uGrK.w * uGrK.w / (dot(p - vec3(uGrB.y * 0.5, AX + 0.1, 0.1), p - vec3(uGrB.y * 0.5, AX + 0.1, 0.1)) + 0.12);
    col += alb * mix(vec3(0.05, 0.052, 0.055), vec3(0.11, 0.115, 0.12), 0.5 + 0.5 * n.y) * occ + E;
  } else {
    // an overcast sky: soft light from everywhere above, a weak sun through it; then the plume's light
    vec3 sun = normalize(vec3(0.35, 0.8, 0.5)); float dl = max(dot(n, sun), 0.0), s = miss ? 1.0 : shadow(p + n * 0.004, sun, 6.0, int(16.0 + 12.0 * Q));
    col += (alb * dl + spec * pow(max(dot(n, normalize(sun + V)), 0.0), gloss) * dl * 2.0) * vec3(1.05, 0.98, 0.86) * s;
    col += alb * mix(vec3(0.13, 0.13, 0.13), vec3(0.4, 0.44, 0.5), 0.5 + 0.5 * n.y) * occ;
    col += spec * sky(reflect(rd, n)) * 0.6 * occ;
    if (lit > 0.5) { vec3 Lv = vec3(0.3, AY, 0.0) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); col += alb * max(dot(n, L), 0.0) * vec3(1.0, 0.7, 0.4) * (0.5 + 1.2 * uGrS.z) * fl / (d2 + 0.15); }
    { vec3 c = vec3(-0.16 - uGrA.z * 0.45, AY + uGrC.x + 0.15, 0.1); col += vec3(1.0, 0.72, 0.42) * alb * 1.1 * uGrK.w * uGrB.w / (dot(p - c, p - c) + 0.2); }
    col += E;
    if (miss) col = sky(rd); else col = mix(col, vec3(0.7, 0.74, 0.76), 1.0 - exp(-t * 0.012));
  }
  if (view != 2 && miss) col = vec3(0.02);
  col = mix(col, glassC, glassK) + glassC * 0.5;
  // ---- the plume: light added along the ray through it, as far as the first surface; and the solid's white smoke
  if (lit > 0.5 && view > 0) {
    bool cell = view == 1; float thr = uGrS.z, ex = cell ? uGrB.y + 0.07 : 0.0, ay = cell ? AX : AY, re = cell ? 0.024 : uGrC.x * 0.95, Lp = (cell ? 0.62 : 3.2) * sqrt(max(thr, 0.0)) + 0.02, Rm = cell ? re + 0.2 * Lp : re * 1.3 + 0.07 * Lp;
    vec2 tc = cylX(ro, rd, ay, 0.0, Rm);
    if (tc.x < tc.y) {
      float ta = max(tc.x, 0.0), tb = min(tc.y, t), jit = hash12(gl_FragCoord.xy + uFrame * 1.7); int NS = int(14.0 + 14.0 * Q);
      float dt = (tb - ta) / float(NS); vec3 acc = vec3(0.0);
      if (dt > 0.0) for (int i = 0; i < 28; i++) { if (i >= NS) break; vec3 s = ro + rd * (ta + (float(i) + jit) * dt); float x = s.x - ex; if (x < 0.0 || x > Lp * 1.25) continue;
        float u = x / Lp, R = cell ? re * (1.0 - 0.3 * u) + 0.1 * x : re * (1.1 + 0.08 * sin(x * 17.0 + 1.0)) + 0.045 * x, rr = length(s.yz - vec2(ay, 0.0)) / R;
        float wob = n2(vec2(x * 3.0 - uTime * 9.0, atan(s.z, s.y - ay) * 0.4)) - 0.5;
        float body = exp(-rr * rr * 2.2) * smoothstep(1.2, 0.35, u + 0.25 * wob) * (0.75 + 0.5 * wob);
        float core = exp(-rr * rr * 14.0) * smoothstep(0.75, 0.0, u);
        // the hybrid's plume (R4d): long, near a cylinder, yellow within and orange at its edge, with a row of darker cells down its middle
        float slab = smoothstep(1.25, 0.5, rr) * smoothstep(1.1, 0.45, u + 0.2 * wob) * smoothstep(0.0, 0.03, x), dk = smoothstep(0.3, 0.95, 0.5 + 0.5 * cos(x * 17.0 - 0.8)) * exp(-rr * rr * 3.2);
        vec3 c = cell ? mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.9, 0.72), core) * (body * 9.0 + core * 26.0)
                      : mix(vec3(1.0, 0.2, 0.015), vec3(1.0, 0.56, 0.07), smoothstep(1.15, 0.25, rr)) * slab * (1.0 - 0.72 * dk) * (0.8 + 0.4 * wob) * 5.5;
        acc += c * dt; }
      col += acc * fl * (cell ? 4.2 : 13.0);
    }
    if (cell) {   // smoke: it billows up and downrange, lit by the plume
      vec2 ts = cylX(ro, rd, AX + 0.2, 0.0, 0.55);
      if (ts.x < ts.y) { float ta = max(ts.x, 0.0), tb = min(ts.y, t), dt = (tb - ta) / 10.0, a = 0.0, jit = hash12(gl_FragCoord.yx + uFrame * 2.3);
        if (dt > 0.0) for (int i = 0; i < 10; i++) { vec3 s = ro + rd * (ta + (float(i) + jit) * dt); float x = s.x - ex - 0.25; if (x < 0.0) continue;
          float rise = 0.25 * x * x + 0.08 * x, R = 0.06 + 0.3 * x, rr = length(s.yz - vec2(AX + rise, 0.0)) / R;
          a += exp(-rr * rr * 1.6) * smoothstep(0.0, 0.25, x) * (0.5 + 0.9 * n2(vec2(x * 1.5 - uTime * 1.3, s.y * 2.0 + s.z))) * dt * 5.0 * min(1.0, thr * 1.5); }
        a = 1.0 - exp(-a); col = mix(col, vec3(0.62, 0.6, 0.57) * (0.35 + 0.9 * thr), a * 0.8); }
    }
  }
  // the web burned through: flame out of the case's side, while the bang lasts
  if (view == 2 && uGrB.w > 0.5 && uGrK.w > 0.02) { vec3 c = vec3(-0.16 - uGrA.z * 0.45, AY + uGrC.x, 0.0); vec2 tc = cylX(ro.yxz, rd.yxz, c.x, c.z, 0.2);
    if (tc.x < tc.y) { float ta = max(tc.x, 0.0), tb = min(tc.y, t), dt = (tb - ta) / 8.0; vec3 acc = vec3(0.0);
      if (dt > 0.0) for (int i = 0; i < 8; i++) { vec3 s = ro + rd * (ta + (float(i) + 0.5) * dt); float y = s.y - c.y; if (y < 0.0 || y > 0.9) continue; float R = 0.03 + 0.14 * y, rr = length(s.xz - c.xz - vec2(0.2 * y, 0.0)) / R;
        acc += mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.86, 0.6), exp(-rr * rr * 6.0) * smoothstep(0.5, 0.0, y)) * exp(-rr * rr * 2.0) * smoothstep(0.9, 0.0, y) * (0.7 + 0.6 * n2(vec2(y * 3.0 - uTime * 8.0, s.x * 4.0))) * dt; }
      col += acc * 70.0 * min(1.0, uGrK.w * 1.6) * fl; } }
  float depth = min(t, 60.0) * 0.001;
  o = vec4(min(col, vec3(500.0)), depth);
}`;
