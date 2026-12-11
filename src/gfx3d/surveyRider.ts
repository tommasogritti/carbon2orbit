// The trail bike of "Go Find the Launch Site" and its rider, for the survey program (gfx3d/survey.ts): signed-distance geometry
// in the bike's own frame, and how each of its materials takes the light. A farm trail bike of no make: an air-cooled single in
// a tube frame, spoked wheels on knobbly tyres, long guards, a carrier with a bundle of survey pegs and a mallet tied on. The
// rider sits it as a rider does: the arms and legs are jointed, the hands follow the bars, and he stands on the pegs over rough ground.
// In a spill (uRide.x = 2) he is thrown from it: he has a frame of his own then (uFall), about his middle, and his arms and legs fly.
// Riding, he crouches over the springs for a jump, and in a trick tucks in or stretches out behind the bike (uFall, which is free then).
// Local frame: x right, y up, z forward, the origin on the ground under the middle of the wheelbase.
// Materials: 1 tyre, 2 bright steel, 3 the painted guards and tank, 4 seat, 5 cast alloy, 6 the white side panels, 7 black rubber
// and plastic, 8 exhaust, 9 the lamp's glass, 18 tail lamp, 19 wood, 26 dark steel, 27 mirror; the rider: 10 jacket, 11 jeans,
// 12 helmet, 13 goggles, 14 gloves, 15 the pack's canvas, 16 its leather, 17 the tube of plans, 28 boots, 29 the peak and the soles.
export const RIDER = /* glsl */ `
const vec3 HD = vec3(0.0, 0.93, 0.40);
// How far the springs are down (m), and the axles: the frame is the sprung part's, so it is the axles that move in it. (Worked out from the frame's own values
// wherever they are asked for: kept in variables they made every step of every march slower.)
#define SPRING (uRide.x < 1.5 ? uFall.x : 0.0)
#define RA vec3(0.0, 0.31 + SPRING, -0.68)
#define FA vec3(0.0, 0.33 + SPRING, 0.72)
bool gLite = false;      // set while a shadow is marched: the small parts are left out
vec3 gHip, gSho, gHead, gHandL, gHandR, gElbL, gElbR, gKnee, gAnk;   // the rider's joints, worked out once a pixel (the legs are a pair: one is worked out, the other mirrored)
vec3 gKneeL, gAnkL;      // thrown, his legs are not a pair: the left one's joints (given as if it were on the right)
/** A round cone: two balls and the skin between them. */
float sdRC(vec3 p, vec3 a, vec3 b, float r1, float r2){
  vec3 ba = b - a, pa = p - a; float l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1.0 / l2;
  float y = dot(pa, ba), z = y - l2; vec3 xx = pa * l2 - ba * y; float x2 = dot(xx, xx), y2 = y * y * l2, z2 = z * z * l2, k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
float sdCylX(vec3 p, float r, float h){ vec2 d = abs(vec2(length(p.yz), p.x)) - vec2(r, h); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)); }
/** Where the middle joint of a limb is: from a to b, its two bones l1 and l2 long, bending towards pole. */
vec3 ik(vec3 a, vec3 b, float l1, float l2, vec3 pole){
  vec3 d = b - a; float L = min(length(d), (l1 + l2) * 0.999); d = normalize(d);
  float x = (l1 * l1 - l2 * l2 + L * L) / (2.0 * L), h = sqrt(max(l1 * l1 - x * x, 0.0));
  return a + d * x + normalize(pole - d * dot(pole, d)) * h;
}
mat3 gBM; vec3 gBO;      // the world to the bike's frame: worked out once a pixel (riderPose), since every step of every march needs it
mat3 gRM;                // and to the rider's own, once he is thrown from it
float gSpin, gTurn;      // how far round the wheels are for this ray (riderPose), and how far the rider's head is turned
bool gMan = false;       // set when the ray met the thrown rider and not the bike
vec3 bikeDir(vec3 d){
  d.xz = rot(uBike.w) * d.xz; d.z = -d.z;                               // heading: north is -z
  d.xy = rot(-uBikeK.x) * d.xy;                                         // lean, about the line the tyres stand on
  d.yz = rot(-uBikeK.y) * d.yz; return d;                               // pitch, about the axles' height
}
vec3 manDir(vec3 d){
  d.xz = rot(uFall.w) * d.xz; d.z = -d.z;                               // the way he faces
  d.xy = rot(-uFallK.y) * d.xy;                                         // rolled about his length
  d.yz = rot(-uFallK.x) * d.yz; return d;                               // turned head over heels
}
vec3 bikeLocal(vec3 p){ return gBM * (p - uBike.xyz) + gBO; }
vec3 manLocal(vec3 p){ return gRM * (p - uFall.xyz); }
/** A ball that holds the bike, and its rider while he is on it: its middle in the world, and its size. It leans and pitches with the bike
 *  (riderPose first): one that stood upright over the tyres' line lost the top of a standing rider's helmet in a hard turn. */
vec4 bikeBall(){ return uRide.x > 1.5 ? vec4(uBike.xyz + (vec3(0.0, 0.6, -0.1) - gBO) * gBM, 1.22) : vec4(uBike.xyz + (vec3(0.0, 0.85 + 0.1 * uFall.z, -0.45 * uFall.z) - gBO) * gBM, 1.3 + 0.35 * uFall.z); }
void riderPose(){
  float up = uRide.y, cw = cos(uBikeK.w), sw = sin(uBikeK.w);
  gBM = mat3(bikeDir(vec3(1.0, 0.0, 0.0)), bikeDir(vec3(0.0, 1.0, 0.0)), bikeDir(vec3(0.0, 0.0, 1.0))); gBO = vec3(0.0, 0.32 - 0.32 * cos(uBikeK.y) + SPRING, -0.32 * sin(uBikeK.y));
  // The shutter is open for half a frame. Each ray sees the wheels at a moment of its own in that time and the picture's memory runs the
  // moments together, so a wheel turning fast is a blur, and what is on it (the spokes, the knobs, the mud) still goes round in it.
  gSpin = uBikeK.z + (ign(gl_FragCoord.xy + 31.0, uFrame) - 0.5) * min(abs(uRide.w) * 0.027, 0.8); gTurn = uBikeK.w * 0.6;
  if (uRide.x > 1.5) {
    // thrown: his joints about his own middle, the arms and legs flying (ph) until he has come to rest (lie), then sprawled
    gRM = mat3(manDir(vec3(1.0, 0.0, 0.0)), manDir(vec3(0.0, 1.0, 0.0)), manDir(vec3(0.0, 0.0, 1.0))); gTurn = 0.0;
    float ph = uFallK.z, lie = uFallK.w;
    gHip = vec3(0.0, -0.22, -0.02); gSho = vec3(0.0, 0.235, 0.03); gHead = gSho + vec3(0.0, 0.245, 0.05);
    vec3 sR = gSho + vec3(0.185, -0.025, 0.0), sL = gSho + vec3(-0.185, -0.025, 0.0), hj = gHip + vec3(0.095, -0.04, 0.03);
    gHandR = sR + 0.52 * normalize(mix(vec3(0.75, 0.5 + 0.4 * sin(ph), 0.35 * cos(ph)), vec3(0.5, 0.85, 0.1), lie));
    gHandL = sL + 0.52 * normalize(mix(vec3(-0.8, 0.15 + 0.5 * sin(ph + 2.1), 0.45 * cos(ph + 1.3)), vec3(-0.95, -0.3, 0.08), lie));
    gElbR = ik(sR, gHandR, 0.29, 0.275, vec3(0.3, -0.5, -0.8)); gElbL = ik(sL, gHandL, 0.29, 0.275, vec3(-0.3, -0.5, -0.8));
    gAnk = hj + 0.8 * normalize(mix(vec3(0.2, -1.0, 0.5 * sin(ph + 1.0)), vec3(0.14, -1.0, 0.03), lie));
    gAnkL = hj + 0.74 * normalize(mix(vec3(0.28, -0.85, 0.25 - 0.55 * sin(ph + 1.0)), vec3(0.3, -1.0, 0.1), lie));
    gKnee = ik(hj, gAnk, 0.43, 0.42, vec3(0.2, 0.2, 1.0)); gKneeL = ik(hj, gAnkL, 0.43, 0.42, vec3(0.2, 0.2, 1.0));
    return;
  }
  gHip = vec3(0.0, 0.985 + 0.17 * up, -0.30 + 0.13 * up); gSho = vec3(0.0, 1.43 + 0.12 * up, -0.02 + 0.11 * up); gHead = gSho + vec3(0.0, 0.245, 0.07);
  float cr = uFall.y, st = uFall.z;                                      // crouched over the springs, or tucked in as the bike goes round; and stretched out behind it, only his hands still on it
  gHip = mix(mix(gHip, vec3(0.0, 1.0, -0.36), cr), vec3(0.0, 1.41, -0.63), st); gSho = mix(mix(gSho, vec3(0.0, 1.33, 0.06), cr), vec3(0.0, 1.36, -0.10), st); gHead = gSho + mix(vec3(0.0, 0.245, 0.07 + 0.04 * cr), vec3(0.0, 0.215, 0.14), st);
  vec3 g = vec3(0.345, 0.165, -0.10);                                    // a grip, from the steering head: the hands go round with the bars
  gHandR = HD + vec3(g.x * cw + g.z * sw, g.y, -g.x * sw + g.z * cw); gHandL = HD + vec3(-g.x * cw + g.z * sw, g.y, g.x * sw + g.z * cw);
  gElbR = ik(gSho + vec3(0.185, -0.025, 0.0), gHandR, 0.29, 0.275, vec3(0.75, -0.5, -0.4)); gElbL = ik(gSho + vec3(-0.185, -0.025, 0.0), gHandL, 0.29, 0.275, vec3(-0.75, -0.5, -0.4));
  gAnk = mix(vec3(0.172, 0.445, -0.075), vec3(0.16, 1.42, -1.40), st); gAnk.z -= 0.5 * st * (1.0 - st); gKnee = ik(gHip + vec3(0.095, -0.04, 0.03), gAnk, 0.43, 0.42, mix(vec3(0.3, 0.3, 1.0), vec3(0.2, -1.0, 0.1), st));
}
/** A wheel in its own frame, the axle along x: a knobbly tyre on a spoked rim round a drum. R and rs: the tyre's ring and its section. */
void wheelSD(vec3 w, float R, float rs, float rim, inout vec2 r){
  float lr = length(w.yz), a = atan(w.y, w.z) + gSpin;
  float ty = length(vec2(lr - R, w.x * 0.88)) - rs;
  if (!gLite && ty < 0.02) { float xr = w.x * 30.0 + 0.5, kn = smoothstep(0.1, 0.5, sin(a * 30.0 + floor(xr) * PI)) * smoothstep(0.92, 0.6, abs(fract(xr) - 0.5) * 2.0);
    ty -= 0.008 * kn * smoothstep(R - 0.015, R + 0.012, lr); }     // the knobs
  U(ty * 0.9, 1.0)
  U(max(abs(lr - rim) - 0.011, abs(w.x) - 0.022) - 0.003, 2.0)
  U(sdCylX(w, 0.02, 0.078), 2.0)
  U(sdCylX(w, 0.066, 0.032) - 0.004, 5.0)
  if (!gLite && lr > 0.05 && lr < rim + 0.01) {                                     // the spokes, laced two ways from each flange
    float hubR = 0.066, u = clamp((lr - hubR) / (rim - hubR), 0.0, 1.0), sg = w.x < 0.0 ? -1.0 : 1.0, per = TAU / 9.0;
    float xs = abs(w.x) - 0.03 * (1.0 - u), a1 = mod(sg * a + 0.5 * u, per) - per * 0.5, a2 = mod(sg * a - 0.5 * u + per * 0.5, per) - per * 0.5;
    U(max(min(length(vec2(a1 * lr, xs)), length(vec2(a2 * lr, xs))) - 0.0034, lr - rim), 2.0) }
}
void armSD(vec3 q, vec3 sj, vec3 el, vec3 hn, inout vec2 r){
  vec3 u = normalize(el - hn), wr = hn + u * 0.075;
  U(sdRC(q, sj, el, 0.064, 0.052), 10.0) U(sdRC(q, el, wr, 0.052, 0.04), 10.0)
  U(sdRC(q, wr, hn + vec3(0.0, 0.012, 0.0), 0.042, 0.047), 14.0)                                            // the glove, closed round the grip
  U(sdCap(q, wr, wr + u * 0.03, 0.047), 14.0)                                                               // and its cuff
}
void legSD(vec3 q, vec3 kn, vec3 an, inout vec2 r){
  vec3 hj = gHip + vec3(0.095, -0.04, 0.03);
  U(sdRC(q, hj, kn, 0.094, 0.07), 11.0) U(sdRC(q, kn, an, 0.068, 0.052), 11.0)
  U(sdRC(q, mix(kn, an, 0.5), an + vec3(0.0, -0.02, 0.0), 0.064, 0.062), 28.0)                               // the boot's leg
  vec3 ft = q - an; if (uRide.x < 1.5 && uFall.z > 0.0) ft.yz = rot(2.7 * uFall.z) * ft.yz; ft -= vec3(0.0, -0.065, 0.055);
  U(sdBox(ft, vec3(0.04, 0.03, 0.115)) - 0.022, 28.0)                                                       // its foot
  U(sdBox(ft - vec3(0.0, -0.05, 0.0), vec3(0.05, 0.008, 0.13)) - 0.006, 29.0)                               // the sole, and the heel
  U(sdBox(ft - vec3(0.0, -0.066, -0.095), vec3(0.047, 0.012, 0.035)) - 0.004, 29.0)
}
/** The rider, in the frame his joints are given in: the bike's while he rides it, his own once he is thrown from it. */
void riderSD(vec3 q, inout vec2 r){
  bool off = uRide.x > 1.5; vec3 qa = vec3(abs(q.x), q.yz);
  float d = off ? length(q) - 1.42 : sdBox(q - vec3(0.0, 1.12, 0.03 - 0.5 * uFall.z), vec3(0.46, 0.84, 0.56 + 0.7 * uFall.z));
  if (d > 0.06) { U(d, 10.0) return; }
  vec3 ax = normalize(gSho - gHip);
  { vec3 qt = vec3(q.x * 0.78, q.yz), hp = gHip, sh2 = gSho;                                           // the trunk: broader than it is deep
    float tr = sdRC(qt, hp + ax * 0.04, sh2 - ax * 0.13, 0.118, 0.132) * 0.78;
    tr = smin(tr, sdCap(q, gSho + vec3(-0.15, -0.035, 0.0), gSho + vec3(0.15, -0.035, 0.0), 0.078), 0.07);   // the shoulders
    tr = smin(tr, sdEll(q - gHip - vec3(0.0, -0.01, 0.0), vec3(0.168, 0.118, 0.145)), 0.06);                 // the hips
    U(tr, q.y < gHip.y + 0.045 - 0.25 * (q.z - gHip.z) ? 11.0 : 10.0)                                        // (the jacket ends at the belt)
    U(sdCap(q, gSho + vec3(0.0, 0.035, 0.015), gSho + vec3(0.0, 0.085, 0.025), 0.068), 10.0)                  // its collar
    U(sdCap(q, gSho + vec3(0.0, 0.05, 0.02), gHead - vec3(0.0, 0.1, 0.015), 0.05), 29.0) }                    // the neck, in a scarf
  // the arms, to the hands on the grips, and the legs: knees in to the tank, boots on the pegs. Thrown, each of the four goes its own way
  if (off) { armSD(q, gSho + vec3(0.185, -0.025, 0.0), gElbR, gHandR, r); armSD(q, gSho + vec3(-0.185, -0.025, 0.0), gElbL, gHandL, r); legSD(q, gKnee, gAnk, r); legSD(vec3(-q.x, q.yz), gKneeL, gAnkL, r); }
  else { bool rt = q.x > 0.0; armSD(q, gSho + vec3(rt ? 0.185 : -0.185, -0.025, 0.0), rt ? gElbR : gElbL, rt ? gHandR : gHandL, r); legSD(qa, gKnee, gAnk, r); }
  // the pack, square to the back: across, up the spine, out from it
  { vec3 pc = q - mix(gHip, gSho, 0.56); vec3 k = vec3(pc.x, dot(pc.yz, ax.yz), dot(pc.yz, vec2(ax.z, -ax.y)) - 0.205);
    float body = sdBox(k, vec3(0.125, 0.17, 0.062)) - 0.04; if (!gLite) body -= 0.006 * sin(k.y * 31.0 + 2.0 * sin(k.x * 17.0)) * smoothstep(0.02, 0.07, k.z + 0.06);   // the canvas, creased where it is drawn in
    U(body, 15.0)
    U(sdBox(k - vec3(0.0, 0.165, 0.012), vec3(0.14, 0.035, 0.078)) - 0.03, 16.0)                               // its lid
    U(sdBox(k - vec3(0.0, -0.07, 0.085), vec3(0.085, 0.07, 0.02)) - 0.022, 15.0)                               // the pocket on its back
    U(sdBox(vec3(abs(k.x) - 0.162, k.y + 0.06, k.z - 0.0), vec3(0.016, 0.075, 0.04)) - 0.016, 15.0)            // and one each side
    if (!gLite) { U(sdBox(vec3(abs(k.x) - 0.075, k.y - 0.03, k.z - 0.106), vec3(0.011, 0.19, 0.004)) - 0.003, 16.0)   // the lid's two straps, and their buckles
      U(sdBox(vec3(abs(k.x) - 0.075, k.y + 0.02, k.z - 0.112), vec3(0.016, 0.014, 0.004)), 2.0) }
    U(sdCap(qa, gSho + vec3(0.11, 0.02, 0.07), mix(gHip, gSho, 0.35) + vec3(0.13, 0.0, 0.085), 0.016), 16.0)    // the shoulder straps, round to the front
    U(sdCap(qa, gSho + vec3(0.11, 0.02, 0.07), gSho + vec3(0.105, 0.045, -0.07), 0.016), 16.0)
    U(sdCap(k, vec3(0.205, -0.19, 0.0), vec3(0.205, 0.37, 0.02), 0.032), 17.0)                                 // the plans, rolled in a tube beside it
    U(sdCap(k, vec3(0.205, 0.37, 0.02), vec3(0.205, 0.385, 0.021), 0.035), 29.0) }                             // (its cap)
  // the helmet: a shell with a chin bar, open across the eyes for the goggles, a peak over them; it turns a little into the bend
  { vec3 hl = q - gHead; hl.xz = rot(-gTurn) * hl.xz;
    float helm = smin(sdEll(hl, vec3(0.122, 0.132, 0.148)), sdEll(hl - vec3(0.0, -0.075, 0.092), vec3(0.094, 0.064, 0.097)), 0.035);
    helm = max(helm, -(sdBox(hl - vec3(0.0, 0.006, 0.16), vec3(0.086, 0.034, 0.08)) - 0.02));
    U(helm, 12.0)
    U(sdEll(hl - vec3(0.0, 0.006, 0.086), vec3(0.09, 0.046, 0.052)), 13.0)                                     // the goggles' lens
    { vec3 pk2 = hl - vec3(0.0, 0.088, 0.14); pk2.yz = rot(-0.2) * pk2.yz; U(sdBox(pk2, vec3(0.088 - 0.35 * max(pk2.z, 0.0), 0.004, 0.08)) - 0.004, 29.0) } }   // the peak
}
vec2 bikeSD(vec3 q){
  vec2 r = vec2(1e9, 0.0); float d; vec3 qa = vec3(abs(q.x), q.yz);
  // ---- the back wheel and its sprocket
  d = length(q - RA) - 0.335;
  if (d > 0.07) { U(d, 1.0) } else { vec3 w = q - RA; wheelSD(w, 0.246, 0.058, 0.2, r);
    if (!gLite) U(max(length(w.yz) - 0.1 - 0.004 * sin((atan(w.y, w.z) + gSpin) * 40.0), abs(w.x + 0.062) - 0.003), 26.0) }
  // ---- the front end, which turns with the bars about the steering head
  vec3 f = q - HD; f.xz = rot(-uBikeK.w) * f.xz; f += HD; vec3 fa = vec3(abs(f.x), f.yz);
  d = length(f - FA) - 0.345;
  if (d > 0.07) { U(d, 1.0) } else wheelSD(f - FA, 0.272, 0.048, 0.226, r);
  d = sdBox(f - vec3(0.0, 0.8, 0.52), vec3(0.43, 0.55, 0.36));
  if (d > 0.06) { U(d, 2.0) } else {
    vec3 T0 = vec3(0.092, 1.0, 0.362), T1 = vec3(0.092, FA.y, 0.72);                                  // a fork leg, from the top clamp to the axle
    U(sdCap(fa, T0, mix(T0, T1, 0.55), 0.0175), 2.0)                                                   // the stanchion
    U(sdCap(fa, mix(T0, T1, 0.5), T1, 0.025), 5.0)                                                     // the slider
    { vec3 ga = mix(T0, T1, 0.2), gb = mix(T0, T1, 0.52); float h = clamp(dot(fa - ga, gb - ga) / dot(gb - ga, gb - ga), 0.0, 1.0);
      U(sdCap(fa, ga, gb, 0.027 + (gLite ? 0.0 : 0.0035 * sin(h * 82.0))), 7.0) }                      // the gaiter over it, ribbed
    U(sdBox(f - vec3(0.0, 0.995, 0.365), vec3(0.115, 0.013, 0.034)) - 0.008, 5.0)                      // the clamps that hold the legs to the stem
    U(sdBox(f - vec3(0.0, 0.873, 0.43), vec3(0.115, 0.013, 0.038)) - 0.008, 5.0)
    U(sdCap(fa, vec3(0.0, 1.035, 0.345), vec3(0.14, 1.035, 0.345), 0.012), 2.0)                        // the bars, rising to the grips
    U(sdCap(fa, vec3(0.14, 1.035, 0.345), vec3(0.24, 1.095, 0.31), 0.012), 2.0)
    U(sdCap(fa, vec3(0.24, 1.095, 0.31), vec3(0.30, 1.095, 0.30), 0.012), 2.0)
    U(sdCap(fa, vec3(0.30, 1.095, 0.30), vec3(0.395, 1.095, 0.30), 0.0185), 7.0)
    U(sdCap(fa, vec3(0.2, 1.071, 0.325), vec3(0.0, 1.071, 0.325), 0.008), 2.0)                         // their brace
    { vec3 hq = f - vec3(0.0, 0.905, 0.505); float bowl = max(sdEll(hq, vec3(0.084, 0.084, 0.075)), hq.z - 0.03);   // the lamp: a bowl, flat at the glass
      U(bowl, (hq.z > 0.026 && length(hq.xy) < 0.07) ? 9.0 : 7.0)
      U(length(vec2(length(hq.xy) - 0.076, hq.z - 0.03)) - 0.006, 2.0) }
    { vec3 g = f - vec3(0.0, 0.73, 0.66); g.yz = rot(0.30) * g.yz;                                     // the high front guard: a long shallow shell
      U(max(sdEll(g, vec3(0.078, 0.03, 0.31)), -sdEll(g + vec3(0.0, 0.012, 0.0), vec3(0.07, 0.03, 0.30))), 3.0) }
    if (!gLite) {
      U(sdCap(fa, vec3(0.265, 1.095, 0.335), vec3(0.4, 1.088, 0.365), 0.006), 2.0)                     // the levers
      U(length(fa - vec3(0.4, 1.088, 0.365)) - 0.01, 2.0)
      U(sdCap(fa, vec3(0.245, 1.1, 0.31), vec3(0.315, 1.26, 0.275), 0.006), 2.0)                       // the mirrors on their stalks
      { vec3 m = fa - vec3(0.325, 1.3, 0.27); m.yz = rot(0.15) * m.yz; U(max(length(m.xy) - 0.05, abs(m.z) - 0.007) - 0.004, m.z < -0.006 ? 27.0 : 7.0) }
      U(sdCyl(f - vec3(0.0, 1.05, 0.41), 0.04, 0.018) - 0.004, 7.0)                                    // the speedometer
    }
  }
  // ---- the frame, the engine, the tank and seat, the guards and the carrier
  d = sdBox(q - vec3(0.0, 0.64, -0.28), vec3(0.25, 0.42, 0.9));
  if (d > 0.06) { U(d, 2.0) } else {
    U(sdCap(q, vec3(0.0, 0.995, 0.382), vec3(0.0, 0.86, 0.452), 0.03), 2.0)                            // the steering head
    U(sdCap(q, vec3(0.0, 0.89, 0.42), vec3(0.0, 0.36, 0.30), 0.02), 2.0)                               // the down tube, the cradle under the engine
    U(sdCap(qa, vec3(0.0, 0.36, 0.30), vec3(0.085, 0.27, 0.16), 0.016), 2.0)
    U(sdCap(qa, vec3(0.085, 0.27, 0.16), vec3(0.085, 0.29, -0.14), 0.016), 2.0)
    U(sdCap(qa, vec3(0.085, 0.29, -0.14), vec3(0.085, 0.5, -0.2), 0.016), 2.0)
    U(sdCap(q, vec3(0.0, 0.96, 0.38), vec3(0.0, 0.8, -0.08), 0.022), 2.0)                              // the backbone, the seat rails and their stays
    U(sdCap(qa, vec3(0.0, 0.8, -0.08), vec3(0.09, 0.795, -0.2), 0.016), 2.0)
    U(sdCap(qa, vec3(0.09, 0.795, -0.2), vec3(0.105, 0.8, -0.86), 0.014), 2.0)
    U(sdCap(qa, vec3(0.085, 0.5, -0.2), vec3(0.105, 0.8, -0.52), 0.014), 2.0)
    U(sdCap(qa, vec3(0.085, 0.5, -0.2), vec3(0.09, 0.795, -0.2), 0.014), 2.0)
    U(sdCap(qa, vec3(0.085, 0.42, -0.17), vec3(0.098, RA.y, -0.68), 0.02), 2.0)                        // the swingarm
    { vec3 s0 = vec3(0.125, 0.77, -0.47), s1 = vec3(0.118, RA.y + 0.035, -0.66); float h = clamp(dot(qa - s0, s1 - s0) / dot(s1 - s0, s1 - s0), 0.0, 1.0);   // a shock each side, its spring round it
      U(sdCap(qa, s0, s1, 0.014), 2.0)
      U(sdCap(qa, mix(s0, s1, 0.14), mix(s0, s1, 0.84), 0.024 + (gLite ? 0.004 : 0.008 * smoothstep(-0.3, 0.3, sin(h * 105.0)))), 26.0) }
    // the engine: the crankcase and its side covers, the finned barrel and the head
    float cc = sdBox(q - vec3(0.0, 0.415, 0.035), vec3(0.085, 0.085, 0.16)) - 0.03;
    cc = smin(cc, sdCylX(q - vec3(0.105, 0.425, -0.02), 0.105, 0.022) - 0.008, 0.02);
    cc = smin(cc, sdCylX(q - vec3(-0.105, 0.43, 0.04), 0.088, 0.022) - 0.008, 0.02);
    U(cc, 5.0)
    { vec3 c = q - vec3(0.0, 0.615, 0.115); c.yz = rot(-0.22) * c.yz; float fin = gLite ? 0.5 : smoothstep(-0.4, 0.4, sin(c.y * 118.0));
      U(sdBox(c, vec3(0.058 + 0.02 * fin, 0.105, 0.062 + 0.02 * fin)) - 0.004, 5.0)
      U(sdBox(c - vec3(0.0, 0.125, 0.0), vec3(0.072, 0.03, 0.08)) - 0.012, 5.0)
      U(sdCylX(c - vec3(0.0, 0.16, -0.01), 0.032, 0.062), 5.0) }
    U(sdCap(q, vec3(0.0, 0.64, 0.02), vec3(0.0, 0.65, -0.07), 0.03), 5.0)                              // the carburettor, the air box behind it
    U(sdBox(q - vec3(0.0, 0.66, -0.2), vec3(0.075, 0.075, 0.09)) - 0.01, 7.0)
    U(sdBox(q - vec3(0.0, 0.285, 0.05), vec3(0.09, 0.006, 0.17)) - 0.006, 5.0)                         // the plate under the engine
    // the exhaust: out of the head, round to the right and back, to a silencer under the seat
    U(sdCap(q, vec3(0.02, 0.7, 0.19), vec3(0.085, 0.675, 0.225), 0.019), 8.0)
    U(sdCap(q, vec3(0.085, 0.675, 0.225), vec3(0.14, 0.6, 0.12), 0.019), 8.0)
    U(sdCap(q, vec3(0.14, 0.6, 0.12), vec3(0.155, 0.585, -0.2), 0.019), 8.0)
    U(sdCap(q, vec3(0.158, 0.6, -0.24), vec3(0.168, 0.685, -0.74), 0.04), 8.0)
    U(sdCap(q, vec3(0.168, 0.685, -0.74), vec3(0.17, 0.69, -0.8), 0.013), 8.0)
    { vec3 hs = q - vec3(0.206, 0.645, -0.49); hs.yz = rot(0.17) * hs.yz; U(sdBox(hs, vec3(0.003, 0.034, 0.17)) - 0.003, 26.0) }   // its heat shield
    { vec3 tq = q - vec3(0.0, 0.885, 0.13); float tk = sdEll(tq, vec3(0.135, 0.105, 0.265));          // the tank, cut away for the knees
      tk = smin(tk, sdBox(tq - vec3(0.0, -0.045, -0.02), vec3(0.085, 0.05, 0.2)) - 0.03, 0.05);
      tk = max(tk, -(length(vec3(abs(tq.x) - 0.215, tq.y + 0.05, tq.z + 0.17)) - 0.13));
      U(tk, 3.0)
      U(sdCyl(tq - vec3(0.0, 0.105, 0.05), 0.033, 0.012) - 0.004, 2.0) }
    { vec3 sq2 = q - vec3(0.0, 0.875, -0.36); U(sdBox(sq2, vec3(0.105 - 0.025 * smoothstep(0.1, 0.33, sq2.z), 0.04, 0.34)) - 0.035, 4.0) }   // the seat
    U(sdBox(vec3(qa.x - 0.135, q.y - 0.7, q.z + 0.33), vec3(0.006, 0.075, 0.13)) - 0.012, 6.0)         // the side panels
    { vec3 g = q - vec3(0.0, 0.8, -0.86); g.yz = rot(-0.16) * g.yz;                                    // the back guard, the tail lamp at its end
      U(max(sdEll(g, vec3(0.092, 0.03, 0.3)), -sdEll(g + vec3(0.0, 0.012, 0.0), vec3(0.084, 0.03, 0.29))), 3.0)
      U(sdBox(g - vec3(0.0, -0.006, -0.275), vec3(0.04, 0.02, 0.018)) - 0.006, 18.0) }
    // the carrier, and what is tied on it: a bundle of survey pegs and the mallet to drive them
    U(sdCap(qa, vec3(0.115, 0.925, -0.64), vec3(0.115, 0.925, -1.04), 0.009), 26.0)
    U(sdCap(q, vec3(-0.115, 0.925, -1.04), vec3(0.115, 0.925, -1.04), 0.009), 26.0)
    U(sdCap(q, vec3(-0.115, 0.925, -0.64), vec3(0.115, 0.925, -0.64), 0.009), 26.0)
    { float zz = q.z + 0.84; zz -= 0.1 * clamp(floor(zz / 0.1 + 0.5), -1.0, 1.0); U(sdCap(vec3(q.x, q.y - 0.925, zz), vec3(-0.115, 0.0, 0.0), vec3(0.115, 0.0, 0.0), 0.007), 26.0) }
    U(sdCap(qa, vec3(0.115, 0.925, -0.9), vec3(0.105, 0.8, -0.8), 0.008), 26.0)
    { vec3 b = q - vec3(-0.045, 0.958, -0.84); float bx = b.x - 0.046 * clamp(floor(b.x / 0.046 + 0.5), -1.0, 1.0), by = b.y - 0.046 * clamp(floor(b.y / 0.046 + 0.5), 0.0, 1.0);
      U(sdBox(vec3(bx, by, b.z), vec3(0.0205, 0.0205, 0.26 - 0.9 * max(abs(bx), abs(by)))) - 0.002, 19.0) }                         // the pegs, pointed
    U(sdCap(q, vec3(0.078, 0.952, -0.66), vec3(0.078, 0.952, -1.0), 0.013), 19.0)                      // the mallet's handle and its head
    U(sdCylX(q - vec3(0.078, 0.957, -0.69), 0.036, 0.062) - 0.004, 26.0)
    U(sdBox(vec3(qa.x - 0.17, q.y - 0.34, q.z + 0.07), vec3(0.045, 0.01, 0.022)) - 0.004, 26.0)        // the footpegs
    if (!gLite) {
      U(sdCap(q, vec3(0.115, 0.44, -0.03), vec3(0.15, 0.63, -0.13), 0.011), 2.0) U(sdCap(q, vec3(0.15, 0.63, -0.13), vec3(0.2, 0.63, -0.13), 0.012), 7.0)        // the kick start
      U(sdCap(q, vec3(-0.11, 0.37, -0.02), vec3(-0.15, 0.345, 0.16), 0.008), 2.0) U(sdCap(q, vec3(-0.15, 0.345, 0.16), vec3(-0.19, 0.345, 0.16), 0.01), 7.0)   // the gear lever
      U(sdCap(q, vec3(0.12, 0.33, -0.1), vec3(0.16, 0.32, 0.15), 0.008), 2.0) U(sdBox(q - vec3(0.175, 0.32, 0.16), vec3(0.02, 0.006, 0.018)), 2.0)             // the brake pedal
      U(sdCap(q, vec3(-0.105, 0.31, -0.08), vec3(-0.13, 0.27, -0.42), 0.009), 26.0)                                                                           // the stand, folded up
      U(sdCap(q, RA + vec3(-0.062, 0.098, 0.0), vec3(-0.062, 0.44, -0.1), 0.0075), 26.0) U(sdCap(q, RA + vec3(-0.062, -0.098, 0.0), vec3(-0.062, 0.385, -0.1), 0.0075), 26.0)   // the chain
    }
  }
  if (uRide.x > 0.5 && uRide.x < 1.5) riderSD(q, r);
  return r;
}
vec2 manSD(vec3 q){ vec2 r = vec2(1e9, 0.0); riderSD(q, r); return r; }
/** Whichever of the two the ray met. */
vec2 bodySD(vec3 q){ return gMan ? manSD(q) : bikeSD(q); }
float bikeShadow(vec3 p){
  if (uBike.x > 1e5) return 1.0;
  float s = 1.0; vec4 bb = bikeBall(); vec2 b = sphere(p, uSun, bb.xyz, bb.w + 0.05);
  if (b.y >= 0.0) { float t = max(b.x, 0.03); gLite = true; vec3 lo = bikeLocal(p), ls = gBM * uSun;
    for (int i = 0; i < 16; i++) { float d = bikeSD(lo + ls * t).x; s = min(s, 16.0 * d / max(t - max(b.x, 0.0) + 0.5, 0.5)); t += clamp(d, 0.04, 0.4); if (s < 0.03 || t > b.y) break; }
    gLite = false; }
  if (uRide.x > 1.5 && s > 0.03) { b = sphere(p, uSun, uFall.xyz, 1.5);
    if (b.y >= 0.0) { float t = max(b.x, 0.03); gLite = true; vec3 lo = manLocal(p), ls = gRM * uSun;
      for (int i = 0; i < 14; i++) { float d = manSD(lo + ls * t).x; s = min(s, 16.0 * d / max(t - max(b.x, 0.0) + 0.5, 0.5)); t += clamp(d, 0.04, 0.4); if (s < 0.03 || t > b.y) break; }
      gLite = false; } }
  return clamp(s, 0.0, 1.0);
}
/** What a polished thing shows of the world round it: the sky above, the lit pasture below, the two run together as it gets rougher. */
vec3 envAt(vec3 R, float rough){
  vec3 gnd = vec3(0.17, 0.155, 0.07) / PI * (sunCol() * (max(uSun.y, 0.0) + 0.12) + skyAmb(vec3(0.0, 1.0, 0.0)) * 4.4);
  vec3 sky = skyAt(vec3(0.0, 1.0, 0.0), normalize(vec3(R.x, max(R.y, 0.02) + 0.3 * rough, R.z)));
  return mix(gnd, sky, smoothstep(-0.1 - 0.5 * rough, 0.05 + 0.5 * rough, R.y));
}
/** A surface in the evening's light: F0 its mirror share head on (metal: its colour), metal 1 when it has no colour of its own under that. */
vec3 pbr(vec3 alb, vec3 F0, float rough, float metal, vec3 N, vec3 V, float sh, float ao){
  vec3 sc = sunCol(), H = normalize(uSun + V); float nl = max(dot(N, uSun), 0.0), nv = max(dot(N, V), 0.04), nh = max(dot(N, H), 0.0), hv = max(dot(H, V), 0.0);
  float a = max(rough, 0.09), k = a * a * 0.5 + 0.02, G = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  vec3 F = F0 + (1.0 - F0) * pow(1.0 - hv, 5.0), Fe = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  vec3 dif = alb / PI * (1.0 - metal) * (sc * nl * sh + skyAmb(N) * ao * 4.4 + gFlame + vec3(0.17, 0.155, 0.07) * sc * (max(uSun.y, 0.0) + 0.08) * (0.5 - 0.5 * N.y) * ao * 0.8);   // (and the lit grass, up into the shade)
  return dif + F * min(ggx(nh, a), 80.0) * G * 0.25 * nl * sh * sc + envAt(reflect(-V, N), rough) * Fe * ao * mix(1.0, 0.55 + 0.45 * sh, 0.6);
}
/** The bike and its rider where the ray met them: q in the bike's frame, Nl the surface's normal there and N in the world's. */
vec3 shadeBike(vec3 q, vec3 Nl, vec3 N, vec3 rd, float m, float sh, float ao){
  vec3 V = -rd, alb = vec3(0.3), F0 = vec3(0.04); float rough = 0.6, metal = 0.0;
  // what is on a wheel goes round with it (its dust, the mud dried on it, a dab of yellow paint on the rim by the valve): it is looked up on the wheel
  vec3 qn = q; float wa = 9.0, wl = 0.0;
  if (!gMan && m < 5.5) { vec3 w = q - RA; if (q.z > 0.0) { w = q - HD; w.xz = rot(-uBikeK.w) * w.xz; w += HD - FA; }
    wl = length(w.yz);
    if (wl < 0.36 && (m < 1.5 || (((m > 1.5 && m < 2.5) || m > 4.5) && abs(w.x) < 0.06))) { wa = atan(w.y, w.z) + gSpin; qn = vec3(w.x, wl * cos(wa), wl * sin(wa)) + (q.z > 0.0 ? 0.37 : 0.0); wa = atan(sin(wa), cos(wa)); } }
  float n = textureLod(uN3, qn * 2.0, 0.0).r, n2b = textureLod(uN3, qn * 7.0 + 0.3, 0.0).g, cake = wa < 8.0 ? smoothstep(0.4, 0.62, textureLod(uN3, qn * 0.55 + 0.11, 0.0).b) : 0.0;
  float mud = smoothstep(0.42, 0.72, n * 0.6 + n2b * 0.5) * smoothstep(0.95, 0.25, q.y);                 // dry mud, thrown up from below
  vec3 dust = vec3(0.3, 0.255, 0.17);
  float wpx = length(q - (gMan ? manLocal(uCam) : bikeLocal(uCam))) * 2.0 * uTan / uRes.y;                // a pixel's width there (m): each weave and rib fades out before a pixel is half its period, or it beats into moire
  if (m < 1.5) { alb = mix(vec3(0.02), dust * 0.75, 0.1 * smoothstep(0.3, 0.7, n2b) + 0.03 + 0.5 * cake); rough = 0.92; }                       // tyres, dusty, mud caked on them in places
  else if (m < 2.5) { alb = vec3(0.0); F0 = vec3(0.56, 0.57, 0.58); rough = 0.24 + 0.2 * mud; metal = 1.0;
    if (cake > 0.0) { alb = dust * cake; metal = 1.0 - 0.9 * cake; rough = mix(rough, 0.85, cake); }                                                // (a rim with mud dried on part of it)
    if (wa < 8.0 && wl > 0.17 && abs(wa) < 0.11) { alb = vec3(0.72, 0.52, 0.03); F0 = vec3(0.04); metal = 0.0; rough = 0.5; } }
  else if (m < 3.5) { alb = mix(vec3(0.46, 0.028, 0.022), dust, 0.75 * mud); F0 = vec3(0.045); rough = mix(0.22, 0.8, mud);                  // the red guards and tank, scratched
    alb *= 0.9 + 0.2 * n2b; }
  else if (m < 4.5) { alb = vec3(0.024) * (0.8 + 0.4 * mix(0.5, smoothstep(-0.5, 0.5, sin(q.z * 190.0)), 1.0 - smoothstep(0.008, 0.016, wpx))); rough = 0.55; F0 = vec3(0.05); }               // the seat, ribbed vinyl
  else if (m < 5.5) { alb = mix(vec3(0.0), dust, 0.5 * mud); F0 = vec3(0.42, 0.42, 0.43); rough = 0.5 + 0.2 * n; metal = 1.0 - 0.5 * mud; }
  else if (m < 6.5) { alb = mix(vec3(0.62, 0.61, 0.57), dust, 0.6 * mud); rough = 0.45; }
  else if (m < 7.5) { alb = vec3(0.028); rough = 0.75; }
  else if (m < 8.5) { alb = vec3(0.0); F0 = mix(vec3(0.2, 0.17, 0.14), vec3(0.34, 0.3, 0.36), smoothstep(0.0, 0.25, q.z)); rough = 0.5; metal = 1.0; }   // the exhaust, blued where it leaves the head
  else if (m < 9.5) { alb = vec3(0.3); F0 = vec3(0.35); rough = 0.12; }                                                                           // the lamp's glass, its reflector behind
  else if (m < 10.5) { float u = q.x / 0.085, v = (q.y * 0.9 + q.z * 0.45) / 0.085, ck = step(0.5, fract(u)) + step(0.5, fract(v));   // a wool bush shirt, checked dark blue and black
    alb = mix(vec3(0.014, 0.017, 0.026), vec3(0.05, 0.085, 0.16), ck * 0.5) * (0.9 + 0.2 * n);
    alb *= 1.0 - 0.35 * max(smoothstep(0.44, 0.5, abs(fract(u * 2.0) - 0.5)), smoothstep(0.44, 0.5, abs(fract(v * 2.0) - 0.5))) * 0.4;
    alb = mix(alb, dust * 0.5, 0.12 * smoothstep(0.5, 0.8, n2b)); rough = 0.95; F0 = vec3(0.02); }
  else if (m < 11.5) { alb = vec3(0.115, 0.155, 0.235) * (0.9 + 0.2 * n) * (0.94 + 0.06 * sin((q.y + q.z) * 1300.0) * (1.0 - smoothstep(0.0008, 0.0016, wpx)));   // jeans, worn pale over the knees and thighs
    alb = mix(alb, vec3(0.24, 0.29, 0.37), 0.55 * smoothstep(0.1, 0.9, Nl.y * 0.5 + Nl.z * 0.6) * smoothstep(0.55, 0.8, q.y)); alb = mix(alb, dust * 0.7, 0.45 * mud); rough = 0.9; F0 = vec3(0.03); }
  else if (m < 12.5) { vec3 hl = q - gHead; hl.xz = rot(-gTurn) * hl.xz; alb = vec3(0.6, 0.6, 0.57); rough = 0.16; F0 = vec3(0.05);
    if (abs(hl.x) < 0.03 && hl.y > -0.02 && hl.z < 0.11) alb = vec3(0.46, 0.028, 0.022);                                                           // a stripe over the crown, the bike's red
    if ((abs(hl.y - 0.008) < 0.02 && hl.z < 0.09) || hl.y < -0.118) { alb = vec3(0.025); rough = 0.8; }                                             // the goggles' strap, and the trim round the bottom
    alb *= 0.92 + 0.16 * n2b; }
  else if (m < 13.5) { alb = vec3(0.01); F0 = vec3(0.3, 0.22, 0.12); rough = 0.06; metal = 0.6; }                                                 // the lens: tinted, and it mirrors the evening
  else if (m < 14.5) { alb = vec3(0.16, 0.115, 0.06) * (0.7 + 0.5 * n); rough = 0.7; }                                                            // leather work gloves
  else if (m < 15.5) { alb = vec3(0.2, 0.18, 0.1) * (0.88 + 0.24 * n) * (0.93 + 0.07 * sin(q.y * 420.0) * (1.0 - smoothstep(0.0037, 0.0075, wpx))); rough = 0.92; F0 = vec3(0.02); }           // canvas, sun-faded
  else if (m < 16.5) { alb = vec3(0.085, 0.052, 0.028) * (0.75 + 0.5 * n); rough = 0.6; }                                                         // leather
  else if (m < 17.5) { alb = vec3(0.58, 0.56, 0.5); rough = 0.5; }
  else if (m < 18.5) { alb = vec3(0.4, 0.012, 0.01); rough = 0.2; F0 = vec3(0.06); }
  else if (m < 19.5) { float gr = textureLod(uN3, q * vec3(60.0, 60.0, 3.0), 0.0).r; alb = vec3(0.5, 0.39, 0.22) * (0.75 + 0.4 * gr); rough = 0.8;   // pine pegs, a strap round them, flagging tape on their points
    vec3 b = q - vec3(-0.045, 0.958, -0.84); alb *= 1.0 - 0.5 * smoothstep(0.017, 0.0225, max(abs(b.x - 0.046 * clamp(floor(b.x / 0.046 + 0.5), -1.0, 1.0)), abs(b.y - 0.046 * clamp(floor(b.y / 0.046 + 0.5), 0.0, 1.0)))) * step(abs(b.x), 0.075);
    if ((abs(q.x - 0.078) > 0.02 || q.y > 0.975) && abs(abs(b.z) - 0.13) < 0.014) alb = vec3(0.03); }
  else if (m < 26.5) { alb = vec3(0.0); F0 = vec3(0.1, 0.1, 0.105); rough = 0.55; metal = 1.0; alb = mix(alb, dust, 0.4 * mud); metal -= 0.4 * mud; }
  else if (m < 27.5) { alb = vec3(0.0); F0 = vec3(0.9); rough = 0.03; metal = 1.0; }
  else if (m < 28.5) { alb = mix(vec3(0.14, 0.085, 0.04) * (0.7 + 0.5 * n), dust, 0.55 * smoothstep(0.35, 0.7, n2b)); rough = 0.7; }               // boots, dusty
  else { alb = vec3(0.02); rough = 0.7; }
  // the weave close to: a twill in the wool, the canvas's plain weave (a seam down the jeans' outer side was tried: from the side it striped the whole thigh)
  if (m > 9.5 && m < 10.5) alb *= 1.0 + 0.16 * (1.0 - smoothstep(0.00025, 0.0005, wpx)) * sin((q.x * 0.6 + q.y + q.z * 0.5) * 4700.0);
  else if (m > 14.5 && m < 15.5) alb *= 1.0 + 0.1 * (1.0 - smoothstep(0.0006, 0.0012, wpx)) * sin(q.x * 2600.0) * sin(q.y * 2600.0);
  // cloth and canvas crease; cast metal is a little pebbled
  if ((m > 9.5 && m < 11.5) || (m > 14.5 && m < 15.5)) { vec3 e = vec3(0.012, 0.0, 0.0); float c0 = textureLod(uN3, q * 3.1 + 0.2, 0.0).b;
    vec3 gr = vec3(textureLod(uN3, (q + e.xyy) * 3.1 + 0.2, 0.0).b, textureLod(uN3, (q + e.yxy) * 3.1 + 0.2, 0.0).b, textureLod(uN3, (q + e.yyx) * 3.1 + 0.2, 0.0).b) - c0;
    Nl = normalize(Nl - (m > 14.5 ? 0.012 : 0.025) * (gr - Nl * dot(gr, Nl)) / e.x); ao *= 0.8 + 0.4 * c0; }
  // into the world's frame
  vec3 Nw = gMan ? Nl * gRM : Nl * gBM;
  vec3 col = pbr(alb, F0, rough, metal, Nw, V, sh, ao);
  float coat = m > 11.5 && m < 12.5 && rough < 0.5 ? 1.0 : m > 2.5 && m < 3.5 ? 1.0 - mud : 0.0;            // the helmet's gloss and the tank's paint: a clear skin over the colour, which mirrors the evening sharply
  if (coat > 0.0) { vec3 H = normalize(uSun + V); float nv = max(dot(Nw, V), 0.0), Fc = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
    col += coat * Fc * (envAt(reflect(rd, Nw), 0.03) * ao + sunCol() * min(ggx(max(dot(Nw, H), 0.0), 0.05), 400.0) * 0.25 * max(dot(Nw, uSun), 0.0) * sh / max(nv, 0.2)) * 0.6; }
  bool worn = gMan || (m > 9.5 && m < 16.5) || m > 27.5;                                                   // (what he wears: wool, denim, canvas, leather)
  col += mix(alb + F0 * metal, vec3(0.3, 0.28, 0.25), 0.3) / PI * sunCol() * gRimSh * rimK(Nw, V, rd) * (worn ? 1.3 : 0.5);   // the low sun behind him: his outline lit, the fuzz of the wool and the dust on everything, which let it past the edge
  if (m > 17.5 && m < 18.5) col += vec3(0.5, 0.01, 0.005) * (0.6 + 2.4 * gLampK);                        // the tail lamp, lit (it shows more as the light goes)
  if (m > 8.5 && m < 9.5) col += vec3(1.0, 0.88, 0.66) * gLampK * 7.0 * smoothstep(0.2, 0.8, dot(V, gLampF));   // the headlamp, seen from in front
  return col;
}
`;
