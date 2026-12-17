import * as THREE from 'three';

/**
 * Everything in the streets that can be stood on or walked into: the triangles of the city's own
 * meshes, sorted into a grid over the map. The city is a few huge merged meshes, so asking three.js
 * to look through them every step would take far too long; a step only ever looks at the cells the
 * walker's shoulders are in.
 */

/** Metres to a side. */
const CELL = 1;
const EPS = 1e-5;

/** Some meshes, and the height (m) up to which they matter. */
export interface Source {
  mesh: THREE.Mesh;
  top: number;
}

export interface Box {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export class Solid {
  /** Nine numbers a triangle. */
  private tri = new Float32Array(9 * 65536);
  private count = 0;
  private readonly W: number;
  private readonly H: number;
  /** The triangles in cell c are list[start[c]] … list[start[c + 1] − 1]. */
  private readonly start: Uint32Array;
  private readonly list: Uint32Array;
  /** A triangle cut down to a band of heights: x, z pairs. */
  private readonly cut = new Float64Array(16);

  constructor(sources: readonly Source[], private readonly box: Box) {
    this.W = Math.ceil((box.x1 - box.x0) / CELL);
    this.H = Math.ceil((box.z1 - box.z0) / CELL);
    for (const { mesh, top } of sources) this.gather(mesh, top);
    this.tri = this.tri.slice(0, this.count * 9);
    const start = this.start = new Uint32Array(this.W * this.H + 1);
    for (let t = 0; t < this.count; t++) this.cells(t, c => start[c + 1]++);
    for (let c = 0; c < this.W * this.H; c++) start[c + 1] += start[c];
    const next = start.slice(), list = this.list = new Uint32Array(start[this.W * this.H]);
    for (let t = 0; t < this.count; t++) this.cells(t, c => (list[next[c]++] = t));
  }

  get size() {
    return this.count;
  }

  // ------------------------------------------------------------------ building the grid

  private gather(mesh: THREE.Mesh, top: number) {
    const pos = mesh.geometry.getAttribute('position'), index = mesh.geometry.index, n = index ? index.count : pos.count;
    mesh.updateWorldMatrix(true, false);
    const m = new THREE.Matrix4(), at = new THREE.Matrix4(), { x0, z0, x1, z1 } = this.box;
    for (let k = 0, copies = mesh instanceof THREE.InstancedMesh ? mesh.count : 1; k < copies; k++) {
      m.copy(mesh.matrixWorld);
      if (mesh instanceof THREE.InstancedMesh) {
        mesh.getMatrixAt(k, at);
        m.multiply(at);
      }
      const e = m.elements;
      for (let i = 0; i + 2 < n; i += 3) {
        if ((this.count + 1) * 9 > this.tri.length) {
          const more = new Float32Array(this.tri.length * 2);
          more.set(this.tri);
          this.tri = more;
        }
        const o = this.count * 9;
        let low = Infinity, left = Infinity, right = -Infinity, back = Infinity, front = -Infinity;
        for (let j = 0; j < 3; j++) {
          const v = index ? index.getX(i + j) : i + j, a = pos.getX(v), b = pos.getY(v), c = pos.getZ(v);
          const x = e[0] * a + e[4] * b + e[8] * c + e[12], y = e[1] * a + e[5] * b + e[9] * c + e[13], z = e[2] * a + e[6] * b + e[10] * c + e[14];
          this.tri[o + j * 3] = x;
          this.tri[o + j * 3 + 1] = y;
          this.tri[o + j * 3 + 2] = z;
          low = Math.min(low, y);
          left = Math.min(left, x);
          right = Math.max(right, x);
          back = Math.min(back, z);
          front = Math.max(front, z);
        }
        if (low < top && right > x0 && left < x1 && front > z0 && back < z1) this.count++;
      }
    }
  }

