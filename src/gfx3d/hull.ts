// Quiet the hull, for the 3D engine (engine.ts): the XG telling of the `resonance` level (scenes/Resonance.ts,
// scenes/hull3d.ts). A program of its own, not built on SCENE: there is no sky, no air and no planet, only two rooms.
//
// Act one: the aft half of a bare aluminium hull on cradles in a build shed, cut away along its centre line, seen from the
// open side: the far side's plating with its frames and stringers, the floors across the bottom, the engine on its
// bearers (or its mounts), the gearbox, the generator set, the bulkhead, the owner's cabin with its sole laid and the
// deckhead over it, the shaft, propeller and rudder below, and the shed round it, lit by work lamps hung from the trusses.
// The view is oblique and parallel (no perspective), so that every point on the plane z = uHullC.w lands exactly where the
// 2D cut-away (src/hull/view2d.ts, `CUT`) draws it: the HUD's panel boxes and the accelerometer sit on the 3D picture in
// every tier. Each panel the rules have (uPanR, uPanK) is marked on whatever surface is under its box: it shimmers as hard
// as it rings (its mode shape, slowed down to be seen, and a warm glow), and carries the stiffeners and tiles fitted to it.
//
// Act two: a lab bench at Industrial Research in the evening, seen in perspective: a carbon panel standing in its frame,
// its weave running with the top ply, a piezo patch on it, the shaker under it; it shimmers as it rings and flushes red
// when it squeals.
//
// Units: metres. Act one: x forward from the transom, y up from the keel's lowest line, z across (0 the centre line,
// the far side negative), as in the 2D cut-away. Act two: x across the bench, y up from the floor, z towards the camera.
// Depth for the temporal filter rides in alpha, km (the camera never moves within an act, so any depth reprojects).
// No isnan()/isinf(): guard with comparisons (they triple the frame time on some drivers).

export const HULL = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUV; out vec4 o;
uniform vec2 uRes, uJit; uniform float uTime, uFrame;
uniform vec3 uCam; uniform mat3 uCamM; uniform float uTan;
uniform sampler2D uN2;
uniform vec4 uHullK;    // 0 the hull, 1 the bench; quality 0..1; the engine's speed 0..1; how hard it shakes the hull 0..1
uniform vec4 uHullC;    // act one's view: the screen's centre (x, y), half its height (m), the depth (z) that lines up with the HUD
uniform vec4 uPanR[6];  // the panels: x, y, width, height on that plane (m)
uniform vec4 uPanK[6];  // each panel: how hard it rings 0..1, stiffeners, tiles, 1 under the accelerometer
uniform vec4 uSens;     // the accelerometer on that plane: x, y, 0, 1 when shown
uniform vec4 uFix;      // the mounts (0 bolted down), the generator's speed (0 or 1), 1 while the bench lays up, 1 while act one's HUD is up
uniform vec4 uPlate;    // the bench: the top ply's angle (rad), how hard the panel rings 0..1, the squeal 0..1, the plies
uniform vec4 uPatch;    // the patch (u, v on the panel), 1 with the loop on, the gain 0..1

