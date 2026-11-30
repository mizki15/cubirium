/**
 * 木と花のブラシ（設計書 5.4）：ブラシの範囲に、ばらけた間隔で置く。
 * 植物を選ぶ・動かす・回す・片付けるもここ
 */
import { GRASS } from '../world/blocks';
import { FRAME, START_PLOT, plotRect } from '../world/plots';
import type { WorldData } from '../world/terrain';
import type { GardenState, PlacedPlant, PlantKind } from './state';
import type { Placeable, ToolHandler } from './ui/interact';
import { newId } from './placeShapes';

export const BRUSH_RADIUS = 3;
const colOf = (x: number, z: number) => Math.floor(x) + Math.floor(z) * FRAME;
const R = plotRect(START_PLOT);
const inGarden = (x: number, z: number) => x >= R.x0 && x < R.x1 && z >= R.z0 && z < R.z1;

/** 植物を置ける列か（草の上で歩けて、物が無い） */
function free(w: WorldData, c: number, taken: ReadonlySet<number>) {
  const h = w.heights[c];
  return h >= w.waterLevel && w.walkable[c] === 1 && w.voxels[c + (h - 1) * FRAME * FRAME] === GRASS && !taken.has(c);
}

/** ブラシの範囲の列 */
export function brushCols(cx: number, cz: number, radius = BRUSH_RADIUS): number[] {
  const out: number[] = [];
  for (let z = cz - radius; z <= cz + radius; z++) for (let x = cx - radius; x <= cx + radius; x++) {
    if (inGarden(x, z) && Math.hypot(x - cx, z - cz) <= radius) out.push(x + z * FRAME);
  }
  return out;
}

export function scatter(center: { x: number; z: number }, radius: number, kind: PlantKind, w: WorldData, taken: ReadonlySet<number>, rand: () => number): PlacedPlant[] {
  const out: PlacedPlant[] = [];
  const used = new Set<number>();
  const tree = kind !== 'flower';
  for (const c of brushCols(center.x, center.z, radius)) {
    const r = rand();
    if (!free(w, c, taken) || used.has(c)) continue;
    // 木は 3 列に 1 本くらい、となり合わない。花は 2 列に 1 つくらい
    if (tree && (r > 0.35 || [1, -1, FRAME, -FRAME].some((d) => used.has(c + d) || taken.has(c + d)))) continue;
    if (!tree && r > 0.5) continue;
    used.add(c);
    const x = c % FRAME, z = Math.floor(c / FRAME);
    const jx = tree ? 0.5 : 0.2 + rand() * 0.6, jz = tree ? 0.5 : 0.2 + rand() * 0.6;
    out.push({ id: newId('plant'), kind, x: x + jx, z: z + jz, rot: tree ? Math.floor(rand() * 4) * (Math.PI / 2) : rand() * Math.PI * 2, scale: (tree ? 0.85 : 0.8) + rand() * 0.35 });
  }
  return out;
}

/** 物が置かれている列（植物・建物の足元・道） */
export function occupied(g: GardenState, buildingCols: (g: GardenState) => number[] = () => []): Set<number> {
  const s = new Set<number>();
  for (const p of g.plants) s.add(colOf(p.x, p.z));
  for (const p of g.paths) for (const c of p.cols) s.add(c);
  for (const c of buildingCols(g)) s.add(c);
  return s;
}

export function plantTool(buildingCols: (g: GardenState) => number[]): ToolHandler {
  return {
    drag: true,
    preview: (_t, x, z) => ({ cols: brushCols(x, z), ok: true }),
    place(tool, x, z, _rot, g, w) {
      if (tool.kind !== 'plant') return null;
      const add = scatter({ x, z }, BRUSH_RADIUS, tool.plant, w, occupied(g, buildingCols), Math.random);
      return add.length ? { ...g, plants: [...g.plants, ...add] } : null;
    },
  };
}

export function plantPlaceable(buildingCols: (g: GardenState) => number[]): Placeable {
  const find = (g: GardenState, id: string) => g.plants.find((p) => p.id === id);
  return {
    kind: 'plant',
    hit: (g, col) => g.plants.find((p) => colOf(p.x, p.z) === col)?.id ?? null,
    cols: (g, id) => { const p = find(g, id); return p ? [colOf(p.x, p.z)] : []; },
    center: (g, id) => { const p = find(g, id); return p ? { x: p.x, z: p.z } : null; },
    move(g, id, x, z, w) {
      const p = find(g, id);
      if (!p) return null;
      const taken = occupied({ ...g, plants: g.plants.filter((q) => q.id !== id) }, buildingCols);
      if (!free(w, x + z * FRAME, taken)) return null;
      return { ...g, plants: g.plants.map((q) => (q.id === id ? { ...q, x: x + (q.x % 1), z: z + (q.z % 1) } : q)) };
    },
    rotate: (g, id) => ({ ...g, plants: g.plants.map((q) => (q.id === id ? { ...q, rot: q.rot + Math.PI / 2 } : q)) }),
    remove: (g, id) => ({ ...g, plants: g.plants.filter((q) => q.id !== id) }),
  };
}
