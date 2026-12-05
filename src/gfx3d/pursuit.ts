// The pursuit in XG graphics, for the 3D engine (engine.ts): two spacecraft a few hundred metres to two thousand
// kilometres apart in low orbit, over the Earth. It is the SCENE program with its own main(): the planet, the air, the
// clouds, the sea, the stars and the sun come from there unchanged; this adds Rocket Lab's Pioneer at the origin, a
// second spacecraft at uTgt (a point of light when it is too far to make out), and the gas of their thrusters.
//
// Pioneer is drawn from photographs of the VICTUS HAZE spacecraft in Rocket Lab's cleanroom (refs pursuit-03, -04 in
// the reference sheet): a dark propulsion section with the separation ring under it, an octagonal bus wrapped in
// crinkled gold blanket, white boxes and an instrument tube on its top deck, and one tall dark solar panel standing up
// at one side. Sizes are estimated from the photographs. Where the panel goes in orbit is not published: it stays as
// photographed. The camera tube stands in for Argus; its real shape has not been shown. The targets are nobody's in
// particular (Rocket Lab has not said whose they were): one a box with two long solar wings, as the satellite in the
// published Argus image has; the other a white hexagonal bus with one wing and a dish. No markings on either.
//
// Units: metres from Pioneer, body axes for each craft (+y up, +x the way it looks); the planet in km, as elsewhere.
import { SCENE } from './shaders';

