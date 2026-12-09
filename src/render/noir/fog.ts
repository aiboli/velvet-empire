import * as THREE from 'three';

/**
 * Height fog for the noir cities. three.js fog only knows distance; this patches its shader chunks
 * so a `THREE.Fog` with a **negative `near`** becomes a layer of fog lying on the ground instead:
 *
 *   near = −density (per metre at ground level), far = scale height (m: the density halves
 *   about every 0.7 × that much higher up).
 *
 * The fog in a view ray is integrated through that layer, so the streets under a high camera
 * stay readable, the far city sinks into it, and tall towers stand out above it. A `Fog` with a
 * positive `near` works exactly as before, so the city-pop cities are unchanged.
 */

let patched = false;

export function patchFogChunks() {
  if (patched) return;
  patched = true;
  const C = THREE.ShaderChunk as Record<string, string>;
  C.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vFogRay;
#endif
`;
  C.fog_vertex = /* glsl */ `
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vFogRay = mvPosition.xyz * mat3( viewMatrix );
#endif
`;
  C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vFogRay;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
		float noirFog() {
			float dens = - fogNear;
			float hs = fogFar;
			float d = length( vFogRay );
			float y0 = max( cameraPosition.y, 0.0 );
			float y1 = max( cameraPosition.y + vFogRay.y, 0.0 );
			float dy = y1 - y0;
			float e0 = exp( - y0 / hs );
			float e1 = exp( - y1 / hs );
			float amount = abs( dy ) > 0.05 ? dens * d * hs * ( e0 - e1 ) / dy : dens * d * e0;
			return max( 1.0 - exp( - amount ), smoothstep( 260.0, 600.0, d ) );
		}
	#endif
#endif
`;
  C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = fogNear < 0.0 ? noirFog() : smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif
`;
}

patchFogChunks();

/** Clear: a thin haze. Thick: the harbour fog. */
const CLEAR = { density: 0.0028, height: 24 };
const THICK = { density: 0.036, height: 9 };

/** Sets a scene's fog to the noir layer, `amount` 0 (clear) … 1 (thick fog). */
export function setNoirFog(fog: THREE.Fog, amount: number) {
  const k = Math.min(1, Math.max(0, amount));
  // Density grows faster than linearly, so a little fog is still mostly clear.
  fog.near = -(CLEAR.density + (THICK.density - CLEAR.density) * k * k);
  fog.far = CLEAR.height + (THICK.height - CLEAR.height) * k;
}

/** Back to plain distance fog (the city-pop cities). */
export function setPlainFog(fog: THREE.Fog) {
  fog.near = 170;
  fog.far = 430;
}
