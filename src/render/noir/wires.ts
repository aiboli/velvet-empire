import * as THREE from 'three';
import type { V3 } from '../kit/geo';

/**
 * Cables, ropes and clotheslines: ribbons that always face the camera. A wire a few centimetres
 * thick is thinner than a pixel from most of the town, and would break up into crawling dashes, so
 * the shader never lets one get narrower than about a pixel and fades it instead. All of them are
 * one mesh.
 */

const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _c = new THREE.Color();
const pixels = { value: new THREE.Vector2(1600, 900) };

export class Wires {
  private readonly pos: number[] = [];
  private readonly dir: number[] = [];
  private readonly rib: number[] = [];
  private readonly col: number[] = [];
  private m: THREE.Matrix4 | null = null;

  at(m: THREE.Matrix4 | null) {
    this.m = m;
    return this;
  }
  get empty() {
    return !this.pos.length;
  }

  /** A wire through these points, `w` metres thick. */
  line(pts: readonly V3[], w = 0.035, color = 0x0d0e11) {
    _c.set(color);
    const at = pts.map(p => (this.m ? _v.set(...p).applyMatrix4(this.m).clone() : new THREE.Vector3(...p)));
    const dirs = at.map((_, i) => _t.subVectors(at[Math.min(at.length - 1, i + 1)], at[Math.max(0, i - 1)]).normalize().clone());
    for (let i = 0; i + 1 < at.length; i++) {
      for (const [k, side] of [[i, -1], [i + 1, -1], [i + 1, 1], [i, -1], [i + 1, 1], [i, 1]] as const) {
        this.pos.push(at[k].x, at[k].y, at[k].z);
        this.dir.push(dirs[k].x, dirs[k].y, dirs[k].z);
        this.rib.push(side, w);
        this.col.push(_c.r, _c.g, _c.b);
      }
    }
  }

  /** A wire hung between two points, `sag` metres lower in the middle. Returns the way to find a point along it. */
  sag(a: V3, b: V3, sag: number, w?: number, color?: number): (t: number) => V3 {
    const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    const n = Math.max(4, Math.min(12, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.4)));
    this.line(Array.from({ length: n + 1 }, (_, i) => at(i / n)), w, color);
    return at;
  }

  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aDir', new THREE.Float32BufferAttribute(this.dir, 3));
    g.setAttribute('aRib', new THREE.Float32BufferAttribute(this.rib, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material());
    mesh.name = 'Rustport • overhead wires';
    mesh.renderOrder = 3;
    mesh.onBeforeRender = renderer => renderer.getDrawingBufferSize(pixels.value);
    return mesh;
  }
}

let mat: THREE.ShaderMaterial | null = null;
function material() {
  mat ??= new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uPixels: pixels },
    fog: true,
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform vec2 uPixels;
      attribute vec3 aDir;
      attribute vec2 aRib;
      varying vec3 vCol;
      varying float vAlpha;
      varying float vAcross;
      void main() {
        vec4 mvPosition = viewMatrix * vec4(position, 1.0);
        vec3 side = cross((viewMatrix * vec4(aDir, 0.0)).xyz, mvPosition.xyz);
        side /= max(length(side), 1e-4);
        // The size of a pixel at this distance, in metres.
        float px = 2.0 * -mvPosition.z / (projectionMatrix[1][1] * uPixels.y);
        float w = max(aRib.y, px * 1.5);
        vAlpha = min(1.0, pow(aRib.y / w, 0.8));
        vAcross = aRib.x;
        vCol = color;
        mvPosition.xyz += side * aRib.x * w * 0.5;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      varying vec3 vCol;
      varying float vAlpha;
      varying float vAcross;
      void main() {
        gl_FragColor = vec4(vCol, vAlpha * (1.0 - smoothstep(0.55, 1.0, abs(vAcross))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return mat;
}
