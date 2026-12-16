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
  landmarkId?: string;
}

function landmarkNote(id: string) {
  switch (id) {
    case 'precinct': return t('Patrol cars set out from here.');
    case 'herald': return t('The presses run late for the morning edition.');
    case 'quay': return t('Dock crews unload freighters around the clock.');
    case 'station': return t('Every line ends here. The last train out leaves at 11:52.');
    case 'cityhall': return t('Permits, licenses and favors. Use the side door after five.');
    case 'hotel': return t('The best beds in Rustport. The doormen forget every face.');
    case 'blueanchor': return t('An old ferry that never sails. Good coffee, all night.');
    default: return '';
  }
}

const smooth = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export class StreetLabels {
  private items: Floating[] = [];
  private v = new THREE.Vector3();
  private cityId = '';
  private hoverBox?: { el: HTMLElement; viewport: number; halfWidth: number; halfHeight: number };

  constructor(
    private layer: HTMLElement,
    private world: World,
    private hoverOnly = false,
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
    this.hoverBox = undefined;
    const add = (kind: Floating['kind'], html: string, at: Pt[], y: number, landmarkId?: string) => {
      if (this.hoverOnly && !landmarkId) return;
      const el = document.createElement('div');
      el.className = `sl sl-${kind}`;
      el.innerHTML = html;
      el.style.opacity = '0';
      this.layer.prepend(el);
      this.items.push({ el, kind, at, y, shown: 0, landmarkId });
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
    for (const l of plan.landmarks) {
      const name = esc(t(l.name));
      const note = plan.id === 'rustport' ? landmarkNote(l.id) : '';
      const html = note ? `<b>${name}</b><span>${esc(note)}</span>` : name;
      add('landmark', html, [l.at], 9, note ? l.id : undefined);
    }
  }

  update() {
    const w = this.world;
    const target = w.controls.target;
    const camDist = w.camera.position.distanceTo(target);
    const here = { x: target.x, y: target.z };
    const W = window.innerWidth;
    const H = window.innerHeight;
    const hovered = w.paused ? null : w.hoverLandmark;
    for (const it of this.items) {
      let want = 0;
      let at = it.at[0];
      const model = it.landmarkId ? w.view?.landmarks.find(m => m.landmark.id === it.landmarkId) : undefined;
      const active = !!model && model.landmark.id === hovered?.landmark.id;
      if (it.landmarkId) it.el.classList.toggle('sel', active);
      if (active) want = 1;
      else if (this.hoverOnly || (it.landmarkId && w.paused)) want = 0;
      else if (it.kind === 'district') want = smooth(100, 150, camDist) * (1 - smooth(150, 210, dist(at, here)));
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
      it.shown += (want - it.shown) * (it.landmarkId ? 0.35 : 0.12);
      if (it.shown < 0.02) {
        if (it.el.style.display !== 'none') it.el.style.display = 'none';
        continue;
      }
      if (model) at = model.landmark.at;
      this.v.set(at.x, model?.labelY ?? it.y, at.y).project(w.camera);
      // A tower can fill the view with its roof above or behind the camera.
      if (active && this.v.z > 1) this.v.set(at.x, 0, at.y).project(w.camera);
      if (this.v.z > 1 || (!active && (Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1))) {
        it.el.style.display = 'none';
        continue;
      }
      it.el.style.display = '';
      it.el.style.opacity = it.shown.toFixed(3);
      let x = (this.v.x * 0.5 + 0.5) * W;
      let y = (-this.v.y * 0.5 + 0.5) * H;
      if (active) {
        // Measure only when the note or its available wrapping width changes.
        if (this.hoverBox?.el !== it.el || this.hoverBox.viewport !== W) {
          this.hoverBox = { el: it.el, viewport: W, halfWidth: it.el.offsetWidth / 2, halfHeight: it.el.offsetHeight / 2 };
        }
        const { halfWidth, halfHeight } = this.hoverBox;
        x = Math.max(12 + halfWidth, Math.min(W - 12 - halfWidth, x));
        y = Math.max(12 + halfHeight, Math.min(H - 56 - halfHeight, y - halfHeight - 8));
      }
      it.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    }
  }
}
