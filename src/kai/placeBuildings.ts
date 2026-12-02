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
import { clearUnder } from './brush';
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
    case 'taken': return '道と重なります';
    case 'water': return '足元の大半が水の上です（陸に足が着く所へ）';
    case 'steep': return `段差が大きすぎます（高さの差 ${p.step}。${MAX_STEP} までならならして置けます）`;
    default: return '';
  }
}

/** 生えている木と花がある列（置く時に消してよい） */
type Decor = () => ReadonlySet<number>;
const noDecor: Decor = () => new Set();

/**
 * 置けるか（置けるならならす高さも。置けなければ理由も）：足元の地面・道・ほかの建物（立体）。
 * 足元の木と花（植えた物・生えている物）は、置く時に消すので邪魔にならない
 */
function fits(shelf: ShelfStore, g: GardenState, w: WorldData, b: Omit<PlacedBuilding, 'id' | 'placedAt'>, except?: string, decor: Decor = noDecor) {
  const d = shelf.design(b.designId);
  if (!d) return { cols: [], ok: false, ground: 0, reason: '棚に無い建物です' };
  const cols = footprintOf(d, b.x, b.z, b.rot);
  const no = (reason: string) => ({ cols, ok: false, ground: 0, reason });
  // 道とは足元で比べる（建物どうしは下で立体に。木と花は置く時に消す）
  const plan = planGround(w, cols, new Set(g.paths.flatMap((p) => p.cols)));
  if (!plan.ok) return no(reasonText(plan));
  const dec = decor();
  if (!plan.land.every((c) => w.walkable[c] === 1 || dec.has(c))) return no('岩があります（別の所へ）');
  const me = solidCached(d, b.x, b.z, b.rot);
  for (const o of g.buildings) {
    if (o.id === except) continue;
    const od = shelf.design(o.designId);
    if (od && solidsCollide(me, plan.ground, solidCached(od, o.x, o.z, o.rot), buildingBase(o, od, w.heights))) return no(`ほかの建物（${od.name}）とぶつかります`);
  }
  return { cols, ok: true, ground: plan.ground, reason: undefined as string | undefined };
}

/** 置けるか・置いた時の底の高さ・置けない理由（置く前の半透明の見本に使う） */
export function buildingFit(shelf: ShelfStore, g: GardenState, w: WorldData, b: Omit<PlacedBuilding, 'id' | 'placedAt'>, except?: string, decor: Decor = noDecor) {
  return fits(shelf, g, w, b, except, decor);
}

/** 建物を (x, z) に置いた状態（足元の木と花は消す）。置けなければ null */
export function placeBuilding(shelf: ShelfStore, g: GardenState, w: WorldData, designId: string, x: number, z: number, rot: number, decor: Decor = noDecor): GardenState | null {
  const f = fits(shelf, g, w, { designId, x, z, rot }, undefined, decor);
  if (!f.ok) return null;
  const next = { ...g, buildings: [...g.buildings, { id: newId('bld'), designId, x, z, rot, placedAt: Date.now(), ground: f.ground }] };
  return clearUnder(next, f.cols, decor());
}

/** 置けない理由（置ける時は null） */
export function placeReason(shelf: ShelfStore, g: GardenState, w: WorldData, designId: string, x: number, z: number, rot: number, decor: Decor = noDecor): string | null {
  return fits(shelf, g, w, { designId, x, z, rot }, undefined, decor).reason ?? null;
}

export function buildingTool(shelf: ShelfStore, decor: Decor = noDecor): ToolHandler {
  return {
    preview(tool, x, z, rot, g, w) {
      if (tool.kind !== 'building') return { cols: [], ok: false };
      return fits(shelf, g, w, { designId: tool.designId, x, z, rot }, undefined, decor);
    },
    place(tool, x, z, rot, g, w) {
      if (tool.kind !== 'building') return null;
      return placeBuilding(shelf, g, w, tool.designId, x, z, rot, decor);
    },
  };
}

export function buildingPlaceable(shelf: ShelfStore, decor: Decor = noDecor): Placeable {
  const find = (g: GardenState, id: string) => g.buildings.find((b) => b.id === id);
  const update = (g: GardenState, id: string, next: PlacedBuilding) => ({ ...g, buildings: g.buildings.map((b) => (b.id === id ? next : b)) });
  const moved = (g: GardenState, w: WorldData, b: PlacedBuilding) => {
    const f = fits(shelf, g, w, b, b.id, decor);
    return f.ok ? clearUnder(update(g, b.id, { ...b, ground: f.ground }), f.cols, decor()) : null;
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
    why(g, id, x, z, w) { const b = find(g, id); return b ? fits(shelf, g, w, { ...b, x, z }, id, decor).reason ?? null : null; },
    rotate(g, id, w) { const b = find(g, id); return b ? moved(g, w, { ...b, rot: (b.rot + 1) % 4 }) : null; },
    remove: (g, id) => ({ ...g, buildings: g.buildings.filter((b) => b.id !== id) }),
  };
}
