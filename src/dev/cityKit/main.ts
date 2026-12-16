import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { CITIES, CITY_ORDER, type BuildingStyle, type CityTheme, type TreeKind } from '../../config/cities';
import { VENUE_TYPES } from '../../config/venues';
import { Rng } from '../../sim/rng';
import { glows } from '../../render/glow';
import { FLOOR, planBuilding, writeBuilding, type BuildingSpec } from '../../render/kit/buildings';
import { Parts, kitNight } from '../../render/kit/materials';
import { foliageMaterial, treeGeometry } from '../../render/kit/nature';
import { makeVenueModel } from '../../render/props';
import { SkyDome } from '../../render/sky';
import { daylight } from '../../render/world';
import { Geo } from '../../render/kit/geo';
import { planNoir, writeNoirBuilding } from '../../render/noir/buildings';
import { writeCurio, type Curio } from '../../render/noir/curios';
import { setNoirFog, setPlainFog } from '../../render/noir/fog';
import { bakePools, buildCones, clock, noirMaterials, usePools } from '../../render/noir/light';
import { NoirParts } from '../../render/noir/parts';
import { makeNoirCar, makeNoirCompanyCar, makeNoirPoliceCar, writeLamp } from '../../render/noir/street';
import { makeNoirVenue, noirLot } from '../../render/noir/venues';
import { PixelPreview } from './pixel';
import { SURF } from '../../render/noir/surface';
import { safeBloom } from '../../render/safeShading';

/**
 * City kit showroom (dev only): every building archetype, the venue models and the trees, in
 * any city's palette and at any hour — and an export of the whole set as a .glb asset file.
 * Open with `npm run dev`, then /tools/city-kit.html.
 */

/** Back to front, so the tall ones don't hide the rest from the default view. */
const STYLES: BuildingStyle[] = ['tower', 'slab', 'streamline', 'warehouse', 'walkup', 'villa'];
const TREES: TreeKind[] = ['palm', 'round', 'cypress'];
const GAP = 10;
const VARIANTS = 4;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0xffffff, 160, 420);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 1200);
camera.position.set(16, 46, 118);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(16, 4, 36);
controls.enableDamping = true;

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 400 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.05;
const hemi = new THREE.HemisphereLight(0xb9d3ff, 0xf2c4cf, 1.5);
const sky = new SkyDome();
scene.add(sun, sun.target, hemi, sky.mesh);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ roughness: 1 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

let showroom = new THREE.Group();
scene.add(showroom);

const state = { city: 'palmcove', hour: 16.5, seed: 1, fog: 0, pixel: false };
// The URL can set the city, hour, fog, pixel preview and camera, e.g.
// #city=rustport&hour=21.5&fog=0.6&pixel=1&cam=20,30,90,20,4,30
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.get('city') && CITIES[hash.get('city')!]) state.city = hash.get('city')!;
if (hash.get('hour')) state.hour = Number(hash.get('hour'));
if (hash.get('fog')) state.fog = Number(hash.get('fog'));
if (hash.get('pixel')) state.pixel = hash.get('pixel') === '1';
const camArg = hash.get('cam')?.split(',').map(Number);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.35, 0.92);
safeBloom(bloom);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const pixel = new PixelPreview(renderer, 3);
/** The venues' light on the street (the game uses one point light per lot the same way). */
const venueLights: THREE.PointLight[] = [];
let police: ReturnType<typeof makeNoirPoliceCar> | null = null;

function spec(rng: Rng, th: CityTheme, style: BuildingStyle, variant: number): BuildingSpec {
  // Ask for this archetype only, at a height that suits it.
  const only: CityTheme = { ...th, styles: { [style]: 1 } };
  const height = style === 'tower' ? 18 + variant * 4 : style === 'slab' ? 12 + variant * 3 : 6 + variant * 3;
  const s = planBuilding(rng, only, 6.2 - (variant % 2) * 0.8, 6.2 - ((variant + 1) % 2) * 0.6, height, 60, false);
  if (style === 'villa') s.roofTile = variant % 2 ? th.roofs[0] : null;
  if (style === 'tower') s.neon = variant % 2 ? th.accents[0] : null;
  return s;
}

