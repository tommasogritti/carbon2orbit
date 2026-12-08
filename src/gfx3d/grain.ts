// The grey bar, for the 3D engine (engine.ts): the XG telling of the `grain` level (scenes/Grain.ts, scenes/grain3d.ts).
// A program of its own, not built on SCENE: three sets and three small ones, seen by eight cameras.
//
// Set 0, the laboratory at Parnell (Metro, 2008: a laboratory adjoining Rocket Lab's quarters): a long room under
// fluorescent tubes. Along the back wall a fume hood, a sink, the main bench with the mixer, a balance, a box of gloves,
// spare mould parts, the pump and the bell jar; in front of the bench a steel trolley with the casting stand and the
// mould on it; the safe, its upper door open and the bar on two blocks inside, its lower door shut (a dial, a handle), a
// plain box on top; a wall calendar over it; the door to the corridor; a yellow cabinet. Over the bench an opening into
// the quarters next door, with his earlier machines on a shelf (first engine, rocket scooter, rocket pack, water rocket,
// dragster engine), and above it the 5.5 m by 200 mm mock-up on brackets. Nobody is modelled whole: Peter is the scene's
// own sprite, the chemists are a door; while he casts, a gloved hand and forearm hold the pot over the mould. Three
// cameras: the room, the trolley close up (the cast and the cure: the stream is as thick as the pour is fast, and the
// calendar's days are crossed off), and the safe close up (the turn).
//
// Set 1, the game's own test cell: the little motor on a rail against a block wall, its case cut away along its length,
// so the grain's core and its burn-back show (the same core shapes as the rules: `coreD` mirrors model.ts `coreSDF`),
// with its white-hot plume and the thick white smoke that hangs after burnout; or its case split, the two halves and
// seven burning pieces thrown, the cell filling with smoke.
//
// Two more small sets stand in for the lab in the turn: forty bars on a pallet (the 197 kg), and a folder on the bench
// (the patent's caption), each with its own camera.
//
// Set 2, the game's own stand, in a quarry (NZ Herald, 8 October 2009: until mid-2009 the team tested at a quarry in
// Manukau): a floor of wet mud with tyre ruts and standing water; twenty metres back a rock face in two benches (beds
// of uneven thickness, near-vertical joints, ochre and grey staining), scree at its foot, and its broken rim against an
// overcast sky. The camera is low, so the floor is met exactly and not marched to. The hybrid booster lies on a rail on
// trestles, seen nearly side-on, drawn twice as wide as it is and its tank at two fifths of its length. It is cut away along its length (the
// carbon case, the liquid lying in the tank and falling as it is used, the injector, the fuel grain), and across the
// grain's aft end on a plane at 45 degrees, so the whole cross-section faces the camera and every port shows, opening as
// it burns; the nozzle and a clear orange plume with darker cells down it.
//
// The last picture is a variant of set 2 (uGrB.z): the final ground test, seen from the observers' side (NZ Herald: an
// old jet-engine test cell; six layers of glass and two concrete walls 20 cm thick). The booster whole, strapped to its
// rail in a ribbed cell with an exhaust duct downrange; between it and the camera two walls, a window through them and
// six panes: their frames are modelled, their glass is counted along the ray (a tint, the room's sheen, the plume's
// ghosts). Drawn from the Herald's words alone: nobody is in it, and no airline's name or colours.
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
uniform vec4 uGrK;   // the set (0 the lab, 1 the cell, 2 the stand); quality 0..1; the burn 0..1.5 (the chamber's pressure over its limit); the bang 1..0 after a case splits or a web burns through
uniform vec4 uGrS;   // the lens shift (x, y, in half-heights of the screen); the thrust 0..1.4; 1 while lit
uniform vec4 uGrA;   // the cell: the core (0 tube, 1 star, 2 slots, 3 rod), its bore's radius, how far its points, slots or rod reach, how many. The stand: ports, a port's radius now, the grain's length, the tank's length
uniform vec4 uGrB;   // the cell: the web burnt, the grain's length, the throat's radius, a slot's half width. The stand: the oxidiser left 0..1, 1 once it has been fired, 1 in the last picture (the jet-engine cell, through its window), 1 when the web has burned through
uniform vec4 uGrC;   // the cell: 1 while the warning lamp is on, 1 when the case has split, 0, the grain's outer radius. The stand: the grain's outer radius, the throat's radius, the radius of the ring the ports sit on, 0. The lab: the mould's fill 0..1, the bubbles 0..1, 1 while pouring, the voids 0..1
uniform vec4 uGrD;   // the lab: the days crossed off the calendar, 1 while the pot is in his hand, the pour's rate 0..1, 1 in the safe's close-up (2: the stack's set, 3: the folder's). The cell: seconds since the case split (-1: it has not), the smoke 0..1, 1 once the motor has burnt out, seconds since it was lit. The last picture: 0, the puff of smoke 0..1, how far it has rolled 0..1, 0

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
bool gNoGlass = false, gNoG = false; float gSh = 0.02, gWet = 0.0;   // the shadow's least step: finer in the lab's close-ups   // the second march, through the bell jar

