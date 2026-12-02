/**
 * 建物の棚（作った建物の一覧）。箱庭とは別に保存し、新しい箱庭にしても残す（設計書 5.8）
 */
import type { BuildingDesign } from '../build/geoParse';
import { loadShelf, saveShelf, type ShelfItem } from './save';
import { LOG_HOUSE, LOG_HOUSE_SOURCE } from './defaults/logHouse';
import { SAMPLE_HUT } from './sampleHut';

/** 最初の建物を入れた（入れ替えた）印。2：見本の小屋をやめて、二階建てログハウスにした */
export const SHELF_DEFAULTS_KEY = 'kai:shelfDefaults';
const DEFAULTS_VERSION = '2';
/** 前に最初から入れていた見本の小屋（もう入れない） */
const OLD_SAMPLE_ID = SAMPLE_HUT.id;

export class ShelfStore {
  items: ShelfItem[];
  private listeners: (() => void)[] = [];

  constructor(private store: Storage = localStorage) {
    this.items = loadShelf(store);
    // 最初の建物は 1 回だけ入れる（見本の小屋は外して、二階建てログハウスに。消した後は戻さない）
    if (store.getItem(SHELF_DEFAULTS_KEY) !== DEFAULTS_VERSION) {
      this.items = this.items.filter((i) => i.id !== OLD_SAMPLE_ID);
      if (!this.get(LOG_HOUSE.id)) this.items = [{ id: LOG_HOUSE.id, name: LOG_HOUSE.name, design: LOG_HOUSE, source: LOG_HOUSE_SOURCE }, ...this.items];
      store.setItem(SHELF_DEFAULTS_KEY, DEFAULTS_VERSION);
      saveShelf(this.items, store);
    }
  }

  onChange(f: () => void) { this.listeners.push(f); }
  private changed() { saveShelf(this.items, this.store); for (const f of this.listeners) f(); }

  get(id: string) { return this.items.find((i) => i.id === id); }
  design(id: string): BuildingDesign | undefined { return this.get(id)?.design; }

  /** 棚に入れる（同じ形はひとつだけ）。入れた（または既にあった）項目を返す */
  add(design: BuildingDesign, extra: { prompt?: string; source?: string } = {}): ShelfItem {
    const had = this.get(design.id);
    if (had) return had;
    const item: ShelfItem = { id: design.id, name: design.name, design, ...extra };
    this.items = [item, ...this.items];
    this.changed();
    return item;
  }

  remove(id: string) {
    this.items = this.items.filter((i) => i.id !== id);
    this.changed();
  }
}
