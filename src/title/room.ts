import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CityTexture, ScreenTexture, floorTexture, keyboardTexture, posterTexture, rand } from './textures';
import { sound } from '../audio/engine';

/**
 * The room behind the title screen: a dark study at dusk, low-poly and faceted. The window's
 * blinds stripe the floor with red neon, the laptop glows blue, smoke curls off a cigarette,
 * and now and then a passing car sweeps light through the blinds. Units are metres; x runs to
 * the right, y up, and z out of the back wall towards the camera.
 */

/** Where the laptop's screen is, in world space, for the camera's dive into it. */
export interface ScreenSpot {
  center: THREE.Vector3;
  /** Out of the screen, towards whoever's looking at it. */
  normal: THREE.Vector3;
  up: THREE.Vector3;
  right: THREE.Vector3;
  width: number;
  height: number;
}

const WALL = 0x3a3f52;
const room = { left: -2.4, right: 3.9, depth: 5.2, height: 3.0 };
const win = { x0: -1.5, x1: -0.1, y0: 0.95, y1: 2.5, blindsTo: 1.62 };
const DESK_Y = 0.76;
/** The neon light's strength (candela). */
const NEON = 700;
/** How bright the laptop screen is at rest (linear; 1 = as painted). */
export const SCREEN_DIM = 0.62;

const mat = (color: number, o: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...o });

function mesh(geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
}

/** A box sitting with its bottom at y. */
function box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) {
  return mesh(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z);
}

/** A plane with its inside vertices nudged off-true, so flat shading breaks it into facets. */
function facets(w: number, h: number, sx: number, sy: number, amount: number, seed: number) {
  const geo = new THREE.PlaneGeometry(w, h, sx, sy);
  const p = geo.attributes.position;
  const r = rand(seed);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const edge = Math.abs(Math.abs(x) - w / 2) < 1e-4 || Math.abs(Math.abs(y) - h / 2) < 1e-4;
    if (edge) continue;
    p.setXYZ(i, x + (r() - 0.5) * (w / sx) * 0.5, y + (r() - 0.5) * (h / sy) * 0.5, (r() - 0.5) * amount);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A piece of wall from (x0, y0) to (x1, y1) in the wall's own plane. */
function wallPiece(x0: number, y0: number, x1: number, y1: number, m: THREE.Material, seed: number) {
  const w = x1 - x0;
  const h = y1 - y0;
  const geo = facets(w, h, Math.max(1, Math.round(w * 2.2)), Math.max(1, Math.round(h * 2.2)), 0.05, seed);
  const o = mesh(geo, m, (x0 + x1) / 2, (y0 + y1) / 2, 0);
  return o;
}

/** A leaf folded along its midrib, base at the origin, pointing up +y. */
function leafGeometry(len: number, wid: number) {
  const fold = wid * 0.35;
  const base = [0, 0, 0];
  const tip = [0, len, 0];
  const left = [-wid, len * 0.42, fold];
  const right = [wid, len * 0.42, fold];
  const mid = [0, len * 0.42, -fold * 0.3];
  const tris = [base, left, mid, left, tip, mid, base, mid, right, mid, tip, right].flat();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Soft round particles (smoke, dust), each with its own size and opacity. */
class Particles {
  readonly points: THREE.Points;
  readonly pos: Float32Array;
  readonly size: Float32Array;
  readonly alpha: Float32Array;
  private geo = new THREE.BufferGeometry();

  constructor(count: number, color: number, additive: boolean) {
    this.pos = new Float32Array(count * 3);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uScale: { value: 800 } },
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        uniform float uScale;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
          vAlpha = aAlpha;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.0, 1.0, d)) * vAlpha;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uColor, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, material);
    this.points.frustumCulled = false;
  }

  set scale(px: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.uScale.value = px;
  }

  flush() {
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}

interface Puff {
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  seed: number;
}