// ================================================================ view 0: the laboratory
const float BT = 0.92;   // the bench's top
/** A point in the frame of the safe's door, which stands wide open: x along it from its hinge, z out of its outer face. */
vec3 doorQ(vec3 p){ vec3 q = p - vec3(2.19, 0.42, -1.23); float c = cos(2.0), s = -sin(2.0); q.xz = vec2(c * q.x - s * q.z, s * q.x + c * q.z); return q; }
/** The turn's second picture, a set of its own: forty bars like the one in the safe, laid like bricks on a pallet on the lab's floor, ten courses of four (Metro gives the 197 kg; the stack only stands for it). */
vec2 stackMap(vec3 p){
  vec2 r = vec2(p.y, 1.0); r = U(r, vec2(p.z + 1.3, 2.0));
  { vec3 q = p - vec3(0.02, 0.0, 0.0); float bx = abs(q.x) - 0.85 * clamp(round(abs(q.x) / 0.85), 0.0, 1.0);
    r = U(r, vec2(sdBox(vec3(bx, q.y - 0.066, q.z), vec3(0.05, 0.045, 0.3)), 27.0));
    r = U(r, vec2(min(sdBox(q - vec3(0.0, 0.122, 0.0), vec3(1.02, 0.012, 0.3)), sdBox(vec3(q.x, q.y - 0.011, abs(q.z) - 0.22), vec3(1.02, 0.01, 0.05))), 27.0)); }
  { float y0 = 0.16, dy = 0.052, bb = sdBox(p - vec3(0.02, y0 + 4.5 * dy, 0.0), vec3(1.0, 5.2 * dy, 0.05));
    if (bb < 0.06) { float j0 = clamp(round((p.y - y0) / dy), 0.0, 9.0), d = 1e3;
      for (int k = -1; k <= 1; k++) { float j = clamp(j0 + float(k), 0.0, 9.0), ox = -0.7 + 0.205 * mod(j, 2.0), i = clamp(round((p.x - ox) / 0.41), 0.0, 3.0);
        vec3 q = vec3(p.x - ox - 0.41 * i, p.y - y0 - dy * j, p.z - 0.012 * sin(j * 5.3 + i * 2.1)); d = min(d, sdCap(q, vec3(-0.17, 0.0, 0.0), vec3(0.17, 0.0, 0.0), 0.026)); }
      r = U(r, vec2(d * 0.9, 18.0)); } else r = U(r, vec2(bb, 18.0)); }
  return r;
}
/** A point in the folder's frame: it lies a little askew on the bench. */
vec3 folderQ(vec3 p){ vec3 q = p - vec3(0.0, BT, 0.0); float c = cos(0.09), s = sin(0.09); q.xz = vec2(c * q.x - s * q.z, s * q.x + c * q.z); return q; }
/** The turn's third picture, a set of its own: a folder on the bench, tied with a ribbon, two sheets showing at its edge; a mug and a pen beside it. Nothing is written on any of it, and it is not shown with the rocket that flew. */
vec2 folderMap(vec3 p){
  vec2 r = vec2(p.y - BT, 44.0); r = U(r, vec2(p.z + 0.62, 2.0));
  vec3 q = folderQ(p);
  r = U(r, vec2(sdRBox(q - vec3(0.012, 0.0035, -0.008), vec3(0.168, 0.0025, 0.118), 0.002), 48.0));
  r = U(r, vec2(min(sdRBox(q - vec3(0.0, 0.008, 0.0), vec3(0.17, 0.003, 0.12), 0.002), sdRBox(q - vec3(0.11, 0.008, -0.128), vec3(0.045, 0.003, 0.012), 0.002)), 49.0));
  r = U(r, vec2(min(sdBox(q - vec3(0.0, 0.0125, 0.03), vec3(0.172, 0.0015, 0.006)), sdBox(q - vec3(0.085, 0.0125, 0.0), vec3(0.006, 0.0015, 0.122))), 47.0));
  { vec3 k = q - vec3(0.085, 0.016, 0.03); k.x = abs(k.x); r = U(r, vec2(min(sdCap(k, vec3(0.006, 0.0, 0.0), vec3(0.03, 0.003, -0.012), 0.005), length(k) - 0.006), 47.0)); }
  { vec3 k = p - vec3(-0.3, BT + 0.045, -0.06); float rr = length(k.xz); r = U(r, vec2(max(abs(rr - 0.038) - 0.003, abs(k.y) - 0.045), 46.0)); r = U(r, vec2(sdCylY(k - vec3(0.0, -0.01, 0.0), 0.037, 0.032), 46.0));
    vec3 hq = k - vec3(-0.05, 0.0, 0.0); r = U(r, vec2(max(abs(length(hq.xy) - 0.022) - 0.005, abs(hq.z) - 0.005), 46.0)); }
  r = U(r, vec2(sdCap(p, vec3(0.25, BT + 0.006, 0.07), vec3(0.37, BT + 0.006, -0.02), 0.0055), 45.0));
  return r;
}
const float DOORX = 3.5, CABX = 4.52;   // the door to the corridor and the yellow cabinet, along the back wall
vec2 labMap(vec3 p){
  if (uGrD.w > 1.5) return uGrD.w < 2.5 ? stackMap(p) : folderMap(p);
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
  { float bs = sdBox(p - vec3(-0.6, 1.3, -1.62), vec3(2.0, 0.42, 0.32));
    if (bs < 0.2) {
      // the mixer: a pale box, a dark panel, a round smoked lid with a handle
      r = U(r, vec2(sdRBox(p - vec3(-2.15, BT + 0.2, -1.65), vec3(0.23, 0.2, 0.2), 0.025), 8.0));
      r = U(r, vec2(sdCylY(p - vec3(-2.07, BT + 0.415, -1.65), 0.13, 0.015), 9.0));
      r = U(r, vec2(sdCap(p, vec3(-2.12, BT + 0.45, -1.65), vec3(-2.02, BT + 0.45, -1.65), 0.012), 9.0));
      // the bench's clutter: a balance and its pan, a box of gloves, a spare casting tube and two mandrels lying by it
      r = U(r, vec2(sdRBox(p - vec3(-1.45, BT + 0.035, -1.6), vec3(0.11, 0.035, 0.13), 0.012), 8.0));
      r = U(r, vec2(sdCylY(p - vec3(-1.45, BT + 0.085, -1.62), 0.085, 0.006), 14.0));
      r = U(r, vec2(sdRBox(p - vec3(-0.95, BT + 0.045, -1.66), vec3(0.12, 0.045, 0.065), 0.008), 40.0));
      { vec3 q = p - vec3(-0.3, BT + 0.05, -1.64); r = U(r, vec2(max(abs(length(q.yz) - 0.045) - 0.004, abs(q.x) - 0.2), 15.0)); }
      r = U(r, vec2(min(sdCap(p, vec3(-0.5, BT + 0.012, -1.46), vec3(-0.1, BT + 0.012, -1.42), 0.012), sdCap(p, vec3(-0.25, BT + 0.012, -1.38), vec3(0.15, BT + 0.012, -1.43), 0.012)), 14.0));
      // the pump and its hose; the bell jar on its base plate, and under it, until he takes it up, the pot of mix
      r = U(r, vec2(sdRBox(p - vec3(0.4, BT + 0.09, -1.6), vec3(0.13, 0.09, 0.1), 0.02), 13.0));
      r = U(r, vec2(sdCylZ(p - vec3(0.4, BT + 0.22, -1.6), 0.04, 0.015), 34.0));
      r = U(r, vec2(sdCap(p, vec3(0.53, BT + 0.03, -1.55), vec3(0.8, BT + 0.02, -1.55), 0.012), 9.0));
      r = U(r, vec2(sdCylY(p - vec3(1.02, BT + 0.012, -1.6), 0.25, 0.012), 11.0));
      if (uGrD.y < 0.5) { vec3 q = p - vec3(1.02, BT + 0.1, -1.6); float rr = length(q.xz), lvl = -0.07 + 0.11 * (1.0 - 0.85 * uGrC.x);   // the pot, cut away like the mould: the mix in it, and the bubbles the vacuum draws up through it
        r = U(r, vec2(min(max(max(abs(rr - 0.075) - 0.003, abs(q.y) - 0.076), q.z), sdCylY(q + vec3(0.0, 0.073, 0.0), 0.076, 0.004)), 12.0));
        r = U(r, vec2(max(max(rr - 0.072, max(q.y - lvl, -0.07 - q.y)), q.z), 38.0)); }
      if (!gNoGlass) { float jar = abs(sdCap(p, vec3(1.02, BT + 0.02, -1.6), vec3(1.02, BT + 0.33, -1.6), 0.2)) - 0.005; jar = max(jar, BT + 0.024 - p.y); r = U(r, vec2(min(jar, length(p - vec3(1.02, BT + 0.555, -1.6)) - 0.03), 10.0)); }
    } else r = U(r, vec2(bs, 8.0)); }
  // the casting stand on its steel trolley, in front of the bench: a top on four legs, a base, a rod and a clamp; the mould, cut away toward the room, the mandrel down its middle, the grey mix rising round it
  { vec3 c = p - vec3(1.2, 0.0, -0.7); float bs = sdBox(c - vec3(0.2, 0.85, 0.05), vec3(0.72, 0.9, 0.5));
    if (bs < 0.2) {
      r = U(r, vec2(sdRBox(c - vec3(0.02, 0.79, 0.0), vec3(0.3, 0.012, 0.2), 0.006), 14.0));
      r = U(r, vec2(sdBox(c - vec3(0.02, 0.25, 0.0), vec3(0.28, 0.008, 0.18)), 14.0));
      { vec3 q = c - vec3(0.02, 0.0, 0.0); q.x = abs(q.x) - 0.27; q.z = abs(q.z) - 0.17; r = U(r, vec2(sdCap(q, vec3(0.0, 0.03, 0.0), vec3(0.0, 0.79, 0.0), 0.012), 14.0)); r = U(r, vec2(length(q - vec3(0.0, 0.03, 0.0)) - 0.03, 9.0)); }
      r = U(r, vec2(sdBox(c - vec3(0.06, 0.814, -0.02), vec3(0.17, 0.012, 0.1)), 9.0));
      r = U(r, vec2(min(sdCap(c, vec3(0.19, 0.8, -0.06), vec3(0.19, 1.5, -0.06), 0.01), sdCap(c, vec3(0.19, 1.06, -0.06), vec3(0.07, 1.06, -0.02), 0.012)), 14.0));
      { vec3 q = c - vec3(0.0, 1.03, 0.0); float rr = length(q.xz), lvl = -0.196 + 0.39 * uGrC.x;
        r = U(r, vec2(min(max(max(abs(rr - 0.07) - 0.004, abs(q.y) - 0.2), q.z), sdCylY(q + vec3(0.0, 0.204, 0.0), 0.085, 0.008)), 15.0));
        r = U(r, vec2(sdCylY(q - vec3(0.0, 0.06, 0.0), 0.012, 0.27), 14.0));
        if (uGrC.x > 0.004) r = U(r, vec2(max(max(rr - 0.066, max(q.y - lvl, -0.198 - q.y)), q.z), 37.0)); }
      if (uGrD.y > 0.5) {   // his gloved hand tips the pot about its lip, over the mould: the more it tips, the thicker the stream
        vec3 e1 = vec3(0.945, 0.0, 0.326), e3 = vec3(-0.326, 0.0, 0.945), up = vec3(0.0, 1.0, 0.0), Pl = vec3(0.034, 1.36, 0.012);
        float rate = uGrD.z, th = 0.25 + 1.05 * clamp(rate / 0.7, 0.0, 1.0), R = 0.075, hh = 0.075;
        vec3 a = -sin(th) * e1 + cos(th) * up, b = cos(th) * e1 + sin(th) * up, Cb = Pl + R * b - a * hh, d = c - Cb; float u = dot(d, b), v = dot(d, a), w = dot(d, e3), rr = length(vec2(u, w));
        r = U(r, vec2(min(max(abs(rr - R) - 0.003, abs(v) - hh), max(rr - R, abs(v + hh) - 0.003)), 12.0));
        r = U(r, vec2(max(max(rr - (R - 0.004), abs(v) - (hh - 0.004)), c.y - (Pl.y - 0.003 - 0.05 * (1.0 - clamp(rate * 4.0, 0.0, 1.0)))), 37.0));
        if (rate > 0.02 && uGrC.x < 0.999) r = U(r, vec2(sdCap(c, Pl, vec3(Pl.x, 0.834 + 0.39 * uGrC.x, Pl.z), 0.004 + 0.02 * rate), 37.0));
        { vec3 g = vec3(u - (R + 0.034), (v + 0.01) * 0.62, w * 0.76); r = U(r, vec2((length(g) - 0.036), 41.0)); }                       // the palm
        { float vv = v + 0.05, vq = vv - 0.031 * clamp(round(vv / 0.031), 0.0, 3.0); vec3 g = vec3(u, vq, w);                              // four fingers round its front
          r = U(r, vec2(min(sdCap(g, vec3(0.084, 0.0, 0.022), vec3(0.07, 0.0, 0.052), 0.0125), sdCap(g, vec3(0.07, 0.0, 0.052), vec3(0.016, 0.0, 0.086), 0.0115)), 41.0)); }
        r = U(r, vec2(sdCap(vec3(u, v, w), vec3(0.085, 0.035, -0.02), vec3(0.03, 0.045, -0.08), 0.013), 41.0));                            // the thumb, behind
        vec3 W = Cb + b * (R + 0.07) - a * 0.01, E = Pl + e1 * 0.66 + up * 0.17 + e3 * 0.1, ax = normalize(E - W);
        r = U(r, vec2(sdCap(c, W, W + ax * 0.07, 0.043), 41.0)); r = U(r, vec2(sdCap(c, W + ax * 0.06, E, 0.04), 42.0));
      }
    } else r = U(r, vec2(bs, 14.0)); }
  // the safe: thick steel, one door. It is hinged on the left and stands wide open (its bolts along its edge, the lock's cover plate inside, the dial and a handle on its outer face): on a shelf, on two blocks, the bendy bar. A plain box on top. A wall calendar over it
  { float bs = sdBox(p - vec3(2.5, 0.6, -1.25), vec3(0.78, 0.62, 0.8));
    if (bs < 0.2) {
      r = U(r, vec2(max(sdRBox(p - vec3(2.55, 0.42, -1.55), vec3(0.36, 0.42, 0.32), 0.015), -sdBox(p - vec3(2.55, 0.42, -1.3), vec3(0.285, 0.345, 0.5))), 16.0));
      r = U(r, vec2(sdBox(p - vec3(2.55, 0.397, -1.56), vec3(0.29, 0.008, 0.3)), 16.0));
      { vec3 q = p - vec3(2.55, 0.405, -1.36), k = q; k.x = abs(k.x) - 0.13; r = U(r, vec2(sdBox(k - vec3(0.0, 0.012, 0.0), vec3(0.02, 0.012, 0.04)), 27.0));
        float sag = 0.014 * (1.0 - sq(min(abs(q.x) / 0.13, 1.0))) + 0.006 * sq(max(abs(q.x) - 0.13, 0.0) / 0.05);
        r = U(r, vec2(sdCap(vec3(q.x, q.y + sag, q.z), vec3(-0.18, 0.046, 0.0), vec3(0.18, 0.046, 0.0), 0.021) * 0.8, 18.0)); }
      { vec3 q = doorQ(p);
        r = U(r, vec2(sdRBox(q - vec3(0.3, 0.0, 0.03), vec3(0.3, 0.37, 0.035), 0.012), 16.0)); vec3 k = q - vec3(0.6, 0.0, 0.03); k.y -= 0.22 * clamp(round(k.y / 0.22), -1.0, 1.0); r = U(r, vec2(sdCylX(k, 0.016, 0.022), 34.0));
        r = U(r, vec2(sdRBox(q - vec3(0.3, 0.0, -0.01), vec3(0.2, 0.27, 0.008), 0.004), 33.0));
        r = U(r, vec2(sdCylZ(q - vec3(0.4, 0.1, 0.072), 0.05, 0.016), 34.0));
        r = U(r, vec2(min(sdCylZ(q - vec3(0.4, -0.1, 0.075), 0.022, 0.02), sdCap(q, vec3(0.33, -0.1, 0.1), vec3(0.47, -0.1, 0.1), 0.011)), 14.0)); }
      r = U(r, vec2(sdBox(p - vec3(2.45, 0.93, -1.55), vec3(0.17, 0.09, 0.13)), 19.0));
    } else r = U(r, vec2(bs, 16.0)); }
  r = U(r, vec2(sdBox(p - vec3(2.55, 1.6, -1.992), vec3(0.26, 0.3, 0.008)), 39.0));
  // the door to the corridor in its frame; a yellow cabinet
  r = U(r, vec2(sdBox(p - vec3(DOORX, 1.07, -1.995), vec3(0.52, 1.07, 0.03)), 21.0));
  r = U(r, vec2(sdBox(p - vec3(DOORX, 1.02, -1.97), vec3(0.45, 1.02, 0.025)), 20.0));
  r = U(r, vec2(sdCap(p, vec3(DOORX + 0.29, 1.02, -1.93), vec3(DOORX + 0.37, 1.02, -1.93), 0.012), 14.0));
  r = U(r, vec2(sdRBox(p - vec3(CABX, 0.8, -1.68), vec3(0.45, 0.8, 0.3), 0.012), 22.0));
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
  vec3 q = p - vec3(0.0, AX, 0.0); float rr = length(q.yz), bt = uGrD.x;
  if (bt < 0.0) {
    float bb = sdCylX(q - vec3(L * 0.5 + 0.03, 0.0, 0.0), rc + 0.012, L * 0.5 + 0.05);
    if (bb < 0.04) {
      float tube = max(max(rr - (rc + 0.004), rc - rr), abs(q.x - (L * 0.5 + 0.004)) - (L * 0.5 + 0.016));
      float head = sdCylX(q - vec3(-0.006, 0.0, 0.0), rc + 0.004, 0.006);
      float aft = max(sdCylX(q - vec3(L + 0.01, 0.0, 0.0), rc + 0.004, 0.01), rt - rr);
      float steel = min(min(tube, head), aft);
      float cone = sdSeg2(vec2(q.x, rr), vec2(L + 0.02, rt + 0.003), vec2(L + 0.07, 0.024)) - 0.003;
      float grain = max(max(rr - rc, uGrB.x - coreD(vec2(q.y, q.z))), abs(q.x - L * 0.5) - L * 0.5);
      r = U(r, vec2(max(steel, p.z), 67.0)); r = U(r, vec2(max(cone, p.z), 68.0)); r = U(r, vec2(max(grain, p.z) * 0.8, 69.0));
    } else r = U(r, vec2(bb, 67.0));
  } else {   // the case has split along its length: the head closure and a torn stub stay on the load cell; the two halves are thrown, tumbling, and lie where they land; the nozzle's closure has dropped on the plinth
    r = U(r, vec2(sdCylX(q - vec3(-0.006, 0.0, 0.0), rc + 0.004, 0.006), 67.0));
    r = U(r, vec2(max(abs(rr - (rc + 0.002)) - 0.002, abs(q.x - 0.012) - 0.012 * (1.0 + 0.7 * sin(atan(q.z, q.y) * 5.0))), 67.0));
    for (int j = 0; j < 2; j++) {
      float sg = j == 0 ? 1.0 : -1.0, gy = j == 0 ? 0.845 : 0.03, g = 4.0; vec3 v0 = j == 0 ? vec3(-0.3, 1.1, -0.32) : vec3(0.22, 1.0, 0.9), p0 = vec3(L * 0.5, AX + sg * rc * 0.5, 0.0);
      float tl = (v0.y + sqrt(v0.y * v0.y + 2.0 * g * (p0.y - gy))) / g, u = min(bt, tl), an = (j == 0 ? -5.5 : 3.6) * u + (bt > tl ? (j == 0 ? 0.25 : 0.1) : 0.0);
      vec3 d = p - (p0 + v0 * u - vec3(0.0, 0.5 * g * u * u, 0.0)); float c = cos(an), s = sin(an); d.xy = vec2(c * d.x + s * d.y, -s * d.x + c * d.y);
      float bb = length(d) - (L * 0.5 + rc + 0.02);
      if (bb < 0.03) r = U(r, vec2(max(max(abs(length(d.yz - vec2(-sg * rc * 0.5, 0.0)) - rc) - 0.003, abs(d.x) - L * 0.5), -sg * (d.y + sg * rc * 0.5)) * 0.85, 67.0)); else r = U(r, vec2(bb, 67.0));
    }
    r = U(r, vec2(max(sdCylY(p - vec3(L + 0.14, 0.832, 0.16), rc + 0.004, 0.01), rt - length(p.xz - vec2(L + 0.14, 0.16))), 67.0));
  }
  { vec3 d = p - vec3(1.3, 0.9, -0.25); d.x -= d.y * 0.3; r = U(r, vec2(sdBox(d, vec3(0.015, 0.7, 0.55)) * 0.9, 70.0)); }
  r = U(r, vec2(length(p - vec3(-0.19, 1.065, -0.87)) - 0.022, 71.0));
  return r;
}

