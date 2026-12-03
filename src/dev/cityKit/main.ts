import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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

const state = { city: 'palmcove', hour: 16.5, seed: 1 };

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
  (scene.background as THREE.Color).copy(tones.horizon);
  (scene.fog as THREE.Fog).color.copy(tones.horizon);
  sky.update(camera, tones.top, tones.horizon, tones.cloud, h, dt);
  const ang = Math.min(1, Math.max(0, (h - 5.5) / 14)) * Math.PI;
  sun.position.set(40 + Math.cos(ang) * 80, 30 + Math.sin(ang) * 110, 100).add(controls.target);
  sun.target.position.copy(controls.target);
  sun.intensity = day > 0.01 ? 0.45 + 1.8 * day : 0.8;
  hemi.intensity = 0.95 + 0.6 * day;
  hemi.color.setHex(0x5a58b8).lerp(tmp.setHex(0xb9d3ff), day);
  hemi.groundColor.setHex(0x2c2050).lerp(tmp.setHex(0xf2c4cf), day);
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
function labels() {
  labelBox.innerHTML = '';
  labelEls.length = 0;
  const names = [...STYLES, 'venues', 'trees'];
  names.forEach((n, row) => {
    const el = document.createElement('div');
    el.className = 'lbl';
    el.textContent = n;
    labelBox.appendChild(el);
    labelEls.push({ el, at: new THREE.Vector3(-7, 0.5, row * GAP) });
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
});

build();
let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  controls.update();
  light(dt);
  placeLabels();
  renderer.render(scene, camera);
});

// Handy from the console: kit.state.hour = 19; kit.build()
Object.assign(window, { kit: { state, build, scene, camera, controls, FLOOR } });
