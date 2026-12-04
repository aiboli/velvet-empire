import type { WaterKind } from '../config/cities';
import type { SoundId } from '../config/sounds';
import { sound, type Loop } from './engine';

export interface AmbienceInput {
  /** 0 by day … 1 at night. */
  night: number;
  /** How far the camera is from the streets: 0 down close … 1 fully zoomed out. */
  high: number;
  /** The paper City plan is up. */
  map: boolean;
  water: WaterKind;
  /** How close the city is to a raid: 0 calm … 1 at the threshold. */
  tension: number;
}

const BEDS = ['amb.day', 'amb.night', 'amb.harbor', 'amb.beach', 'amb.high', 'amb.tension'] as const satisfies readonly SoundId[];
type Bed = (typeof BEDS)[number];

/**
 * The city's background sound: day and night beds crossfading with the clock, water where the
 * city has it, wind when you're high above it, and a drone that creeps in as heat nears a raid.
 * The UI feeds it every frame; the loops are silent until their files exist.
 */
export class CityAmbience {
  private beds = {} as Record<Bed, Loop>;

  constructor() {
    for (const id of BEDS) this.beds[id] = sound.loop(id, { vol: 0 });
  }

  update(i: AmbienceInput) {
    // The street-level beds thin out as you rise above the city.
    const street = i.map ? 0.25 : 1 - 0.65 * i.high;
    this.set('amb.day', (1 - i.night) * street);
    this.set('amb.night', i.night * street);
    this.set('amb.harbor', i.water === 'harbor' ? 0.85 * street : 0);
    this.set('amb.beach', i.water === 'beach' ? 0.85 * street : 0);
    this.set('amb.high', i.map ? 0.9 : 0.8 * i.high);
    this.set('amb.tension', i.tension);
  }

  private set(id: Bed, v: number) {
    const l = this.beds[id];
    if (Math.abs(l.vol - v) > 0.01) l.setVol(v, 1.2);
  }
}
