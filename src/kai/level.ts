/**
 * 整地：なぞり始めた列の高さに、ブラシの範囲の地面をそろえる（右ドラッグ）。
 * 水の中から始めると水面の高さ（埋め立て）。なぞり 1 回が 1 つの PlacedLevel になる
 */
import type { GardenState } from './state';
import type { ToolHandler } from './ui/interact';
import { brushCols } from './brush';
import { newId } from './placeShapes';
import { FRAME } from '../world/plots';

export const LEVEL_RADIUS = 2;

export function levelTool(): ToolHandler {
  return {
    drag: true,
    preview: (_t, x, z) => ({ cols: brushCols(x, z, LEVEL_RADIUS), ok: true }),
    place(tool, x, z, _rot, g, w, start) {
      if (tool.kind !== 'level') return null;
      const s = start ?? { x, z };
      const h = Math.max(w.waterLevel, w.heights[s.x + s.z * FRAME]);
      const cols = brushCols(x, z, LEVEL_RADIUS).filter((c) => w.heights[c] > 0);
      const last = g.levels[g.levels.length - 1];
      // 同じ高さのなぞりは 1 つにまとめる（地形の作り直しの材料を増やさない）
      if (last && last.h === h) {
        const have = new Set(last.cols), add = cols.filter((c) => !have.has(c));
        if (!add.length) return null;
        return { ...g, levels: [...g.levels.slice(0, -1), { ...last, cols: [...last.cols, ...add] }] } satisfies GardenState;
      }
      if (!cols.length) return null;
      return { ...g, levels: [...g.levels, { id: newId('level'), cols, h }] };
    },
  };
}
