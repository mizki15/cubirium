/**
 * 整地：なぞり始めた列の高さに、ブラシの範囲の地面をそろえる（右ドラッグ）。
 * 水の中から始めると水面の高さ（埋め立て）。なぞり 1 回が 1 つの PlacedLevel になる。ならした所の木と花は消す
 */
import type { GardenState } from './state';
import type { ToolHandler } from './ui/interact';
import { brushCols, clearUnder } from './brush';
import { newId } from './placeShapes';
import { FRAME } from '../world/plots';

export const LEVEL_RADIUS = 2;

/** decor：生えている木と花がある列（ならした所の木と花は消す） */
export function levelTool(decor: () => ReadonlySet<number> = () => new Set()): ToolHandler {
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
        return clearUnder({ ...g, levels: [...g.levels.slice(0, -1), { ...last, cols: [...last.cols, ...add] }] } satisfies GardenState, add, decor());
      }
      if (!cols.length) return null;
      return clearUnder({ ...g, levels: [...g.levels, { id: newId('level'), cols, h }] }, cols, decor());
    },
  };
}

/** ならす列を 1 つ足す（いちばん新しいものと同じ高さなら、そこへまとめる）。増えた列が無ければ null */
function addLevel(g: GardenState, cols: readonly number[], h: number): GardenState | null {
  if (!cols.length) return null;
  const last = g.levels[g.levels.length - 1];
  if (last && last.h === h) {
    const have = new Set(last.cols), add = cols.filter((c) => !have.has(c));
    if (!add.length) return null;
    return { ...g, levels: [...g.levels.slice(0, -1), { ...last, cols: [...last.cols, ...add] }] };
  }
  return { ...g, levels: [...g.levels, { id: newId('level'), cols: [...cols], h }] };
}

/** 水場のブラシの半径（列） */
export const WATER_RADIUS = { s: 1, m: 2, l: 3 } as const;

/**
 * 水場：なぞった所を水面より 1 段低くして水にする（小川も池も、なぞった形のとおりに）。
 * 建物の足元と道（taken）には作らない。水にした所の木と花は消す
 */
export function waterTool(decor: () => ReadonlySet<number>, taken: (g: GardenState) => ReadonlySet<number>): ToolHandler {
  const cols = (x: number, z: number, size: keyof typeof WATER_RADIUS, w: { heights: Int16Array }, g: GardenState) => {
    const t = taken(g);
    return brushCols(x, z, WATER_RADIUS[size]).filter((c) => w.heights[c] > 0 && !t.has(c));
  };
  return {
    drag: true,
    preview: (tool, x, z, _r, g, w) => ({ cols: tool.kind === 'water' ? cols(x, z, tool.size, w, g) : [], ok: true }),
    place(tool, x, z, _rot, g, w) {
      if (tool.kind !== 'water') return null;
      const cs = cols(x, z, tool.size, w, g);
      const next = addLevel(g, cs, w.waterLevel - 1);
      return next && clearUnder(next, cs, decor());
    },
  };
}

/**
 * 1 ブロックずつ：右クリック・なぞった列を 1 段ずつ盛る・掘る（水面より下まで掘ると水になる）。
 * なぞりの中では、同じ列は 1 度だけ変える。変えた所の木と花は消す
 */
export function blockTool(decor: () => ReadonlySet<number>): ToolHandler {
  let done = new Set<number>();
  return {
    drag: true,
    preview: (_t, x, z, _r, _g, w) => ({ cols: [x + z * FRAME], ok: w.heights[x + z * FRAME] > 0 }),
    place(tool, x, z, _rot, g, w, _start, prev) {
      if (tool.kind !== 'block') return null;
      if (!prev) done = new Set(); // なぞりの始まり
      const c = x + z * FRAME, h0 = w.heights[c];
      if (h0 <= 0 || done.has(c)) return null;
      const h = Math.max(1, Math.min(w.height ? w.height - 2 : 62, h0 + (tool.op === 'up' ? 1 : -1)));
      if (h === h0) return null;
      done.add(c);
      const next = addLevel(g, [c], h);
      return next && clearUnder(next, [c], decor());
    },
  };
}
