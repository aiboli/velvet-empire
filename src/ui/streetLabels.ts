import * as THREE from 'three';
import { t } from '../i18n';
import { dist, lineLength, pointAlong } from '../plan/geom';
import type { CityPlan, Pt } from '../plan/types';
import type { World } from '../render/world';
import { esc } from './html';

/**
 * Names floating over the 3D streets, fading with the zoom: district names when you're up high,
 * street signs and landmarks when you're down among the buildings.
 */

interface Floating {
  el: HTMLElement;
  kind: 'district' | 'street' | 'landmark';
  /** Candidate spots (a street has several; the one nearest the view is used). */
  at: Pt[];
  y: number;
  shown: number;
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export class StreetLabels {
  private items: Floating[] = [];
  private v = new THREE.Vector3();
  private cityId = '';

  constructor(
    private layer: HTMLElement,
    private world: World,
  ) {}

  setCity(plan: CityPlan) {
    if (plan.id === this.cityId) return;
    this.cityId = plan.id;
    this.rebuild(plan);
  }

  /** Rebuilds the labels (a new city, or a new language). */
  rebuild(plan: CityPlan) {
    for (const it of this.items) it.el.remove();
    this.items = [];
    const add = (kind: Floating['kind'], html: string, at: Pt[], y: number) => {
      const el = document.createElement('div');
      el.className = `sl sl-${kind}`;
      el.innerHTML = html;
      el.style.opacity = '0';
      this.layer.prepend(el);
      this.items.push({ el, kind, at, y, shown: 0 });
    };
    for (const d of plan.districts) add('district', esc(t(d.name)), [d.label.at], 2);
    const seen = new Set<string>();
    for (const r of plan.roads) {
      if (!r.name || seen.has(r.name)) continue;
      seen.add(r.name);
      const spots: Pt[] = [];
      for (const road of plan.roads.filter((x) => x.name === r.name)) {
        const L = lineLength(road.line);
        for (let s = Math.min(12, L / 2); s < L; s += 28) spots.push(pointAlong(road.line, s).p);
      }
      add('street', esc(r.name), spots, 0.6);
    }
    for (const l of plan.landmarks) add('landmark', esc(t(l.name)), [l.at], 9);
  }

  update() {
    const w = this.world;
    const target = w.controls.target;
    const camDist = w.camera.position.distanceTo(target);
    const here = { x: target.x, y: target.z };
    const W = window.innerWidth;
    const H = window.innerHeight;
    for (const it of this.items) {
      let want = 0;
      let at = it.at[0];
      if (it.kind === 'district') want = smooth(100, 150, camDist) * (1 - smooth(150, 210, dist(at, here)));
      else {
        let best = Infinity;
        for (const p of it.at) {
          const d = dist(p, here);
          if (d < best) {
            best = d;
            at = p;
          }
        }
        const near = it.kind === 'street' ? 1 - smooth(40, 70, best) : 1 - smooth(55, 85, best);
        want = (1 - smooth(it.kind === 'street' ? 62 : 85, it.kind === 'street' ? 92 : 125, camDist)) * near;
      }
      it.shown += (want - it.shown) * 0.12;
      if (it.shown < 0.02) {
        if (it.el.style.display !== 'none') it.el.style.display = 'none';
        continue;
      }
      this.v.set(at.x, it.y, at.y).project(w.camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) {
        it.el.style.display = 'none';
        continue;
      }
      it.el.style.display = '';
      it.el.style.opacity = it.shown.toFixed(3);
      it.el.style.transform = `translate(${((this.v.x * 0.5 + 0.5) * W).toFixed(1)}px, ${((-this.v.y * 0.5 + 0.5) * H).toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
}
