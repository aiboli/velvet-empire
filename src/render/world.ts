import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CITIES, type CityTheme } from '../config/cities';
import { VENUE_TYPES } from '../config/venues';
import type { Game } from '../sim/game';
import type { ClientType } from '../sim/types';
import type { LandmarkView } from './noir/landmarks';
import type { PostedBill } from './noir/parts';
import { buildCity, type CityView, type LotView } from './cityBuilder';
import { closestOnSeg, inPoly, pointAlong, lineLength } from '../plan/geom';
import type { Poly } from '../plan/types';
import { BASE_Y, CAMERA_OFFSET } from './layout';
import { headingOf } from './traffic';
import { along, roadHeight, type Route } from './routes';
import { PayoutFx } from './payout';
import { kitNight } from './kit/materials';
import { SkyDome } from './sky';
import { glows, makePerson, makePoliceCar, makeVenueModel } from './props';
import { setNoirFog, setPlainFog } from './noir/fog';
import { clock, usePools } from './noir/light';
import { makeNoirPoliceCar } from './noir/street';
import { makeNoirVenue } from './noir/venues';
import { fogAt } from './noir/weather';
import { sound, type Loop, type Vec3 } from '../audio/engine';
import { isMobile } from '../ui/mobile';
import { LookPass, loadLook, type Look } from './look';
import { safeBloom } from './safeShading';

/** City sounds are at full loudness this close to the camera, and fade with distance beyond it. */
const HEAR_NEAR = 45;

interface Walker {
  obj: THREE.Mesh;
  path: THREE.Vector3[];
  seg: number;
  speed: number;
  fade: number;
}

interface PoliceRun {
  t: number;
  dispatch: { inbound: Route; outbound: Route } | null;
  /** The drive in (ends at the kerb), and the way out (straight on). */
  path: Poly;
  len: number;
  exit: { x: number; y: number };
}