/** A point in the frame of one of a split case's halves (0 the one thrown up, 1 the one that drops); mirrors cellMap. */
vec3 halfQ(vec3 p, int j){
  float L = uGrB.y, rc = uGrC.w, bt = uGrD.x, sg = j == 0 ? 1.0 : -1.0, gy = j == 0 ? 0.845 : 0.03, g = 4.0; vec3 v0 = j == 0 ? vec3(-0.3, 1.1, -0.32) : vec3(0.22, 1.0, 0.9), p0 = vec3(L * 0.5, AX + sg * rc * 0.5, 0.0);
  float tl = (v0.y + sqrt(v0.y * v0.y + 2.0 * g * (p0.y - gy))) / g, u = min(bt, tl), an = (j == 0 ? -5.5 : 3.6) * u + (bt > tl ? (j == 0 ? 0.25 : 0.1) : 0.0);
  vec3 d = p - (p0 + v0 * u - vec3(0.0, 0.5 * g * u * u, 0.0)); float c = cos(an), s = sin(an); d.xy = vec2(c * d.x + s * d.y, -s * d.x + c * d.y); return d;
}
// ================================================================ view 2: the stand
const float AY = 1.0;   // the booster's axis over the apron
/** How far a point of the fuel grain's cross-section is from the nearest port's wall: negative inside a port. Mirrors model.ts HybridModel.centres. */
float portD(vec2 c){
  float n = uGrA.x, rp = uGrA.y, rg = uGrC.x, r = length(c);
  if (n < 1.5) return r - rp;
  float ring = n > 6.5 ? 6.0 : n, rho = uGrC.z;
  float s = 2.0 * PI / ring, a = atan(c.y, c.x) - 0.5 * PI; a = mod(a + 0.5 * s, s) - 0.5 * s;
  float d = length(r * vec2(cos(a), sin(a)) - vec2(rho, 0.0)) - rp;
  return n > 6.5 ? min(d, r - rp) : d;
}
const vec4 WIN = vec4(-0.75, 0.98, 2.0, 0.8);   // the last picture's window: its middle (x, y), half its width and half its height
const float RZ1 = -16.5, RZ2 = -27.0;   // the quarry: where the lower face stands, and the upper one, set back on the bench
/** The lower face's top, the bench: its edge broken and ramped. Heights over the floor, metres. */
float benchH(float x){ return 2.5 + 1.2 * (n2(vec2(x * 0.011 + 0.4, 0.37)) - 0.5) + 0.4 * (n2(vec2(x * 0.06, 0.52)) - 0.5); }
/** The upper face's rim against the sky: broken, a notch here and there; and the scrub that grows along it. */
float rimH(float x){ return 4.9 + 1.8 * (n2(vec2(x * 0.022, 0.61)) - 0.5) + 0.6 * (n2(vec2(x * 0.09, 0.23)) - 0.5) - 1.0 * smoothstep(0.58, 0.7, n2(vec2(x * 0.03 + 0.3, 0.9))); }
float scrubH(float x){ return 0.55 * smoothstep(0.42, 0.72, n2(vec2(x * 0.1, 0.77))) + 0.3 * n2(vec2(x * 0.7, 0.2)) * n2(vec2(x * 2.3, 0.6)); }
/** The rock's beds, counted up from the floor: of uneven thickness, dipping a little. */
float bedOf(vec3 p){ float b = (p.y + 0.045 * p.x + 0.4 * n2(vec2(p.x * 0.02, 0.4))) * 1.25; return b + 0.24 * sin(b * 1.9) + 0.09 * sin(b * 4.7 + 1.0); }
/** Its joints, counted along it: near-vertical fractures at uneven spacing, every lift of three beds leaning its own way. */
float jointOf(vec3 p, float lift){ float h = hash12(vec2(lift, 3.7)), x = p.x * 0.5 + (h - 0.5) * 0.16 * p.y + 5.3 * h + 0.5 * n2(vec2(p.x * 0.03, p.y * 0.06 + lift * 0.13)); return x + 0.2 * sin(x * 2.3 + lift) + 0.07 * sin(x * 6.1); }
/** The quarry behind the stand: a lower face, a bench, an upper face set back, both broken into blocks that stand proud of one another; scree at the lower one's foot, in a fan where it has come down. */
vec2 rockM(vec3 p){
  float zb = p.z - RZ1; if (zb > 6.5) return vec2(zb - 5.5, 90.0);   // well in front of it: none of its detail is wanted
  float f1 = max(zb + 0.1 * p.y, p.y - benchH(p.x)), f2 = max(p.z - RZ2 + 0.07 * p.y, p.y - rimH(p.x) - scrubH(p.x)), d = min(f1, f2);
  float fan = 1.5 * exp(-sq((p.x + 5.0) / 2.0)) + 1.0 * exp(-sq((p.x - 5.5) / 1.6)) + 0.3 * n2(vec2(p.x * 0.05, 0.15)), sc = max((zb - 0.45 - 1.3 * fan + 1.3 * p.y) * 0.61, p.y - benchH(p.x) + 0.25);   // it lies against the lower face, and stops short of the bench
  if (min(d, sc) > 1.5) return vec2(min(d, sc) - 0.6, 90.0);
  float lay = floor(bedOf(p)), lift = floor(lay / 3.0), col = floor(jointOf(p, lift));
  d -= 0.2 * hash12(vec2(lay * 0.37 + 1.0, col)) + 0.1 * hash12(vec2(lift, col * 1.7)) + 0.1 * n2(vec2(p.x * 0.3 + p.z * 0.2, p.y * 0.4));
  sc -= 0.22 * n2(p.xz * 0.5 + 0.37) + 0.06 * n2(p.xz * 2.3);
  return vec2(min(d, sc) * 0.55, sc < d ? 89.0 : 90.0);
}
/** The last picture's room: the jet-engine test cell (its floor, its walls, the exhaust duct's mouth downrange) and, between it and the camera, the observers' two concrete walls, the window through them and its six panes' frames, a ledge under it. */
vec2 finalRoom(vec3 p){
  vec2 r = vec2(p.y, 91.0);
  r = U(r, vec2(min(min(p.z + 2.4, 3.4 - p.y), p.x + 4.6), 92.0));
  { float hole = length(p.yz - vec2(AY, 0.0)); r = U(r, vec2(max(1.5 - p.x, 0.5 - hole), 92.0)); r = U(r, vec2(max(abs(hole - 0.54) - 0.045, abs(p.x - 1.47) - 0.035), 93.0)); }
  { vec2 dq = abs(p.xy - WIN.xy) - WIN.zw; float open = length(max(dq, 0.0)) + min(max(dq.x, dq.y), 0.0);
    r = U(r, vec2(max(min(abs(p.z - 1.5) - 0.1, abs(p.z - 2.1) - 0.1), -open), 94.0));
    r = U(r, vec2(max(abs(p.z - 1.8) - 0.2, abs(open - 0.012) - 0.012), 94.0));
    float zr = p.z - (p.z < 1.8 ? 1.5 : 2.1); zr -= 0.065 * clamp(round(zr / 0.065), -1.0, 1.0);
    r = U(r, vec2(max(abs(zr) - 0.012, abs(open + 0.022) - 0.022), 95.0));
    r = U(r, vec2(sdBox(p - vec3(WIN.x, WIN.y - WIN.w - 0.1, 2.33), vec3(WIN.z + 0.6, 0.02, 0.13)), 96.0)); }
  return r;
}
vec2 standMap(vec3 p){
  float Lg = uGrA.z, Lt = uGrA.w, rg = uGrC.x, rt = uGrC.y, frac = uGrB.x; bool fin = uGrB.z > 0.5;
  float x0 = -0.16, xg = x0 - Lg, xi = xg - 0.03, xt = xi - Lt;
  vec2 r = fin ? finalRoom(p) : gNoG ? rockM(p) : U(vec2(p.y, 80.0), rockM(p));
  // the rail the booster lies on, its saddles, its trestles
  r = U(r, vec2(sdBox(p - vec3(fin ? -1.5 : -2.3, AY - rg - 0.075, 0.0), vec3(fin ? 1.7 : 2.7, 0.03, 0.05)), 81.0));
  r = U(r, vec2(min(sdBox(p - vec3(xg + Lg * 0.5, AY - rg - 0.026, 0.0), vec3(0.04, 0.02, 0.06)), sdBox(p - vec3(xi - Lt * 0.6, AY - rg - 0.026, 0.0), vec3(0.04, 0.02, 0.06))), 82.0));
  { vec3 q = p; q.z = abs(q.z); q.x = p.x - 1.9 * clamp(round((p.x + 2.3) / 1.9), fin ? 0.0 : -1.0, 1.0) + 2.3;
    r = U(r, vec2(sdCap(q, vec3(0.0, AY - rg - 0.1, 0.03), vec3(0.0, 0.0, 0.42), 0.028), 81.0)); r = U(r, vec2(sdCap(q, vec3(0.0, 0.32, 0.0), vec3(0.0, 0.32, 0.3), 0.02), 81.0)); }
  vec3 q = p - vec3(0.0, AY, 0.0); float rr = length(q.yz);
  // what is cut away (not in the last picture, where the booster is whole): the near half, and across the grain's aft end a wedge on a plane at 45 degrees to the axis, so its whole cross-section faces the camera
  float xs = x0 - rg, cutA = max(-q.z, q.x - xs), cutB = max((q.x - q.z - xs) * 0.7071, (xs - rg * 1.04) - q.x), cut = fin ? -1.0 : -min(min(cutA, cutB), max(-q.z, x0 - q.x)), cz = fin ? -1.0 : p.z;
  float bb = sdCylX(q - vec3((xt - rg) * 0.5, 0.0, 0.0), rg + 0.02, (rg - xt) * 0.5 + 0.01);
  if (bb < 0.04) {
    float shell = max(max(rr - (rg + 0.006), rg - rr), max(q.x - (x0 + 0.04), xt - q.x));
    float dome = max(abs(length(q - vec3(xt, 0.0, 0.0)) - (rg + 0.003)) - 0.003, q.x - xt);
    float carbon = min(shell, dome);
    if (uGrB.w > 0.5) carbon = max(carbon, 0.035 - length(q - vec3(xg + Lg * 0.55, rg, -0.01)));   // the web gone: a hole burnt in the case
    float blk = max(sdCylX(q - vec3(x0 + 0.02, 0.0, 0.0), rg, 0.02), rt - rr);
    float bell = sdSeg2(vec2(q.x, rr), vec2(x0 + 0.04, rt + 0.004), vec2(0.0, rg * 0.95)) - 0.004;
    r = U(r, vec2(max(carbon, cut), 83.0)); r = U(r, vec2(max(blk, cz), 87.0)); r = U(r, vec2(max(bell, cz), 88.0));
    if (fin) r = U(r, vec2(max(abs(rr - (rg + 0.012)) - 0.005, min(abs(q.x - (xg + Lg * 0.5)), abs(q.x - (xi - Lt * 0.6))) - 0.03), 81.0));   // the straps that hold it down
    else {
      float injp = sdCylX(q - vec3((xi + xg) * 0.5, 0.0, 0.0), rg, 0.015);
      float liq = max(max(rr - (rg - 0.0015), q.y - (2.0 * frac - 1.0) * rg), max(q.x - xi, xt - q.x));
      float fuel = max(max(rr - rg, -portD(vec2(q.z, q.y))), max(q.x - x0, xg - q.x));
      r = U(r, vec2(max(injp, p.z), 84.0)); if (frac > 0.004) r = U(r, vec2(max(liq, p.z), 85.0)); r = U(r, vec2(max(fuel, cut) * 0.8, 86.0)); }
  } else r = U(r, vec2(bb, 83.0));
  return r;
}