const CODE = /* glsl */ `
uniform vec3 uTgt;        // the target, metres from Pioneer
uniform mat3 uTgtM;       // its axes (columns: x, y, z in the world)
uniform vec4 uTgtK;       // kind (1 two wings, 2 one wing and a dish), its thruster (0..1), its wings' angle, 1 through Argus
uniform vec4 uJet;        // Pioneer's thrust: the way the gas goes (world), how hard (0..1; above 1 the main burn)

float sdOct2(vec2 p, float r){ const vec3 k = vec3(-0.9238795325, 0.3826834323, 0.4142135623); p = abs(p); p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy; p -= 2.0 * min(dot(vec2(-k.x, k.y), p), 0.0) * vec2(-k.x, k.y); p -= vec2(clamp(p.x, -k.z * r, k.z * r), r); return length(p) * sign(p.y); }
float sdHex2(vec2 p, float r){ const vec3 k = vec3(-0.866025404, 0.5, 0.577350269); p = abs(p); p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy; p -= vec2(clamp(p.x, -k.z * r, k.z * r), r); return length(p) * sign(p.y); }
float prism(float d2, float y, float h){ vec2 w = vec2(d2, abs(y) - h); return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)); }
float cylX(vec3 p, float r, float h){ return sdCyl(p.yxz, r, h); }
#define PU(m) { if (d < r.x) r = vec2(d, m); }

// ---------------------------------------------------------------- Pioneer (body: +y up from the deck, +x the camera's way)
vec2 mapPioneer(vec3 p){
  vec2 r = vec2(1e9, 0.0); float d;
  float rr = length(p.xz);
  d = max(rr - mix(0.47, 0.57, smoothstep(-0.6, -0.14, p.y)), abs(p.y + 0.36) - 0.24) * 0.95; PU(6.0)            // the propulsion section: a dark drum, flaring to the deck
  d = max(abs(rr - 0.41) - 0.025, abs(p.y + 0.64) - 0.045); PU(3.0)                                           // the separation ring under it
  { vec3 q = vec3(abs(p.x) - 0.37, p.y + 0.36, abs(p.z) - 0.37); d = sdCyl(q, 0.1, 0.14) - 0.035; PU(3.0) }   // four tanks between the posts
  d = prism(sdOct2(p.xz, 0.63), p.y + 0.1, 0.024) - 0.004; PU(3.0)                                            // the deck
  float bus = prism(sdOct2(p.xz, 0.52), p.y - 0.2, 0.27);
  d = bus - 0.02 - 0.03 * textureLod(uN3, p * 1.9, 0.0).r - 0.01 * textureLod(uN3, p * 6.0 + 0.4, 0.0).g; PU(1.0)   // the bus, in gold blanket, billowing, with its creases
  d = prism(sdOct2(p.xz, 0.5), p.y - 0.485, 0.006); PU(4.0)                                                   // the top deck, the blanket wrapping its rim
  { float a = atan(p.z, p.x), s = 6.2831853 / 8.0; a = mod(a + s * 0.5, s) - s * 0.5; vec2 q = length(p.xz) * vec2(cos(a), sin(a));
    d = sdBox(vec3(q.x - mix(0.49, 0.58, smoothstep(-0.6, -0.14, p.y)), p.y + 0.36, q.y), vec3(0.018, 0.23, 0.018)); PU(3.0) }   // eight struts down the drum
  d = sdBox(p - vec3(-0.2, 0.57, 0.16), vec3(0.17, 0.075, 0.13)) - 0.01; PU(4.0)                              // avionics boxes, white
  d = sdBox(p - vec3(-0.18, 0.56, -0.2), vec3(0.12, 0.06, 0.1)) - 0.008; PU(2.0)
  d = sdBox(p - vec3(0.3, 0.535, 0.3), vec3(0.07, 0.04, 0.07)) - 0.006; PU(4.0)
  { vec3 q = p - vec3(0.12, 0.71, -0.02); float tube = cylX(q, 0.16, 0.3); d = max(tube, -cylX(q - vec3(0.3, 0.0, 0.0), 0.13, 0.06)) - 0.005; PU(12.0)   // the camera's tube, its sunshade cut back
    d = cylX(q - vec3(0.2, 0.0, 0.0), 0.132, 0.008); PU(8.0)                                                  // the glass at the back of the shade
    d = sdBox(q - vec3(-0.05, -0.12, 0.0), vec3(0.16, 0.05, 0.09)); PU(3.0) }                                 // its mount
  { vec3 q = vec3(p.x + 0.38, p.y - 0.62, abs(p.z) - 0.22); q.xy = mat2(0.87, 0.5, -0.5, 0.87) * q.xy; d = max(sdCyl(q, 0.05, 0.07), -sdCyl(q - vec3(0.0, 0.05, 0.0), 0.04, 0.05)); PU(6.0) }   // two star trackers, looking up and back
  { vec3 q = p - vec3(0.0, 1.02, -0.6); d = sdBox(q, vec3(0.46, 0.7, 0.012)); PU(5.0)                          // the solar panel, standing up at one side
    d = max(sdBox(q, vec3(0.48, 0.72, 0.02)), -sdBox(q, vec3(0.46, 0.7, 0.05))); PU(3.0)
    d = sdBox(p - vec3(0.0, 0.42, -0.6), vec3(0.06, 0.1, 0.03)); PU(3.0) }                                    // its hinge
  { vec2 q = abs(p.xz); vec3 n = vec3(q.x - 0.44, p.y + 0.15, q.y - 0.44); d = max(sdCone(n, 0.05, 0.035, 0.015), -sdCone(n + vec3(0.0, 0.01, 0.0), 0.05, 0.03, 0.01)); PU(7.0) }   // thrusters at the deck's corners
  d = sdCyl(p - vec3(0.32, -0.66, 0.0), 0.02, 0.07); PU(3.0)                                                  // an antenna stub
  return r;
}
// ---------------------------------------------------------------- the targets (body: +y up, wings along z)
vec2 mapTarget(vec3 p){
  vec2 r = vec2(1e9, 0.0); float d; float ca = cos(uTgtK.z), sa = sin(uTgtK.z);
  if (uTgtK.x < 1.5) {
    d = sdBox(p, vec3(0.55, 0.6, 0.48)) - 0.02; PU(12.0)                                                       // a box in silver blanket
    d = sdBox(p - vec3(0.0, 0.0, 0.0), vec3(0.4, 0.62, 0.49)); if (abs(p.z) > 0.46 && d < r.x) r = vec2(d, 6.0);   // radiators down its sides
    d = sdCyl(vec3(p.x, abs(p.z) - 0.6, p.y).xzy * vec3(1.0, 1.0, 1.0), 0.03, 0.12); PU(3.0)
    { vec3 q = vec3(p.x, p.y, abs(p.z) - 2.2); q.xy = mat2(ca, -sa, sa, ca) * q.xy; d = sdBox(q, vec3(0.6, 0.01, 1.45)); PU(5.0)   // two wings, turned to the sun
      d = max(sdBox(q, vec3(0.62, 0.016, 1.47)), -sdBox(q, vec3(0.6, 0.05, 1.45))); PU(3.0)
      d = sdBox(q - vec3(0.0, 0.0, -1.55), vec3(0.03, 0.03, 0.12)); PU(3.0) }
    { vec3 q = p - vec3(0.72, 0.15, 0.0); float s = length(q - vec3(0.55, 0.0, 0.0)) - 0.62; d = max(abs(s) - 0.012, q.x - 0.12); d = max(d, -q.x - 0.2); PU(4.0)   // a dish on the front
      d = sdSeg(q, vec3(-0.15, 0.0, 0.0), vec3(0.3, 0.0, 0.0)) - 0.015; PU(3.0) }
    d = sdCyl(p - vec3(-0.25, 0.68, 0.2), 0.08, 0.08); PU(6.0)                                                 // a sensor on the top
    d = sdBox(p - vec3(0.2, 0.66, -0.25), vec3(0.12, 0.06, 0.1)); PU(4.0)
  } else {
    d = prism(sdHex2(p.xz, 0.66), p.y, 0.8) - 0.015; PU(4.0)                                                   // a white hexagonal bus
    d = prism(sdHex2(p.xz, 0.68), p.y - 0.15, 0.22); PU(1.0)                                                   // a band of gold blanket
    d = prism(sdHex2(p.xz, 0.7), p.y + 0.82, 0.04); PU(3.0)                                                    // its base ring
    { vec3 q = p - vec3(0.0, 1.05, 0.0); q.xy = mat2(0.94, -0.34, 0.34, 0.94) * q.xy; float s = length(q - vec3(0.0, 0.85, 0.0)) - 1.05; d = max(max(abs(s) - 0.015, q.y - 0.32), -q.y - 0.05); PU(4.0)   // a big dish on top
      d = sdSeg(q, vec3(0.0, -0.25, 0.0), vec3(0.0, 0.5, 0.0)) - 0.02; PU(3.0) }
    d = sdSeg(p, vec3(0.0, 0.0, -0.66), vec3(0.0, 0.0, -1.5)) - 0.03; PU(3.0)                                   // the wing's boom
    { vec3 q = p - vec3(0.0, 0.0, -3.4); q.xy = mat2(ca, -sa, sa, ca) * q.xy; d = sdBox(q, vec3(0.62, 0.01, 1.9)); PU(5.0)
      d = max(sdBox(q, vec3(0.64, 0.016, 1.92)), -sdBox(q, vec3(0.62, 0.05, 1.9))); PU(3.0) }
    { vec3 q = p - vec3(-0.55, -0.62, 0.32); d = max(sdCone(q.yxz * vec3(-1.0, 1.0, 1.0), 0.08, 0.06, 0.025), 0.0); PU(7.0) }   // its thruster
  }
  return r;
}
vec2 mapAll(vec3 p){ vec2 a = mapPioneer(p * uBody), b = mapTarget((p - uTgt) * uTgtM); return a.x < b.x ? a : b; }
vec3 nAll(vec3 p, float e){ vec2 k = vec2(e, 0.0); return normalize(vec3(mapAll(p + k.xyy).x - mapAll(p - k.xyy).x, mapAll(p + k.yxy).x - mapAll(p - k.yxy).x, mapAll(p + k.yyx).x - mapAll(p - k.yyx).x)); }
float shadowAll(vec3 p, vec3 l){ float r = 1.0, t = 0.02; for (int i = 0; i < 28; i++) { float d = mapAll(p + l * t).x; r = min(r, 12.0 * d / t); t += clamp(d, 0.02, 0.6); if (r < 0.01 || t > 9.0) break; } return clamp(r, 0.0, 1.0); }
float occAll(vec3 p, vec3 n){ float o = 0.0, s = 1.0; for (int i = 1; i <= 4; i++) { float h = 0.03 * float(i * i); o += (h - mapAll(p + n * h).x) * s; s *= 0.6; } return clamp(1.0 - 2.2 * o, 0.0, 1.0); }

/** The light of the Earth below, on a surface facing n: the dayside under a low sun, as seen from orbit. */
vec3 earthshine(vec3 n){ float k = max(-n.y, 0.0) * 0.6 + 0.25; return vec3(0.32, 0.42, 0.6) * SUN * 0.045 * k * gDay; }

/** A craft's surface: gold and silver blanket, white paint, solar cells, black, metal, glass. */
vec3 shadeCraft(vec3 p, vec3 rd, float m, vec3 lp, bool tg){
  vec3 N = nAll(p, max(0.0012, 1.2 * uTan / uRes.y * length(p - uCam))), V = -rd;
  vec3 base = vec3(0.5); float rough = 0.4, metal = 0.0, coat = 0.0;
  float n1 = textureLod(uN3, lp * 2.3, 0.0).r, n2 = textureLod(uN3, lp * 7.0 + 0.3, 0.0).g;
  if (m < 1.5) {                                                       // gold blanket: crinkled, a mirror in patches
    vec3 c1 = textureLod(uN3, lp * vec3(3.5, 2.2, 3.5) + 0.7, 0.0).rgb, c2 = textureLod(uN3, lp * 8.0 + 0.2, 0.0).gbr;   // hand-sized facets of crumpled film
    N = normalize(N + (c1 - 0.5) * 0.3 + (c2 - 0.5) * 0.12);
    base = vec3(1.0, 0.70, 0.26) * (0.92 + 0.12 * n1); metal = 1.0; rough = 0.28 + 0.2 * c2.r;
  } else if (m < 2.5 || m > 11.5) {                                    // silver blanket and bare tanks
    if (m > 11.5) N = normalize(N + (vec3(n1, n2, textureLod(uN3, lp * 2.7 + 0.2, 0.0).b) - 0.5) * 0.4);
    base = vec3(0.86, 0.87, 0.9) * (0.85 + 0.2 * n2); metal = 1.0; rough = 0.2 + 0.18 * n1;
  } else if (m < 3.5) { base = vec3(0.62, 0.63, 0.66); metal = 1.0; rough = 0.45; }                       // aluminium
  else if (m < 4.5) { base = vec3(0.8, 0.81, 0.82) * (0.92 + 0.12 * n1); rough = 0.5; coat = 0.3;      // white paint, and on the target its panels' seams
    if (tg) base *= 1.0 - 0.1 * step(0.47, max(abs(fract(lp.y * 2.5) - 0.5), abs(fract(atan(lp.z, lp.x) * 0.955) - 0.5))); }
  else if (m < 5.5) {                                                  // solar cells under cover glass
    vec3 lq = lp * 10.0; vec2 g = abs(fract(abs(N.y) > 0.5 || abs(N.z) > 0.5 ? (abs(N.y) > 0.5 ? lq.xz : lq.xy) : lq.yz) - 0.5);
    base = vec3(0.016, 0.026, 0.075) * (1.0 - 0.55 * step(0.45, max(g.x, g.y))); rough = 0.12; coat = 1.0;
    if (tg) { vec3 nt = N * uTgtM, wn = vec3(-sin(uTgtK.z), cos(uTgtK.z), 0.0);                   // a target's wing from behind: bare substrate, ribbed
      if (abs(dot(nt, wn)) > 0.7 && dot(nt, wn) < 0.0) { base = vec3(0.30, 0.31, 0.33) * (0.85 + 0.15 * step(0.1, abs(fract(lp.z * 2.0) - 0.5))); rough = 0.6; coat = 0.0; } }
  } else if (m < 6.5) { base = vec3(0.035, 0.036, 0.04) * (0.8 + 0.4 * n1); rough = 0.55; }                 // black, dark grey structure
  else if (m < 7.5) { base = vec3(0.45, 0.42, 0.4); metal = 1.0; rough = 0.3; }                          // nozzles
  else { base = vec3(0.02, 0.03, 0.05); rough = 0.05; coat = 1.0; }                                      // glass
  float sh = shadowAll(p + N * 0.01, uSun), ao = occAll(p, N);
  vec3 sunC = sunT(uAlt, 1.0) * SUN, H = normalize(uSun + V);
  float nl = dot(N, uSun), nv = max(dot(N, V), 0.03), nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0);
  vec3 F0 = mix(vec3(0.04), base, metal), F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  float gl = uTgtK.w > 0.5 ? 3.0 : 1.0;                                                                 // through Argus the glints bloom
  vec3 col = (base * (1.0 - metal) / PI + gl * F * min(ggx(nh, rough), 80.0) * 0.25 / max(nv, 0.2)) * max(nl, 0.0) * sh * sunC;
  col += gl * coat * (0.04 + 0.96 * pow(1.0 - vh, 5.0)) * min(ggx(nh, 0.06), 400.0) * 0.25 / max(nv, 0.2) * max(nl, 0.0) * sh * sunC;
  bool blanket = m < 1.5 || m > 11.5;
  vec3 R = reflect(rd, N), e = env(normalize(mix(R, N, blanket ? 0.45 : rough * rough)));                 // the Earth and space, mirrored
  if (blanket) { e = mix(vec3(dot(e, vec3(0.3, 0.6, 0.1))), e, 0.35); col += base * 0.2 * max(nl, 0.0) * sh * sunC; }   // crumpled film: a blurred, warm mirror and a broad second lobe
  col += e * mix(vec3((0.05 + 0.95 * pow(1.0 - nv, 5.0)) * coat), F0 + (1.0 - F0) * pow(1.0 - nv, 5.0), metal) * (1.0 - rough * 0.6) * ao;
  col += base * (1.0 - metal * 0.7) * earthshine(N) * ao * (tg ? 2.0 : 1.0);                                                  // the dayside lights everything from below
  col += base * (1.0 - metal) * vec3(0.5, 0.6, 0.8) * SUN * 0.004 * ao;                                    // and a little of the rest of the sky
  return col;
}

/** Gas from a thruster: a cone from o along d, length L, lit by the sun. Returns colour and cover. */
vec4 gas(vec3 ro, vec3 rd, float tMax, vec3 o, vec3 d, float L, float r0, float k, vec3 tint){
  if (k < 0.002) return vec4(0.0);
  vec3 w = ro - o; float b = dot(rd, d), c = dot(w, d), den = 1.0 - b * b;
  float t = den > 1e-5 ? (b * c - dot(w, rd)) / den : 0.0; t = clamp(t, 0.0, tMax);
  float s = clamp(dot(ro + rd * t - o, d), 0.0, L), dist = length(ro + rd * t - (o + d * s));
  float rad = r0 + s * 0.42, f = exp(-dist * dist / (rad * rad)) * exp(-s / (L * 0.45)) * smoothstep(0.0, 0.04, s);
  float a = clamp(f * k * 0.9 * r0 / rad, 0.0, 0.95);
  return vec4(tint * a, a);
}
`;

