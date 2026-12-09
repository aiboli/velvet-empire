import * as THREE from 'three';

/**
 * The city-pop sky: a deep blue zenith fading to a pale (or, at dusk, pink) horizon, with flat
 * cloud banks low over the horizon and a big soft sun — or moon — sitting on it. The dome follows
 * the camera; the horizon colour is also used for the fog, so the city melts into it.
 */

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
}`;

const frag = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uCloud;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uSunSize;
uniform float uDrift;
uniform float uStars;
uniform float uOvercast;
uniform vec3 uGlow;
uniform vec3 uMurk;
varying vec3 vDir;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.07; a *= 0.5; }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.55));

  // Sun (or moon): a crisp disc with a warm halo.
  float s = dot(d, uSunDir);
  float disc = smoothstep(cos(uSunSize), cos(uSunSize * 0.94), s);
  col += uSun * pow(max(s, 0.0), 24.0) * 0.35;
  col = mix(col, uSun, disc);

  // Flat cloud banks, projected onto a plane so they bunch up towards the horizon.
  if (h > 0.0) {
    vec2 q = d.xz / (h + 0.06);
    float n = fbm(q * vec2(0.55, 1.6) + vec2(uDrift, 0.0));
    float band = smoothstep(0.015, 0.06, h) * (1.0 - smoothstep(0.16, 0.42, h));
    float cloud = smoothstep(0.56, 0.6, n) * band;
    // Lit tops, slightly darker undersides.
    float under = smoothstep(0.6, 0.75, n);
    vec3 cc = mix(uCloud, uCloud * 0.86 + uHorizon * 0.14, under);
    col = mix(col, cc, cloud);
  } else {
    col = uHorizon;
  }

  // Stars (noir nights): small points that twinkle, none low over the horizon.
  if (h > 0.0 && uStars > 0.0) {
    vec2 sp = d.xz / (h + 1.0) * 260.0;
    float r = hash(floor(sp));
    float star = step(0.9965, r) * smoothstep(0.38, 0.0, length(fract(sp) - 0.5)) * smoothstep(0.06, 0.4, h);
    float tw = 0.6 + 0.4 * sin(uDrift * 900.0 + r * 80.0);
    col += vec3(0.85, 0.88, 1.0) * star * tw * uStars * (1.0 - disc);
  }
  // The city's own light on the haze low over the roofs.
  col += uGlow * pow(1.0 - clamp(h, 0.0, 1.0), 6.0);
  // Fog: a flat murk hides the sky.
  col = mix(col, uMurk, uOvercast);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const NOON = new THREE.Color(1.0, 0.97, 0.82);
const LOW_SUN = new THREE.Color(1.0, 0.55, 0.42);

export class SkyDome {
  readonly mesh: THREE.Mesh;
  private u = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uCloud: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 0.1, -1).normalize() },
    uSunSize: { value: 0.05 },
    uDrift: { value: 0 },
    uStars: { value: 0 },
    uOvercast: { value: 0 },
    uGlow: { value: new THREE.Color(0, 0, 0) },
    uMurk: { value: new THREE.Color(0, 0, 0) },
  };

  constructor() {
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: vert,
      fragmentShader: frag,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), mat);
    this.mesh.renderOrder = -1000;
    this.mesh.frustumCulled = false;
  }

  /**
   * Noir skies: how many stars show (0..1), how much fog hides the sky (0..1) and its colour
   * (the fog's), the city's glow on the haze.
   */
  atmosphere(stars: number, overcast: number, glow: THREE.Color, murk?: THREE.Color) {
    this.u.uStars.value = stars;
    this.u.uOvercast.value = overcast;
    this.u.uGlow.value.copy(glow);
    if (murk) this.u.uMurk.value.copy(murk);
  }

  /**
   * The disc is decorative: it hangs low over the horizon towards `toward` (x, z) — the sea in a
   * coastal city, else the way the default camera looks — rising and setting with the hour.
   */
  update(camera: THREE.Camera, top: THREE.Color, horizon: THREE.Color, cloud: THREE.Color, hour: number, dt: number, toward: readonly [number, number] = [-0.55, -0.84]) {
    this.mesh.position.copy(camera.position);
    this.u.uTop.value.copy(top);
    this.u.uHorizon.value.copy(horizon);
    this.u.uCloud.value.copy(cloud);
    this.u.uDrift.value += dt * 0.004;
    const night = hour < 5.5 || hour >= 20.5;
    // Sun sets towards the horizon in the evening, rises from it in the morning; the moon hangs higher.
    let elev: number;
    if (night) elev = 0.32;
    else if (hour < 12) elev = Math.min(0.9, 0.02 + (hour - 5.5) * 0.12);
    else elev = Math.max(0.035, 0.9 - (hour - 12) * 0.11);
    const dir = this.u.uSunDir.value.set(toward[0], 0, toward[1]).normalize();
    dir.multiplyScalar(Math.cos(Math.asin(elev))).setY(elev).normalize();
    this.u.uSunSize.value = night ? 0.035 : 0.065;
    const sun = this.u.uSun.value;
    if (night) sun.setRGB(0.92, 0.93, 1.0);
    else {
      // Gold at noon, deep coral near the horizon.
      sun.copy(NOON).lerp(LOW_SUN, 1 - Math.min(1, elev / 0.35));
    }
  }
}