vec2 map(vec3 p){ return uGrK.x < 0.5 ? labMap(p) : uGrK.x < 1.5 ? cellMap(p) : standMap(p); }
vec3 normalAt(vec3 p, float e){ vec2 k = vec2(1.0, -1.0); return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }
float shadow(vec3 p, vec3 L, float tmax, int n){
  float s = 1.0, t = 0.02, ph = 1e3;
  for (int i = 0; i < 40; i++) { if (i >= n || t > tmax) break; float h = map(p + L * t).x; float y = h * h / (2.0 * ph), d = sqrt(max(h * h - y * y, 0.0));
    s = min(s, 10.0 * d / max(t - y, 1e-3)); ph = h; if (s < 0.02) break; t += clamp(h, gSh, 0.5); }
  return clamp(s, 0.0, 1.0);
}
float ao(vec3 p, vec3 n, float k){ float a = 0.0, w = 1.0; for (int i = 1; i <= 4; i++) { float h = k * float(i); a += w * max(h - map(p + n * h).x, 0.0); w *= 0.6; } return clamp(1.0 - (0.13 / k) * a, 0.0, 1.0); }
/** The overcast sky over the stand, and the tree line under it. */
vec3 sky(vec3 rd){
  float k = clamp(rd.y * 2.6, 0.0, 1.0); vec3 c = mix(vec3(0.8, 0.83, 0.85), vec3(0.6, 0.65, 0.71), k);   // overcast: grey all the way up, the cloud's lighter and darker bellies
  vec2 cu = rd.xz / max(rd.y + 0.12, 0.05) * 0.035; float cl = n2(cu + 0.2), c2 = n2(cu * 2.7 + 0.6); c *= 0.8 + 0.34 * smoothstep(0.3, 0.75, cl) - 0.12 * smoothstep(0.5, 0.8, c2);
  float az = atan(rd.x, -rd.z), th = 0.03 + 0.03 * n2(vec2(az * 0.35, 0.3)) + 0.008 * n2(vec2(az * 3.0, 0.7));
  if (rd.y < th) c = mix(vec3(0.17, 0.24, 0.2), vec3(0.26, 0.33, 0.27), n2(vec2(az * 2.0, rd.y * 9.0)));
  return c;
}
/** The quarry's rock: grey, block by block; its joints and bedding planes dark; ochre where water has run down it from the beds and the rim, pale where that has dried, dark where it is still wet. */
vec3 rockAlb(vec3 p){
  float bed = bedOf(p), lay = floor(bed), lift = floor(lay / 3.0), jx = jointOf(p, lift), col = floor(jx);
  float tone = hash12(vec2(lay * 0.37 + 1.0, col)), grit = n2(vec2(p.x * 0.7 + p.z * 0.3, p.y * 0.9));
  vec3 a = mix(vec3(0.16, 0.16, 0.165), vec3(0.3, 0.295, 0.28), tone) * (0.78 + 0.44 * grit);
  // the master joints run a lift's height, open and dark; shorter ones break a bed here and there; the bedding planes are thin lines, some of them open
  float jb = p.x * 1.3 + 4.1 * hash12(vec2(lay, 9.1)) + 0.3 * n2(vec2(p.x * 0.08, lay * 0.21));
  float jm = smoothstep(0.43, 0.5, abs(fract(jx) - 0.5)), js = smoothstep(0.455, 0.5, abs(fract(jb) - 0.5)) * step(0.55, hash12(vec2(floor(jb), lay))), bl = smoothstep(0.16, 0.0, fract(bed)) * (0.5 + 0.5 * hash12(vec2(lay, 2.3)));
  a *= 1.0 - 0.8 * max(max(jm, 0.7 * js), bl);
  float top = p.z > RZ2 + 1.5 ? benchH(p.x) : rimH(p.x), och = smoothstep(0.5, 0.7, n2(vec2(p.x * 0.45, p.y * 0.05 + 0.3))) * (0.45 + 0.55 * grit) + 0.8 * smoothstep(1.0, 0.0, top - p.y);
  a = mix(a, vec3(0.4, 0.27, 0.12) * (0.7 + 0.5 * tone), clamp(0.75 * och, 0.0, 0.85));
  a = mix(a, vec3(0.46, 0.46, 0.44), 0.5 * smoothstep(0.58, 0.78, n2(vec2(p.x * 0.3 + 0.5, p.y * 0.04 + 0.7))));
  return a * (1.0 - 0.45 * smoothstep(0.6, 0.78, n2(vec2(p.x * 0.75 + 0.2, p.y * 0.06 + 0.1))));
}
/** How long the hybrid's plume is: about three of the booster's diameters, a little more the harder it burns. */
float plumeL(){ return uGrC.x * 6.0 * (0.72 + 0.34 * uGrS.z); }
/** A ray against a cylinder round an axis along x through (cy, cz): the two distances along the ray, or (1, 0) when it misses. */
vec2 cylX(vec3 ro, vec3 rd, float cy, float cz, float R){
  vec2 o2 = ro.yz - vec2(cy, cz), d2 = rd.yz; float a = dot(d2, d2), b = dot(o2, d2), c = dot(o2, o2) - R * R, h = b * b - a * c;
  if (h < 0.0 || a < 1e-6) return vec2(1.0, 0.0); h = sqrt(h); return vec2((-b - h) / a, (-b + h) / a);
}

