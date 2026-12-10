import * as THREE from 'three';

/**
 * Pixel preview (dev): the noir art direction's "pixel 3D" look. The scene is drawn small (one
 * texel per `scale` screen pixels), then shown with hard pixels: dark outlines where the depth
 * jumps, a light edge on creases (where the surface turns), a little glow off the brightest
 * pixels, and colours stepped down to a few levels with an ordered dither.
 */

const composite = /* glsl */ `
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tNormal;
uniform vec2 uTexel;
uniform float uNear;
uniform float uFar;
uniform float uLevels;
varying vec2 vUv;

float viewDepth(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
vec3 nrm(vec2 uv) { return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }

float bayer(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[i] + 0.5) / 16.0;
}

void main() {
  vec2 t = uTexel;
  vec4 c = texture2D(tColor, vUv);
  vec3 col = c.rgb;

  // Glow: the brightest pixels around bleed a little light (neon, lamps).
  vec3 glow = vec3(0.0);
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      vec3 s = texture2D(tColor, vUv + vec2(float(x), float(y)) * t).rgb;
      glow += max(s - 0.85, 0.0) / (1.0 + float(x * x + y * y));
    }
  }
  col += glow * 0.22;

  // Outlines where something nearer stands in front of something further away.
  float dc = viewDepth(vUv);
  float far = max(max(viewDepth(vUv - vec2(t.x, 0.0)), viewDepth(vUv + vec2(t.x, 0.0))), max(viewDepth(vUv - vec2(0.0, t.y)), viewDepth(vUv + vec2(0.0, t.y))));
  float edge = step(0.06 * dc + 0.3, far - dc) * step(dc, uFar * 0.6);
  // Creases: where the surface turns, a lighter line.
  vec3 nc = nrm(vUv);
  float turn = 1.0 - min(dot(nc, nrm(vUv + vec2(t.x, 0.0))), dot(nc, nrm(vUv + vec2(0.0, t.y))));
  float crease = step(0.45, turn) * (1.0 - edge) * step(dc, 160.0);
  col = mix(col, col * 1.35 + 0.02, crease * 0.6);
  col = mix(col, vec3(0.03, 0.03, 0.05), edge * 0.78);

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // A few levels per channel, with a light ordered dither: enough to break the bands, not so
  // much that it buries the surfaces' own texture.
  float b = bayer(gl_FragCoord.xy / ${'${SCALE}'});
  gl_FragColor.rgb = floor(gl_FragColor.rgb * uLevels + 0.5 + (b - 0.5) * 0.5) / uLevels;
}`;

export class PixelPreview {
  private color: THREE.WebGLRenderTarget;
  private normal: THREE.WebGLRenderTarget;
  private normalMat = new THREE.MeshNormalMaterial();
  private quad: THREE.Mesh;
  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private hidden: THREE.Object3D[] = [];

  constructor(
    private renderer: THREE.WebGLRenderer,
    readonly scale = 3,
  ) {
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.color = new THREE.WebGLRenderTarget(4, 4, { ...opts, depthTexture: new THREE.DepthTexture(4, 4) });
    this.normal = new THREE.WebGLRenderTarget(4, 4, opts);
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.color.texture },
        tDepth: { value: this.color.depthTexture },
        tNormal: { value: this.normal.texture },
        uTexel: { value: new THREE.Vector2() },
        uNear: { value: 0.5 },
        uFar: { value: 1000 },
        uLevels: { value: 11 },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: composite.replace('${SCALE}', scale.toFixed(1)),
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(4, Math.floor(size.x / this.scale));
    const h = Math.max(4, Math.floor(size.y / this.scale));
    if (this.color.width !== w || this.color.height !== h) {
      this.color.setSize(w, h);
      this.normal.setSize(w, h);
    }
    this.mat.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.mat.uniforms.uNear.value = camera.near;
    this.mat.uniforms.uFar.value = camera.far;

    const r = this.renderer;
    r.setRenderTarget(this.color);
    r.render(scene, camera);

    // Normals, without the see-through things (light cones, chain-link, glass signs).
    this.hidden.length = 0;
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (o.visible && m && !Array.isArray(m) && (m.transparent || m.alphaTest > 0 || m.blending === THREE.AdditiveBlending)) {
        o.visible = false;
        this.hidden.push(o);
      }
    });
    const bg = scene.background;
    scene.background = null;
    scene.overrideMaterial = this.normalMat;
    r.setRenderTarget(this.normal);
    r.setClearColor(0x8080ff, 1);
    r.clear();
    r.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = bg;
    for (const o of this.hidden) o.visible = true;

    r.setRenderTarget(null);
    r.render(this.quad, this.ortho);
  }
}
