/**
 * 箱庭を .cubirium ファイルに書き出す・読み込む。中身は JSON：箱庭の状態と、棚の建物（置いた建物の形を持ち運ぶため）。
 * 読む時は保存を読むのと同じ確かめ方をする（読めない項目は捨てる。全体が読めなければ null）
 */
import { GARDEN_KEY, SAVE_VERSION, SHELF_KEY, loadGarden, loadShelf, type ShelfItem } from './save';
import type { GardenState } from './state';
import { CUBIRIUM_EXT } from './gardenStorage';

export { CUBIRIUM_EXT } from './gardenStorage';
export const CUBIRIUM_FORMAT = 'cubirium';
export const CUBIRIUM_VERSION = 1;

/** 書き出す中身（文字列） */
export function toCubirium(garden: GardenState, shelf: ShelfItem[]): string {
  return JSON.stringify({ format: CUBIRIUM_FORMAT, version: CUBIRIUM_VERSION, savedAt: new Date().toISOString(), garden, shelf });
}

/** 確かめるために、保存と同じ読み方を一時的な入れ物で使う */
function memStore(items: Record<string, string>): Storage {
  return { getItem: (k: string) => items[k] ?? null } as unknown as Storage;
}

export function parseCubirium(text: string): { garden: GardenState; shelf: ShelfItem[] } | null {
  try {
    const d: unknown = JSON.parse(text);
    if (typeof d !== 'object' || d === null) return null;
    const o = d as Record<string, unknown>;
    if (o.format !== CUBIRIUM_FORMAT || o.version !== CUBIRIUM_VERSION) return null;
    const store = memStore({
      [GARDEN_KEY]: JSON.stringify({ v: SAVE_VERSION, garden: o.garden }),
      [SHELF_KEY]: JSON.stringify(Array.isArray(o.shelf) ? o.shelf : []),
    });
    const garden = loadGarden(store);
    return garden ? { garden, shelf: loadShelf(store) } : null;
  } catch {
    return null;
  }
}

/** 読み込んだ棚を今の棚に足す（新しい物を前に。同じ建物は重ねない） */
export function mergeShelf(current: ShelfItem[], incoming: ShelfItem[]): ShelfItem[] {
  const have = new Set(current.map((i) => i.id));
  return [...incoming.filter((i) => !have.has(i.id)), ...current];
}

/** ファイル名（cubirium-2026-12-02.cubirium） */
export const cubiriumFileName = (d = new Date()) => `cubirium-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}${CUBIRIUM_EXT}`;
