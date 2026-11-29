// The world map in XG graphics, for the 3D engine (engine.ts): the map's own chart (art.ts `drawMap`, the HD look's land
// in looks/map.ts) laid on the planet and seen from orbit. It is the SCENE program with its own main(): the planet, the
// air, the clouds and the sea come from there unchanged, and this adds the land as a height field read from textures.
//
// The chart is wrapped round the planet about a fixed point, so the land never swims as the camera moves: a chart point
// (u, v) is at longitude (u - u0) / k and latitude -(v - v0) / k on the sphere, k chart units to the radian. North is up
// the chart. The camera's own frame (x east, y up, z south, as in every other 3D level) is turned into the planet's by
// uGlobe, so a point seen from the camera knows where on the chart it is.
//
// What it reads, all over the chart (three texels to the unit, the first row the chart's top):
//   uMAlbT   the land's colour before the sun shades it (sRGB, times the coast's alpha), and that alpha
//   uMHgtT   how high the ground stands, km (the sea is below zero, so the coast is where it crosses), and the lakes
//   uMCoastT the coasts' soft fields (near, far: 0.5 is the shore), one texel to the unit: the shelves and the shallows
//   uMPaintT what is painted on the chart: the trails, the names and pins, the compass (premultiplied)
import { SCENE } from './shaders';

const MAP_CODE = /* glsl */ `
uniform sampler2D uMAlbT, uMHgtT, uMCoastT, uMPaintT;
uniform mat3 uGlobe;      // the camera's frame in the planet's: its columns are east, up and south where the camera is
uniform vec4 uChart;      // the chart point at longitude 0, latitude 0 (u0, v0); chart units to the radian; km to the chart unit
uniform vec4 uChartS;     // the chart's size in units (w, h); the highest ground, km; how much steeper the light makes the slopes
uniform vec4 uPaint;      // how brightly what is painted on the chart shows, of itself

/** Where on the chart a point is; p is from the camera, km. */
vec2 chartOf(vec3 p){ vec3 w = uGlobe * (p - Cc); return vec2(uChart.x + atan(w.x, w.z) * uChart.z, uChart.y - atan(w.y, length(w.xz)) * uChart.z); }
vec2 cUV(vec2 c){ return c / uChartS.xy; }
float mapH(vec2 c){ return textureLod(uMHgtT, cUV(c), 0.0).r; }
/** How blurred a chart texture three texels to the unit must be read where a camera ray meets the ground at t (the reads are in branches, where the card's own choice is undefined). */
float chartLod(vec3 p, vec3 rd, float t){ vec3 up = normalize(p - Cc); return log2(max(t * (2.0 * uTan / uRes.y) / max(dot(-rd, up), 0.15) / (uChart.w / 3.0), 1.0)); }

/** The sea over the chart: the planet's sea, with light coming back up through the shallow water over the shelves and round the coasts. */
vec3 seaMap(vec3 p, vec3 rd, float t, vec2 c){
  vec3 col = ocean(p, rd, t);
  vec2 cf = textureLod(uMCoastT, cUV(c), 0.0).rg;
  vec3 up = normalize(p - Cc); float mu = dot(up, uSun);
  vec3 E = sunT(0.0, mu) * SUN * max(mu, 0.0) * cloudShadow(p) + vec3(0.16, 0.27, 0.5) * SUN * 0.12 * gDay;
  float patchy = textureLod(uN2, c / 41.0 + 0.3, 0.0).r;
  float plateau = 0.42 * exp(-pow(length(vec2((c.x - 196.0) / 64.0, (c.y - 372.0) / 30.0)), 2.0)) + 0.3 * exp(-pow(length(vec2((c.x - 286.0) / 40.0, (c.y - 318.0) / 16.0)), 2.0)); // the Campbell Plateau and the Chatham Rise: Zealandia, just under the surface
  float shelf = clamp(clamp(cf.y * 2.3, 0.0, 1.0) * (0.55 + 0.9 * patchy) + plateau * (0.5 + patchy), 0.0, 1.0), shoal = pow(clamp(cf.x * 2.2, 0.0, 1.0), 2.2);
  vec3 back = vec3(0.009, 0.093, 0.26) * 0.42 * shelf * shelf + vec3(0.077, 0.49, 0.48) * 0.5 * shoal;
  float nv = max(dot(up, -rd), 0.05), F = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
  return col + back * E / PI * (1.0 - F);
}
/** The land at a point of the chart: its colour, shaded by its slope, the relief's own shadows and the cloud's; and what is painted on it. */
vec3 shadeMap(vec3 p, vec3 rd, float t, vec2 c, float lod){
  vec3 up = normalize(p - Cc), ex = normalize(vec3(1.0, 0.0, 0.0) - up * up.x), sz = cross(ex, up);
  float e = 0.5, hx = mapH(c + vec2(e, 0.0)) - mapH(c - vec2(e, 0.0)), hz = mapH(c + vec2(0.0, e)) - mapH(c - vec2(0.0, e));
  vec3 N = normalize(up - (ex * hx + sz * hz) * uChartS.w / (2.0 * e * uChart.w));
  vec4 a4 = textureLod(uMAlbT, cUV(c), lod); vec3 alb = pow(a4.rgb / max(a4.a, 0.004), vec3(2.2)) * 0.85;
  float sh = 1.0, d = 0.8;                                                     // the relief's shadow, toward the sun
  for (int i = 0; i < 9; i++) { vec3 q = p + uSun * d; float hh = altOf(q) - mapH(chartOf(q)); sh = min(sh, clamp(hh / (d * 0.05) + 0.15, 0.0, 1.0)); if (hh > uChartS.z) break; d *= 1.55; }
  vec3 sunC = sunT(altOf(p), dot(up, uSun)) * SUN * cloudShadow(p);
  vec3 E = sunC * max(dot(N, uSun), 0.0) * sh + vec3(0.16, 0.27, 0.5) * SUN * 0.12 * (0.6 + 0.4 * dot(N, up)) * gDay;
  vec3 col = alb / PI * E;
  float lake = textureLod(uMHgtT, cUV(c), 0.0).g;
  if (lake > 0.02) col = mix(col, ocean(p, rd, t) * vec3(0.8, 1.0, 1.1), lake);
  return col;
}
/** What is painted on the chart, over land or sea: lit by the sun like the ground, and glowing a little of itself so it reads in the cloud's shadow. */
vec3 paint(vec3 col, vec3 p, vec2 c, float lod){
  vec4 pt = textureLod(uMPaintT, cUV(c), lod); if (pt.a < 0.004) return col;
  vec3 up = normalize(p - Cc); float mu = dot(up, uSun);
  vec3 E = sunT(0.0, mu) * SUN * max(mu, 0.0) + vec3(0.16, 0.27, 0.5) * SUN * 0.12 * gDay;
  vec3 lin = pow(pt.rgb / pt.a, vec3(2.2));
  return col * (1.0 - pt.a) + lin * (E / PI * 0.7 + uPaint.x) * pt.a;
}
`;

