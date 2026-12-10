import * as THREE from 'three';
import type { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Guards against NaN pixels, and against bloom spreading them over the screen.
 *
 * A flat-shaded surface takes its normal from the screen-space slope of its position. Where a
 * triangle is a sliver under a pixel (a far kerb, a lane line, a low wall at the edge of the view),
 * the two slopes come out parallel or zero, the normal is normalize(0) and the pixel's light is NaN.
 * One such pixel is a black dot; but bloom blurs it through its smaller and smaller mips, and a
 * single NaN there blacks out most of the frame. It comes and goes as the camera turns: the black
 * flashes.
 */

// Imported for its side effect before anything is compiled: a flat normal that is never NaN.
const FLAT = 'vec3 normal = normalize( cross( fdx, fdy ) );';
const SAFE_FLAT = `vec3 normal = cross( fdx, fdy );
	float flatLen = dot( normal, normal );
	// No slope to take a normal from (or a NaN one): face the camera.
	normal = flatLen > 1e-24 ? normal * inversesqrt( flatLen ) : vec3( 0.0, 0.0, 1.0 );`;

if (THREE.ShaderChunk.normal_fragment_begin.includes(FLAT)) {
  THREE.ShaderChunk.normal_fragment_begin = THREE.ShaderChunk.normal_fragment_begin.replace(FLAT, SAFE_FLAT);
} else console.warn('safeShading: three.js flat-normal chunk changed; NaN guard not applied');

/** Makes a bloom pass drop non-finite pixels instead of blurring them across the screen. */
export function safeBloom(bloom: UnrealBloomPass) {
  const mat = bloom.materialHighPassFilter;
  const fetch = 'vec4 texel = texture2D( tDiffuse, vUv );';
  if (!mat.fragmentShader.includes(fetch)) {
    console.warn('safeShading: bloom high-pass shader changed; NaN guard not applied');
    return;
  }
  // Checked on the bits (an exponent of all ones is Inf or NaN): a compiler can't optimise that away.
  mat.fragmentShader = mat.fragmentShader.replace(
    fetch,
    `${fetch}
			if ( any( equal( floatBitsToUint( texel ) & 0x7f800000u, uvec4( 0x7f800000u ) ) ) ) texel = vec4( 0.0 );`,
  );
  mat.needsUpdate = true;
}
