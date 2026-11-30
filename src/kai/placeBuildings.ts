/**
 * 建物を置く・選ぶ・動かす・回す・片付ける（棚の「建物」）
 */
import type { WorldData } from '../world/terrain';
import type { GardenState, PlacedBuilding } from './state';
import type { ShelfStore } from './shelfStore';
import type { Placeable, ToolHandler } from './ui/interact';
import { canPlaceBuilding, footprintOf } from './buildings';
import { outlineCols } from './buildShape';
import { occupied } from './brush';
import { newId } from './placeShapes';

export function buildingColsOf(g: GardenState, shelf: ShelfStore, except?: string): number[] {
  const out: number[] = [];
  for (const b of g.buildings) {
    if (b.id === except) continue;
    const d = shelf.design(b.designId);
    if (d) out.push(...footprintOf(d, b.x, b.z, b.rot));
  }
  return out;
}

/** 置けるか：地面の条件と、歩ける列（木・岩・水でない）か、ほかの物と重ならないか */
function fits(shelf: ShelfStore, g: GardenState, w: WorldData, b: Omit<PlacedBuilding, 'id' | 'placedAt'>, except?: string) {
  const d = shelf.design(b.designId);
  if (!d) return { cols: [], ok: false };
  const cols = footprintOf(d, b.x, b.z, b.rot);
  const taken = occupied(g, (gg) => buildingColsOf(gg, shelf, except));
  // 動かす時は、その建物の上にある物（地面の飾り）とは重なってよい
  return { cols, ok: canPlaceBuilding(w, cols, taken) && cols.every((c) => w.walkable[c] === 1) };
}

export function buildingTool(shelf: ShelfStore): ToolHandler {
  return {
    preview(tool, x, z, rot, g, w) {
      if (tool.kind !== 'building') return { cols: [], ok: false };
      return fits(shelf, g, w, { designId: tool.designId, x, z, rot });
    },
    place(tool, x, z, rot, g, w) {
      if (tool.kind !== 'building' || !fits(shelf, g, w, { designId: tool.designId, x, z, rot }).ok) return null;
      return { ...g, buildings: [...g.buildings, { id: newId('bld'), designId: tool.designId, x, z, rot, placedAt: Date.now() }] };
    },
  };
}

export function buildingPlaceable(shelf: ShelfStore): Placeable {
  const find = (g: GardenState, id: string) => g.buildings.find((b) => b.id === id);
  const update = (g: GardenState, id: string, next: PlacedBuilding) => ({ ...g, buildings: g.buildings.map((b) => (b.id === id ? next : b)) });
  return {
    kind: 'building',
    hit(g, col) {
      // 選ぶ時は外形（屋根の張り出しも含む）で当てる
      for (const b of g.buildings) { const d = shelf.design(b.designId); if (d && outlineCols(d, b.x, b.z, b.rot).includes(col)) return b.id; }
      return null;
    },
    cols: (g, id) => { const b = find(g, id), d = b && shelf.design(b.designId); return b && d ? footprintOf(d, b.x, b.z, b.rot) : []; },
    center: (g, id) => { const b = find(g, id); return b ? { x: b.x + 0.5, z: b.z + 0.5 } : null; },
    move(g, id, x, z, w) {
      const b = find(g, id);
      if (!b || !fits(shelf, g, w, { ...b, x, z }, id).ok) return null;
      return update(g, id, { ...b, x, z });
    },
    rotate(g, id, w) {
      const b = find(g, id);
      if (!b) return null;
      const rot = (b.rot + 1) % 4;
      return fits(shelf, g, w, { ...b, rot }, id).ok ? update(g, id, { ...b, rot }) : null;
    },
    remove: (g, id) => ({ ...g, buildings: g.buildings.filter((b) => b.id !== id) }),
  };
}
