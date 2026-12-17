/**
 * A walk through the city in the first person (dev only, never part of the game or its build):
 * the live renderer with a fresh in-memory game, no save I/O, and the camera at eye level.
 * Open with `npm run walk`, or /tools/walk.html on the dev server.
 *
 *   solid.ts      what can be stood on and walked into, from the city's own meshes
 *   stroller.ts   your feet: steps, kerbs, walls, people and cars
 *   map.ts        the map in the corner and in the panel
 *   places.ts     where a walk can start
 *   footsteps.ts  your shoes
 */
import * as THREE from 'three';
import { CityAmbience } from '../../audio/ambience';
import { sound } from '../../audio/engine';
import { CITIES, CITY_ORDER } from '../../config/cities';
import { VENUE_TYPES } from '../../config/venues';
import { t } from '../../i18n';
import { setLocale } from '../../i18n/loader';
import { closestOnLine, dist, inPoly } from '../../plan/geom';
import type { Pt } from '../../plan/types';
import type { CityView } from '../../render/cityBuilder';
import { kitMaterials } from '../../render/kit/materials';
import { foliageMaterial } from '../../render/kit/nature';
import { LOOKS, loadLook, type Look } from '../../render/look';
import { noirMaterials } from '../../render/noir/light';
import { partMaterials, type PostedBill } from '../../render/noir/parts';
import { vcMat } from '../../render/props';
import { World } from '../../render/world';
import { Game } from '../../sim/game';
import { BillCard } from '../../ui/billCard';
import { initMobile } from '../../ui/mobile';
import { Footsteps } from './footsteps';
import { TownMap } from './map';
import { placesIn, type Place } from './places';
import { Solid, type Source } from './solid';
import { Stroller, type Bump } from './stroller';

const EYE = 1.6, WALK = 2.5, HURRY = 6.4;
/** Degrees, top to bottom: as you walk, and with your eyes on something far off. */
const FOV = 62, SQUINT = 24;
/** From how far off a poster can be read (m). */
const READING = 7;
/** The shadows move on a few metres at a time: if they slid along with you their edges would crawl. */
const SHADE = 8;
const LOOK_NAMES: Record<Look, string> = { inked: '墨线胶片（游戏默认）', pulp: '廉价漫画', film: '胶片', postcard: '旧明信片' };
const { clamp, damp, smoothstep, degToRad } = THREE.MathUtils;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('scene'), panel = $<HTMLFormElement>('panel'), hud = $('hud'), go = $<HTMLButtonElement>('go');
const citySel = $<HTMLSelectElement>('city'), placeSel = $<HTMLSelectElement>('place'), lookSel = $<HTMLSelectElement>('look'), flow = $<HTMLSelectElement>('flow');
const hourIn = $<HTMLInputElement>('hour'), fogIn = $<HTMLInputElement>('fog'), venuesIn = $<HTMLInputElement>('venues'), muteIn = $<HTMLInputElement>('mute');
const bigMap = $<HTMLCanvasElement>('map'), miniMap = $<HTMLCanvasElement>('mini'), stick = $('stick'), keysHint = $('keys');
const touch = matchMedia('(pointer: coarse)').matches;

initMobile();
await setLocale('zh-CN', false);

const game = new Game(), world = new World(canvas), camera = world.camera;
const card = new BillCard($('cards'), world), ambience = new CityAmbience(), shoes = new Footsteps();
/** Where you stand, for the people and cars around you. */
const body = new THREE.Object3D();
let solid: Solid, me: Stroller, map: TownMap, places: Place[] = [], people: THREE.InstancedMesh[] = [], still = new Set<THREE.Object3D>();

let walking = false, yaw = 0, pitch = 0, hour = 20.4, fog = 0.12, squint = false;
let pace = 0, stride = 0, height = 0;
const speed = new THREE.Vector2(), held = new Set<string>(), push = { x: 0, y: 0 };

// ------------------------------------------------------------------ the city

