/**
 * Story map layout: one horizontal swim lane per storyline, columns by cause → effect.
 *
 * A node's column is the length of the longest chain of triggers leading to it, so everything
 * that has to happen first is to its left (a node with no dependencies can happen from the start
 * and sits in column 0). "offers" edges don't count: they don't trigger anything. Cycles (a beat
 * that raises the variable it waits for) are broken where a depth-first walk meets them. Within a
 * lane, nodes in a column are ordered by where their neighbours are, to cut down on crossings;
 * chapters and endings always take the top row, so the main story reads as one line along the top.
 */
import type { Lane, StoryEdge, StoryNode } from './model';

export const NODE_W = 232;
export const NODE_H = 72;
export const COL_W = 300;
export const ROW_H = 90;
export const LANE_GAP = 26;
export const LEFT = 170;
export const TOP = 24;

export interface LaneBand {
  id: Lane;
  top: number;
  height: number;
}

export interface Layout {
  pos: Map<string, { x: number; y: number }>;
  col: Map<string, number>;
  lanes: LaneBand[];
  width: number;
  height: number;
}

export function layout(nodes: StoryNode[], edges: StoryEdge[], laneOrder: Lane[]): Layout {
  const ids = new Set(nodes.map((n) => n.id));
  const live = edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  const out = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const e of live) if (e.kind !== 'offers') out.get(e.from)!.push(e.to);

  // Break cycles: drop edges that point back into the current depth-first path.
  const state = new Map<string, 1 | 2>();
  const back = new Set<string>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const t of out.get(id)!) {
      if (state.get(t) === 1) back.add(`${id}>${t}`);
      else if (!state.has(t)) visit(t);
    }
    state.set(id, 2);
  };
  for (const n of nodes) if (!state.has(n.id)) visit(n.id);

  // Longest path from the sources.
  const indeg = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  const fwd = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const [from, tos] of out) {
    for (const to of tos) {
      if (back.has(`${from}>${to}`)) continue;
      fwd.get(from)!.push(to);
      indeg.set(to, indeg.get(to)! + 1);
    }
  }
  const col = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  const queue = nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id);
  while (queue.length) {
    const id = queue.shift()!;
    for (const t of fwd.get(id)!) {
      col.set(t, Math.max(col.get(t)!, col.get(id)! + 1));
      indeg.set(t, indeg.get(t)! - 1);
      if (indeg.get(t) === 0) queue.push(t);
    }
  }

  // Buckets: lane → column → nodes, in config order to start with.
  const bucket = new Map<Lane, Map<number, string[]>>(laneOrder.map((l) => [l, new Map()]));
  for (const n of nodes) {
    const lane = bucket.get(n.lane);
    if (!lane) continue;
    const c = col.get(n.id)!;
    if (!lane.has(c)) lane.set(c, []);
    lane.get(c)!.push(n.id);
  }

  const nb = new Map<string, string[]>(nodes.map((n) => [n.id, []]));
  for (const e of live) {
    nb.get(e.from)!.push(e.to);
    nb.get(e.to)!.push(e.from);
  }

  const spine = new Set(nodes.filter((n) => n.kind === 'chapter' || n.kind === 'ending').map((n) => n.id));
  const pos = new Map<string, { x: number; y: number }>();
  const lanes: LaneBand[] = [];
  const place = () => {
    lanes.length = 0;
    let top = TOP;
    for (const l of laneOrder) {
      const cols = bucket.get(l)!;
      const rows = Math.max(0, ...[...cols.values()].map((list) => list.length));
      if (!rows) continue;
      const height = rows * ROW_H + 24;
      for (const [c, list] of cols) list.forEach((id, i) => pos.set(id, { x: LEFT + c * COL_W, y: top + 18 + i * ROW_H }));
      lanes.push({ id: l, top, height });
      top += height + LANE_GAP;
    }
  };
  place();

  // A few sweeps: order each lane's column by the average height of its neighbours.
  for (let sweep = 0; sweep < 6; sweep++) {
    for (const cols of bucket.values()) {
      for (const list of cols.values()) {
        const key = new Map(
          list.map((id, i) => {
            const ys = nb.get(id)!.map((o) => pos.get(o)?.y).filter((y): y is number => y !== undefined);
            return [id, ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : pos.get(id)!.y + i * 0.001];
          }),
        );
        list.sort((a, b) => Number(spine.has(b)) - Number(spine.has(a)) || key.get(a)! - key.get(b)!);
      }
    }
    place();
  }

  const maxCol = Math.max(0, ...col.values());
  const last = lanes[lanes.length - 1];
  return { pos, col, lanes, width: LEFT + (maxCol + 1) * COL_W + 40, height: last ? last.top + last.height + TOP : 200 };
}
