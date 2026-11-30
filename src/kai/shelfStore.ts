/**
 * 建物の棚（作った建物の一覧）。箱庭とは別に保存し、新しい箱庭にしても残す（設計書 5.8）
 */
import type { BuildingDesign } from '../build/geoParse';
import { loadShelf, saveShelf, type ShelfItem } from './save';
import { SAMPLE_HUT, SAMPLE_SOURCE } from './sampleHut';

export class ShelfStore {
  items: ShelfItem[];
  private listeners: (() => void)[] = [];

  constructor(private store: Storage = localStorage) {
    this.items = loadShelf(store);
    if (!this.items.length) this.items = [{ id: SAMPLE_HUT.id, name: SAMPLE_HUT.name, design: SAMPLE_HUT, source: SAMPLE_SOURCE }];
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
