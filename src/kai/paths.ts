/**
 * 道（設計書 5.5）：2 点をクリックすると、その間の列が道になる
 */
import { FRAME } from '../world/plots';
import type { WorldData } from '../world/terrain';
import type { GardenState } from './state';
import type { Placeable, ToolHandler } from './ui/interact';
import { newId } from './placeShapes';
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

/** 線を横（線の主な向きと直角）に広げる。太さ 2 は片側へ、3 は両側へ 1 列ずつ */
export function widen(cols: readonly number[], width: PathWidth): number[] {
  if (width === 1 || !cols.length) return [...cols];
  const a = cols[0], b = cols[cols.length - 1];
  const dx = Math.abs((b % FRAME) - (a % FRAME)), dz = Math.abs(Math.floor(b / FRAME) - Math.floor(a / FRAME));
  const step = dx >= dz ? FRAME : 1; // 横向きの道は z へ、縦向きは x へ広げる
  const offs = width === 2 ? [0, 1] : [-1, 0, 1];
  const out = new Set<number>();
  for (const c of cols) for (const o of offs) out.add(c + o * step);
  return [...out];
}

const onLand = (w: WorldData, c: number) => w.heights[c] >= w.waterLevel && w.heights[c] > 0;

export function pathTool(taken: (g: GardenState) => Set<number>): ToolHandler {
  const cols = (tool: Tool, x: number, z: number, start: { x: number; z: number } | null) =>
    widen(start ? lineCols(start, { x, z }) : [x + z * FRAME], tool.kind === 'path' ? tool.width : 1);
  return {
    twoPoint: true,
    preview(tool, x, z, _r, g, w, start) {
      const cs = cols(tool, x, z, start), t = taken(g);
      return { cols: cs, ok: cs.every((c) => onLand(w, c) && !t.has(c)) };
    },
    place(tool, x, z, _r, g, w, start) {
      if (tool.kind !== 'path') return null;
      const cs = cols(tool, x, z, start), t = taken(g);
      if (!cs.every((c) => onLand(w, c) && !t.has(c))) return null;
      return { ...g, paths: [...g.paths, { id: newId('path'), cols: cs }] };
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