const MAIN = /* glsl */ `
void main(){
  Rc = RG + uAlt; Cc = vec3(0.0, -Rc, 0.0); gDay = smoothstep(-0.14, 0.04, uSun.y) * 0.985 + 0.015;
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 rd = normalize(uCamM * vec3(pc * uTan, 1.0));
  float jit = ign(gl_FragCoord.xy, uFrame), jit2 = ign(gl_FragCoord.yx + 17.0, uFrame);
  float px = 2.0 * uTan / uRes.y;                                              // the angle one pixel covers
  // ---- the two craft
  float tV = 1e9, mV = 0.0; vec3 lpV = vec3(0.0);
  { vec2 b = sphere(uCam, rd, uBody * vec3(0.0, 0.25, 0.0), 1.9);
    if (b.y > 0.0) { float t = max(b.x, 0.0); for (int i = 0; i < 110; i++) { vec2 d = mapPioneer((uCam + rd * t) * uBody); if (d.x < px * t * 0.6 + 0.0002) { tV = t; mV = d.y; lpV = (uCam + rd * t) * uBody; break; } t += d.x * 0.8; if (t > b.y) break; } } }
  float dT = length(uTgt - uCam), span = uTgtK.x < 1.5 ? 3.75 : 5.4;
  bool resolved = span / dT > px * 1.5;
  if (resolved) {
    vec2 b = sphere(uCam, rd, uTgt, span + 0.3);
    if (b.y > 0.0 && b.x < tV) { float t = max(b.x, 0.0); for (int i = 0; i < 110; i++) { vec2 d = mapTarget((uCam + rd * t - uTgt) * uTgtM); if (d.x < px * t * 0.6 + 0.0002) { if (t < tV) { tV = t; mV = d.y + 100.0; lpV = (uCam + rd * t - uTgt) * uTgtM; } break; } t += d.x * 0.9; if (t > b.y) break; } }
  }
  // ---- the planet, its cloud and its air
  vec2 g = shellCam(rd, 0.0); float tP = g.x > 0.0 ? g.x : 1e9;
  vec3 col; float depth = 3000.0;
  if (tP < 1e8) { col = ocean(rd * tP, rd, tP); depth = min(tP, 2900.0); }
  else {
    col = stars(rd) * 1.8 * smoothstep(0.03, 0.15, uTan);                     // a long lens shows no stars
    float sd = dot(rd, uSun); col += vec3(1.0, 0.96, 0.9) * SUN * 220.0 * smoothstep(0.99994, 0.99998, sd);
  }
  float tC; vec4 cl = clouds(rd, tP, jit, tC);
  col = col * cl.a + cl.rgb;
  float tEnd = mix(tC, tP, cl.a); if (cl.a < 0.5) depth = min(tC, 2900.0);
  vec3 L, T; scatter(vec3(0.0), rd, tEnd, jit2, uAtmN, L, T);
  col = col * T + L;
  // ---- a target too far to make out: a point of sunlight, brighter when the sun is behind the camera
  if (!resolved && dT < 4e6) {
    vec3 dir = (uTgt - uCam) / dT; float a = acos(clamp(dot(rd, dir), -1.0, 1.0)) / px;
    vec2 ge = shellCam(dir, 0.0); bool hidden = ge.x > 0.0 && ge.x * 1000.0 < dT;
    if (!hidden) { float ph = min(1.8 * (0.55 + 0.45 * dot(uSun, -dir)), 1.0), mag = clamp(pow(span * 260.0 / dT, 1.3), 0.03, 1.0);
      col += vec3(1.0, 0.97, 0.9) * SUN * (exp(-a * a * 0.9) * 9.0 + exp(-a * 0.55) * 0.18) * mag * ph; }
  }
  // ---- the craft over the world
  if (tV < 1e8) {
    col = shadeCraft(uCam + rd * tV, rd, mV > 99.0 ? mV - 100.0 : mV, lpV, mV > 99.0); depth = -tV;
  }
  // ---- the gas of the thrusters: Pioneer's, and the target's when it moves
  float tLim = tV < 1e8 ? tV : 1e5;
  vec3 sunC = sunT(uAlt, 1.0) * SUN;
  if (uJet.w > 0.002) {
    vec3 jd = normalize(uJet.xyz); bool main = uJet.w > 1.0; vec3 jo = main ? uBody * vec3(0.0, -0.7, 0.0) : jd * 0.62 + uBody * vec3(0.0, 0.1, 0.0);
    float k = min(uJet.w, 1.0);
    vec4 gs = gas(uCam, rd, tLim, jo, jd, main ? 3.2 : 1.3, main ? 0.07 : 0.035, k * (main ? 1.0 : 0.8), main ? vec3(1.0, 0.82, 0.62) * sunC * 0.03 + vec3(1.0, 0.55, 0.25) * SUN * 0.08 : sunC * 0.05 + vec3(0.6, 0.75, 1.0) * SUN * 0.004);
    col = col * (1.0 - gs.a * 0.5) + gs.rgb;
    if (main) { float a = acos(clamp(dot(rd, normalize(jo - uCam)), -1.0, 1.0)) / px; col += vec3(1.0, 0.7, 0.4) * SUN * 0.4 * exp(-a * 0.35) * k; }   // the bright throat of the nozzle
  }
  if (uTgtK.y > 0.002 && resolved) {
    vec3 jd = uTgtM * vec3(uTgtK.x < 1.5 ? -1.0 : 0.0, uTgtK.x < 1.5 ? 0.0 : -1.0, 0.0), jo = uTgt + jd * 0.8;
    vec4 gs = gas(uCam, rd, tLim, jo, jd, 9.0, 0.12, uTgtK.y, sunC * 0.035 + vec3(1.0, 0.6, 0.3) * SUN * 0.05); col = col * (1.0 - gs.a * 0.5) + gs.rgb;
  }
  o = vec4(min(col, vec3(30000.0)), depth);
}`;

/** The pursuit's fragment shader: the SCENE program's library with this main(). */
export const PURSUIT = SCENE.replace(/void main\(\)\{[\s\S]*$/, CODE + MAIN);