  /** The cells a triangle lies over, row by row. */
  private cells(t: number, visit: (cell: number) => void) {
    const { tri, box, W, H } = this, o = t * 9;
    const x = [tri[o], tri[o + 3], tri[o + 6]], z = [tri[o + 2], tri[o + 5], tri[o + 8]];
    const row = (v: number) => Math.max(0, Math.min(H - 1, Math.floor((v - box.z0) / CELL)));
    const column = (v: number) => Math.max(0, Math.min(W - 1, Math.floor((v - box.x0) / CELL)));
    const j0 = row(Math.min(...z) - EPS), j1 = row(Math.max(...z) + EPS);
    for (let j = j0; j <= j1; j++) {
      let lo = Infinity, hi = -Infinity;
      if (j0 === j1) [lo, hi] = [Math.min(...x), Math.max(...x)];
      else {
        const a = box.z0 + j * CELL - EPS, b = a + CELL + 2 * EPS;
        for (let k = 0; k < 3; k++) {
          const l = (k + 1) % 3, d = z[l] - z[k];
          // The stretch of this side inside the row.
          let s = 0, e = 1;
          if (Math.abs(d) < 1e-9) {
            if (z[k] < a || z[k] > b) continue;
          } else {
            const p = (a - z[k]) / d, q = (b - z[k]) / d;
            s = Math.max(0, Math.min(p, q));
            e = Math.min(1, Math.max(p, q));
            if (s > e) continue;
          }
          const p = x[k] + (x[l] - x[k]) * s, q = x[k] + (x[l] - x[k]) * e;
          lo = Math.min(lo, p, q);
          hi = Math.max(hi, p, q);
        }
        if (lo > hi) continue;
      }
      for (let i = column(lo - EPS), end = column(hi + EPS); i <= end; i++) visit(j * W + i);
    }
  }

  // ------------------------------------------------------------------ asking it things

  /** The highest thing to stand on at a point that isn't above `top`, or −Infinity. */
  floor(x: number, z: number, top: number): number {
    const i = Math.floor((x - this.box.x0) / CELL), j = Math.floor((z - this.box.z0) / CELL), { tri } = this;
    let best = -Infinity;
    if (i < 0 || j < 0 || i >= this.W || j >= this.H) return best;
    const c = j * this.W + i;
    for (let n = this.start[c]; n < this.start[c + 1]; n++) {
      const o = this.list[n] * 9, ax = tri[o], az = tri[o + 2];
      const ux = tri[o + 3] - ax, uz = tri[o + 5] - az, vx = tri[o + 6] - ax, vz = tri[o + 8] - az, area = ux * vz - uz * vx;
      // On edge, like a wall.
      if (Math.abs(area) < 1e-7) continue;
      const px = x - ax, pz = z - az, u = (px * vz - pz * vx) / area, v = (ux * pz - uz * px) / area;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const y = tri[o + 1] + u * (tri[o + 4] - tri[o + 1]) + v * (tri[o + 7] - tri[o + 1]);
      if (y <= top && y > best) best = y;
    }
    return best;
  }

  /**
   * Moves a point out until nothing between heights y0 and y1 is closer than `r` to it. Returns
   * whether it found room.
   */
  clear(p: { x: number; z: number }, r: number, y0: number, y1: number): boolean {
    // The nearest thing first: pushed clear of one wall, the next is often no longer in the way.
    for (let pass = 0; pass < 8; pass++) {
      let near = r - 1e-4, nx = 0, nz = 0;
      this.around(p.x, p.z, r, o => {
        const n = this.slice(o, y0, y1);
        if (!n) return;
        const c = this.cut;
        let d = Infinity, qx = 0, qz = 0, side = 0, inside = n > 2;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n, ax = c[2 * i], az = c[2 * i + 1], ux = c[2 * j] - ax, uz = c[2 * j + 1] - az, l = ux * ux + uz * uz;
          const t = l > 0 ? Math.max(0, Math.min(1, ((p.x - ax) * ux + (p.z - az) * uz) / l)) : 0;
          const x = ax + ux * t, z = az + uz * t, e = Math.hypot(p.x - x, p.z - z);
          if (e < d) [d, qx, qz] = [e, x, z];
          const turn = ux * (p.z - az) - uz * (p.x - ax);
          if (Math.abs(turn) < 1e-9 || (side && Math.sign(turn) !== side)) inside = false;
          side ||= Math.sign(turn);
        }
        // Standing in the middle of it: out over the nearest side.
        const depth = inside ? -d : d;
        if (depth >= near) return;
        near = depth;
        let ox = (p.x - qx) * (inside ? -1 : 1), oz = (p.z - qz) * (inside ? -1 : 1), l = Math.hypot(ox, oz);
        if (l < 1e-6) {
          // Right on it: the way it faces.
          const t = this.tri, ux = t[o + 3] - t[o], uy = t[o + 4] - t[o + 1], uz = t[o + 5] - t[o + 2], vx = t[o + 6] - t[o], vy = t[o + 7] - t[o + 1], vz = t[o + 8] - t[o + 2];
          [ox, oz] = [uy * vz - uz * vy, ux * vy - uy * vx];
          l = Math.hypot(ox, oz) || 1;
        }
        [nx, nz] = [ox / l, oz / l];
      });
      if (!nx && !nz) return true;
      p.x += nx * (r - near);
      p.z += nz * (r - near);
    }
    return false;
  }