/** The parts of a city that are really there: not its light, its litter, or what moves about in it. */
function sources(view: CityView): Source[] {
  const kit = kitMaterials(), hard = new Set<THREE.Material>([vcMat, foliageMaterial(), kit.solid, kit.glass, kit.rail]);
  if (view.theme.kit === 'noir') for (const m of [noirMaterials().solid, noirMaterials().ground, partMaterials().win, partMaterials().fence]) hard.add(m);
  const out: Source[] = [];
  const take = (o: THREE.Object3D, top: number) => {
    if (!(o instanceof THREE.Mesh) || !hard.has(o.material as THREE.Material)) return;
    if (o instanceof THREE.InstancedMesh && o.instanceMatrix.usage === THREE.DynamicDrawUsage) return;
    out.push({ mesh: o, top });
  };
  for (const o of view.root.children) take(o, 3);
  // The footbridge over the tracks, and the ferry's decks, are a floor up.
  for (const { meshes } of view.landmarks) for (const m of meshes) take(m, 9);
  for (const { group } of view.lots) group.traverseVisible(o => take(o, 3));
  return out;
}

function enter(id: string) {
  world.setCity(id);
  furnish();
  world.stroll(body);
  const { view } = world, { plan } = view;
  map = new TownMap(plan);
  people = view.root.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh && o.name === 'Rustport • people');
  still = new Set<THREE.Object3D>(view.lots.map(l => l.group));
  places = placesIn(plan, solid, n => t(n));
  placeSel.replaceChildren(...places.map((p, i) => new Option(p.name, String(i))));
  stand(places[0]);
}

/** Opens a place on each of the empty lots, or clears them again, and takes stock of what's solid. */
function furnish() {
  const { view } = world, types = Object.keys(VENUE_TYPES);
  game.state.venues = venuesIn.checked ? view.lots.map(({ index }) => {
    const typeId = types[index % types.length], { names } = VENUE_TYPES[typeId];
    return { id: index + 1, cityId: view.id, lot: index, typeId, name: names[index % names.length], decor: 0, condition: 100, closedUntil: 0, openedDay: 0 };
  }) : [];
  world.syncLots(game);
  for (const l of view.lots) l.marker.visible = false;
  const { plan } = view, xs = plan.view.map(p => p.x), ys = plan.view.map(p => p.y);
  solid = new Solid(sources(view), { x0: Math.min(...xs) - 12, x1: Math.max(...xs) + 12, z0: Math.min(...ys) - 12, z1: Math.max(...ys) + 12 });
  const feet = me?.feet;
  me = new Stroller(solid, plan);
  if (feet) me.feet.copy(feet);
}

function stand({ at: [x, z], toward, exact, up = 0, under }: Place) {
  me.put({ x, y: z }, exact, under);
  yaw = Math.atan2(me.feet.x - toward[0], me.feet.z - toward[1]);
  pitch = degToRad(up);
  arrive();
}

function arrive() {
  height = me.feet.y;
  speed.set(0, 0);
  pace = 0;
  aim();
  if (!panel.hidden) map.draw(bigMap, here(), yaw);
}

const here = (): Pt => ({ x: me.feet.x, y: me.feet.z });

// ------------------------------------------------------------------ walking

/** Everyone near enough to bump into. */
const bumps: Bump[] = [];
function lookAround() {
  bumps.length = 0;
  const { x, z } = me.feet, near = (a: number, b: number, r: number) => Math.abs(a - x) < r && Math.abs(b - z) < r;
  for (const m of people) {
    const e = m.instanceMatrix.array;
    for (let i = 0; i < m.count; i++) if (near(e[i * 16 + 12], e[i * 16 + 14], 1.5)) bumps.push({ x: e[i * 16 + 12], z: e[i * 16 + 14], r: 0.24 });
  }
  for (const o of world.view.root.children) {
    // What's left that has a place of its own is a car.
    if (!(o instanceof THREE.Group) || !o.visible || o.name || still.has(o) || o.position.y < 0.01 || !near(o.position.x, o.position.z, 5)) continue;
    bumps.push({ x: o.position.x, z: o.position.z, r: 0.82, car: { dx: Math.cos(o.rotation.y), dz: -Math.sin(o.rotation.y), half: 1.05 } });
  }
}