void main(){
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y) + uGrS.xy;
  vec3 ro = uCam, rd = normalize(uCamM * vec3(pc * uTan, 1.0));
  int view = int(uGrK.x + 0.5); float Q = uGrK.y; if (view == 0 && uCam.z < 2.0) gSh = 0.005;
  float t = 0.0, tmax = view == 0 ? 40.0 : view == 1 ? 9.0 : 90.0; vec2 h = vec2(1.0, 0.0); int N = int(84.0 + 36.0 * Q);
  // the quarry's floor is flat and the camera is low over it: a ray skimming it would never arrive by marching, so it is met exactly, and only what stands on it is marched to
  float tg = view == 2 && uGrB.z < 0.5 && rd.y < -1e-4 ? -ro.y / rd.y : 1e9, tlim = min(tmax, tg); gNoG = tg < 1e8;
  for (int i = 0; i < 120; i++) { if (i >= N) break; h = map(ro + rd * t); if (h.x < 0.0006 * (1.0 + t * 0.6) || t > tlim) break; t += h.x * 0.9; }
  gNoG = false; if (t > tg) { t = tg; h = vec2(0.0, 80.0); }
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
    else if (m < 15.5) { alb = vec3(0.86, 0.8, 0.62) * (0.95 + 0.05 * fine); spec = 0.2; if (n.z > 0.6) alb = vec3(0.93, 0.9, 0.78); else if (length(p.xz - vec2(1.2, -0.7)) < 0.068) alb *= 0.6; }                                                                              // the mould: a cardboard-coloured casting tube
    else if (m < 16.5) { alb = vec3(0.3, 0.33, 0.36) * (0.9 + 0.12 * grain); spec = 0.4; gloss = 30.0; F0 = 0.2;                                                         // the safe: grey steel; its lower door's seam; its inside dark
      if (p.z < -1.24 && p.y > 0.07 && p.y < 0.77 && abs(p.x - 2.55) < 0.29) alb = vec3(0.11, 0.12, 0.14); }

    else if (m < 17.5) { alb = vec3(0.1, 0.11, 0.12); }
    else if (m < 18.5) { float fk = hash12(floor(p.xy * 700.0) + floor(p.z * 700.0)); alb = vec3(0.4, 0.39, 0.42) * (0.9 + 0.16 * fine) + 0.3 * step(0.92, fk) - 0.1 * step(fk, 0.12); spec = 0.2 + 0.5 * step(0.9, fk); gloss = 30.0; }                                                                            // the bar: mouse-grey
    else if (m < 19.5) { alb = vec3(0.66, 0.5, 0.3) * (0.9 + 0.12 * n2(vec2(p.x * 6.0, p.y * 40.0))); if (abs(p.x - 2.45) < 0.025 || (n.y > 0.5 && abs(p.z + 1.55) < 0.025)) alb = vec3(0.8, 0.74, 0.58); }   // a plain box, taped
    else if (m < 20.5) { alb = vec3(0.5, 0.36, 0.2) * (0.85 + 0.2 * n2(vec2(p.x * 9.0, p.y * 0.7))); spec = 0.25; gloss = 30.0;                                         // the door, its narrow window lit from the corridor
      if (abs(p.x - DOORX + 0.2) < 0.08 && abs(p.y - 1.5) < 0.3) { alb = vec3(0.0); E = vec3(0.75, 0.72, 0.56); } }
    else if (m < 21.5) { alb = vec3(0.62, 0.65, 0.62); }
    else if (m < 22.5) { alb = vec3(0.86, 0.68, 0.1) * (0.94 + 0.08 * fine); spec = 0.35; gloss = 36.0;                                                                 // the cabinet: yellow, a black pull, a blank label
      if (n.z > 0.6) { if (abs(p.x - CABX) < 0.008) alb *= 0.5; vec2 u = vec2(p.x - CABX, p.y); if (abs(u.x + 0.2) < 0.09 && abs(u.y - 1.1) < 0.05) alb = vec3(0.05); if (abs(u.x) < 0.3 && abs(u.y - 0.55) < 0.12) alb = vec3(0.88, 0.85, 0.7); } }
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
    else if (m < 34.5) { alb = vec3(0.85, 0.86, 0.84); spec = 0.5; gloss = 50.0;                                                                                        // pale enamel: the pump's gauge, the door's bolts, the safe's dial with its ticks and its knob
      vec3 dq = doorQ(p); vec2 u = dq.xy - vec2(0.4, 0.1); float rd2 = length(u); if (dq.z > 0.07 && dq.z < 0.1 && rd2 < 0.052) { float a = atan(u.y, u.x); alb = vec3(0.07); if (rd2 > 0.034) alb = mix(alb, vec3(0.9), step(0.72, abs(fract(a * 3.183) - 0.5) * 2.0)); if (rd2 < 0.02) alb = vec3(0.8, 0.82, 0.84); if (u.y > 0.04 && abs(u.x) < 0.005) alb = vec3(0.75, 0.12, 0.1); } }
    else if (m < 35.5) { alb = vec3(0.45, 0.68, 0.8); spec = 0.8; gloss = 70.0; F0 = 0.1; E = vec3(0.02, 0.05, 0.07); }                                                  // the water rocket: clear blue
    else if (m < 36.5) { alb = fract(p.x * 4.55) < 0.33 ? vec3(0.14, 0.32, 0.66) : fract(p.x * 4.55) < 0.66 ? vec3(0.7, 0.14, 0.14) : vec3(0.8, 0.66, 0.1); }                         // the bottles' caps
    else if (m > 48.5) { vec3 fq = folderQ(p); alb = vec3(0.72, 0.58, 0.36) * (0.93 + 0.1 * n2(p.xz * 9.0)); spec = 0.08;                                              // the folder: buff card; a blank, ruled label; a seal with nothing on it
      if (fq.y > 0.009) { if (abs(fq.x + 0.06) < 0.075 && abs(fq.z + 0.055) < 0.032) { alb = vec3(0.92, 0.91, 0.86); if (abs(fract((fq.z + 0.055) / 0.016) - 0.5) < 0.06 && abs(fq.x + 0.06) < 0.062) alb = vec3(0.7, 0.72, 0.74); }
        float sr = length(fq.xz - vec2(-0.09, 0.065)); if (abs(sr - 0.022) < 0.0025 || abs(sr - 0.015) < 0.001) alb = mix(alb, vec3(0.6, 0.16, 0.16), 0.7); } }
    else if (m > 47.5) { alb = vec3(0.93, 0.92, 0.88); spec = 0.05; }                                                                                                    // sheets of paper
    else if (m > 46.5) { alb = vec3(0.6, 0.12, 0.14); spec = 0.35; gloss = 30.0; }                                                                                        // the ribbon
    else if (m > 45.5) { alb = vec3(0.9, 0.9, 0.88); spec = 0.6; gloss = 60.0; F0 = 0.06; if (n.y > 0.7 && length(p.xz - vec2(-0.3, -0.06)) < 0.036 && p.y < BT + 0.08) { alb = vec3(0.09, 0.05, 0.03); spec = 0.8; gloss = 90.0; } }   // a mug, and what is in it
    else if (m > 44.5) { alb = vec3(0.1, 0.2, 0.5); spec = 0.6; gloss = 60.0; }                                                                                           // a pen
    else if (m > 43.5) { alb = vec3(0.46, 0.5, 0.49) * (0.9 + 0.12 * fine) * (0.94 + 0.1 * n2(p.xz * 0.7)); spec = 0.35; gloss = 40.0; F0 = 0.05; }                                                        // the bench's top
    else if (m > 41.5) { alb = vec3(0.84, 0.6, 0.47) * (0.95 + 0.08 * fine); spec = 0.12; }                                                                            // his forearm
    else if (m > 40.5) { alb = vec3(0.26, 0.55, 0.86); spec = 0.5; gloss = 40.0; }                                                                                      // the glove: pale blue (the colour is the game's)
    else if (m > 39.5) { alb = vec3(0.9, 0.91, 0.92); spec = 0.2; if (abs(p.y - (BT + 0.05)) < 0.02) alb = vec3(0.3, 0.56, 0.84); if (n.y > 0.6 && length((p.xz - vec2(-0.95, -1.66)) * vec2(1.0, 2.2)) < 0.07) alb = vec3(0.2, 0.42, 0.7); }   // a box of gloves, unmarked
    else if (m > 38.5) {                                                                                                                                                // the wall calendar: a red strip, two weeks of blank days, crossed off as a grain cures
      vec2 u = vec2((p.x - 2.29) / 0.52, (1.9 - p.y) / 0.6); alb = vec3(0.93, 0.92, 0.88); spec = 0.05;
      if (u.y < 0.15) alb = vec3(0.7, 0.12, 0.14);
      else { vec2 g = vec2((u.x - 0.035) / 0.93 * 7.0, (u.y - 0.2) / 0.77 * 2.0);
        if (g.x > 0.0 && g.x < 7.0 && g.y > 0.0 && g.y < 2.0) { vec2 f = fract(g), ci = floor(g); float edge = max(abs(f.x - 0.5), abs(f.y - 0.5));
          alb = edge > 0.45 ? vec3(0.5, 0.52, 0.51) : ci.x > 4.5 ? vec3(0.86, 0.83, 0.8) : vec3(0.9, 0.91, 0.88);
          if (ci.x + 7.0 * ci.y < uGrD.x - 0.5 && edge < 0.4 && (abs(f.x - f.y) < 0.085 || abs(f.x + f.y - 1.0) < 0.085)) alb = vec3(0.72, 0.1, 0.12); } } }
    else if (m > 37.5) { alb = vec3(0.34, 0.32, 0.33) * (0.9 + 0.16 * fine); spec = 0.35; gloss = 30.0;                                                                  // the mix in the pot: bubbles rising through it while there is gas left in it
      vec2 c = vec2(p.x * 170.0, p.y * 170.0 - uTime * 2.6 - 3.0 * hash12(vec2(floor(p.x * 170.0), 1.0))), f = fract(c) - 0.5; float h1 = hash12(floor(c));
      float b = step(1.0 - 0.5 * uGrC.y, h1) * smoothstep(0.2 + 0.25 * fract(h1 * 7.0), 0.1, length(f)); alb = mix(alb, vec3(0.9, 0.91, 0.94), 0.9 * b * (n.z > 0.6 ? 1.0 : 0.5)); }
    else { alb = vec3(0.34, 0.32, 0.33) * (0.9 + 0.16 * fine); spec = 0.35; gloss = 30.0;                                                                                // the mix in the mould: grey, wet; the voids cast into it show where it is cut
      vec2 c = p.xy * 110.0, f = fract(c) - 0.5; float h1 = hash12(floor(c)), v = step(1.0 - 0.5 * uGrC.w, h1) * smoothstep(0.42, 0.3, length(f)), rim = step(1.0 - 0.5 * uGrC.w, h1) * smoothstep(0.3, 0.2, length(f)); if (n.z > 0.6 && p.y < 1.25) alb = mix(mix(alb, vec3(0.9, 0.9, 0.92), v), vec3(0.05), rim); }
  } else if (view == 1) {
    float L = uGrB.y, rc = uGrC.w; vec3 q = p - vec3(0.0, AX, 0.0); float rr = length(q.yz);
    if (m < 60.5) { alb = vec3(0.26, 0.26, 0.25) * (0.8 + 0.3 * grain); }
    else if (m < 61.5) {                                                                                                                                                // the block wall: courses of blocks, their joints, soot downrange
      vec2 b = vec2(p.x / 0.39 + 0.5 * floor(p.y / 0.19), p.y / 0.19), f = abs(fract(b) - 0.5); float joint = smoothstep(0.012, 0.004, min((0.5 - f.x) * 0.39, (0.5 - f.y) * 0.19));
      alb = vec3(0.25, 0.262, 0.28) * (0.85 + 0.25 * hash12(floor(b)) * 0.5 + 0.12 * fine) * (1.0 - 0.45 * joint); alb *= 1.0 - 0.6 * smoothstep(0.5, 1.6, p.x) * (0.6 + 0.4 * grain);
      if (uGrD.x >= 0.0) alb *= 1.0 - 0.8 * smoothstep(0.75, 0.1, length(p.xy - vec2(L * 0.5, AX + 0.1))) * clamp(uGrD.x * 4.0, 0.0, 1.0) * (0.6 + 0.4 * grain); }   // scorched where the case split
    else if (m < 62.5) { alb = vec3(0.42, 0.42, 0.4) * (0.8 + 0.3 * grain) * (1.0 - 0.25 * smoothstep(0.6, 0.85, n2(p.xz * 1.5))); spec = 0.05; }
    else if (m < 63.5) { alb = vec3(0.5, 0.53, 0.56); spec = 0.6; gloss = 40.0; F0 = 0.5; }
    else if (m < 64.5) { alb = vec3(0.3, 0.33, 0.37) * (0.9 + 0.15 * fine); spec = 0.4; gloss = 30.0; F0 = 0.3; }
    else if (m < 65.5) { alb = vec3(0.75, 0.77, 0.8); spec = 0.8; gloss = 70.0; F0 = 0.6; }
    else if (m < 66.5) { alb = vec3(0.14, 0.32, 0.66); spec = 0.3; gloss = 30.0; }
    else if (m < 67.5) { alb = vec3(0.56, 0.6, 0.64) * (0.9 + 0.12 * n2(vec2(p.x * 2.0, atan(q.z, q.y) * 3.0))); spec = 0.7; gloss = 50.0; F0 = 0.55;                   // the case: steel; where it is cut, bright; inside, a tan liner
      if (abs(p.z) < 0.0015) { alb = vec3(0.7, 0.73, 0.76); if (rr < rc + 0.0012 && q.x > 0.0 && q.x < L) alb = vec3(0.7, 0.6, 0.4); }
      if (uGrC.y > 0.5) { alb = vec3(0.06, 0.06, 0.065) * (0.6 + 0.8 * grain); spec = 0.12;                                                                              // split: blackened; its torn edges still glowing, embers in its trough
        vec3 d0 = halfQ(p, 0), d1 = halfQ(p, 1); float e0 = abs(length(d0.yz - vec2(-rc * 0.5, 0.0)) - rc) + max(abs(d0.x) - L * 0.5, 0.0), e1 = abs(length(d1.yz - vec2(rc * 0.5, 0.0)) - rc) + max(abs(d1.x) - L * 0.5, 0.0);
        if (min(e0, e1) < 0.012) { vec3 d = e0 < e1 ? d0 : d1; float sg = e0 < e1 ? 1.0 : -1.0, hot = clamp(1.25 - uGrD.x / 2.6, 0.3, 1.0);
          E = vec3(3.2, 0.8, 0.12) * hot * (smoothstep(0.006, 0.0015, abs(d.y + sg * rc * 0.5)) + smoothstep(0.012, 0.004, L * 0.5 - abs(d.x))) * (0.6 + 0.6 * n2(d.xz * 30.0));
          if (length(d.yz - vec2(-sg * rc * 0.5, 0.0)) < rc - 0.001) E += vec3(1.6, 0.4, 0.06) * hot * step(0.975, hash12(floor(d.xz * 700.0))) * (0.5 + 0.5 * sin(uTime * 5.0 + d.x * 90.0)); } }
      if (uGrD.z > 0.5 && rr < rc + 0.0012 && q.x > 0.0 && q.x < L) { alb = vec3(0.05, 0.045, 0.04) * (0.7 + 0.6 * fine); spec = 0.05; E = vec3(1.2, 0.3, 0.05) * step(0.985, hash12(floor(p.xy * 900.0))) * (0.5 + 0.5 * sin(uTime * 5.0 + p.x * 90.0)); } }   // burnt out: the liner charred, an ember or two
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
    float Lg = uGrA.z, Lt = uGrA.w, rg = uGrC.x, x0 = -0.16, xg = x0 - Lg, xi = xg - 0.03; vec3 q = p - vec3(0.0, AY, 0.0); float rr = length(q.yz); bool onCut = uGrB.z < 0.5 && (abs(p.z) < 0.0015 || (abs(q.x - q.z - (x0 - rg)) < 0.004 && q.x > x0 - 2.1 * rg));
    if (m < 80.5) {                                                                                                                                                     // the quarry's floor: wet mud, ruts, stones, scorched downrange; standing water in its hollows
      // tyre ruts, in pairs a track's width apart: one pair close behind the stand, two further off that cross the floor at a slant and bend
      float hw = n2(p.xz * vec2(0.05, 0.085) + 0.21), w0 = p.z + 0.2 * p.x + 0.4 * n2(vec2(p.x * 0.07, 0.3)), w1 = p.z + 0.26 * p.x + 0.9 * sin(p.x * 0.09 + 1.0) + 0.3 * n2(vec2(p.x * 0.06, 0.3)), w2 = p.z - 0.15 * p.x + 0.6 * sin(p.x * 0.13) + 0.3 * n2(vec2(p.x * 0.05, 0.6));
      float rd0 = abs(abs(w0 + 3.0) - 0.8), rd1 = abs(abs(w1 + 7.2) - 0.85), rd2 = abs(abs(w2 + 11.5) - 0.85), rdm = min(rd0, min(rd1, rd2));
      float rut = smoothstep(0.22, 0.12, rdm), ridge = smoothstep(0.2, 0.26, rdm) * smoothstep(0.5, 0.3, rdm);
      float pud = length((p.xz - vec2(1.05, -3.3)) / vec2(1.3, 0.5)) - 1.0 + 0.5 * (n2(p.xz * 0.4) - 0.5);   // one pool lies downrange, behind the plume
      float wet = max(smoothstep(0.585, 0.64, hw + 0.03 * n2(p.xz * 0.9)), max(smoothstep(0.08, -0.04, pud), max(smoothstep(0.2, 0.12, rd0), rut * smoothstep(0.22, 0.32, n2(vec2(p.x * 0.19, p.z * 0.05 + 0.7))))));
      alb = mix(vec3(0.045, 0.035, 0.025), vec3(0.115, 0.088, 0.062), n2(p.xz * 0.45)) * (0.72 + 0.4 * grain) * (1.0 - 0.5 * rut) * (1.0 - 0.45 * ridge); alb = mix(alb, vec3(0.27, 0.265, 0.25), 0.8 * step(0.86, n2(p.xz * 2.3)));
      alb *= 1.0 - 0.5 * smoothstep(2.6, 0.6, length(p.xz - vec2(1.8, 0.0)) * (p.x > 0.0 ? 1.0 : 4.0)) * (0.5 + 0.5 * fine);
      spec = 0.16; gloss = 30.0; F0 = 0.05; n = normalize(n + 0.2 * vec3(n2(p.xz * 3.1) - 0.5, 0.0, n2(p.zx * 3.3) - 0.5));
      gWet = wet; if (wet > 0.0) { alb = mix(alb, vec3(0.05, 0.05, 0.045), wet); n = normalize(mix(n, vec3(0.0, 1.0, 0.0) + 0.012 * vec3(sin(p.x * 23.0 + uTime * 1.3), 0.0, cos(p.z * 31.0 - uTime * 1.1)), wet)); } }
    else if (m < 81.5) { alb = vec3(0.12, 0.3, 0.62) * (0.9 + 0.14 * fine); spec = 0.35; gloss = 30.0; }                                                                // the rail and its trestles: blue painted steel
    else if (m < 82.5) { alb = vec3(0.08, 0.085, 0.09); spec = 0.2; }
    else if (m < 83.5) {                                                                                                                                                // the carbon case: black, wound in a helix that catches the sky; where it is cut, its plies
      float a = atan(q.z, q.y), w1 = abs(fract((p.x * 1.0 + a * rg * 2.2) / 0.014) - 0.5), w2 = abs(fract((p.x * 1.0 - a * rg * 2.2) / 0.014) - 0.5);
      float tow = smoothstep(0.1, 0.4, w1) * 0.5 + smoothstep(0.1, 0.4, w2) * 0.5; alb = vec3(mix(0.02, 0.075, tow)); spec = 0.45 + 0.5 * tow; gloss = 60.0; F0 = 0.08;
      if (onCut) { alb = vec3(0.07) + 0.05 * step(0.5, fract(rr / 0.0015)); spec = 0.2; }
      if (rr < rg - 0.0005 && !onCut) { alb = vec3(0.045, 0.05, 0.06); spec = 0.5; gloss = 30.0; }                                                           // the tank's inside wall
      if (uGrB.w > 0.5) alb = mix(alb, vec3(0.02), smoothstep(0.2, 0.03, length(q - vec3(xg + Lg * 0.55, rg, 0.0)))); }
    else if (m < 84.5) { alb = vec3(0.62, 0.65, 0.68); spec = 0.7; gloss = 50.0; F0 = 0.5; if (abs(p.z) < 0.0015 && abs(fract(q.y / 0.036 + 0.5) - 0.5) < 0.12) alb = vec3(0.05); }   // the injector: a metal plate, drilled
    else if (m < 85.5) { alb = vec3(0.34, 0.6, 0.8); spec = 0.9; gloss = 80.0; F0 = 0.08; E = vec3(0.05, 0.11, 0.16); if (n.y > 0.7) { alb = vec3(0.6, 0.8, 0.92); n = normalize(n + 0.12 * vec3(sin(p.x * 60.0 + uTime * 11.0 * lit), 0.0, cos(p.z * 80.0 + uTime * 3.0 * lit))); } }   // the liquid, lying in the tank
    else if (m < 86.5) {                                                                                                                                                // the fuel grain: pale and waxy; its ports' walls burning
      alb = vec3(0.86, 0.8, 0.62) * (0.94 + 0.08 * fine); spec = 0.25; gloss = 30.0; float d = -portD(vec2(q.z, q.y));
      if (rr > rg - 0.002) alb = vec3(0.5, 0.2, 0.14);
      if (abs(q.x - q.z - (x0 - rg)) < 0.004 && lit < 0.5) E = alb * 0.3;   // the face cut across the grain looks away from the sun: lift it, so the ports read
      if (lit > 0.5) { float front = smoothstep(0.012, 0.0, -d), cut = onCut ? 1.0 : 0.0, st = n2(vec2(p.x * 2.5 - uTime * 7.0, atan(q.z, q.y) * 0.8 + p.y * 5.0));
        E = (cut > 0.5 ? mix(vec3(1.5, 0.45, 0.07), vec3(4.6, 3.0, 1.3), front * front) * front : vec3(1.6, 0.62, 0.12) * (0.4 + 1.2 * st) * mix(1.25, 0.7, smoothstep(xg, x0, q.x))) * (0.7 + 0.5 * burn) * fl; alb *= 1.0 - 0.5 * front; }
      else if (uGrB.y > 0.5) alb = mix(alb, vec3(0.16, 0.12, 0.09), smoothstep(0.008, 0.0, -d)); }
    else if (m < 87.5) { alb = vec3(0.5, 0.2, 0.14) * (0.9 + 0.15 * fine); spec = 0.1; if (lit > 0.5) E = vec3(1.8, 0.6, 0.12) * burn * smoothstep(rg, uGrC.y, rr); }      // the nozzle's ablative block
    else if (m < 88.5) { alb = vec3(0.09, 0.09, 0.1); spec = 0.3; gloss = 20.0; if (lit > 0.5) E = vec3(1.4, 0.4, 0.08) * burn * 0.5; }
    else if (m < 89.5) { vec2 su = vec2(p.x, p.y * 1.3 - p.z); float st = n2(su * 1.7 + 0.31), s2 = n2(su * 5.3 + 0.7);   // the scree: broken stone of every size, the rock's own greys and its ochre, dark between the stones
      alb = mix(mix(vec3(0.1, 0.1, 0.105), vec3(0.34, 0.33, 0.31), smoothstep(0.3, 0.7, st)), vec3(0.36, 0.25, 0.12), smoothstep(0.6, 0.75, n2(su * 0.6 + 0.9))) * (0.55 + 0.9 * s2) * (0.6 + 0.4 * smoothstep(0.0, 0.7, p.y)); spec = 0.08; }
    else if (m < 90.5) { alb = rockAlb(p) * (0.72 + 0.28 * smoothstep(0.0, 1.2, p.y)); spec = 0.1; gloss = 14.0; if (n.y > 0.55) alb = mix(alb, vec3(0.2, 0.2, 0.17), 0.6);   // the quarry's face; darker and wet at its foot, rubble on its ledges; soil and scrub along its rim
      float up = p.y - rimH(p.x); if (p.z < RZ2 + 1.5 && up > -0.3) alb = up > 0.0 ? mix(vec3(0.07, 0.11, 0.05), vec3(0.15, 0.2, 0.09), n2(vec2(p.x * 1.7, p.y * 1.3))) : mix(alb, vec3(0.22, 0.15, 0.09), 0.8); }
    else if (m < 91.5) { alb = vec3(0.2, 0.2, 0.2) * (0.75 + 0.35 * grain) * (1.0 - 0.3 * smoothstep(0.6, 0.85, n2(p.xz * 0.6))); spec = 0.12; gloss = 20.0; }                    // the last picture: the cell's floor
    else if (m < 92.5) { float rib = abs(fract((p.x + p.z) / 0.3) - 0.5); alb = vec3(0.2, 0.22, 0.23) * (0.7 + 0.45 * smoothstep(0.08, 0.3, rib)) * (0.9 + 0.15 * grain); alb *= 1.0 - 0.5 * smoothstep(0.9, 1.5, p.x) * (0.6 + 0.4 * grain); }   // its walls: ribbed panels that take the sound; sooted round the duct
    else if (m < 93.5) { alb = vec3(0.45, 0.47, 0.5); spec = 0.6; gloss = 40.0; F0 = 0.5; }                                                                             // the duct's flange
    else if (m < 94.5) { alb = vec3(0.5, 0.5, 0.47) * (0.85 + 0.2 * grain + 0.06 * fine); float seam = min(abs(fract(p.x / 1.2) - 0.5) * 1.2, abs(fract(p.y / 1.2 + 0.3) - 0.5) * 1.2); if (p.z > 2.19) alb *= 1.0 - 0.3 * smoothstep(0.012, 0.004, seam); if (abs(p.z - 1.8) < 0.2) alb *= 0.35; }   // the observers' two walls: cast concrete, its formwork's seams; the gap between them, dark
    else if (m < 95.5) { alb = vec3(0.07, 0.075, 0.08); spec = 0.5; gloss = 40.0; F0 = 0.4; }                                                                           // the panes' frames
    else { alb = vec3(0.5, 0.47, 0.4) * (0.9 + 0.15 * grain); spec = 0.15; }                                                                                             // the ledge
  }
  // ---- light
  vec3 V = -rd; float occ = miss ? 1.0 : ao(p, n, view == 0 ? (m < 3.5 && uGrD.w < 1.5 ? 0.13 : 0.05) : view == 1 ? 0.012 : 0.03);
  spec *= mix(F0, 1.0, pow(1.0 - max(dot(n, V), 0.0), 5.0));
  if (view == 0) {
    // one warm key from the upper left, falling away softly to the right, and casting on everything, the floor and the walls too (two metres of shadow: enough for what stands on them, and short of the ceiling); the tubes over the room only fill; the quarters next door, dimmer and warmer
    { vec3 L = normalize(vec3(-0.55, 0.72, 0.42)); float dl = max(dot(n, L), 0.0), fall = uGrD.w > 1.5 ? 0.8 : 1.0 - 0.55 * smoothstep(-2.5, 6.0, p.x);
      float s = dl > 0.0 ? shadow(p + n * 0.006, L, min(2.0, (2.86 - p.y) / L.y - 0.05), int(14.0 + 12.0 * Q)) : 1.0;
      col += (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl * 2.0) * vec3(1.0, 0.9, 0.74) * 1.5 * fall * s; }
    for (int i = 0; i < 3; i++) { vec3 Lp = vec3(float(i - 1) * 3.6 + 0.4, 2.8, 0.6), Lv = Lp - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0);
      col += (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl * 2.0) * vec3(0.93, 1.0, 0.97) * 3.4 * occ / (d2 + 2.0); }
    { vec3 Lv = vec3(-0.65, 2.4, -2.75) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0), in2 = smoothstep(-2.1, -2.3, p.z);
      col += in2 * (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl * 2.0) * vec3(1.0, 0.84, 0.62) * 1.5 / (d2 + 0.25); }
    col += alb * mix(vec3(0.12, 0.125, 0.12), vec3(0.26, 0.27, 0.26), 0.5 + 0.5 * n.y) * occ * (p.z < -2.2 ? 0.35 : 1.0) + E;
    if (uGrD.w > 0.5) col += alb * vec3(1.0, 0.98, 0.92) * (0.1 + 0.3 * max(dot(n, V), 0.0)) * occ;   // the safe's close-up: a lamp by the camera, so its inside reads
    if (m < 1.5) { vec3 rf = reflect(rd, n); col += 0.05 * vec3(0.9, 1.0, 0.9) * smoothstep(0.2, 0.6, rf.y) * occ; }   // the floor's sheen
  } else if (view == 1) {
    // one cool lamp overhead; then the motor's own light, from the plume and from inside the case
    { vec3 Lv = vec3(0.5, 2.3, 0.9) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0), s = shadow(p + n * 0.003, L, 2.5, int(14.0 + 12.0 * Q));
      col += (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl * 2.0) * vec3(0.9, 0.95, 1.0) * 2.6 * s / (d2 + 1.0); }
    if (lit > 0.5) { vec3 Lv = vec3(uGrB.y + 0.16, AX, 0.02) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0);
      col += (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl) * vec3(1.0, 0.7, 0.4) * (0.34 + 0.8 * uGrS.z) * fl / ((d2 + 0.1) * (1.0 + 3.0 * d2)); }
    col += min(vec3(1.0, 0.76, 0.5) * alb * 0.5 * uGrK.w * uGrK.w / (dot(p - vec3(uGrB.y * 0.5, AX + 0.1, 0.1), p - vec3(uGrB.y * 0.5, AX + 0.1, 0.1)) + 0.12), vec3(0.5, 0.42, 0.32));   // the flash, held down: it must not white the picture out
    col += alb * mix(vec3(0.03, 0.032, 0.036), vec3(0.07, 0.074, 0.08), 0.5 + 0.5 * n.y) * occ + E;
  } else if (uGrB.z > 0.5) {
    // the last picture: two lamps in the cell's roof, dim; the room this side of the glass, dimmer; then the plume's light, on the cell and on the window's reveal
    for (int i = 0; i < 2; i++) { vec3 Lv = vec3(i == 0 ? -2.6 : 0.2, 3.2, -0.5) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0), s = i == 1 && p.z < 1.3 && !miss ? shadow(p + n * 0.004, L, sqrt(d2) - 0.2, int(12.0 + 10.0 * Q)) : 1.0;
      col += (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl * 2.0) * vec3(1.0, 0.95, 0.84) * 3.3 * s * step(p.z, 1.45) / (d2 + 1.5); }
    { vec3 Lv = vec3(-0.75, 2.5, 4.4) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); col += alb * max(dot(n, L), 0.0) * vec3(0.9, 0.95, 1.0) * 1.5 * step(1.35, p.z) / (d2 + 1.0); }
    if (lit > 0.5) { vec3 Lv = vec3(0.35, AY, 0.0) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); col += (alb * max(dot(n, L), 0.0) + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss)) * vec3(1.0, 0.66, 0.36) * (0.6 + 1.6 * uGrS.z) * fl * step(p.z, 2.3) / (d2 + 0.2); }
    col += alb * mix(vec3(0.035, 0.037, 0.04), vec3(0.075, 0.078, 0.08), 0.5 + 0.5 * n.y) * occ + E;
    if (miss) col = vec3(0.012);
  } else {
    // an overcast sky over the quarry: soft light from everywhere above, a weak sun through it; then the plume's light, on the stand and, fainter, on the rock; the standing water gives back the rock and the sky
    vec3 sun = normalize(vec3(-0.55, 0.75, 0.36)); float dl = max(dot(n, sun), 0.0), s = miss ? 1.0 : shadow(p + n * 0.004, sun, 6.0, int(16.0 + 12.0 * Q));
    col += (alb * dl + spec * pow(max(dot(n, normalize(sun + V)), 0.0), gloss) * dl * 2.0) * vec3(1.05, 0.98, 0.86) * s;
    col += alb * mix(vec3(0.13, 0.13, 0.13), vec3(0.4, 0.44, 0.5), 0.5 + 0.5 * n.y) * occ;
    col += spec * sky(reflect(rd, n)) * 0.6 * occ;
    vec3 warm = vec3(1.0, 0.7, 0.4) * (0.5 + 1.2 * uGrS.z) * fl * lit;
    if (lit > 0.5) { vec3 Lv = vec3(0.3, AY, 0.0) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); col += alb * max(dot(n, L), 0.0) * warm * (1.0 / (d2 + 0.15) + 0.3 / (1.0 + 0.05 * d2)); }
    { vec3 c = vec3(-0.16 - uGrA.z * 0.45, AY + uGrC.x + 0.15, 0.1); col += vec3(1.0, 0.72, 0.42) * alb * 1.1 * uGrK.w * uGrB.w / (dot(p - c, p - c) + 0.2); }
    col += E;
    if (gWet > 0.01 && !miss) { vec3 rf = reflect(rd, n); float fr = clamp(0.5 + 1.6 * pow(1.0 - max(dot(n, V), 0.0), 5.0), 0.0, 0.94), rz = min(rf.z, -0.02); vec3 ph = p + rf * ((RZ1 - p.z) / rz), rc = sky(rf); bool rock = ph.y < benchH(ph.x);
      if (!rock) { ph = p + rf * ((RZ2 - p.z) / rz); rock = ph.y < rimH(ph.x); }
      if (rock) { vec3 dv = ph - vec3(0.3, AY, 0.0); rc = mix(rockAlb(ph) * (vec3(0.85, 0.87, 0.9) + warm * 0.5 / (1.0 + 0.05 * dot(dv, dv))), vec3(0.62, 0.66, 0.68), 0.3); }
      rc = mix(rc, vec3(0.5, 0.55, 0.6), 0.55);   // ruffled by the wind, it gives back more of the sky than of the face: grey water
      float gx = p.x - clamp(p.x, 0.1, 0.1 + 0.8 * plumeL());   // the plume itself, in rough water: a long smear under it
      rc += warm * vec3(1.0, 0.8, 0.55) * 0.6 * exp(-gx * gx * 1.6) / (1.0 + 0.12 * p.z * p.z) * (0.8 + 0.4 * n2(vec2(p.x * 0.6, p.z * 2.5 + uTime * 0.35)));
      col = mix(col, rc, gWet * fr); }
    if (miss) col = sky(rd); else col = mix(col, vec3(0.62, 0.66, 0.68), 1.0 - exp(-t * 0.009));
  }
  if (view != 2 && miss) col = vec3(0.02);
  col = mix(col, glassC, glassK) + glassC * 0.5;
  // the solid's white smoke: a dense column from just past the plume's root, rolling along the bench and off to the right; its head runs out from the nozzle in the first second, so the far wall is dark while it does. Lit from above by the cell's lamp, and warm only by the plume
  if (view == 1 && uGrD.y > 0.01) { float ex = uGrB.y + 0.07, thr = uGrS.z * lit, xf = uGrD.z > 0.5 ? 9.0 : 0.3 + 2.4 * uGrD.w; vec2 ts = cylX(ro, rd, AX + 0.2, 0.0, 0.62);
    if (ts.x < ts.y) { float ta = max(ts.x, 0.0), tb = min(ts.y, t), dt = (tb - ta) / 12.0, a = 0.0, sh = 0.0, wm = 0.0, jit = hash12(gl_FragCoord.yx + uFrame * 2.3);
      if (dt > 0.0) for (int i = 0; i < 12; i++) { vec3 s = ro + rd * (ta + (float(i) + jit) * dt); float x = s.x - ex - 0.14 + 0.2 * uGrD.z; if (x < 0.0 || x > xf) continue;
        float bil = n2(vec2(x * 1.5 - uTime * (0.2 + 0.8 * lit), s.z * 1.3 + s.y * 0.9)), R = (0.04 + 0.22 * x / (1.0 + 1.1 * x)) * (0.7 + 0.6 * bil), cy = AX + 0.01 + 0.05 * x;
        float rr = length(vec2(s.y - cy, s.z)) / R;
        float w = exp(-rr * rr * 1.7) * smoothstep(0.0, 0.16, x) * smoothstep(xf, xf - 0.4, x) * (0.45 + 1.2 * n2(vec2(x * 3.3 - uTime * (0.4 + 1.5 * lit), s.y * 3.0 - s.z * 2.2))) * dt * 30.0 * uGrD.y;
        a += w; sh += w * clamp(0.5 + 0.6 * (s.y - cy) / R, 0.0, 1.0); wm += w * exp(-x * 3.2); }
      if (a > 0.0) col = mix(col, mix(vec3(0.27, 0.28, 0.3), vec3(0.8, 0.8, 0.79), sh / a) + vec3(1.0, 0.72, 0.42) * 0.6 * thr * wm / a, (1.0 - exp(-a)) * 0.96); } }
  // ---- the plume: light added along the ray through it, as far as the first surface; and the solid's white smoke
  if (lit > 0.5 && view > 0) {
    bool cell = view == 1; float thr = uGrS.z, ex = cell ? uGrB.y + 0.07 : 0.0, ay = cell ? AX : AY, re = cell ? 0.024 : uGrC.x * 0.95, Lp = cell ? 0.62 * sqrt(max(thr, 0.0)) + 0.02 : plumeL(), Rm = cell ? re + 0.2 * Lp : re * 1.28;
    vec2 tc = cylX(ro, rd, ay, 0.0, Rm);
    if (tc.x < tc.y) {
      float ta = max(tc.x, 0.0), tb = min(tc.y, t), jit = hash12(gl_FragCoord.xy + uFrame * 1.7); int NS = int(14.0 + 14.0 * Q);
      float dt = (tb - ta) / float(NS); vec3 acc = vec3(0.0);
      if (dt > 0.0) for (int i = 0; i < 28; i++) { if (i >= NS) break; vec3 s = ro + rd * (ta + (float(i) + jit) * dt); float x = s.x - ex; if (x < 0.0 || x > Lp * (cell ? 1.25 : 1.0)) continue;
        // the hybrid's: it tapers from the nozzle's width to a point, swelling and necking four times on the way
        float u = x / Lp, R = cell ? re * (1.0 - 0.3 * u) + 0.1 * x : re * pow(1.0 - u, 0.8) * (1.0 + 0.12 * cos(u * 25.1)) + 0.003, rr = length(s.yz - vec2(ay, 0.0)) / R;
        float wob = n2(vec2(x * 3.0 - uTime * 9.0, atan(s.z, s.y - ay) * 0.4)) - 0.5;
        float body = exp(-rr * rr * 2.2) * smoothstep(1.2, 0.35, u + 0.25 * wob) * (0.75 + 0.5 * wob);
        float core = exp(-rr * rr * 7.0) * smoothstep(0.95, 0.0, u);
        // (R4d: orange and clear) an orange sheath, a white-yellow core, and a shock diamond in the core at each neck, each fainter than the last
        float sheath = exp(-rr * rr * 2.0) * smoothstep(0.0, 0.03, x) * (0.8 + 0.5 * wob), hc = exp(-rr * rr * 9.0) * (1.0 - 0.5 * u), dia = pow(0.5 - 0.5 * cos(u * 25.1), 4.0) * exp(-rr * rr * 13.0) * (1.0 - 0.5 * u);
        vec3 c = cell ? mix(vec3(1.0, 0.62, 0.24), vec3(1.0, 0.98, 0.95), core) * (body * 5.5 + core * 70.0)
                      : vec3(1.0, 0.33, 0.035) * sheath * 4.2 + vec3(1.0, 0.72, 0.3) * hc * 5.0 + vec3(1.0, 0.95, 0.78) * dia * 44.0;
        acc += c * dt; }
      col += acc * fl * (cell ? 4.2 : 5.0);
    }
  }
  // a case has split: smoke swells from the motor and fills the cell in a second and a half; seven burning pieces fly on arcs, trailing, and burn on where they land
  if (view == 1 && uGrD.x >= 0.0) { float bt = uGrD.x, grow = clamp(bt / 1.5, 0.0, 1.0), thin = 1.0 - 0.3 * clamp((bt - 1.6) / 1.6, 0.0, 1.0); vec3 c0 = vec3(uGrB.y * 0.5, AX, 0.0);
    { float Rs = 0.15 + 2.2 * grow; vec3 oc = ro - (c0 + vec3(0.3 * grow, 0.15 * grow, 0.0)); float b = dot(oc, rd), cc = dot(oc, oc) - Rs * Rs, hh = b * b - cc;
      if (hh > 0.0) { hh = sqrt(hh); float ta = max(-b - hh, 0.0), tb = min(-b + hh, t), a = max(tb - ta, 0.0) * (0.12 + 0.5 * n2(pc * 0.9 + vec2(uTime * 0.05, -uTime * 0.035)) + 0.3 * n2(pc * 2.3 - vec2(uTime * 0.08, uTime * 0.02))) * (0.45 + 0.55 * grow) * thin;
        col = mix(col, vec3(0.2, 0.195, 0.19) + vec3(0.42, 0.22, 0.07) * (1.0 - grow) * (1.0 - grow), 1.0 - exp(-a)); } }
    vec3 pe1 = normalize(cross(rd, vec3(0.0, 1.0, 0.0))), pe2 = cross(pe1, rd);
    for (int j = 0; j < 7; j++) { float fj = float(j), an = 0.45 + fj * 0.38, sp = 0.55 + 0.16 * mod(fj * 3.0, 4.0), g = 3.0; vec3 v0 = vec3(cos(an) * sp, sin(an) * sp * 0.8 + 0.3, 0.3 * sin(fj * 2.3));
      float tl = (v0.y + sqrt(v0.y * v0.y + 2.0 * g * (c0.y - 0.84))) / g; vec3 pl = c0 + v0 * tl; if (pl.x > 1.38 || pl.x < -0.48 || pl.z > 0.28 || pl.z < -0.68) tl = (v0.y + sqrt(v0.y * v0.y + 2.0 * g * (c0.y - 0.02))) / g;
      float glow = bt < tl ? 1.0 : max(0.0, 1.0 - (bt - tl) / 1.8);
      // each a small dark chunk, tumbling, one edge of it burning; a short grey trail behind it while it flies; its glow small
      for (int kk = 0; kk < 6; kk++) { int k = 5 - kk; if (k > 0 && bt > tl) continue; float fk = float(k), u = min(max(bt - fk * 0.03, 0.0), tl); vec3 P = c0 + v0 * u - vec3(0.0, 0.5 * g * u * u, 0.0); float al = dot(P - ro, rd); if (al < 0.0 || al > t + 0.02) continue;
        vec3 dd = P - ro - rd * al; float d2 = dot(dd, dd);
        if (k > 0) { col = mix(col, vec3(0.4, 0.39, 0.37), 0.34 * (1.0 - fk / 6.0) * exp(-d2 / (0.00011 * (1.0 + fk)))); continue; }
        float an = fj * 1.7 + u * (7.0 + 2.0 * fj), ca = cos(an), sa = sin(an), hs = 0.0085 + 0.002 * mod(fj, 3.0); vec2 q = vec2(dot(dd, pe1), dot(dd, pe2)); q = vec2(ca * q.x + sa * q.y, -sa * q.x + ca * q.y);
        float sd = max(max(abs(q.x) - hs, abs(q.y) - hs * 0.62), (abs(q.x) + abs(q.y) * 1.3) * 0.7 - hs * 0.86);
        col += vec3(1.0, 0.5, 0.12) * 1.5 * exp(-d2 / 0.00028) * glow * (0.8 + 0.2 * fl);
        col = mix(col, vec3(0.02, 0.017, 0.014), smoothstep(0.0012, -0.0004, sd));
        col += (vec3(1.0, 0.42, 0.07) * 9.0 + vec3(1.0, 0.9, 0.7) * 7.0 * smoothstep(0.4, 1.0, q.x / hs)) * exp(-sq(sd / 0.0016)) * smoothstep(-0.4, 0.5, q.x / hs) * glow * (0.8 + 0.2 * fl); } }
  }
  // the web burned through: flame out of the case's side, while the bang lasts
  if (view == 2 && uGrB.w > 0.5 && uGrK.w > 0.02) { vec3 c = vec3(-0.16 - uGrA.z * 0.45, AY + uGrC.x, 0.0); vec2 tc = cylX(ro.yxz, rd.yxz, c.x, c.z, 0.2);
    if (tc.x < tc.y) { float ta = max(tc.x, 0.0), tb = min(tc.y, t), dt = (tb - ta) / 8.0; vec3 acc = vec3(0.0);
      if (dt > 0.0) for (int i = 0; i < 8; i++) { vec3 s = ro + rd * (ta + (float(i) + 0.5) * dt); float y = s.y - c.y; if (y < 0.0 || y > 0.9) continue; float R = 0.03 + 0.14 * y, rr = length(s.xz - c.xz - vec2(0.2 * y, 0.0)) / R;
        acc += mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.86, 0.6), exp(-rr * rr * 6.0) * smoothstep(0.5, 0.0, y)) * exp(-rr * rr * 2.0) * smoothstep(0.9, 0.0, y) * (0.7 + 0.6 * n2(vec2(y * 3.0 - uTime * 8.0, s.x * 4.0))) * dt; }
      col += acc * 70.0 * min(1.0, uGrK.w * 1.6) * fl; } }
  // the last picture: a puff of grey smoke at the nozzle as it is lit, rolling toward the duct and thinning
  if (view == 2 && uGrB.z > 0.5 && uGrD.y > 0.01) { float ag = uGrD.z, Rs = 0.13 + 0.25 * ag; vec3 sc = vec3(0.55, 1.0, 1.0), oc = (ro - vec3(0.25 + 0.55 * ag, AY + 0.1 * ag, 0.0)) * sc, rs = rd * sc; float a2 = dot(rs, rs), b = dot(oc, rs), cc = dot(oc, oc) - Rs * Rs, hh = b * b - a2 * cc;
    if (hh > 0.0) { hh = sqrt(hh); float ta = max((-b - hh) / a2, 0.0), tb = min((-b + hh) / a2, t), q = clamp(hh / (Rs * sqrt(a2)), 0.0, 1.0);   // thick in its middle, nothing at its rim
      float a = max(tb - ta, 0.0) * q * q * (0.5 + 2.6 * n2(pc * 1.3 + vec2(uTime * 0.07, -uTime * 0.05)) + 1.3 * n2(pc * 3.1 - vec2(uTime * 0.11, 0.0))) * uGrD.y / (0.3 + Rs);
      col = mix(col, vec3(0.2, 0.2, 0.21) + vec3(0.5, 0.36, 0.22) * uGrS.z * lit, 1.0 - exp(-a)); } }
  // and its window: six panes, each taking a little light and giving a little back; the plume shows again in each, fainter and further off
  if (view == 2 && uGrB.z > 0.5 && rd.z < -0.01) { float thr = uGrS.z * lit, Lp = plumeL(), crossed = 0.0; vec3 gl = vec3(0.0); vec3 pz = ro + rd * (-ro.z / rd.z);
    for (int k = 0; k < 6; k++) { float fk = float(k), zk = k < 3 ? 2.165 - 0.065 * fk : 1.565 - 0.065 * (fk - 3.0), tk = (zk - ro.z) / rd.z; if (tk > t) continue;
      vec3 sp = ro + rd * tk; vec2 dq = abs(sp.xy - WIN.xy) - WIN.zw + 0.044; if (max(dq.x, dq.y) > 0.0) continue; crossed += 1.0;
      gl += vec3(0.6, 0.72, 0.68) * 0.02 * smoothstep(0.3, 0.0, abs(sp.x - WIN.x + 1.5 * (sp.y - WIN.y) - 0.5 + 0.35 * fk));   // the room behind the camera, in the glass
      vec3 tint = k == 0 ? vec3(1.0, 0.95, 0.9) : k < 3 ? vec3(0.5, 1.0, 0.62) : vec3(0.7, 0.9, 0.75);   // thick glass: what the second and third panes give back is green
      { vec2 lq = abs(sp.xy - WIN.xy - vec2(-1.3 + 0.1 * fk, 0.6 - 0.045 * fk)) - vec2(0.24, 0.008); gl += vec3(0.8, 0.9, 0.85) * tint * (k < 3 ? 0.05 : 0.02) * smoothstep(0.012, -0.012, max(lq.x, lq.y)); }   // and its tube lamp, once in each pane, each a little off the last
      vec2 g = pz.xy + vec2(0.13, -0.085) * (fk + 1.0); float gu = clamp(g.x / max(Lp, 0.05), 0.0, 1.0), gw = 0.11 * pow(1.0 - gu, 0.8) + 0.012;   // the plume again in each: tapered as it is, further off each time
      gl += vec3(1.0, 0.55, 0.16) * tint * (k < 3 ? 0.42 : 0.12) * thr * fl / (0.6 * fk + 1.0) * exp(-sq((g.y - AY) / gw)) * smoothstep(-0.03, 0.05, g.x) * step(g.x, Lp); }
    col = col * pow(vec3(0.945, 0.978, 0.957), vec3(crossed)) + gl; }
  float depth = min(t, 60.0) * 0.001;
  o = vec4(min(col, vec3(500.0)), depth);
}`;
