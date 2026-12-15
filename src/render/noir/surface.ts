/**
 * Surface texture for the noir kit, drawn in the shader rather than painted into maps. Every
 * vertex of the solid parts and the ground carries a surface kind (Geo.surf), and the pooled
 * material (light.ts) shades it in world space: brick bond and soot-dark mortar, ashlar, clapboard,
 * corrugated iron and its rust, staves and hoops, tar roofing, asphalt with tar snakes, repairs
 * and manholes, paving slabs, kerb stones, setts, gravel, slate, board-formed concrete and worn
 * road paint. On top of that, weathering that reads at any zoom: grime splashed up the walls,
 * streaks run down from sills and roofs, blotches of damp and soot.
 *
 * The fine patterns fade into their average colour once a cell gets smaller than a couple of
 * pixels, so a far view stays calm instead of shimmering; the weathering is coarse enough to stay.
 */

/** Surface kinds (the `aSurf` attribute). 0, the default, is plain paint, iron, leaves and glass. */
export const SURF = {
  plain: 0,
  brick: 1,
  stone: 2,
  clap: 3,
  corrugated: 4,
  wood: 5,
  tar: 6,
  asphalt: 7,
  paving: 8,
  kerb: 9,
  setts: 10,
  gravel: 11,
  slate: 12,
  concrete: 13,
  paint: 14,
  grass: 15,
} as const;

/**
 * GLSL: `nDetail(colour, world position, world normal, kind)` → the colour with its surface.
 * Needs the standard derivatives (WebGL 2).
 */