const MAP_MAIN = /* glsl */ `
void main(){
  Rc = RG + uAlt; Cc = vec3(0.0, -Rc, 0.0); gDay = smoothstep(-0.14, 0.04, uSun.y) * 0.985 + 0.015;
  vec2 pc = (gl_FragCoord.xy + uJit - 0.5 * uRes) / (0.5 * uRes.y);
  vec3 rd = normalize(uCamM * vec3(pc * uTan, 1.0));
  float jit = ign(gl_FragCoord.xy, uFrame), jit2 = ign(gl_FragCoord.yx + 17.0, uFrame);
  // ---- the planet: the sea, and the land standing up out of it
  vec2 g = shellCam(rd, 0.0); float tP = g.x > 0.0 ? g.x : 1e9;
  vec3 col; float depth = 3000.0, tL = 1e9; vec2 cL = vec2(0.0);
  vec2 top = shellCam(rd, uChartS.z);
  if (top.y > 0.0) {
    float ta = max(top.x, 0.0), tb = tP < 1e8 ? tP : top.y;
    vec2 ca = chartOf(rd * ta), cb = chartOf(rd * tb);                        // across the thin shell the relief stands in, the chart is read along a straight line
    const int N = 30; float dt = (tb - ta) / float(N), tp = ta, hp = altOf(rd * ta) - mapH(ca);
    for (int i = 1; i <= N; i++) {
      float t = ta + dt * (float(i) - 0.5 + jit), f = (t - ta) / (tb - ta);
      float hh = altOf(rd * t) - mapH(mix(ca, cb, f));
      if (hh < 0.0) {
        float lo = tp, hi = t;                                                 // and where it goes under the ground, the crossing is found by halves
        for (int k = 0; k < 5; k++) { float m = 0.5 * (lo + hi); if (altOf(rd * m) - mapH(mix(ca, cb, (m - ta) / (tb - ta))) < 0.0) hi = m; else lo = m; }
        tL = hi; cL = chartOf(rd * tL); break;
      }
      tp = t; hp = hh;
    }
  }
  if (tL < 1e8) { float lod = chartLod(rd * tL, rd, tL); col = paint(shadeMap(rd * tL, rd, tL, cL, lod), rd * tL, cL, lod); tP = tL; depth = min(tP, 2900.0); }
  else if (tP < 1e8) { vec2 c = chartOf(rd * tP); col = paint(seaMap(rd * tP, rd, tP, c), rd * tP, c, chartLod(rd * tP, rd, tP)); depth = min(tP, 2900.0); }
  else {
    col = stars(rd) * 1.6;
    float sd = dot(rd, uSun); col += vec3(1.0, 0.96, 0.9) * SUN * 220.0 * smoothstep(0.99994, 0.99998, sd);
  }
  // ---- cirrus high up, the cloud deck under it, then the air over everything
  float tC; vec4 cl = clouds(rd, tP, jit, tC);
  vec2 ci = shellCam(rd, 10.6); float tci = uAlt > 10.6 ? ci.x : ci.y; vec4 cir = vec4(0.0, 0.0, 0.0, 1.0);
  if (tci > 0.0 && tci < tP) {
    vec3 p = rd * tci; vec2 w = p.xz + uXZ; vec4 wx = texture(uWx, w / 2400.0 + 0.37);
    float a = smoothstep(0.42, 0.95, wx.a * (0.55 + 0.9 * texture(uN2, w / vec2(90.0, 23.0)).r)) * 0.42;
    cir = vec4(sunT(10.6, uSun.y) * SUN * (0.17 + 0.07 * hg(dot(rd, uSun), 0.7)) * a, 1.0 - a);
  }
  col = col * cl.a + cl.rgb; col = col * cir.a + cir.rgb;
  float tEnd = mix(tC, tP, cl.a); if (cl.a < 0.5) depth = min(tC, 2900.0);
  vec3 L, T; scatter(vec3(0.0), rd, tEnd, jit2, uAtmN, L, T);
  col = col * T + L;
  o = vec4(min(col, vec3(30000.0)), depth);
}`;

/** The map's fragment shader: the SCENE program's library with this main(). */
export const MAP = SCENE.replace(/void main\(\)\{[\s\S]*$/, MAP_CODE + MAP_MAIN);
