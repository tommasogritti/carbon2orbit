// Feed the Line in XG: the factory hall (src/floor/set.ts), its solids handed over in a texture and traced exactly.
// The view never moves, so the hall that stands still is path-traced once, a sample at a time, into layers of light
// (the high-bay lamps, the daylight through the roller door, the lamps in the rooms), and the frame adds those up at
// whatever each light is at now. Only what moves is traced live, against the stored depths: it takes its light from
// the same lamps and gives the hall back its shadow, its reflection in the floor and its own lights.
import { AHEAD, CX, CY, K, RIGHT, UP } from '../floor/view';
import { HALL } from '../floor/set';
const v3 = (a: number[]) => `vec3(${a.map((x) => x.toFixed(6)).join(',')})`;
const COMMON = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
out vec4 o;
uniform vec2 uRes; uniform sampler2D uStatT, uSignT, uN2; uniform vec2 uStatN; uniform vec4 uLane[8]; uniform float uFrame;
const vec3 R3 = ${v3(RIGHT)}, U3 = ${v3(UP)}, F3 = ${v3(AHEAD)}; const float PI = 3.14159265, X0 = ${HALL.x0.toFixed(2)};
uint sd; void seed(uvec2 p, uint f){ sd = p.x * 1973u + p.y * 9277u + f * 26699u + 1u; sd = (sd ^ (sd >> 16)) * 0x45d9f3bu; }
float rnd(){ sd = sd * 747796405u + 2891336453u; uint w = ((sd >> ((sd >> 28) + 4u)) ^ sd) * 277803737u; return float((w >> 22) ^ w) / 4294967296.0; }
float h21(vec2 p){ uvec2 q = uvec2(ivec2(floor(p)) + 70000); uint h = q.x * 374761393u ^ q.y * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float(h ^ (h >> 16)) / 4294967296.0; }
vec3 view(vec2 uv){ return R3 * ((uv.x - 0.5) * ${(320 / K).toFixed(6)} + ${CX.toFixed(4)}) + U3 * ((uv.y - 0.5) * ${(180 / K).toFixed(6)} + ${CY.toFixed(4)}) - F3 * 60.0; }
vec4 T(sampler2D s, int i){ return texelFetch(s, ivec2(i % 1024, i / 1024), 0); }
struct Hit { float t; vec3 n; vec3 c; vec3 h; vec3 col; float m; vec4 uv; float glass; };
// the nearest solid of a list along a ray (groups in boxes first, four texels a solid after them)
void hits(sampler2D S, int ng, vec3 ro, vec3 rd, inout Hit H, bool any){
  vec3 inv = 1.0 / (rd + step(abs(rd), vec3(1e-7)) * 1e-6);
  for (int g = 0; g < ng; g++) {
    vec4 A = T(S, g * 2), B = T(S, g * 2 + 1); vec3 a = (A.xyz - ro) * inv, b = (B.xyz - ro) * inv, lo = min(a, b), hi = max(a, b);
    float t0 = max(max(lo.x, lo.y), lo.z), t1 = min(min(hi.x, hi.y), hi.z); if (t1 < max(t0, 0.0) || t0 > H.t) continue;
    int s = int(A.w), n = int(B.w);
    for (int k = 0; k < n; k++) {
      int q = s + k * 4; vec4 P = T(S, q), Q = T(S, q + 1), C = T(S, q + 2); vec3 p = ro - P.xyz, d = rd; float sy = 0.0, cy = 1.0;
      if (C.w != 0.0) { sy = sin(C.w); cy = cos(C.w); p.xz = vec2(p.x * cy + p.z * sy, -p.x * sy + p.z * cy); d.xz = vec2(d.x * cy + d.z * sy, -d.x * sy + d.z * cy); }
      float t = -1.0; vec3 nn;
      if (P.w < 0.5) { vec3 m = 1.0 / (d + step(abs(d), vec3(1e-7)) * 1e-6), nk = m * p, kk = abs(m) * Q.xyz, x = -nk - kk, y = -nk + kk; float tn = max(max(x.x, x.y), x.z), tf = min(min(y.x, y.y), y.z); if (tn > tf || tn < 1e-4) continue; t = tn; nn = -sign(d) * step(x.yzx, x.xyz) * step(x.zxy, x.xyz); }
      else if (P.w > 3.5) { vec3 a = p / Q.xyz, b = d / Q.xyz; float A2 = dot(b, b), B2 = dot(a, b), D = B2 * B2 - A2 * (dot(a, a) - 1.0); if (D < 0.0) continue; t = (-B2 - sqrt(D)) / A2; if (t < 1e-4) continue; nn = normalize((p + d * t) / (Q.xyz * Q.xyz)); }
      else {
        vec3 a = P.w < 1.5 ? p : P.w < 2.5 ? p.yzx : p.zxy, b = P.w < 1.5 ? d : P.w < 2.5 ? d.yzx : d.zxy; float L = P.w < 1.5 ? Q.x : P.w < 2.5 ? Q.y : Q.z, r = P.w < 1.5 ? Q.y : P.w < 2.5 ? Q.z : Q.x; vec3 w;
        float A2 = dot(b.yz, b.yz), B2 = dot(a.yz, b.yz), D = B2 * B2 - A2 * (dot(a.yz, a.yz) - r * r); if (D < 0.0) continue; float tc = A2 > 1e-9 ? (-B2 - sqrt(D)) / A2 : -1.0;
        if (tc > 1e-4 && abs(a.x + b.x * tc) <= L) { t = tc; w = vec3(0.0, (a.yz + b.yz * tc) / r); }
        else { if (abs(b.x) < 1e-7) continue; float tk = (-sign(b.x) * L - a.x) / b.x; vec2 e = a.yz + b.yz * tk; if (tk < 1e-4 || dot(e, e) > r * r) continue; t = tk; w = vec3(-sign(b.x), 0.0, 0.0); }
        nn = P.w < 1.5 ? w : P.w < 2.5 ? w.zxy : w.yzx;
      }
      if (t < 0.0 || t >= H.t) continue;
      if (abs(Q.w - 4.0) < 0.5) { H.glass = H.glass > 0.0 ? min(H.glass, t) : t; continue; }
      H.t = t; H.m = Q.w; if (any) return;
      H.n = vec3(nn.x * cy - nn.z * sy, nn.y, nn.x * sy + nn.z * cy); H.c = P.xyz; H.h = Q.xyz; H.col = C.xyz; H.uv = T(S, q + 3);
    }
  }
}
Hit fresh(float tmax){ return Hit(tmax, vec3(0.0, 1.0, 0.0), vec3(0.0), vec3(1.0), vec3(0.0), -1.0, vec4(0.0), 0.0); }
struct Surf { vec3 alb; float F0, rough, emit; };
float n2(vec2 p){ return texture(uN2, p / 8.0).r; }
Surf floorS(vec3 p){
  Surf s = Surf(vec3(0.44, 0.455, 0.45), 0.08, 0.09, 0.0); float wear = n2(p.xz * 0.55), fine = n2(p.xz * 3.1 + 4.0);
  if (p.x < X0) { s.alb = vec3(0.3, 0.3, 0.29) * (0.8 + 0.4 * fine); s.F0 = 0.02; s.rough = 0.7; return s; }
  if (p.z < -9.2 && p.z > -13.4 && p.x > 0.0 && p.x < 12.2) { s.alb = vec3(0.40, 0.052, 0.027); s.rough = 0.08 + 0.08 * wear; return s; } /* Rosie's own red floor */
  float d = 1e9, along = 0.0; for (int i = 0; i < 8; i++) { vec4 l = uLane[i]; if (l.x > 900.0) continue; vec2 q = vec2(max(max(l.x - p.x, p.x - l.z), 0.0), max(max(l.y - p.z, p.z - l.w), 0.0)); float e = length(q); if (e < d) { d = e; along = abs(l.x - l.z) < 0.01 ? p.x - l.x : p.z - l.y; } }
  if (d < 1.35) { s.alb = d > 1.22 ? vec3(0.17, 0.018, 0.012) : vec3(0.40, 0.052, 0.027); float tyre = smoothstep(0.1, 0.03, abs(abs(along) - 0.42)) * smoothstep(0.35, 0.75, fine * 0.6 + wear * 0.6); s.alb = mix(s.alb, vec3(0.1, 0.012, 0.012), 0.4 * tyre); s.rough = 0.04 + 0.07 * wear + 0.2 * tyre; s.F0 = 0.11; }
  else { vec2 j = abs(mod(p.xz + 500.0, 5.0) - 2.5); if (min(j.x, j.y) < 0.016) { s.alb = vec3(0.26); s.rough = 0.5; } s.alb *= 0.96 + 0.07 * wear; s.rough = 0.07 + 0.05 * wear + 0.03 * fine;
    if (abs(p.z) < 1.75 && abs(p.x) < 9.6 && (abs(p.z) > 1.65 || abs(p.x) > 9.5)) s.alb = vec3(0.62, 0.4, 0.03) * (0.85 + 0.25 * fine); }
  return s;
}
Surf surf(Hit h, vec3 p){
  Surf s = Surf(h.col, 0.0, 0.9, 0.0); vec3 q = p - h.c, n = h.n; float m = h.m;
  if (m < 0.5) { s.F0 = 0.02; s.rough = 0.75; if (h.h.x > 20.0 && n.z > 0.5 && abs(fract((p.x + 500.0) / 1.2) - 0.5) > 0.49) s.alb *= 0.7; s.alb *= 0.94 + 0.1 * n2(p.xy * 0.7 + p.z); }
  else if (m < 1.5) { s.F0 = 0.045; s.rough = 0.16 + 0.1 * n2(p.xz * 2.0 + p.y); }
  else if (m < 2.5) { s.F0 = 0.6; s.rough = 0.2 + 0.16 * n2(p.xy * vec2(0.8, 5.0) + p.z); }
  else if (m < 3.5) { // carbon: wound at an angle, under resin
    float a = atan(q.y, q.z) * h.h.y; vec2 w = vec2(p.x * 0.8 + a, p.x * 0.8 - a) / 0.11, f = fract(w); float t = mod(floor(w.x) + floor(w.y), 2.0); s.alb *= mix(1.0, 0.8 + 0.4 * mix(f.x, f.y, t), clamp(uRes.y / 1400.0 - 0.3, 0.0, 1.0)); s.F0 = 0.055; s.rough = 0.3; }
  else if (m < 5.5) { s.emit = 1.0; }
  else if (m < 6.5) { s.F0 = 0.03; s.rough = 0.3; s.alb = vec3(0.05, 0.05, 0.06); if (n.z > 0.5) { vec2 u = vec2(q.x / h.h.x, -q.y / h.h.y) * 0.5 + 0.5; s.alb = pow(texture(uSignT, mix(h.uv.xy, h.uv.zw, u)).rgb, vec3(2.2)); } }
  else if (m < 7.5) { if (n.y > 0.5) { s.alb = vec3(0.1); return s; } vec2 b = vec2(abs(n.x) > 0.5 ? p.z : p.x, p.y) / vec2(0.27, 0.25), f = fract(b); float r = h21(b);
    if (f.x < 0.09 || f.y < 0.14) { s.alb = vec3(0.02); return s; } int i = int(r * 8.0); vec3 c = i == 0 ? vec3(0.72, 0.73, 0.74) : i == 1 ? vec3(0.6, 0.62, 0.64) : i == 2 ? vec3(0.05, 0.16, 0.42) : i == 3 ? vec3(0.55, 0.05, 0.03) : i == 4 ? vec3(0.66) : i == 5 ? vec3(0.08) : i == 6 ? vec3(0.7, 0.5, 0.05) : vec3(0.75);
    s.alb = c * (f.y > 0.72 ? 0.3 : f.y < 0.4 && f.x > 0.3 && f.x < 0.75 ? 1.15 : 0.85); s.F0 = 0.04; s.rough = 0.25; }
  else { float f = abs(fract(p.y * 7.0) - 0.5) * 2.0; s.alb *= 0.6 + 0.4 * f; s.F0 = 0.3; s.rough = 0.35; }
  return s;
}
// the lamps overhead, as a ray that gets up to them sees them: round high-bays on a grid, and pairs of tubes between
float lamps(vec2 p, float e){ vec2 f = abs(mod(p + vec2(600.0, 601.0), vec2(5.0, 4.5)) - vec2(2.5, 2.25)), g = abs(mod(p + vec2(602.5, 603.2), vec2(10.0, 9.0)) - vec2(5.0, 4.5)); e += 0.02;
  float a = smoothstep(0.45 + e, 0.45 - e, length(f)) , b = smoothstep(1.6 + e, 1.6 - e, g.x) * smoothstep(0.14 + e, 0.14 - e, g.y); return 0.22 + 22.0 * a + 11.0 * b; }
