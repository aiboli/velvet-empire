/** Dev-only street inspector. Uses the live renderer with a fresh in-memory game, no save I/O. */
import * as THREE from 'three';
import { BEATS, SCENES } from '../config/scenes';
import { getPlan } from '../plan/build';
import { buildFootpaths, walkBetween } from '../plan/footpaths';
import { inPoly, lineLength } from '../plan/geom';
import type { Pt } from '../plan/types';
import { RoadRouter } from '../render/routes';
import { World } from '../render/world';
import { Game } from '../sim/game';
import type { SceneKind } from '../sim/types';
import { StreetLabels } from '../ui/streetLabels';
import { setLocale } from '../i18n/loader';

const game = new Game();
const world = new World(document.querySelector('canvas')!);
const plan = getPlan('rustport');
const router = new RoadRouter(plan);
game.setCity(plan.id);
world.setCity(plan.id);
world.syncLots(game);
world.fogOverride = 0.23;
const labels = new StreetLabels(document.querySelector<HTMLElement>('.labels')!, world, true);
void setLocale('zh-CN', false).then(() => labels.setCity(plan));

const view = document.querySelector<HTMLSelectElement>('#view')!;
const hour = document.querySelector<HTMLSelectElement>('#hour')!;
const lot = document.querySelector<HTMLSelectElement>('#lot')!;
const walk = document.querySelector<HTMLButtonElement>('#walk')!;
const drive = document.querySelector<HTMLButtonElement>('#drive')!;
const legend = document.querySelector('output')!;
for (const l of plan.lots) lot.add(new Option('地块 ' + (l.index + 1), String(l.index)));

const views = new Map([
  ['precinct', [12, 18, 25, 6.7]],
  ['herald', [15, 24, 30, 9.8]],
  ['quay', [14, 19, 29, 4.7]],
  ['station', [18, 24, 32, 5]],
  ['cityhall', [17, 20, 30, 7]],
  ['hotel', [17, 22, 34, 12]],
  ['blueanchor', [13, 11, 21, 3]],
]);
const site = new URLSearchParams(location.search).get('site');
if (site && (views.has(site) || plan.courts.some(c => c.kind === site))) view.value = site;
function position() {
  world.selectedLot = null;
  const court = plan.courts.find(c => c.kind === view.value);
  if (court) {
    const { c, front } = court;
    const side = court.kind === 'freight' ? -1.65 : 4;
    world.controls.target.set(c.x, 1.7, c.y);
    world.camera.position.set(c.x + front.x * 16 + front.y * side, 7.4, c.y + front.y * 16 - front.x * side);
    world.controls.update();
    return;
  }
  const preset = views.get(view.value);
  if (preset) {
    const { x, y } = plan.landmarks.find(l => l.id === view.value)!.at;
    const [dx, h, dz, targetY] = preset;
    world.controls.target.set(x, targetY, y);
    world.camera.position.set(x + dx, h + targetY, y + dz);
    world.controls.update();
    return;
  }
  const [x, z, dx, y, dz] = [
    [30, -16, 18, 50, 34], [-50, -45, -32, 43, 29], [52, 60, 24, 36, 34], [12, 0, 4, 178, 48],
  ][view.selectedIndex];
  world.controls.target.set(x, 1, z);
  world.camera.position.set(x + dx, y, z + dz);
  world.controls.update();
}
view.onchange = position;
position();
hour.onchange = () => { world.timeOverride = Number(hour.value); };
world.timeOverride = Number(hour.value);

function lines(color: number) {
  const geometry = new THREE.BufferGeometry();
  const material = new THREE.LineBasicMaterial({ color, transparent: true, depthTest: false, depthWrite: false, opacity: 0.9, toneMapped: false });
  const mesh = new THREE.LineSegments(geometry, material);
  mesh.renderOrder = 100;
  world.scene.add(mesh);
  return mesh;
}
const sidewalks = lines(0x65e6d4), stripes = lines(0xffc546);
const inbound = lines(0xff5253), outbound = lines(0x8fbfff);
const walking = lines(0xffffff);
walking.renderOrder = 101;
sidewalks.material.opacity = 0.55;
let walkingLabel = '';
const links: THREE.Vector3[] = [], crossings: THREE.Vector3[] = [];
const point = (p: Pt) => new THREE.Vector3(p.x, 0.38, p.y);
for (const node of buildFootpaths(plan).nodes) {
  for (const { to, crossing } of node.links) {
    if (node.p.x > to.p.x || (node.p.x === to.p.x && node.p.y >= to.p.y)) continue;
    if (inPoly(node.p, plan.zone) || inPoly(to.p, plan.zone))
      (crossing ? crossings : links).push(point(node.p), point(to.p));
  }
}
sidewalks.geometry.setFromPoints(links);
stripes.geometry.setFromPoints(crossings);
function directions() {
  const route = router.policeDispatch(Number(lot.value));
  const path = walkBetween(plan, 0, Number(lot.value))?.map(node => node.p);
  walkingLabel = path && path.length > 1 ? '白色 从地块 1 步行 ' + Math.round(lineLength(path)) + ' 米' : '';
  for (const [mesh, pts] of [[inbound, route?.inbound.pts], [outbound, route?.outbound.pts], [walking, path]] as const) {
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BufferGeometry().setFromPoints(pts?.slice(1).flatMap((p, i) => [point(pts[i]), point(p)]) ?? []);
  }
}
function toggle() {
  const foot = walk.ariaPressed === 'true', car = drive.ariaPressed === 'true';
  sidewalks.visible = stripes.visible = walking.visible = foot;
  inbound.visible = outbound.visible = car;
  legend.textContent = [foot && '青色 人行道 · 金色 过街点', foot && walkingLabel, car && '红色 出警 · 蓝色 返回警局'].filter(Boolean).join('　');
}
for (const button of [walk, drive]) button.onclick = () => {
  button.ariaPressed = String(button.ariaPressed !== 'true');
  toggle();
};
world.onLotClick = index => {
  if (index == null) return;
  lot.value = String(index);
  if (walk.ariaPressed !== 'true') drive.ariaPressed = 'true';
  directions();
  toggle();
};
lot.onchange = () => {
  const index = Number(lot.value);
  world.onLotClick?.(index);
  world.selectedLot = index;
  const { x, y } = plan.lots[index].walk;
  view.selectedIndex = view.options.length - 1;
  world.controls.target.set(x, 0, y);
  world.camera.position.set(x + 19, 60, y + 36);
  world.controls.update();
};
// Any street scene (config/scenes.ts), at the chosen lot or at the story's own place in Rustport.
const scene = document.querySelector<HTMLSelectElement>('#event')!;
const beats = BEATS.filter((b) => !b.city && !b.place.startsWith('venue'));
for (const kind of Object.keys(SCENES) as SceneKind[]) if (kind !== 'patrol' && !BEATS.some((b) => b.kind === kind && (b.city || beats.includes(b)))) scene.add(new Option(kind, kind));
for (const b of beats) scene.add(new Option(`${b.id}（${b.kind}）`, b.id));
document.querySelector<HTMLButtonElement>('#play')!.onclick = () => {
  const b = beats.find((x) => x.id === scene.value);
  world.stage.preview(b ? { kind: b.kind, place: b.place, look: b.look, p: {} } : { kind: scene.value as SceneKind, lot: Number(lot.value), p: { name: 'Ruby' } });
  world.watch('preview', game);
};
directions();
toggle();

let previous = performance.now();
function frame(now: number) {
  world.update(Math.min((now - previous) / 1000, 0.1), game);
  previous = now;
  world.render();
  labels.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