function build() {
  scene.remove(showroom);
  showroom.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
  showroom = new THREE.Group();
  showroom.name = `city-kit-${state.city}`;
  const th = CITIES[state.city].theme;
  ground.visible = th.kit !== 'noir';
  venueLights.length = 0;
  police = null;
  if (th.kit === 'noir') {
    buildNoir(th);
    return;
  }
  usePools(null);
  setPlainFog(scene.fog as THREE.Fog);
  const rng = new Rng(state.seed * 7919 + th.seed);
  const m = new THREE.Matrix4();

  // One row per archetype.
  const parts = new Parts();
  STYLES.forEach((style, row) => {
    for (let v = 0; v < VARIANTS; v++) {
      parts.at(m.makeTranslation(v * GAP, 0, row * GAP));
      writeBuilding(parts, rng, spec(rng, th, style, v));
    }
  });
  parts.at(null);
  const buildings = new THREE.Group();
  buildings.name = 'buildings';
  for (const mesh of parts.meshes()) buildings.add(mesh);
  showroom.add(buildings);

  // The player's venues.
  const venues = new THREE.Group();
  venues.name = 'venues';
  Object.entries(VENUE_TYPES).forEach(([id, vt], i) => {
    const model = makeVenueModel(id, vt.neon);
    model.group.name = id;
    model.group.position.set(i * GAP, 0, STYLES.length * GAP);
    venues.add(model.group);
  });
  showroom.add(venues);

  // Trees.
  const trees = new THREE.Group();
  trees.name = 'trees';
  TREES.forEach((kind, i) => {
    const t = new THREE.Mesh(treeGeometry(kind, th.foliage), foliageMaterial());
    t.name = kind;
    t.position.set(i * 4, 0, (STYLES.length + 1) * GAP);
    t.castShadow = true;
    trees.add(t);
  });
  showroom.add(trees);

  (ground.material as THREE.MeshStandardMaterial).color.setHex(th.sidewalk);
  scene.add(showroom);
  labels();
}

// ---------------------------------------------------------------------------- noir

/** Rows of the noir kit along little streets, each row facing the street in front of it. */
const NOIR_ROWS = ['tenements', 'tall tenements', 'stoops', 'lofts · sheds', 'far blocks', 'venues · lot', 'street', 'one-offs', 'one-offs', 'one-offs'];
/** The one-off buildings: row, middle, width and depth. */
const ONE_OFFS: [Curio, number, number, number, number][] = [
  ['diner', 7, 1, 11, 6.6], ['cinema', 7, 13, 10, 7], ['gas', 7, 25.5, 11, 7], ['bank', 7, 37, 8, 7],
  ['mission', 8, -1, 6, 7], ['firehouse', 8, 7.5, 8.6, 7], ['radio', 8, 17, 7, 7], ['smokehouse', 8, 25.5, 6.4, 6.8], ['condemned', 8, 33.5, 6, 6.4], ['vacant', 8, 42.5, 9, 6.4],
  ['frame', 9, 0, 7.4, 7], ['gasholder', 9, 12, 12, 7.4], ['gasholder', 9, 23.5, 7.4, 7.4], ['firehouse', 9, 31.5, 5.4, 6.6], ['vacant', 9, 38.5, 5.4, 5.6], ['bank', 9, 46, 5.8, 6.6],
];
const ROW = 17;
const COL = 8;

