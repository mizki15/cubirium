/**
 * 建物を置く・選ぶ・動かす・回す・片付ける（棚の「建物」）。
 * 足元は置く時にならす（GroundPlan）。建物どうしは立体で比べ、同じ列の同じ高さでぶつかる時だけ置けない
 */
import type { WorldData } from '../world/terrain';
import type { BuildingDesign } from '../build/geoParse';
import type { GardenState, PlacedBuilding } from './state';
import type { ShelfStore } from './shelfStore';
import type { Placeable, ToolHandler } from './ui/interact';
import type { Flat } from './terrain/shapes';
import { MAX_STEP, buildingBase, footprintOf, planGround, type GroundPlan } from './buildings';
import { outlineCols } from './buildShape';
import { occupied } from './brush';
import { newId } from './placeShapes';
import { solidOf, solidsCollide, type Solid } from './solid';

export function buildingColsOf(g: GardenState, shelf: ShelfStore, except?: string): number[] {
  const out: number[] = [];
  for (const b of g.buildings) {
    if (b.id === except) continue;
    const d = shelf.design(b.designId);
    if (d) out.push(...footprintOf(d, b.x, b.z, b.rot));
  }
  return out;
}

/** 建物の足元をならす指示（地形の作り直しに渡す。水の列はそのまま） */
export function buildingFlats(g: GardenState, shelf: ShelfStore): Flat[] {
  const out: Flat[] = [];
  for (const b of g.buildings) {
    const d = shelf.design(b.designId);
    if (d && b.ground !== undefined) out.push({ cols: footprintOf(d, b.x, b.z, b.rot), h: b.ground, landOnly: true });
  }
  return out;
}

/** 立体の形を覚えておく（カーソルを動かすたびに作り直さない） */
const solids = new Map<string, Solid>();
export function solidCached(d: BuildingDesign, x: number, z: number, rot: number): Solid {
  const key = `${d.id}:${x}:${z}:${rot}`;
  let s = solids.get(key);
  if (!s) {
    if (solids.size > 300) solids.clear();
    s = solidOf(d, x, z, rot);
    solids.set(key, s);
  }
  return s;
}

/** 置けない理由の言葉 */
export function reasonText(p: Pick<GroundPlan, 'reason' | 'step'>): string {
  switch (p.reason) {
    case 'outside': return '島の外にはみ出します';
    case 'taken': return '植えた木・花・道と重なります';
    case 'water': return '足元の大半が水の上です（陸に足が着く所へ）';
    case 'steep': return `段差が大きすぎます（高さの差 ${p.step}。${MAX_STEP} までならならして置けます）`;
    default: return '';
  }
}

/** 置けるか（置けるならならす高さも。置けなければ理由も）：足元の地面・木と道・ほかの建物（立体） */
function fits(shelf: ShelfStore, g: GardenState, w: WorldData, b: Omit<PlacedBuilding, 'id' | 'placedAt'>, except?: string) {
  const d = shelf.design(b.designId);
  if (!d) return { cols: [], ok: false, ground: 0, reason: '棚に無い建物です' };
  const cols = footprintOf(d, b.x, b.z, b.rot);
  const no = (reason: string) => ({ cols, ok: false, ground: 0, reason });
  // 植えた木・道とは足元で比べる（建物どうしは下で立体に）
  const plan = planGround(w, cols, occupied(g));
  if (!plan.ok) return no(reasonText(plan));
  if (!plan.land.every((c) => w.walkable[c] === 1)) return no('木や岩があります（伐採するか、別の所へ）');
  const me = solidCached(d, b.x, b.z, b.rot);
  for (const o of g.buildings) {
    if (o.id === except) continue;
    const od = shelf.design(o.designId);
    if (od && solidsCollide(me, plan.ground, solidCached(od, o.x, o.z, o.rot), buildingBase(o, od, w.heights))) return no(`ほかの建物（${od.name}）とぶつかります`);
  }
  return { cols, ok: true, ground: plan.ground, reason: undefined as string | undefined };
}

export function buildingTool(shelf: ShelfStore): ToolHandler {
  return {
    preview(tool, x, z, rot, g, w) {
      if (tool.kind !== 'building') return { cols: [], ok: false };
      return fits(shelf, g, w, { designId: tool.designId, x, z, rot });
    },
    place(tool, x, z, rot, g, w) {
      if (tool.kind !== 'building') return null;
      const f = fits(shelf, g, w, { designId: tool.designId, x, z, rot });
      if (!f.ok) return null;
      return { ...g, buildings: [...g.buildings, { id: newId('bld'), designId: tool.designId, x, z, rot, placedAt: Date.now(), ground: f.ground }] };
    },
  };
}

export function buildingPlaceable(shelf: ShelfStore): Placeable {
  const find = (g: GardenState, id: string) => g.buildings.find((b) => b.id === id);
  const update = (g: GardenState, id: string, next: PlacedBuilding) => ({ ...g, buildings: g.buildings.map((b) => (b.id === id ? next : b)) });
  const moved = (g: GardenState, w: WorldData, b: PlacedBuilding) => {
    const f = fits(shelf, g, w, b, b.id);
    return f.ok ? update(g, b.id, { ...b, ground: f.ground }) : null;
  };
  return {
    kind: 'building',
    hit(g, col) {
      // 選ぶ時は外形（屋根の張り出しも含む）で当てる
      for (const b of g.buildings) { const d = shelf.design(b.designId); if (d && outlineCols(d, b.x, b.z, b.rot).includes(col)) return b.id; }
      return null;
    },
    cols: (g, id) => { const b = find(g, id), d = b && shelf.design(b.designId); return b && d ? footprintOf(d, b.x, b.z, b.rot) : []; },
    center: (g, id) => { const b = find(g, id); return b ? { x: b.x + 0.5, z: b.z + 0.5 } : null; },
    move(g, id, x, z, w) { const b = find(g, id); return b ? moved(g, w, { ...b, x, z }) : null; },
    why(g, id, x, z, w) { const b = find(g, id); return b ? fits(shelf, g, w, { ...b, x, z }, id).reason ?? null : null; },
    rotate(g, id, w) { const b = find(g, id); return b ? moved(g, w, { ...b, rot: (b.rot + 1) % 4 }) : null; },
    remove: (g, id) => ({ ...g, buildings: g.buildings.filter((b) => b.id !== id) }),
  };
}