export class Room {
  readonly scene = new THREE.Scene();
  readonly screenTex = new ScreenTexture();
  readonly screen: ScreenSpot;
  /** Dimmed a little at rest so the screen doesn't blow out; full strength as the camera arrives. */
  readonly screenMat = new THREE.MeshBasicMaterial({ map: this.screenTex.tex, color: new THREE.Color(SCREEN_DIM, SCREEN_DIM, SCREEN_DIM) });
  private city = new CityTexture();
  private neon: THREE.SpotLight;
  private car: THREE.SpotLight;
  private carRun = { t: -1, next: 6 };
  private flicker = { t: -1, next: 7 };
  private tip!: THREE.MeshStandardMaterial;
  private tipLight!: THREE.PointLight;
  private tipAt = new THREE.Vector3();
  private vines: { g: THREE.Object3D; phase: number }[] = [];
  private smoke = new Particles(90, 0xb4bcd8, false);
  private puffs: Puff[] = [];
  private spawn = 0;
  private dust = new Particles(70, 0xff9aa8, true);
  private motes: { x: number; y: number; z: number; vx: number; vy: number; vz: number; tw: number }[] = [];
  private beamFrom = new THREE.Vector3();
  private beamDir = new THREE.Vector3();

  constructor() {
    RectAreaLightUniformsLib.init();
    const s = this.scene;
    s.background = new THREE.Color(0x07060d);

    this.buildRoom();
    this.buildWindow();
    this.buildDesk();
    this.buildChair();
    this.buildShelf();
    this.buildPoster();
    this.screen = this.buildLaptop();
    this.buildDeskThings();

    // Light: a dim blue room, red neon through the blinds, the laptop's glow.
    s.add(new THREE.HemisphereLight(0x72768e, 0x40343c, 4.6));
    const fill = new THREE.DirectionalLight(0x8a8cc0, 1.4);
    fill.position.set(2.5, 3, 6);
    s.add(fill);

    // High and steep, so the blinds' stripes fall on the floor in front of the desk.
    this.neon = new THREE.SpotLight(0xff4d6a, NEON, 0, 0.2, 0.25, 2);
    this.neon.position.set(-3.1, 7.4, -3.4);
    this.neon.target.position.set(0.1, 0, 1.0);
    this.shadow(this.neon, 2048);
    s.add(this.neon, this.neon.target);
    this.beamFrom.copy(this.neon.position);
    this.beamDir.subVectors(this.neon.target.position, this.neon.position).normalize();

    this.car = new THREE.SpotLight(0xffe2b8, 0, 0, 0.3, 0.6, 2);
    this.car.position.set(-9, 1.3, -8);
    this.shadow(this.car, 1024);
    s.add(this.car, this.car.target);

    const glow = new THREE.RectAreaLight(0x6d8cff, 7, this.screen.width, this.screen.height);
    glow.position.copy(this.screen.center);
    glow.lookAt(this.screen.center.clone().add(this.screen.normal));
    s.add(glow);
    // RectAreaLights only shine forwards; this one washes the wall behind the screen.
    const halo = new THREE.PointLight(0x5a74ff, 0.5, 1.4, 2);
    halo.position.copy(this.screen.center).addScaledVector(this.screen.normal, -0.25).addScaledVector(this.screen.up, 0.12);
    s.add(halo);

    s.add(this.smoke.points, this.dust.points);
    const r = rand(3);
    for (let i = 0; i < 70; i++) {
      this.motes.push({
        x: -1.4 + r() * 2.4,
        y: 0.2 + r() * 2.2,
        z: 0.2 + r() * 2.8,
        vx: (r() - 0.5) * 0.01,
        vy: (r() - 0.5) * 0.01,
        vz: (r() - 0.5) * 0.01,
        tw: r() * 10,
      });
    }
  }

  private shadow(l: THREE.SpotLight, size: number) {
    l.castShadow = true;
    l.shadow.mapSize.set(size, size);
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    l.shadow.camera.near = 0.5;
    l.shadow.camera.far = 20;
  }

  /** Particle sizes are in metres; this turns them into pixels for the current view. */
  setPixelScale(px: number) {
    this.smoke.scale = px;
    this.dust.scale = px;
  }

  // ------------------------------------------------------------ building