function walk(dt: number) {
  const down = (...codes: string[]) => (codes.some(c => held.has(c)) ? 1 : 0);
  let x = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + push.x, y = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') + push.y;
  const l = Math.hypot(x, y), hurry = held.has('ShiftLeft') || held.has('ShiftRight') || Math.hypot(push.x, push.y) > 0.97;
  if (l > 1) [x, y] = [x / l, y / l];
  const want = walking ? (hurry ? HURRY : WALK) : 0, s = Math.sin(yaw), c = Math.cos(yaw);
  speed.x = damp(speed.x, (x * c - y * s) * want, 11, dt);
  speed.y = damp(speed.y, (-x * s - y * c) * want, 11, dt);
  if (speed.lengthSq() < 1e-4) speed.set(0, 0);

  lookAround();
  const { feet } = me, bx = feet.x, bz = feet.z;
  me.move(speed.x * dt, speed.y * dt, bumps);
  const gone = Math.hypot(feet.x - bx, feet.z - bz);
  // Held up by a wall, you stop walking on the spot.
  if (dt > 0 && gone < speed.length() * dt * 0.3) speed.multiplyScalar(0.7);
  pace = damp(pace, dt > 0 ? gone / dt : 0, 9, dt);
  // A pace is longer the faster you go.
  const before = Math.floor(stride);
  stride += gone / (0.62 + pace * 0.1);
  if (Math.floor(stride) !== before && pace > 0.4) shoes.step(smoothstep(pace, WALK, HURRY));
  height = damp(height, feet.y, 13, dt);
}

const calm = matchMedia('(prefers-reduced-motion: reduce)');
function aim() {
  const sway = calm.matches ? 0 : Math.min(1, pace / WALK), side = Math.sin(stride * Math.PI) * 0.014 * sway;
  camera.position.set(me.feet.x + Math.cos(yaw) * side, height + EYE - Math.abs(Math.cos(stride * Math.PI)) * 0.034 * sway, me.feet.z - Math.sin(yaw) * side);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  camera.updateMatrixWorld();
  body.position.copy(me.feet);
  world.controls.target.set(Math.round(me.feet.x / SHADE) * SHADE, 0, Math.round(me.feet.z / SHADE) * SHADE);
}

// ------------------------------------------------------------------ what's in front of you

const ray = new THREE.Vector3(), to = new THREE.Vector3();
/** The poster you're looking at, if it's near enough to read and nothing is in the way. */
function poster(): PostedBill | null {
  if (!walking || hud.classList.contains('off')) return null;
  camera.getWorldDirection(ray);
  const reach = READING * (FOV / camera.fov);
  let found: PostedBill | null = null, stray = Infinity;
  for (const b of world.view.bills) {
    to.subVectors(b.at, camera.position);
    const facing = ray.dot(b.n);
    if (facing > -0.1 || to.lengthSq() > reach * reach) continue;
    const d = to.dot(b.n) / facing;
    if (d <= 0 || d > reach) continue;
    const off = to.copy(camera.position).addScaledVector(ray, d).sub(b.at), slack = d * 0.02;
    const miss = Math.max(0, Math.abs(off.dot(b.u)) - b.w / 2, Math.abs(off.y) - b.h / 2);
    if (miss > slack || miss >= stray || solid.ray(camera.position, ray, d) < d - 0.35) continue;
    [found, stray] = [b, miss];
  }
  return found;
}

let told = '';
/** The street you're on, the part of town, and the building you've stopped in front of. */
function whereabouts() {
  const { plan } = world.view, p = here();
  const mark = plan.landmarks.filter(l => dist(l.at, p) < 24).sort((a, b) => dist(a.at, p) - dist(b.at, p))[0];
  let street = '', best = 9;
  for (const r of plan.roads) {
    if (!r.name) continue;
    const d = closestOnLine(p, r.line).d - r.width / 2;
    if (d < best) [street, best] = [r.name, d];
  }
  const part = plan.districts.find(d => inPoly(p, d.poly));
  const [title, ...rest] = [mark && t(mark.name), street, part && t(part.name), clockText()].filter(Boolean);
  const text = `${title}|${rest.join(' · ')}`;
  if (text === told) return;
  told = text;
  const el = $('where');
  el.children[0].textContent = title ?? '';
  el.children[1].textContent = rest.join(' · ');
}

