import type { SceneKind } from '../sim/types';

/**
 * One line drawing for each kind of street scene (24×24). The same drawing is white on its tag over
 * the streets (ui/sceneTags.ts) and red pen on the City plan (ui/cityMap.ts).
 */

const CAR = 'M4.9 16.8H3.1v-3.2l2.2-1 2.2-3.8h6.8l2.8 3.8 3.8 1v3.2h-1.8M9.1 16.8h5.8M7 14.8a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 14.8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z';
const BEACON = 'M9.6 8.8V6.6h3v2.2';
const EYE = 'M2.6 12S6 6.2 12 6.2 21.4 12 21.4 12 18 17.8 12 17.8 2.6 12 2.6 12z';

const DRAWN: Record<SceneKind, string> = {
  sting: `${CAR}${BEACON}M11.1 2.6v1.7M7 3.9l1.1 1.3M15.2 3.9l-1.1 1.3`,
  raid: 'M7 18.5V13a5 5 0 0 1 10 0v5.5M5 18.5h14V21H5zM12 3v2.2M4.6 6.2l1.5 1.5M19.4 6.2l-1.5 1.5M10 13a2 2 0 0 1 2-2',
  // Tape across a door.
  posted: 'M6 21V4.2a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1V21M2.6 9.4l18.8 5M2.6 14.4l18.8-5',
  spotted: `${EYE}M4.5 19.8 19.5 4.2`,
  stakeout: `${EYE}M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z`,
  patrol: `${CAR}${BEACON}`,
  // A sawhorse.
  checkpoint: 'M3 7.2h18v4.6H3zM6.6 11.8 4.4 19.5M6.6 11.8l2.2 7.7M17.4 11.8l-2.2 7.7M17.4 11.8l2.2 7.7M8.4 7.2l-2.6 4.6M13.2 7.2l-2.6 4.6M18 7.2l-2.6 4.6',
  assault: 'M9.2 3.8h5.6v5.4h5.4v5.6h-5.4v5.4H9.2v-5.4H3.8V9.2h5.4z',
  // His hat.
  ejected: 'M6.4 13.2 7.6 7c.4-1.8 2-2.2 3.1-1.3.9.7 1.7.7 2.6 0C14.4 4.8 16 5.2 16.4 7l1.2 6.2M6.4 13.2c3.6 1.7 7.6 1.7 11.2 0M6.4 13.2C4.3 12.7 2.6 13.5 2.6 14.8c0 2 4.2 3.7 9.4 3.7s9.4-1.7 9.4-3.7c0-1.3-1.7-2.1-3.8-1.6',
  glass: 'M4.5 3.5h15v17h-15zM11.5 11l-3.2-7.5M11.5 11 4.5 13.2M11.5 11l1.2 9.5M11.5 11l8-3.6M11.5 11l8 5.2M8.7 12l.8 3.4 2.7 1M15.3 9.3l.7 4.6',
  guards: 'M12 3.2l7 2.8v5.6c0 4.3-2.9 7.7-7 9.2-4.1-1.5-7-4.9-7-9.2V6zM9 12l2 2 4-4',
  // Two of them, side by side.
  muscle: 'M8 4.6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM16 4.6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM12 20v-4.3a3.9 3.9 0 0 0-3.9-3.9h-.4a4.2 4.2 0 0 0-4.2 4.2v4M12 15.7a3.9 3.9 0 0 1 3.9-3.9h.4a4.2 4.2 0 0 1 4.2 4.2v4',
  press: 'M3.5 8h4L9.2 5.4h5.6L16.5 8h4v11.5h-17zM12 10.2a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  flowers: 'M12 12.3c-2.7 0-4.7-1.8-4.7-4.4C7.3 5.3 9.3 3.5 12 3.5s4.7 1.8 4.7 4.4c0 2.6-2 4.4-4.7 4.4zM9.7 8.3c0-2.3 4.2-2.6 4.3-.5.1 1.5-2.3 1.6-2.2.1M12 12.3V21M12 17.6c-.4-2.2-2.2-3.2-4.7-3 .2 2.3 2 3.4 4.7 3zM12 19.6c.4-2 2-2.9 4.4-2.7-.2 2.1-1.9 3-4.4 2.7z',
  coffee: 'M4.8 9.5h11.4v5.7a4.3 4.3 0 0 1-4.3 4.3H9.1a4.3 4.3 0 0 1-4.3-4.3zM16.2 11h1.5a2.5 2.5 0 0 1 0 5h-1.6M8.4 3.6c-.9 1.1.9 2 0 3.1M12.4 3.6c-.9 1.1.9 2 0 3.1',
  sprinklers: 'M12 3.3c3.5 4.2 5.8 7.2 5.8 10.6a5.8 5.8 0 0 1-11.6 0c0-3.4 2.3-6.4 5.8-10.6zM9.2 14.2a2.9 2.9 0 0 0 2.5 2.8',
  // Handcuffs.
  arrest: 'M7.2 11.2a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM16.8 11.2a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM8 11.2c.3-3 1.7-5.2 4-5.2s3.7 2.2 4 5.2',
  scandal: 'M3.5 10v4a1 1 0 0 0 1 1h2.2L12 19V5L6.7 9H4.5a1 1 0 0 0-1 1zM15.5 9.2a3.8 3.8 0 0 1 0 5.6M18.2 6.6a7.4 7.4 0 0 1 0 10.8',
  pier: 'M12 8.2V20.5M12 8.2a2.4 2.4 0 1 0 0-4.8 2.4 2.4 0 0 0 0 4.8zM8.2 11.4h7.6M4.3 13.4c.5 4.4 3.5 7.1 7.7 7.1s7.2-2.7 7.7-7.1',
  // A champagne coupe.
  gala: 'M5 4.5h14c0 4-2.8 6.8-7 6.8S5 8.5 5 4.5zM12 11.3v8.4M8 20h8M5.7 7.3h12.6',
  // The good chairs.
  salon: 'M7 3.5v17M7 12.5h9.5v8M7 16h9.5M7 3.5h2.5c1 0 1.5.5 1.5 1.5v7.5',
};

/** The strokes alone, for drawing on the City plan. */
export const scenePath = (kind: SceneKind) => DRAWN[kind];

export const sceneIcon = (kind: SceneKind) =>
  `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${DRAWN[kind]}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
