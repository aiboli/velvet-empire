import * as THREE from 'three';
import { BASE_Y } from './layout';
import { box, cyl, merge, xf } from './props';

/**
 * The "cha-ching" when a booking pays out: gold coins (and, for big payouts, banknotes) burst
 * from the venue's roof, bounce and settle around it, while a golden beam and a ring pulse at
 * its base. Everything lives in a few fixed-size instanced meshes that never leave the scene,
 * so a payout adds no draw calls, no lights and never forces a shader compile mid-game.
 */

const MAX_COINS = 260;
const MAX_BILLS = 90;
const MAX_GLOWS = 24;
const GRAVITY = 24;
const GOLD = new THREE.Color(0xffc23a);

/** How much a payout throws: more money, more coins; bills only for big ones. */
export function payoutBits(amount: number) {
  const a = Math.max(0, amount);
  return {
    coins: Math.round(THREE.MathUtils.clamp(6 + Math.sqrt(a) * 0.45, 6, 34)),
    bills: Math.round(THREE.MathUtils.clamp((a - 450) / 220, 0, 12)),
  };
}

interface Bit {
  bill: boolean;
  p: THREE.Vector3;
  v: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  age: number;
  life: number;
  ground: number;
  phase: number;
  bounces: number;
  settled: boolean;
}

interface Glow {
  beam: boolean;
  x: number;
  z: number;
  age: number;
  life: number;
  delay: number;
  size: number;
}

function coinGeometry() {
  // Thin disc with a raised, lighter face so the flips catch the light.
  return merge([cyl(0.7, 0.7, 0.15, 12, 0xe0a225), cyl(0.48, 0.48, 0.19, 12, 0xffd970)]);
}

function billGeometry() {
  return merge([
    box(1.8, 0.04, 0.9, 0x3d9c55),
    box(1.32, 0.048, 0.56, 0x8fd99c),
    box(0.34, 0.056, 0.34, 0x2a6e3c),
    box(0.14, 0.056, 0.14, 0x2a6e3c, xf(0.7, 0, 0.29)),
    box(0.14, 0.056, 0.14, 0x2a6e3c, xf(-0.7, 0, -0.29)),
  ]);
}