export const SURFACE_GLSL = /* glsl */ `
// The surface's relief, set by nDetail: the lighting normal is tilted by its slope (see light.ts).
float nBumpH = 0.0;
float nWet = 0.0;
float sHash(vec2 p) {
  p = mod(p, 289.0);
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}
float sNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float sFbm(vec2 p) {
  return 0.5 * sNoise(p) + 0.3 * sNoise(p * 2.03 + 17.1) + 0.2 * sNoise(p * 4.01 + 3.7);
}
// 1 while a cell of this pattern is a few pixels wide, 0 once it's about a pixel.
float sKeep(vec2 cells) {
  vec2 w = fwidth(cells);
  return 1.0 - smoothstep(0.2, 0.6, max(w.x, w.y));
}
// A bonded grid of cells (bricks, blocks, slabs, setts): x = 1 on the face, 0 in the joint
// (antialiased), yz = the cell's id. 'shift' offsets each row by that much of a cell.
vec3 sBond(vec2 c, float shift, vec2 joint) {
  float row = floor(c.y);
  c.x += fract(row * shift);
  vec2 f = fract(c);
  vec2 w = fwidth(c) * 0.7 + 1e-4;
  vec2 d = min(f, 1.0 - f);
  vec2 m = smoothstep(joint - w, joint + w, d);
  return vec3(m.x * m.y, floor(c));
}
// A line 'width' wide (in d's units) where d is near zero, antialiased.
float sLine(float d, float width) {
  return 1.0 - smoothstep(width, width + fwidth(d) * 1.5, abs(d));
}
// Long cracks running one way (stretch the noise across them), broken into runs.
float sRun(vec2 p, vec2 stretch, float seed) {
  float v = sNoise(p * stretch + seed) - 0.5;
  // At least about a pixel wide, so the cracks still draw the road from the game's height.
  return sLine(v, max(0.03, fwidth(v) * 0.55)) * step(0.6, sNoise(p * 0.06 + seed * 3.1));
}
// One crack straight across a cell (f in 0..1), a little wavy.
float sCellCrack(vec2 f, vec2 id) {
  float a = sHash(id + 5.0) * 3.1416;
  vec2 o = vec2(sHash(id + 6.0), sHash(id + 8.0)) * 0.4 + 0.3;
  float d = dot(f - o, vec2(cos(a), sin(a))) + (sNoise(f * 6.0 + id) - 0.5) * 0.06;
  return sLine(d, 0.012);
}

vec3 nDetail(vec3 col, vec3 P, vec3 N, float kindF) {
  int kind = int(kindF + 0.5);
  bool level = abs(N.y) > 0.7;
  vec2 along = normalize(vec2(-N.z, N.x) + vec2(1e-5, 0.0));
  // On walls: u along the wall, v up it. On the ground and roofs: the plan.
  vec2 uv = level ? P.xz : vec2(dot(P.xz, along), P.y);
  float m = 1.0;
  vec3 tint = vec3(1.0);
  float wall = 0.0; // how much the wall weathering applies
  nBumpH = 0.0;

  if (kind == 1) {
    // Brick: running bond, soot-dark recessed mortar, the odd burnt or pale brick.
    vec2 c = uv / vec2(0.46, 0.19);
    vec3 b = sBond(c, 0.5, vec2(0.045, 0.11));
    float h = sHash(b.yz);
    float brick = (1.0 + (h - 0.5) * 0.26) * (h > 0.94 ? 0.72 : h < 0.04 ? 1.15 : 1.0);
    float k = sKeep(c);
    m *= mix(0.9, mix(0.64, brick, b.x), k);
    nBumpH = b.x * k;
    wall = 1.0;
  } else if (kind == 2) {
    // Ashlar: big dressed blocks, thin deep joints.
    vec2 c = uv / vec2(0.92, 0.46);
    vec3 b = sBond(c, 0.5, vec2(0.02, 0.04));
    float h = sHash(b.yz + 31.0);
    float k = sKeep(c);
    m *= mix(0.96, mix(0.7, 1.0 + (h - 0.5) * 0.16, b.x), k);
    nBumpH = b.x * k * 1.2;
    wall = 1.25;
  } else if (kind == 3) {
    // Clapboard: each board thicker at its lower edge, which throws a dark line; paint peels.
    float c = uv.y / 0.24;
    float f = fract(c);
    float k = sKeep(vec2(c));
    float board = mix(0.72, 1.05, smoothstep(0.0, 0.22, f)) * (1.0 + (sHash(vec2(floor(c), 3.0)) - 0.5) * 0.08);
    m *= mix(0.97, board, k);
    m *= 1.0 - 0.18 * smoothstep(0.66, 0.8, sFbm(uv * vec2(1.6, 2.4)));
    nBumpH = (1.0 - f) * k * 0.8;
    wall = 0.9;
  } else if (kind == 4) {
    // Corrugated iron: ribs, panel laps, rust bleeding down.
    float c = uv.x / 0.16;
    float k = sKeep(vec2(c));
    float rib = sin(c * 6.2832);
    m *= mix(0.9, 0.9 + 0.1 * rib, k);
    float lap = sLine(fract(uv.x / 0.96) - 0.5, 0.025);
    m *= 1.0 - 0.2 * lap;
    float rust = smoothstep(0.55, 0.85, sNoise(vec2(uv.x * 1.7, uv.y * 0.22 + 4.0)));
    tint = mix(tint, vec3(1.35, 0.82, 0.55), rust * 0.7);
    nBumpH = rib * 0.5 * k;
    wall = 0.8;
  } else if (kind == 5) {
    // Staves and hoops (water tanks, crates, boards).
    float c = uv.x / 0.17;
    float f = fract(c);
    float gap = smoothstep(0.04, 0.04 + fwidth(c) * 1.5, min(f, 1.0 - f));
    float stave = 1.0 + (sHash(vec2(floor(c), 9.0)) - 0.5) * 0.26;
    float grain = 0.9 + 0.2 * sNoise(vec2(uv.x * 9.0, uv.y * 0.9));
    // Iron hoops round the tanks (upright faces only).
    float hoop = level ? 0.0 : sLine(fract(uv.y / 0.62) - 0.5, 0.04);
    float k = sKeep(vec2(c));
    m *= mix(0.92, mix(0.55, stave * grain, gap) * mix(1.0, 0.45, hoop), k);
    nBumpH = (gap + hoop * 0.6) * k;
    wall = 0.6;
  } else if (kind == 6) {
    // Tar roofing: rolled strips and their laps, patches, a scatter of gravel.
    float lap = sLine(fract(uv.x / 0.9) - 0.5, 0.025);
    m *= 1.0 + 0.4 * lap;
    m *= 0.8 + 0.4 * sFbm(uv * 0.45);
    // Patches of silver roof paint, flaking.
    m *= mix(1.0, 1.9, smoothstep(0.56, 0.66, sFbm(uv * 0.13 + 40.0)));
    vec2 pf = fract(uv / vec2(2.3, 1.7));
    float ph = sHash(floor(uv / vec2(2.3, 1.7)) + 13.0);
    float inside = step(0.15, pf.x) * step(pf.x, 0.8) * step(0.2, pf.y) * step(pf.y, 0.85) * step(0.84, ph);
    m *= mix(1.0, ph > 0.92 ? 0.7 : 1.2, inside);
    float k = sKeep(uv * 11.0);
    m *= 1.0 + (sHash(floor(uv * 11.0)) - 0.5) * 0.24 * k;
    nBumpH = (lap + inside) * 0.4;
  } else if (kind == 7) {
    // Asphalt: coarse grain and pale aggregate, big damp blotches, square repairs, long cracks
    // sealed with tar, iron manholes.
    float k = sKeep(uv * 8.0);
    float g = sHash(floor(uv * 8.0));
    m *= 1.0 + (g - 0.5) * 0.2 * k + step(0.965, g) * 0.3 * k;
    float damp = sFbm(uv * 0.22);
    // Low spots gather irregular slicks, broken at the edges by the aggregate.
    float ripple = sNoise(uv * vec2(1.4, 3.5));
    nWet = smoothstep(0.49, 0.65, damp + 0.15 * (ripple - 0.5) + 0.1 * (g - 0.5) * k);
    nWet *= 0.75 + 0.25 * ripple;
    m *= (0.78 + 0.44 * damp) * (1.0 - 0.34 * nWet);
    vec2 pf = fract(uv / vec2(5.2, 3.1));
    float ph = sHash(floor(uv / vec2(5.2, 3.1)) + 7.0);
    float inside = step(0.1, pf.x) * step(pf.x, 0.9) * step(0.16, pf.y) * step(pf.y, 0.84) * step(0.78, ph);
    m *= mix(1.0, ph > 0.9 ? 0.74 : 1.16, inside);
    float crack = max(sRun(uv, vec2(0.05, 0.5), 5.0), sRun(uv, vec2(0.5, 0.05), 9.0));
    m *= 1.0 - 0.45 * crack;
    // A manhole in some 14 m squares.
    vec2 mc = floor(uv / 14.0);
    float has = step(0.55, sHash(mc + 3.0));
    vec2 mp = (fract(uv / 14.0) - 0.5) * 14.0 - (vec2(sHash(mc + 1.0), sHash(mc + 2.0)) - 0.5) * 6.0;
    float r = length(mp);
    float lid = (1.0 - smoothstep(0.42, 0.42 + fwidth(r) * 1.5, r)) * has;
    float bars = step(0.5, fract((mp.x + mp.y) * 4.0));
    m *= mix(1.0, mix(0.5, 0.72, bars * sKeep(mp * 4.0)), lid);
    float rim = sLine(r - 0.46, 0.035) * has;
    m *= 1.0 - 0.4 * rim;
    nWet *= 1.0 - lid;
    nBumpH = inside * 0.4 - crack * 0.6 + rim * 0.5 + (g - 0.5) * k * 0.18;
  } else if (kind == 8) {
    // Paving slabs: joints, slab-to-slab tint, a cracked or stained one now and then, gum.
    vec2 c = uv / 1.4;
    vec3 b = sBond(c, 0.0, vec2(0.018));
    float h = sHash(b.yz + 51.0);
    float slab = (1.0 + (h - 0.5) * 0.16) * (h > 0.95 ? 0.8 : 1.0);
    float crack = sCellCrack(fract(c), b.yz) * step(0.86, sHash(b.yz + 77.0));
    slab *= 1.0 - 0.45 * crack;
    float k = sKeep(c);
    m *= mix(0.97, mix(0.7, slab, b.x), k);
    m *= 1.0 - 0.35 * step(0.992, sHash(floor(uv * 5.0) + 3.0)) * sKeep(uv * 5.0);
    float stain = sFbm(uv * 0.25);
    m *= 0.81 + 0.34 * stain;
    nWet = 0.26 * smoothstep(0.48, 0.72, stain);
    // Slabs sit a hair proud of each other.
    nBumpH = (b.x * (0.8 + 0.4 * sHash(b.yz + 52.0)) - crack * 0.5) * k;
  } else if (kind == 9) {
    // Kerb stones: granite lengths.
    vec2 c = vec2(uv.x / 1.1, uv.y / 0.6);
    vec3 b = sBond(c, 0.0, vec2(0.025, 0.0));
    float h = sHash(b.yz + 91.0);
    float k = sKeep(c);
    m *= mix(0.95, mix(0.68, 1.0 + (h - 0.5) * 0.2, b.x), k);
    m *= 0.9 + 0.2 * sNoise(uv * vec2(6.0, 12.0)) * sKeep(uv * 6.0);
    nBumpH = b.x * k;
    wall = 0.5;
  } else if (kind == 10) {
    // Setts: cobbles in rows, wide dark joints, each stone domed.
    nWet = 0.34;
    vec2 c = uv / vec2(0.34, 0.25);
    vec3 b = sBond(c, 0.47, vec2(0.08, 0.1));
    float h = sHash(b.yz + 23.0);
    vec2 f = fract(vec2(c.x + fract(floor(c.y) * 0.47), c.y)) - 0.5;
    float dome = 1.0 - 1.6 * dot(f, f);
    float k = sKeep(c);
    m *= mix(0.9, mix(0.52, (1.0 + (h - 0.5) * 0.3) * (0.88 + 0.2 * dome), b.x), k);
    m *= 0.88 + 0.24 * sFbm(uv * 0.3);
    nBumpH = b.x * (0.5 + 0.5 * dome) * k;
  } else if (kind == 11) {
    // Gravel and dirt.
    float k = sKeep(uv * 14.0);
    float g = sHash(floor(uv * 14.0));
    m *= 1.0 + (g - 0.5) * 0.34 * k;
    m *= 0.82 + 0.36 * sFbm(uv * 0.5);
    nBumpH = g * 0.5 * k;
  } else if (kind == 12) {
    // Slate: small overlapping tiles, each one's lower edge proud and in shadow.
    vec2 c = uv / vec2(0.3, 0.2);
    vec3 b = sBond(c, 0.5, vec2(0.03, 0.0));
    float f = fract(c.y);
    float h = sHash(b.yz + 61.0);
    float k = sKeep(c);
    m *= mix(0.92, mix(0.7, (1.0 + (h - 0.5) * 0.24) * mix(0.7, 1.0, smoothstep(0.0, 0.3, f)), b.x), k);
    nBumpH = (1.0 - f) * b.x * k * 0.8;
    wall = 0.4;
  } else if (kind == 13) {
    // Board-formed concrete: the boards' lines, tie holes, water stains.
    float c = uv.y / 0.3;
    float k = sKeep(vec2(c));
    m *= mix(0.98, 0.94 + 0.06 * smoothstep(0.0, 0.15, fract(c)), k);
    vec2 t = fract(uv / 0.6) - 0.5;
    float hole = (1.0 - smoothstep(0.025, 0.04, length(t))) * sKeep(uv / 0.6 * 6.0);
    m *= 1.0 - 0.4 * hole;
    m *= 0.86 + 0.28 * sFbm(uv * 0.6);
    nBumpH = (fract(c) * 0.3 * k - hole * 0.5);
    wall = 1.3;
  } else if (kind == 14) {
    // Road paint, worn through by the traffic.
    m *= mix(1.0, 0.5, smoothstep(0.5, 0.78, sFbm(uv * 1.4)));
    m *= 1.0 + (sHash(floor(uv * 9.0)) - 0.5) * 0.2 * sKeep(uv * 9.0);
  } else if (kind == 15) {
    // Grass: tufts and worn patches.
    m *= 0.8 + 0.4 * sFbm(uv * 0.7);
    float k = sKeep(uv * 10.0);
    float g = sHash(floor(uv * 10.0));
    m *= 1.0 + (g - 0.5) * 0.28 * k;
    nBumpH = g * 0.6 * k;
  } else {
    // Plain paint, iron, bark, leaves: just a little unevenness.
    m *= 0.93 + 0.14 * sFbm(uv * 1.3 + N.xz * 3.0);
    wall = level ? 0.0 : 0.35;
  }

  if (wall > 0.0 && !level) {
    // Blotches of damp and soot, a few metres across.
    m *= 1.0 - 0.14 * wall + 0.28 * wall * sFbm(uv * vec2(0.3, 0.45) + 11.0);
    // Streaks run down from the sills and the roof.
    float streak = sNoise(vec2(uv.x * 2.4, uv.y * 0.07 + 9.0));
    m *= 1.0 - 0.2 * wall * smoothstep(0.55, 0.92, streak);
    // Street grime splashed up the bottom of the walls.
    m *= 1.0 - 0.3 * min(wall, 1.0) * (1.0 - smoothstep(0.0, 1.5, P.y - 0.15));
  }
  return col * m * tint;
}

// Tilts a (flat) normal by the slope of the relief in screen space (three's perturbNormalArb).
// On a sliver of a triangle the slopes can vanish: then it keeps the normal rather than make a NaN.
vec3 nBump(vec3 surfPos, vec3 n, float h, float strength, float faceDir) {
  vec3 dx = dFdx(surfPos);
  vec3 dy = dFdy(surfPos);
  float lx = dot(dx, dx);
  float ly = dot(dy, dy);
  if (!(lx > 1e-24 && ly > 1e-24)) return n;
  vec2 dH = vec2(dFdx(h), dFdy(h)) * strength;
  vec3 sx = dx * inversesqrt(lx);
  vec3 sy = dy * inversesqrt(ly);
  vec3 r1 = cross(sy, n);
  vec3 r2 = cross(n, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dH.x * r1 + dH.y * r2);
  vec3 b = abs(det) * n - grad;
  float lb = dot(b, b);
  return lb > 1e-24 ? b * inversesqrt(lb) : n;
}
`;
