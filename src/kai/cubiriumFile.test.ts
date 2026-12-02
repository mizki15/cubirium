import { describe, expect, it } from 'vitest';
import { CUBIRIUM_EXT, mergeShelf, parseCubirium, toCubirium } from './cubiriumFile';
import { newGarden } from './state';
import { SAMPLE_HUT, SAMPLE_SOURCE } from './sampleHut';
import type { ShelfItem } from './save';

const hut: ShelfItem = { id: SAMPLE_HUT.id, name: SAMPLE_HUT.name, design: SAMPLE_HUT, source: SAMPLE_SOURCE };

describe('.cubirium ファイル', () => {
  it('拡張子は .cubirium', () => { expect(CUBIRIUM_EXT).toBe('.cubirium'); });
  it('書き出したものを読み込むと、同じ箱庭と棚に戻る', () => {
    const g = newGarden(42, () => 0.5);
    g.buildings.push({ id: 'b1', designId: hut.id, x: 40, z: 41, rot: 1, placedAt: 5 });
    const r = parseCubirium(toCubirium(g, [hut]));
    expect(r).not.toBeNull();
    expect(r!.garden.seed).toBe(42);
    expect(r!.garden.buildings).toEqual(g.buildings);
    expect(r!.shelf.map((i) => i.id)).toEqual([hut.id]);
  });
  it('ほかのファイル・壊れたファイルは読まない', () => {
    expect(parseCubirium('not json')).toBeNull();
    expect(parseCubirium(JSON.stringify({ format: 'other', version: 1 }))).toBeNull();
    expect(parseCubirium(JSON.stringify({ format: 'cubirium', version: 1, garden: {} }))).toBeNull();
  });
  it('棚は今の棚に足す（同じ建物は重ねない）', () => {
    const other: ShelfItem = { ...hut, id: 'other', name: 'ほか' };
    expect(mergeShelf([other, hut], [hut]).map((i) => i.id)).toEqual(['other', hut.id]);
    expect(mergeShelf([other], [hut]).map((i) => i.id)).toEqual([hut.id, 'other']);
  });
});
