import * as THREE from 'three';
import { Geo, type Side, type UV4 } from '../kit/geo';
import { litTextureMaterial, tags } from './light';

type Emblem = 'shield' | 'anchor' | 'police' | 'precinct' | 'herald' | 'masthead' | 'news' | 'pier' | 'quay';
export type LandmarkSign = (key: Emblem, side: Side, s0: number, s1: number, y0: number, y1: number, plane: number) => void;

/** One atlas for all three sites. Lettering is part of the architecture and stays in
 * English like the enamel street blades. The floating descriptions use the player's locale. */
export function landmarkSigns() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const cells = new Map<Emblem, UV4>();
  const blue = '#102945', gold = '#f6c577', ivory = '#fff1cc', green = '#143d41';
  function cell(key: Emblem, x: number, y: number, w: number, h: number) {
    cells.set(key, [(x + 1) / 1024, 1 - (y + h - 1) / 1024, (x + w - 1) / 1024, 1 - (y + 1) / 1024]);
    ctx.setTransform(w / 256, 0, 0, h / 256, x, y);
  }
  function board(key: Emblem, text: string, y: number, w: number, bg: string, fg: string, type = 'Arial') {
    cell(key, 0, y, w, 160);
    ctx.setTransform(1, 0, 0, 1, 0, y);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, 160);
    ctx.strokeStyle = gold;
    ctx.lineWidth = 4;
    ctx.strokeRect(7, 7, w - 14, 146);
    ctx.fillStyle = fg;
    ctx.font = '900 116px ' + type;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, 86, w - 52);
  }
  board('police', 'P O L I C E', 0, 768, blue, ivory);
  board('precinct', '9TH PRECINCT', 160, 768, blue, gold);
  board('masthead', 'The Nightly Herald', 320, 768, '#331d1a', ivory, 'Georgia');
  board('quay', 'HARBOUR QUAY', 480, 768, green, ivory);
  board('pier', 'PIER 9', 640, 512, '#8b3928', ivory);

  // The press roof carries open channel letters with the sky visible in between.
  cell('herald', 0, 816, 1024, 208);
  ctx.setTransform(1, 0, 0, 1, 0, 816);
  ctx.font = '900 224px Arial Black, Arial';
  ctx.lineWidth = 15;
  ctx.strokeStyle = '#a3251d';
  ctx.strokeText('HERALD', 512, 119, 986);
  ctx.fillStyle = '#ffdab0';
  ctx.fillText('HERALD', 512, 119, 986);

  cell('shield', 768, 0, 256, 256);
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.lineTo(239, 45);
  ctx.bezierCurveTo(233, 150, 217, 206, 128, 244);
  ctx.bezierCurveTo(39, 206, 23, 150, 17, 45);
  ctx.closePath();
  ctx.fillStyle = blue;
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = gold;
  ctx.stroke();
  ctx.fillStyle = ivory;
  ctx.font = 'bold 170px Georgia';
  ctx.fillText('9', 128, 116);
  cell('anchor', 768, 256, 256, 256);
  ctx.fillStyle = green;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = ivory;
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(128, 39, 21, 0, Math.PI * 2);
  ctx.moveTo(128, 60);
  ctx.lineTo(128, 222);
  ctx.moveTo(75, 86);
  ctx.lineTo(181, 86);
  ctx.moveTo(35, 146);
  ctx.quadraticCurveTo(43, 207, 128, 222);
  ctx.quadraticCurveTo(213, 207, 221, 146);
  for (const x of [35, 221]) {
    ctx.moveTo(x - 20, 165);
    ctx.lineTo(x, 139);
    ctx.lineTo(x + 20, 165);
  }
  ctx.stroke();
  cell('news', 768, 528, 128, 272);
  ctx.setTransform(1, 0, 0, 1, 768, 528);
  ctx.fillStyle = '#862727';
  ctx.fillRect(0, 0, 128, 272);
  ctx.fillStyle = ivory;
  ctx.font = 'bold 68px Georgia';
  for (const [i, c] of [...'NEWS'].entries()) ctx.fillText(c, 64, 39 + 65 * i);

  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;
  const material = litTextureMaterial(map, map, 'rustport-landmark-signs', { alphaTest: 0.38, gain: 1.12 });
  return (matrix: THREE.Matrix4) => {
    const geo = new Geo({ uv: true, light: true }).at(matrix);
    const sign: LandmarkSign = (key, side, a, b, y0, y1, plane) =>
      geo.light(tags.lamp(0.1)).face(side, a, b, y0, y1, plane, 0xffffff, cells.get(key)!);
    return { sign, mesh: () => new THREE.Mesh(geo.build(), material) };
  };
}
