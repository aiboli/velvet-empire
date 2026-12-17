import { inPoly } from '../../plan/geom';
import type { CityPlan, Poly, Pt } from '../../plan/types';

/** The plan of the town in the panel (click it to go there) and the little round one in the corner. */

const COLORS = { out: '#0b141b', sea: '#1c3442', road: '#4f5555', block: '#26313a', park: '#2d4536', quay: '#3a3c3d', rail: '#8d7a5d', walls: '#b49969', you: '#ff6a5e' };
/** Pixels to a metre on the sheet. */
const K = 3;

export class TownMap {
  private readonly sheet = document.createElement('canvas');
  private readonly x0: number;
  private readonly y0: number;

  constructor(private readonly plan: CityPlan) {
    const xs = plan.view.map(p => p.x), ys = plan.view.map(p => p.y), pad = 45;
    this.x0 = Math.min(...xs) - pad;
    this.y0 = Math.min(...ys) - pad;
    this.sheet.width = Math.round((Math.max(...xs) + pad - this.x0) * K);
    this.sheet.height = Math.round((Math.max(...ys) + pad - this.y0) * K);
    const g = this.sheet.getContext('2d')!;
    g.fillStyle = COLORS.out;
    g.fillRect(0, 0, this.sheet.width, this.sheet.height);
    g.setTransform(K, 0, 0, K, -this.x0 * K, -this.y0 * K);
    const fill = (polys: Poly[], color: string) => {
      g.fillStyle = color;
      g.beginPath();
      for (const poly of polys) {
        poly.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
      }
      g.fill();
    };
    fill(plan.land, COLORS.block);
    fill(plan.roadArea, COLORS.road);
    for (const b of plan.blocks) fill([b.poly], b.kind === 'park' ? COLORS.park : b.kind === 'quay' ? COLORS.quay : COLORS.block);
    if (plan.river) fill(plan.river.water, COLORS.sea);
    fill(plan.sea, COLORS.sea);
    if (plan.rail) {
      g.strokeStyle = COLORS.rail;
      g.lineWidth = 1.2;
      g.setLineDash([2, 1.4]);
      g.beginPath();
      plan.rail.line.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.stroke();
      g.setLineDash([]);
    }
    g.fillStyle = COLORS.walls;
    for (const l of plan.landmarks) {
      g.beginPath();
      g.arc(l.at.x, l.at.y, 2.6, 0, Math.PI * 2);
      g.fill();
    }
    // Past where you can walk.
    g.fillStyle = '#0b141bb0';
    g.beginPath();
    g.rect(this.x0, this.y0, this.sheet.width / K, this.sheet.height / K);
    plan.view.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    g.closePath();
    g.fill('evenodd');
  }

  /** The whole sheet, with you on it. */
  draw(c: HTMLCanvasElement, at: Pt, yaw: number) {
    c.width = this.sheet.width;
    c.height = this.sheet.height;
    const g = c.getContext('2d')!;
    g.drawImage(this.sheet, 0, 0);
    this.you(g, (at.x - this.x0) * K, (at.y - this.y0) * K, yaw, 13);
  }

  /** Where on the map a click on that sheet is, if you can walk there. */
  pick(c: HTMLCanvasElement, e: MouseEvent): Pt | null {
    const r = c.getBoundingClientRect();
    const p = { x: this.x0 + ((e.clientX - r.left) / r.width) * (this.sheet.width / K), y: this.y0 + ((e.clientY - r.top) / r.height) * (this.sheet.height / K) };
    return inPoly(p, this.plan.view) ? p : null;
  }

  /** The streets round you, north at the top. */
  mini(c: HTMLCanvasElement, at: Pt, yaw: number) {
    const size = Math.round(c.clientWidth * Math.min(2, devicePixelRatio)), across = 84;
    if (!size) return;
    if (c.width !== size) c.width = c.height = size;
    const g = c.getContext('2d')!, w = across * K;
    g.fillStyle = COLORS.out;
    g.fillRect(0, 0, size, size);
    g.drawImage(this.sheet, (at.x - this.x0) * K - w / 2, (at.y - this.y0) * K - w / 2, w, w, 0, 0, size, size);
    this.you(g, size / 2, size / 2, yaw, size / 22);
  }

  private you(g: CanvasRenderingContext2D, x: number, y: number, yaw: number, r: number) {
    g.save();
    g.translate(x, y);
    g.rotate(-yaw);
    g.beginPath();
    g.moveTo(0, -r * 1.4);
    g.lineTo(r, r);
    g.lineTo(0, r * 0.5);
    g.lineTo(-r, r);
    g.closePath();
    g.fillStyle = COLORS.you;
    g.strokeStyle = '#fff';
    g.lineWidth = r / 5;
    g.fill();
    g.stroke();
    g.restore();
  }
}