  private buildRoom() {
    const s = this.scene;
    const wall = mat(WALL, { shadowSide: THREE.DoubleSide });
    const { left, right, depth, height } = room;
    // Back wall, in pieces around the window.
    const back = new THREE.Group();
    back.add(
      wallPiece(left, 0, win.x0, height, wall, 1),
      wallPiece(win.x1, 0, right, height, wall, 2),
      wallPiece(win.x0, 0, win.x1, win.y0, wall, 3),
      wallPiece(win.x0, win.y1, win.x1, height, wall, 4),
    );
    s.add(back);
    // Side walls.
    const lw = wallPiece(0, 0, depth, height, wall, 5);
    lw.rotation.y = Math.PI / 2;
    lw.position.set(left, height / 2, depth / 2);
    const rw = wallPiece(0, 0, depth, height, wall, 6);
    rw.rotation.y = -Math.PI / 2;
    rw.position.set(right, height / 2, depth / 2);
    s.add(lw, rw);
    // Ceiling, so light can't leak in over the walls.
    const ceil = mesh(new THREE.PlaneGeometry(right - left, depth), wall, (left + right) / 2, height, depth / 2);
    ceil.rotation.x = Math.PI / 2;
    s.add(ceil);

    // Floorboards and a rug.
    const ft = floorTexture();
    ft.repeat.set((right - left) / 1.2, depth / 2.4);
    const floor = mesh(
      new THREE.PlaneGeometry(right - left, depth),
      new THREE.MeshStandardMaterial({ map: ft, color: 0xb8a0a8, roughness: 0.7 }),
      (left + right) / 2,
      0,
      depth / 2,
      false,
    );
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    const rug = mesh(facets(2.6, 2.4, 5, 4, 0.01, 9), mat(0x3a1822, { roughness: 1 }), 2.2, 0.006, 2.9, false);
    rug.rotation.x = -Math.PI / 2;
    s.add(rug);
    // Skirting boards.
    const skirt = mat(0x22263a);
    s.add(box(right - left, 0.1, 0.02, skirt, (left + right) / 2, 0, 0.01));
  }