const clockText = () => {
  const m = Math.floor(hour * 6) * 10;
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

// ------------------------------------------------------------------ the panel

function open(on: boolean) {
  walking = !on;
  panel.hidden = !on;
  held.clear();
  push.x = push.y = 0;
  stick.style.display = 'none';
  squint = false;
  if (on) {
    map.draw(bigMap, here(), yaw);
    show();
  } else {
    keysHint.classList.add('on');
    setTimeout(() => keysHint.classList.remove('on'), 6000);
    canvas.focus();
  }
}

/** The sliders, as things stand. */
function show() {
  hourIn.value = String(hour);
  fogIn.value = String(fog);
  $('clock').textContent = clockText();
  $('haze').textContent = fog < 0.04 ? '没有' : fog < 0.35 ? '薄雾' : fog < 0.7 ? '起雾了' : '大雾';
}

for (const id of CITY_ORDER) citySel.add(new Option(t(CITIES[id].name), id));
for (const l of LOOKS) lookSel.add(new Option(LOOK_NAMES[l], l));
lookSel.value = loadLook();
muteIn.checked = sound.volume === 0;
// Only for this page: the player's own choice of filter stays as it is.
const filter = () => (world.look = lookSel.value as Look);
lookSel.onchange = filter;
citySel.onchange = () => busy(() => enter(citySel.value));
placeSel.onchange = () => stand(places[Number(placeSel.value)]);
venuesIn.onchange = () => busy(() => {
  furnish();
  // A building has just gone up where you were standing.
  if (!world.view.lots.some(l => new THREE.Box3().setFromObject(l.group).containsPoint(me.feet))) return;
  me.put(here());
  arrive();
});
muteIn.onchange = () => sound.toggleMute();
hourIn.oninput = () => {
  hour = Number(hourIn.value) % 24;
  show();
};
fogIn.oninput = () => {
  fog = Number(fogIn.value);
  show();
};
bigMap.onclick = e => {
  const p = map.pick(bigMap, e);
  if (!p) return;
  me.put(p);
  arrive();
};

/** Something that takes a second or two. */
function busy(work: () => void) {
  go.disabled = true;
  go.textContent = '正在搭建城市…';
  requestAnimationFrame(() => setTimeout(() => {
    work();
    go.disabled = false;
    go.textContent = '开始散步';
  }));
}

// ------------------------------------------------------------------ the mouse, the keys, two thumbs

panel.onsubmit = e => {
  e.preventDefault();
  open(false);
  // Where the pointer can't be held (some embedded pages), dragging turns your head instead.
  if (!touch) void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
};
$('menu').onclick = () => open(true);
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && walking) open(true);
});