function buildNoir(th: CityTheme) {
  const rng = new Rng(state.seed * 7919 + th.seed);
  const p = new NoirParts();
  const m = new THREE.Matrix4();
  const put = (col: number, row: number, spec: ReturnType<typeof planNoir>) => {
    p.at(m.makeTranslation(col * COL, 0, row * ROW));
    writeNoirBuilding(p, rng, spec);
  };
  const districts = ['oldtown', 'market', 'cannery', 'docks', 'eastend', 'ferry'];
  for (let v = 0; v < 6; v++) put(v, 0, planNoir(rng, 'walkup', districts[v], 6.2, 6.0, 7 + v * 1.6, 60, false));
  for (let v = 0; v < 6; v++) put(v, 1, planNoir(rng, v % 2 ? 'slab' : 'tower', districts[v], 6.2, 6.2, 16 + v * 2.5, 60, false));
  for (let v = 0; v < 6; v++) {
    const s = planNoir(rng, 'walkup', 'hillside', 6.0, 6.0, 9 + (v % 3) * 3, 60, false);
    s.stoop = v % 3 !== 2;
    put(v, 2, s);
  }
  for (let v = 0; v < 6; v++) {
    const s = planNoir(rng, 'warehouse', v < 3 ? 'mill' : 'docks', 6.2, 6.2, 10 + v * 2, 60, false);
    s.type = v < 3 ? 'loft' : 'shed';
    if (s.type === 'loft') s.floors = 2 + v;
    put(v, 3, s);
  }
  for (let v = 0; v < 6; v++) put(v, 4, planNoir(rng, v === 5 ? 'warehouse' : 'walkup', districts[v], 6.2, 6.2, 8 + v * 3, 60, true));
  p.at(null);

  for (const [kind, row, x, w, d] of ONE_OFFS) {
    p.at(m.makeTranslation(x, 0, row * ROW + 3.2 - d / 2));
    writeCurio(p, rng, { kind, w, d, maxH: 40, district: 'cannery', lite: false });
  }
  // Street lamps on the kerb in front of every row, their arms over the road.
  for (let row = 0; row < NOIR_ROWS.length; row++) {
    for (let col = 0; col < 6; col += 2) {
      p.at(m.makeTranslation(col * COL + 4, 0, row * ROW + 5.4).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)));
      writeLamp(p, rng.next());
    }
  }
  p.at(null);
  for (const mesh of p.meshes()) showroom.add(mesh);

  // The venues, with sample names, and an empty lot.
  Object.entries(VENUE_TYPES).forEach(([id, vt], i) => {
    const v = makeNoirVenue(id, vt.names[0], vt.neon);
    v.group.name = id;
    v.group.position.set(i * COL, 0, 5 * ROW);
    showroom.add(v.group);
    const l = new THREE.PointLight(vt.neon, 0, 22, 2);
    l.position.set(i * COL, 2.6, 5 * ROW + 3.1 + 1.6);
    showroom.add(l);
    venueLights.push(l);
  });
  const lot = noirLot(th.seed, th.lotPad ?? 0x3e3d42);
  const lotG = new THREE.Group();
  lotG.position.set(4 * COL, 0, 5 * ROW);
  lot.pad.forEach((x) => lotG.add(x));
  lotG.add(lot.sign);
  showroom.add(lotG);

  // The street row: cars at the kerb, the police car, trees.
  const cars: THREE.Object3D[] = [makeNoirCompanyCar(), makeNoirCar(0x6a2224), makeNoirCar(0x2f4a3a), makeNoirCar(0xc8c0a8)];
  cars.forEach((c, i) => {
    c.position.set(i * 6 + 1, 0.0, 6 * ROW + 6.6);
    showroom.add(c);
  });
  police = makeNoirPoliceCar();
  police.group.position.set(27, 0, 6 * ROW + 9.6);
  police.group.rotation.y = Math.PI;
  showroom.add(police.group);
  (['plane', 'plane', 'bare', 'bare'] as TreeKind[]).forEach((kind, i) => {
    const t = new THREE.Mesh(treeGeometry(kind, th.foliage), foliageMaterial());
    t.position.set(i * 7 + 2, 0, 6 * ROW + 1.5);
    t.castShadow = true;
    showroom.add(t);
  });

  // The ground: sidewalks and a road in front of each row, so the pools of light have somewhere to fall.
  const g = new Geo({ color: true, surface: true });
  const x0 = -12;
  const x1 = 6 * COL + 8;
  g.surf(SURF.paving).quad([x0, 0, ROW * NOIR_ROWS.length], [x1, 0, ROW * NOIR_ROWS.length], [x1, 0, -12], [x0, 0, -12], th.sidewalk);
  for (let row = 0; row < NOIR_ROWS.length; row++) {
    const z0 = row * ROW + 5.9;
    const z1 = z0 + 7.2;
    g.surf(SURF.asphalt).quad([x0, 0.01, z1], [x1, 0.01, z1], [x1, 0.01, z0], [x0, 0.01, z0], th.road);
    g.surf(SURF.paint);
    for (let x = x0 + 1; x < x1 - 2; x += 4) g.quad([x, 0.02, z0 + 3.68], [x + 1.8, 0.02, z0 + 3.68], [x + 1.8, 0.02, z0 + 3.52], [x, 0.02, z0 + 3.52], th.roadLine);
    g.surf(SURF.kerb).box(x0, 0, z0 - 0.18, x1, 0.12, z0, th.stone ?? 0x55524e);
  }
  const groundMesh = new THREE.Mesh(g.build(), noirMaterials().ground);
  groundMesh.receiveShadow = true;
  showroom.add(groundMesh);

  usePools(bakePools(p.emitters, x0, -12, x1, ROW * NOIR_ROWS.length, 0.5));
  const cones = buildCones(p.emitters, 0);
  if (cones) showroom.add(cones);
  scene.add(showroom);
  labels(NOIR_ROWS, ROW);
}