void basis(vec3 n, out vec3 a, out vec3 b){ a = abs(n.y) > 0.9 ? vec3(1, 0, 0) : normalize(vec3(n.z, 0.0, -n.x)); b = cross(n, a); }
vec3 cosine(vec3 n){ vec3 a, b; basis(n, a, b); float u = rnd(), f = 2.0 * PI * rnd(), r = sqrt(u); return normalize(a * (r * cos(f)) + b * (r * sin(f)) + n * sqrt(max(1.0 - u, 0.0))); }
vec3 rough(vec3 d, vec3 n, float r){ float a = r * r, u = rnd(), f = 2.0 * PI * rnd(), c = sqrt((1.0 - u) / (1.0 + (a * a - 1.0) * u)), s = sqrt(max(1.0 - c * c, 0.0)); vec3 x, y; basis(n, x, y); vec3 h = x * (s * cos(f)) + y * (s * sin(f)) + n * c, e = reflect(d, h); return dot(e, n) > 0.0 ? e : reflect(d, n); }
const vec3 SUN = vec3(-0.9645, 0.2358, 0.1286);   // low, a long way in through the door
`;

/** One sample of one layer of light over the still hall. uLayer: 0 the high-bays, 1 daylight with the door up, 2 the rooms' lamps; 10 the depth and the way each surface faces, 11 its colour. */
export const FLOOR_BAKE = COMMON + /* glsl */ `
uniform float uLayer;
bool clear(vec3 p, vec3 d, float t){ Hit h = fresh(t); hits(uStatT, int(uStatN.x), p, d, h, true); return h.m < 0.0 && (d.y >= 0.0 || -p.y / d.y > t); }
bool doorway(vec3 p, vec3 d){ if (d.x >= 0.0) return false; float t = (X0 - p.x) / d.x; if (t < 0.0) return false; vec3 q = p + d * t; return abs(q.z) < 3.0 && q.y < 4.6 && q.y > 0.0; }
vec3 lampRoom(vec3 p){ return p.x < -0.2 ? vec3(-5.3, 2.86, -11.2) : p.x < 12.45 ? vec3(6.1, 2.8, -11.2) : vec3(17.2, 2.86, -11.2); }
// the long lights over the line: the rocket's own
vec3 strip(vec3 p, vec3 n){ if (abs(p.z) > 6.0 || abs(p.x) > 14.0) return vec3(0.0); vec3 v = vec3(rnd() * 16.0 - 8.0, 6.0, rnd() * 0.3 - 0.15) - p; float d2 = dot(v, v); vec3 d = v / sqrt(d2); float cs = dot(n, d); return cs > 0.0 && d.y > 0.0 && clear(p, d, sqrt(d2)) ? vec3(1.0, 0.985, 0.95) * (34.0 * cs * d.y / d2) * smoothstep(6.0, 3.0, abs(p.z)) : vec3(0.0); }
// light arriving straight from this layer's lamps (over pi, so it multiplies a surface's colour)
uint pick0; vec3 direct(vec3 p, vec3 n){
  uint pick = pick0; pick0 = (pick0 + 7u) % 25u;
  if (uLayer < 0.5) {
    vec2 c = floor((p.xz + vec2(600.0, 601.0)) / vec2(5.0, 4.5)) + vec2(float(pick % 5u), float(pick / 5u)) - 2.0, r = vec2(sqrt(rnd()) * 0.45, rnd() * 2.0 * PI), l = c * vec2(5.0, 4.5) - vec2(600.0, 601.0) + vec2(2.5, 2.25) + r.x * vec2(cos(r.y), sin(r.y));
    vec3 v = vec3(l.x, 9.0, l.y) - p; float d2 = dot(v, v); vec3 d = v / sqrt(d2); float cs = dot(n, d); if (cs <= 0.0 || d.y <= 0.0 || abs(l.x) > 27.0 || l.y > 16.0 || l.y < -16.0) return strip(p, n);
    vec3 e = clear(p, d, sqrt(d2)) ? vec3(1.0, 0.965, 0.9) * (25.0 * 100.0 * 0.636 / PI * cs * d.y * d.y / d2) : vec3(0.0); return e + strip(p, n);
  }
  if (uLayer < 1.5) {
    vec3 e = vec3(0.0), s = normalize(SUN + (vec3(rnd(), rnd(), rnd()) - 0.5) * 0.03); float cs = dot(n, s);
    if (cs > 0.0 && (p.x < X0 || doorway(p, s)) && clear(p, s, p.x < X0 ? 40.0 : (p.x - X0 + 0.4) / -s.x)) e += vec3(16.0, 12.0, 7.6) * cs;
    if (p.x < X0) return e + vec3(0.9, 1.2, 1.7) * max(n.y, 0.0);
    vec3 q = vec3(X0, rnd() * 4.6, rnd() * 6.0 - 3.0), v = q - p; float d2 = max(dot(v, v), 0.2); vec3 d = v / sqrt(d2); float c2 = dot(n, d); if (c2 > 0.0 && clear(p, d, sqrt(d2) - 0.05)) e += vec3(3.4, 4.3, 5.6) * (27.6 / PI * c2 * max(-d.x, 0.0) / d2);
    return e;
  }
  vec3 q = lampRoom(p) + vec3((rnd() - 0.5) * 7.0, 0.0, (rnd() - 0.5) * 3.4), v = q - p; float d2 = max(dot(v, v), 0.05); vec3 d = v / sqrt(d2); float cs = dot(n, d); if (cs <= 0.0 || d.y <= 0.0 || !clear(p, d, sqrt(d2))) return vec3(0.0);
  return vec3(0.86, 0.95, 1.05) * min(5.0 * 23.8 / PI * cs * d.y / d2, 12.0);
}
vec3 miss(vec3 p, vec3 d, float r){
  if (uLayer < 0.5) return d.y > 0.02 ? vec3(1.0, 0.97, 0.91) * lamps((p + d * (9.0 - p.y) / d.y).xz, r * 5.0) : vec3(0.2);
  if (uLayer < 1.5) return p.x < X0 || doorway(p, d) ? vec3(3.4, 4.3, 5.6) : vec3(0.0);
  return vec3(0.0);
}
// a surface met by a bounced ray: its own colour under this layer's lamps
vec3 seen(vec3 p, vec3 d, float r, bool lampsToo){
  Hit h = fresh(80.0); hits(uStatT, int(uStatN.x), p, d, h, false); float tf = d.y < 0.0 ? -p.y / d.y : 1e9;
  if (min(tf, h.t) > 79.0) return lampsToo ? miss(p, d, r) : uLayer < 0.5 ? vec3(0.22) : vec3(0.0);
  vec3 q; Surf s; vec3 n; if (tf < h.t) { q = p + d * tf; s = floorS(q); n = vec3(0, 1, 0); } else { q = p + d * h.t; s = surf(h, q); n = h.n; }
  if (s.emit > 0.0) return uLayer < 0.5 ? s.alb * (lampsToo ? 2.0 : 0.25) : vec3(0.0); return s.alb * (direct(q + n * 0.004, n) + (uLayer < 0.5 ? 0.12 : 0.0));
}
void main(){
  seed(uvec2(gl_FragCoord.xy), uint(uFrame) * 7u + uint(uLayer) * 101u); pick0 = (uint(rnd() * 0.0) + uint(uFrame) * 3u + (uint(gl_FragCoord.x) * 7u + uint(gl_FragCoord.y) * 11u)) % 25u; bool G = uLayer > 5.0; vec2 j = G ? vec2(0.0) : vec2(rnd(), rnd()) - 0.5;
  vec3 ro = view((gl_FragCoord.xy + j) / uRes), rd = F3; float tf = -ro.y / rd.y; Hit h = fresh(tf); hits(uStatT, int(uStatN.x), ro, rd, h, false);
  vec3 p = ro + rd * h.t, n = h.n; Surf s; if (h.m < -0.5) s = floorS(p); else s = surf(h, p);
  if (uLayer > 10.5) { o = vec4(s.alb, s.F0 > 0.3 ? 1.0 : 0.0); return; }
  if (uLayer > 9.5) { o = vec4(h.t, n.x, n.z, (h.m < -0.5 ? 100.0 : h.m) * (n.y < 0.0 ? -1.0 : 1.0)); return; }
  vec3 c = vec3(0.0), tint = h.glass > 0.0 ? vec3(0.84, 0.92, 0.92) : vec3(1.0); p += n * 0.004;
  if (h.m < -0.5 && p.z < -15.3) { o = vec4(0.0); return; }
  if (s.emit > 0.0) c = uLayer < 0.5 ? s.alb * 2.5 : vec3(0.0);
  else {
    bool metal = s.F0 > 0.25; float nv = max(-dot(n, rd), 0.0), F = s.F0 + (1.0 - s.F0) * pow(1.0 - nv, 5.0) * (1.0 - s.rough); if (s.rough > 0.7) F *= 0.4;
    vec3 e = direct(p, n) + seen(p, cosine(n), 1.0, uLayer > 0.5 && uLayer < 1.5 && p.x < X0);
    c = s.alb * e * (metal ? 0.3 : 1.0);
    if (F > 0.012) { vec3 rr = rough(rd, n, s.rough); if (h.m < -0.5) rr = normalize(rr + vec3(0.0, 0.0, -0.16) * (rnd() - 0.35)); vec3 r = min(seen(p, rr, s.rough, true), vec3(9.0)); /* the polish runs the lamps out towards the eye */ c += r * F * (metal ? s.alb * 1.3 : vec3(1.0)); }
  }
  c = c * tint + (h.glass > 0.0 ? (uLayer < 0.5 ? vec3(0.030, 0.036, 0.038) : vec3(0.0)) : vec3(0.0));
  o = vec4(min(c, vec3(4.0)), 1.0);
}`;

/** The frame: the layers at their brightness now, and what moves. */
export const FLOOR = COMMON + /* glsl */ `
uniform vec2 uJit; uniform float uTime; uniform sampler2D uDynT, uL0, uL1, uL2, uG0, uG1; uniform vec2 uDynN;
uniform vec4 uLitK;       // the high-bays, the daylight, and the rooms' lamps when nobody works in them; the door 0..1
uniform vec3 uRoomK;      // the laminate room, Rosie, mechanical production
uniform vec3 uZoom;       // a closer look: about which place in the picture, and how much
uniform vec4 uLitP[8], uLitC[8]; // small lights: place and reach (m); colour
vec3 sky(vec3 d, vec3 p, float r){ return d.y > 0.02 ? vec3(1.0, 0.97, 0.91) * lamps((p + d * (9.0 - p.y) / d.y).xz, 0.06 + r * 4.0) * uLitK.x : vec3(0.15) * uLitK.x; }
// direction i of n spread evenly over the half-sphere round a normal, turned a little differently at each pixel and frame: steady where pure chance would shimmer
vec3 fan(int i, int n, vec3 nn, float turn){ vec3 a, b; basis(nn, a, b); float u = (float(i) + 0.5) / float(n), f = 2.39996 * float(i) + turn, r = sqrt(u); return normalize(a * (r * cos(f)) + b * (r * sin(f)) + nn * sqrt(1.0 - u)); }
float amb(vec3 n){ return 0.30 + 0.66 * max(n.y, 0.0) + 0.10 * max(n.z, 0.0); }
vec3 small(vec3 p, vec3 n){ vec3 e = vec3(0.0); for (int i = 0; i < 8; i++) { if (uLitP[i].w <= 0.0) continue; vec3 v = uLitP[i].xyz - p; float d2 = dot(v, v), r = uLitP[i].w; if (d2 > r * r) continue; float k = 1.0 - d2 / (r * r); e += uLitC[i].rgb * (k * k * (0.25 + 0.75 * max(dot(n, v) / sqrt(d2 + 1e-4), 0.0)) / (0.25 + d2)); } return e; }
float day(vec3 p, vec3 n){ if (uLitK.w <= 0.0) return 0.0; float t = (p.x - X0) / -SUN.x; vec3 q = p + SUN * t; return p.x < X0 || (abs(q.z) < 3.0 && q.y < 4.6 * uLitK.w) ? max(dot(n, normalize(SUN)), 0.0) : 0.0; }
float over(vec3 p, vec3 n){ return 0.75 * smoothstep(5.0, 1.0, abs(p.z)) * smoothstep(13.0, 7.0, abs(p.x)) * max(0.25 + 0.75 * n.y, 0.0); }   // the long lights over the line
// low sun in the hall's air: how much of it lies along the view's ray in front of a point
float haze(vec3 p, vec3 rd, float r){ if (uLitK.w <= 0.0) return 0.0; float s = 0.0; for (int i = 0; i < 8; i++) { vec3 q = p - rd * (float(i) + r) * 1.1; if (q.y < 7.0 && q.x > X0) s += day(q, SUN) * exp(-(q.x - X0) * 0.05); } return s; }
vec3 plain(Surf s, vec3 p, vec3 n){ return s.emit > 0.0 ? s.alb * 2.0 : s.alb * ((amb(n) + over(p, n)) * uLitK.x + vec3(12.0, 9.0, 5.7) * day(p, n) * uLitK.y + small(p, n)); }
void main(){
  // the still hall is already smooth at its own size: read it straight. What moves is smoothed by a ray that wanders over the pixel from frame to frame (when the picture is drawn smaller than it is shown, uJit moves the whole of it instead)
  seed(uvec2(gl_FragCoord.xy), uint(uFrame) + 5u); vec2 uv = (gl_FragCoord.xy + uJit) / uRes, um = uv + (dot(uJit, uJit) > 0.0 ? vec2(0.0) : fract(vec2(0.5) + float(int(uFrame) % 16) * vec2(0.7548777, 0.5698403)) - 0.5) / uRes;
  if (uZoom.z > 1.0) { uv = uZoom.xy + (uv - uZoom.xy) / uZoom.z; um = uZoom.xy + (um - uZoom.xy) / uZoom.z; }
  ivec2 gs = textureSize(uG0, 0); vec4 g = texelFetch(uG0, clamp(ivec2(uv * vec2(gs)), ivec2(0), gs - 1), 0), al = texelFetch(uG1, clamp(ivec2(uv * vec2(gs)), ivec2(0), gs - 1), 0);
  vec3 ro = view(um), rd = F3; int nd = int(uDynN.x); float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588 * mod(uFrame, 32.0), vec2(0.06711056, 0.00583715)))); Hit h = fresh(g.x); hits(uDynT, nd, ro, rd, h, false); vec3 c;
  if (h.m > -0.5) {
    vec3 p = ro + rd * h.t, n = h.n; Surf s = surf(h, p); p += n * 0.004;
    if (s.emit > 0.0) c = s.alb;
    else {
      bool metal = s.F0 > 0.25; vec3 e = vec3(0.0);
      for (int i = 0; i < 7; i++) { vec3 d = fan(i, 7, n, turn); Hit k = fresh(9.0); hits(uDynT, nd, p, d, k, false); if (k.m < -0.5) hits(uStatT, int(uStatN.x), p, d, k, false); float tf = d.y < 0.0 ? -p.y / d.y : 1e9;
        if (k.m > -0.5 && k.t < tf) e += k.col * (k.m > 4.5 && k.m < 5.5 ? 0.6 : 0.3 * uLitK.x); else if (tf < 9.0) e += floorS(p + d * tf).alb * 0.5 * uLitK.x; else e += vec3(1.0, 0.98, 0.93) * (0.30 + 2.0 * d.y * d.y * max(d.y, 0.0)) * uLitK.x; }
      e = e / 7.0 + (over(p, n) + 0.35 * max(n.z, 0.0)) * uLitK.x + small(p, n) + vec3(12.0, 9.0, 5.7) * day(p, n) * uLitK.y + vec3(0.5, 0.65, 0.85) * uLitK.y * max(-n.x, 0.0) * exp(-max(p.x - X0, 0.0) * 0.09);
      c = s.alb * e * (metal ? 0.3 : 1.0); float nv = max(-dot(n, rd), 0.0), F = s.F0 + (1.0 - s.F0) * pow(1.0 - nv, 5.0) * (1.0 - s.rough);
      if (s.F0 > 0.05 && h.m > 2.5 && h.m < 3.5) { // carbon: the hall's lamps run together in one long highlight, and the floor glows on its underside
        vec3 d = reflect(rd, n), r = vec3(1.0, 0.97, 0.91) * uLitK.x * (0.22 + 5.5 * smoothstep(0.55, 0.96, d.y)); if (d.y < 0.0) r = floorS(p - d * p.y / d.y).alb * 0.9 * uLitK.x; r += vec3(10.0, 7.4, 4.6) * uLitK.y * smoothstep(-0.2, -0.95, d.x) * exp(-(p.x - X0) * 0.05); c += r * F; }
      else if (F > 0.015) { vec3 d = rough(rd, n, s.rough), r; Hit k = fresh(60.0); hits(uDynT, nd, p, d, k, false); hits(uStatT, int(uStatN.x), p, d, k, false); float tf = d.y < 0.0 ? -p.y / d.y : 1e9;
        if (min(k.t, tf) > 59.0) r = d.x < 0.0 && uLitK.y > 0.0 && abs((p + d * (X0 - p.x) / d.x).z) < 3.0 && d.y < 0.3 ? vec3(3.4, 4.3, 5.6) * uLitK.y : min(sky(d, p, s.rough), vec3(12.0)); else if (tf < k.t) r = plain(floorS(p + d * tf), p + d * tf, vec3(0, 1, 0)); else r = plain(surf(k, p + d * k.t), p + d * k.t, k.n);
        c += r * F * (metal ? s.alb * 1.3 : vec3(1.0)); }
    }
    if (h.glass > 0.0) c = c * vec3(0.84, 0.92, 0.92); c += vec3(1.0, 0.78, 0.5) * 0.05 * uLitK.y * haze(p, rd, rnd());
    o = vec4(c, h.t * 0.001); return;
  }
  ro = view(uv); vec3 p = ro + rd * g.x, n = vec3(g.y, 0.0, g.z); n.y = sqrt(max(1.0 - dot(n, n), 0.0)) * (g.w < 0.0 ? -1.0 : 1.0); float m = abs(g.w); vec3 pn = p + n * 0.006;
  float room = 1.0; vec3 L2 = textureLod(uL2, uv, 0.0).rgb; room = p.x < -0.2 ? uRoomK.x : p.x < 12.45 ? uRoomK.y : uRoomK.z;
  vec3 A = textureLod(uL0, uv, 0.0).rgb, D = textureLod(uL1, uv, 0.0).rgb;
  // what moves stands in the light of the lamps overhead: the share of them it hides from here
  float occ = 0.0; bool by = false;
  for (int i = 0; i < nd; i++) { vec3 lo = T(uDynT, i * 2).xyz, hi = T(uDynT, i * 2 + 1).xyz, q = max(max(lo - p, p - hi), 0.0); if (dot(q, q) < 3.2) { by = true; break; } }
  if (by) { for (int i = 0; i < 9; i++) { vec3 d = fan(i, 9, n, turn); d = normalize(d + vec3(0.0, 0.6, 0.0)); if (dot(d, n) <= 0.02) continue; Hit k = fresh(4.0); hits(uDynT, nd, pn, d, k, true); occ += k.m > -0.5 && !(k.m > 4.5 && k.m < 5.5) ? 0.111 : 0.0; } }
  c = A * uLitK.x * (1.0 - 0.9 * occ);
  if (uLitK.y > 0.0) { float sh = 1.0; if (day(p, n) > 0.0) { for (int i = 0; i < 4; i++) { Hit k = fresh(30.0); hits(uDynT, nd, pn, normalize(SUN + 0.05 * (vec3(rnd(), rnd(), rnd()) - 0.5)), k, true); if (k.m > -0.5) sh -= 0.21; } } c += D * uLitK.y * sh; }
  c += L2 * uLitK.z * room * (1.0 - 0.8 * occ);
  c += al.rgb * small(p, n) * (al.a > 0.5 ? 0.5 : 1.0);
  if (m > 99.0 && p.x > X0) { // the polished floor carries what moves, upside down
    Surf s = floorS(p); vec3 d = normalize(reflect(rd, vec3(0, 1, 0)) + 0.10 * s.rough * vec3(cos(turn), 0.0, sin(turn))); Hit k = fresh(12.0); hits(uDynT, nd, pn, d, k, false);
    if (k.m > -0.5) { Hit w = fresh(k.t); hits(uStatT, int(uStatN.x), pn, d, w, true); if (w.m < -0.5) { vec3 q = p + d * k.t; Surf z = surf(k, q); float F = s.F0 + (1.0 - s.F0) * pow(1.0 - max(-rd.y, 0.0), 5.0); c = c * 0.93 + plain(z, q, k.n) * (z.emit > 0.0 ? 0.02 : F * 1.7); } }
  }
  c += vec3(1.0, 0.78, 0.5) * 0.05 * uLitK.y * haze(p, rd, rnd());
  o = vec4(c, g.x * 0.001);
}`;