  private buildWindow() {
    const s = this.scene;
    const frame = mat(0x2a2232, { roughness: 0.6 });
    const reveal = mat(0x262a3c, { shadowSide: THREE.DoubleSide });
    const D = 0.16; // wall thickness
    const { x0, x1, y0, y1 } = win;
    const w = x1 - x0;
    const h = y1 - y0;
    // The opening's sides.
    const side = (geo: THREE.BufferGeometry, x: number, y: number, z: number, rx: number, ry: number) => {
      const o = mesh(geo, reveal, x, y, z);
      o.rotation.set(rx, ry, 0);
      s.add(o);
    };
    side(new THREE.PlaneGeometry(D, h), x0, (y0 + y1) / 2, -D / 2, 0, Math.PI / 2);
    side(new THREE.PlaneGeometry(D, h), x1, (y0 + y1) / 2, -D / 2, 0, -Math.PI / 2);
    side(new THREE.PlaneGeometry(w, D), (x0 + x1) / 2, y1, -D / 2, Math.PI / 2, 0);
    // Sill, frame and the cross of the window bars.
    s.add(box(w + 0.16, 0.035, D + 0.09, mat(0x3a3246), (x0 + x1) / 2, y0 - 0.035, -D / 2 + 0.045));
    const z = -D + 0.03;
    const bar = 0.045;
    s.add(
      box(w, bar, 0.05, frame, (x0 + x1) / 2, y0, z),
      box(w, bar, 0.05, frame, (x0 + x1) / 2, y1 - bar, z),
      box(bar, h, 0.05, frame, x0 + bar / 2, y0, z),
      box(bar, h, 0.05, frame, x1 - bar / 2, y0, z),
      box(bar * 0.7, h, 0.04, frame, (x0 + x1) / 2, y0, z),
      box(w, bar * 0.7, 0.04, frame, (x0 + x1) / 2, y0 + h * 0.42, z),
    );

    // Blinds over the top part, slats tilted so the light comes through in stripes.
    const slat = mat(0x5a2a36, { emissive: 0x3a0a16, emissiveIntensity: 0.6, roughness: 0.5 });
    const top = y1 - 0.06;
    s.add(box(w + 0.04, 0.05, 0.07, frame, (x0 + x1) / 2, top, -0.03));
    for (let y = top - 0.05; y > win.blindsTo; y -= 0.06) {
      const o = mesh(new THREE.BoxGeometry(w - 0.02, 0.004, 0.056), slat, (x0 + x1) / 2, y, -0.03);
      o.rotation.x = 0.85;
      s.add(o);
    }
    s.add(box(w, 0.022, 0.055, frame, (x0 + x1) / 2, win.blindsTo - 0.03, -0.03));

    // The city outside.
    const city = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 9.75),
      new THREE.MeshBasicMaterial({ map: this.city.tex, fog: false }),
    );
    city.position.set(-1.2, 1.2, -11);
    s.add(city);
  }

  private buildDesk() {
    const s = this.scene;
    const wood = mat(0x584652);
    const x0 = 0.75;
    const x1 = 2.75;
    const z0 = 0.06;
    const z1 = 0.78;
    const zc = (z0 + z1) / 2;
    s.add(box(x1 - x0, 0.045, z1 - z0, wood, (x0 + x1) / 2, DESK_Y - 0.045, zc));
    // Legs on the left, a crossbar, and a pedestal of drawers on the right.
    const leg = 0.05;
    s.add(
      box(leg, DESK_Y - 0.045, leg, wood, x0 + 0.06, 0, z1 - 0.06),
      box(leg, DESK_Y - 0.045, leg, wood, x0 + 0.06, 0, z0 + 0.06),
      box(leg * 0.7, 0.05, z1 - z0 - 0.15, wood, x0 + 0.06, 0.12, zc),
      box(x1 - x0 - 0.6, 0.06, 0.02, wood, (x0 + x1) / 2 - 0.25, DESK_Y - 0.11, z0 + 0.06),
    );
    const px0 = 2.18;
    s.add(box(x1 - px0 - 0.02, DESK_Y - 0.06, z1 - z0 - 0.04, wood, (px0 + x1) / 2, 0, zc));
    const front = mat(0x624e5a);
    const handle = mat(0x2a2028, { roughness: 0.4, metalness: 0.4 });
    const dw = x1 - px0 - 0.08;
    const pc = (px0 + x1) / 2;
    for (const [y, hgt] of [
      [0.06, 0.3],
      [0.39, 0.27],
    ]) {
      s.add(box(dw, hgt, 0.025, front, pc, y, z1 - 0.01));
      s.add(box(0.14, 0.025, 0.03, handle, pc, y + hgt * 0.55, z1 + 0.01));
    }
  }

  private buildChair() {
    const chair = new THREE.Group();
    const fabric = mat(0x5c4656);
    const legM = mat(0x3a2c36);
    // Seat.
    const seat = new THREE.Shape();
    seat.moveTo(-0.23, -0.2);
    seat.lineTo(0.23, -0.2);
    seat.lineTo(0.25, 0.2);
    seat.lineTo(-0.25, 0.2);
    seat.closePath();
    const seatGeo = new THREE.ExtrudeGeometry(seat, { depth: 0.05, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 });
    seatGeo.rotateX(Math.PI / 2);
    chair.add(mesh(seatGeo, fabric, 0, 0.5, 0));
    // A shell back, curved round the sitter.
    const back = new THREE.Shape();
    back.moveTo(-0.24, 0);
    back.lineTo(0.24, 0);
    back.lineTo(0.27, 0.36);
    back.quadraticCurveTo(0.26, 0.46, 0.16, 0.48);
    back.lineTo(-0.16, 0.48);
    back.quadraticCurveTo(-0.26, 0.46, -0.27, 0.36);
    back.closePath();
    const backGeo = new THREE.ExtrudeGeometry(back, { depth: 0.04, curveSegments: 2, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 1 });
    const p = backGeo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) * p.getX(i) * 1.8);
    backGeo.computeVertexNormals();
    const b = mesh(backGeo, fabric, 0, 0.56, 0.2);
    b.rotation.x = -0.12;
    chair.add(b);
    // Splayed legs.
    for (const [x, z] of [
      [-0.19, -0.16],
      [0.19, -0.16],
      [-0.19, 0.17],
      [0.19, 0.17],
    ]) {
      const l = mesh(new THREE.CylinderGeometry(0.02, 0.013, 0.5, 5), legM, x * 1.12, 0.25, z * 1.12);
      l.rotation.set(z * 0.5, 0, -x * 0.5);
      chair.add(l);
    }
    chair.position.set(0.84, 0, 1.0);
    chair.rotation.y = -0.46;
    this.scene.add(chair);
  }

  private buildShelf() {
    const s = this.scene;
    const wood = mat(0x3e3040);
    const y = 1.74;
    const x0 = 0.18;
    const x1 = 1.62;
    s.add(box(x1 - x0, 0.04, 0.26, wood, (x0 + x1) / 2, y, 0.13));
    for (const x of [x0 + 0.2, x1 - 0.2]) {
      const br = new THREE.Shape();
      br.moveTo(0, 0);
      br.lineTo(0.2, 0);
      br.lineTo(0, -0.2);
      br.closePath();
      const geo = new THREE.ExtrudeGeometry(br, { depth: 0.035, bevelEnabled: false });
      geo.rotateY(-Math.PI / 2);
      s.add(mesh(geo, wood, x + 0.0175, y, 0.02));
    }
    // Books: a box file, then upright and leaning books.
    s.add(box(0.13, 0.27, 0.2, mat(0x8c8e9c), x0 + 0.12, y + 0.04, 0.13));
    const colors = [0x6e2a34, 0x4a2430, 0x7a3040, 0x3c2a40];
    let x = x0 + 0.21;
    colors.forEach((c, i) => {
      const hgt = 0.2 + ((i * 7) % 5) * 0.012;
      s.add(box(0.036, hgt, 0.17, mat(c), x, y + 0.04, 0.12));
      x += 0.04;
    });
    const lean = box(0.036, 0.21, 0.17, mat(0x5a2632), x + 0.04, y + 0.04, 0.12);
    lean.rotation.z = -0.32;
    lean.position.x += 0.03;
    s.add(lean);

    // A plant whose vines hang over the edge and stir a little.
    const potX = x1 - 0.3;
    const pot = mesh(new THREE.CylinderGeometry(0.1, 0.075, 0.15, 7), mat(0x8a8c9a), potX, y + 0.04 + 0.075, 0.13);
    s.add(pot);
    const leafM = mat(0x6f8c5a, { side: THREE.DoubleSide, roughness: 0.7 });
    const leafDark = mat(0x55704a, { side: THREE.DoubleSide, roughness: 0.7 });
    const r = rand(12);
    const top = new THREE.Vector3(potX, y + 0.19, 0.13);
    // A tuft on top.
    for (let i = 0; i < 7; i++) {
      const lf = mesh(leafGeometry(0.11, 0.045), i % 2 ? leafM : leafDark, top.x, top.y - 0.02, top.z);
      lf.rotation.set(-0.5 + r() * 1.0, r() * Math.PI * 2, -0.6 + r() * 1.2);
      s.add(lf);
    }
    // Hanging vines.
    const vines = [
      { dx: 0.1, dz: 0.2, n: 7 },
      { dx: 0.26, dz: 0.16, n: 9 },
      { dx: -0.16, dz: 0.2, n: 5 },
      { dx: 0.36, dz: 0.1, n: 6 },
      { dx: -0.3, dz: 0.14, n: 4 },
    ];
    for (const v of vines) {
      const g = new THREE.Group();
      g.position.copy(top);
      for (let i = 0; i < v.n; i++) {
        const k = i / v.n;
        const px = v.dx * (0.6 + k * 0.6) + Math.sin(i * 1.7) * 0.02;
        const py = 0.02 - i * 0.075 - k * k * 0.04;
        const pz = v.dz * Math.min(1, 0.4 + i * 0.25);
        const lf = mesh(leafGeometry(0.085 + r() * 0.03, 0.04 + r() * 0.01), i % 3 ? leafM : leafDark, px, py, pz);
        lf.rotation.set(Math.PI - 0.4 + r() * 0.5, r() * Math.PI * 2, (r() - 0.5) * 0.8);
        g.add(lf);
      }
      s.add(g);
      this.vines.push({ g, phase: r() * 6 });
    }
  }

  private buildPoster() {
    const s = this.scene;
    const map = posterTexture();
    const [px, py] = [2.66, 1.56];
    const poster = mesh(
      new THREE.PlaneGeometry(0.54, 0.72),
      // A touch of self-light so it reads in the gloom, like the reference's poster.
      new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.18, roughness: 0.9 }),
      px,
      py,
      0.008,
      false,
    );
    poster.rotation.z = 0.025;
    s.add(poster);
    const tape = mat(0x8a8a96, { roughness: 0.6, transparent: true, opacity: 0.85 });
    for (const [dx, dy, rot] of [
      [-0.26, 0.35, 0.7],
      [0.26, 0.36, -0.7],
      [-0.27, -0.35, -0.7],
      [0.27, -0.34, 0.7],
    ]) {
      const t = mesh(new THREE.PlaneGeometry(0.1, 0.032), tape, px + dx, py + dy, 0.01, false);
      t.rotation.z = rot;
      s.add(t);
    }
  }

  private buildLaptop(): ScreenSpot {
    const s = this.scene;
    const body = new THREE.MeshStandardMaterial({ color: 0x3b4058, roughness: 0.45, metalness: 0.35, flatShading: true });
    const lap = new THREE.Group();
    lap.position.set(1.84, DESK_Y, 0.42);
    lap.rotation.y = -0.06;
    const base = mesh(new THREE.BoxGeometry(0.33, 0.016, 0.225), body, 0, 0.008, 0);
    const deck = new THREE.Mesh(
      new THREE.PlaneGeometry(0.31, 0.21),
      new THREE.MeshStandardMaterial({ map: keyboardTexture(), roughness: 0.6, metalness: 0.2 }),
    );
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = 0.0165;
    deck.receiveShadow = true;
    lap.add(base, deck);
    // The lid, hinged at the back edge and tilted back.
    const lid = new THREE.Group();
    lid.position.set(0, 0.016, -0.11);
    lid.rotation.x = -0.27;
    lid.add(mesh(new THREE.BoxGeometry(0.33, 0.22, 0.009), body, 0, 0.11, -0.0045));
    const sw = 0.296;
    const sh = sw / (ScreenTexture.W / ScreenTexture.H);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), this.screenMat);
    screen.position.set(0, 0.117, 0.0006);
    lid.add(screen);
    lap.add(lid);
    s.add(lap);

    s.updateMatrixWorld(true);
    const m = screen.matrixWorld;
    const center = new THREE.Vector3().setFromMatrixPosition(m);
    const normal = new THREE.Vector3(0, 0, 1).transformDirection(m);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(m);
    const right = new THREE.Vector3(1, 0, 0).transformDirection(m);
    return { center, normal, up, right, width: sw, height: sh };
  }

  private buildDeskThings() {
    const s = this.scene;
    const y = DESK_Y;
    // Ashtray, with a cigarette resting on the rim.
    const glass = new THREE.MeshStandardMaterial({ color: 0x80869a, roughness: 0.25, metalness: 0.2, flatShading: true });
    const tray = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.07, 0),
        new THREE.Vector2(0.076, 0.026),
        new THREE.Vector2(0.064, 0.03),
        new THREE.Vector2(0.05, 0.012),
        new THREE.Vector2(0, 0.012),
      ],
      8,
    );
    const ax = 1.2;
    const az = 0.5;
    s.add(mesh(tray, glass, ax, y, az));
    const cig = new THREE.Group();
    cig.position.set(ax + 0.055, y + 0.03, az + 0.01);
    cig.rotation.set(0, 0.5, -0.12);
    const paper = mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 6), mat(0xe6e0d4), 0, 0, 0);
    paper.rotation.z = Math.PI / 2;
    const filter = mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.02, 6), mat(0xc08a50), 0.04, 0, 0);
    filter.rotation.z = Math.PI / 2;
    const ash = mesh(new THREE.CylinderGeometry(0.0044, 0.0044, 0.012, 6), mat(0x7a7a80), -0.036, 0, 0);
    ash.rotation.z = Math.PI / 2;
    this.tip = new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff5a1a, emissiveIntensity: 2 });
    const tip = mesh(new THREE.CylinderGeometry(0.0046, 0.0046, 0.004, 6), this.tip, -0.044, 0, 0, false);
    tip.rotation.z = Math.PI / 2;
    cig.add(paper, filter, ash, tip);
    s.add(cig);
    s.updateMatrixWorld(true);
    tip.getWorldPosition(this.tipAt);
    this.tipLight = new THREE.PointLight(0xff6a2a, 0.04, 0.5, 2);
    this.tipLight.position.copy(this.tipAt).y += 0.02;
    s.add(this.tipLight);

    // Pencil cup.
    const cupX = 1.48;
    const cupZ = 0.26;
    s.add(mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.11, 8), mat(0x5e6070), cupX, y + 0.055, cupZ));
    const wood = mat(0xc9a070);
    const lead = mat(0x3a3036);
    [
      [0.012, 0.01, 0.18, 0.2],
      [-0.012, 0.008, -0.22, 0.15],
      [0.004, -0.014, 0.05, -0.2],
    ].forEach(([dx, dz, rz, rx]) => {
      const p = new THREE.Group();
      p.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 6), wood, 0, 0, 0));
      p.add(mesh(new THREE.ConeGeometry(0.004, 0.018, 6), lead, 0, 0.094, 0));
      p.position.set(cupX + dx, y + 0.12, cupZ + dz);
      p.rotation.set(rx, 0, rz);
      s.add(p);
    });

    // Coffee mug.
    const mug = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.04, 0),
        new THREE.Vector2(0.043, 0.006),
        new THREE.Vector2(0.044, 0.1),
        new THREE.Vector2(0.038, 0.1),
        new THREE.Vector2(0.037, 0.012),
        new THREE.Vector2(0, 0.012),
      ],
      9,
    );
    const mx = 2.36;
    const mz = 0.4;
    s.add(mesh(mug, mat(0xb4b8c6, { roughness: 0.5 }), mx, y, mz));
    const handle = mesh(new THREE.TorusGeometry(0.028, 0.008, 4, 8, Math.PI), mat(0xb4b8c6, { roughness: 0.5 }), mx + 0.044, y + 0.05, mz);
    handle.rotation.z = -Math.PI / 2;
    s.add(handle);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.037, 9), mat(0x2a1610, { roughness: 0.2 }));
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.set(mx, y + 0.085, mz);
    s.add(coffee);

    // A hardback lying on the desk.
    const book = new THREE.Group();
    book.add(box(0.2, 0.045, 0.27, mat(0x5a1e2a), 0, 0, 0));
    book.add(box(0.19, 0.035, 0.255, mat(0xd2c8b8), 0.006, 0.005, 0));
    book.position.set(2.6, y, 0.36);
    book.rotation.y = 0.12;
    s.add(book);
  }

  // ------------------------------------------------------------ animation

  update(time: number, dt: number) {
    this.screenTex.update(dt);
    this.city.update(dt);

    // Neon that hums, and every so often stutters.
    let neon = 1 + Math.sin(time * 13) * 0.015 + Math.sin(time * 2.1) * 0.03;
    const f = this.flicker;
    if (f.t < 0) {
      f.next -= dt;
      if (f.next <= 0) {
        f.t = 0;
        sound.play('title.neon', { pan: -0.6 });
      }
    } else {
      f.t += dt;
      const k = f.t;
      if ((k > 0.05 && k < 0.11) || (k > 0.2 && k < 0.24) || (k > 0.33 && k < 0.5)) neon *= 0.35;
      if (k > 0.6) {
        f.t = -1;
        f.next = 9 + Math.random() * 9;
      }
    }
    this.neon.intensity = NEON * neon;

    // A car going by in the street, its headlights raking through the blinds.
    const c = this.carRun;
    if (c.t < 0) {
      c.next -= dt;
      if (c.next <= 0) {
        c.t = 0;
        sound.play('title.car', { pan: -0.3 });
      }
      this.car.intensity = 0;
    } else {
      c.t += dt;
      const u = c.t / 3.4;
      this.car.position.set(-10 + u * 15, 1.2, -8);
      this.car.target.position.set(3.2 - u * 5.5, 0.9, 2.2);
      this.car.intensity = 260 * Math.pow(Math.sin(Math.PI * Math.min(1, u)), 2);
      if (u >= 1) {
        c.t = -1;
        c.next = 13 + Math.random() * 10;
      }
    }

    // The cigarette: a slow glow, and smoke.
    const drag = Math.pow(Math.max(0, Math.sin(time * 0.45)), 6);
    this.tip.emissiveIntensity = 1.6 + drag * 3;
    this.tipLight.intensity = 0.03 + drag * 0.06;
    this.spawn += dt * 14;
    while (this.spawn >= 1 && this.puffs.length < 90) {
      this.spawn -= 1;
      this.puffs.push({ age: 0, life: 4 + Math.random() * 2.5, x: this.tipAt.x, y: this.tipAt.y + 0.005, z: this.tipAt.z, seed: Math.random() * 100 });
    }
    this.spawn = Math.min(this.spawn, 1);
    const sm = this.smoke;
    let i = 0;
    for (const p of this.puffs) p.age += dt;
    this.puffs = this.puffs.filter((p) => p.age < p.life);
    for (const p of this.puffs) {
      const k = p.age / p.life;
      const rise = 0.055 + k * 0.03;
      p.y += rise * dt;
      p.x += (Math.sin(p.age * 1.3 + p.seed) * 0.012 + 0.006) * dt + Math.sin(time * 0.3) * 0.002 * dt;
      p.z += Math.cos(p.age * 1.1 + p.seed * 1.7) * 0.01 * dt;
      sm.pos[i * 3] = p.x + Math.sin(p.age * 2.2 + p.seed) * 0.01 * k;
      sm.pos[i * 3 + 1] = p.y;
      sm.pos[i * 3 + 2] = p.z;
      sm.size[i] = 0.014 + k * 0.17;
      sm.alpha[i] = Math.min(1, p.age / 0.5) * (1 - k) * (1 - k) * 0.42;
      i++;
    }
    for (; i < 90; i++) sm.alpha[i] = 0;
    sm.flush();

    // Dust that shows only where the neon falls.
    const d = this.dust;
    const v = new THREE.Vector3();
    this.motes.forEach((m, j) => {
      m.x += (m.vx + Math.sin(time * 0.2 + j) * 0.004) * dt;
      m.y += (m.vy + Math.sin(time * 0.17 + j * 1.3) * 0.004) * dt;
      m.z += m.vz * dt;
      if (m.y < 0.1) m.y = 2.4;
      if (m.y > 2.5) m.y = 0.1;
      v.set(m.x, m.y, m.z).sub(this.beamFrom);
      const along = v.dot(this.beamDir);
      const off = v.addScaledVector(this.beamDir, -along).length();
      const inBeam = 1 - Math.min(1, off / 0.55);
      d.pos[j * 3] = m.x;
      d.pos[j * 3 + 1] = m.y;
      d.pos[j * 3 + 2] = m.z;
      d.size[j] = 0.012;
      d.alpha[j] = inBeam * inBeam * (0.5 + 0.5 * Math.sin(time * 1.3 + m.tw)) * 0.9 * neon;
    });
    d.flush();

    for (const vn of this.vines) vn.g.rotation.z = Math.sin(time * 0.55 + vn.phase) * 0.035;
  }
}