#define PI 3.14159265
float sq(float x){ return x * x; }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float n2(vec2 p){ return textureLod(uN2, p, 0.0).r; }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
float sdRBox(vec3 p, vec3 b, float r){ return sdBox(p, b - r) - r; }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
vec2 U(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
const vec3 LAMPS[3] = vec3[3](vec3(3.0, 7.7, 0.6), vec3(9.6, 7.7, 0.6), vec3(16.2, 7.7, 0.6));

// ================================================================ act one: the hull in the shed
/** A panel's mark on whatever is under its box (act one): x, y on the HUD's plane; returns its index, or -1, and where in it (u, v). */
int panelAt(vec2 q, out vec2 uv){
  for (int i = 0; i < 6; i++) { vec4 R = uPanR[i]; vec2 u = (q - R.xy) / R.zw; if (u.x >= 0.0 && u.x <= 1.0 && u.y >= 0.0 && u.y <= 1.0) { uv = u; return i; } }
  uv = vec2(0.0); return -1;
}

/** The keel's line, fitted to the 2D cut-away's (view2d.ts HULL_BOTTOM) to within a few centimetres, so the HUD's panel boxes sit on the plating. */
float keelY(float x){ float t = clamp((7.2 - x) / 7.2, 0.0, 1.0); return 0.9 - 0.9 * cos(PI * pow(t, 1.2)); }
float deckY(float x){ return 4.4 + 0.018 * x; }
/** The hull's half-breadth at a height over the keel, and how fast it grows with height: a round bilge, a little flare above. */
vec2 halfB(float x, float y){
  float B = 2.3 + 0.35 * smoothstep(0.0, 7.0, x), s = clamp(y / 1.3, 0.0, 1.0);
  return vec2(B * (2.0 * s - s * s) + 0.05 * max(y - 1.3, 0.0), y < 1.3 ? B * (2.0 - 2.0 * s) / 1.3 : 0.05);
}
vec3 shake(){ return uHullK.w * vec3(0.0, 0.006 * sin(uTime * 61.0), 0.004 * sin(uTime * 47.0)); }
vec2 hullMap(vec3 p){
  float yk = keelY(p.x), y = p.y - yk, D = deckY(p.x);
  vec2 hb = halfB(p.x, max(y, 0.0));
  float side = (p.z + hb.x) / sqrt(1.0 + hb.y * hb.y);                  // > 0 inside the hull, from the far side's plating
  float band = max(-y, p.y - D), span = max(0.12 - p.x, p.x - 26.0);     // < 0 between the keel and the deck, and the transom and the cut's end
  // a ringing panel's plating moves, its mode shape slowed down to be seen (found through the HUD's plane, along the view)
  if (abs(side) < 0.3) { vec3 rv = uCamM[2]; vec2 q = p.xy - rv.xy * (p.z - uHullC.w) / rv.z, uv; int i = panelAt(q, uv);
    if (i >= 0) side += 0.04 * uPanK[i].x * sin(PI * uv.x) * sin(PI * uv.y) * cos(7.0 * uTime); }
  vec2 r = vec2(max(max(abs(side + 0.03) - 0.03, band), span), 1.0);     // the far side's plating, 6 cm (thick enough to be seen)
  r = U(r, vec2(max(max(abs(p.x - 0.18) - 0.06, band), max(p.z, -side - 0.02)), 3.0));             // the transom
  r = U(r, vec2(max(max(abs(p.y - D + 0.03) - 0.03, span), max(p.z, -side)), 3.0));                 // the deck, in section
  // the shed: concrete floor, the far wall with the roller door open, the crane rail
  r = U(r, vec2(p.y + 2.2, 11.0));
  float door = max(max(19.4 - p.x, p.x - 28.7), p.y - 7.8);
  r = U(r, vec2(max(abs(p.z + 12.15) - 0.15, -door), 12.0));
  r = U(r, vec2(p.z + 40.0, 18.0));                                                                  // the day outside
  r = U(r, vec2(sdBox(p - vec3(13.0, 8.55, -5.0), vec3(40.0, 0.08, 0.12)), 13.0));
  for (int i = 0; i < 3; i++) { vec3 l = LAMPS[i];
    r = U(r, vec2(sdRBox(p - l - vec3(0.0, 0.1, 0.0), vec3(0.34, 0.08, 0.24), 0.03), 14.0));
    r = U(r, vec2(sdCap(p, l + vec3(0.0, 0.15, 0.0), vec3(l.x, 8.5, l.z), 0.015), 13.0)); }
  // the cradles under the keel
  { float xc = clamp(floor((p.x - 2.5) / 5.0 + 0.5), 0.0, 3.0) * 5.0 + 2.5; xc = min(xc, 17.0); float top = keelY(xc) - 0.02;
    r = U(r, vec2(sdBox(p - vec3(xc, 0.5 * (top - 2.2), -0.9), vec3(0.3, 0.5 * (top + 2.2), 0.75)), 10.0)); }
  // below the hull: the shaft, the propeller, the rudder
  { vec3 hub = vec3(3.3, -0.15, -0.75), v = p - hub;
    r = U(r, vec2(sdCap(p, vec3(5.1, 1.25, -0.75), hub, 0.045), 9.0));
    if (dot(v, v) < 0.8) {
      float a0 = uTime * uHullK.z * 2.4, b = length(v) - 0.11;
      for (int k = 0; k < 4; k++) { float a = a0 + float(k) * PI * 0.5, c = cos(a), s = sin(a); vec3 q = vec3(v.x, c * v.y + s * v.z, -s * v.y + c * v.z) - vec3(0.0, 0.33, 0.0);
        q.x += 0.06 * q.z / 0.15; vec3 rr = vec3(0.035, 0.3, 0.15); b = min(b, (length(q / rr) - 1.0) * 0.035); }
      r = U(r, vec2(b, 8.0)); }
    r = U(r, vec2(sdRBox(p - vec3(2.05, 0.45, -0.75), vec3(0.28, 1.05, 0.035), 0.03), 9.0)); }
  // the cut's structure: only near the hull
  if (band < 0.4 && span < 0.4 && p.z < 0.3) {
    float id = floor(p.x / 0.5 + 0.5), q = p.x - id * 0.5, deep = mod(id, 5.0) < 0.5 ? 1.0 : 0.0, w = mix(0.12, 0.22, deep);
    // frames every half metre (a deep one every 2.5 m), with lightening holes; their inner flange
    float fr = max(abs(q) - 0.022, side - w); fr = min(fr, max(abs(q) - 0.055, abs(side - w + 0.012) - 0.012));
    fr = max(fr, -(length(vec2(p.y - (p.y < 2.5 ? 2.05 : 2.95), side - w * 0.5)) - mix(0.035, 0.06, deep)));
    fr = max(max(fr, band), max(max(p.z, span), max(0.4 - p.x, -side - 0.05)));   // (no further out than the plating)
    // stringers along the plating
    float ys = 1.6 + 0.9 * clamp(floor((p.y - 1.6) / 0.9 + 0.5), 0.0, 2.0);
    fr = min(fr, max(max(abs(p.y - ys) - 0.032, abs(side - 0.02) - 0.065), max(max(band, span), p.z)));
    r = U(r, vec2(fr, 2.0));
    // floors across the bottom, forward of the lazarette, with limber holes
    float fl = max(max(abs(q) - 0.02, p.y - 0.9), max(max(4.45 - p.x, p.z), max(-side - 0.05, -y))); fl = max(fl, -(length(vec2(p.y - 0.13, p.z + 0.35)) - 0.05));
    r = U(r, vec2(fl, 2.0));
    // the engine room: floor plates, the engine (on mounts, or bolted to its bearers), the gearbox, the generator set, the exhaust
    if (p.x > 4.4 && p.x < 11.0) {
      vec3 sh = shake();
      r = U(r, vec2(sdBox(p - vec3(7.6, 0.985, -0.3), vec3(3.0, 0.015, 0.3)), 16.0));
      vec3 pe = p - vec3(7.45, 1.92, -0.85) - sh;
      float e = sdRBox(pe, vec3(1.5, 0.82, 0.45), 0.12);
      e = min(e, sdRBox(pe - vec3(-0.05, 0.95, 0.0), vec3(1.2, 0.13, 0.3), 0.06));
      e = min(e, sdCap(pe, vec3(-1.1, 0.35, 0.47), vec3(1.0, 0.35, 0.47), 0.05));                     // the manifold along its side
      { float hx = clamp(floor((pe.x + 0.9) / 0.36 + 0.5), 0.0, 5.0) * 0.36 - 0.9;                       // six cylinder heads in a row
        e = min(e, sdRBox(pe - vec3(hx, 1.1, 0.0), vec3(0.14, 0.07, 0.24), 0.03)); }
      e = min(e, sdCap(pe, vec3(-1.52, -0.12, 0.0), vec3(-1.66, -0.12, 0.0), 0.52));                     // the flywheel housing
      e = min(e, sdRBox(pe - vec3(1.64, 0.05, 0.0), vec3(0.05, 0.5, 0.36), 0.04));                        // the belt guard at the front
      r = U(r, vec2(e, 4.0));
      r = U(r, vec2(sdRBox(p - vec3(5.5, 1.55, -0.85) - sh, vec3(0.4, 0.52, 0.32), 0.08), 5.0));
      r = U(r, vec2(sdRBox(p - vec3(9.45, 1.62, -1.7), vec3(0.53, 0.6, 0.42), 0.08), 6.0));                // the generator's engine
      r = U(r, vec2(sdCap(p, vec3(9.98, 1.45, -1.7), vec3(10.3, 1.45, -1.7), 0.4), 6.0));                   // its alternator, a drum
      r = U(r, vec2(sdCap(p, vec3(9.2, 2.22, -1.62), vec3(9.2, 2.34, -1.62), 0.17), 21.0));                 // its round air filter
      r = U(r, vec2(sdCap(p, vec3(8.8, 2.95, -0.85), vec3(8.8, deckY(8.8), -0.85), 0.11), 7.0));
      // what the engine stands on: steel chocks when it is bolted down, rubber mounts when not
      float mx = p.x < 7.45 ? 6.1 : 8.8, mz = p.z < -0.85 ? -1.2 : -0.5;
      if (uFix.x > 0.5) {   // a resilient mount (R5a): a steel flange with slotted ears, black rubber, a painted cap
        vec3 q = p - vec3(mx, 1.0, mz);
        r = U(r, vec2(max(sdBox(q - vec3(0.0, 0.012, 0.0), vec3(0.17, 0.012, 0.1)), -sdBox(vec3(abs(q.x) - 0.14, q.y, q.z), vec3(0.012, 0.05, 0.03))), 9.0));
        r = U(r, vec2(sdBox(q - vec3(0.0, 0.036, 0.0), vec3(0.085, 0.014, 0.085)), 20.0));
        r = U(r, vec2(sdRBox(q - vec3(0.0, 0.075, 0.0), vec3(0.1, 0.03, 0.095), 0.02), 17.0));
      } else r = U(r, vec2(sdRBox(p - vec3(mx, 1.05, mz), vec3(0.14, 0.035, 0.12), 0.02), 9.0));   // bolted down: steel chocks
      r = U(r, vec2(sdBox(p - vec3(7.45, 0.55, -0.85), vec3(1.9, 0.45, 0.42)) , 2.0));                // the bearers under it
    }
    // the steering gear in the lazarette
    r = U(r, vec2(sdRBox(p - vec3(1.85, 1.9, -0.7), vec3(0.32, 0.22, 0.25), 0.04), 5.0));
    // the bulkhead with its door; the owner's cabin: the sole, the deckhead
    r = U(r, vec2(max(max(abs(p.x - 10.9) - 0.025, band), max(max(p.z, -side), -sdBox(p - vec3(10.9, 1.8, -0.55), vec3(0.1, 0.8, 0.32)))), 3.0));
    r = U(r, vec2(max(max(abs(p.y - 0.99) - 0.03, 10.92 - p.x), max(p.z, max(-side, span))), 15.0));
    r = U(r, vec2(max(max(abs(p.y - 4.12) - 0.045, 10.92 - p.x), max(p.z, max(-side, span))), 2.0));
    // the superstructure, only begun: frames standing up from the deck, and a rail along their heads
    { float k = clamp(floor((p.x - 6.0) / 1.5 + 0.5), 0.0, 8.0), xp = 6.0 + k * 1.5, D6 = deckY(6.0) + 2.0;
      float s = sdCap(p, vec3(xp, deckY(xp), -0.15), vec3(xp - 0.15, deckY(xp) + 2.0, -0.15), 0.035);
      s = min(s, sdCap(p, vec3(6.0, D6, -0.15), vec3(18.0, deckY(18.0) + 2.0, -0.15), 0.035));
      r = U(r, vec2(s, 19.0)); }
  }
  return r;
}

// ================================================================ act two: the bench at Industrial Research
float plateDisp(vec2 uv){ return uPlate.y * 0.0035 * sin(PI * uv.x) * sin(PI * uv.y) * cos(uTime * 7.0) + uPlate.z * 0.004 * sin(PI * uv.x * 2.0) * sin(PI * uv.y) * sin(uTime * 40.0); }
vec2 benchMap(vec3 p){
  vec2 r = vec2(p.y, 30.0);
  r = U(r, vec2(p.z + 1.6, 31.0));
  r = U(r, vec2(3.0 - p.y, 41.0));
  r = U(r, vec2(sdBox(p - vec3(0.0, 0.89, 0.0), vec3(2.6, 0.03, 0.62)), 34.0));
  r = U(r, vec2(sdBox(p - vec3(0.0, 0.43, -0.55), vec3(2.5, 0.43, 0.02)), 34.0));                     // the bench's back panel
  r = U(r, vec2(sdBox(p - vec3(0.0, 0.96, 0.0), vec3(0.36, 0.04, 0.2)), 40.0));                       // the seismic block
  // the test frame and the plate in it; the patch; the shaker under it on its stinger
  vec3 a = vec3(abs(p.x), p.y, p.z); bool lay = uFix.z > 0.5;
  float f = sdBox(a - vec3(0.285, 1.25, 0.0), vec3(0.016, 0.25, 0.02));
  f = min(f, sdBox(p - vec3(0.0, 1.46, 0.0), vec3(0.3, 0.012, 0.02))); if (!lay) f = min(f, sdBox(p - vec3(0.0, 1.04, 0.0), vec3(0.3, 0.012, 0.02)));
  if (!lay) r = U(r, vec2(f, 48.0));   // laying up, the plate is out of its frame and the frame aside
  if (!lay) r = U(r, vec2(sdBox(vec3(abs(p.x), abs(p.y - 1.25), p.z) - vec3(0.255, 0.175, 0.0), vec3(0.028, 0.02, 0.012)), 35.0));   // steel clamps at the plate's corners
  if (lay) {   // laying up: the tool plate, a frame of yellow sealant tape round it, and the stack flat on it
    r = U(r, vec2(sdBox(p - vec3(0.0, 1.004, 0.0), vec3(0.33, 0.004, 0.2)), 35.0));
    r = U(r, vec2(max(sdBox(p - vec3(0.0, 1.0095, 0.0), vec3(0.31, 0.0015, 0.19)), -sdBox(p - vec3(0.0, 1.0095, 0.0), vec3(0.29, 0.01, 0.17))), 51.0));
    r = U(r, vec2(sdBox(p - vec3(0.0, 1.008 + max(uPlate.w, 1.0) * 0.0006, 0.0), vec3(0.25, max(uPlate.w, 1.0) * 0.0006, 0.175)), 36.0));
  }
  else {
    vec2 uv = vec2((p.x + 0.25) / 0.5, (1.425 - p.y) / 0.35);
    float dz = plateDisp(clamp(uv, 0.0, 1.0));
    r = U(r, vec2(sdBox(p - vec3(0.0, 1.25, dz), vec3(0.25, 0.175, max(uPlate.w, 1.0) * 0.0006)), 36.0));   // as thick as its plies (1.2 mm a ply, for the eye)
    vec3 pp = vec3(-0.25 + uPatch.x * 0.5, 1.425 - uPatch.y * 0.35, 0.0);
    r = U(r, vec2(sdBox(p - pp - vec3(0.0, 0.0, 0.004 + dz), vec3(0.03, 0.022, 0.0014)), 37.0));
    { vec3 A = pp + vec3(0.03, 0.0, 0.006), C = vec3(0.95, 0.98, 0.02), M = vec3(0.55, 0.96, 0.12);   // the patch's leads, a black and a red, sagging to the amplifier
      float lb = min(sdCap(p, A, M, 0.0015), sdCap(p, M, C, 0.0015)); vec3 o2 = vec3(0.0, -0.006, 0.004), M2 = M + o2 + vec3(0.0, -0.02, 0.0);
      float lr = min(sdCap(p, A + o2, M2, 0.0015), sdCap(p, M2, C + o2, 0.0015));
      r = U(r, vec2(lb, 45.0)); r = U(r, vec2(lr, 44.0)); }
    r = U(r, vec2(sdCap(p, vec3(0.06, 1.0, -0.06), vec3(0.06, 1.07, -0.06), 0.045), 38.0));
    r = U(r, vec2(sdCap(p, vec3(0.06, 1.07, -0.06), vec3(0.06, 1.075, -0.004), 0.003), 35.0));
  }
  // the back wall's shelf: a rocket motor casing on its side, a cloth over two-thirds of it, as the 2D bench has it (the egg)
  { vec3 c = p - vec3(1.0, 1.25, -1.2);
    float cs = max(length(c.yz) - 0.05, abs(c.x + 0.0275) - 0.1475);                                                   // the case, 0.295 m
    cs = min(cs, max(length(c.yz) - mix(0.03, 0.048, clamp((c.x - 0.12) / 0.055, 0.0, 1.0)), abs(c.x - 0.1475) - 0.0275));   // the nozzle, flaring
    r = U(r, vec2(cs, 46.0));
    r = U(r, vec2(sdRBox(c - vec3(-0.058, 0.003, 0.0), vec3(0.12, 0.054, 0.062), 0.03), 47.0));                       // the cloth, draped
    r = U(r, vec2(sdBox(p - vec3(1.0, 1.188, -1.38), vec3(0.24, 0.012, 0.22)), 34.0));
    r = U(r, vec2(sdBox(vec3(abs(p.x - 1.0), p.y, p.z) - vec3(0.18, 1.12, -1.53), vec3(0.006, 0.06, 0.07)), 35.0)); }
  // the superconductor demonstration (a glass dish of liquid nitrogen, a dark disc, a small magnet floating over it) and a modal hammer
  { vec3 c = p - vec3(0.62, 0.92, 0.26); float rr2 = length(c.xz);
    r = U(r, vec2(max(max(abs(rr2 - 0.058) - 0.002, abs(c.y - 0.02) - 0.02), -c.y), 49.0));
    r = U(r, vec2(max(rr2 - 0.06, abs(c.y - 0.001) - 0.001), 49.0));
    r = U(r, vec2(max(rr2 - 0.034, abs(c.y - 0.01) - 0.005), 50.0));
    r = U(r, vec2(sdBox(c - vec3(0.0, 0.03 + 0.001 * sin(uTime * 2.0), 0.0), vec3(0.011, 0.003, 0.008)), 35.0)); }
  r = U(r, vec2(sdCap(p, vec3(0.6, 0.932, 0.46), vec3(0.8, 0.932, 0.43), 0.012), 45.0));
  r = U(r, vec2(sdCap(p, vec3(0.81, 0.936, 0.39), vec3(0.82, 0.936, 0.47), 0.015), 35.0));
  // the analyser and the amplifier, the tubes overhead, the whiteboard on the back wall
  r = U(r, vec2(sdRBox(p - vec3(-1.15, 1.04, -0.2), vec3(0.3, 0.13, 0.2), 0.02), 42.0));
  r = U(r, vec2(sdRBox(p - vec3(1.2, 0.99, -0.2), vec3(0.26, 0.08, 0.2), 0.015), 43.0));
  for (int i = 0; i < 3; i++) { float x = float(i - 1) * 1.3; r = U(r, vec2(sdCap(p, vec3(x - 0.55, 2.92, -0.25), vec3(x + 0.55, 2.92, -0.25), 0.02), 39.0)); }
  r = U(r, vec2(sdBox(p - vec3(0.0, 1.75, -1.59), vec3(0.5, 0.3, 0.012)), 33.0));
  return r;
}

vec2 map(vec3 p){ return uHullK.x < 0.5 ? hullMap(p) : benchMap(p); }
vec3 normalAt(vec3 p, float e){ vec2 k = vec2(1.0, -1.0); return normalize(k.xyy * map(p + k.xyy * e).x + k.yyx * map(p + k.yyx * e).x + k.yxy * map(p + k.yxy * e).x + k.xxx * map(p + k.xxx * e).x); }
float shadow(vec3 p, vec3 L, float tmax, int n){
  // the nearest miss estimated between two steps, not at each (no rings of banding where the steps are coarse)
  float s = 1.0, t = 0.03, ph = 1e3;
  for (int i = 0; i < 40; i++) { if (i >= n || t > tmax) break; float h = map(p + L * t).x; float y = h * h / (2.0 * ph), d = sqrt(max(h * h - y * y, 0.0));
    s = min(s, 10.0 * d / max(t - y, 1e-3)); ph = h; if (s < 0.02) break; t += clamp(h, 0.03, 0.6); }
  return clamp(s, 0.0, 1.0);
}
float ao(vec3 p, vec3 n){ float a = 0.0, w = 1.0; for (int i = 1; i <= 4; i++) { float h = 0.06 * float(i); a += w * max(h - map(p + n * h).x, 0.0); w *= 0.6; } return clamp(1.0 - 2.2 * a, 0.0, 1.0); }

void main(){
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  bool hull = uHullK.x < 0.5;
  vec3 ro, rd = uCamM[2]; vec2 q = vec2(0.0);
  if (hull) { vec3 pm = vec3(uHullC.xy + pc * uHullC.z, uHullC.w); q = pm.xy; ro = pm - rd * ((6.0 - pm.z) / -rd.z); }
  else { ro = uCam; rd = normalize(uCamM * vec3(pc * uTan, 1.0)); }
  // march
  float t = 0.0, tmax = hull ? 70.0 : 9.0; vec2 h = vec2(1.0, 0.0); int N = hull ? int(70.0 + 40.0 * uHullK.y) : 96;
  for (int i = 0; i < 120; i++) { if (i >= N) break; h = map(ro + rd * t); if (h.x < 0.0008 * (1.0 + t * 0.4) || t > tmax) break; t += h.x * 0.9; }
  vec3 p = ro + rd * t, col = vec3(0.0); float m = h.y;
  vec3 n = normalAt(p, 0.0015 + 0.0004 * t);
  // ---- materials
  vec3 alb = vec3(0.5); float spec = 0.04, gloss = 16.0, emit = 0.0, F0 = 0.04; vec3 E = vec3(0.0), fibre = vec3(0.0);   // F0: how much a surface reflects head on (bare metal much more than paint)
  float grain = n2(p.xy * 0.9 + p.z * 0.7), fine = n2(p.xy * 6.0 + p.zx * 3.0);
  if (hull) {
    if (m < 1.5) {        // the plating: brushed aluminium, plate seams, grinder swirls, a little chalk
      alb = vec3(0.56, 0.6, 0.63) * (0.86 + 0.22 * grain); spec = 0.5; gloss = 30.0; F0 = 0.6;
      n = normalize(n + vec3(0.0, (n2(vec2(p.x * 0.4, p.y * 60.0)) - 0.5) * 0.12, 0.0));                  // brushed along x: streaks across y
      fibre = vec3(1.0, 0.0, 0.0);                                                                      // so a lamp draws a streak up it, across the brushing
      // a patchwork of plates (each its own grey, a touch warmer or bluer), as unpainted hulls in build show (R1a, R1b)
      vec2 pid = floor(vec2((p.x - 1.5) / 3.1, (p.y - 0.8) / 1.2)); float ph = hash12(pid + 7.0);
      alb *= (0.88 + 0.2 * ph) * mix(vec3(1.0), vec3(1.03, 1.0, 0.95), step(0.6, hash12(pid + 3.0))) * mix(vec3(1.0), vec3(0.96, 1.0, 1.04), step(0.7, hash12(pid + 5.0)));
      // the welds between them: a dark bead with a bright ground band either side
      float seam = min(abs(fract((p.y - 0.8) / 1.2 + 0.5) - 0.5) * 1.2, abs(fract((p.x - 1.5) / 3.1 + 0.5) - 0.5) * 3.1);
      alb *= 1.0 - 0.4 * smoothstep(0.012, 0.0, seam); alb *= 1.0 + 0.22 * smoothstep(0.012, 0.02, seam) * smoothstep(0.05, 0.025, seam);
      // the frames show through: the plate dishes a little between them (every 0.5 m), and is darker where it is welded to them
      n = normalize(n + vec3(0.05 * sin(2.0 * PI * p.x / 0.5), 0.0, 0.0)); alb *= 1.0 - 0.08 * smoothstep(0.05, 0.0, abs(fract(p.x / 0.5 + 0.5) - 0.5) * 0.5);
      alb *= 0.92 + 0.16 * smoothstep(0.55, 0.75, n2(p.xy * 2.3 + 11.0));
    }
    else if (m < 2.5) { alb = vec3(0.64, 0.68, 0.7) * (0.9 + 0.15 * fine); spec = 0.5; gloss = 26.0; F0 = 0.6; }         // frames, stringers, floors
    else if (m < 3.5) { alb = vec3(0.6, 0.64, 0.67) * (0.9 + 0.12 * grain); spec = 0.45; gloss = 24.0; F0 = 0.6; }     // transom, deck, bulkhead
    else if (m < 4.5) { alb = vec3(0.78, 0.74, 0.64); spec = 0.25; gloss = 40.0; }                           // the engine, factory cream
    else if (m < 5.5) { alb = vec3(0.42, 0.44, 0.46); spec = 0.3; gloss = 30.0; }                            // gearbox, steering gear
    else if (m < 6.5) { alb = vec3(0.5, 0.68, 0.58) * (0.92 + 0.1 * fine); spec = 0.3; gloss = 36.0; }       // the generator set, an old pale green
    else if (m < 7.5) { alb = vec3(0.6, 0.62, 0.64) * (0.88 + 0.1 * fine) * (1.0 - 0.3 * smoothstep(0.06, 0.0, abs(fract(p.y / 0.16) - 0.5) - 0.42)); spec = 0.06; }   // exhaust lagging: quilted grey blankets, stitched
    else if (m < 8.5) { alb = vec3(0.72, 0.52, 0.26); spec = 0.7; gloss = 50.0; F0 = 0.7; }                            // the propeller, bronze
    else if (m < 9.5) { alb = vec3(0.5, 0.52, 0.54); spec = 0.5; gloss = 40.0; }                             // shaft, rudder, chocks
    else if (m < 10.5) { alb = vec3(0.36, 0.26, 0.17) * (0.8 + 0.3 * n2(vec2(p.x * 0.5, p.y * 6.0))); }       // timber cradles
    else if (m < 11.5) { alb = vec3(0.3, 0.3, 0.29) * (0.8 + 0.3 * grain) * (1.0 - 0.3 * smoothstep(0.6, 0.8, n2(p.xz * 0.2))); spec = 0.06; } // the shed's floor, stained
    else if (m < 12.5) { alb = vec3(0.13, 0.15, 0.17) * (0.85 + 0.15 * step(0.5, fract(p.x / 0.9)));          // cladding, and the clerestory high along the wall
      if (p.y > 6.6 && p.y < 8.0 && p.x > -1.0 && p.x < 19.0 && p.z > -12.4) { float mu = abs(fract((p.x + 1.0) / 2.17 + 0.5) - 0.5) * 2.17;
        if (mu > 0.07 && abs(p.y - 7.3) < 0.62) { alb = vec3(0.0); E = vec3(1.1, 1.2, 1.3); } else alb = vec3(0.1, 0.11, 0.12); } }
    else if (m < 13.5) { alb = vec3(0.3, 0.32, 0.34); spec = 0.2; }
    else if (m < 14.5) { alb = vec3(0.12); if (n.y < -0.5) E = vec3(9.0, 7.6, 5.4); }                         // the work lamps
    else if (m < 15.5) { alb = vec3(0.62, 0.52, 0.38) * (0.85 + 0.2 * n2(vec2(p.x * 3.0, p.z * 0.4))); spec = 0.08; alb *= 1.0 - 0.3 * smoothstep(0.02, 0.0, abs(fract(p.x / 0.6) - 0.5) * 0.6 - 0.29); } // plywood sole
    else if (m < 16.5) { alb = vec3(0.3, 0.32, 0.33) * (0.8 + 0.3 * step(0.5, fract((p.x + p.z) * 9.0)) * step(0.5, fract((p.x - p.z) * 9.0))); spec = 0.4; gloss = 30.0; } // chequer plate
    else if (m < 17.5) { alb = vec3(0.16, 0.3, 0.5) * (0.9 + 0.15 * fine); spec = 0.3; gloss = 30.0; }      // the mounts' painted steel caps (R5a)
    else if (m < 18.5) {   // the day outside: the sea to a horizon, a hazy sky with cloud (no breakwater); capped, and dimmer under the HUD: the door is not a lamp
      float k = clamp((p.y - 2.0) / 6.0, 0.0, 1.0), cl = smoothstep(0.42, 0.78, n2(vec2(p.x * 0.05, p.y * 0.22) + 0.3));
      vec3 sky = mix(vec3(0.86, 0.88, 0.9), vec3(0.7, 0.78, 0.88), k); sky = mix(sky, vec3(0.95, 0.95, 0.96), 0.55 * cl); sky = mix(sky, vec3(0.78, 0.8, 0.82), exp(-(p.y - 2.0) * 4.0));
      E = p.y < 2.0 ? vec3(0.42, 0.48, 0.52) * (0.92 + 0.12 * n2(vec2(p.x * 0.2, p.y * 3.0))) : min(sky, vec3(0.9));
      E *= uFix.w > 0.5 ? 0.667 : 1.0; alb = vec3(0.0); }
    else if (m < 19.5) { alb = vec3(0.68, 0.72, 0.74); spec = 0.5; gloss = 30.0; }
    else if (m < 20.5) { alb = vec3(0.05, 0.05, 0.055); spec = 0.05; }                                    // the mounts' rubber
    else { alb = vec3(0.2, 0.38, 0.66); spec = 0.3; gloss = 30.0; }                                         // the generator's air filter
  } else {
    if (m < 30.5) { alb = vec3(0.24, 0.25, 0.23) * (0.85 + 0.2 * grain); spec = 0.1; }                         // vinyl floor
    else if (m < 31.5) {                                                                                     // the back wall, with its windows onto the evening
      alb = vec3(0.27, 0.3, 0.28);                                                                           // darker than the whiteboard, so the board and the plate read
      float wx = abs(p.x) - 1.42, wy = p.y - 1.95;
      if (abs(wx) < 0.68 && abs(wy) < 0.48) { alb = vec3(0.02); vec2 cc = p.xy / 0.012, c = floor(cc);       // the city's lights: soft discs 12 mm apart, six in ten warm
        float lights = step(0.985, hash12(c)) * step(p.y, 1.75) * smoothstep(0.45, 0.12, length(fract(cc) - 0.5));
        E = mix(vec3(0.06, 0.1, 0.22), vec3(0.16, 0.22, 0.36), clamp(wy + 0.48, 0.0, 1.0)) + lights * (hash12(c + 3.0) < 0.6 ? vec3(2.4, 1.8, 1.0) : vec3(1.6, 1.9, 2.6));
        if (abs(fract((p.y - 1.47) / 0.12) - 0.5) < 0.04 || abs(wx) > 0.66 || abs(wy) > 0.46) { E = vec3(0.0); alb = vec3(0.5, 0.52, 0.5); } } // louvres and frames
    }
    else if (m < 33.5) { alb = vec3(0.9, 0.92, 0.88); spec = 0.3; gloss = 60.0;                              // the whiteboard: a plate's first modes sketched
      vec2 w = vec2((p.x + 0.4) / 0.35, p.y - 1.85); float s1 = abs(w.y - 0.09 * sin(PI * clamp(w.x, 0.0, 1.0))), s2 = abs(w.y + 0.22 - 0.07 * sin(2.0 * PI * clamp(w.x, 0.0, 1.0)));
      if (w.x > 0.0 && w.x < 1.0 && min(s1, s2) < 0.006) alb = vec3(0.15, 0.3, 0.65); }
    else if (m < 34.5) { alb = vec3(0.5, 0.42, 0.3) * (0.82 + 0.28 * n2(vec2(p.x * 1.2, p.z * 14.0))); spec = 0.15; gloss = 20.0; } // the bench, its grain
    else if (m < 35.5) { alb = vec3(0.55, 0.58, 0.6); spec = 0.5; gloss = 40.0; }
    else if (m < 36.5) {                                                                                     // the carbon panel: its weave runs with the top ply
      float a = uPlate.x; vec2 d = vec2(cos(a), sin(a)), e = vec2(-d.y, d.x); bool lay = uFix.z > 0.5;   // standing in its frame (x, y), or flat on the block (x, -z)
      vec2 pl = lay ? vec2(p.x, -p.z) : p.xy; vec3 E3 = lay ? vec3(e.x, 0.0, -e.y) : vec3(e, 0.0);
      // unidirectional tows 6 mm apart, running with the top ply: each one rounded (its normal tilts across it), its sheen along the fibre
      float acr = dot(pl, e) / 0.006, fa = fract(acr), tow = smoothstep(0.0, 0.25, fa) * smoothstep(1.0, 0.75, fa) * (0.8 + 0.2 * hash12(vec2(floor(acr), 3.0)));
      alb = vec3(mix(0.06, 0.22, tow)) * (lay ? 0.55 : 1.0); spec = 0.5 + 0.4 * tow; gloss = 70.0;
      n = normalize(n + E3 * 0.25 * (2.0 * fa - 1.0));
      fibre = lay ? vec3(d.x, 0.0, -d.y) : vec3(d, 0.0);
      if (!lay) {
        vec2 uv = clamp(vec2((p.x + 0.25) / 0.5, (1.425 - p.y) / 0.35), 0.0, 1.0); float sh = sin(PI * uv.x) * sin(PI * uv.y);
        E = vec3(1.0, 0.4, 0.12) * 0.5 * sq(uPlate.y) * sh * (0.6 + 0.4 * sin(PI * uv.x * 6.0 - uTime * 7.0)) + vec3(1.6, 0.12, 0.05) * uPlate.z * (0.6 + 0.4 * sin(uTime * 30.0)) * sh;
        n = normalize(n + vec3(PI * cos(PI * uv.x) * sin(PI * uv.y), -PI * sin(PI * uv.x) * cos(PI * uv.y), 0.0) * 0.5 * uPlate.y * cos(uTime * 7.0));
      }
    }
    else if (m < 37.5) {   // the piezo patch: a PZT wafer, its silvered electrode inside a white ceramic margin, two solder dots (R9c)
      vec3 pp = vec3(-0.25 + uPatch.x * 0.5, 1.425 - uPatch.y * 0.35, 0.0); vec2 w = abs(p.xy - pp.xy) - vec2(0.03, 0.022);
      alb = vec3(0.74, 0.75, 0.74); spec = 0.6; gloss = 60.0; F0 = 0.6;
      if (max(w.x, w.y) > -0.0035) { alb = vec3(0.9, 0.88, 0.82); spec = 0.2; F0 = 0.04; }
      if (length(p.xy - pp.xy - vec2(0.022, 0.006)) < 0.004 || length(p.xy - pp.xy - vec2(0.022, -0.006)) < 0.004) { alb = vec3(0.85); spec = 1.0; gloss = 90.0; }
      if (uPatch.z > 0.5) E = vec3(0.1, 0.4, 1.0) * 0.3 * uPatch.w; }
    else if (m < 38.5) { alb = vec3(0.12, 0.3, 0.55); spec = 0.4; gloss = 40.0; }                            // the shaker
    else if (m < 39.5) { E = vec3(5.0, 5.4, 5.0); alb = vec3(0.0); }                                          // fluorescent tubes
    else if (m < 40.5) { alb = vec3(0.3, 0.32, 0.33); spec = 0.2; }
    else if (m < 41.5) { alb = vec3(0.7, 0.72, 0.68); }
    else if (m < 42.5) {   // the analyser (R7a-c): a warm grey case, a silver front with a dark screen on the left and rows of cream keys
      alb = vec3(0.52, 0.5, 0.45) * (0.92 + 0.08 * fine); spec = 0.2;
      if (n.z > 0.6) { vec2 u = vec2((p.x + 1.45) / 0.6, (p.y - 0.91) / 0.26); alb = vec3(0.7, 0.7, 0.68);
        if (u.x > 0.05 && u.x < 0.38 && u.y > 0.3 && u.y < 0.88) { alb = vec3(0.02); E = vec3(0.1, 0.5, 0.25) * 0.4 * step(abs(u.y - 0.5 - 0.15 * sin(u.x * 40.0 + uTime)), 0.02); }
        else if (u.x > 0.42 && u.x < 0.95 && u.y > 0.15 && u.y < 0.9) { vec2 k = fract(u * vec2(22.0, 9.0)), id = floor(u * vec2(22.0, 9.0));
          if (k.x > 0.2 && k.x < 0.8 && k.y > 0.25 && k.y < 0.8) alb = hash12(id) > 0.85 ? vec3(0.85, 0.5, 0.2) : vec3(0.86, 0.84, 0.76); } } }
    else if (m < 43.5) { alb = vec3(0.12, 0.13, 0.14); spec = 0.3; }
    else if (m < 44.5) { alb = vec3(0.6, 0.08, 0.06); spec = 0.3; gloss = 30.0; }
    else if (m < 45.5) { alb = vec3(0.03); spec = 0.3; gloss = 30.0; }
    else if (m < 46.5) { alb = vec3(0.26, 0.3, 0.36) * (0.85 + 0.2 * fine); spec = 0.5; gloss = 40.0; }   // the casing
    else if (m < 47.5) { alb = vec3(0.75, 0.72, 0.64) * (0.9 + 0.1 * fine); n = normalize(n + vec3(0.18 * sin(p.x * 140.0 + 6.0 * n2(p.xz * 3.0)), 0.0, 0.0)); }   // the cloth, its folds
    else if (m < 48.5) { alb = vec3(0.1, 0.1, 0.11); spec = 0.3; gloss = 30.0; }                              // the test frame, black
    else if (m < 49.5) { alb = vec3(0.5, 0.56, 0.6); spec = 1.0; gloss = 90.0; F0 = 0.1; E = vec3(0.04, 0.05, 0.06); }   // glass, and the nitrogen's mist in it
    else if (m < 50.5) { alb = vec3(0.12, 0.12, 0.13); spec = 0.2; }                                         // the superconductor disc
    else { alb = vec3(0.85, 0.7, 0.12); spec = 0.2; }                                                         // sealant tape
  }
  // ---- act one: the panels' marks, the fixes on them, the accelerometer (all on the HUD's plane, so they sit under its boxes)
  if (hull && m < 3.5 || hull && m > 14.5 && m < 15.5) {
    vec2 uv; int i = panelAt(q, uv);
    if (i >= 0) {
      vec4 R = uPanR[i], K = uPanK[i]; bool wide = R.z > R.w; float L = wide ? R.z : R.w, along = wide ? uv.x : uv.y, across = wide ? uv.y : uv.x;
      // stiffeners: flat bars across the panel
      float ns = K.y; if (ns > 0.5) { float j = floor(along * (ns + 1.0) + 0.5), dj = abs(along * (ns + 1.0) - j) * L / (ns + 1.0);
        if (j >= 1.0 && j <= ns && dj < 0.05) { alb = vec3(0.8, 0.83, 0.85); spec = 0.7; gloss = 40.0; vec3 tg = wide ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0); n = normalize(n + tg * sign(along * (ns + 1.0) - j) * smoothstep(0.03, 0.05, dj) * 0.8); } }
      // damping tiles: dark, soft
      float nt = K.z; for (int k = 0; k < 3; k++) { if (float(k) >= nt) break; float a0 = 0.1 + 0.3 * float(k);
        if (along > a0 && along < a0 + 0.22 && across > 0.18 && across < 0.82) { alb = vec3(0.07, 0.07, 0.075) * (0.85 + 0.3 * fine); spec = 0.03; } }
      // ringing: the mode shape, slowed down to be seen, and a warm glow as hard as it rings
      float k2 = K.x, sh = sin(PI * uv.x) * sin(PI * uv.y), ph = uTime * 7.0;
      n = normalize(n + vec3(PI * cos(PI * uv.x) * sin(PI * uv.y) / R.z, PI * sin(PI * uv.x) * cos(PI * uv.y) / R.w, 0.0) * 0.06 * k2 * cos(ph));
      E += vec3(1.0, 0.2, 0.04) * 1.6 * k2 * k2 * sh * (0.5 + 0.5 * sin(PI * along * 7.0 - ph));          // red-orange, with full-contrast nodal stripes: not a lamp's colour
      // the accelerometer's panel: a cool rim
      float edge = min(min(uv.x, 1.0 - uv.x) * R.z, min(uv.y, 1.0 - uv.y) * R.w);
      if (K.w > 0.5) E += vec3(0.25, 0.7, 1.0) * 0.35 * smoothstep(0.06, 0.0, edge);
    }
  }
  // ---- light
  vec3 V = -rd, amb;
  float occ = ao(p, n);
  if (hull) {
    // the work lamps from above and in front (one soft shadow for the three), the portable lamp in the cabin, daylight from the door
    vec3 key = normalize(vec3(0.18, 0.9, 0.42));
    float sKey = m > 13.5 && m < 14.5 || m > 17.5 && m < 18.5 ? 1.0 : shadow(p + n * 0.01, key, 14.0, int(18.0 + 14.0 * uHullK.y));
    float dk = max(dot(n, key), 0.0); vec3 Hk = normalize(key + V);
    spec *= mix(F0, 1.0, pow(1.0 - max(dot(n, V), 0.0), 5.0));                                         // Fresnel: paint and wood shine only at a glance, bare metal always
    col += alb * vec3(1.3, 1.16, 0.95) * dk * sKey + spec * vec3(1.3, 1.16, 0.95) * pow(max(dot(n, Hk), 0.0), gloss) * sKey * dk;
    vec3 rf = reflect(rd, n);
    for (int i = 0; i < 3; i++) { vec3 Lv = LAMPS[i] - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0);
      float sp = pow(max(dot(rf, L), 0.0), gloss) * 4.0;
      if (dot(fibre, fibre) > 0.5) { float th = dot(normalize(L + V), fibre); sp += pow(max(1.0 - th * th, 0.0), 400.0) * 6.0 * dl; }   // brushed: a streak up the plate, across the grain
      col += (alb * dl + spec * sp) * vec3(1.0, 0.86, 0.66) * 14.4 / (d2 + 6.0); }   // the work lamps, and their lobes in the metal
    { vec3 Lv = vec3(13.2, 2.9, -0.9) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0), inside = p.x > 10.9 ? 1.0 : 0.15;
      col += inside * (alb * dl + spec * pow(max(dot(n, normalize(L + V)), 0.0), gloss) * dl) * vec3(0.95, 0.97, 1.0) * 1.4 / (d2 + 0.6); }   // a cool work light: warm light here means a ringing panel
    { vec3 Lv = vec3(7.4, 3.8, -0.2) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0), inside = p.x > 4.4 && p.x < 10.9 ? 1.0 : 0.1;
      col += inside * alb * dl * vec3(0.85, 0.92, 1.0) * 1.6 / (d2 + 0.8); }
    amb = 0.6 * (mix(vec3(0.16, 0.15, 0.14), vec3(0.3, 0.34, 0.4), 0.5 + 0.5 * n.y) + vec3(0.12, 0.14, 0.16) * max(n.x, 0.0) * smoothstep(8.0, 20.0, p.x));
  } else {
    // three fluorescent tubes, the middle one casting a soft shadow, and the room's bounce
    for (int i = 0; i < 3; i++) { vec3 Lv = vec3(float(i - 1) * 1.3, 2.85, -0.25) - p; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); float dl = max(dot(n, L), 0.0);
      float s = i == 1 && m > 33.5 && m < 39.0 ? shadow(p + n * 0.004, L, sqrt(d2) - 0.25, int(16.0 + 12.0 * uHullK.y)) : 1.0;
      vec3 Hh = normalize(L + V); float sp = pow(max(dot(n, Hh), 0.0), gloss);
      if (dot(fibre, fibre) > 0.5) { float th = dot(Hh, fibre); sp = pow(sqrt(max(1.0 - th * th, 0.0)), gloss * 0.5) * (uFix.z > 0.5 ? 0.12 : 0.6); }   // carbon: a streak of light along the fibre, not a spot
      col += (alb * dl + spec * sp * dl) * vec3(0.95, 1.0, 0.95) * 3.2 * s / (d2 + 1.0); }
    amb = mix(vec3(0.07, 0.07, 0.065), vec3(0.16, 0.17, 0.17), 0.5 + 0.5 * n.y);
  }
  col += alb * amb * occ + E;
  // the accelerometer: its body and its light, where the HUD's marker is
  if (hull && uSens.w > 0.5) { float d = length(q - uSens.xy); col = mix(col, vec3(0.05, 0.25, 0.6) * (1.2 + 0.8 * sin(uTime * 6.0)), smoothstep(0.03, 0.0, d)); col += vec3(0.2, 0.55, 1.0) * 0.4 * exp(-d * d / 0.03); }
  float depth = min(t, 60.0) * 0.001;
  o = vec4(min(col, vec3(500.0)), depth);
}`;
