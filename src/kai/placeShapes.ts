/**
 * 地形の形を置く・選ぶ・動かす・回す・片付ける（棚の「地形」）
 */
import { FRAME } from '../world/plots';
import type { WorldData } from '../world/terrain';
import { moveShape, removeShape, type GardenState } from './state';
import { footprint, type PlacedShape } from './terrain/shapes';
import type { Placeable, ToolHandler } from './ui/interact';

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

/** 形の中心が島の上（空でない列）にあれば置ける */
const onLand = (w: WorldData, x: number, z: number) => w.heights[x + z * FRAME] > 0;

export const shapeTool: ToolHandler = {
  preview(tool, x, z, rot, _g, w) {
    if (tool.kind !== 'shape') return { cols: [], ok: false };
    return { cols: footprint({ id: '', kind: tool.shape, size: tool.size, x, z, rot }), ok: onLand(w, x, z) };
  },
  place(tool, x, z, rot, g, w) {
    if (tool.kind !== 'shape' || !onLand(w, x, z)) return null;
    const s: PlacedShape = { id: newId('shape'), kind: tool.shape, size: tool.size, x, z, rot };
    return { ...g, shapes: [...g.shapes, s] };
  },
};

export const shapePlaceable: Placeable = {
  kind: 'shape',
  hit(g, col) {
    for (let i = g.shapes.length - 1; i >= 0; i--) if (footprint(g.shapes[i]).includes(col)) return g.shapes[i].id;
    return null;
  },
  cols: (g, id) => { const s = g.shapes.find((t) => t.id === id); return s ? footprint(s) : []; },
  center: (g, id) => { const s = g.shapes.find((t) => t.id === id); return s ? { x: s.x + 0.5, z: s.z + 0.5 } : null; },
  move: (g: GardenState, id, x, z, w) => (onLand(w, x, z) ? moveShape(g, id, x, z) : null),
  rotate: (g, id) => ({ ...g, shapes: g.shapes.map((s) => (s.id === id ? { ...s, rot: (s.rot + 1) % 4 } : s)) }),
  remove: (g, id) => removeShape(g, id),
};