export interface ScreenPos {
  x: number;
  y: number;
  visible: boolean;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/** Boards a noir venue up while the police have it shut. */
function setBoards(lot: LotView, shut: boolean) {
  const boards = lot.model?.userData.boards as THREE.Object3D | undefined;
  if (boards) boards.visible = shut;
}

/** 0 at night, 1 in full daylight. */
export function daylight(h: number): number {
  if (h < 5.2 || h >= 20.4) return 0;
  if (h < 7.4) return smooth((h - 5.2) / 2.2);
  if (h < 18) return 1;
  return 1 - smooth((h - 18) / 2.4);
}

const SKY_KEYS: Array<[number, keyof CityTheme['sky']]> = [
  [0, 'night'],
  [4.8, 'night'],
  [6.2, 'dusk'],
  [7.8, 'day'],
  [17.3, 'day'],
  [18.9, 'dusk'],
  [20.5, 'night'],
  [24, 'night'],
];

const CAM_OFFSET = new THREE.Vector3(CAMERA_OFFSET.x, CAMERA_OFFSET.y, CAMERA_OFFSET.z);
const WHITE = new THREE.Color(0xffffff);
// City-pop light: a blue sky fill with a pink bounce from the ground, so shadows go blue-violet.
const DAY_SKY = new THREE.Color(0xb9d3ff);
const DAY_GROUND = new THREE.Color(0xf2c4cf);
const NIGHT_SKY = new THREE.Color(0x5a58b8);
const NIGHT_GROUND = new THREE.Color(0x2c2050);
const GOLD = new THREE.Color(0xffc23a);
// Noir light (Rustport): cold, dim nights where the lamps and neon do the work; a greyer day.
const NOIR_DAY_SKY = new THREE.Color(0xb4c2d4);
const NOIR_DAY_GROUND = new THREE.Color(0x8a8070);
const NOIR_NIGHT_SKY = new THREE.Color(0x93aecb);
const NOIR_NIGHT_GROUND = new THREE.Color(0x977965);
/** Fog by day (pale grey), and at night (lit orange-grey from below by the sodium lamps). */
const FOG_DAY = new THREE.Color(0xaeb2b4);
const FOG_NIGHT = new THREE.Color(0x545655);
/** The glow of the city on the haze over the roofs at night. */
const CITY_GLOW = new THREE.Color(0x3a2410);
/** Where the decorative sun hangs (x, z): over the beach, over the harbour, or ahead of the camera. */
const SUN_SEA_EAST = [1, 0.25] as const;
const SUN_SEA_SOUTH = [0.25, 1] as const;
const SUN_DEFAULT = [-0.55, -0.84] as const;
/** Seconds a venue glows gold and wobbles after a payout. */
const PULSE_TIME = 1.1;

export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: MapControls;
  view!: CityView;
  hoverLot: number | null = null;
  hoverLandmark: LandmarkView | null = null;
  /** The poster or notice under the pointer, or the last one tapped (ui/billCard.ts shows it). */
  hoverBill: PostedBill | null = null;
  private trackingPointer = false;
  selectedLot: number | null = null;
  nightness = 0;
  onLotClick: ((lot: number | null) => void) | null = null;
  /** Scrolling out past the furthest zoom (the paper map takes over). */
  onZoomOutPast: (() => void) | null = null;
  /** Not drawn while the paper map covers it. */
  paused = false;
  /** Light the city at this hour instead of the game clock's (the ending's dusk). */
  timeOverride: number | null = null;
  /** Someone out walking with the camera in their eyes (see `stroll`). */
  private stroller: THREE.Object3D | null = null;

  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private lookPass: LookPass;
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private hemi = new THREE.HemisphereLight(0xbfd7ff, 0x3a3048, 1);
  private views = new Map<string, CityView>();
  private police = makePoliceCar();
  /** The black-and-white noir police car, made when a noir city is first shown. */
  private policeCars: { pop: ReturnType<typeof makePoliceCar>; noir: ReturnType<typeof makePoliceCar> | null } = { pop: this.police, noir: null };
  /** How thick the fog is now (0..1), easing towards the weather's. */
  private fog = 0;
  /** Fog forced from the console (dev), or null for the weather's. */
  fogOverride: number | null = null;
  private glowTmp = new THREE.Color();
  private policeLights: [THREE.PointLight, THREE.PointLight];
  private policeRun: PoliceRun | null = null;
  /** The police car's siren, while it's on the scene. */
  private siren: Loop | null = null;
  private walkers: Walker[] = [];
  private payouts = new PayoutFx();
  /** Lot index → seconds since its last payout, while the venue is still reacting. */
  private pulses = new Map<number, number>();
  private focusTarget: THREE.Vector3 | null = null;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private tmp = new THREE.Vector3();
  private hearTmp = new THREE.Vector3();
  private sky = new SkyDome();
  private skyTop = new THREE.Color();
  private skyHorizon = new THREE.Color();
  private skyCloud = new THREE.Color();
  private tmpColor = new THREE.Color();
  private time = 0;
  private down: { x: number; y: number } | null = null;
  private pastZoom = 0;
  /** Fingers on the screen (a phone): a pinch out at the furthest zoom opens the City plan. */
  private touches = new Map<number, { x: number; y: number }>();
  private pinchD = 0;
  /** The ending's camera: drifting round the city on its own. */
  private cine: { t: number; center: THREE.Vector3; angle: number; from: THREE.Vector3 } | null = null;
  /** A camera move (into the sky towards the map, or down from it). */
  private flight: { t: number; dur: number; p0: THREE.Vector3; t0: THREE.Vector3; p1: THREE.Vector3; t1: THREE.Vector3 } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // A phone's screen is small and its GPU runs on a battery: fewer pixels and a smaller shadow map.
    const phone = isMobile();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, phone ? 1.5 : 1.75));
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 1000);
    this.camera.position.copy(CAM_OFFSET);

    this.scene.background = new THREE.Color(0x101018);
    this.scene.fog = new THREE.Fog(0x101018, 170, 430);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -95;
    sc.right = sc.top = 95;
    sc.near = 1;
    sc.far = 450;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.sky.mesh);

    this.controls = new MapControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 22;
    this.controls.maxDistance = 190;
    this.controls.minPolarAngle = 0.25;
    // Low enough to frame a skyline against the sky.
    this.controls.maxPolarAngle = 1.36;
    this.controls.zoomToCursor = true;
    this.controls.target.set(0, 0, 6);

    this.composer = new EffectComposer(this.renderer);
    // The look's ink lines are drawn from the scene's depth.
    for (const target of [this.composer.renderTarget1, this.composer.renderTarget2]) target.depthTexture = new THREE.DepthTexture(target.width, target.height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // A high threshold so white facades in the sun don't haze over; neon and lit windows still glow.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.4, 0.35, 0.92);
    safeBloom(this.bloom);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.lookPass = new LookPass(this.camera, this.bloom, loadLook());
    this.composer.addPass(this.lookPass);

    // The police car always stays in the scene (parked out of sight) so the light count
    // never changes — changing it would force every shader to recompile mid-game.
    const red = new THREE.PointLight(0xff2030, 0, 26, 2);
    const blue = new THREE.PointLight(0x2060ff, 0, 26, 2);
    red.position.set(0, 2.4, 1.2);
    blue.position.set(0, 2.4, -1.2);
    this.police.group.add(red, blue);
    this.policeLights = [red, blue];
    this.police.group.position.set(0, -60, 0);
    this.scene.add(this.police.group);
    this.scene.add(this.payouts.root);
    sound.setSpatializer((p) => this.hear(p));

    // A lifted finger "leaves" too, and what it tapped stays up until the next touch.
    canvas.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'touch') this.clearHover();
    });
    this.controls.addEventListener('change', () => {
      if (this.trackingPointer && this.controls.enabled && !this.paused) this.updateHover();
    });
    canvas.addEventListener('pointerdown', (e) => {
      this.clearHover();
      if (e.pointerType === 'touch') {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        // A second finger is a pinch, never a tap on a lot.
        if (this.touches.size > 1) {
          this.down = null;
          this.pinchD = this.fingerGap();
          return;
        }
      }
      this.down = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointerup', (e) => {
      this.touches.delete(e.pointerId);
      this.onPointerUp(e);
    });
    canvas.addEventListener('pointercancel', (e) => {
      this.clearHover();
      this.touches.delete(e.pointerId);
      this.down = null;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' && this.touches.has(e.pointerId)) {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size === 2) this.onPinch();
        return;
      }
      this.onPointerMove(e);
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.flight || this.paused) return;
        if (e.deltaY > 0 && this.controls.getDistance() >= this.controls.maxDistance - 1.5) {
          this.pastZoom += e.deltaY;
          if (this.pastZoom > 260) {
            this.pastZoom = 0;
            this.onZoomOutPast?.();
          }
        } else this.pastZoom = 0;
      },
      { passive: true },
    );
    window.addEventListener('resize', () => this.resize());
  }

  /** The filter over the whole city (render/look.ts), as picked in Settings. */
  set look(look: Look) {
    this.lookPass.look = look;
  }

  // ------------------------------------------------------------------ cities

  setCity(cityId: string) {
    if (this.view?.id === cityId) return;
    this.clearHover();
    if (this.view) {
      this.view.traffic.silence();
      this.scene.remove(this.view.root);
      for (const i of this.pulses.keys()) this.settle(this.view.lots[i]);
    }
    this.pulses.clear();
    this.payouts.clear();
    let v = this.views.get(cityId);
    if (!v) {
      v = buildCity(CITIES[cityId]);
      this.views.set(cityId, v);
    }
    this.view = v;
    this.scene.add(v.root);
    // The noir kit's pools of light, its fog, its police car.
    const noir = v.theme.kit === 'noir';
    // Preserve low-light detail in the brick and roof shadows while rolling off neon highlights.
    this.renderer.toneMapping = noir ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = noir ? 1.18 : 1;
    this.lookPass.lift = noir ? 1 : 0;
    usePools(v.pools);
    if (!noir) setPlainFog(this.scene.fog as THREE.Fog);
    this.fog = -1;
    const police = noir ? (this.policeCars.noir ??= makeNoirPoliceCar()) : this.policeCars.pop;
    if (police !== this.police) {
      this.scene.remove(this.police.group);
      police.group.add(...this.policeLights);
      police.group.position.copy(this.police.group.position);
      police.group.rotation.copy(this.police.group.rotation);
      this.police = police;
      this.scene.add(police.group);
    }
    for (const w of this.walkers) w.obj.removeFromParent();
    this.walkers = [];
    this.endPolice();
    this.selectedLot = null;
    this.focusTarget = null;
    this.flight = null;
    this.controls.enabled = true;
    this.controls.target.set(v.plan.start.x, 0, v.plan.start.y);
    this.camera.position.copy(CAM_OFFSET).add(this.controls.target);
    this.controls.update();
  }

  /** Makes the 3D lots match the venues in the game state. */
  syncLots(game: Game) {
    const s = game.state;
    for (const lot of this.view.lots) {
      const v = game.venueAt(this.view.id, lot.index);
      const typeId = v?.typeId ?? null;
      // A noir venue shows its name in neon, so a new name means a new model.
      const noir = this.view.theme.kit === 'noir';
      const key = typeId && noir ? `${typeId}|${v!.name}` : typeId;
      if (lot.modelKey !== key) {
        if (lot.model) {
          lot.group.remove(lot.model);
          lot.model.traverse((o) => {
            if (o instanceof THREE.Mesh) o.geometry.dispose();
          });
        }
        lot.model = null;
        lot.modelType = typeId;
        lot.modelKey = key;
        lot.height = 3.5;
        if (typeId) {
          const m = noir ? makeNoirVenue(typeId, v!.name, VENUE_TYPES[typeId].neon) : makeVenueModel(typeId, VENUE_TYPES[typeId].neon);
          lot.group.add(m.group);
          lot.model = m.group;
          lot.height = m.height;
          lot.light.color.setHex(VENUE_TYPES[typeId].neon);
        }
      }
      lot.sign.visible = !v;
      lot.marker.visible = !v;
      lot.tape.visible = !!v && v.closedUntil > s.minute;
      setBoards(lot, lot.tape.visible);
    }
  }

  focusLot(index: number) {
    const lot = this.view.lots[index];
    if (!lot) return;
    this.selectedLot = index;
    this.focusTarget = lot.center.clone();
  }

  /** How far out the camera is: 0 down close to the streets … 1 fully zoomed out (or higher). */
  get zoom(): number {
    const c = this.controls;
    return clamp01((c.getDistance() - c.minDistance) / (c.maxDistance - c.minDistance));
  }

  /**
   * How a sound at `p` is heard from the camera: panned by where it is on screen, quieter with
   * distance and off screen. Nothing in the streets is heard while the paper map covers them.
   */
  private hear(p: Vec3): { pan: number; gain: number } | null {
    if (this.paused) return null;
    const v = this.hearTmp.set(p.x, p.y, p.z);
    const dist = v.distanceTo(this.camera.position);
    v.project(this.camera);
    if (v.z > 1) return null;
    const off = Math.max(0, Math.max(Math.abs(v.x), Math.abs(v.y)) - 1);
    const gain = Math.min(1, HEAR_NEAR / Math.max(1, dist)) * Math.max(0, 1 - off * 1.5);
    return gain < 0.02 ? null : { pan: THREE.MathUtils.clamp(v.x, -1, 1) * 0.75, gain };
  }

  lotScreen(index: number, out: ScreenPos) {
    const lot = this.view.lots[index];
    this.tmp.set(lot.center.x, lot.center.y + lot.height + 1.4, lot.center.z).project(this.camera);
    out.visible = this.tmp.z < 1 && Math.abs(this.tmp.x) < 1.05 && Math.abs(this.tmp.y) < 1.05;
    out.x = (this.tmp.x * 0.5 + 0.5) * window.innerWidth;
    out.y = (-this.tmp.y * 0.5 + 0.5) * window.innerHeight;
  }

  // ----------------------------------------------------------------- camera

  /**
   * Hands the camera to someone on foot in the streets: the walk tool (dev/walk), not the game.
   * Cars and people mind them as they mind a guest. From here on the tool moves the camera, and
   * keeps `controls.target` near it for the shadows and the traffic.
   */
  stroll(who: THREE.Object3D) {
    this.stroller = who;
    this.controls.enabled = false;
    this.camera.near = 0.12;
    this.camera.updateProjectionMatrix();
    this.lookPass.onFoot = true;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -64;
    sc.right = sc.top = 64;
    sc.updateProjectionMatrix();
  }

  /** The ending: the camera lets go of the player and drifts slowly round the city. */
  cinematic(on: boolean) {
    this.clearHover();
    if (on) {
      const c = this.controls.target.clone();
      const off = this.camera.position.clone().sub(c);
      this.cine = { t: 0, center: c, angle: Math.atan2(off.z, off.x), from: this.camera.position.clone() };
      this.flight = null;
      this.focusTarget = null;
      this.controls.enabled = false;
    } else {
      this.cine = null;
      this.controls.enabled = true;
      this.camera.position.copy(CAM_OFFSET).add(this.controls.target);
      this.camera.lookAt(this.controls.target);
    }
  }

  /** Rises up and away from the streets (while the paper map fades in over them). */
  liftOff() {
    const t = this.controls.target.clone();
    const up = this.camera.position.clone().sub(t).setY(0).normalize().multiplyScalar(70).setY(300);
    this.fly(t.clone().add(up), t, 1.1);
  }

  /** Comes down out of the sky onto a point on the map (clamped to where you play). */
  landAt(x: number, z: number) {
    const p = this.clampToZone(x, z);
    const target = new THREE.Vector3(p.x, 0, p.y);
    const dir = CAM_OFFSET.clone().normalize();
    this.camera.position.copy(target).add(new THREE.Vector3(dir.x * 40, 300, dir.z * 40));
    this.controls.target.copy(target);
    this.camera.lookAt(target);
    this.fly(target.clone().addScaledVector(dir, 150), target, 1.6);
  }

  private fly(p1: THREE.Vector3, t1: THREE.Vector3, dur: number) {
    this.clearHover();
    this.focusTarget = null;
    this.flight = { t: 0, dur, p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1, t1 };
    this.controls.enabled = false;
  }

  private clampToZone(x: number, z: number) {
    const zone = this.view.plan.view;
    if (inPoly({ x, y: z }, zone)) return { x, y: z };
    let best = { x, y: z };
    let bd = Infinity;
    for (let i = 0; i < zone.length; i++) {
      const c = closestOnSeg({ x, y: z }, zone[i], zone[(i + 1) % zone.length]);
      if (c.d < bd) {
        bd = c.d;
        best = c.p;
      }
    }
    return best;
  }

  // ----------------------------------------------------------------- actors

  spawnClient(lotIndex: number, kind: ClientType) {
    const lot = this.view.lots[lotIndex];
    if (!lot) return;
    // Along the sidewalk from whichever side has room, then in at the door.
    const side = lot.span[1] > 4 && (lot.span[0] < 4 || Math.random() < 0.5) ? 1 : -1;
    const far = Math.min(14, lot.span[side > 0 ? 1 : 0]);
    const out = lot.walk.clone().sub(lot.door).setY(0).normalize();
    const path = [
      lot.walk.clone().addScaledVector(lot.along, side * far).setY(BASE_Y),
      lot.walk.clone().addScaledVector(lot.along, -1.3 * side).setY(BASE_Y),
      lot.door.clone().addScaledVector(lot.along, -1.3 * side).addScaledVector(out, 0.4).setY(BASE_Y),
    ];
    const obj = makePerson(Math.random(), kind === 'cop' || kind === 'real');
    obj.position.copy(path[0]);
    this.view.root.add(obj);
    this.walkers.push({ obj, path, seg: 0, speed: 3.4, fade: 1 });
  }

  spawnPolice(lotIndex: number) {
    const lot = this.view.lots[lotIndex];
    if (!lot) return;
    const dispatch = this.view.id === 'rustport' ? this.view.fleet.router.policeDispatch(lotIndex) : null;
    const path = dispatch?.inbound.pts ?? lot.approach.map((p) => ({ x: p.x, y: p.z }));
    if (path.length < 2) return;
    const n = path.length;
    const dx = path[n - 1].x - path[n - 2].x;
    const dy = path[n - 1].y - path[n - 2].y;
    const l = Math.hypot(dx, dy) || 1;
    this.policeRun = { t: 0, dispatch, path, len: lineLength(path), exit: { x: dx / l, y: dy / l } };
    this.police.group.position.set(path[0].x, 0.04, path[0].y);
    this.siren?.stop(0.3);
    this.siren = sound.loop('city.siren', { at: this.police.group.position });
  }

  /** A booking paid out at this lot: coins and notes burst from the roof and the venue lights up gold. */
  payout(lotIndex: number, amount: number) {
    const lot = this.view.lots[lotIndex];
    if (!lot) return;
    const top = new THREE.Vector3(lot.center.x, lot.center.y + lot.height + 0.2, lot.center.z);
    this.payouts.burst(top, lot.center, amount);
    this.pulses.set(lotIndex, 0);
    sound.play(amount >= 1000 ? 'city.payout.big' : 'city.payout', { at: top });
  }

  /** Puts a venue back to normal after its payout pulse. */
  private settle(lot: LotView | undefined) {
    if (!lot) return;
    lot.model?.scale.set(1, 1, 1);
    if (lot.modelType) lot.light.color.setHex(VENUE_TYPES[lot.modelType].neon);
  }

  private endPolice() {
    this.siren?.stop(1.5);
    this.siren = null;
    this.policeRun = null;
    this.police.group.position.set(0, -60, 0);
    this.policeLights[0].intensity = this.policeLights[1].intensity = 0;
    this.police.red.emissiveIntensity = this.police.blue.emissiveIntensity = 0;
  }

  private readonly priorityCars: THREE.Object3D[] = [];
  private updateActors(dt: number) {
    for (const w of this.walkers) {
      if (w.seg >= w.path.length - 1) {
        w.fade -= dt * 2;
        w.obj.scale.setScalar(Math.max(0.01, w.fade));
        continue;
      }
      const target = w.path[w.seg + 1];
      const pos = w.obj.position;
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      const stepLen = w.speed * dt;
      if (dist <= stepLen) {
        pos.set(target.x, BASE_Y, target.z);
        w.seg++;
        // At the door.
        if (w.seg === w.path.length - 1) sound.play('city.door', { at: pos });
      } else {
        pos.x += (dx / dist) * stepLen;
        pos.z += (dz / dist) * stepLen;
        w.obj.rotation.y = Math.atan2(-dz, dx);
      }
      pos.y = BASE_Y + Math.abs(Math.sin(this.time * 7)) * 0.08;
    }
    for (const w of this.walkers) if (w.fade <= 0) w.obj.removeFromParent();
    this.walkers = this.walkers.filter((w) => w.fade > 0);

    const run = this.policeRun;
    if (run) {
      run.t += dt;
      const g = this.police.group;
      const end = run.path[run.path.length - 1];
      if (run.dispatch) {
        const { inbound, outbound } = run.dispatch;
        const arrival = Math.max(2, inbound.len / 13);
        const departure = arrival + 10;
        const returning = run.t >= departure;
        const route = returning ? outbound : inbound;
        const duration = returning ? Math.max(2, outbound.len / 13) : arrival;
        const t = returning ? run.t - departure : run.t;
        if (returning && t >= duration) return this.endPolice();
        const at = along(route, route.len * smooth(t / duration));
        g.position.set(at.p.x, roadHeight(this.view.plan, at.p), at.p.y);
        g.rotation.y = headingOf(at.dir);
      } else if (run.t < 3) {
        const at = pointAlong(run.path, run.len * smooth(run.t / 3));
        g.position.set(at.p.x, 0.04, at.p.y);
        g.rotation.y = headingOf(at.dir);
      } else if (run.t > 16) {
        const k = smooth((run.t - 16) / 2.4) * 45;
        g.position.set(end.x + run.exit.x * k, 0.04, end.y + run.exit.y * k);
        g.rotation.y = headingOf(run.exit);
      }
      const on = Math.floor(this.time * 6) % 2 === 0;
      this.police.red.emissiveIntensity = on ? 5 : 0.2;
      this.police.blue.emissiveIntensity = on ? 0.2 : 5;
      this.policeLights[0].intensity = on ? 60 : 0;
      this.policeLights[1].intensity = on ? 0 : 60;
      if (!run.dispatch && run.t > 18.5) this.endPolice();
    }
  }

  // ------------------------------------------------------------------ frame

  update(dt: number, game: Game) {
    this.time += dt;
    const s = game.state;
    const h = this.timeOverride ?? (game.minuteFloat % 1440) / 60;
    const day = daylight(h);
    const night = 1 - day;
    this.nightness = night;
    this.lookPass.night = night;
    this.lookPass.time = this.time;

    const noir = this.view.theme.kit === 'noir';
    this.sampleSky(h, this.view.theme.sky);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.skyHorizon);
    if (noir) {
      // The weather's fog, eased so it rolls in and lifts rather than snapping.
      const want = this.fogOverride ?? fogAt(this.view.id, game.minuteFloat);
      this.fog = this.fog < 0 ? want : this.fog + (want - this.fog) * (1 - Math.exp(-dt * 1.2));
      setNoirFog(fog, this.fog);
      fog.color.lerp(this.tmpColor.copy(FOG_NIGHT).lerp(FOG_DAY, day), Math.min(1, this.fog * 1.1));
      this.sky.atmosphere(night * (1 - this.fog), this.fog * 0.85, this.glowTmp.copy(CITY_GLOW).multiplyScalar(night * (0.6 + 0.8 * this.fog)), fog.color);
    } else this.sky.atmosphere(0, 0, this.glowTmp.setRGB(0, 0, 0));
    (this.scene.background as THREE.Color).copy(fog.color);
    // Every noir light (windows, lamps, neon) reads this one clock.
    clock.uHour.value = h;
    this.view.setClock?.(h);
    clock.uNight.value = night;
    clock.uTime.value = this.time;
    clock.uFog.value = noir ? this.fog : 0;
    // The sun sets into the sea where there is one.
    const sea = this.view.theme.water;
    this.sky.update(this.camera, this.skyTop, this.skyHorizon, this.skyCloud, h, dt, sea === 'beach' ? SUN_SEA_EAST : sea === 'harbor' ? SUN_SEA_SOUTH : SUN_DEFAULT);

    const ang = clamp01((h - 5.5) / 14) * Math.PI;
    if (noir) {
      // Fade the key out at the horizon before swinging it round to the moon.
      // The cooler sky fill still separates roofs from streets throughout twilight.
      const sun = smooth((day - 0.12) / 0.88);
      const moon = 1 - smooth(day / 0.12);
      if (day > 0.12) {
        this.sun.position.set(40 + Math.cos(ang) * 80, 30 + Math.sin(ang) * 110, 100);
        this.sun.color.setHex(0xffab68).lerp(WHITE, Math.min(0.86, Math.sin(ang) * 1.6));
      } else {
        this.sun.position.set(-85, 110, 58);
        this.sun.color.setHex(0xa0bfda);
      }
      this.sun.intensity = (2.35 * sun + 0.86 * moon) * (1 - 0.78 * this.fog);
      this.hemi.intensity = 1.22 + 0.15 * day + 0.32 * this.fog * day;
      this.hemi.color.copy(NOIR_NIGHT_SKY).lerp(NOIR_DAY_SKY, day);
      this.hemi.groundColor.copy(NOIR_NIGHT_GROUND).lerp(NOIR_DAY_GROUND, day);
      this.bloom.strength = 0.05 + 0.4 * night + 0.18 * this.fog * night;
      this.bloom.radius = 0.35 + 0.35 * this.fog;
    } else {
      if (day > 0.01) {
        this.sun.position.set(40 + Math.cos(ang) * 80, 30 + Math.sin(ang) * 110, 100);
        this.sun.color.setHex(0xffb37a).lerp(WHITE, Math.min(1, Math.sin(ang) * 1.6));
        this.sun.intensity = 0.45 + 1.8 * day;
      } else {
        this.sun.position.set(70, 130, 90);
        this.sun.color.setHex(0x8796ff);
        this.sun.intensity = 0.8;
      }
      this.hemi.intensity = 0.95 + 0.6 * day;
      this.hemi.color.copy(NIGHT_SKY).lerp(DAY_SKY, day);
      this.hemi.groundColor.copy(NIGHT_GROUND).lerp(DAY_GROUND, day);
      this.bloom.strength = 0.04 + 0.46 * night;
      this.bloom.radius = 0.35;
    }
    // A lit window an arm's length away would white out half the view.
    if (this.stroller) this.bloom.strength *= 0.55;
    glows.apply(night);
    kitNight(night);

    const layLow = s.cities[this.view.id]?.layLow ?? false;
    for (const lot of this.view.lots) {
      const v = game.venueAt(this.view.id, lot.index);
      const lit = !!v && game.isOpen(v) && !layLow;
      lot.light.intensity = (lit ? 2 + 30 * night : 0) + this.pulse(lot, dt) * (25 + 35 * night);
      lot.marker.rotation.y += dt * 1.5;
      lot.marker.position.y = 3.2 + Math.sin(this.time * 2 + lot.index) * 0.25;
      lot.ring.visible = this.hoverLot === lot.index || this.selectedLot === lot.index;
      lot.tape.visible = !!v && v.closedUntil > s.minute;
      setBoards(lot, lot.tape.visible);
    }

    const water = this.view.water;
    if (water) {
      const pos = water.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const b = water.base;
      for (let i = 0; i < pos.count; i++) {
        arr[i * 3 + 1] = b[i * 3 + 1] + Math.sin(this.time * 1.1 + b[i * 3] * 0.08 + b[i * 3 + 2] * 0.05) * 0.22;
      }
      pos.needsUpdate = true;
    }

    this.updateActors(dt);
    // Your drivers' cars, in step with the game clock.
    this.view.fleet.update(game);
    this.priorityCars.length = 0;
    if (this.policeRun) this.priorityCars.push(this.police.group);
    this.view.fleet.collectVehicles(this.priorityCars);
    this.view.traffic.update(dt, h, this.priorityCars, this.controls.target, this.stroller ? [...this.walkers, { obj: this.stroller }] : this.walkers);
    this.payouts.update(dt, night);

    if (this.focusTarget) {
      const delta = this.tmp.copy(this.focusTarget).sub(this.controls.target).multiplyScalar(1 - Math.exp(-dt * 4));
      this.controls.target.add(delta);
      this.camera.position.add(delta);
      if (this.focusTarget.distanceTo(this.controls.target) < 0.1) this.focusTarget = null;
    }
    const t = this.controls.target;
    const fl = this.flight;
    const cine = this.cine;
    if (cine) {
      // A slow, high orbit; the first few seconds ease over from wherever the camera was.
      cine.t += dt;
      cine.angle += dt * 0.04;
      const orbit = this.tmp.set(cine.center.x + Math.cos(cine.angle) * 125, 70, cine.center.z + Math.sin(cine.angle) * 125);
      const k = Math.min(1, cine.t / 5);
      this.camera.position.lerpVectors(cine.from, orbit, k * k * (3 - 2 * k));
      t.copy(cine.center);
      this.camera.lookAt(t.x, 6, t.z);
    } else if (fl) {
      fl.t = Math.min(1, fl.t + dt / fl.dur);
      const k = fl.t * fl.t * (3 - 2 * fl.t);
      this.camera.position.lerpVectors(fl.p0, fl.p1, k);
      t.lerpVectors(fl.t0, fl.t1, k);
      this.camera.lookAt(t);
      if (fl.t >= 1) {
        this.flight = null;
        this.controls.enabled = true;
      }
    } else if (!this.stroller) {
      const c = this.clampToZone(t.x, t.z);
      if (c.x !== t.x || c.y !== t.z) {
        this.camera.position.x += c.x - t.x;
        this.camera.position.z += c.y - t.z;
        t.x = c.x;
        t.z = c.y;
      }
    }
    // Shadows follow the camera round the city.
    this.sun.position.add(t);
    this.sun.target.position.copy(t);
    if (!this.flight && !this.cine && !this.stroller) this.controls.update();
  }

  /** Advances a lot's payout pulse; returns how strongly it flashes (1 → 0). */
  private pulse(lot: LotView, dt: number): number {
    const prev = this.pulses.get(lot.index);
    if (prev === undefined) return 0;
    const t = prev + dt;
    if (t >= PULSE_TIME) {
      this.pulses.delete(lot.index);
      this.settle(lot);
      return 0;
    }
    this.pulses.set(lot.index, t);
    // A jelly wobble: the building stretches up, then settles (volume stays about the same).
    const s = 1 + 0.11 * Math.exp(-7 * t) * Math.sin(19 * t);
    const w = 1 / Math.sqrt(s);
    lot.model?.scale.set(w, s, w);
    const flash = (1 - t / PULSE_TIME) ** 2;
    if (lot.modelType) lot.light.color.setHex(VENUE_TYPES[lot.modelType].neon).lerp(GOLD, Math.min(1, flash * 1.5));
    return flash;
  }

  render() {
    this.composer.render();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
  }

  /** Blends the theme's sky tones for this hour into skyTop / skyHorizon / skyCloud. */
  private sampleSky(h: number, sky: CityTheme['sky']) {
    let a = sky.night;
    let b = sky.night;
    let k = 0;
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      const [h0, k0] = SKY_KEYS[i];
      const [h1, k1] = SKY_KEYS[i + 1];
      if (h >= h0 && h <= h1) {
        a = sky[k0];
        b = sky[k1];
        k = (h - h0) / (h1 - h0 || 1);
        break;
      }
    }
    const mix = (out: THREE.Color, key: 'top' | 'horizon' | 'cloud') => out.setHex(a[key]).lerp(this.tmpColor.setHex(b[key]), k);
    mix(this.skyTop, 'top');
    mix(this.skyHorizon, 'horizon');
    mix(this.skyCloud, 'cloud');
  }

  // ---------------------------------------------------------------- picking

  private setPointer(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  }

  private pick(touch = false): number | LandmarkView | PostedBill | null {
    this.camera.updateMatrixWorld();
    this.ray.setFromCamera(this.ndc, this.camera);
    const lot = this.ray.intersectObjects(this.view.lots.map(l => l.hit), false)[0];
    let distance = lot?.distance ?? Infinity;
    let found: LandmarkView | null = null;
    for (const site of this.view.landmarks) {
      const hit = this.ray.intersectObjects(site.meshes, false)[0];
      if (hit && hit.distance < distance) {
        distance = hit.distance;
        found = site;
      }
    }
    const bill = this.pickBill(touch);
    // A tall building across the street can hide a landmark or a poster at low camera angles.
    if (found || bill) {
      const wall = this.ray.intersectObjects(this.view.landmarkBlockers, false)[0]?.distance ?? Infinity;
      // The wall it's pasted on is right behind it.
      if (bill && bill.distance < Math.min(distance, wall) + 0.4) return bill.bill;
      if (found && wall >= distance) return found;
    }
    return lot ? lot.object.userData.lot : null;
  }

  /** The bill the pointer is on: exactly, or close enough for a fingertip. Too small to make out doesn't count. */
  private pickBill(touch: boolean): { bill: PostedBill; distance: number } | null {
    const { origin, direction } = this.ray.ray;
    // Pixels per metre, one metre away.
    const scale = this.renderer.domElement.clientHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    let out: { bill: PostedBill; distance: number } | null = null, miss = Infinity;
    for (const b of this.view.bills) {
      const facing = direction.dot(b.n);
      if (facing > -0.1) continue;
      const distance = this.tmp.subVectors(b.at, origin).dot(b.n) / facing, px = scale / distance;
      if (distance <= 0 || b.h * px < (touch ? 9 : 12)) continue;
      const off = this.tmp.copy(origin).addScaledVector(direction, distance).sub(b.at), reach = (touch ? 18 : 5) / px;
      const a = Math.abs(off.dot(b.u)), c = Math.abs(off.y);
      if (a > Math.max(b.w / 2, reach) || c > Math.max(b.h / 2, reach)) continue;
      // How far outside the paper, and then the nearer of two.
      const stray = Math.max(0, a - b.w / 2, c - b.h / 2);
      if (stray < miss || (stray === miss && distance < out!.distance)) [out, miss] = [{ bill: b, distance }, stray];
    }
    return out;
  }

  private clearHover() {
    this.trackingPointer = false;
    this.setHover(null);
  }

  private updateHover() {
    if (this.view) this.setHover(this.pick());
  }

  private setHover(hit: number | LandmarkView | PostedBill | null) {
    const bill = hit !== null && typeof hit !== 'number' && 'id' in hit ? hit : null;
    const landmark = hit !== null && typeof hit !== 'number' && 'landmark' in hit ? hit : null;
    const lot = typeof hit === 'number' ? hit : null;
    if (this.hoverLandmark === landmark && this.hoverLot === lot && this.hoverBill === bill) return;
    if (this.hoverLandmark) this.hoverLandmark.highlight.visible = false;
    this.hoverLandmark = landmark;
    if (landmark) landmark.highlight.visible = true;
    this.hoverLot = lot;
    this.hoverBill = bill;
    this.renderer.domElement.style.cursor = bill ? 'zoom-in' : landmark ? 'help' : lot !== null ? 'pointer' : '';
  }

  private fingerGap(): number {
    const [a, b] = [...this.touches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  /** Pinching out further at the furthest zoom goes up to the City plan, like the wheel does. */
  private onPinch() {
    const d = this.fingerGap();
    const closing = this.pinchD - d;
    this.pinchD = d;
    if (this.flight || this.paused) return;
    if (closing > 0 && this.controls.getDistance() >= this.controls.maxDistance - 1.5) {
      this.pastZoom += closing * 2.5;
      if (this.pastZoom > 260) {
        this.pastZoom = 0;
        this.onZoomOutPast?.();
      }
    } else if (closing < 0) this.pastZoom = 0;
  }

  private onPointerMove(e: PointerEvent) {
    if (e.buttons || e.pointerType === 'touch' || !this.controls.enabled || this.paused) return this.clearHover();
    this.trackingPointer = true;
    this.setPointer(e);
    this.updateHover();
  }

  private onPointerUp(e: PointerEvent) {
    const d = this.down;
    this.down = null;
    if (!d || e.button !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    if (!this.view || !this.controls.enabled || this.paused) return;
    this.setPointer(e);
    const touch = e.pointerType === 'touch';
    const lot = this.pick(touch);
    if (!touch) this.trackingPointer = true;
    // A tapped poster stays open until the next touch.
    if (!touch || (lot !== null && typeof lot !== 'number' && 'id' in lot)) this.setHover(lot);
    if (lot !== null && typeof lot !== 'number') return;
    this.selectedLot = lot;
    this.onLotClick?.(lot);
  }
}
