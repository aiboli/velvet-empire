/** Shared city grid layout: 5×5 blocks separated by roads, with 5 lots for player venues. */

export const GRID = 5;
export const BLOCK = 16;
export const ROAD = 8;
export const PITCH = BLOCK + ROAD; // 24
export const SIDEWALK = 1.4;
/** Height of the block surface buildings stand on. */
export const BASE_Y = 0.25;
/** Distance from the city centre to the outer edge of the outer ring road. */
export const HALF = ((GRID - 1) / 2) * PITCH + BLOCK / 2 + ROAD; // 64

export const blockCenter = (i: number) => (i - (GRID - 1) / 2) * PITCH;

/** Default camera position relative to its target. */
export const CAMERA_OFFSET = { x: 48, y: 72, z: 86 };

/** Road centre lines (both axes use the same values). */
export const ROAD_LINES = Array.from({ length: GRID + 1 }, (_, i) => blockCenter(i) - PITCH / 2);

export interface LotDef {
  bx: number;
  bz: number;
  /** Quadrant inside the block: 0 = -x-z, 1 = +x-z, 2 = -x+z, 3 = +x+z. */
  q: number;
}

/** Venue lots. All face +z (towards the default camera) for readability. */
export const LOTS: LotDef[] = [
  { bx: 2, bz: 2, q: 3 },
  { bx: 1, bz: 2, q: 2 },
  { bx: 3, bz: 1, q: 3 },
  { bx: 1, bz: 3, q: 3 },
  { bx: 3, bz: 3, q: 2 },
];

export const PARCEL_OFFSET = 3.5;
export const PARCEL_SIZE = 6.2;

export function lotPlacement(lot: LotDef) {
  const bx = blockCenter(lot.bx);
  const bz = blockCenter(lot.bz);
  const cx = bx + (lot.q % 2 === 0 ? -PARCEL_OFFSET : PARCEL_OFFSET);
  const cz = bz + (lot.q < 2 ? -PARCEL_OFFSET : PARCEL_OFFSET);
  const facing: 1 | -1 = lot.q < 2 ? -1 : 1;
  return {
    cx,
    cz,
    facing,
    /** z of the building's front door. */
    doorZ: cz + facing * (PARCEL_SIZE / 2),
    /** z of the middle of the sidewalk in front of the lot. */
    walkZ: bz + facing * (BLOCK / 2 - SIDEWALK / 2),
    /** z of the near traffic lane in front of the lot. */
    laneZ: bz + facing * (BLOCK / 2 + ROAD * 0.3),
  };
}

export function isLotBlock(bx: number, bz: number) {
  return LOTS.some((l) => l.bx === bx && l.bz === bz);
}

const VIEW_LEN = Math.hypot(CAMERA_OFFSET.x, CAMERA_OFFSET.z);
const VIEW_X = CAMERA_OFFSET.x / VIEW_LEN;
const VIEW_Z = CAMERA_OFFSET.z / VIEW_LEN;

/**
 * Tallest a building at (x, z) may be without hiding a venue lot from the default
 * camera. Buildings between a lot and the camera are capped; others are unlimited.
 */
export function viewHeightCap(x: number, z: number): number {
  let cap = Infinity;
  for (const lot of LOTS) {
    const p = lotPlacement(lot);
    const dx = x - p.cx;
    const dz = z - p.cz;
    const along = dx * VIEW_X + dz * VIEW_Z;
    const across = Math.abs(dx * VIEW_Z - dz * VIEW_X);
    if (along > -4 && along < 64 && across < 10) cap = Math.min(cap, 6 + Math.max(0, along) * 0.6);
  }
  return cap;
}