  /** How far a ray gets before it hits something, or `far`. */
  ray(o: THREE.Vector3, d: THREE.Vector3, far: number): number {
    const step = CELL * 0.5, flat = Math.hypot(d.x, d.z);
    let hit = far, last = -1;
    for (let s = 0, n = Math.ceil((far * flat) / step) + 1; s <= n; s++) {
      const at = flat > 1e-6 ? (s * step) / flat : 0;
      if (at - step / Math.max(flat, 1e-6) > hit) break;
      const i = Math.floor((o.x + d.x * at - this.box.x0) / CELL), j = Math.floor((o.z + d.z * at - this.box.z0) / CELL), c = j * this.W + i;
      if (c === last || i < 0 || j < 0 || i >= this.W || j >= this.H) continue;
      last = c;
      // The cells beside it too: the steps can jump a corner.
      this.around(o.x + d.x * at, o.z + d.z * at, step / 2, t => (hit = Math.min(hit, this.meet(t, o, d, hit))));
    }
    return hit;
  }

  private around(x: number, z: number, r: number, visit: (o: number) => void) {
    const { box, W, H, start, list } = this;
    const i0 = Math.max(0, Math.floor((x - r - box.x0) / CELL)), i1 = Math.min(W - 1, Math.floor((x + r - box.x0) / CELL));
    const j0 = Math.max(0, Math.floor((z - r - box.z0) / CELL)), j1 = Math.min(H - 1, Math.floor((z + r - box.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (let n = start[j * W + i], e = start[j * W + i + 1]; n < e; n++) visit(list[n] * 9);
  }

  /** Cuts a triangle to the heights y0..y1 and leaves its outline, seen from above, in `cut`. */
  private slice(o: number, y0: number, y1: number): number {
    const { tri, cut } = this, ya = tri[o + 1], yb = tri[o + 4], yc = tri[o + 7];
    if ((ya <= y0 && yb <= y0 && yc <= y0) || (ya >= y1 && yb >= y1 && yc >= y1)) return 0;
    let n = 0;
    for (let k = 0; k < 3; k++) {
      const a = o + k * 3, b = o + ((k + 1) % 3) * 3, d = tri[b + 1] - tri[a + 1];
      let s = 0, e = 1;
      if (Math.abs(d) < 1e-9) {
        if (tri[a + 1] < y0 || tri[a + 1] > y1) continue;
      } else {
        const p = (y0 - tri[a + 1]) / d, q = (y1 - tri[a + 1]) / d;
        s = Math.max(0, Math.min(p, q));
        e = Math.min(1, Math.max(p, q));
        if (s > e) continue;
      }
      for (const t of [s, e]) {
        const x = tri[a] + (tri[b] - tri[a]) * t, z = tri[a + 2] + (tri[b + 2] - tri[a + 2]) * t;
        if (n && Math.abs(cut[2 * n - 2] - x) + Math.abs(cut[2 * n - 1] - z) < 1e-6) continue;
        cut[2 * n] = x;
        cut[2 * n + 1] = z;
        n++;
      }
    }
    return n;
  }

  private meet(t: number, o: THREE.Vector3, d: THREE.Vector3, far: number): number {
    const { tri } = this, ax = tri[t], ay = tri[t + 1], az = tri[t + 2];
    const ux = tri[t + 3] - ax, uy = tri[t + 4] - ay, uz = tri[t + 5] - az, vx = tri[t + 6] - ax, vy = tri[t + 7] - ay, vz = tri[t + 8] - az;
    const px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx, det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-9) return far;
    const sx = o.x - ax, sy = o.y - ay, sz = o.z - az, u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return far;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (d.x * qx + d.y * qy + d.z * qz) / det;
    if (v < 0 || u + v > 1) return far;
    const s = (vx * qx + vy * qy + vz * qz) / det;
    return s > 1e-3 ? s : far;
  }
}