// ---------------------------------------------------------------------------- light

const tones = { top: new THREE.Color(), horizon: new THREE.Color(), cloud: new THREE.Color() };
const tmp = new THREE.Color();

function light(dt: number) {
  const th = CITIES[state.city].theme;
  const h = state.hour;
  const day = daylight(h);
  const night = 1 - day;
  const keys: Array<[number, keyof CityTheme['sky']]> = [
    [0, 'night'],
    [4.8, 'night'],
    [6.2, 'dusk'],
    [7.8, 'day'],
    [17.3, 'day'],
    [18.9, 'dusk'],
    [20.5, 'night'],
    [24, 'night'],
  ];
  for (let i = 0; i < keys.length - 1; i++) {
    const [h0, k0] = keys[i];
    const [h1, k1] = keys[i + 1];
    if (h < h0 || h > h1) continue;
    const k = (h - h0) / (h1 - h0 || 1);
    for (const key of ['top', 'horizon', 'cloud'] as const) tones[key].setHex(th.sky[k0][key]).lerp(tmp.setHex(th.sky[k1][key]), k);
    break;
  }
  const fog = scene.fog as THREE.Fog;
  fog.color.copy(tones.horizon);
  sky.update(camera, tones.top, tones.horizon, tones.cloud, h, dt);
  const noir = th.kit === 'noir';
  if (noir) {
    setNoirFog(fog, state.fog);
    fog.color.lerp(tmp.setHex(0x5e4e48).lerp(new THREE.Color(0xaeb2b4), day), Math.min(1, state.fog * 1.1));
    sky.atmosphere(night * (1 - state.fog), state.fog * 0.85, new THREE.Color(0x3a2410).multiplyScalar(night * (0.6 + 0.8 * state.fog)), fog.color);
  } else sky.atmosphere(0, 0, new THREE.Color(0, 0, 0));
  (scene.background as THREE.Color).copy(fog.color);
  clock.uHour.value = h;
  clock.uNight.value = night;
  clock.uTime.value = performance.now() / 1000;
  clock.uFog.value = noir ? state.fog : 0;
  for (const l of venueLights) l.intensity = 2 + 30 * night;
  if (police) {
    const on = Math.sin(performance.now() / 120) > 0;
    police.red.emissiveIntensity = on ? 3 : 0.2;
    police.blue.emissiveIntensity = on ? 0.2 : 3;
  }
  const ang = Math.min(1, Math.max(0, (h - 5.5) / 14)) * Math.PI;
  sun.position.set(40 + Math.cos(ang) * 80, 30 + Math.sin(ang) * 110, 100).add(controls.target);
  sun.target.position.copy(controls.target);
  sun.intensity = day > 0.01 ? 0.45 + 1.8 * day : 0.8;
  if (noir) {
    sun.intensity *= 1 - 0.78 * state.fog;
    if (day <= 0.01) {
      sun.color.setHex(0x8a9ac8);
      sun.intensity = 0.32 * (1 - 0.8 * state.fog);
    } else sun.color.setHex(0xffffff);
    hemi.intensity = 0.5 + 0.85 * day + 0.35 * state.fog * day;
    hemi.color.setHex(0x2a3456).lerp(tmp.setHex(0xb4c2d4), day);
    hemi.groundColor.setHex(0x1c1816).lerp(tmp.setHex(0x8a8070), day);
    bloom.strength = 0.05 + 0.45 * night + 0.2 * state.fog * night;
    bloom.radius = 0.35 + 0.35 * state.fog;
  } else {
    sun.color.setHex(0xffffff);
    hemi.intensity = 0.95 + 0.6 * day;
    hemi.color.setHex(0x5a58b8).lerp(tmp.setHex(0xb9d3ff), day);
    hemi.groundColor.setHex(0x2c2050).lerp(tmp.setHex(0xf2c4cf), day);
    bloom.strength = 0.04 + 0.46 * night;
    bloom.radius = 0.35;
  }
  glows.apply(night);
  kitNight(night);
}

// ---------------------------------------------------------------------------- ui

const panel = document.createElement('div');
panel.className = 'panel';
panel.innerHTML = `
  <b>City kit</b>
  <label>City <select id="city">${CITY_ORDER.map((id) => `<option value="${id}">${CITIES[id].name}</option>`).join('')}</select></label>
  <label>Hour <input id="hour" type="range" min="0" max="24" step="0.1"><span id="hourv"></span></label>
  <label>Fog <input id="fog" type="range" min="0" max="1" step="0.05"><span id="fogv"></span></label>
  <label class="check"><input id="pixel" type="checkbox"> Pixel preview</label>
  <div class="row"><button id="seed">New variants</button><button id="glb">Export .glb</button></div>
  <small>Rows: ${STYLES.join(' · ')} · venues · trees. Drag to orbit, scroll to zoom.</small>`;
