import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { PROP_MATERIAL_NAMES, materialKey, propMaterial } from './propMaterials';

describe('机の上の小物の材質（計算で描く）', () => {
  it('決めた名前にはすべて材質があり、知らない名前は差し替えない', () => {
    for (const n of PROP_MATERIAL_NAMES) expect(propMaterial(n)).not.toBeNull();
    expect(propMaterial('unknown_thing')).toBeNull();
  });

  it('Blender の書き出しで付く番号（ceramic.001）や大文字も、同じ材質とみなす', () => {
    expect(materialKey('ceramic.001')).toBe('ceramic');
    expect(materialKey('Paper')).toBe('paper');
    expect(materialKey('leaf_2')).toBe('leaf');
  });

  it('同じ名前と色の材質は使い回す（シェーダーを増やさない）。色を引き継ぐ材質は色ごとに分ける', () => {
    expect(propMaterial('paper')).toBe(propMaterial('paper.001'));
    const red = propMaterial('cover', new THREE.Color(0x8a2a22)), blue = propMaterial('cover', new THREE.Color(0x22408a));
    expect(red).not.toBe(blue);
    expect(propMaterial('cover', new THREE.Color(0x8a2a22))).toBe(red);
  });
});