/** Vertex brightness for additive glows: black is invisible, so colour doubles as opacity. */
function shade(geo: THREE.BufferGeometry, brightness: (x: number, y: number, z: number) => number) {
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const b = brightness(pos.getX(i), pos.getY(i), pos.getZ(i));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function ringGeometry() {
  // A shockwave: bright at the outer edge, fading to nothing inside.
  const g = new THREE.RingGeometry(0.8, 1, 64, 1).rotateX(-Math.PI / 2);
  return shade(g, (x, _y, z) => {
    const r = Math.hypot(x, z);
    return r > 0.95 ? 1 : 0;
  });
}

function beamGeometry() {
  // An open tube, bright at the bottom and fading out towards the top.
  const g = new THREE.CylinderGeometry(1, 1, 1, 24, 6, true).translate(0, 0.5, 0);
  return shade(g, (_x, y) => Math.pow(1 - y, 2.2));
}

function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, max: number, colors = false) {
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  // Creating the colour buffer now keeps the shader the same from the first frame on.
  if (colors) for (let i = 0; i < max; i++) m.setColorAt(i, new THREE.Color(0));
  m.count = 0;
  m.frustumCulled = false;
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

export class PayoutFx {
  readonly root = new THREE.Group();
  private coinMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.35,
    roughness: 0.32,
    flatShading: true,
    emissive: 0xffb300,
    emissiveIntensity: 0.3,
  });
  private billMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.75,
    flatShading: true,
    emissive: 0x1d6b33,
    emissiveIntensity: 0.25,
  });
  private glowMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  private coins = instanced(coinGeometry(), this.coinMat, MAX_COINS);
  private bills = instanced(billGeometry(), this.billMat, MAX_BILLS);
  private rings = instanced(ringGeometry(), this.glowMat, MAX_GLOWS, true);
  private beams = instanced(beamGeometry(), this.glowMat, MAX_GLOWS, true);
  private bits: Bit[] = [];
  private glows: Glow[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private at = new THREE.Vector3();
  private c = new THREE.Color();

  constructor() {
    this.root.add(this.coins, this.bills, this.rings, this.beams);
  }

  /** A payout at a venue: `top` is the middle of its roof, `base` the ground at its centre. */
  burst(top: THREE.Vector3, base: THREE.Vector3, amount: number) {
    const { coins, bills } = payoutBits(amount);
    let liveCoins = 0;
    let liveBills = 0;
    for (const b of this.bits) {
      if (b.bill) liveBills++;
      else liveCoins++;
    }
    const ground = base.y;
    for (let i = 0; i < Math.min(coins, MAX_COINS - liveCoins); i++) {
      const a = Math.random() * Math.PI * 2;
      const out = 3.4 + Math.random() * 3.4;
      this.bits.push({
        bill: false,
        p: new THREE.Vector3(top.x + (Math.random() - 0.5) * 1.2, top.y, top.z + (Math.random() - 0.5) * 1.2),
        v: new THREE.Vector3(Math.cos(a) * out, 10 + Math.random() * 6, Math.sin(a) * out),
        rot: new THREE.Euler(Math.random() * 3, Math.random() * 3, 0),
        spin: new THREE.Vector3(9 + Math.random() * 9, 1 + Math.random() * 3, 0),
        // A short stagger turns the burst into a fountain rather than one clump.
        age: -i * 0.022,
        life: 2.3 + Math.random() * 0.5,
        ground: ground + 0.1,
        phase: Math.random() * 10,
        bounces: 0,
        settled: false,
      });
    }
    for (let i = 0; i < Math.min(bills, MAX_BILLS - liveBills); i++) {
      const a = Math.random() * Math.PI * 2;
      const out = 2.8 + Math.random() * 2;
      this.bits.push({
        bill: true,
        p: new THREE.Vector3(top.x, top.y + 0.3, top.z),
        v: new THREE.Vector3(Math.cos(a) * out, 6 + Math.random() * 3, Math.sin(a) * out),
        rot: new THREE.Euler(0, Math.random() * 6, 0),
        spin: new THREE.Vector3(0, (Math.random() - 0.5) * 3, 0),
        age: -0.12 - i * 0.06,
        life: 3.2 + Math.random() * 0.6,
        ground: ground + 0.04,
        phase: Math.random() * 10,
        bounces: 0,
        settled: false,
      });
    }
    const size = THREE.MathUtils.clamp(0.85 + Math.sqrt(Math.max(0, amount)) / 90, 0.85, 1.3);
    // One beam and two rings per payout; a crowded moment simply skips the extra glow.
    if (this.glows.length + 3 > MAX_GLOWS) return;
    const add = (g: Omit<Glow, 'age'>) => this.glows.push({ ...g, age: 0 });
    add({ beam: true, x: base.x, z: base.z, life: 1.1, delay: 0, size });
    add({ beam: false, x: base.x, z: base.z, life: 0.95, delay: 0, size });
    add({ beam: false, x: base.x, z: base.z, life: 0.95, delay: 0.2, size: size * 0.8 });
  }

  clear() {
    this.bits = [];
    this.glows = [];
    this.coins.count = this.bills.count = this.rings.count = this.beams.count = 0;
  }

  update(dt: number, night: number) {
    this.coinMat.emissiveIntensity = 0.25 + 0.5 * night;
    this.billMat.emissiveIntensity = 0.2 + 0.5 * night;
    for (const b of this.bits) this.step(b, dt);
    this.bits = this.bits.filter((b) => b.age < b.life);
    this.glows = this.glows.filter((g) => (g.age += dt) < g.delay + g.life);
    this.draw();
  }

  private step(b: Bit, dt: number) {
    b.age += dt;
    if (b.age < 0) return;
    const { p, v } = b;
    if (b.settled) {
      // Lying on the ground: coast to a stop and stop spinning.
      const k = Math.exp(-7 * dt);
      v.x *= k;
      v.z *= k;
      p.x += v.x * dt;
      p.z += v.z * dt;
      b.spin.multiplyScalar(k);
      b.rot.y += b.spin.y * dt;
      b.rot.x += (Math.round(b.rot.x / Math.PI) * Math.PI - b.rot.x) * (1 - k);
      b.rot.z += -b.rot.z * (1 - k);
      return;
    }
    if (b.bill && v.y < 0) {
      // Past the top a banknote stops falling like a stone and flutters down.
      v.y += (-3.2 - v.y) * (1 - Math.exp(-3 * dt));
      p.x += Math.cos(b.phase + b.age * 3.1) * 1.3 * dt;
      p.z += Math.sin(b.phase * 1.3 + b.age * 2.6) * 1.3 * dt;
      v.x *= Math.exp(-0.8 * dt);
      v.z *= Math.exp(-0.8 * dt);
      b.rot.x = Math.sin(b.age * 4.2 + b.phase) * 0.7;
      b.rot.z = Math.cos(b.age * 3.3 + b.phase) * 0.55;
    } else {
      v.y -= GRAVITY * dt;
    }
    p.addScaledVector(v, dt);
    b.rot.x += b.spin.x * dt;
    b.rot.y += b.spin.y * dt;
    if (p.y <= b.ground && v.y < 0) {
      p.y = b.ground;
      if (!b.bill && b.bounces < 2 && v.y < -3) {
        b.bounces++;
        v.y = -v.y * 0.36;
        v.x *= 0.6;
        v.z *= 0.6;
        b.spin.x *= 0.55;
      } else {
        v.y = 0;
        b.settled = true;
      }
    }
  }

  private draw() {
    let nc = 0;
    let nb = 0;
    for (const b of this.bits) {
      if (b.age < 0) continue;
      // Pop in, then shrink away at the end of its life.
      const grow = Math.min(1, 0.35 + b.age * 8);
      const fade = THREE.MathUtils.clamp((b.life - b.age) / 0.45, 0, 1);
      const k = grow * fade;
      this.q.setFromEuler(b.rot);
      this.m.compose(b.p, this.q, this.s.set(k, k, k));
      if (b.bill) this.bills.setMatrixAt(nb++, this.m);
      else this.coins.setMatrixAt(nc++, this.m);
    }
    this.coins.count = nc;
    this.bills.count = nb;
    this.coins.instanceMatrix.needsUpdate = nc > 0;
    this.bills.instanceMatrix.needsUpdate = nb > 0;

    let nr = 0;
    let nbeam = 0;
    for (const g of this.glows) {
      const t = (g.age - g.delay) / g.life;
      if (t < 0) continue;
      const ease = 1 - Math.pow(1 - t, 3);
      if (g.beam) {
        // The beam shoots up fast, widens a little and fades.
        const r = (3.1 + ease * 0.9) * g.size;
        const h = (6 + ease * 16) * g.size;
        this.m.compose(this.at.set(g.x, BASE_Y + 0.1, g.z), this.q.identity(), this.s.set(r, h, r));
        this.beams.setMatrixAt(nbeam, this.m);
        this.beams.setColorAt(nbeam++, this.c.copy(GOLD).multiplyScalar(0.42 * Math.pow(1 - t, 1.6)));
      } else {
        const r = (2 + ease * 7.5) * g.size;
        this.m.compose(this.at.set(g.x, BASE_Y + 0.15, g.z), this.q.identity(), this.s.set(r, 1, r));
        this.rings.setMatrixAt(nr, this.m);
        this.rings.setColorAt(nr++, this.c.copy(GOLD).multiplyScalar(1.1 * (1 - t)));
      }
    }
    this.rings.count = nr;
    this.beams.count = nbeam;
    for (const mesh of [this.rings, this.beams]) {
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
}