const turn = (dx: number, dy: number, k: number) => {
  k *= camera.fov / FOV;
  yaw -= dx * k;
  pitch = clamp(pitch - dy * k, -1.45, 1.45);
};
const thumbs = new Map<number, { x: number; y: number; stick: boolean }>();
canvas.tabIndex = 0;
canvas.addEventListener('pointerdown', e => {
  if (!walking) return;
  const mouse = e.pointerType === 'mouse';
  if (mouse && e.button === 2) squint = true;
  if (document.pointerLockElement) return;
  const left = e.pointerType === 'touch' && e.clientX < innerWidth * 0.45 && ![...thumbs.values()].some(p => p.stick);
  thumbs.set(e.pointerId, { x: e.clientX, y: e.clientY, stick: left });
  // Before asking for the lock: while that's pending, a pointer can't be captured.
  canvas.setPointerCapture(e.pointerId);
  if (mouse && e.button === 0) void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
  if (left) Object.assign(stick.style, { display: 'block', left: `${e.clientX}px`, top: `${e.clientY}px` });
});
canvas.addEventListener('pointermove', e => {
  if (!walking) return;
  if (document.pointerLockElement === canvas) {
    // Chrome now and then reports a wild jump.
    if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) turn(e.movementX, e.movementY, 0.0021);
    return;
  }
  const p = thumbs.get(e.pointerId);
  if (!p) return;
  if (p.stick) {
    const x = (e.clientX - p.x) / 52, y = (e.clientY - p.y) / 52, l = Math.max(1, Math.hypot(x, y));
    push.x = x / l;
    push.y = -y / l;
    (stick.firstElementChild as HTMLElement).style.transform = `translate(${(x / l) * 40}px, ${(y / l) * 40}px)`;
    return;
  }
  turn(e.clientX - p.x, e.clientY - p.y, e.pointerType === 'touch' ? 0.0052 : 0.0036);
  p.x = e.clientX;
  p.y = e.clientY;
});
const lift = (e: PointerEvent) => {
  if (e.button === 2) squint = false;
  const p = thumbs.get(e.pointerId);
  thumbs.delete(e.pointerId);
  if (!p?.stick) return;
  push.x = push.y = 0;
  stick.style.display = 'none';
  (stick.firstElementChild as HTMLElement).style.transform = '';
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('contextmenu', e => e.preventDefault());

const MOVES = /^(Key[WASDZ]|Arrow|Shift)/;
addEventListener('keydown', e => {
  if (!walking || e.ctrlKey || e.metaKey || e.altKey) return;
  if (MOVES.test(e.code)) {
    held.add(e.code);
    e.preventDefault();
    return;
  }
  switch (e.code) {
    case 'Escape': return open(true);
    case 'BracketLeft': hour = (hour + 23.5) % 24; break;
    case 'BracketRight': hour = (hour + 0.5) % 24; break;
    case 'KeyF': fog = fog < 0.35 ? 0.55 : fog < 0.8 ? 1 : 0; break;
    case 'KeyL': lookSel.selectedIndex = (lookSel.selectedIndex + 1) % lookSel.options.length; filter(); break;
    case 'KeyH': hud.classList.toggle('off'); break;
  }
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());

// ------------------------------------------------------------------ sound

const ear = new THREE.Vector3(), side = new THREE.Vector3();
/** Heard from the street, not from above it: behind you counts as much as in front. */
sound.setSpatializer(p => {
  ear.set(p.x, p.y, p.z).sub(camera.position);
  const d = ear.length(), gain = Math.min(1, 13 / Math.max(1, d)) * (1 - smoothstep(d, 70, 170));
  if (gain < 0.02) return null;
  return { pan: d < 0.5 ? 0 : clamp(ear.dot(side.setFromMatrixColumn(camera.matrixWorld, 0)) / d, -1, 1) * 0.8, gain };
});

// ------------------------------------------------------------------ every frame

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (walking) hour = (hour + (dt / 60) * Number(flow.value)) % 24;
  world.timeOverride = hour;
  world.fogOverride = fog;
  world.update(dt, game);
  walk(dt);
  const fov = damp(camera.fov, squint || held.has('KeyZ') ? SQUINT : Math.max(FOV, camera.aspect < 1 ? 74 : 0), 12, dt);
  if (Math.abs(fov - camera.fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  aim();
  world.hoverBill = poster();
  world.render();
  card.update();
  whereabouts();
  map.mini(miniMap, here(), yaw);
  ambience.update({ night: world.nightness, high: 0, map: false, water: world.view.theme.water, tension: 0 });
  sound.update(dt);
  requestAnimationFrame(frame);
}

enter('rustport');
filter();
open(true);
go.disabled = false;
go.textContent = '开始散步';
requestAnimationFrame(frame);

// For the console: `walk.stand({ at: [x, z], toward: [x, z] })`.
Object.assign(window, {
  world, walk: {
    stand, open, me: () => me, solid: () => solid, held,
    get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; },
    get hour() { return hour; }, set hour(v) { hour = v; }, get fog() { return fog; }, set fog(v) { fog = v; },
  },
});
