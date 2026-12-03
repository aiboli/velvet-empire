/** Shared layout constants for the 3D city (the street plan itself comes from plan/build.ts). */

import { LOT_SIZE } from '../plan/build';
import type { Pt } from '../plan/types';

/** Height of the block surface buildings stand on (the kerb). */
export const BASE_Y = 0.25;

/** Default camera position relative to its target. */
export const CAMERA_OFFSET = { x: 48, y: 72, z: 86 };

/** Venue lots are square, this wide. */
export const PARCEL_SIZE = LOT_SIZE;

const VIEW_LEN = Math.hypot(CAMERA_OFFSET.x, CAMERA_OFFSET.z);
const VIEW_X = CAMERA_OFFSET.x / VIEW_LEN;
const VIEW_Z = CAMERA_OFFSET.z / VIEW_LEN;

/**
 * Tallest a building at (x, z) may be without hiding a venue lot from the default camera.
 * Buildings between a lot and the camera are capped; others are unlimited.
 */
export function viewHeightCap(x: number, z: number, lots: Pt[]): number {
  let cap = Infinity;
  for (const lot of lots) {
    const dx = x - lot.x;
    const dz = z - lot.y;
    const along = dx * VIEW_X + dz * VIEW_Z;
    const across = Math.abs(dx * VIEW_Z - dz * VIEW_X);
    if (along > -4 && along < 64 && across < 10) cap = Math.min(cap, 6 + Math.max(0, along) * 0.6);
  }
  return cap;
}