document.body.appendChild(panel);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const city = $<HTMLSelectElement>('city');
const hour = $<HTMLInputElement>('hour');
city.value = state.city;
hour.value = String(state.hour);
const showHour = () => ($('hourv').textContent = `${String(Math.floor(state.hour)).padStart(2, '0')}:${String(Math.round((state.hour % 1) * 60)).padStart(2, '0')}`);
showHour();
city.onchange = () => {
  state.city = city.value;
  build();
};
hour.oninput = () => {
  state.hour = Number(hour.value);
  showHour();
};
const fogIn = $<HTMLInputElement>('fog');
fogIn.value = String(state.fog);
const showFog = () => ($('fogv').textContent = state.fog.toFixed(2));
showFog();
fogIn.oninput = () => {
  state.fog = Number(fogIn.value);
  showFog();
};
const pixelIn = $<HTMLInputElement>('pixel');
pixelIn.checked = state.pixel;
pixelIn.onchange = () => (state.pixel = pixelIn.checked);
$('seed').onclick = () => {
  state.seed++;
  build();
};
$('glb').onclick = () => {
  new GLTFExporter().parse(
    showroom,
    (out) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([out as ArrayBuffer], { type: 'model/gltf-binary' }));
      a.download = `${showroom.name}.glb`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    (err) => console.error(err),
    { binary: true },
  );
};

const labelBox = document.createElement('div');
document.body.appendChild(labelBox);
const labelEls: { el: HTMLElement; at: THREE.Vector3 }[] = [];
function labels(names = [...STYLES, 'venues', 'trees'], gap = GAP) {
  labelBox.innerHTML = '';
  labelEls.length = 0;
  names.forEach((n, row) => {
    const el = document.createElement('div');
    el.className = 'lbl';
    el.textContent = n;
    labelBox.appendChild(el);
    labelEls.push({ el, at: new THREE.Vector3(-7, 0.5, row * gap) });
  });
}
const proj = new THREE.Vector3();
function placeLabels() {
  for (const { el, at } of labelEls) {
    proj.copy(at).project(camera);
    el.style.display = proj.z < 1 ? '' : 'none';
    el.style.transform = `translate(${((proj.x + 1) / 2) * innerWidth}px, ${((1 - proj.y) / 2) * innerHeight}px) translate(-100%, -50%)`;
  }
}

const style = document.createElement('style');
style.textContent = `
  body { margin: 0; overflow: hidden; font: 13px system-ui, sans-serif; }
  .panel { position: fixed; top: 12px; left: 12px; display: grid; gap: 8px; padding: 12px 14px; width: 250px;
    background: rgba(255,255,255,.92); border-radius: 10px; box-shadow: 0 6px 24px rgba(20,30,80,.2); color: #223; }
  .panel label { display: grid; grid-template-columns: 44px 1fr 40px; align-items: center; gap: 6px; }
  .panel select { grid-column: span 2; }
  .panel label.check { display: flex; }
  .panel .row { display: flex; gap: 6px; }
  .panel button { flex: 1; padding: 6px; border: 0; border-radius: 6px; background: #2f6fde; color: #fff; cursor: pointer; }
  .panel small { color: #667; }
  .lbl { position: fixed; left: 0; top: 0; padding: 2px 8px; border-radius: 10px; background: rgba(255,255,255,.85);
    color: #2f3a66; font-weight: 600; pointer-events: none; white-space: nowrap; }`;
document.head.appendChild(style);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

build();
if (camArg?.length === 6) {
  camera.position.set(camArg[0], camArg[1], camArg[2]);
  controls.target.set(camArg[3], camArg[4], camArg[5]);
} else if (CITIES[state.city].theme.kit === 'noir') {
  camera.position.set(22, 38, 150);
  controls.target.set(22, 4, 60);
}
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  controls.update();
  light(dt);
  placeLabels();
  if (state.pixel) pixel.render(scene, camera);
  else composer.render();
});

// Handy from the console: kit.state.hour = 19; kit.build()
Object.assign(window, { kit: { state, build, scene, camera, controls, FLOOR, renderer } });
