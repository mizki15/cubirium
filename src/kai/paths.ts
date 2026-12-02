/**
 * 道（設計書 5.5）：なぞった所が道になる
 */
import { FRAME } from '../world/plots';
import type { WorldData } from '../world/terrain';
import type { GardenState } from './state';
import type { Placeable, ToolHandler } from './ui/interact';
import { newId } from './placeShapes';
import { brushCols } from './brush';
import type { Tool } from './ui/shelf';

/** 2 点の間の列（斜めは階段状につなぐ。となりどうしは辺で接する） */
export function lineCols(a: { x: number; z: number }, b: { x: number; z: number }): number[] {
  const out = [a.x + a.z * FRAME];
  let x = a.x, z = a.z;
  const dx = Math.abs(b.x - a.x), dz = Math.abs(b.z - a.z), sx = Math.sign(b.x - a.x), sz = Math.sign(b.z - a.z);
  let err = dx - dz;
  while (x !== b.x || z !== b.z) {
    // 辺でつながるよう、1 歩ずつ x か z の片方だけ進める
    if (z === b.z || (2 * err > -dz && x !== b.x)) { err -= dz; x += sx; }
    else { err += dx; z += sz; }
    out.push(x + z * FRAME);
  }
  return out;
}

/** 道の太さ */
export type PathWidth = 1 | 2 | 3;

/** なぞった列を太くする（太さ 2 は右下へ、3 はまわり 1 列ずつ） */
export function widen(cols: readonly number[], width: PathWidth): number[] {
  if (width === 1) return [...new Set(cols)];
  const offs = width === 2 ? [0, 1] : [-1, 0, 1];
  const out = new Set<number>();
  for (const c of cols) {
    const x = c % FRAME, z = Math.floor(c / FRAME);
    for (const dz of offs) for (const dx of offs) {
      const nx = x + dx, nz = z + dz;
      if (nx >= 0 && nz >= 0 && nx < FRAME && nz < FRAME) out.add(nx + nz * FRAME);
    }
  }
  return [...out];
}

const onLand = (w: WorldData, c: number) => w.heights[c] >= w.waterLevel && w.heights[c] > 0;

/**
 * 道：右ボタンを押したまま、なぞった所が道になる（なぞり 1 回が 1 本の道）。
 * カーソルが飛んでもすき間ができないよう、前の列から今の列までを線でつなぐ。置けない列（水・物のある列）は飛ばす
 */
export function pathTool(taken: (g: GardenState) => Set<number>): ToolHandler {
  let current: string | null = null;
  const width = (tool: Tool) => (tool.kind === 'path' ? tool.width : 1);
  return {
    drag: true,
    preview(tool, x, z, _r, g, w) {
      const cs = widen([x + z * FRAME], width(tool)), t = taken(g);
      return { cols: cs, ok: cs.every((c) => onLand(w, c) && !t.has(c)) };
    },
    place(tool, x, z, _r, g, w, _start, prev) {
      if (tool.kind !== 'path') return null;
      if (!prev) current = null; // なぞりの始まり
      const t = taken(g);
      const cs = widen(lineCols(prev ?? { x, z }, { x, z }), tool.width).filter((c) => onLand(w, c) && !t.has(c));
      if (!cs.length) return null;
      if (current && g.paths.some((p) => p.id === current)) {
        return { ...g, paths: g.paths.map((p) => (p.id === current ? { ...p, cols: [...p.cols, ...cs] } : p)) };
      }
      current = newId('path');
      return { ...g, paths: [...g.paths, { id: current, cols: cs, type: tool.type }] };
    },
  };
}

export const pathPlaceable: Placeable = {
  kind: 'path',
  hit: (g, col) => g.paths.find((p) => p.cols.includes(col))?.id ?? null,
  cols: (g, id) => g.paths.find((p) => p.id === id)?.cols ?? [],
  center(g, id) {
    const p = g.paths.find((q) => q.id === id);
    if (!p) return null;
    const c = p.cols[Math.floor(p.cols.length / 2)];
    return { x: (c % FRAME) + 0.5, z: Math.floor(c / FRAME) + 0.5 };
  },
  move(g, id, x, z, w) {
    const p = g.paths.find((q) => q.id === id);
    if (!p) return null;
    const mid = p.cols[Math.floor(p.cols.length / 2)];
    const d = x - (mid % FRAME) + (z - Math.floor(mid / FRAME)) * FRAME;
    const cols = p.cols.map((c) => c + d);
    if (!cols.every((c) => onLand(w, c))) return null;
    return { ...g, paths: g.paths.map((q) => (q.id === id ? { ...q, cols } : q)) };
  },
  rotate(g, id, w) {
    // 真ん中の列を中心に 90° 回す
    const p = g.paths.find((q) => q.id === id);
    if (!p) return null;
    const mid = p.cols[Math.floor(p.cols.length / 2)], mx = mid % FRAME, mz = Math.floor(mid / FRAME);
    const cols = p.cols.map((c) => { const dx = (c % FRAME) - mx, dz = Math.floor(c / FRAME) - mz; return mx - dz + (mz + dx) * FRAME; });
    if (!cols.every((c) => onLand(w, c))) return null;
    return { ...g, paths: g.paths.map((q) => (q.id === id ? { ...q, cols } : q)) };
  },
  remove: (g, id) => ({ ...g, paths: g.paths.filter((q) => q.id !== id) }),
};

/** はがす：なぞった所（となりの 1 列まで）の道を外す。空になった道は消す */
export function pathEraseTool(): ToolHandler {
  const area = (x: number, z: number) => brushCols(x, z, 1);
  return {
    drag: true,
    preview: (_t, x, z) => ({ cols: area(x, z), ok: true }),
    place(tool, x, z, _r, g) {
      if (tool.kind !== 'pathErase') return null;
      const set = new Set(area(x, z));
      if (!g.paths.some((p) => p.cols.some((c) => set.has(c)))) return null;
      return { ...g, paths: g.paths.map((p) => ({ ...p, cols: p.cols.filter((c) => !set.has(c)) })).filter((p) => p.cols.length > 0) };
    },
  };
}
