import * as THREE from 'three';

/** Emissive materials whose intensity follows the day/night cycle. */
class GlowRegistry {
  private items: { mat: THREE.MeshStandardMaterial; day: number; night: number }[] = [];
  private cache = new Map<string, THREE.MeshStandardMaterial>();

  get(color: number, day: number, night: number, base = 0x111111): THREE.MeshStandardMaterial {
    const key = `${color}:${day}:${night}:${base}`;
    let mat = this.cache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color: base, emissive: color, emissiveIntensity: day, roughness: 0.5, flatShading: true });
      this.cache.set(key, mat);
      this.items.push({ mat, day, night });
    }
    return mat;
  }

  apply(nightness: number) {
    for (const it of this.items) it.mat.emissiveIntensity = it.day + (it.night - it.day) * nightness;
  }
}
export const glows = new GlowRegistry();
