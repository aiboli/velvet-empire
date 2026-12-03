import * as THREE from 'three';
import { glows } from '../glow';
import { Geo } from './geo';
import { kitTextures } from './textures';

/**
 * Shared materials for the city-pop kit, and `Parts`: one geometry writer per material, so a
 * whole city (or one venue) ends up as a few merged meshes.
 */

let mats: {
  solid: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  rail: THREE.MeshStandardMaterial;
  sign: THREE.MeshStandardMaterial;
} | null = null;

/** Glass and signs stay a little self-lit by day so painted reflections read even in shade. */
const selfLit = { value: 0.3 };

export function kitMaterials() {
  if (mats) return mats;
  const tex = kitTextures();
  const glass = new THREE.MeshStandardMaterial({
    map: tex.glass,
    emissiveMap: tex.glassLit,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.22,
    metalness: 0.05,
  });
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.uSelfLit = selfLit;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform float uSelfLit;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += diffuseColor.rgb * uSelfLit;');
  };
  glass.customProgramCacheKey = () => 'kit-glass';
  mats = {
    solid: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.86 }),
    glass,
    rail: new THREE.MeshStandardMaterial({ map: tex.rail, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }),
    sign: new THREE.MeshStandardMaterial({
      map: tex.sign,
      emissiveMap: tex.sign,
      emissive: 0xffffff,
      emissiveIntensity: 0.1,
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      roughness: 0.5,
    }),
  };
  return mats;
}

/** Day/night for the kit: lit windows and neon script signs come on at night. */
export function kitNight(night: number) {
  const m = kitMaterials();
  m.glass.emissiveIntensity = 0.03 + 0.95 * night;
  m.sign.emissiveIntensity = 0.12 + 1.6 * night;
  selfLit.value = 0.3 * (1 - night) + 0.05;
}

/** One geometry writer per kit material. */
export class Parts {
  readonly solid = new Geo({ color: true });
  readonly glass = new Geo({ uv: true });
  readonly rail = new Geo({ uv: true });
  readonly sign = new Geo({ uv: true });
  private glowGeo = new Map<number, Geo>();
  private current: THREE.Matrix4 | null = null;

  /** Neon and other glowing bits of a colour (their brightness follows the day/night cycle). */
  glow(color: number): Geo {
    let g = this.glowGeo.get(color);
    if (!g) {
      g = new Geo();
      this.glowGeo.set(color, g);
    }
    return g.at(this.current);
  }

  /** Sets the transform for everything written next, on every writer. */
  at(m: THREE.Matrix4 | null): this {
    this.solid.at(m);
    this.glass.at(m);
    this.rail.at(m);
    this.sign.at(m);
    this.current = m;
    return this;
  }

  /** Turns everything written into meshes. */
  meshes(shadows = true): THREE.Mesh[] {
    const m = kitMaterials();
    const out: THREE.Mesh[] = [];
    const add = (geo: Geo, mat: THREE.Material, cast: boolean, receive: boolean) => {
      if (geo.empty) return;
      const mesh = new THREE.Mesh(geo.build(), mat);
      mesh.castShadow = shadows && cast;
      mesh.receiveShadow = shadows && receive;
      out.push(mesh);
    };
    add(this.solid, m.solid, true, true);
    add(this.glass, m.glass, false, true);
    add(this.rail, m.rail, false, false);
    add(this.sign, m.sign, false, false);
    for (const [color, g] of this.glowGeo) add(g, glows.get(color, 0.5, 2.2), false, false);
    return out;
  }
}
