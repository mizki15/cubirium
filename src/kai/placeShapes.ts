/**
 * 地形の形を置く・選ぶ・動かす・回す・片付ける（棚の「地形」）。
 * 池・丘・小川は地面を変えるので、建物の足元にかかる所には置けない（建物が沈んだり浮いたりしないように）
 */
import type { BuildingDesign } from '../build/geoParse';
import { FRAME } from '../world/plots';
import type { WorldData } from '../world/terrain';
import { moveShape, removeShape, type GardenState } from './state';
import { changesGround, footprint, type PlacedShape } from './terrain/shapes';
import { footprintOf } from './buildings';
import type { Placeable, ToolHandler } from './ui/interact';

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

/** 形の中心が島の上（空でない列）にあれば置ける */
const onLand = (w: WorldData, x: number, z: number) => w.heights[x + z * FRAME] > 0;

type DesignOf = (id: string) => BuildingDesign | undefined;

/** 建物の足元の列（except の建物は除く） */
function buildingCols(g: GardenState, design: DesignOf, except: ReadonlySet<string> = new Set()): Set<number> {
  const out = new Set<number>();
  for (const b of g.buildings) {
    const d = design(b.designId);
    if (d && !except.has(b.id)) for (const c of footprintOf(d, b.x, b.z, b.rot)) out.add(c);
  }
  return out;
}

/** 置けるか：中心が島の上で、地面を変える形なら建物の足元（blocked）にかからない */
export function canPlaceShape(s: PlacedShape, w: WorldData, blocked: ReadonlySet<number>): boolean {
  if (!onLand(w, s.x, s.z)) return false;
  return !changesGround(s.kind) || !footprint(s).some((c) => blocked.has(c));
}

/**
 * 形を動かす（上の物も一緒に）。動かした先で、形がほかの建物にかかる・上の建物が島の外や
 * ほかの建物に重なるなら null
 */
export function moveShapeChecked(g: GardenState, id: string, x: number, z: number, w: WorldData, design: DesignOf): GardenState | null {
  const s = g.shapes.find((t) => t.id === id);
  if (!s) return null;
  const next = moveShape(g, id, x, z);
  const moved = new Set(next.buildings.filter((b, i) => b !== g.buildings[i]).map((b) => b.id));
  const others = buildingCols(g, design, moved);
  if (!canPlaceShape(next.shapes.find((t) => t.id === id)!, w, others)) return null;
  for (const b of next.buildings) {
    if (!moved.has(b.id)) continue;
    const d = design(b.designId);
    if (d && footprintOf(d, b.x, b.z, b.rot).some((c) => w.heights[c] <= 0 || others.has(c))) return null;
  }
  return next;
}

export function shapeTool(design: DesignOf): ToolHandler {
  const make = (tool: Parameters<ToolHandler['place']>[0], x: number, z: number, rot: number): PlacedShape | null =>
    (tool.kind === 'shape' ? { id: newId('shape'), kind: tool.shape, size: tool.size, x, z, rot } : null);
  return {
    preview(tool, x, z, rot, g, w) {
      const s = make(tool, x, z, rot);
      return s ? { cols: footprint(s), ok: canPlaceShape(s, w, buildingCols(g, design)) } : { cols: [], ok: false };
    },
    place(tool, x, z, rot, g, w) {
      const s = make(tool, x, z, rot);
      if (!s || !canPlaceShape(s, w, buildingCols(g, design))) return null;
      // 新しく置いた森・花畑には、前に伐採した所にもまた生える
      const fp = new Set(footprint(s));
      return { ...g, shapes: [...g.shapes, s], cleared: g.cleared.some((c) => fp.has(c)) ? g.cleared.filter((c) => !fp.has(c)) : g.cleared };
    },
  };
}

export function shapePlaceable(design: DesignOf): Placeable {
  return {
    kind: 'shape',
    hit(g, col) {
      for (let i = g.shapes.length - 1; i >= 0; i--) if (footprint(g.shapes[i]).includes(col)) return g.shapes[i].id;
      return null;
    },
    cols: (g, id) => { const s = g.shapes.find((t) => t.id === id); return s ? footprint(s) : []; },
    center: (g, id) => { const s = g.shapes.find((t) => t.id === id); return s ? { x: s.x + 0.5, z: s.z + 0.5 } : null; },
    move: (g, id, x, z, w) => moveShapeChecked(g, id, x, z, w, design),
    rotate(g, id, w) {
      const next = { ...g, shapes: g.shapes.map((s) => (s.id === id ? { ...s, rot: (s.rot + 1) % 4 } : s)) };
      const s = next.shapes.find((t) => t.id === id);
      const blocked = buildingCols(g, design, new Set(g.buildings.filter((b) => s && footprint(s).includes(Math.floor(b.x) + Math.floor(b.z) * FRAME)).map((b) => b.id)));
      return s && canPlaceShape(s, w, blocked) ? next : null;
    },
    remove: (g, id) => removeShape(g, id),
  };
}
