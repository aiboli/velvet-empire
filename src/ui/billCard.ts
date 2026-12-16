import * as THREE from 'three';
import { BILLS, type BillId, type BillShape } from '../config/bills';
import { t } from '../i18n';
import type { PostedBill } from '../render/noir/parts';
import { billSize, drawBill } from '../render/noir/billArt';
import type { World } from '../render/world';
import { esc } from './html';

/** How much larger than its atlas cell a bill is drawn, in CSS pixels. */
const SCALE: Record<BillShape, number> = { poster: 1.25, notice: 1.25, note: 1.25, strip: 1.15, label: 1.9 };
/** Room left for the taskbar, and at the other edges. */
const FOOT = 56, EDGE = 12;

/**
 * A poster or notice in the street, close up: the same printed sheet, large enough to read, with
 * what it says in the player's language. Shown while the pointer is on it, or after a tap on a
 * phone (until the next touch).
 */
export class BillCard {
  private readonly el = document.createElement('div');
  private readonly v = new THREE.Vector3();
  private readonly sheets = new Map<BillId, HTMLCanvasElement>();
  private shown: PostedBill | null = null;
  private size = { w: 0, h: 0, viewport: 0 };

  constructor(layer: HTMLElement, private readonly world: World) {
    this.el.className = 'bill-card';
    layer.append(this.el);
  }

  /** A new language: write it again. */
  relabel() {
    this.shown = null;
  }

  update() {
    const w = this.world, bill = w.paused ? null : w.hoverBill;
    this.el.classList.toggle('on', !!bill);
    if (!bill) return;
    const W = window.innerWidth, H = window.innerHeight;
    if (bill !== this.shown) {
      const { title, text } = BILLS[bill.id];
      this.el.innerHTML = `<div><b>${esc(t(title))}</b><p>${esc(t(text))}</p></div>`;
      this.el.prepend(this.sheet(bill.id));
      // What's wider than it's tall goes over its text, not beside it.
      const [pw, ph] = billSize(bill.id);
      this.el.classList.toggle('wide', pw > ph);
      this.shown = bill;
      this.size.viewport = 0;
    }
    if (this.size.viewport !== W) this.size = { w: this.el.offsetWidth, h: this.el.offsetHeight, viewport: W };
    // Beside the bill, on whichever side has room; under or over it on a narrow screen.
    this.v.copy(bill.at).project(w.camera);
    const x = (this.v.x * 0.5 + 0.5) * W, y = (-this.v.y * 0.5 + 0.5) * H;
    const px = H / 2 / (Math.tan((w.camera.fov * Math.PI) / 360) * w.camera.position.distanceTo(bill.at));
    const gap = (bill.h / 2) * px + 14, beside = (Math.max(bill.w, bill.h) / 2) * px + 14, { w: cw, h: ch } = this.size;
    let left = x + beside, top = y - ch / 2;
    if (left + cw > W - EDGE) left = x - beside - cw;
    if (left < EDGE) {
      left = x - cw / 2;
      top = y - gap - ch < EDGE ? y + gap : y - gap - ch;
    }
    left = Math.max(EDGE, Math.min(W - EDGE - cw, left));
    top = Math.max(EDGE, Math.min(H - FOOT - ch, top));
    this.el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  }

  private sheet(id: BillId): HTMLCanvasElement {
    let c = this.sheets.get(id);
    if (!c) {
      const [w, h] = billSize(id), size = SCALE[BILLS[id].shape], k = size * Math.min(3, window.devicePixelRatio || 1);
      c = document.createElement('canvas');
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      c.style.width = `${w * size}px`;
      const g = c.getContext('2d')!;
      g.scale(k, k);
      drawBill(g, id, true);
      this.sheets.set(id, c);
    }
    return c;
  }
}
